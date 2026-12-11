// Cosmetic tank paint jobs. Unlocked by winning battles (tracked per browser).

import type { PlayerId } from './types';

export interface SkinDef {
  id: string;
  name: string;
  hull: string;
  hullDark: string;
  hullLight: string;
  barrel: string;
  /** Wins needed to unlock. */
  unlockWins: number;
}

export const SKINS: readonly SkinDef[] = [
  { id: 'cobalt', name: 'Cobalt', hull: '#3d8bff', hullDark: '#1f4fa8', hullLight: '#9cc6ff', barrel: '#2a63c4', unlockWins: 0 },
  { id: 'crimson', name: 'Crimson', hull: '#ff5a5a', hullDark: '#a82424', hullLight: '#ffb0a0', barrel: '#c43a3a', unlockWins: 0 },
  { id: 'jungle', name: 'Jungle', hull: '#5fb84a', hullDark: '#2f6b25', hullLight: '#b9e8a2', barrel: '#3f8a31', unlockWins: 1 },
  { id: 'desert', name: 'Desert', hull: '#d9b26a', hullDark: '#8a6a32', hullLight: '#f6e2b4', barrel: '#a8844a', unlockWins: 2 },
  { id: 'arctic', name: 'Arctic', hull: '#e6f2fb', hullDark: '#8aa6bd', hullLight: '#ffffff', barrel: '#9fb6c9', unlockWins: 3 },
  { id: 'shadow', name: 'Shadow', hull: '#5a4f7a', hullDark: '#231d36', hullLight: '#a89ad0', barrel: '#3a3152', unlockWins: 5 },
  { id: 'lava', name: 'Lava', hull: '#ff7a1f', hullDark: '#5a1d08', hullLight: '#ffd08a', barrel: '#2b1a14', unlockWins: 8 },
  { id: 'neon', name: 'Neon', hull: '#ff3fb4', hullDark: '#6b1b8f', hullLight: '#7ff6ff', barrel: '#2ad4e8', unlockWins: 12 },
  { id: 'royal', name: 'Royal Gold', hull: '#ffc83d', hullDark: '#9a6a0c', hullLight: '#fff1b8', barrel: '#c9921c', unlockWins: 20 },
];

export const DEFAULT_SKINS: Record<PlayerId, string> = { p1: 'cobalt', p2: 'crimson' };

const SKIN_MAP = new Map(SKINS.map((s) => [s.id, s]));

export function isSkinId(v: unknown): v is string {
  return typeof v === 'string' && SKIN_MAP.has(v);
}

export function getSkin(id: string | undefined, fallback: PlayerId = 'p1'): SkinDef {
  return SKIN_MAP.get(id ?? '') ?? SKIN_MAP.get(DEFAULT_SKINS[fallback])!;
}

/** Both tanks wearing the same paint would be confusing: p2 switches. */
export function resolveSkins(p1: string | undefined, p2: string | undefined): Record<PlayerId, SkinDef> {
  const a = getSkin(p1, 'p1');
  let b = getSkin(p2, 'p2');
  if (a.id === b.id) b = getSkin(a.id === 'crimson' ? 'cobalt' : 'crimson');
  return { p1: a, p2: b };
}
