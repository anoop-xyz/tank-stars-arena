// Heightmap terrain: terrain[x] is the screen-y of the ground surface at
// column x (smaller y = higher ground). Values are kept as integers so the
// server and every client hold bit-identical terrain.

import { WORLD_HEIGHT, WORLD_WIDTH } from './constants';
import { mulberry32 } from './random';

const MIN_SURFACE = Math.round(WORLD_HEIGHT * 0.3);
const MAX_SURFACE = WORLD_HEIGHT - 40;

/** Spawn columns for both tanks (kept flat-ish by the generator). */
export const SPAWN_X = { p1: Math.round(WORLD_WIDTH * 0.14), p2: Math.round(WORLD_WIDTH * 0.86) } as const;

/**
 * Rolling hills built from a few sine octaves, with gentle plateaus at both
 * spawn points and a guaranteed rise somewhere in the middle so there is
 * always something to shoot over.
 */
export function generateTerrain(seed: number): number[] {
  const rand = mulberry32(seed);
  const baseline = WORLD_HEIGHT * (0.6 + rand() * 0.05);
  const octaves = [
    { amp: 50 + rand() * 70, freq: 0.0015 + rand() * 0.001, phase: rand() * Math.PI * 2 },
    { amp: 25 + rand() * 45, freq: 0.004 + rand() * 0.002, phase: rand() * Math.PI * 2 },
    { amp: 8 + rand() * 18, freq: 0.011 + rand() * 0.006, phase: rand() * Math.PI * 2 },
  ];
  const hillCenter = WORLD_WIDTH * (0.4 + rand() * 0.2);
  const hillWidth = 180 + rand() * 160;
  const hillHeight = 90 + rand() * 140;

  const raw = new Array<number>(WORLD_WIDTH);
  for (let x = 0; x < WORLD_WIDTH; x++) {
    let h = 0;
    for (const o of octaves) h += Math.sin(x * o.freq + o.phase) * o.amp;
    const d = (x - hillCenter) / hillWidth;
    h += Math.exp(-d * d) * hillHeight;
    raw[x] = baseline - h;
  }

  // Flatten around each spawn so tanks start on stable ground.
  // Spawns are also kept above the bottom HUD band so tanks are never hidden.
  const maxSpawnY = WORLD_HEIGHT * 0.64;
  for (const sx of [SPAWN_X.p1, SPAWN_X.p2]) {
    const flatY = Math.min(raw[sx], maxSpawnY);
    for (let x = Math.max(0, sx - 150); x <= Math.min(WORLD_WIDTH - 1, sx + 150); x++) {
      const t = Math.min(1, Math.abs(x - sx) / 150);
      const w = 1 - t * t * (3 - 2 * t); // smoothstep
      raw[x] = raw[x] * (1 - w) + flatY * w;
    }
  }

  return raw.map((y) => Math.round(Math.max(MIN_SURFACE, Math.min(MAX_SURFACE, y))));
}

/** Ground surface y at x, linearly interpolated between columns. */
export function groundAt(terrain: readonly number[], x: number): number {
  if (x <= 0) return terrain[0];
  if (x >= WORLD_WIDTH - 1) return terrain[WORLD_WIDTH - 1];
  const x0 = Math.floor(x);
  const t = x - x0;
  return terrain[x0] * (1 - t) + terrain[x0 + 1] * t;
}

/** Surface slope (dy/dx) around x, used for bounces and tank tilt. */
export function slopeAt(terrain: readonly number[], x: number, span = 12): number {
  return (groundAt(terrain, x + span) - groundAt(terrain, x - span)) / (2 * span);
}

/** Carve a circular crater. Mutates terrain. */
export function carveCrater(terrain: number[], cx: number, cy: number, radius: number): void {
  if (radius <= 0) return;
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(WORLD_WIDTH - 1, Math.ceil(cx + radius));
  for (let x = minX; x <= maxX; x++) {
    const dx = x - cx;
    const half = Math.sqrt(Math.max(0, radius * radius - dx * dx));
    if (half <= 0) continue;
    const bottom = Math.round(Math.min(WORLD_HEIGHT, cy + half));
    if (terrain[x] < bottom) terrain[x] = bottom;
  }
}

/** Raise a rounded mound of earth centred on cx. Mutates terrain. */
export function raiseMound(terrain: number[], cx: number, radius: number): void {
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(WORLD_WIDTH - 1, Math.ceil(cx + radius));
  for (let x = minX; x <= maxX; x++) {
    const dx = x - cx;
    const half = Math.sqrt(Math.max(0, radius * radius - dx * dx));
    terrain[x] = Math.round(Math.max(MIN_SURFACE - 60, terrain[x] - half * 0.85));
  }
}
