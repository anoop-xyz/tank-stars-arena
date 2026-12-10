// Resolves a fired shot into a timeline of projectile tracks and explosions.
// Launches are processed in time order and impacts are applied to the terrain
// before any later projectile is launched, so bomblets and air-strike bombs
// collide with the battlefield as it looks at that moment.

import {
  CRIT_CHANCE,
  CRIT_MULTIPLIER,
  DIRECT_HIT_BONUS,
  FALL_DAMAGE_PER_PX,
  FALL_DAMAGE_THRESHOLD,
  MAX_HEALTH,
  MIN_FALLOFF,
  NAPALM_TURNS,
  PLAYER_IDS,
  SAMPLE_RATE,
  carveCrater,
  groundAt,
  launchState,
  otherPlayer,
  raiseMound,
  simulateProjectile,
  tankCenter,
  type DamageEvent,
  type ExplosionEvent,
  type FallEvent,
  type PlayerId,
  type ProjectileTrack,
  type ShotResult,
  type SimInput,
  type WeaponDef,
} from '../../../shared';
import type { Match } from './Match';

type Effect = ExplosionEvent['effect'];

interface Launch {
  startMs: number;
  style: ProjectileTrack['style'];
  sim: Omit<SimInput, 'terrain' | 'tanks' | 'wind'>;
  onImpact: (impact: Impact) => void;
}

interface Impact {
  atMs: number;
  x: number;
  y: number;
  hitTank: PlayerId | null;
  reason: string;
  vx: number;
  vy: number;
}

interface PendingBlast {
  atMs: number;
  x: number;
  y: number;
  radius: number;
  damage: number;
  effect: Effect;
  directTarget: PlayerId | null;
}

const EXPLOSION_ANIM_MS = 750;

export function resolveShot(
  match: Match,
  shooter: PlayerId,
  angleDeg: number,
  power: number,
  weapon: WeaponDef,
  auto: boolean,
): Omit<ShotResult, 'after'> {
  const tracks: ProjectileTrack[] = [];
  const explosions: ExplosionEvent[] = [];
  const queue: Launch[] = [];
  const blasts: PendingBlast[] = [];
  const enemy = otherPlayer(shooter);
  const tank = match.tanks[shooter];
  let enemyDamaged = false;

  match.stats[shooter].shots++;

  const simTanks = () =>
    PLAYER_IDS.map((id) => ({ id, x: match.tanks[id].x, y: match.tanks[id].y, alive: match.tanks[id].health > 0 }));

  const applyBlast = (b: PendingBlast) => {
    const damage: DamageEvent[] = [];
    if (b.effect === 'dirt') {
      raiseMound(match.terrain, b.x, b.radius);
    } else if (b.effect !== 'fizzle' && b.effect !== 'heal') {
      carveCrater(match.terrain, b.x, b.y, b.radius);
    }
    if (b.damage > 0) {
      for (const id of PLAYER_IDS) {
        const t = match.tanks[id];
        if (t.health <= 0) continue;
        const c = tankCenter(t);
        const dist = Math.max(0, Math.hypot(c.x - b.x, c.y - b.y) - 14);
        const direct = b.directTarget === id;
        if (!direct && dist > b.radius) continue;
        const falloff = direct ? 1 : MIN_FALLOFF + (1 - MIN_FALLOFF) * (1 - dist / b.radius);
        const critical = match.rng() < CRIT_CHANCE;
        let amount = b.damage * falloff * (direct ? DIRECT_HIT_BONUS : 1) * (critical ? CRIT_MULTIPLIER : 1);
        amount = Math.min(t.health, Math.max(1, Math.round(amount)));
        t.health -= amount;
        damage.push({ target: id, amount, critical, directHit: direct });
        if (id !== shooter) {
          enemyDamaged = true;
          match.stats[shooter].damageDealt += amount;
          match.stats[shooter].biggestHit = Math.max(match.stats[shooter].biggestHit, amount);
        }
        if (b.effect === 'freeze') t.frozen = true;
      }
    }
    if (b.effect === 'napalm') {
      match.fireZones.push({ x: Math.round(b.x), radius: Math.round(b.radius), turnsLeft: NAPALM_TURNS, owner: shooter });
    }
    explosions.push({
      atMs: Math.round(b.atMs),
      x: Math.round(b.x),
      y: Math.round(b.y),
      radius: b.radius,
      weaponId: weapon.id,
      effect: b.effect,
      big: weapon.big,
      damage,
    });
  };

  const flushBlasts = (untilMs: number) => {
    blasts.sort((a, b) => a.atMs - b.atMs);
    while (blasts.length && blasts[0].atMs <= untilMs) applyBlast(blasts.shift()!);
  };

  const blastAt = (i: Impact, radius: number, damage: number, effect: Effect) => {
    blasts.push({ atMs: i.atMs, x: i.x, y: i.y, radius, damage, effect, directTarget: i.hitTank });
  };

  const homing = weapon.kind === 'guided' ? tankCenter(match.tanks[enemy]) : null;

  switch (weapon.kind) {
    case 'repair': {
      const heal = Math.min(weapon.heal ?? 0, MAX_HEALTH - tank.health);
      tank.health += heal;
      match.stats[shooter].healed += heal;
      const c = tankCenter(tank);
      explosions.push({
        atMs: 200, x: Math.round(c.x), y: Math.round(c.y), radius: 60, weaponId: weapon.id,
        effect: 'heal', big: false, damage: [{ target: shooter, amount: -heal, critical: false, directHit: false }],
      });
      break;
    }

    case 'split': {
      queue.push({
        startMs: 0,
        style: 'missile',
        sim: { ...launchState(tank, angleDeg, power, weapon), weapon, shooter, stopAtApex: true },
        onImpact: (i) => {
          const n = weapon.childCount ?? 5;
          const fromGround = i.reason !== 'apex';
          for (let j = 0; j < n; j++) {
            const spread = (j - (n - 1) / 2) * 75;
            queue.push({
              startMs: i.atMs,
              style: 'bomblet',
              sim: {
                x: i.x, y: fromGround ? i.y - 6 : i.y,
                vx: i.vx + spread, vy: fromGround ? -320 : Math.min(i.vy, 0) - 30,
                weapon, shooter, gravityScale: 1, bounces: 0,
              },
              onImpact: (c) => blastAt(c, weapon.childRadius ?? 40, weapon.childDamage ?? 60, 'blast'),
            });
          }
        },
      });
      break;
    }

    case 'airstrike': {
      queue.push({
        startMs: 0,
        style: 'missile',
        sim: { ...launchState(tank, angleDeg, power, weapon), weapon, shooter },
        onImpact: (i) => {
          blastAt(i, weapon.radius, weapon.baseDamage, 'blast');
          const n = weapon.childCount ?? 5;
          for (let j = 0; j < n; j++) {
            queue.push({
              startMs: i.atMs + 600 + j * 140,
              style: 'bomb',
              sim: {
                x: i.x + (j - (n - 1) / 2) * 62, y: -40, vx: 0, vy: 260,
                weapon, shooter, gravityScale: 1, windScale: 0.4, bounces: 0,
              },
              onImpact: (c) => blastAt(c, weapon.childRadius ?? 45, weapon.childDamage ?? 75, 'blast'),
            });
          }
        },
      });
      break;
    }

    case 'laser': {
      queue.push({
        startMs: 0,
        style: 'laser',
        sim: { ...launchState(tank, angleDeg, power, weapon), weapon, shooter, ignoreTerrain: true, maxDistance: weapon.range },
        onImpact: (i) => {
          if (i.hitTank) blastAt(i, weapon.radius, weapon.baseDamage, 'blast');
          else blastAt(i, 20, 0, 'fizzle');
        },
      });
      break;
    }

    default: {
      const effect: Effect =
        weapon.kind === 'freeze' ? 'freeze' : weapon.kind === 'napalm' ? 'napalm' : weapon.kind === 'dirt' ? 'dirt' : 'blast';
      const n = Math.max(1, weapon.projectiles);
      for (let k = 0; k < n; k++) {
        const offset = n === 1 ? 0 : (k - (n - 1) / 2) * weapon.spreadDeg;
        queue.push({
          startMs: k * weapon.staggerMs,
          style: 'missile',
          sim: { ...launchState(tank, angleDeg, power, weapon, offset), weapon, shooter, homingTarget: homing },
          onImpact: (i) => blastAt(i, weapon.radius, weapon.baseDamage, effect),
        });
      }
    }
  }

  // Process launches in time order against the evolving battlefield.
  while (queue.length) {
    queue.sort((a, b) => a.startMs - b.startMs);
    const launch = queue.shift()!;
    flushBlasts(launch.startMs);
    const out = simulateProjectile({ ...launch.sim, terrain: match.terrain, tanks: simTanks(), wind: match.wind });
    tracks.push({ weaponId: weapon.id, path: roundPath(out.path), startMs: Math.round(launch.startMs), style: launch.style });
    if (out.reason === 'out' || out.reason === 'timeout') continue; // flew off the map
    const atMs = launch.startMs + ((out.path.length - 1) / SAMPLE_RATE) * 1000;
    launch.onImpact({
      atMs, x: out.end.x, y: out.end.y, hitTank: out.hitTank, reason: out.reason, vx: out.velocity.x, vy: out.velocity.y,
    });
  }
  flushBlasts(Infinity);

  // Terrain changed: drop (or lift) tanks onto the new surface.
  const lastBlast = explosions.reduce((m, e) => Math.max(m, e.atMs), 0);
  const falls: FallEvent[] = [];
  for (const id of PLAYER_IDS) {
    const t = match.tanks[id];
    const ground = Math.round(groundAt(match.terrain, t.x));
    if (ground === Math.round(t.y)) continue;
    const drop = ground - t.y;
    let damage = 0;
    if (drop > FALL_DAMAGE_THRESHOLD && t.health > 0) {
      damage = Math.min(t.health, Math.round((drop - FALL_DAMAGE_THRESHOLD) * FALL_DAMAGE_PER_PX));
      t.health -= damage;
      if (id !== shooter && damage > 0) {
        enemyDamaged = true;
        match.stats[shooter].damageDealt += damage;
      }
    }
    falls.push({ target: id, fromY: Math.round(t.y), toY: ground, damage });
    t.y = ground;
  }

  if (enemyDamaged) match.stats[shooter].hits++;

  const trackEnd = tracks.reduce((m, tr) => Math.max(m, tr.startMs + (tr.path.length / SAMPLE_RATE) * 1000), 0);
  const durationMs = Math.round(Math.max(trackEnd, lastBlast) + EXPLOSION_ANIM_MS + (falls.length ? 450 : 0));

  return {
    shooter,
    weaponId: weapon.id,
    angleDeg,
    power,
    auto,
    projectiles: tracks,
    explosions: explosions.sort((a, b) => a.atMs - b.atMs),
    falls,
    durationMs,
  };
}

function roundPath(path: { x: number; y: number }[]) {
  return path.map((p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 }));
}
