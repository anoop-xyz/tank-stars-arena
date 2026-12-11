// A Room binds a Match to the people (or bot) playing it and drives time:
// turn timers, shot-resolution delays, bot thinking, disconnect grace
// periods and rematches. All socket emission for a room goes through here.

import { randomBytes } from 'node:crypto';
import type { Server } from 'socket.io';
import {
  DEFAULT_SKINS,
  DISCONNECT_GRACE_MS,
  isSkinId,
  PLAYER_IDS,
  POST_SHOT_PAUSE_MS,
  otherPlayer,
  type AimPayload,
  type BotDifficulty,
  type ClientToServerEvents,
  type EmoteId,
  type GameMode,
  type PlayerId,
  type RoomView,
  type ServerToClientEvents,
  type ShotResult,
} from '../../../shared';
import { chooseBotMove, chooseBotShot } from '../game/bot';
import { Match } from '../game/Match';

export type GameServer = Server<ClientToServerEvents, ServerToClientEvents>;

export interface Slot {
  socketId: string | null;
  token: string;
  name: string;
  skin: string;
  isBot: boolean;
  difficulty?: BotDifficulty;
  disconnectTimer?: NodeJS.Timeout;
  disconnectDeadline?: number;
  lastEmoteAt: number;
}

/** Gap between bot driving ticks (server rate-limits moves at 28 ms). */
const BOT_MOVE_INTERVAL_MS = 45;

export class Room {
  readonly code: string;
  readonly mode: GameMode;
  matchId = 1;
  match: Match;
  slots: Record<PlayerId, Slot | null> = { p1: null, p2: null };
  rematch: Record<PlayerId, boolean> = { p1: false, p2: false };
  lastActivity = Date.now();
  disposed = false;

  private turnTimer: NodeJS.Timeout | null = null;
  private resolveTimer: NodeJS.Timeout | null = null;
  private botTimers: NodeJS.Timeout[] = [];

  constructor(
    private io: GameServer,
    code: string,
    mode: GameMode,
    private onEmpty: (room: Room) => void,
  ) {
    this.code = code;
    this.mode = mode;
    this.match = new Match({ names: { p1: 'Player 1', p2: 'Player 2' } });
  }

  // ---------- membership ----------

  addHuman(id: PlayerId, socketId: string, name: string): Slot {
    const chosen = this.io.sockets.sockets.get(socketId)?.data?.skin;
    const skin = isSkinId(chosen) ? chosen : DEFAULT_SKINS[id];
    const slot: Slot = { socketId, token: randomBytes(16).toString('hex'), name, skin, isBot: false, lastEmoteAt: 0 };
    this.slots[id] = slot;
    this.match.tanks[id].name = name;
    this.touch();
    return slot;
  }

  addBot(id: PlayerId, difficulty: BotDifficulty): void {
    const label = { easy: 'Rookie Bot', normal: 'Sergeant Bot', hard: 'General Bot' }[difficulty];
    const skin = { easy: 'desert', normal: 'crimson', hard: 'shadow' }[difficulty];
    this.slots[id] = { socketId: null, token: '', name: label, skin, isBot: true, difficulty, lastEmoteAt: 0 };
    this.match.tanks[id].name = label;
    this.match.tanks[id].isBot = true;
  }

  isFull(): boolean {
    return !!this.slots.p1 && !!this.slots.p2;
  }

  openSlot(): PlayerId | null {
    return PLAYER_IDS.find((id) => !this.slots[id]) ?? null;
  }

  isConnected(id: PlayerId): boolean {
    const s = this.slots[id];
    return !!s && (s.isBot || !!s.socketId);
  }

  humanCount(connectedOnly = false): number {
    return PLAYER_IDS.filter((id) => {
      const s = this.slots[id];
      return s && !s.isBot && (!connectedOnly || s.socketId);
    }).length;
  }

  // ---------- views ----------

  view(): RoomView {
    const m = this.match;
    const deadlines = PLAYER_IDS.map((id) => this.slots[id]?.disconnectDeadline).filter((d): d is number => !!d);
    return {
      code: this.code,
      mode: this.mode,
      matchId: this.matchId,
      theme: m.theme,
      phase: m.phase,
      terrain: m.terrain.slice(),
      tanks: {
        p1: this.tankView('p1'),
        p2: this.tankView('p2'),
      },
      currentTurn: m.currentTurn,
      turnNumber: m.turnNumber,
      turnEndsAt: m.turnEndsAt,
      serverNow: Date.now(),
      wind: m.wind,
      fireZones: m.fireZones.map((z) => ({ ...z })),
      winner: m.winner,
      endReason: m.endReason,
      stats: { p1: { ...m.stats.p1 }, p2: { ...m.stats.p2 } },
      rematch: { ...this.rematch },
      turnEvents: m.turnEvents.slice(),
      disconnectDeadline: deadlines.length ? Math.min(...deadlines) : null,
    };
  }

  private tankView(id: PlayerId) {
    const t = this.match.tanks[id];
    const slot = this.slots[id];
    return {
      id,
      name: slot?.name ?? t.name,
      skin: slot?.skin ?? DEFAULT_SKINS[id],
      isBot: !!slot?.isBot,
      connected: this.isConnected(id),
      x: t.x,
      y: t.y,
      angleDeg: Math.round(t.angleDeg * 10) / 10,
      power: Math.round(t.power * 10) / 10,
      health: t.health,
      fuel: t.fuel,
      weaponId: t.weaponId,
      cooldowns: { ...t.cooldowns },
      frozen: t.frozen,
    };
  }

  broadcast(): void {
    this.io.to(this.code).emit('room', this.view());
  }

  notice(message: string, tone: 'info' | 'warn' | 'error' = 'info'): void {
    this.io.to(this.code).emit('notice', { message, tone });
  }

  // ---------- match flow ----------

  startMatch(): void {
    this.clearTimers();
    this.rematch = { p1: false, p2: false };
    if (this.matchId > 1 || this.match.phase !== 'waiting') {
      this.match = new Match({
        names: { p1: this.slots.p1?.name ?? 'Player 1', p2: this.slots.p2?.name ?? 'Player 2' },
        bots: { p1: !!this.slots.p1?.isBot, p2: !!this.slots.p2?.isBot },
      });
    }
    // In bot games the human always opens; otherwise it's a coin toss.
    const human = PLAYER_IDS.find((id) => !this.slots[id]?.isBot);
    this.match.start(Date.now(), this.mode === 'bot' ? human : undefined);
    this.touch();
    this.broadcast();
    this.scheduleTurn();
  }

  private scheduleTurn(): void {
    this.clearTurnTimer();
    const m = this.match;
    if (m.phase !== 'playing' || !m.turnEndsAt) {
      if (m.phase === 'ended') this.onMatchEnded();
      return;
    }
    const player = m.currentTurn;
    const turnNumber = m.turnNumber;
    this.turnTimer = setTimeout(() => {
      if (this.match.turnNumber !== turnNumber || this.match.phase !== 'playing') return;
      const t = this.match.tanks[player];
      this.fire(player, { angleDeg: t.angleDeg, power: t.power, weaponId: t.weaponId }, true);
    }, Math.max(0, m.turnEndsAt - Date.now()));

    if (this.slots[player]?.isBot) this.runBotTurn(player, turnNumber);
  }

  private runBotTurn(bot: PlayerId, turnNumber: number): void {
    const difficulty = this.slots[bot]?.difficulty ?? 'normal';
    const alive = () => !this.disposed && this.match.turnNumber === turnNumber && this.match.isActive(bot);

    // 1) Maybe drive somewhere better first.
    const plan = chooseBotMove(this.match, bot, difficulty);
    const startDrive = 500 + Math.random() * 400;
    const driveMs = plan ? plan.steps * BOT_MOVE_INTERVAL_MS : 0;
    if (plan) {
      for (let i = 0; i < plan.steps; i++) {
        this.botTimers.push(
          setTimeout(() => {
            if (alive()) this.move(bot, plan.dir);
          }, startDrive + i * BOT_MOVE_INTERVAL_MS),
        );
      }
    }

    // 2) Think, sweep the turret, fire.
    const think = startDrive + driveMs + 700 + Math.random() * 800;
    this.botTimers.push(
      setTimeout(() => {
        if (this.disposed || this.match.turnNumber !== turnNumber || !this.match.isActive(bot)) return;
        const shot = chooseBotShot(this.match, bot, difficulty);
        const tank = this.match.tanks[bot];
        const from = { angle: tank.angleDeg, power: tank.power };
        const steps = 8;
        // Sweep the turret visibly toward the chosen aim, then fire.
        for (let i = 1; i <= steps; i++) {
          this.botTimers.push(
            setTimeout(() => {
              if (this.match.turnNumber !== turnNumber || !this.match.isActive(bot)) return;
              const k = i / steps;
              const ease = 1 - (1 - k) * (1 - k);
              const aim = {
                angleDeg: from.angle + (shot.angleDeg - from.angle) * ease,
                power: from.power + (shot.power - from.power) * ease,
                weaponId: shot.weaponId,
              };
              this.match.setAim(bot, aim);
              this.io.to(this.code).emit('aim', { ...aim, playerId: bot });
            }, i * 90),
          );
        }
        this.botTimers.push(
          setTimeout(() => {
            if (this.match.turnNumber === turnNumber) this.fire(bot, shot, false);
          }, steps * 90 + 350),
        );
      }, think),
    );
  }

  aim(player: PlayerId, aim: AimPayload, fromSocket: string): void {
    if (!this.match.setAim(player, aim)) return;
    const t = this.match.tanks[player];
    this.io.to(this.code).except(fromSocket).emit('aim', {
      playerId: player, angleDeg: t.angleDeg, power: t.power, weaponId: t.weaponId,
    });
  }

  move(player: PlayerId, dir: -1 | 1): void {
    const moved = this.match.move(player, dir, Date.now());
    if (moved) this.io.to(this.code).emit('moved', moved);
  }

  fire(player: PlayerId, aim: AimPayload, auto: boolean): boolean {
    const partial = this.match.fire(player, aim, auto);
    if (!partial) return false;
    this.clearTurnTimer();
    this.touch();
    const shot: ShotResult = { ...partial, after: this.view() };
    this.io.to(this.code).emit('shot', shot);
    this.resolveTimer = setTimeout(() => {
      this.resolveTimer = null;
      this.match.completeResolve(Date.now());
      this.broadcast();
      this.scheduleTurn();
    }, shot.durationMs + POST_SHOT_PAUSE_MS);
    return true;
  }

  emote(player: PlayerId, emote: EmoteId): void {
    const slot = this.slots[player];
    if (!slot || Date.now() - slot.lastEmoteAt < 1500) return;
    slot.lastEmoteAt = Date.now();
    this.io.to(this.code).emit('emote', { playerId: player, emote });
  }

  requestRematch(player: PlayerId): void {
    if (this.match.phase !== 'ended') return;
    this.rematch[player] = true;
    for (const id of PLAYER_IDS) if (this.slots[id]?.isBot) this.rematch[id] = true;
    if (this.rematch.p1 && this.rematch.p2 && this.isConnected('p1') && this.isConnected('p2')) {
      this.matchId++;
      this.startMatch();
    } else {
      this.broadcast();
    }
  }

  forfeit(player: PlayerId, reason: 'forfeit' | 'disconnect'): void {
    if (this.match.phase === 'waiting' || this.match.phase === 'ended') return;
    this.clearTimers();
    this.match.forfeit(player, reason);
    this.broadcast();
    this.onMatchEnded();
  }

  private onMatchEnded(): void {
    this.clearTurnTimer();
    // Bots always want a rematch.
    for (const id of PLAYER_IDS) if (this.slots[id]?.isBot) this.rematch[id] = true;
  }

  // ---------- connection lifecycle ----------

  handleDisconnect(player: PlayerId): void {
    const slot = this.slots[player];
    if (!slot) return;
    slot.socketId = null;
    this.touch();

    // Lobby that hasn't started: free the slot straight away.
    if (this.match.phase === 'waiting') {
      this.slots[player] = null;
      if (this.humanCount() === 0) this.onEmpty(this);
      return;
    }

    if (this.humanCount(true) === 0 && this.mode !== 'bot' && this.match.phase === 'ended') {
      this.onEmpty(this);
      return;
    }

    slot.disconnectDeadline = Date.now() + DISCONNECT_GRACE_MS;
    slot.disconnectTimer = setTimeout(() => {
      slot.disconnectTimer = undefined;
      slot.disconnectDeadline = undefined;
      if (slot.socketId) return;
      if (this.humanCount(true) === 0) {
        this.onEmpty(this);
        return;
      }
      this.forfeit(player, 'disconnect');
      this.notice(`${slot.name} didn't come back.`, 'warn');
    }, DISCONNECT_GRACE_MS);

    this.notice(`${slot.name} disconnected. Waiting ${DISCONNECT_GRACE_MS / 1000}s for them to return…`, 'warn');
    this.broadcast();
  }

  handleResume(player: PlayerId, socketId: string): void {
    const slot = this.slots[player];
    if (!slot) return;
    if (slot.disconnectTimer) clearTimeout(slot.disconnectTimer);
    slot.disconnectTimer = undefined;
    slot.disconnectDeadline = undefined;
    slot.socketId = socketId;
    this.touch();
    this.io.to(this.code).except(socketId).emit('notice', { message: `${slot.name} is back!`, tone: 'info' });
  }

  /** Explicit leave: forfeits a running match and frees the slot. */
  handleLeave(player: PlayerId): void {
    const slot = this.slots[player];
    if (!slot) return;
    if (slot.disconnectTimer) clearTimeout(slot.disconnectTimer);
    const running = this.match.phase === 'playing' || this.match.phase === 'resolving';
    if (running) {
      this.forfeit(player, 'forfeit');
      this.notice(`${slot.name} left the battle.`, 'warn');
    }
    if (this.match.phase === 'waiting') this.slots[player] = null;
    else slot.socketId = null;
    this.rematch[player] = false;
    const opp = this.slots[otherPlayer(player)];
    if (this.humanCount(true) === 0) this.onEmpty(this);
    else if (this.match.phase === 'ended' && opp && !opp.isBot) {
      this.notice(`${slot.name} left the room.`, 'info');
      this.broadcast();
    }
  }

  // ---------- housekeeping ----------

  touch(): void {
    this.lastActivity = Date.now();
  }

  private clearTurnTimer(): void {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.turnTimer = null;
    for (const t of this.botTimers) clearTimeout(t);
    this.botTimers = [];
  }

  private clearTimers(): void {
    this.clearTurnTimer();
    if (this.resolveTimer) clearTimeout(this.resolveTimer);
    this.resolveTimer = null;
  }

  dispose(): void {
    this.disposed = true;
    this.clearTimers();
    for (const id of PLAYER_IDS) {
      const s = this.slots[id];
      if (s?.disconnectTimer) clearTimeout(s.disconnectTimer);
    }
  }
}
