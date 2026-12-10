// Visual tank: tilts to the slope, flips toward its aim, recoils, shows a
// nameplate + health bar, a turn marker, frozen/burning states and emotes.

import Phaser from 'phaser';
import { MAX_HEALTH, MUZZLE_LENGTH, TURRET_PIVOT_Y, slopeAt, type PlayerId } from '@shared';

/** Visual scale of the hull art (textures are drawn at 1x). */
const HULL_SCALE = 1.25;
import { TANK_TEX_H } from './textures';

const EMOTE_TEXT: Record<string, string> = {
  gg: '🤝 GG',
  nice: '👍 Nice shot!',
  oops: '😅 Oops',
  haha: '😂 Haha',
  angry: '😠 Grr!',
  wave: '👋 Hi!',
};

export class TankView {
  readonly root: Phaser.GameObjects.Container;
  private hull: Phaser.GameObjects.Container;
  private body: Phaser.GameObjects.Image;
  private barrel: Phaser.GameObjects.Image;
  private plate: Phaser.GameObjects.Container;
  private nameText: Phaser.GameObjects.Text;
  private hpBar: Phaser.GameObjects.Graphics;
  private marker: Phaser.GameObjects.Text;
  private ice: Phaser.GameObjects.Image;
  private markerTween: Phaser.Tweens.Tween;
  private aimDeg = 45;
  private hp = MAX_HEALTH;
  private dead = false;
  private bubble?: Phaser.GameObjects.Container;

  constructor(private scene: Phaser.Scene, readonly id: PlayerId, x: number, y: number, name: string) {
    this.body = scene.add.image(0, 0, `tank_${id}`).setOrigin(0.5, 1);
    this.barrel = scene.add.image(0, -TURRET_PIVOT_Y / HULL_SCALE + 1, `barrel_${id}`).setOrigin(0.08, 0.5);
    this.hull = scene.add.container(0, 0, [this.barrel, this.body]).setScale(HULL_SCALE);
    this.ice = scene.add.image(0, (-TANK_TEX_H * HULL_SCALE) / 2, 'soft').setTint(0x9fe8ff).setAlpha(0).setScale(2, 1.4);

    this.nameText = scene.add
      .text(0, 0, name, { fontFamily: 'Inter, sans-serif', fontSize: '17px', fontStyle: '700', color: '#ffffff' })
      .setOrigin(0.5, 1)
      .setShadow(0, 2, 'rgba(0,0,0,0.7)', 4);
    this.hpBar = scene.add.graphics();
    this.plate = scene.add.container(0, -92, [this.nameText, this.hpBar]);

    this.marker = scene.add.text(0, -142, '▼', { fontSize: '26px', color: '#ffd24a' }).setOrigin(0.5).setVisible(false);
    this.marker.setShadow(0, 0, 'rgba(255,210,74,0.9)', 10);
    this.markerTween = scene.tweens.add({ targets: this.marker, y: -130, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.InOut' });

    this.root = scene.add.container(x, y, [this.hull, this.ice, this.plate, this.marker]).setDepth(20);
    this.drawHp();
  }

  setName(name: string) {
    this.nameText.setText(name);
  }

  get x() {
    return this.root.x;
  }
  get y() {
    return this.root.y;
  }

  place(x: number, y: number, terrain: readonly number[], animate = false) {
    const tilt = Phaser.Math.Clamp(Math.atan(slopeAt(terrain, x, 22)), -0.45, 0.45);
    if (animate) {
      this.scene.tweens.add({ targets: this.root, x, y, duration: 90, ease: 'Linear' });
      this.scene.tweens.add({ targets: this.hull, rotation: tilt, duration: 90 });
    } else {
      this.root.setPosition(x, y);
      this.hull.setRotation(tilt);
    }
    this.applyAim();
  }

  /** Smooth drop after the ground beneath was blown away. */
  fall(toY: number, terrain: readonly number[], onLand?: () => void) {
    const tilt = Phaser.Math.Clamp(Math.atan(slopeAt(terrain, this.root.x, 22)), -0.45, 0.45);
    this.scene.tweens.add({
      targets: this.root,
      y: toY,
      duration: 380,
      ease: 'Quad.In',
      onComplete: () => onLand?.(),
    });
    this.scene.tweens.add({ targets: this.hull, rotation: tilt, duration: 380 });
  }

  setAim(angleDeg: number) {
    this.aimDeg = angleDeg;
    this.applyAim();
  }

  private applyAim() {
    const facingLeft = this.aimDeg > 90;
    this.body.setFlipX(facingLeft);
    // Barrel rotation is in hull space; cancel the hull tilt so aim stays absolute.
    this.barrel.setRotation((-this.aimDeg * Math.PI) / 180 - this.hull.rotation);
  }

  setHealth(hp: number) {
    const before = this.hp;
    this.hp = Math.max(0, hp);
    this.drawHp();
    if (this.hp < before) {
      this.body.setTintFill(0xffffff);
      this.scene.time.delayedCall(70, () => this.body.clearTint());
    }
    if (this.hp <= 0 && !this.dead) {
      this.dead = true;
      this.marker.setVisible(false);
      this.body.setTint(0x333333);
      this.barrel.setTint(0x333333);
      this.scene.tweens.add({ targets: this.barrel, rotation: this.barrel.rotation + 0.6, duration: 600, ease: 'Bounce.Out' });
    } else if (this.hp > 0 && this.dead) {
      this.dead = false;
      this.body.clearTint();
      this.barrel.clearTint();
    }
  }

  setFrozen(frozen: boolean) {
    this.scene.tweens.add({ targets: this.ice, alpha: frozen ? 0.55 : 0, duration: 250 });
    if (frozen) this.body.setTint(0xbfefff);
    else if (!this.dead) this.body.clearTint();
  }

  setActive(active: boolean) {
    this.marker.setVisible(active && !this.dead);
  }

  private drawHp() {
    const g = this.hpBar;
    const w = 78;
    const frac = this.hp / MAX_HEALTH;
    const color = frac > 0.6 ? 0x4ade80 : frac > 0.3 ? 0xfacc15 : 0xef4444;
    g.clear();
    g.fillStyle(0x000000, 0.55);
    g.fillRoundedRect(-w / 2 - 2, 4, w + 4, 10, 5);
    g.fillStyle(color, 1);
    if (frac > 0) g.fillRoundedRect(-w / 2, 6, Math.max(6, w * frac), 6, 3);
  }

  recoil() {
    const dx = this.aimDeg > 90 ? 6 : -6;
    this.scene.tweens.add({ targets: this.hull, x: dx, duration: 60, yoyo: true, ease: 'Quad.Out' });
    this.scene.tweens.add({ targets: this.barrel, scaleX: 0.8, duration: 70, yoyo: true });
  }

  /** World-space muzzle point (for muzzle flash). */
  muzzle(): { x: number; y: number } {
    const a = (this.aimDeg * Math.PI) / 180;
    return { x: this.root.x + Math.cos(a) * MUZZLE_LENGTH, y: this.root.y - TURRET_PIVOT_Y - Math.sin(a) * MUZZLE_LENGTH };
  }

  popText(text: string, color: string, big = false) {
    const t = this.scene.add
      .text(this.root.x + Phaser.Math.Between(-16, 16), this.root.y - 108, text, {
        fontFamily: 'Russo One, Inter, sans-serif',
        fontSize: big ? '44px' : '32px',
        color,
        stroke: '#000000',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(60)
      .setScale(0.4);
    this.scene.tweens.add({ targets: t, scale: 1, duration: 180, ease: 'Back.Out' });
    this.scene.tweens.add({ targets: t, y: t.y - 70, alpha: 0, delay: 650, duration: 700, onComplete: () => t.destroy() });
  }

  showEmote(emote: string) {
    this.bubble?.destroy();
    const label = this.scene.add
      .text(0, 0, EMOTE_TEXT[emote] ?? emote, { fontFamily: 'Inter, sans-serif', fontSize: '22px', fontStyle: '700', color: '#111827' })
      .setOrigin(0.5);
    const w = label.width + 28;
    const bg = this.scene.add.graphics();
    bg.fillStyle(0xffffff, 0.95);
    bg.fillRoundedRect(-w / 2, -24, w, 48, 20);
    bg.fillTriangle(-8, 22, 8, 22, 0, 34);
    this.bubble = this.scene.add.container(this.root.x, this.root.y - 178, [bg, label]).setDepth(70).setScale(0);
    this.scene.tweens.add({ targets: this.bubble, scale: 1, duration: 220, ease: 'Back.Out' });
    const b = this.bubble;
    this.scene.tweens.add({ targets: b, alpha: 0, delay: 2200, duration: 300, onComplete: () => b.destroy() });
  }

  destroy() {
    this.markerTween.stop();
    this.bubble?.destroy();
    this.root.destroy();
  }
}
