import { describe, expect, it } from 'vitest';
import {
  MAX_HEALTH,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  carveCrater,
  generateTerrain,
  getWeapon,
  launchState,
  previewPath,
  raiseMound,
  simulateProjectile,
  tankCenter,
  WEAPONS,
  resolveSkins,
} from '../../shared';
import { Match } from '../src/game/Match';
import { chooseBotMove, chooseBotShot, searchAim } from '../src/game/bot';

const names = { p1: 'Alice', p2: 'Bob' };

describe('terrain', () => {
  it('is deterministic per seed and stays in bounds', () => {
    const a = generateTerrain(42);
    const b = generateTerrain(42);
    expect(a).toEqual(b);
    expect(a).toHaveLength(WORLD_WIDTH);
    for (const y of a) {
      expect(Number.isInteger(y)).toBe(true);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(WORLD_HEIGHT);
    }
  });

  it('carves craters and raises mounds', () => {
    const t = new Array(WORLD_WIDTH).fill(700);
    carveCrater(t, 500, 700, 50);
    expect(t[500]).toBe(750);
    expect(t[440]).toBe(700);
    raiseMound(t, 1000, 60);
    expect(t[1000]).toBeLessThan(700);
  });
});

describe('physics', () => {
  const flat = new Array(WORLD_WIDTH).fill(800);
  const weapon = getWeapon('basic_missile');

  it('lands on terrain and the preview matches the authoritative sim', () => {
    const tank = { x: 300, y: 800 };
    const launch = launchState(tank, 45, 60, weapon);
    const out = simulateProjectile({ ...launch, weapon, terrain: flat, tanks: [], wind: 0 });
    expect(out.reason).toBe('terrain');
    expect(out.end.y).toBe(800);
    const preview = previewPath(tank, 45, 60, weapon, flat, 0, 99);
    expect(preview[preview.length - 1].x).toBeCloseTo(out.end.x, 5);
  });

  it('wind pushes shots downwind', () => {
    const tank = { x: 300, y: 800 };
    const launch = launchState(tank, 60, 60, weapon);
    const calm = simulateProjectile({ ...launch, weapon, terrain: flat, tanks: [], wind: 0 });
    const tail = simulateProjectile({ ...launch, weapon, terrain: flat, tanks: [], wind: 1 });
    expect(tail.end.x).toBeGreaterThan(calm.end.x + 50);
  });

  it('never hits the shooter on launch', () => {
    const tank = { id: 'p1' as const, x: 300, y: 800, alive: true };
    for (let a = 0; a <= 180; a += 15) {
      const out = simulateProjectile({ ...launchState(tank, a, 5, weapon), weapon, terrain: flat, tanks: [tank], wind: 0, shooter: 'p1' });
      expect(out.hitTank === 'p1' && out.time < 0.2).toBe(false);
    }
  });

  it('laser passes through terrain', () => {
    const wall = flat.slice();
    for (let x = 600; x < 700; x++) wall[x] = 300;
    const laser = getWeapon('laser_beam');
    const enemy = { id: 'p2' as const, x: 900, y: 800, alive: true };
    const c = tankCenter({ x: 300, y: 800 });
    const angle = (Math.atan2(c.y - tankCenter(enemy).y, tankCenter(enemy).x - c.x) * 180) / Math.PI;
    const out = simulateProjectile({
      ...launchState({ x: 300, y: 800 }, angle, 50, laser), weapon: laser, terrain: wall, tanks: [enemy], wind: 0,
      ignoreTerrain: true, maxDistance: laser.range,
    });
    expect(out.hitTank).toBe('p2');
  });
});

describe('match', () => {
  it('alternates turns, applies cooldowns and tracks stats', () => {
    const m = new Match({ seed: 7, names });
    const first = m.start(0, 'p1');
    expect(first).toBe('p1');
    expect(m.phase).toBe('playing');
    expect(m.fire('p2', { angleDeg: 120, power: 50, weaponId: 'basic_missile' })).toBeNull();

    const shot = m.fire('p1', { angleDeg: 50, power: 60, weaponId: 'big_missile' });
    expect(shot).not.toBeNull();
    expect(m.phase).toBe('resolving');
    expect(shot!.durationMs).toBeGreaterThan(0);
    expect(m.tanks.p1.cooldowns.big_missile).toBe(1);
    expect(m.stats.p1.shots).toBe(1);

    m.completeResolve(1000);
    expect(m.currentTurn).toBe('p2');
    expect(m.phase).toBe('playing');
    m.fire('p2', { angleDeg: 130, power: 60, weaponId: 'basic_missile' });
    m.completeResolve(2000);
    expect(m.canFire('p1', 'big_missile')).toBe(false);
    m.fire('p1', { angleDeg: 50, power: 60, weaponId: 'basic_missile' });
    m.completeResolve(3000);
    m.fire('p2', { angleDeg: 130, power: 60, weaponId: 'basic_missile' });
    m.completeResolve(4000);
    expect(m.canFire('p1', 'big_missile')).toBe(true);
  });

  it('repair heals but never above max', () => {
    const m = new Match({ seed: 3, names });
    m.start(0, 'p1');
    m.tanks.p1.health = 500;
    const shot = m.fire('p1', { angleDeg: 50, power: 50, weaponId: 'repair_kit' })!;
    expect(m.tanks.p1.health).toBe(680);
    expect(shot.explosions[0].damage[0].amount).toBe(-180);
    const m2 = new Match({ seed: 3, names });
    m2.start(0, 'p1');
    m2.fire('p1', { angleDeg: 50, power: 50, weaponId: 'repair_kit' });
    expect(m2.tanks.p1.health).toBe(MAX_HEALTH);
  });

  it('movement uses fuel and is limited', () => {
    const m = new Match({ seed: 11, names });
    m.start(0, 'p1');
    const startX = m.tanks.p1.x;
    let now = 1000;
    let moves = 0;
    while (m.move('p1', 1, (now += 40))) moves++;
    expect(moves).toBeGreaterThan(5);
    expect(m.tanks.p1.x).toBeGreaterThan(startX);
    expect(m.move('p2', 1, (now += 40))).toBeNull();
  });

  it('can drive out of a deep crater while fuel lasts', () => {
    const m = new Match({ seed: 11, names });
    m.start(0, 'p1');
    const t = m.tanks.p1;
    // Dig a steep pit around the tank.
    for (let x = t.x - 40; x <= t.x + 40; x++) m.terrain[x] += 90;
    t.y = m.terrain[t.x];
    const startX = t.x;
    let now = 1000;
    for (let i = 0; i < 20; i++) m.move('p1', 1, (now += 40));
    expect(t.x).toBeGreaterThan(startX + 40); // climbed the wall
    expect(t.fuel).toBeLessThan(100);
  });

  it('resets angle and power at the start of every turn', () => {
    const m = new Match({ seed: 5, names });
    m.start(0, 'p1');
    m.fire('p1', { angleDeg: 72, power: 88, weaponId: 'basic_missile' });
    m.completeResolve(1000);
    m.fire('p2', { angleDeg: 120, power: 70, weaponId: 'basic_missile' });
    m.completeResolve(2000);
    expect(m.currentTurn).toBe('p1');
    expect(m.tanks.p1.angleDeg).toBe(45); // faces the enemy on the right
    expect(m.tanks.p1.power).toBe(50);
  });

  it('every weapon resolves without errors and ends in a sane state', () => {
    for (const w of WEAPONS) {
      const m = new Match({ seed: 99, names });
      m.start(0, 'p1');
      const shot = m.fire('p1', { angleDeg: 40, power: 75, weaponId: w.id });
      expect(shot, w.id).not.toBeNull();
      for (const e of shot!.explosions) expect(Number.isFinite(e.x) && Number.isFinite(e.y)).toBe(true);
      for (const id of ['p1', 'p2'] as const) {
        expect(m.tanks[id].health).toBeGreaterThanOrEqual(0);
        expect(m.tanks[id].health).toBeLessThanOrEqual(MAX_HEALTH);
      }
    }
  });

  it('declares a winner once a tank is destroyed', () => {
    const m = new Match({ seed: 5, names });
    m.start(0, 'p1');
    m.tanks.p2.health = 1;
    const aim = searchAim(m, 'p1', getWeapon('basic_missile'));
    m.fire('p1', { angleDeg: aim.angleDeg, power: aim.power, weaponId: 'basic_missile' });
    m.completeResolve(1000);
    expect(m.phase).toBe('ended');
    expect(m.winner).toBe('p1');
  });
});

describe('bot', () => {
  it('drives out of a pit and sometimes roams', () => {
    const m = new Match({ seed: 9, names, bots: { p2: true } });
    m.start(0, 'p2');
    const t = m.tanks.p2;
    for (let x = t.x - 60; x <= t.x + 60; x++) m.terrain[x] += 80;
    t.y = m.terrain[t.x];
    const plan = chooseBotMove(m, 'p2', 'normal');
    expect(plan).not.toBeNull();
    expect(plan!.steps).toBeGreaterThanOrEqual(8);

    let moved = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const m2 = new Match({ seed, names, bots: { p2: true } });
      m2.start(0, 'p2');
      if (chooseBotMove(m2, 'p2', 'hard')) moved++;
    }
    expect(moved).toBeGreaterThan(3);
  });

  it('hard bot lands close to the target', () => {
    let close = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const m = new Match({ seed, names, bots: { p2: true } });
      m.start(0, 'p2');
      const aim = searchAim(m, 'p2', getWeapon('basic_missile'));
      if (aim.miss < 60) close++;
    }
    expect(close).toBeGreaterThanOrEqual(6);
  });

  it('always returns a legal shot', () => {
    const m = new Match({ seed: 21, names, bots: { p2: true } });
    m.start(0, 'p2');
    for (const d of ['easy', 'normal', 'hard'] as const) {
      const shot = chooseBotShot(m, 'p2', d);
      expect(m.canFire('p2', shot.weaponId)).toBe(true);
      expect(shot.angleDeg).toBeGreaterThanOrEqual(0);
      expect(shot.angleDeg).toBeLessThanOrEqual(180);
    }
  });
});

describe('skins', () => {
  it('never shows both tanks in the same paint', () => {
    expect(resolveSkins('lava', 'neon')).toMatchObject({ p1: { id: 'lava' }, p2: { id: 'neon' } });
    expect(resolveSkins('jungle', 'jungle').p2.id).toBe('crimson');
    expect(resolveSkins('crimson', 'crimson').p2.id).toBe('cobalt');
    expect(resolveSkins('bogus', undefined)).toMatchObject({ p1: { id: 'cobalt' }, p2: { id: 'crimson' } });
  });
});
