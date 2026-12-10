// Battlefield palettes. The server picks a theme per match so both players
// see the same world.

export interface Theme {
  name: string;
  sky: [string, string, string];
  celestial: { color: string; glow: string; x: number; y: number; r: number; moon: boolean };
  stars: boolean;
  far: string;
  near: string;
  dirtTop: string;
  dirtBottom: string;
  surface: string;
  surfaceLight: string;
  rock: string;
  cloud: number;
  cloudAlpha: number;
}

export const THEMES: Theme[] = [
  {
    name: 'Green Valley',
    sky: ['#2f80d8', '#7cc3f5', '#d6efff'],
    celestial: { color: '#fff6c9', glow: 'rgba(255,240,170,0.55)', x: 0.78, y: 0.16, r: 54, moon: false },
    stars: false,
    far: '#7fa7c9',
    near: '#5c8aa8',
    dirtTop: '#8a5a32',
    dirtBottom: '#3b2414',
    surface: '#4caf3a',
    surfaceLight: '#8be05e',
    rock: '#6d4726',
    cloud: 0xffffff,
    cloudAlpha: 0.85,
  },
  {
    name: 'Dune Sunset',
    sky: ['#3a1c5c', '#d9576b', '#ffc27a'],
    celestial: { color: '#ffd38a', glow: 'rgba(255,150,80,0.6)', x: 0.25, y: 0.42, r: 70, moon: false },
    stars: false,
    far: '#a04a6a',
    near: '#7a3550',
    dirtTop: '#d9a05b',
    dirtBottom: '#7a4a24',
    surface: '#f0c27a',
    surfaceLight: '#ffe2a8',
    rock: '#b37a3e',
    cloud: 0xffd0b0,
    cloudAlpha: 0.55,
  },
  {
    name: 'Frost Peaks',
    sky: ['#4b6c9e', '#9fc1e6', '#e8f3ff'],
    celestial: { color: '#ffffff', glow: 'rgba(255,255,255,0.45)', x: 0.7, y: 0.2, r: 44, moon: false },
    stars: false,
    far: '#a9c0dc',
    near: '#7f9cc0',
    dirtTop: '#6f7f99',
    dirtBottom: '#2f3a4f',
    surface: '#f4f9ff',
    surfaceLight: '#ffffff',
    rock: '#56637a',
    cloud: 0xffffff,
    cloudAlpha: 0.75,
  },
  {
    name: 'Alien Night',
    sky: ['#05040f', '#1a1640', '#3b2a6b'],
    celestial: { color: '#e9e4ff', glow: 'rgba(170,150,255,0.45)', x: 0.82, y: 0.17, r: 46, moon: true },
    stars: true,
    far: '#2c2658',
    near: '#1f1b44',
    dirtTop: '#3d2f6b',
    dirtBottom: '#120d26',
    surface: '#3ef0b0',
    surfaceLight: '#9dffe0',
    rock: '#2a2050',
    cloud: 0x8f7fff,
    cloudAlpha: 0.25,
  },
];

export const themeFor = (i: number): Theme => THEMES[((i % THEMES.length) + THEMES.length) % THEMES.length];
