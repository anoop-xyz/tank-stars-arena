// Procedural sound effects via WebAudio: no audio files to ship or license.
// A master compressor keeps stacked explosions from clipping. The context is
// created lazily and resumed on the first user gesture (browser autoplay rules).

import { useSettings } from '@/store/settings';

class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;

  constructor() {
    const unlock = () => {
      this.ensure()?.resume().catch(() => {});
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
  }

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    this.ctx = new Ctor();
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    this.master = this.ctx.createGain();
    this.master.connect(comp).connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 1.5;
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return this.ctx;
  }

  private out(): { ctx: AudioContext; dest: GainNode } | null {
    const s = useSettings.getState();
    if (s.muted || s.volume <= 0) return null;
    const ctx = this.ensure();
    if (!ctx || !this.master || ctx.state !== 'running') return null;
    this.master.gain.value = s.volume;
    return { ctx, dest: this.master };
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0) {
    const o = this.out();
    if (!o) return;
    const t0 = o.ctx.currentTime + delay;
    const osc = o.ctx.createOscillator();
    const g = o.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(o.dest);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private burst(dur: number, filterFreq: number, vol: number, type: BiquadFilterType = 'lowpass', slideTo?: number) {
    const o = this.out();
    if (!o || !this.noise) return;
    const t0 = o.ctx.currentTime;
    const src = o.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = o.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(filterFreq, t0);
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const g = o.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(o.dest);
    src.start(t0, Math.random() * 0.4);
    src.stop(t0 + dur);
  }

  click() {
    this.tone(720, 0.05, 'triangle', 0.12);
  }
  hover() {
    this.tone(1100, 0.03, 'sine', 0.04);
  }
  select() {
    this.tone(520, 0.06, 'triangle', 0.12);
    this.tone(880, 0.08, 'triangle', 0.1, undefined, 0.05);
  }
  launch(kind: string) {
    if (kind === 'laser') {
      this.tone(1800, 0.35, 'sawtooth', 0.14, 300);
      return;
    }
    if (kind === 'repair') {
      [523, 659, 784].forEach((f, i) => this.tone(f, 0.18, 'sine', 0.15, undefined, i * 0.08));
      return;
    }
    this.burst(0.25, 2400, 0.35, 'bandpass', 500);
    this.tone(160, 0.22, 'square', 0.12, 60);
  }
  explosion(size: 'small' | 'medium' | 'big') {
    const p = { small: [0.45, 900, 0.5], medium: [0.75, 650, 0.8], big: [1.4, 420, 1] }[size];
    this.burst(p[0], p[1], p[2], 'lowpass', 60);
    this.tone(90, p[0] * 0.8, 'sine', p[2] * 0.6, 30);
  }
  freeze() {
    [1500, 1900, 2400].forEach((f, i) => this.tone(f, 0.25, 'sine', 0.06, f * 1.3, i * 0.05));
  }
  dirt() {
    this.burst(0.5, 400, 0.5, 'lowpass', 120);
  }
  hit() {
    this.tone(220, 0.12, 'square', 0.12, 110);
  }
  tick() {
    this.tone(1250, 0.05, 'sine', 0.1);
  }
  yourTurn() {
    this.tone(660, 0.12, 'triangle', 0.15);
    this.tone(990, 0.16, 'triangle', 0.15, undefined, 0.1);
  }
  pop() {
    this.tone(500, 0.08, 'sine', 0.15, 900);
  }
  move() {
    this.burst(0.08, 300, 0.08, 'lowpass');
  }
  victory() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.3, 'triangle', 0.18, undefined, i * 0.13));
  }
  defeat() {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.16, undefined, i * 0.16));
  }
}

export const sound = new Sound();
