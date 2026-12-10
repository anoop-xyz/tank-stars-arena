// Data-driven weapon registry shared by server (authoritative numbers) and
// client (icons, colours, descriptions, aim preview). Adding a weapon is one
// entry here; `kind` selects one of a handful of behaviours in the simulator.

export type WeaponKind =
  | 'standard' // single or spread projectiles that explode on impact
  | 'split' // splits into bomblets at the top of its arc
  | 'airstrike' // marks a spot; bombs rain down on it
  | 'napalm' // explodes and leaves a burning zone for several turns
  | 'freeze' // explodes and freezes tanks (no movement next turn)
  | 'dirt' // builds a mound of earth instead of destroying it
  | 'laser' // straight beam that passes through terrain
  | 'guided' // homes in on the enemy after the top of its arc
  | 'bouncer' // bounces off terrain before exploding
  | 'repair'; // no projectile: heals the shooter

export interface WeaponDef {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: number; // projectile / explosion tint
  trailColor: number;
  kind: WeaponKind;
  baseDamage: number;
  radius: number; // blast radius (also terrain carve radius)
  speed: number; // multiplier on launch speed
  gravityScale: number;
  windScale: number;
  cooldown: number; // turns before reuse (0 = always available)
  projectiles: number;
  spreadDeg: number;
  staggerMs: number; // delay between launching each projectile
  bounces: number;
  big: boolean; // heavy shake + flash
  childCount?: number; // split / airstrike bomblets
  childDamage?: number;
  childRadius?: number;
  heal?: number;
  range?: number; // laser max length in px
}

const base = {
  speed: 1,
  gravityScale: 1,
  windScale: 1,
  cooldown: 0,
  projectiles: 1,
  spreadDeg: 0,
  staggerMs: 0,
  bounces: 0,
  big: false,
};

export const WEAPONS: WeaponDef[] = [
  { ...base, id: 'basic_missile', name: 'Missile', icon: '🚀', kind: 'standard',
    description: 'Reliable all-rounder. Always available.',
    color: 0xffd24a, trailColor: 0xd9d9d9, baseDamage: 140, radius: 60 },
  { ...base, id: 'big_missile', name: 'Big Shot', icon: '💥', kind: 'standard',
    description: 'Heavier warhead with a wider blast.',
    color: 0xff9a3c, trailColor: 0xcccccc, baseDamage: 210, radius: 85, speed: 0.95, cooldown: 1, big: true },
  { ...base, id: 'triple_missile', name: 'Triple Shot', icon: '🔱', kind: 'standard',
    description: 'Three missiles in a tight fan.',
    color: 0x8ad6ff, trailColor: 0x99ccff, baseDamage: 85, radius: 48, projectiles: 3, spreadDeg: 5, cooldown: 1 },
  { ...base, id: 'sniper_shot', name: 'Sniper', icon: '🎯', kind: 'standard',
    description: 'Very fast, flat and precise. Small blast, big damage on a direct hit.',
    color: 0xffffff, trailColor: 0xeeeeee, baseDamage: 190, radius: 26, speed: 1.45, gravityScale: 0.45, windScale: 0.3, cooldown: 2 },
  { ...base, id: 'laser_beam', name: 'Laser', icon: '⚡', kind: 'laser',
    description: 'A straight beam that cuts through hills. Limited range, ignores wind.',
    color: 0xff4d6d, trailColor: 0xff99aa, baseDamage: 150, radius: 30, speed: 2.4, gravityScale: 0, windScale: 0, cooldown: 3, range: 1100 },
  { ...base, id: 'cluster_bomb', name: 'Cluster', icon: '🧨', kind: 'split',
    description: 'Splits into 5 bomblets at the top of its arc.',
    color: 0xffcf33, trailColor: 0xcccccc, baseDamage: 0, radius: 0, cooldown: 2, childCount: 5, childDamage: 75, childRadius: 42 },
  { ...base, id: 'nuke', name: 'Nuke', icon: '☢️', kind: 'standard',
    description: 'Enormous blast that reshapes the battlefield. Long cooldown.',
    color: 0x9dff5c, trailColor: 0xccffaa, baseDamage: 360, radius: 150, speed: 0.85, gravityScale: 1.1, cooldown: 5, big: true },
  { ...base, id: 'freeze_bomb', name: 'Freeze', icon: '❄️', kind: 'freeze',
    description: 'Freezes tanks it hits: they cannot move on their next turn.',
    color: 0x7fe9ff, trailColor: 0xccf5ff, baseDamage: 100, radius: 70, cooldown: 3 },
  { ...base, id: 'napalm', name: 'Napalm', icon: '🔥', kind: 'napalm',
    description: 'Sets the ground ablaze. Tanks standing in fire burn each turn.',
    color: 0xff6a00, trailColor: 0xff9944, baseDamage: 90, radius: 85, speed: 0.95, cooldown: 3 },
  { ...base, id: 'bouncing_bomb', name: 'Bouncer', icon: '🎱', kind: 'bouncer',
    description: 'Bounces off the ground up to 3 times before exploding.',
    color: 0xb388ff, trailColor: 0xd0bbff, baseDamage: 150, radius: 62, bounces: 3, cooldown: 1 },
  { ...base, id: 'earthmaker', name: 'Earthmaker', icon: '⛰️', kind: 'dirt',
    description: 'Raises a mound of earth. Build cover or bury your enemy.',
    color: 0xa0743c, trailColor: 0xc9a36b, baseDamage: 0, radius: 90, cooldown: 2 },
  { ...base, id: 'air_strike', name: 'Air Strike', icon: '✈️', kind: 'airstrike',
    description: 'Marks a target. 5 bombs rain down around the marker.',
    color: 0x9ad0ff, trailColor: 0xbbddff, baseDamage: 30, radius: 30, cooldown: 3, childCount: 5, childDamage: 80, childRadius: 46 },
  { ...base, id: 'rocket_barrage', name: 'Barrage', icon: '🎆', kind: 'standard',
    description: 'Six rockets fired in quick succession with a wide spread.',
    color: 0xffa94d, trailColor: 0xffcc88, baseDamage: 62, radius: 40, speed: 1.05, projectiles: 6, spreadDeg: 4, staggerMs: 140, cooldown: 3 },
  { ...base, id: 'guided_missile', name: 'Homing', icon: '🛰️', kind: 'guided',
    description: 'Steers toward the enemy once it starts falling.',
    color: 0x66ffcc, trailColor: 0xaaffee, baseDamage: 130, radius: 55, gravityScale: 0.9, cooldown: 3 },
  { ...base, id: 'repair_kit', name: 'Repair', icon: '🔧', kind: 'repair',
    description: 'Skip attacking to repair 180 HP.',
    color: 0x5dff8f, trailColor: 0x5dff8f, baseDamage: 0, radius: 0, cooldown: 4, heal: 180 },
];

export const DEFAULT_WEAPON_ID = 'basic_missile';
export const WEAPON_MAP: Record<string, WeaponDef> = Object.fromEntries(WEAPONS.map((w) => [w.id, w]));

export function isWeaponId(id: unknown): id is string {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(WEAPON_MAP, id);
}

export function getWeapon(id: string): WeaponDef {
  return isWeaponId(id) ? WEAPON_MAP[id] : WEAPON_MAP[DEFAULT_WEAPON_ID];
}
