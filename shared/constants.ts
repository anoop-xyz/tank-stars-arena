// Tuning constants shared by the authoritative server simulation and the
// client (rendering + aim preview). Because both sides import this one file,
// the client's predicted arc is byte-for-byte the server's math.

export const WORLD_WIDTH = 1920;
export const WORLD_HEIGHT = 1080;

export const MAX_HEALTH = 1000;
export const TURN_SECONDS = 30;
/** Extra pause after a shot's animation before the next turn begins. */
export const POST_SHOT_PAUSE_MS = 900;

// ---- Projectile integrator ----
export const GRAVITY = 900; // px/s^2
export const SIM_STEP = 1 / 120; // fixed timestep
/** Trajectories are sampled every N sim steps => playback rate (60 samples/s). */
export const SAMPLE_EVERY_STEPS = 2;
export const SAMPLE_RATE = 1 / (SIM_STEP * SAMPLE_EVERY_STEPS); // 60
export const MAX_SIM_TIME = 9; // seconds, safety cap per projectile
export const ARMING_TIME = 0.2; // s before a projectile can hit its own shooter

// Power (0..100) maps to launch speed in px/s.
export const MIN_LAUNCH_SPEED = 280;
export const MAX_LAUNCH_SPEED = 1380;

// ---- Wind ----
export const WIND_ACCEL = 160; // px/s^2 at wind = ±1

// ---- Tank geometry (tank.y is the ground-contact point) ----
export const TANK_WIDTH = 80;
export const TANK_BODY_CENTER_Y = 20; // body centre is this far above tank.y
export const TANK_HIT_RADIUS = 34;
export const TURRET_PIVOT_Y = 30; // turret pivot is this far above tank.y
export const MUZZLE_LENGTH = 52;
export const MIN_TANK_GAP = 84; // tanks can't drive through each other
export const EDGE_MARGIN = 30;

// ---- Movement ----
export const MAX_FUEL = 100;
export const MOVE_STEP = 4; // px per move tick
export const FUEL_PER_STEP = 2;
export const MOVE_MIN_INTERVAL_MS = 28;
export const MAX_CLIMB_PER_STEP = 7; // steeper than this costs double fuel

// ---- Damage model ----
export const DIRECT_HIT_BONUS = 1.25;
export const CRIT_CHANCE = 0.1;
export const CRIT_MULTIPLIER = 1.5;
export const MIN_FALLOFF = 0.3; // damage at the very edge of a blast
export const FALL_DAMAGE_THRESHOLD = 45; // px a tank may drop for free
export const FALL_DAMAGE_PER_PX = 1.2;

// ---- Status effects ----
export const NAPALM_TURNS = 3;
export const NAPALM_BURN_DAMAGE = 45;

// ---- Session ----
export const DISCONNECT_GRACE_MS = 30_000;
export const NAME_MAX_LENGTH = 16;
export const EMOTES = ['gg', 'nice', 'oops', 'haha', 'angry', 'wave'] as const;
export type EmoteId = (typeof EMOTES)[number];
