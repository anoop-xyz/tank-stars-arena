// Computer opponent. It searches angle/power space with the real simulator to
// find a shot that lands on the player, then adds difficulty-scaled error so
// Easy feels beatable and Hard feels sharp. Weapon choice is situational.

import {
  MAX_HEALTH,
  PLAYER_IDS,
  WEAPONS,
  getWeapon,
  launchState,
  otherPlayer,
  simulateProjectile,
  tankCenter,
  type AimPayload,
  type BotDifficulty,
  type PlayerId,
  type WeaponDef,
} from '../../../shared';
import type { Match } from './Match';

const ERROR: Record<BotDifficulty, { angle: number; power: number; smartWeapons: number }> = {
  easy: { angle: 7, power: 9, smartWeapons: 0.25 },
  normal: { angle: 2.6, power: 3.5, smartWeapons: 0.6 },
  hard: { angle: 0.9, power: 1.2, smartWeapons: 0.9 },
};

export function chooseBotShot(match: Match, bot: PlayerId, difficulty: BotDifficulty): AimPayload {
  const rng = match.rng;
  const me = match.tanks[bot];
  const err = ERROR[difficulty];

  const weapon = pickWeapon(match, bot, err.smartWeapons);
  if (weapon.kind === 'repair') return { angleDeg: me.angleDeg, power: me.power, weaponId: weapon.id };

  const best = searchAim(match, bot, weapon);
  const gauss = () => (rng() + rng() + rng() - 1.5) / 1.5; // roughly normal in [-1, 1]
  const angleDeg = clamp(best.angleDeg + gauss() * err.angle, 0, 180);
  const power = clamp(best.power + gauss() * err.power, 5, 100);
  return { angleDeg, power, weaponId: weapon.id };
}

function pickWeapon(match: Match, bot: PlayerId, smart: number): WeaponDef {
  const rng = match.rng;
  const me = match.tanks[bot];
  const ready = WEAPONS.filter((w) => (me.cooldowns[w.id] ?? 0) <= 0);
  const has = (id: string) => ready.some((w) => w.id === id);

  if (has('repair_kit') && me.health < MAX_HEALTH * 0.45 && rng() < smart) return getWeapon('repair_kit');
  // Earthmaker is a defensive tool; bots rarely bother with it.
  const offensive = ready.filter((w) => w.kind !== 'repair' && w.kind !== 'dirt');
  if (rng() > smart) return getWeapon('basic_missile');
  const scored = offensive.map((w) => ({ w, score: expectedDamage(w) * (0.7 + rng() * 0.6) }));
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.w ?? getWeapon('basic_missile');
}

function expectedDamage(w: WeaponDef): number {
  switch (w.kind) {
    case 'split':
    case 'airstrike':
      return (w.childDamage ?? 0) * (w.childCount ?? 1) * 0.45;
    case 'laser':
      return w.baseDamage * 0.8;
    default:
      return w.baseDamage * Math.max(1, w.projectiles) * (w.projectiles > 1 ? 0.5 : 1);
  }
}

/** Grid search (coarse, then fine) for the shot that lands closest to the enemy. */
export function searchAim(match: Match, bot: PlayerId, weapon: WeaponDef): { angleDeg: number; power: number; miss: number } {
  const me = match.tanks[bot];
  const enemyId = otherPlayer(bot);
  const target = tankCenter(match.tanks[enemyId]);
  const facingRight = match.tanks[enemyId].x > me.x;
  const tanks = PLAYER_IDS.map((id) => ({ id, x: match.tanks[id].x, y: match.tanks[id].y, alive: match.tanks[id].health > 0 }));

  const evaluate = (angleDeg: number, power: number): number => {
    const out = simulateProjectile({
      ...launchState(me, angleDeg, power, weapon),
      weapon,
      terrain: match.terrain,
      tanks,
      wind: match.wind,
      shooter: bot,
      bounces: 0,
      ignoreTerrain: weapon.kind === 'laser',
      maxDistance: weapon.range,
      homingTarget: weapon.kind === 'guided' ? target : null,
    });
    if (out.hitTank === enemyId) return 0;
    if (out.hitTank === bot) return 1e6;
    if (out.reason === 'out' || out.reason === 'timeout' || out.reason === 'range') return 5000;
    return Math.hypot(out.end.x - target.x, (out.end.y - target.y) * 0.6);
  };

  let best = { angleDeg: facingRight ? 45 : 135, power: 60, miss: Infinity };
  const consider = (a: number, p: number) => {
    const miss = evaluate(a, p);
    if (miss < best.miss) best = { angleDeg: a, power: p, miss };
  };

  const [aMin, aMax] = facingRight ? [8, 85] : [95, 172];
  for (let a = aMin; a <= aMax; a += 4) for (let p = 20; p <= 100; p += 4) consider(a, p);
  const center = { ...best };
  for (let a = center.angleDeg - 4; a <= center.angleDeg + 4; a += 0.5)
    for (let p = center.power - 4; p <= center.power + 4; p += 0.5) consider(clamp(a, 0, 180), clamp(p, 0, 100));
  return best;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}
