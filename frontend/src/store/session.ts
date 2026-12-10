// Session store: connection status, which screen is showing, the seat we hold
// and the latest authoritative room view from the server.

import { create } from 'zustand';
import type { PlayerId, RoomView } from '@shared';

export type Screen = 'menu' | 'lobby' | 'searching' | 'game';
export type Connection = 'connecting' | 'online' | 'offline';

export interface Toast {
  id: number;
  message: string;
  tone: 'info' | 'warn' | 'error' | 'success';
}

interface SessionState {
  connection: Connection;
  screen: Screen;
  code: string | null;
  playerId: PlayerId | null;
  room: RoomView | null;
  clockOffset: number; // serverTime - localTime
  online: number;
  toasts: Toast[];
  pendingJoinCode: string | null; // from an invite link
}

let toastId = 0;

export const useSession = create<SessionState>(() => ({
  connection: 'connecting',
  screen: 'menu',
  code: null,
  playerId: null,
  room: null,
  clockOffset: 0,
  online: 0,
  toasts: [],
  pendingJoinCode: null,
}));

export function toast(message: string, tone: Toast['tone'] = 'info', ms = 3500): void {
  const id = ++toastId;
  useSession.setState((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, tone }] }));
  setTimeout(() => useSession.setState((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), ms);
}

export const serverNow = () => Date.now() + useSession.getState().clockOffset;

/** Live, animation-synchronised values the HUD shows (owned by the scene). */
interface DisplayState {
  hp: Record<PlayerId, number>;
  animating: boolean;
}

export const useDisplay = create<DisplayState>(() => ({
  hp: { p1: 1000, p2: 1000 },
  animating: false,
}));
