// Wire protocol shared by server and client. The server only ever sends these
// "view" shapes (never socket ids or reconnect tokens of other players).

import type { EmoteId } from './constants';

export type PlayerId = 'p1' | 'p2';
export const PLAYER_IDS: readonly PlayerId[] = ['p1', 'p2'];
export const otherPlayer = (id: PlayerId): PlayerId => (id === 'p1' ? 'p2' : 'p1');

export interface Vec2 {
  x: number;
  y: number;
}

export type GameMode = 'private' | 'quick' | 'bot';
export type BotDifficulty = 'easy' | 'normal' | 'hard';
export type GamePhase = 'waiting' | 'playing' | 'resolving' | 'ended';
export type EndReason = 'destroyed' | 'forfeit' | 'disconnect' | 'draw';

export interface TankView {
  id: PlayerId;
  name: string;
  /** Cosmetic paint job id (see skins.ts). */
  skin: string;
  isBot: boolean;
  connected: boolean;
  x: number;
  y: number; // ground contact point
  angleDeg: number; // 0 = right, 90 = up, 180 = left
  power: number; // 0..100
  health: number;
  fuel: number;
  weaponId: string;
  cooldowns: Record<string, number>;
  frozen: boolean;
}

export interface FireZone {
  x: number;
  radius: number;
  turnsLeft: number;
  owner: PlayerId;
}

export interface PlayerStats {
  shots: number;
  hits: number;
  damageDealt: number;
  biggestHit: number;
  healed: number;
}

export interface TurnEvent {
  target: PlayerId;
  amount: number; // positive = damage
  kind: 'burn';
}

export interface RoomView {
  code: string;
  mode: GameMode;
  matchId: number;
  theme: number; // visual theme index (sky / ground palette)
  phase: GamePhase;
  terrain: number[];
  tanks: Record<PlayerId, TankView>;
  currentTurn: PlayerId;
  turnNumber: number;
  turnEndsAt: number | null; // server epoch ms
  serverNow: number; // server epoch ms when this view was built (for clock sync)
  wind: number; // -1..1
  fireZones: FireZone[];
  winner: PlayerId | null;
  endReason: EndReason | null;
  stats: Record<PlayerId, PlayerStats>;
  rematch: Record<PlayerId, boolean>;
  turnEvents: TurnEvent[]; // things that happened at the start of this turn
  disconnectDeadline: number | null; // server epoch ms a disconnected player forfeits at
}

// ---- Shot timeline ----

export interface ProjectileTrack {
  weaponId: string;
  path: Vec2[]; // sampled at SAMPLE_RATE
  startMs: number; // when this projectile appears (ms after shot start)
  style: 'missile' | 'bomblet' | 'bomb' | 'laser';
}

export interface DamageEvent {
  target: PlayerId;
  amount: number; // positive = damage, negative = heal
  critical: boolean;
  directHit: boolean;
}

export interface ExplosionEvent {
  atMs: number;
  x: number;
  y: number;
  radius: number;
  weaponId: string;
  effect: 'blast' | 'dirt' | 'freeze' | 'napalm' | 'heal' | 'fizzle';
  big: boolean;
  damage: DamageEvent[];
}

export interface FallEvent {
  target: PlayerId;
  fromY: number;
  toY: number;
  damage: number;
}

export interface ShotResult {
  shooter: PlayerId;
  weaponId: string;
  angleDeg: number;
  power: number;
  auto: boolean; // fired by the turn timer
  projectiles: ProjectileTrack[];
  explosions: ExplosionEvent[];
  falls: FallEvent[];
  durationMs: number;
  after: RoomView; // authoritative state once the shot has fully resolved
}

// ---- Socket payloads ----

export interface JoinedPayload {
  code: string;
  playerId: PlayerId;
  token: string;
  room: RoomView;
}

export interface AimPayload {
  angleDeg: number;
  power: number;
  weaponId: string;
}

export interface TankMovedPayload {
  id: PlayerId;
  x: number;
  y: number;
  fuel: number;
}

export interface EmotePayload {
  playerId: PlayerId;
  emote: EmoteId;
}

export interface ServerToClientEvents {
  joined: (p: JoinedPayload) => void;
  room: (room: RoomView) => void;
  shot: (shot: ShotResult) => void;
  aim: (p: AimPayload & { playerId: PlayerId }) => void;
  moved: (p: TankMovedPayload) => void;
  emote: (p: EmotePayload) => void;
  notice: (p: { message: string; tone: 'info' | 'warn' | 'error' }) => void;
  queue: (p: { searching: boolean; position?: number }) => void;
  stats: (p: { online: number; rooms: number }) => void;
}

export interface ClientToServerEvents {
  createRoom: (p: { name: string; skin?: string }) => void;
  joinRoom: (p: { code: string; name: string; skin?: string }) => void;
  playBot: (p: { name: string; skin?: string; difficulty: BotDifficulty }) => void;
  quickMatch: (p: { name: string; skin?: string }) => void;
  cancelQueue: () => void;
  resume: (p: { code: string; token: string }, ack: (ok: boolean) => void) => void;
  leave: () => void;
  aim: (p: AimPayload) => void;
  move: (p: { dir: -1 | 1 }) => void;
  fire: (p: AimPayload) => void;
  emote: (p: { emote: string }) => void;
  rematch: () => void;
  forfeit: () => void;
}
