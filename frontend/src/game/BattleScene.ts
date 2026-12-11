// The battle scene is a renderer for authoritative server state. It never
// decides outcomes: it animates the shot timelines the server sends, draws
// the local player's aim preview (using the shared simulator) and turns
// pointer drags into aim intents.

import Phaser from 'phaser';
import {
  SAMPLE_RATE,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  resolveSkins,
  carveCrater,
  getWeapon,
  previewPath,
  raiseMound,
  turretPivot,
  type ExplosionEvent,
  type PlayerId,
  type RoomView,
  type ShotResult,
} from '@shared';
import { gameEvents, net } from '@/net/client';
import { useAim } from '@/store/aim';
import { useDisplay, useSession } from '@/store/session';
import { useSettings } from '@/store/settings';
import { sound } from '@/audio/sound';
import { Effects, FireZoneView } from './Effects';
import { TankView } from './TankView';
import { TerrainView } from './TerrainView';
import { EXT_W, PAD_X, PAD_Y, makeMountainsTexture, makeSkyTexture, makeStaticTextures } from './textures';
import { themeFor, type Theme } from './themes';

interface Playback {
  shot: ShotResult;
  start: number;
  exploded: Set<number>;
  finished: Set<number>;
  sprites: Map<number, Phaser.GameObjects.Image>;
  beams: Map<number, Phaser.GameObjects.Graphics>;
  fallsDone: boolean;
  lastBlastAt: number;
}

export class BattleScene extends Phaser.Scene {
  private room!: RoomView;
  private me: PlayerId = 'p1';
  private theme!: Theme;
  private terrain: number[] = [];
  private terrainView!: TerrainView;
  private tanks!: Record<PlayerId, TankView>;
  private effects!: Effects;
  private fireZones!: FireZoneView;
  private preview!: Phaser.GameObjects.Graphics;
  private clouds: Phaser.GameObjects.Image[] = [];
  private playback: Playback | null = null;
  private pendingRoom: RoomView | null = null;
  private lastTurnSeen = -1;
  private dragging = false;
  private lastMoveSound = 0;
  private cleanups: (() => void)[] = [];
  private hp: Record<PlayerId, number> = { p1: 0, p2: 0 };

  constructor() {
    super('Battle');
  }

  create() {
    const session = useSession.getState();
    this.room = session.room!;
    this.me = session.playerId ?? 'p1';
    this.theme = themeFor(this.room.theme);

    makeStaticTextures(this, resolveSkins(this.room.tanks.p1.skin, this.room.tanks.p2.skin));
    makeSkyTexture(this, this.theme, 'sky');
    makeMountainsTexture(this, this.theme, 'mountains', this.room.matchId * 7919 + Number(this.room.code));

    const hex = (c: string) => Phaser.Display.Color.HexStringToColor(c).color;
    // Sky continues above the world and dirt below it, for tall screens.
    this.add.rectangle(-PAD_X, -PAD_Y, EXT_W, PAD_Y + 2, hex(this.theme.sky[0])).setOrigin(0).setDepth(0);
    this.add.image(-PAD_X, 0, 'sky').setOrigin(0).setDepth(0);
    this.makeClouds();
    this.add.image(-PAD_X, 0, 'mountains').setOrigin(0).setDepth(2);
    this.add.rectangle(-PAD_X, WORLD_HEIGHT - 2, EXT_W, PAD_Y, hex(this.theme.dirtBottom)).setOrigin(0).setDepth(10);

    this.terrain = this.room.terrain.slice();
    this.terrainView = new TerrainView(this, this.theme);
    this.terrainView.draw(this.terrain);

    this.tanks = {
      p1: new TankView(this, 'p1', this.room.tanks.p1.x, this.room.tanks.p1.y, this.room.tanks.p1.name),
      p2: new TankView(this, 'p2', this.room.tanks.p2.x, this.room.tanks.p2.y, this.room.tanks.p2.name),
    };
    this.effects = new Effects(this);
    this.fireZones = new FireZoneView(this);
    this.preview = this.add.graphics().setDepth(50);

    this.applyRoom(this.room);
    this.wire();
    this.fitCamera();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.fitCamera, this);
    this.cameras.main.fadeIn(350, 10, 15, 31);
  }

  /** Zoom so the whole 1920x1080 world fits, centred; extra space shows scenery. */
  private fitCamera() {
    const { width, height } = this.scale.gameSize;
    const cam = this.cameras.main;
    cam.setSize(width, height);
    cam.setZoom(Math.min(width / WORLD_WIDTH, height / WORLD_HEIGHT));
    cam.centerOn(WORLD_WIDTH / 2, WORLD_HEIGHT / 2);
  }

  // ---------------------------------------------------------------- wiring

  private wire() {
    this.cleanups.push(
      useSession.subscribe((s, prev) => {
        if (s.room && s.room !== prev.room && s.room.matchId === this.room.matchId) this.onRoom(s.room);
      }),
      useAim.subscribe((s, prev) => {
        if (s.angleDeg !== prev.angleDeg || s.power !== prev.power || s.weaponId !== prev.weaponId) this.onLocalAim();
        if (s.firing !== prev.firing) this.drawPreview();
      }),
      useSettings.subscribe(() => this.drawPreview()),
      gameEvents.on('shot', (s) => this.playShot(s)),
      gameEvents.on('aim', (a) => {
        if (a.playerId !== this.me) this.tanks[a.playerId].setAim(a.angleDeg);
      }),
      gameEvents.on('moved', (m) => this.onMoved(m)),
      gameEvents.on('emote', (e) => this.tanks[e.playerId].showEmote(e.emote)),
    );

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (!this.isMyTurn()) return;
      this.dragging = true;
      this.aimAt(p);
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.dragging && p.isDown) this.aimAt(p);
    });
    const stop = () => (this.dragging = false);
    this.input.on('pointerup', stop);
    this.input.on('pointerupoutside', stop);

    const cleanup = () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.fitCamera, this);
      this.cleanups.forEach((fn) => fn());
      this.cleanups = [];
      this.fireZones?.destroy();
    };
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    this.events.once(Phaser.Scenes.Events.DESTROY, cleanup);
  }

  private makeClouds() {
    for (let i = 0; i < 12; i++) {
      const scale = Phaser.Math.FloatBetween(0.5, 1.4);
      const c = this.add
        .image(Phaser.Math.Between(-PAD_X, WORLD_WIDTH + PAD_X), Phaser.Math.Between(50, 360), 'cloud')
        .setScale(scale, scale * 0.8)
        .setAlpha(this.theme.cloudAlpha * Phaser.Math.FloatBetween(0.6, 1))
        .setTint(this.theme.cloud)
        .setDepth(1);
      this.clouds.push(c);
    }
  }

  // ----------------------------------------------------------------- state

  private isMyTurn(): boolean {
    return (
      this.room.phase === 'playing' &&
      this.room.currentTurn === this.me &&
      !this.playback &&
      !useAim.getState().firing
    );
  }

  private onRoom(room: RoomView) {
    if (this.playback) this.pendingRoom = room;
    else this.applyRoom(room);
  }

  private applyRoom(room: RoomView) {
    this.room = room;
    if (!sameTerrain(this.terrain, room.terrain)) {
      this.terrain = room.terrain.slice();
      this.terrainView.draw(this.terrain);
    }

    const myTurn = room.phase === 'playing' && room.currentTurn === this.me;
    for (const id of ['p1', 'p2'] as PlayerId[]) {
      const t = room.tanks[id];
      const view = this.tanks[id];
      view.setName(t.name);
      view.place(t.x, t.y, this.terrain);
      view.setHealth(t.health);
      view.setFrozen(t.frozen);
      view.setActive(room.phase === 'playing' && room.currentTurn === id);
      if (!(id === this.me && myTurn)) view.setAim(t.angleDeg);
      this.hp[id] = t.health;
    }
    useDisplay.setState({ hp: { ...this.hp } });
    this.fireZones.sync(room.fireZones, this.terrain);

    if (room.phase === 'playing' && room.turnNumber !== this.lastTurnSeen) {
      this.lastTurnSeen = room.turnNumber;
      for (const ev of room.turnEvents) {
        this.tanks[ev.target].popText(`🔥 -${ev.amount}`, '#ff9a3c');
      }
      if (myTurn) {
        const t = room.tanks[this.me];
        useAim.getState().set({ angleDeg: t.angleDeg, power: t.power, weaponId: t.weaponId, firing: false });
        this.tanks[this.me].setAim(t.angleDeg);
        sound.yourTurn();
      }
    }
    this.drawPreview();
  }

  private onMoved(m: { id: PlayerId; x: number; y: number; fuel: number }) {
    const room = useSession.getState().room;
    if (!room || room.matchId !== this.room.matchId) return;
    this.tanks[m.id].place(m.x, m.y, this.terrain, true);
    const now = this.time.now;
    if (now - this.lastMoveSound > 140) {
      this.lastMoveSound = now;
      sound.move();
      this.effects.dust(m.x, m.y);
    }
    // Keep the store in sync (fuel bar, preview origin).
    const tanks = { ...room.tanks, [m.id]: { ...room.tanks[m.id], x: m.x, y: m.y, fuel: m.fuel } };
    useSession.setState({ room: { ...room, tanks } });
  }

  // ------------------------------------------------------------------ aim

  private aimAt(p: Phaser.Input.Pointer) {
    const t = this.room.tanks[this.me];
    const pivot = turretPivot(t);
    const dx = p.worldX - pivot.x;
    const dy = pivot.y - p.worldY;
    let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (angle < 0) angle = dx >= 0 ? 0 : 180;
    const dist = Math.hypot(dx, dy);
    useAim.getState().set({ angleDeg: angle, power: Math.min(100, dist / 5.2) });
  }

  private onLocalAim() {
    if (!this.isMyTurn()) return;
    this.tanks[this.me].setAim(useAim.getState().angleDeg);
    this.drawPreview();
    net.sendAim();
  }

  private drawPreview() {
    const g = this.preview;
    g.clear();
    if (!this.isMyTurn()) return;
    const aim = useAim.getState();
    const weapon = getWeapon(aim.weaponId);
    if (weapon.kind === 'repair') return;
    const t = this.room.tanks[this.me];
    const long = useSettings.getState().aimGuide === 'long';
    const seconds = weapon.kind === 'laser' ? 2 : long ? 1.4 : 0.6;
    const pts = previewPath(t, aim.angleDeg, aim.power, weapon, this.terrain, this.room.wind, seconds);
    const step = weapon.kind === 'laser' ? 2 : 4;
    for (let i = step; i < pts.length; i += step) {
      const k = 1 - i / pts.length;
      g.fillStyle(0xffffff, 0.25 + 0.65 * k);
      g.fillCircle(pts[i].x, pts[i].y, 2.5 + 2.5 * k);
    }
  }

  // ------------------------------------------------------------- playback

  private playShot(shot: ShotResult) {
    if (shot.after.matchId !== this.room.matchId) return;
    if (this.playback) this.finishShot();
    this.dragging = false;
    this.preview.clear();
    useDisplay.setState({ animating: true });
    for (const id of ['p1', 'p2'] as PlayerId[]) this.tanks[id].setActive(false);

    const shooter = this.tanks[shot.shooter];
    const weapon = getWeapon(shot.weaponId);
    shooter.setAim(shot.angleDeg);
    if (shot.projectiles.length) {
      shooter.recoil();
      const m = shooter.muzzle();
      this.effects.muzzleFlash(m.x, m.y, weapon.color);
      this.effects.shake(0.003, 120);
    }
    sound.launch(weapon.kind);

    this.playback = {
      shot,
      start: performance.now(),
      exploded: new Set(),
      finished: new Set(),
      sprites: new Map(),
      beams: new Map(),
      fallsDone: shot.falls.length === 0,
      lastBlastAt: shot.explosions.reduce((m, e) => Math.max(m, e.atMs), 0),
    };
  }

  update(_time: number, delta: number) {
    const drift = (6 + this.room.wind * 55) * (delta / 1000);
    for (const c of this.clouds) {
      c.x += drift * c.scaleX;
      if (c.x > WORLD_WIDTH + PAD_X + 200) c.x = -PAD_X - 200;
      if (c.x < -PAD_X - 200) c.x = WORLD_WIDTH + PAD_X + 200;
    }

    const pb = this.playback;
    if (!pb) return;
    // Wall-clock time: if the tab was hidden, playback catches up instead of lagging behind the server.
    const elapsed = performance.now() - pb.start;
    const weapon = getWeapon(pb.shot.weaponId);

    pb.shot.projectiles.forEach((track, i) => {
      if (pb.finished.has(i) || elapsed < track.startMs) return;
      const f = ((elapsed - track.startMs) / 1000) * SAMPLE_RATE;
      const idx = Math.floor(f);
      const key = `${pb.start}:${i}`;
      if (idx >= track.path.length - 1) {
        pb.finished.add(i);
        pb.sprites.get(i)?.destroy();
        pb.sprites.delete(i);
        const beam = pb.beams.get(i);
        if (beam) this.tweens.add({ targets: beam, alpha: 0, duration: 300, onComplete: () => beam.destroy() });
        this.effects.endTrail(key);
        return;
      }
      const a = track.path[idx];
      const b = track.path[idx + 1];
      const k = f - idx;
      const x = a.x + (b.x - a.x) * k;
      const y = a.y + (b.y - a.y) * k;
      const rot = Math.atan2(b.y - a.y, b.x - a.x);

      if (track.style === 'laser') {
        let beam = pb.beams.get(i);
        if (!beam) pb.beams.set(i, (beam = this.add.graphics().setDepth(46).setBlendMode(Phaser.BlendModes.ADD)));
        const o = track.path[0];
        beam.clear();
        beam.lineStyle(16, weapon.color, 0.25).lineBetween(o.x, o.y, x, y);
        beam.lineStyle(6, weapon.color, 0.8).lineBetween(o.x, o.y, x, y);
        beam.lineStyle(2, 0xffffff, 1).lineBetween(o.x, o.y, x, y);
      } else {
        let sprite = pb.sprites.get(i);
        if (!sprite) {
          const tex = track.style === 'bomblet' ? 'bomblet' : track.style === 'bomb' ? 'bomb' : 'shell';
          sprite = this.add.image(x, y, tex).setDepth(30);
          if (tex === 'shell') sprite.setTint(0xffffff, weapon.color, 0xffffff, weapon.color);
          pb.sprites.set(i, sprite);
        }
        sprite.setPosition(x, y).setRotation(track.style === 'bomb' ? rot - Math.PI / 2 : rot);
      }
      this.effects.trail(key, x, y, weapon.trailColor, track.style);
    });

    pb.shot.explosions.forEach((e, j) => {
      if (!pb.exploded.has(j) && elapsed >= e.atMs) {
        pb.exploded.add(j);
        this.explode(e);
      }
    });

    if (!pb.fallsDone && elapsed >= pb.lastBlastAt + 150) {
      pb.fallsDone = true;
      for (const fall of pb.shot.falls) {
        const view = this.tanks[fall.target];
        view.fall(fall.toY, this.terrain, () => {
          if (fall.toY > fall.fromY) this.effects.dust(view.x, fall.toY);
          if (fall.damage > 0) {
            this.hp[fall.target] = Math.max(0, this.hp[fall.target] - fall.damage);
            view.setHealth(this.hp[fall.target]);
            view.popText(`-${fall.damage}`, '#ff8a5c');
            useDisplay.setState({ hp: { ...this.hp } });
          }
        });
      }
    }

    if (elapsed >= pb.shot.durationMs) this.finishShot();
  }

  private explode(e: ExplosionEvent) {
    const weapon = getWeapon(e.weaponId);
    const dirt = Phaser.Display.Color.HexStringToColor(this.theme.dirtTop).color;
    switch (e.effect) {
      case 'heal':
        this.effects.heal(e.x, e.y);
        break;
      case 'fizzle':
        this.effects.fizzle(e.x, e.y, weapon.color);
        break;
      case 'dirt':
        raiseMound(this.terrain, e.x, e.radius);
        this.terrainView.draw(this.terrain);
        this.effects.dust(e.x, e.y);
        this.effects.dust(e.x - e.radius / 2, e.y);
        this.effects.dust(e.x + e.radius / 2, e.y);
        this.effects.shake(0.006, 300);
        sound.dirt();
        break;
      default:
        carveCrater(this.terrain, e.x, e.y, e.radius);
        this.terrainView.addScorch(e.x, e.y, e.radius * 1.25);
        this.terrainView.draw(this.terrain);
        this.effects.explosion(e.x, e.y, e.radius, e.weaponId, e.big, dirt);
        if (e.effect === 'freeze') {
          this.effects.freezeBurst(e.x, e.y, e.radius);
          sound.freeze();
        }
        sound.explosion(e.big ? 'big' : e.radius >= 60 ? 'medium' : 'small');
    }

    for (const d of e.damage) {
      const view = this.tanks[d.target];
      this.hp[d.target] = Math.max(0, this.hp[d.target] - d.amount);
      view.setHealth(this.hp[d.target]);
      if (d.amount < 0) {
        view.popText(`+${-d.amount}`, '#5dff8f', true);
      } else {
        view.popText(`-${d.amount}`, d.critical ? '#ffd24a' : '#ff5c5c', d.critical || d.amount >= 150);
        if (d.critical) this.time.delayedCall(140, () => view.popText('CRITICAL!', '#ffd24a'));
        else if (d.directHit) this.time.delayedCall(140, () => view.popText('DIRECT HIT', '#ffffff'));
        if (e.effect === 'freeze') view.setFrozen(true);
        sound.hit();
      }
    }
    if (e.damage.length) useDisplay.setState({ hp: { ...this.hp } });
  }

  private finishShot() {
    const pb = this.playback;
    if (!pb) return;
    this.playback = null;
    for (const s of pb.sprites.values()) s.destroy();
    for (const b of pb.beams.values()) b.destroy();
    this.effects.endAllTrails();
    // Catch up on anything a slow frame skipped.
    pb.shot.explosions.forEach((e, j) => !pb.exploded.has(j) && this.explode(e));
    useDisplay.setState({ animating: false });
    const next = this.pendingRoom;
    this.pendingRoom = null;
    this.applyRoom(next ?? pb.shot.after);
  }
}

function sameTerrain(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false;
  return true;
}
