// Particle effects built on Phaser 3.60+ emitters. Every effect is a short
// one-shot emitter that cleans itself up; counts scale with graphics quality.

import Phaser from 'phaser';
import { getWeapon } from '@shared';
import { particleScale, useSettings } from '@/store/settings';

export class Effects {
  private trailEmitters = new Map<string, Phaser.GameObjects.Particles.ParticleEmitter>();

  constructor(private scene: Phaser.Scene) {}

  private n(count: number) {
    return Math.max(2, Math.round(count * particleScale()));
  }

  private burst(
    x: number,
    y: number,
    key: string,
    count: number,
    config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig,
    depth = 40,
  ) {
    const e = this.scene.add.particles(x, y, key, { ...config, emitting: false }).setDepth(depth);
    e.explode(this.n(count));
    const life = typeof config.lifespan === 'number' ? config.lifespan : 1600;
    this.scene.time.delayedCall(life + 200, () => e.destroy());
    return e;
  }

  shake(intensity: number, duration: number) {
    if (useSettings.getState().screenShake) this.scene.cameras.main.shake(duration, intensity);
  }

  muzzleFlash(x: number, y: number, color: number) {
    this.burst(x, y, 'soft', 6, { speed: { min: 40, max: 160 }, scale: { start: 0.7, end: 0 }, lifespan: 220, tint: [0xffffff, color], blendMode: 'ADD' });
    this.burst(x, y, 'soft', 6, { speed: { min: 10, max: 60 }, scale: { start: 0.6, end: 1.4 }, alpha: { start: 0.5, end: 0 }, lifespan: 700, tint: 0x777777 }, 30);
  }

  explosion(x: number, y: number, radius: number, weaponId: string, big: boolean, terrainColor: number) {
    const w = getWeapon(weaponId);
    const s = radius / 60;
    const flash = this.scene.add.image(x, y, 'soft').setDepth(45).setBlendMode('ADD').setScale(radius / 14).setTint(0xfff3c0);
    this.scene.tweens.add({ targets: flash, alpha: 0, scale: radius / 9, duration: 260, onComplete: () => flash.destroy() });

    const ring = this.scene.add.circle(x, y, radius * 0.4).setStrokeStyle(5, w.color, 0.9).setDepth(44);
    this.scene.tweens.add({
      targets: ring, scale: 2.6, alpha: 0, duration: big ? 520 : 360, ease: 'Cubic.Out', onComplete: () => ring.destroy(),
    });

    // Fireball.
    this.burst(x, y, 'soft', 26 * s + 10, {
      speed: { min: 30, max: 220 * s },
      scale: { start: 0.9 * s + 0.3, end: 0 },
      lifespan: { min: 300, max: 700 },
      tint: [0xffffff, 0xffe08a, w.color, 0xff6a00],
      blendMode: 'ADD',
    });
    // Sparks.
    this.burst(x, y, 'spark', 22 * s + 8, {
      speed: { min: 200, max: 620 * Math.sqrt(s) },
      angle: { min: 200, max: 340 },
      gravityY: 900,
      scale: { start: 0.9, end: 0.1 },
      lifespan: { min: 400, max: 900 },
      tint: [0xffffff, 0xffd24a, w.color],
      blendMode: 'ADD',
    });
    // Dirt chunks.
    this.burst(x, y, 'chunk', 18 * s + 6, {
      speed: { min: 150, max: 480 * Math.sqrt(s) },
      angle: { min: 210, max: 330 },
      gravityY: 1100,
      rotate: { min: 0, max: 360 },
      scale: { min: 0.8, max: 1.8 },
      lifespan: { min: 600, max: 1100 },
      tint: terrainColor,
    }, 42);
    // Smoke column.
    this.burst(x, y - 10, 'soft', 14 * s + 4, {
      speedY: { min: -90, max: -30 },
      speedX: { min: -40, max: 40 },
      scale: { start: 0.8 * s + 0.4, end: 2.2 * s + 0.6 },
      alpha: { start: 0.45, end: 0 },
      lifespan: { min: 1200, max: 2000 },
      tint: [0x3a3a3a, 0x555555, 0x2a2a2a],
    }, 35);

    this.shake(big ? 0.016 : 0.006 + 0.004 * s, big ? 520 : 260);
    if (big && useSettings.getState().screenShake) this.scene.cameras.main.flash(180, 255, 240, 210);
  }

  freezeBurst(x: number, y: number, radius: number) {
    this.burst(x, y, 'chunk', 30, {
      speed: { min: 80, max: 360 },
      scale: { min: 0.6, max: 1.6 },
      rotate: { min: 0, max: 360 },
      lifespan: { min: 500, max: 1100 },
      gravityY: 500,
      tint: [0xffffff, 0x9fe8ff, 0x5fd3ff],
      blendMode: 'ADD',
    });
    const ring = this.scene.add.circle(x, y, radius).setStrokeStyle(6, 0x9fe8ff, 0.9).setDepth(44).setScale(0.3);
    this.scene.tweens.add({ targets: ring, scale: 1.3, alpha: 0, duration: 600, onComplete: () => ring.destroy() });
  }

  heal(x: number, y: number) {
    this.burst(x, y, 'soft', 24, {
      speedY: { min: -160, max: -60 },
      speedX: { min: -40, max: 40 },
      scale: { start: 0.5, end: 0 },
      lifespan: 1000,
      tint: [0x5dff8f, 0xb6ffcb],
      blendMode: 'ADD',
    });
    const ring = this.scene.add.circle(x, y, 50).setStrokeStyle(5, 0x5dff8f, 0.9).setDepth(44).setScale(0.4);
    this.scene.tweens.add({ targets: ring, scale: 1.4, alpha: 0, duration: 700, onComplete: () => ring.destroy() });
  }

  fizzle(x: number, y: number, color: number) {
    this.burst(x, y, 'spark', 14, { speed: { min: 40, max: 160 }, scale: { start: 0.7, end: 0 }, lifespan: 400, tint: color, blendMode: 'ADD' });
  }

  dust(x: number, y: number) {
    this.burst(x, y, 'soft', 10, {
      speedX: { min: -120, max: 120 },
      speedY: { min: -40, max: -10 },
      scale: { start: 0.4, end: 1.1 },
      alpha: { start: 0.4, end: 0 },
      lifespan: 700,
      tint: 0xb59a7a,
    }, 25);
  }

  /** Continuous smoke trail following a projectile (one emitter per track). */
  trail(id: string, x: number, y: number, color: number, style: string) {
    let e = this.trailEmitters.get(id);
    if (!e) {
      e =
        style === 'laser'
          ? this.scene.add.particles(0, 0, 'soft', {
              lifespan: 260, scale: { start: 0.45, end: 0 }, tint: color, blendMode: 'ADD', frequency: 8, alpha: { start: 0.9, end: 0 },
            })
          : this.scene.add.particles(0, 0, 'soft', {
              lifespan: { min: 380, max: 700 },
              scale: { start: style === 'bomblet' ? 0.25 : 0.4, end: 0.9 },
              alpha: { start: 0.5, end: 0 },
              tint: [color, 0xdddddd],
              speed: { min: 2, max: 18 },
              frequency: style === 'bomb' ? 40 : 18,
            });
      e.setDepth(28);
      this.trailEmitters.set(id, e);
    }
    e.setPosition(x, y);
  }

  endTrail(id: string) {
    const e = this.trailEmitters.get(id);
    if (!e) return;
    e.stop();
    this.trailEmitters.delete(id);
    this.scene.time.delayedCall(900, () => e.destroy());
  }

  endAllTrails() {
    for (const id of [...this.trailEmitters.keys()]) this.endTrail(id);
  }
}

/** Burning ground left by napalm. */
export class FireZoneView {
  private emitters: Phaser.GameObjects.Particles.ParticleEmitter[] = [];

  constructor(private scene: Phaser.Scene) {}

  sync(zones: { x: number; radius: number }[], terrain: readonly number[]) {
    for (const e of this.emitters) e.destroy();
    this.emitters = zones.map((z) => {
      const left = Math.max(0, z.x - z.radius);
      const right = Math.min(terrain.length - 1, z.x + z.radius);
      const e = this.scene.add.particles(0, 0, 'soft', {
        x: { min: left, max: right },
        y: 0,
        speedY: { min: -120, max: -50 },
        speedX: { min: -15, max: 15 },
        lifespan: { min: 350, max: 800 },
        scale: { start: 0.55, end: 0 },
        tint: [0xffe08a, 0xff8a00, 0xff3d00],
        blendMode: 'ADD',
        frequency: Math.max(12, 60 - z.radius * 0.3),
        emitCallback: (p: Phaser.GameObjects.Particles.Particle) => {
          p.y = terrain[Math.round(Phaser.Math.Clamp(p.x, 0, terrain.length - 1))] + 2;
        },
      });
      return e.setDepth(15);
    });
  }

  destroy() {
    for (const e of this.emitters) e.destroy();
    this.emitters = [];
  }
}
