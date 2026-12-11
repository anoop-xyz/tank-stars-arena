// Authoritative state machine for one match: terrain, tanks, turn order,
// wind, cooldowns, status effects, shot resolution and win detection.
// Pure game logic: no sockets, no timers (the Room drives time).

import {
  DEFAULT_WEAPON_ID,
  EDGE_MARGIN,
  FUEL_PER_STEP,
  MAX_CLIMB_PER_STEP,
  MAX_FUEL,
  MAX_HEALTH,
  MIN_TANK_GAP,
  MOVE_MIN_INTERVAL_MS,
  MOVE_STEP,
  NAPALM_BURN_DAMAGE,
  PLAYER_IDS,
  SPAWN_X,
  TURN_SECONDS,
  WORLD_WIDTH,
  generateTerrain,
  getWeapon,
  groundAt,
  isWeaponId,
  mulberry32,
  otherPlayer,
  type AimPayload,
  type EndReason,
  type FireZone,
  type GamePhase,
  type PlayerId,
  type PlayerStats,
  type ShotResult,
  type TankMovedPayload,
  type TurnEvent,
} from '../../../shared';
import { resolveShot } from './shot';

export interface MatchTank {
  id: PlayerId;
  name: string;
  isBot: boolean;
  x: number;
  y: number;
  angleDeg: number;
  power: number;
  health: number;
  fuel: number;
  weaponId: string;
  cooldowns: Record<string, number>;
  frozen: boolean;
  lastMoveAt: number;
}

export interface MatchOptions {
  seed?: number;
  names: Record<PlayerId, string>;
  bots?: Partial<Record<PlayerId, boolean>>;
}

const emptyStats = (): PlayerStats => ({ shots: 0, hits: 0, damageDealt: 0, biggestHit: 0, healed: 0 });

export class Match {
  readonly seed: number;
  readonly theme: number;
  readonly rng: () => number;
  terrain: number[];
  tanks: Record<PlayerId, MatchTank>;
  phase: GamePhase = 'waiting';
  currentTurn: PlayerId = 'p1';
  turnNumber = 0;
  turnEndsAt: number | null = null;
  wind = 0;
  fireZones: FireZone[] = [];
  winner: PlayerId | null = null;
  endReason: EndReason | null = null;
  stats: Record<PlayerId, PlayerStats> = { p1: emptyStats(), p2: emptyStats() };
  turnEvents: TurnEvent[] = [];
  /** Outcome decided by the last shot, applied once its animation finishes. */
  private pendingEnd: { winner: PlayerId | null; reason: EndReason } | null = null;

  constructor(opts: MatchOptions) {
    this.seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
    this.rng = mulberry32(this.seed ^ 0x9e3779b9);
    this.theme = Math.floor(this.rng() * 4);
    this.terrain = generateTerrain(this.seed);
    const make = (id: PlayerId, facing: 1 | -1): MatchTank => {
      const x = SPAWN_X[id];
      return {
        id,
        name: opts.names[id],
        isBot: !!opts.bots?.[id],
        x,
        y: groundAt(this.terrain, x),
        angleDeg: facing === 1 ? DEFAULT_ANGLE : 180 - DEFAULT_ANGLE,
        power: DEFAULT_POWER,
        health: MAX_HEALTH,
        fuel: MAX_FUEL,
        weaponId: DEFAULT_WEAPON_ID,
        cooldowns: {},
        frozen: false,
        lastMoveAt: 0,
      };
    };
    this.tanks = { p1: make('p1', 1), p2: make('p2', -1) };
  }

  /** Coin toss decides the opener; returns who goes first. */
  start(now: number, first?: PlayerId): PlayerId {
    this.currentTurn = first ?? (this.rng() < 0.5 ? 'p1' : 'p2');
    this.wind = this.rollWind();
    this.beginTurn(now, false);
    return this.currentTurn;
  }

  isActive(player: PlayerId): boolean {
    return this.phase === 'playing' && this.currentTurn === player;
  }

  setAim(player: PlayerId, aim: AimPayload): boolean {
    if (!this.isActive(player)) return false;
    const t = this.tanks[player];
    t.angleDeg = clamp(aim.angleDeg, 0, 180, t.angleDeg);
    t.power = clamp(aim.power, 0, 100, t.power);
    if (isWeaponId(aim.weaponId)) t.weaponId = aim.weaponId;
    return true;
  }

  /** One movement tick. Returns the new position, or null if refused. */
  move(player: PlayerId, dir: -1 | 1, now: number): TankMovedPayload | null {
    if (!this.isActive(player)) return null;
    const t = this.tanks[player];
    if (t.frozen || t.fuel < FUEL_PER_STEP) return null;
    if (now - t.lastMoveAt < MOVE_MIN_INTERVAL_MS) return null;
    const nx = t.x + dir * MOVE_STEP;
    if (nx < EDGE_MARGIN || nx > WORLD_WIDTH - EDGE_MARGIN) return null;
    const other = this.tanks[otherPlayer(player)];
    if (other.health > 0 && Math.abs(nx - other.x) < MIN_TANK_GAP && Math.abs(nx - other.x) < Math.abs(t.x - other.x)) {
      return null;
    }
    const ny = groundAt(this.terrain, nx);
    // Any slope can be climbed while there is fuel; steep climbs burn more.
    const climb = t.y - ny;
    const cost = climb > MAX_CLIMB_PER_STEP ? FUEL_PER_STEP * 2 : FUEL_PER_STEP;
    t.x = nx;
    t.y = ny;
    t.fuel = Math.max(0, t.fuel - cost);
    t.lastMoveAt = now;
    return { id: player, x: t.x, y: t.y, fuel: t.fuel };
  }

  canFire(player: PlayerId, weaponId: string): boolean {
    if (!this.isActive(player) || !isWeaponId(weaponId)) return false;
    return (this.tanks[player].cooldowns[weaponId] ?? 0) <= 0;
  }

  /**
   * Fire for `player`. Resolves the whole shot immediately (terrain, damage,
   * effects) and returns the timeline; the match then sits in 'resolving'
   * until completeResolve() is called once clients have animated it.
   */
  fire(player: PlayerId, aim: AimPayload, auto = false): Omit<ShotResult, 'after'> | null {
    let weaponId = aim.weaponId;
    if (!this.canFire(player, weaponId)) {
      if (!auto) return null;
      weaponId = DEFAULT_WEAPON_ID; // timer shots fall back to the always-ready missile
      if (!this.isActive(player)) return null;
    }
    this.setAim(player, { ...aim, weaponId });
    const shooter = this.tanks[player];
    const weapon = getWeapon(weaponId);

    this.phase = 'resolving';
    this.turnEndsAt = null;
    const result = resolveShot(this, player, shooter.angleDeg, shooter.power, weapon, auto);

    // Cooldowns count the shooter's own turns: tick everything, then arm this one.
    for (const w of Object.keys(shooter.cooldowns)) {
      shooter.cooldowns[w] -= 1;
      if (shooter.cooldowns[w] <= 0) delete shooter.cooldowns[w];
    }
    if (weapon.cooldown > 0) shooter.cooldowns[weapon.id] = weapon.cooldown;
    shooter.frozen = false;
    shooter.fuel = 0;

    const dead = PLAYER_IDS.filter((id) => this.tanks[id].health <= 0);
    if (dead.length === 2) this.pendingEnd = { winner: null, reason: 'draw' };
    else if (dead.length === 1) this.pendingEnd = { winner: otherPlayer(dead[0]), reason: 'destroyed' };
    return result;
  }

  /** Called when the shot animation has had time to play. */
  completeResolve(now: number): void {
    if (this.phase !== 'resolving') return;
    if (this.pendingEnd) {
      this.end(this.pendingEnd.winner, this.pendingEnd.reason);
      this.pendingEnd = null;
      return;
    }
    this.currentTurn = otherPlayer(this.currentTurn);
    this.wind = this.rollWind();
    this.beginTurn(now, true);
  }

  forfeit(loser: PlayerId, reason: 'forfeit' | 'disconnect'): void {
    if (this.phase === 'ended') return;
    this.end(otherPlayer(loser), reason);
  }

  private end(winner: PlayerId | null, reason: EndReason): void {
    this.phase = 'ended';
    this.winner = winner;
    this.endReason = reason;
    this.turnEndsAt = null;
  }

  private beginTurn(now: number, tickEffects: boolean): void {
    this.phase = 'playing';
    this.turnNumber++;
    this.turnEvents = [];
    const t = this.tanks[this.currentTurn];

    if (tickEffects) {
      // Fire zones burn the tank whose turn is starting, then burn down.
      for (const zone of this.fireZones) {
        if (Math.abs(t.x - zone.x) <= zone.radius && t.health > 0) {
          const amount = Math.min(t.health, NAPALM_BURN_DAMAGE);
          t.health -= amount;
          this.turnEvents.push({ target: t.id, amount, kind: 'burn' });
          if (zone.owner !== t.id) this.stats[zone.owner].damageDealt += amount;
        }
        zone.turnsLeft--;
      }
      this.fireZones = this.fireZones.filter((z) => z.turnsLeft > 0);
      if (t.health <= 0) {
        this.end(otherPlayer(t.id), 'destroyed');
        return;
      }
    }

    if ((t.cooldowns[t.weaponId] ?? 0) > 0) t.weaponId = DEFAULT_WEAPON_ID;
    // Aim resets every turn so last turn's angle/power can't simply be reused.
    const foe = this.tanks[otherPlayer(t.id)];
    t.angleDeg = foe.x >= t.x ? DEFAULT_ANGLE : 180 - DEFAULT_ANGLE;
    t.power = DEFAULT_POWER;
    t.fuel = t.frozen ? 0 : MAX_FUEL;
    this.turnEndsAt = now + TURN_SECONDS * 1000;
  }

  private rollWind(): number {
    const next = this.wind * 0.4 + (this.rng() * 2 - 1) * 0.8;
    return Math.round(Math.max(-1, Math.min(1, next)) * 20) / 20;
  }
}

const DEFAULT_ANGLE = 45;
const DEFAULT_POWER = 50;

function clamp(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(min, Math.min(max, n));
}
