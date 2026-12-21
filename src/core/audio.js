// Motor / wind / UI sounds with WebAudio (no assets).
export class Audio {
  constructor() { this.ctx = null; this.volume = 0.6; }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const ctx = (this.ctx = new C());
    this.master = ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(ctx.destination);

    // motor: two detuned saws + square through lowpass
    this.motorGain = ctx.createGain(); this.motorGain.gain.value = 0;
    this.motorFilter = ctx.createBiquadFilter(); this.motorFilter.type = 'lowpass'; this.motorFilter.Q.value = 2;
    this.oscs = [];
    for (const [type, mul, g] of [['sawtooth', 1, 0.5], ['sawtooth', 1.013, 0.4], ['square', 3, 0.12]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = 80;
      const og = ctx.createGain(); og.gain.value = g;
      o.connect(og).connect(this.motorFilter); o.start();
      this.oscs.push({ o, mul });
    }
    this.motorFilter.connect(this.motorGain).connect(this.master);

    // noise for prop wash / wind
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;
    const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true;
    this.windFilter = ctx.createBiquadFilter(); this.windFilter.type = 'bandpass'; this.windFilter.Q.value = 0.7;
    this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
    n.connect(this.windFilter).connect(this.windGain).connect(this.master); n.start();
  }

  setVolume(v) { this.volume = v; if (this.master) this.master.gain.value = v; }

  motor(level, speed, armed, active) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const on = active && armed;
    const f = 70 + level * 520;
    for (const { o, mul } of this.oscs) o.frequency.setTargetAtTime(f * mul, t, 0.02);
    this.motorFilter.frequency.setTargetAtTime(400 + level * 3800, t, 0.03);
    this.motorGain.gain.setTargetAtTime(on ? 0.05 + level * 0.16 : 0, t, 0.05);
    this.windFilter.frequency.setTargetAtTime(300 + speed * 25, t, 0.05);
    this.windGain.gain.setTargetAtTime(active ? Math.min(0.25, speed * speed * 0.00012) + (on ? level * 0.05 : 0) : 0, t, 0.08);
  }

  beep(freq = 880, dur = 0.12, type = 'sine', vol = 0.25) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  // Betaflight-style beeper: ~2.7 kHz square chirps while on. dist = metres from the listener.
  buzzer(on, dist = 0) {
    if (!this.ctx) return;
    if (!this.buzz) {
      const o = this.ctx.createOscillator(); o.type = 'square'; o.frequency.value = 2730;
      const g = this.ctx.createGain(); g.gain.value = 0;
      o.connect(g).connect(this.master); o.start();
      this.buzz = { o, g, phase: 0 };
    }
    const t = this.ctx.currentTime;
    const chirp = on && (Math.floor(t * 5) % 2 === 0);
    const vol = 0.09 / (1 + dist * 0.08);
    this.buzz.g.gain.setTargetAtTime(chirp ? vol : 0, t, 0.004);
  }
  // analog receiver hiss, follows the video breakup
  staticNoise(level) {
    if (!this.ctx) return;
    if (!this.hiss) {
      const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
      const f = this.ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2500;
      const g = this.ctx.createGain(); g.gain.value = 0;
      s.connect(f).connect(g).connect(this.master); s.start();
      this.hiss = g;
    }
    this.hiss.gain.setTargetAtTime(Math.min(0.12, level * level * 0.14), this.ctx.currentTime, 0.03);
  }
  armTone(on) {
    if (on) { this.beep(880, 0.08, 'square', 0.12); setTimeout(() => this.beep(1320, 0.12, 'square', 0.12), 90); }
    else { this.beep(1320, 0.08, 'square', 0.12); setTimeout(() => this.beep(660, 0.14, 'square', 0.12), 90); }
  }
  error() { this.beep(220, 0.18, 'square', 0.12); setTimeout(() => this.beep(220, 0.18, 'square', 0.12), 220); }
  gate() { this.beep(1320, 0.09, 'triangle', 0.2); setTimeout(() => this.beep(1760, 0.12, 'triangle', 0.18), 70); }
  crash() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
    s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t + 0.5);
  }
  // explosion: low thump + rumbling noise, delayed by the speed of sound
  explosion(dist = 50, size = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + Math.min(1.5, dist / 343);
    const vol = Math.min(1.2, (0.9 * Math.sqrt(size)) / (1 + dist * 0.025));
    const o = this.ctx.createOscillator(), og = this.ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.6);
    og.gain.setValueAtTime(vol, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    o.connect(og).connect(this.master); o.start(t); o.stop(t + 1);
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(Math.max(500, 3000 - dist * 12), t); f.frequency.exponentialRampToValueAtTime(140, t + 1.8);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(vol * 0.9, t); g.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + 2.3);
  }
  launch() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.8;
    f.frequency.setValueAtTime(600, t); f.frequency.exponentialRampToValueAtTime(2400, t + 0.25); f.frequency.exponentialRampToValueAtTime(900, t + 1.4);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0, t); g.gain.linearRampToValueAtTime(0.35, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + 1.6);
  }
  hit(strength) {
    if (!this.ctx || strength < 1.5) return;
    const t = this.ctx.currentTime;
    const s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900;
    const g = this.ctx.createGain(); g.gain.setValueAtTime(Math.min(0.4, strength * 0.04), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    s.connect(f).connect(g).connect(this.master); s.start(t); s.stop(t + 0.15);
  }
}
