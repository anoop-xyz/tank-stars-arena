// Owns all rooms, the socket -> seat index and the quick-match queue.

import { randomInt } from 'node:crypto';
import type { BotDifficulty, GameMode, PlayerId } from '../../../shared';
import { Room, type GameServer } from './Room';

export interface Seat {
  code: string;
  playerId: PlayerId;
}

interface QueueEntry {
  socketId: string;
  name: string;
}

const IDLE_ROOM_MS = 1000 * 60 * 60; // drop rooms idle for an hour

export class RoomManager {
  private rooms = new Map<string, Room>();
  private seats = new Map<string, Seat>();
  private queue: QueueEntry[] = [];

  constructor(private io: GameServer) {}

  get roomCount(): number {
    return this.rooms.size;
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  seatOf(socketId: string): Seat | undefined {
    return this.seats.get(socketId);
  }

  roomOf(socketId: string): { room: Room; playerId: PlayerId } | null {
    const seat = this.seats.get(socketId);
    if (!seat) return null;
    const room = this.rooms.get(seat.code);
    return room ? { room, playerId: seat.playerId } : null;
  }

  private newCode(): string {
    for (;;) {
      const code = String(randomInt(100000, 1000000));
      if (!this.rooms.has(code)) return code;
    }
  }

  private create(mode: GameMode): Room {
    const room = new Room(this.io, this.newCode(), mode, (r) => this.remove(r.code));
    this.rooms.set(room.code, room);
    return room;
  }

  seat(socketId: string, room: Room, playerId: PlayerId): void {
    this.seats.set(socketId, { code: room.code, playerId });
  }

  unseat(socketId: string): void {
    this.seats.delete(socketId);
  }

  createPrivate(socketId: string, name: string) {
    const room = this.create('private');
    const slot = room.addHuman('p1', socketId, name);
    this.seat(socketId, room, 'p1');
    return { room, playerId: 'p1' as PlayerId, slot };
  }

  joinPrivate(code: string, socketId: string, name: string) {
    const room = this.rooms.get(code);
    if (!room || room.mode !== 'private') return { error: 'No room with that code. Check the digits and try again.' } as const;
    const open = room.openSlot();
    if (!open || room.match.phase !== 'waiting') return { error: 'That room is already full.' } as const;
    const slot = room.addHuman(open, socketId, name);
    this.seat(socketId, room, open);
    return { room, playerId: open, slot } as const;
  }

  createBotGame(socketId: string, name: string, difficulty: BotDifficulty) {
    const room = this.create('bot');
    const slot = room.addHuman('p1', socketId, name);
    room.addBot('p2', difficulty);
    this.seat(socketId, room, 'p1');
    return { room, playerId: 'p1' as PlayerId, slot };
  }

  /** Returns a paired room when an opponent was waiting, otherwise queues. */
  enqueue(socketId: string, name: string) {
    this.dequeue(socketId);
    const isLive = (id: string) => this.io.sockets.sockets.has(id);
    this.queue = this.queue.filter((q) => isLive(q.socketId));
    const opponent = this.queue.shift();
    if (!opponent) {
      this.queue.push({ socketId, name });
      return null;
    }
    const room = this.create('quick');
    const a = room.addHuman('p1', opponent.socketId, opponent.name);
    const b = room.addHuman('p2', socketId, name);
    this.seat(opponent.socketId, room, 'p1');
    this.seat(socketId, room, 'p2');
    return { room, seats: [{ socketId: opponent.socketId, playerId: 'p1' as PlayerId, slot: a }, { socketId, playerId: 'p2' as PlayerId, slot: b }] };
  }

  dequeue(socketId: string): boolean {
    const before = this.queue.length;
    this.queue = this.queue.filter((q) => q.socketId !== socketId);
    return this.queue.length !== before;
  }

  remove(code: string): void {
    const room = this.rooms.get(code);
    if (!room) return;
    room.dispose();
    this.rooms.delete(code);
    for (const [sid, seat] of this.seats) if (seat.code === code) this.seats.delete(sid);
  }

  sweep(now = Date.now()): void {
    for (const room of [...this.rooms.values()]) {
      if (now - room.lastActivity > IDLE_ROOM_MS) this.remove(room.code);
    }
  }

  disposeAll(): void {
    for (const code of [...this.rooms.keys()]) this.remove(code);
    this.queue = [];
  }
}
