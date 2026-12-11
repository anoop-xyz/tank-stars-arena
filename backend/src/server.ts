// HTTP + Socket.IO server. Validates every client intent, maps sockets to
// seats and forwards to the Room. Optionally serves the built frontend so the
// whole game can be deployed as a single service.

import compression from 'compression';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { Server, type Socket } from 'socket.io';
import {
  EMOTES,
  NAME_MAX_LENGTH,
  type AimPayload,
  type BotDifficulty,
  type ClientToServerEvents,
  type EmoteId,
  type PlayerId,
  type ServerToClientEvents,
  isSkinId,
} from '../../shared';
import { RoomManager } from './rooms/RoomManager';
import type { Room, Slot } from './rooms/Room';
import { log } from './log';

type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

export interface ServerOptions {
  /** Comma-separated list of allowed origins, or '*' (default: same-origin + any in dev). */
  clientOrigin?: string;
  /** Directory with the built frontend to serve (skipped if missing). */
  staticDir?: string;
}

export function createGameServer(opts: ServerOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(compression());

  const httpServer = http.createServer(app);
  const origins = parseOrigins(opts.clientOrigin);
  const io: Server<ClientToServerEvents, ServerToClientEvents> = new Server(httpServer, {
    cors: { origin: origins, methods: ['GET', 'POST'] },
    maxHttpBufferSize: 16 * 1024,
    pingInterval: 10_000,
    pingTimeout: 8_000,
  });
  const rooms = new RoomManager(io);

  app.get('/health', (_req, res) => {
    res.json({ ok: true, uptime: Math.round(process.uptime()), rooms: rooms.roomCount, online: io.engine.clientsCount });
  });

  if (opts.staticDir && fs.existsSync(path.join(opts.staticDir, 'index.html'))) {
    const dir = opts.staticDir;
    app.use('/assets', express.static(path.join(dir, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use(express.static(dir, { index: false, maxAge: '1h' }));
    app.get('*', (_req, res) => res.sendFile(path.join(dir, 'index.html')));
    log.info(`serving frontend from ${dir}`);
  }

  const sweeper = setInterval(() => rooms.sweep(), 60_000);
  const statsTicker = setInterval(() => io.emit('stats', { online: io.engine.clientsCount, rooms: rooms.roomCount }), 15_000);

  io.on('connection', (socket: GameSocket) => {
    const limiter = rateLimiter(60, 90);
    socket.use((_packet, next) => (limiter() ? next() : undefined));
    socket.emit('stats', { online: io.engine.clientsCount, rooms: rooms.roomCount });

    const seated = (): { room: Room; playerId: PlayerId } | null => rooms.roomOf(socket.id);

    const joinSocket = (room: Room, playerId: PlayerId, slot: Slot, sock: GameSocket = socket) => {
      sock.join(room.code);
      sock.emit('joined', { code: room.code, playerId, token: slot.token, room: room.view() });
    };

    /** Leave whatever room/queue this socket is in before starting something new. */
    const leaveCurrent = () => {
      rooms.dequeue(socket.id);
      const cur = seated();
      if (!cur) return;
      socket.leave(cur.room.code);
      rooms.unseat(socket.id);
      cur.room.handleLeave(cur.playerId);
    };

    // The chosen paint job rides on the socket; Room.addHuman reads it.
    const takeSkin = (p: { skin?: unknown } | undefined) => {
      socket.data.skin = isSkinId(p?.skin) ? p.skin : undefined;
    };

    socket.on('createRoom', (p) => {
      takeSkin(p);
      leaveCurrent();
      const { room, playerId, slot } = rooms.createPrivate(socket.id, cleanName(p?.name));
      joinSocket(room, playerId, slot);
      log.info(`room ${room.code} created`);
    });

    socket.on('joinRoom', (p) => {
      takeSkin(p);
      const code = typeof p?.code === 'string' ? p.code.replace(/\D/g, '').slice(0, 6) : '';
      const current = seated();
      if (current?.room.code === code) return;
      const res = rooms.joinPrivate(code, socket.id, cleanName(p?.name));
      if ('error' in res) {
        socket.emit('notice', { message: res.error ?? 'Could not join.', tone: 'error' });
        return;
      }
      if (current) {
        // Re-seat: leave the previous room first, then confirm the new one.
        socket.leave(current.room.code);
        current.room.handleLeave(current.playerId);
        rooms.seat(socket.id, res.room, res.playerId);
      }
      joinSocket(res.room, res.playerId, res.slot);
      res.room.notice(`${res.slot.name} joined the battle!`);
      if (res.room.isFull()) res.room.startMatch();
    });

    socket.on('playBot', (p) => {
      takeSkin(p);
      leaveCurrent();
      const difficulty: BotDifficulty = ['easy', 'normal', 'hard'].includes(p?.difficulty) ? p.difficulty : 'normal';
      const { room, playerId, slot } = rooms.createBotGame(socket.id, cleanName(p?.name), difficulty);
      joinSocket(room, playerId, slot);
      room.startMatch();
    });

    socket.on('quickMatch', (p) => {
      takeSkin(p);
      leaveCurrent();
      const paired = rooms.enqueue(socket.id, cleanName(p?.name));
      if (!paired) {
        socket.emit('queue', { searching: true });
        return;
      }
      for (const s of paired.seats) {
        const sock = io.sockets.sockets.get(s.socketId);
        if (!sock) continue;
        sock.emit('queue', { searching: false });
        joinSocket(paired.room, s.playerId, s.slot, sock);
      }
      paired.room.startMatch();
    });

    socket.on('cancelQueue', () => {
      rooms.dequeue(socket.id);
      socket.emit('queue', { searching: false });
    });

    socket.on('resume', (p, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      const room = typeof p?.code === 'string' ? rooms.get(p.code) : undefined;
      const playerId = room && (['p1', 'p2'] as PlayerId[]).find((id) => {
        const s = room.slots[id];
        return s && !s.isBot && typeof p.token === 'string' && s.token === p.token;
      });
      if (!room || !playerId) return reply(false);
      const slot = room.slots[playerId]!;
      if (slot.socketId && slot.socketId !== socket.id) {
        const old = io.sockets.sockets.get(slot.socketId);
        rooms.unseat(slot.socketId);
        old?.leave(room.code);
      }
      rooms.seat(socket.id, room, playerId);
      room.handleResume(playerId, socket.id);
      joinSocket(room, playerId, slot);
      room.broadcast();
      reply(true);
    });

    socket.on('leave', () => leaveCurrent());

    socket.on('aim', (p) => {
      const s = seated();
      const aim = cleanAim(p);
      if (s && aim) s.room.aim(s.playerId, aim, socket.id);
    });

    socket.on('move', (p) => {
      const s = seated();
      if (s && (p?.dir === 1 || p?.dir === -1)) s.room.move(s.playerId, p.dir);
    });

    socket.on('fire', (p) => {
      const s = seated();
      const aim = cleanAim(p);
      if (!s || !aim) return;
      if (!s.room.fire(s.playerId, aim, false)) {
        socket.emit('notice', { message: "Can't fire right now.", tone: 'warn' });
      }
    });

    socket.on('emote', (p) => {
      const s = seated();
      if (s && EMOTES.includes(p?.emote as EmoteId)) s.room.emote(s.playerId, p.emote as EmoteId);
    });

    socket.on('rematch', () => {
      const s = seated();
      s?.room.requestRematch(s.playerId);
    });

    socket.on('forfeit', () => {
      const s = seated();
      s?.room.forfeit(s.playerId, 'forfeit');
    });

    socket.on('disconnect', () => {
      rooms.dequeue(socket.id);
      const s = seated();
      rooms.unseat(socket.id);
      if (s && s.room.slots[s.playerId]?.socketId === socket.id) s.room.handleDisconnect(s.playerId);
    });
  });

  return {
    app,
    io,
    httpServer,
    rooms,
    listen(port: number): Promise<number> {
      return new Promise((resolve) => {
        httpServer.listen(port, () => {
          const addr = httpServer.address();
          resolve(typeof addr === 'object' && addr ? addr.port : port);
        });
      });
    },
    async close(): Promise<void> {
      clearInterval(sweeper);
      clearInterval(statsTicker);
      rooms.disposeAll();
      await new Promise<void>((resolve) => io.close(() => resolve()));
    },
  };
}

function parseOrigins(value: string | undefined): string[] | boolean {
  if (!value || value === '*') return true; // reflect request origin
  return value.split(',').map((s) => s.trim()).filter(Boolean);
}

function cleanName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, NAME_MAX_LENGTH) : '';
  return name || `Tanker${Math.floor(100 + Math.random() * 900)}`;
}

function cleanAim(p: unknown): AimPayload | null {
  if (!p || typeof p !== 'object') return null;
  const { angleDeg, power, weaponId } = p as Record<string, unknown>;
  if (typeof angleDeg !== 'number' || !Number.isFinite(angleDeg)) return null;
  if (typeof power !== 'number' || !Number.isFinite(power)) return null;
  if (typeof weaponId !== 'string') return null;
  return { angleDeg: Math.max(0, Math.min(180, angleDeg)), power: Math.max(0, Math.min(100, power)), weaponId };
}

/** Token bucket: `rate` events/sec sustained, `burst` max. */
function rateLimiter(rate: number, burst: number) {
  let tokens = burst;
  let last = Date.now();
  return () => {
    const now = Date.now();
    tokens = Math.min(burst, tokens + ((now - last) / 1000) * rate);
    last = now;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}
