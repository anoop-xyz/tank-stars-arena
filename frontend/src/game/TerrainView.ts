// Draws the heightmap into a canvas texture: layered dirt gradient, rock
// strata, a bright surface crust and scorch marks. Redrawn after each impact.

import Phaser from 'phaser';
import { WORLD_HEIGHT, WORLD_WIDTH } from '@shared';
import type { Theme } from './themes';
import { EXT_W, PAD_X } from './textures';

export class TerrainView {
  private tex: Phaser.Textures.CanvasTexture;
  readonly image: Phaser.GameObjects.Image;
  private scorches: { x: number; y: number; r: number }[] = [];

  constructor(scene: Phaser.Scene, private theme: Theme) {
    if (scene.textures.exists('terrain')) scene.textures.remove('terrain');
    this.tex = scene.textures.createCanvas('terrain', EXT_W, WORLD_HEIGHT)!;
    this.image = scene.add.image(-PAD_X, 0, 'terrain').setOrigin(0).setDepth(10);
  }

  addScorch(x: number, y: number, r: number) {
    this.scorches.push({ x, y, r });
    if (this.scorches.length > 40) this.scorches.shift();
  }

  clearScorches() {
    this.scorches = [];
  }

  draw(world: readonly number[]) {
    // Extend the edge heights flat past both sides of the world.
    const terrain: number[] = new Array(EXT_W);
    for (let i = 0; i < EXT_W; i++) terrain[i] = world[Math.min(WORLD_WIDTH - 1, Math.max(0, i - PAD_X))];
    const c = this.tex.getContext();
    const t = this.theme;
    c.clearRect(0, 0, EXT_W, WORLD_HEIGHT);

    const top = Math.min(...terrain);
    const path = () => {
      c.beginPath();
      c.moveTo(0, WORLD_HEIGHT);
      for (let x = 0; x < EXT_W; x += 2) c.lineTo(x, terrain[x]);
      c.lineTo(EXT_W, terrain[EXT_W - 1]);
      c.lineTo(EXT_W, WORLD_HEIGHT);
      c.closePath();
    };

    // Dirt body.
    const g = c.createLinearGradient(0, top, 0, WORLD_HEIGHT);
    g.addColorStop(0, t.dirtTop);
    g.addColorStop(1, t.dirtBottom);
    c.fillStyle = g;
    path();
    c.fill();

    // Strata + pebbles, clipped to the ground.
    c.save();
    path();
    c.clip();
    c.globalAlpha = 0.18;
    c.strokeStyle = t.rock;
    c.lineWidth = 10;
    for (let k = 1; k <= 4; k++) {
      c.beginPath();
      for (let x = 0; x < EXT_W; x += 8) {
        const y = terrain[x] + k * 70 + Math.sin(x * 0.01 + k) * 12;
        if (x === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    }
    c.globalAlpha = 0.35;
    c.fillStyle = t.rock;
    for (let i = 0; i < 520; i++) {
      const x = (i * 7919) % EXT_W;
      const y = terrain[x] + 30 + ((i * 104729) % 400);
      c.beginPath();
      c.ellipse(x, y, 3 + (i % 5), 2 + (i % 3), 0, 0, Math.PI * 2);
      c.fill();
    }
    // Scorch marks.
    c.globalAlpha = 1;
    for (const s of this.scorches) {
      const sx = s.x + PAD_X;
      const sg = c.createRadialGradient(sx, s.y, 0, sx, s.y, s.r);
      sg.addColorStop(0, 'rgba(10,6,4,0.55)');
      sg.addColorStop(1, 'rgba(10,6,4,0)');
      c.fillStyle = sg;
      c.fillRect(sx - s.r, s.y - s.r, s.r * 2, s.r * 2);
    }
    c.restore();

    // Surface crust.
    c.lineJoin = 'round';
    c.strokeStyle = t.surface;
    c.lineWidth = 14;
    c.beginPath();
    for (let x = 0; x < EXT_W; x += 2) {
      if (x === 0) c.moveTo(x, terrain[x] + 5);
      else c.lineTo(x, terrain[x] + 5);
    }
    c.stroke();
    c.strokeStyle = t.surfaceLight;
    c.lineWidth = 3;
    c.beginPath();
    for (let x = 0; x < EXT_W; x += 2) {
      if (x === 0) c.moveTo(x, terrain[x] + 1);
      else c.lineTo(x, terrain[x] + 1);
    }
    c.stroke();

    this.tex.refresh();
  }
}
