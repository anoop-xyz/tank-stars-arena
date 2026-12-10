// Deterministic projectile simulation (fixed-step semi-implicit Euler). The
// server runs it authoritatively; the client runs the very same code for the
// aim preview, so what you see is exactly what the server will compute.

import {
  ARMING_TIME,
  GRAVITY,
  MAX_LAUNCH_SPEED,
  MAX_SIM_TIME,
  MIN_LAUNCH_SPEED,
  MUZZLE_LENGTH,
  SAMPLE_EVERY_STEPS,
  SIM_STEP,
  TANK_BODY_CENTER_Y,
  TANK_HIT_RADIUS,
  TURRET_PIVOT_Y,
  WIND_ACCEL,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import { groundAt, slopeAt } from './terrain';
import type { PlayerId, Vec2 } from './types';
import type { WeaponDef } from './weapons';

export interface SimTank {
  id: PlayerId;
  x: number;
  y: number;
  alive: boolean;
}

export interface SimInput {
  x: number;
  y: number;
  vx: number;
  vy: number;
  weapon: WeaponDef;
  terrain: readonly number[];
  tanks: readonly SimTank[];
  wind: number;
  shooter?: PlayerId;
  /** Stop when the projectile reaches the top of its arc (split weapons). */
  stopAtApex?: boolean;
  /** Steer toward this point after the apex (guided weapons). */
  homingTarget?: Vec2 | null;
  ignoreTerrain?: boolean;
  maxDistance?: number;
  bounces?: number;
  /** Cap on simulated time; the aim preview uses a short one. */
  maxTime?: number;
  /** Override weapon gravity (air-strike bombs fall at full gravity). */
  gravityScale?: number;
  windScale?: number;
}

export type SimEndReason = 'terrain' | 'tank' | 'out' | 'timeout' | 'apex' | 'range';

export interface SimOutcome {
  path: Vec2[];
  end: Vec2;
  velocity: Vec2;
  reason: SimEndReason;
  hitTank: PlayerId | null;
  time: number; // seconds of flight
}

export function powerToSpeed(power: number): number {
  const t = Math.max(0, Math.min(100, power)) / 100;
  return MIN_LAUNCH_SPEED + t * (MAX_LAUNCH_SPEED - MIN_LAUNCH_SPEED);
}

export function tankCenter(t: { x: number; y: number }): Vec2 {
  return { x: t.x, y: t.y - TANK_BODY_CENTER_Y };
}

export function turretPivot(t: { x: number; y: number }): Vec2 {
  return { x: t.x, y: t.y - TURRET_PIVOT_Y };
}

/** Muzzle position + initial velocity for a shot (optionally fanned by offsetDeg). */
export function launchState(
  tank: { x: number; y: number },
  angleDeg: number,
  power: number,
  weapon: WeaponDef,
  offsetDeg = 0,
): { x: number; y: number; vx: number; vy: number } {
  const a = ((angleDeg + offsetDeg) * Math.PI) / 180;
  const dirX = Math.cos(a);
  const dirY = -Math.sin(a); // screen y points down
  const pivot = turretPivot(tank);
  const speed = powerToSpeed(power) * weapon.speed;
  return {
    x: pivot.x + dirX * MUZZLE_LENGTH,
    y: pivot.y + dirY * MUZZLE_LENGTH,
    vx: dirX * speed,
    vy: dirY * speed,
  };
}

function tankAt(input: SimInput, x: number, y: number, t: number): PlayerId | null {
  const r2 = TANK_HIT_RADIUS * TANK_HIT_RADIUS;
  for (const tank of input.tanks) {
    if (!tank.alive) continue;
    if (tank.id === input.shooter && t < ARMING_TIME) continue;
    const c = tankCenter(tank);
    const dx = x - c.x;
    const dy = y - c.y;
    if (dx * dx + dy * dy <= r2) return tank.id;
  }
  return null;
}

export function simulateProjectile(input: SimInput): SimOutcome {
  const { weapon, terrain } = input;
  let { x, y, vx, vy } = input;
  const g = GRAVITY * (input.gravityScale ?? weapon.gravityScale);
  const ax = input.wind * WIND_ACCEL * (input.windScale ?? weapon.windScale);
  const maxTime = input.maxTime ?? MAX_SIM_TIME;
  let bounces = input.bounces ?? weapon.bounces;
  let travelled = 0;
  let t = 0;
  let step = 0;
  const path: Vec2[] = [{ x, y }];

  const finish = (reason: SimEndReason, hitTank: PlayerId | null = null, end: Vec2 = { x, y }): SimOutcome => {
    const last = path[path.length - 1];
    if (last.x !== end.x || last.y !== end.y) path.push({ x: end.x, y: end.y });
    return { path, end, velocity: { x: vx, y: vy }, reason, hitTank, time: t };
  };

  while (t < maxTime) {
    const prevVy = vy;
    vx += ax * SIM_STEP;
    vy += g * SIM_STEP;

    if (input.homingTarget && vy > 0) {
      const speed = Math.hypot(vx, vy);
      const cur = Math.atan2(vy, vx);
      const want = Math.atan2(input.homingTarget.y - y, input.homingTarget.x - x);
      let diff = want - cur;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const maxTurn = 2.6 * SIM_STEP;
      const next = cur + Math.max(-maxTurn, Math.min(maxTurn, diff));
      vx = Math.cos(next) * speed;
      vy = Math.sin(next) * speed;
    }

    const nx = x + vx * SIM_STEP;
    const ny = y + vy * SIM_STEP;
    travelled += Math.hypot(nx - x, ny - y);
    x = nx;
    y = ny;
    t += SIM_STEP;
    step++;
    if (step % SAMPLE_EVERY_STEPS === 0) path.push({ x, y });

    if (input.stopAtApex && prevVy < 0 && vy >= 0) return finish('apex');
    if (x < -60 || x > WORLD_WIDTH + 60 || y > WORLD_HEIGHT + 60) return finish('out');
    if (input.maxDistance && travelled >= input.maxDistance) return finish('range');

    const hit = tankAt(input, x, y, t);
    if (hit) return finish('tank', hit);

    if (!input.ignoreTerrain && x >= 0 && x <= WORLD_WIDTH - 1) {
      const ground = groundAt(terrain, x);
      if (y >= ground) {
        if (bounces > 0) {
          const s = slopeAt(terrain, x);
          const len = Math.hypot(s, 1);
          const nX = s / len;
          const nY = -1 / len;
          const dot = vx * nX + vy * nY;
          if (dot < 0) {
            vx = (vx - 2 * dot * nX) * 0.62;
            vy = (vy - 2 * dot * nY) * 0.62;
          }
          y = ground - 1;
          bounces--;
          if (Math.hypot(vx, vy) < 150) return finish('terrain', null, { x, y: ground });
          continue;
        }
        return finish('terrain', null, { x, y: ground });
      }
    }
  }
  return finish('timeout');
}

/** Short preview arc for aiming (same physics, truncated, tanks ignored). */
export function previewPath(
  tank: { x: number; y: number },
  angleDeg: number,
  power: number,
  weapon: WeaponDef,
  terrain: readonly number[],
  wind: number,
  seconds: number,
): Vec2[] {
  const launch = launchState(tank, angleDeg, power, weapon);
  const out = simulateProjectile({
    ...launch,
    weapon,
    terrain,
    tanks: [],
    wind,
    maxTime: seconds,
    bounces: 0,
    ignoreTerrain: weapon.kind === 'laser',
    maxDistance: weapon.range,
  });
  return out.path;
}
