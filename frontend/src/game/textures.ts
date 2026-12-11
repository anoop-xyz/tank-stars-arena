// All art is generated at runtime with Canvas 2D, so the game ships with no
// image files. Drop-in replacement: load a PNG under the same key instead.

import Phaser from 'phaser';
import { WORLD_HEIGHT, WORLD_WIDTH } from '@shared';
import type { Theme } from './themes';

export const TANK_TEX_W = 76;
export const TANK_TEX_H = 40;

const PALETTES = {
  p1: { hull: '#3d8bff', hullDark: '#1f4fa8', hullLight: '#9cc6ff', barrel: '#2a63c4' },
  p2: { hull: '#ff5a5a', hullDark: '#a82424', hullLight: '#ffb0a0', barrel: '#c43a3a' },
};

function canvasTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, w, h)!;
  draw(tex.getContext());
  tex.refresh();
}

export function makeStaticTextures(scene: Phaser.Scene): void {
  for (const id of ['p1', 'p2'] as const) {
    const p = PALETTES[id];
    canvasTexture(scene, `tank_${id}`, TANK_TEX_W, TANK_TEX_H, (c) => {
      // Tracks
      c.fillStyle = '#1b1f2a';
      roundRect(c, 4, 24, 68, 15, 7.5);
      c.fill();
      c.fillStyle = '#3a4152';
      for (let i = 0; i < 6; i++) {
        c.beginPath();
        c.arc(12 + i * 10.4, 31.5, 4.2, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = '#596277';
      for (let i = 0; i < 6; i++) {
        c.beginPath();
        c.arc(12 + i * 10.4, 31.5, 1.6, 0, Math.PI * 2);
        c.fill();
      }
      // Hull
      const g = c.createLinearGradient(0, 10, 0, 27);
      g.addColorStop(0, p.hullLight);
      g.addColorStop(0.35, p.hull);
      g.addColorStop(1, p.hullDark);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(2, 26);
      c.lineTo(10, 13);
      c.lineTo(66, 13);
      c.lineTo(74, 26);
      c.closePath();
      c.fill();
      // Dome
      const d = c.createRadialGradient(34, 8, 2, 38, 14, 18);
      d.addColorStop(0, p.hullLight);
      d.addColorStop(0.6, p.hull);
      d.addColorStop(1, p.hullDark);
      c.fillStyle = d;
      c.beginPath();
      c.ellipse(38, 15, 17, 11, 0, Math.PI, 0);
      c.fill();
      // Details
      c.fillStyle = 'rgba(255,255,255,0.35)';
      c.fillRect(14, 16, 48, 2);
      c.fillStyle = 'rgba(0,0,0,0.25)';
      c.fillRect(8, 23, 60, 2);
      c.fillStyle = '#ffd24a';
      c.beginPath();
      c.arc(60, 19, 2.2, 0, Math.PI * 2);
      c.fill();
    });

    canvasTexture(scene, `barrel_${id}`, 48, 12, (c) => {
      const g = c.createLinearGradient(0, 2, 0, 10);
      g.addColorStop(0, '#d9e2f2');
      g.addColorStop(0.3, p.barrel);
      g.addColorStop(1, '#1b1f2a');
      c.fillStyle = g;
      roundRect(c, 0, 3, 40, 6, 3);
      c.fill();
      c.fillStyle = '#2a2f3d';
      roundRect(c, 38, 1.5, 10, 9, 2);
      c.fill();
    });
  }

  canvasTexture(scene, 'shell', 22, 10, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 10);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#9aa4b8');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, 2);
    c.lineTo(14, 1);
    c.quadraticCurveTo(22, 5, 14, 9);
    c.lineTo(0, 8);
    c.closePath();
    c.fill();
    c.fillStyle = '#e04848';
    c.fillRect(0, 1, 4, 8);
  });

  canvasTexture(scene, 'bomblet', 12, 12, (c) => {
    c.fillStyle = '#2b2b2b';
    c.beginPath();
    c.arc(6, 6, 5, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.5)';
    c.beginPath();
    c.arc(4, 4, 1.5, 0, Math.PI * 2);
    c.fill();
  });

  canvasTexture(scene, 'bomb', 14, 24, (c) => {
    c.fillStyle = '#39414f';
    c.beginPath();
    c.ellipse(7, 14, 6, 9, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#596277';
    c.fillRect(2, 0, 10, 5);
  });

  // Soft round particle (tinted at runtime).
  canvasTexture(scene, 'soft', 64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });

  canvasTexture(scene, 'spark', 8, 8, (c) => {
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(4, 4, 3.5, 0, Math.PI * 2);
    c.fill();
  });

  canvasTexture(scene, 'chunk', 8, 8, (c) => {
    c.fillStyle = '#fff';
    c.beginPath();
    c.moveTo(0, 3);
    c.lineTo(4, 0);
    c.lineTo(8, 4);
    c.lineTo(5, 8);
    c.lineTo(1, 7);
    c.closePath();
    c.fill();
  });

  canvasTexture(scene, 'cloud', 260, 110, (c) => {
    c.fillStyle = '#fff';
    const blobs = [[60, 70, 40], [110, 52, 52], [165, 62, 44], [205, 75, 32], [85, 82, 34], [140, 84, 38]];
    for (const [x, y, r] of blobs) {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
  });
}

/**
 * Backdrops are drawn wider than the 1920px world so screens wider than
 * 16:9 see more scenery at the sides instead of black bars.
 * Place these textures at x = -PAD_X.
 */
export const PAD_X = 900;
export const PAD_Y = 700;
export const EXT_W = WORLD_WIDTH + PAD_X * 2;

/** Sky gradient + sun/moon + stars, baked to one texture per theme. */
export function makeSkyTexture(scene: Phaser.Scene, theme: Theme, key: string) {
  canvasTexture(scene, key, EXT_W, WORLD_HEIGHT, (c) => {
    const g = c.createLinearGradient(0, 0, 0, WORLD_HEIGHT);
    g.addColorStop(0, theme.sky[0]);
    g.addColorStop(0.55, theme.sky[1]);
    g.addColorStop(1, theme.sky[2]);
    c.fillStyle = g;
    c.fillRect(0, 0, EXT_W, WORLD_HEIGHT);
    if (theme.stars) {
      for (let i = 0; i < 520; i++) {
        c.fillStyle = `rgba(255,255,255,${0.2 + Math.random() * 0.7})`;
        const r = Math.random() < 0.08 ? 1.8 : 1;
        c.fillRect(Math.random() * EXT_W, Math.random() * WORLD_HEIGHT * 0.7, r, r);
      }
    }
    const s = theme.celestial;
    const cx = PAD_X + s.x * WORLD_WIDTH;
    const cy = s.y * WORLD_HEIGHT;
    const glow = c.createRadialGradient(cx, cy, s.r * 0.6, cx, cy, s.r * 4);
    glow.addColorStop(0, s.glow);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = glow;
    c.fillRect(0, 0, EXT_W, WORLD_HEIGHT);
    c.fillStyle = s.color;
    c.beginPath();
    c.arc(cx, cy, s.r, 0, Math.PI * 2);
    c.fill();
    if (s.moon) {
      c.fillStyle = 'rgba(120,110,170,0.35)';
      for (const [dx, dy, r] of [[-14, -10, 9], [12, 8, 12], [-4, 18, 6]]) {
        c.beginPath();
        c.arc(cx + dx, cy + dy, r, 0, Math.PI * 2);
        c.fill();
      }
    }
  });
}

/** Two layers of distant mountains for depth. */
export function makeMountainsTexture(scene: Phaser.Scene, theme: Theme, key: string, seed: number) {
  let s = seed || 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  canvasTexture(scene, key, EXT_W, WORLD_HEIGHT, (c) => {
    const layer = (color: string, base: number, amp: number, freq: number) => {
      const p1 = rnd() * 10;
      const p2 = rnd() * 10;
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(0, WORLD_HEIGHT);
      for (let x = 0; x <= EXT_W; x += 8) {
        const y = base - Math.abs(Math.sin(x * freq + p1)) * amp - Math.sin(x * freq * 2.7 + p2) * amp * 0.25;
        c.lineTo(x, y);
      }
      c.lineTo(EXT_W, WORLD_HEIGHT);
      c.closePath();
      c.fill();
    };
    c.globalAlpha = 0.55;
    layer(theme.far, WORLD_HEIGHT * 0.55, 170, 0.0021);
    c.globalAlpha = 0.75;
    layer(theme.near, WORLD_HEIGHT * 0.66, 120, 0.0034);
    c.globalAlpha = 1;
  });
}

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
