// Analog 5.8 GHz video link: signal quality from distance to the pilot, obstructions between
// pilot and quad (terrain blocks hard, buildings/trees attenuate), multipath fading near the ground.
import { createNoise2D } from './noise.js';

// clean range (m) before the picture starts to degrade, and how hard obstacles hit
export const VIDEO_LEVELS = {
  off: null,
  low: { range: 320, obj: 0.12, terrain: 0.45, flicker: 0.04 },
  medium: { range: 190, obj: 0.2, terrain: 0.7, flicker: 0.07 },
  high: { range: 110, obj: 0.3, terrain: 0.95, flicker: 0.11 },
};

const _p = { x: 0, y: 0, z: 0 };
const _tmp = [];

export class VideoLink {
  constructor(level) {
    this.L = VIDEO_LEVELS[level] || null;
    this.n = createNoise2D(4242);
    this.t = 0;
    this.block = 0; // smoothed obstruction loss
    this.q = 1; // 1 = perfect picture
    this.sig = 0; // 0..1 breakup amount fed to the shader
    this.checkT = 0;
    this.rawBlock = 0;
  }

  update(dt, pilot, pos, cw, heightAt) {
    if (!this.L) { this.sig = 0; this.q = 1; return 0; }
    const L = this.L;
    this.t += dt;
    const dx = pos.x - pilot.x, dy = pos.y - pilot.y, dz = pos.z - pilot.z;
    const dist = Math.hypot(dx, dy, dz);
    // obstruction test ~15 Hz
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 1 / 15;
      const steps = Math.min(24, 4 + Math.floor(dist / 8));
      let terr = 0, obj = 0;
      for (let i = 1; i < steps; i++) {
        const t = i / steps;
        _p.x = pilot.x + dx * t; _p.y = pilot.y + dy * t; _p.z = pilot.z + dz * t;
        const under = heightAt(_p.x, _p.z) - _p.y;
        if (under > 0) terr += Math.min(1, 0.35 + under / 6);
        else if (cw.collide(_p, 0.6, _tmp) > 0) obj += 1;
      }
      // a few metres of solid ground kill it, a building or two just hurt it
      this.rawBlock = Math.min(1.4, terr * L.terrain * (8 / steps) + Math.min(4, obj) * L.obj);
    }
    this.block += (this.rawBlock - this.block) * Math.min(1, dt * (this.rawBlock > this.block ? 10 : 4));
    // free-space falloff past the clean range
    const range = Math.max(0, (dist - L.range) / (L.range * 0.9));
    // multipath: low and far = flickery
    const agl = Math.max(0, pos.y - heightAt(pos.x, pos.z));
    const multi = Math.min(1, dist / L.range) * Math.exp(-agl / 4) * 0.25;
    const fade = (0.5 + 0.5 * this.n(this.t * 2.3, 1.7)) * (0.5 + 0.5 * this.n(this.t * 9.1, 5.3));
    let loss = range * range * 0.9 + this.block + multi + fade * L.flicker * (range * 2 + this.block * 2 + multi * 3);
    // occasional dropouts once the link is already weak
    if (loss > 0.35 && this.n(this.t * 3.7, 9.9) > 0.55) loss += 0.35;
    const target = Math.min(1, Math.max(0, loss));
    this.sig += (target - this.sig) * Math.min(1, dt * 18);
    this.q = 1 - this.sig;
    return this.sig;
  }
}
