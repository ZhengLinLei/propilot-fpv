// Real-world air: mean wind with a boundary-layer height profile, gust events, continuous
// turbulence, "dirty air" behind obstacles, ridge lift on slopes. Plus a LiPo battery model.
import * as THREE from 'three';
import { createNoise2D } from './noise.js';

// mean wind (m/s at 10 m), gust peak (m/s), turbulence intensity
export const WIND_LEVELS = {
  off: { mean: 0, gust: 0, turb: 0 },
  calm: { mean: 1.5, gust: 1.5, turb: 0.08 },
  breezy: { mean: 4, gust: 3.5, turb: 0.12 },
  gusty: { mean: 6.5, gust: 7, turb: 0.17 },
  storm: { mean: 11, gust: 10, turb: 0.24 },
};

// shared with visual effects (smoke drift); m/s in world xz
export const WIND_NOW = { x: 0.6, z: 0 };

const _p = new THREE.Vector3();
const _tmp = [];

export class Wind {
  constructor(level, dirDeg, seed = 1) {
    this.L = WIND_LEVELS[level] || WIND_LEVELS.off;
    this.level = level;
    this.dir0 = (dirDeg * Math.PI) / 180; // direction the wind blows TOWARDS
    this.n = createNoise2D(seed * 13 + 5);
    this.t = 0;
    this.gust = 0; // current gust event strength (m/s)
    this.nextGust = 4 + Math.random() * 8;
    this.gustT = -1; this.gustDur = 3; this.gustAmp = 0;
    this.dir = new THREE.Vector2(Math.sin(this.dir0), Math.cos(this.dir0));
    this.global = 0; // current free-stream speed at 10 m (for visuals)
    this.out = new THREE.Vector3();
    this.turbNow = 0;
    this.shelter = 0;
  }

  update(dt) {
    const L = this.L;
    this.t += dt;
    const t = this.t, n = this.n;
    // slow direction wander (+-25 deg) and slow speed variation
    const a = this.dir0 + n(t * 0.013, 3.1) * 0.45;
    this.dir.set(Math.sin(a), Math.cos(a));
    let base = L.mean * (1 + 0.25 * n(t * 0.05, 7.7));
    // discrete gust events (1-cos shape, like the certification gust model)
    if (L.gust > 0) {
      this.nextGust -= dt;
      if (this.nextGust <= 0 && this.gustT < 0) {
        this.gustT = 0; this.gustDur = 1.8 + Math.random() * 3.2;
        this.gustAmp = L.gust * (0.45 + Math.random() * 0.75);
        this.nextGust = (L.mean > 5 ? 4 : 7) + Math.random() * 12;
      }
      if (this.gustT >= 0) {
        this.gustT += dt;
        const u = this.gustT / this.gustDur;
        this.gust = u >= 1 ? 0 : this.gustAmp * 0.5 * (1 - Math.cos(2 * Math.PI * u));
        if (u >= 1) this.gustT = -1;
      }
    }
    this.global = Math.max(0, base + this.gust);
  }

  // air velocity at a point (m/s, world). cw = collision world, h = heightAt
  sample(pos, cw, h, out = this.out) {
    const L = this.L;
    if (L.mean === 0 && L.gust === 0) { this.turbNow = 0; this.shelter = 0; return out.set(0, 0, 0); }
    const t = this.t, n = this.n;
    const gh = h(pos.x, pos.z);
    const agl = Math.max(0.3, pos.y - gh);
    // log wind profile, roughness z0 = 0.15 m, normalised to 10 m
    const prof = Math.max(0.15, Math.log(agl / 0.15) / Math.log(10 / 0.15));
    let U = this.global * Math.min(1.35, prof);
    // spatial gust patches travelling with the wind
    const sx = pos.x - this.dir.x * U * t, sz = pos.z - this.dir.y * U * t;
    U *= 1 + 0.35 * n(sx * 0.02, sz * 0.02);
    // obstacle shelter / dirty air: something solid just upwind?
    let shelter = 0;
    for (const [d, r] of [[3, 1.6], [7, 2.6], [13, 3.6]]) {
      _p.set(pos.x - this.dir.x * d, pos.y, pos.z - this.dir.y * d);
      if (cw.collide(_p, r, _tmp)) { shelter = Math.max(shelter, 1 - d / 18); }
    }
    this.shelter += (shelter - this.shelter) * 0.2;
    U *= 1 - 0.65 * this.shelter;
    // turbulence: stronger near the ground and in the wake of obstacles
    const ti = L.turb * (1 + 0.8 * Math.exp(-agl / 6) + 1.6 * this.shelter);
    const sig = ti * (this.global + 0.5);
    const f = t * 1.7;
    const tx = n(f + sx * 0.12, 11.3) * 0.7 + n(f * 3.1, 2.2 + sz * 0.1) * 0.3;
    const ty = n(f * 1.3 + 50, sx * 0.1) * 0.7 + n(f * 3.7, 9.1) * 0.3;
    const tz = n(f + 90, sz * 0.12) * 0.7 + n(f * 2.9 + 17, 4.4) * 0.3;
    this.turbNow = sig;
    // angular buffeting noise, 2-8 Hz, coherent in time
    const g = t * 5.3;
    this.torque = this.torque || new THREE.Vector3();
    this.torque.set(n(g, 31.7) + 0.5 * n(g * 2.3, 8.8), n(g * 0.8, 47.1), n(g + 13.1, 61.3) + 0.5 * n(g * 2.1, 5.5));
    // ridge lift: wind blowing up a slope pushes air upwards
    const e = 2;
    const gx = (h(pos.x + e, pos.z) - h(pos.x - e, pos.z)) / (2 * e), gz = (h(pos.x, pos.z + e) - h(pos.x, pos.z - e)) / (2 * e);
    const lift = (this.dir.x * gx + this.dir.y * gz) * U * Math.exp(-agl / 25);
    return out.set(this.dir.x * U + tx * sig, lift + ty * sig * 0.6, this.dir.y * U + tz * sig);
  }
}

// LiPo pack: open-circuit voltage vs state of charge, internal resistance sag, capacity drain.
const OCV = [[0, 3.27], [0.05, 3.5], [0.15, 3.65], [0.3, 3.73], [0.5, 3.8], [0.7, 3.92], [0.85, 4.03], [1, 4.2]];
function ocv(soc) {
  for (let i = 1; i < OCV.length; i++) if (soc <= OCV[i][0]) { const [a, va] = OCV[i - 1], [b, vb] = OCV[i]; return va + ((soc - a) / (b - a)) * (vb - va); }
  return 4.2;
}

export class Battery {
  constructor(cells, mah, thrust4) {
    this.cells = cells; this.mah = mah;
    this.Imax = (thrust4 * 13) / cells; // peak current (A) at full throttle
    this.R = 0.011 * Math.sqrt(1300 / mah); // per-cell internal resistance (ohm)
    this.reset();
  }
  reset() { this.soc = 1; this.used = 0; this.I = 0; this.vCell = 4.2; this.sagV = 4.2; this.warned = false; }
  step(dt, motor, enabled) {
    this.I = this.Imax * Math.pow(Math.max(0, motor), 2.2) + 0.6;
    if (enabled) {
      const ah = (this.I * dt) / 3600;
      this.used += ah * 1000;
      this.soc = Math.max(0, this.soc - ah / (this.mah / 1000));
    }
    const v = ocv(this.soc) - this.I * this.R * (this.soc < 0.15 ? 1.6 : 1);
    this.vCell += (v - this.vCell) * Math.min(1, dt * 12);
    this.sagV = Math.min(this.sagV + dt * 0.3, this.vCell);
  }
  // thrust multiplier (rpm ~ voltage, thrust ~ rpm^2), 1.0 at a healthy loaded 3.95 V/cell
  get thrustFactor() { const k = Math.max(0.45, this.vCell / 3.95); return Math.min(1.12, k * k); }
  get volts() { return this.vCell * this.cells; }
}
