// Single Socket.IO connection for the whole app. Server events update the
// session store (durable state) or the game emitter (transient events).
// Every method here is an *intent*; the server decides what actually happens.

import { io, type Socket } from 'socket.io-client';
import type {
  AimPayload,
  BotDifficulty,
  ClientToServerEvents,
  EmoteId,
  EmotePayload,
  JoinedPayload,
  PlayerId,
  RoomView,
  ServerToClientEvents,
  ShotResult,
  TankMovedPayload,
} from '@shared';
import { Emitter } from './emitter';
import { toast, useSession } from '@/store/session';
import { useAim } from '@/store/aim';
import { useSettings } from '@/store/settings';
import { newlyUnlocked, useProfile } from '@/store/profile';
import { sound } from '@/audio/sound';

export const gameEvents = new Emitter<{
  shot: ShotResult;
  aim: AimPayload & { playerId: PlayerId };
  moved: TankMovedPayload;
  emote: EmotePayload;
}>();

const SESSION_KEY = 'tsa-seat';
const serverUrl = (import.meta.env.VITE_SERVER_URL as string | undefined) || undefined;

const socketOptions = { autoConnect: true, reconnectionDelay: 500, reconnectionDelayMax: 4000 };
const socket: Socket<ServerToClientEvents, ClientToServerEvents> = serverUrl
  ? io(serverUrl, socketOptions)
  : io(socketOptions); // same origin (Vite proxy in dev, single-service deploy in prod)

const set = useSession.setState;
const name = () => useSettings.getState().name.trim();
const skin = () => useProfile.getState().skin;

function saveSeat(code: string, token: string) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code, token }));
}
function loadSeat(): { code: string; token: string } | null {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) ?? 'null');
  } catch {
    return null;
  }
}
function clearSeat() {
  sessionStorage.removeItem(SESSION_KEY);
}

function applyRoom(room: RoomView) {
  const s = useSession.getState();
  const patch: Partial<ReturnType<typeof useSession.getState>> = {
    room,
    clockOffset: room.serverNow - Date.now(),
  };
  if (room.phase !== 'waiting' && (s.screen === 'lobby' || s.screen === 'searching')) patch.screen = 'game';
  set(patch);
  if (room.phase === 'ended' && room.winner && s.playerId) recordResult(room, s.playerId, room.winner === s.playerId);
}

/** Count each finished match once towards the local record (unlocks paints). */
function recordResult(room: RoomView, me: string, won: boolean) {
  const profile = useProfile.getState();
  const before = profile.wins;
  profile.record(`${room.code}:${room.matchId}:${me}`, won);
  const after = useProfile.getState().wins;
  if (after > before) {
    for (const s of newlyUnlocked(after)) toast(`New paint unlocked: ${s.name}! Equip it in the Vault.`, 'info', 5000);
  }
}

// ---------- server -> client ----------

socket.on('connect', () => {
  const seat = loadSeat();
  if (!seat) {
    set({ connection: 'online' });
    return;
  }
  socket.emit('resume', seat, (ok) => {
    set({ connection: 'online' });
    if (!ok) {
      clearSeat();
      const s = useSession.getState();
      if (s.screen !== 'menu') {
        set({ screen: 'menu', room: null, code: null, playerId: null });
        toast('That match is no longer available.', 'warn');
      }
    }
  });
});

socket.on('disconnect', () => set({ connection: 'offline' }));
socket.io.on('reconnect_attempt', () => set({ connection: 'connecting' }));

socket.on('joined', (p: JoinedPayload) => {
  saveSeat(p.code, p.token);
  const me = p.room.tanks[p.playerId];
  useAim.getState().set({ angleDeg: me.angleDeg, power: me.power, weaponId: me.weaponId, firing: false });
  set({ code: p.code, playerId: p.playerId, screen: p.room.phase === 'waiting' ? 'lobby' : 'game', pendingJoinCode: null });
  applyRoom(p.room);
});

socket.on('room', applyRoom);

socket.on('shot', (shot) => {
  useAim.getState().set({ firing: false });
  // The scene must start the playback first: it then defers this post-shot
  // state until the animation finishes (otherwise craters would appear early).
  gameEvents.emit('shot', shot);
  applyRoom(shot.after);
});
socket.on('aim', (p) => gameEvents.emit('aim', p));
socket.on('moved', (p) => gameEvents.emit('moved', p));
socket.on('emote', (p) => {
  sound.pop();
  gameEvents.emit('emote', p);
});

socket.on('notice', ({ message, tone }) => {
  if (tone === 'error') useAim.getState().set({ firing: false });
  toast(message, tone);
});

socket.on('queue', ({ searching }) => {
  const s = useSession.getState();
  if (searching) set({ screen: 'searching' });
  else if (s.screen === 'searching') set({ screen: 'menu' });
});

socket.on('stats', ({ online }) => set({ online }));

// ---------- client -> server ----------

let lastAimSent = 0;
let aimTimer: ReturnType<typeof setTimeout> | null = null;
let moveTimer: ReturnType<typeof setInterval> | null = null;

export const net = {
  createRoom: () => socket.emit('createRoom', { name: name(), skin: skin() }),
  joinRoom: (code: string) => socket.emit('joinRoom', { code, name: name(), skin: skin() }),
  playBot: (difficulty: BotDifficulty) => socket.emit('playBot', { name: name(), skin: skin(), difficulty }),
  quickMatch: () => socket.emit('quickMatch', { name: name(), skin: skin() }),
  cancelQueue: () => socket.emit('cancelQueue'),

  leave() {
    socket.emit('leave');
    clearSeat();
    net.stopMove();
    set({ screen: 'menu', room: null, code: null, playerId: null });
  },

  /** Throttled aim broadcast (~15/s) with a trailing update. */
  sendAim() {
    const send = () => {
      lastAimSent = Date.now();
      const { angleDeg, power, weaponId } = useAim.getState();
      socket.emit('aim', { angleDeg, power, weaponId });
    };
    const wait = 66 - (Date.now() - lastAimSent);
    if (wait <= 0) send();
    else if (!aimTimer) {
      aimTimer = setTimeout(() => {
        aimTimer = null;
        send();
      }, wait);
    }
  },

  fire() {
    const aim = useAim.getState();
    if (aim.firing) return;
    aim.set({ firing: true });
    net.stopMove();
    socket.emit('fire', { angleDeg: aim.angleDeg, power: aim.power, weaponId: aim.weaponId });
    // Safety: re-enable the button if the server never answers.
    setTimeout(() => useAim.getState().firing && useAim.getState().set({ firing: false }), 4000);
  },

  startMove(dir: -1 | 1) {
    net.stopMove();
    socket.emit('move', { dir });
    moveTimer = setInterval(() => socket.emit('move', { dir }), 34);
  },

  stopMove() {
    if (moveTimer) clearInterval(moveTimer);
    moveTimer = null;
  },

  emote: (emote: EmoteId) => socket.emit('emote', { emote }),
  rematch: () => socket.emit('rematch'),
  forfeit: () => socket.emit('forfeit'),
};
