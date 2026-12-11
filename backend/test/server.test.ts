// End-to-end: two real socket clients play through the server.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as connect, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, JoinedPayload, RoomView, ServerToClientEvents, ShotResult } from '../../shared';
import { createGameServer } from '../src/server';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

let server: ReturnType<typeof createGameServer>;
let url = '';
const clients: Client[] = [];

beforeAll(async () => {
  server = createGameServer();
  const port = await server.listen(0);
  url = `http://localhost:${port}`;
});

afterAll(async () => {
  for (const c of clients) c.close();
  await server.close();
});

function client(): Promise<Client> {
  const c: Client = connect(url, { transports: ['websocket'], forceNew: true });
  clients.push(c);
  return new Promise((resolve) => c.on('connect', () => resolve(c)));
}

function once<E extends keyof ServerToClientEvents>(c: Client, event: E, pred: (p: Parameters<ServerToClientEvents[E]>[0]) => boolean = () => true) {
  return new Promise<Parameters<ServerToClientEvents[E]>[0]>((resolve) => {
    const handler = (p: never) => {
      if (pred(p)) {
        c.off(event, handler as never);
        resolve(p);
      }
    };
    c.on(event, handler as never);
  });
}

describe('server', () => {
  it('private room: create, join, play a shot, rematch flow', async () => {
    const a = await client();
    const b = await client();

    const created = once(a, 'joined');
    a.emit('createRoom', { name: 'Alice' });
    const ja = (await created) as JoinedPayload;
    expect(ja.code).toMatch(/^\d{6}$/);
    expect(ja.room.phase).toBe('waiting');

    const started = once(a, 'room', (r) => (r as RoomView).phase === 'playing');
    const joined = once(b, 'joined');
    b.emit('joinRoom', { code: ja.code, name: 'Bob' });
    const jb = (await joined) as JoinedPayload;
    expect(jb.playerId).toBe('p2');
    const room = (await started) as RoomView;
    expect(room.tanks.p1.name).toBe('Alice');
    expect(room.tanks.p2.name).toBe('Bob');

    const shooter = room.currentTurn === 'p1' ? a : b;
    const shotP = once(a, 'shot');
    shooter.emit('fire', { angleDeg: room.currentTurn === 'p1' ? 50 : 130, power: 70, weaponId: 'basic_missile' });
    const shot = (await shotP) as ShotResult;
    expect(shot.projectiles.length).toBe(1);

    const next = (await once(a, 'room', (r) => (r as RoomView).turnNumber === 2)) as RoomView;
    expect(next.currentTurn).not.toBe(room.currentTurn);

    // Forfeit ends the match; the other player wins.
    const ended = once(a, 'room', (r) => (r as RoomView).phase === 'ended');
    shooter.emit('forfeit');
    const end = (await ended) as RoomView;
    expect(end.endReason).toBe('forfeit');
    expect(end.winner).toBe(room.currentTurn === 'p1' ? 'p2' : 'p1');

    const rematch = once(a, 'room', (r) => (r as RoomView).matchId === 2);
    a.emit('rematch');
    b.emit('rematch');
    const r2 = (await rematch) as RoomView;
    expect(r2.phase).toBe('playing');
  });

  it('rejects bad room codes and garbage input', async () => {
    const c = await client();
    const notice = once(c, 'notice');
    c.emit('joinRoom', { code: '000000', name: 'x' });
    expect((await notice).tone).toBe('error');
    // Garbage payloads must not crash the server.
    (c.emit as (...a: unknown[]) => void)('fire', null);
    (c.emit as (...a: unknown[]) => void)('aim', { angleDeg: 'NaN' });
    (c.emit as (...a: unknown[]) => void)('move', { dir: 99 });
    const res = await fetch(`${url}/health`);
    expect((await res.json()).ok).toBe(true);
  });

  it('bot game: bot takes its turn automatically', async () => {
    const c = await client();
    const joined = once(c, 'joined');
    c.emit('playBot', { name: 'Solo', skin: 'lava', difficulty: 'hard' });
    const j = (await joined) as JoinedPayload;
    expect(j.room.mode).toBe('bot');
    expect(j.room.tanks.p1.skin).toBe('lava');
    expect(j.room.tanks.p2.skin).toBe('shadow');
    expect(j.room.tanks.p2.isBot).toBe(true);
    expect(j.room.currentTurn).toBe('p1');
    c.emit('fire', { angleDeg: 50, power: 60, weaponId: 'basic_missile' });
    const botShot = (await once(c, 'shot', (s) => (s as ShotResult).shooter === 'p2')) as ShotResult;
    expect(botShot.projectiles.length + botShot.explosions.length).toBeGreaterThan(0);
  });

  it('quick match pairs two players and reconnect restores the seat', async () => {
    const a = await client();
    const b = await client();
    const searching = once(a, 'queue');
    a.emit('quickMatch', { name: 'Q1', skin: 'not-a-skin' });
    expect((await searching).searching).toBe(true);
    const ja = once(a, 'joined');
    const jb = once(b, 'joined');
    b.emit('quickMatch', { name: 'Q2' });
    const pa = (await ja) as JoinedPayload;
    await jb;
    expect(pa.room.tanks.p1.skin).toBe('cobalt'); // unknown paint falls back

    a.disconnect();
    const a2 = await client();
    const ok = await new Promise<boolean>((resolve) => a2.emit('resume', { code: pa.code, token: pa.token }, resolve));
    expect(ok).toBe(true);
    const bad = await new Promise<boolean>((resolve) => a2.emit('resume', { code: pa.code, token: 'nope' }, resolve));
    expect(bad).toBe(false);
  });
});
