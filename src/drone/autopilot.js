// Return to home: climbs above the obstacles, flies to the pad, lands and lets the flight disarm.
// It only produces stick inputs (ANGLE mode), so the drone keeps its real physics.
import * as THREE from 'three';

const G = 9.81, MAX_TILT = 28 * Math.PI / 180;
const clamp = THREE.MathUtils.clamp;
const _f = new THREE.Vector3(), _up = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class ReturnHome {
  constructor(sim, world, home, rates) {
    this.sim = sim; this.home = home; this.rates = rates;
    this.inp = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };
    this.ix = 0; this.iz = 0; this.iy = 0;
    this.done = false; this.free = false;
    const d = this.dist;
    this.alt = d < 6 ? sim.pos.y : this.safeAltitude(world, d);
    this.phase = d < 6 ? 'land' : 'climb';
  }

  get dist() { return Math.hypot(this.home.x - this.sim.pos.x, this.home.z - this.sim.pos.z); }
  get label() { return { climb: 'CLIMBING', go: `${Math.round(this.dist)} m`, land: 'LANDING' }[this.phase]; }

  // lowest height with a clear straight line home
  safeAltitude(world, d) {
    const p = this.sim.pos, h = this.home;
    let alt = Math.max(p.y, h.y + 12);
    const n = Math.max(12, Math.ceil(d / 1.5));
    for (let k = 0; k < 40; k++, alt += 4) {
      _a.set(p.x, alt, p.z); _b.set(h.x, alt, h.z);
      if (world.segmentClear(_a, _b, 2.5, n) >= 1) break;
    }
    return alt;
  }

  // the pilot takes over by moving roll / pitch (once they have been released after switching RTH on)
  overridden(user) {
    const m = Math.max(Math.abs(user.roll), Math.abs(user.pitch));
    if (m < 0.15) this.free = true;
    return this.free && m > 0.35;
  }

  update(dt) {
    const s = this.sim, p = s.pos, v = s.vel, ph = s.ph, h = this.home, out = this.inp;
    const dx = h.x - p.x, dz = h.z - p.z, d = Math.hypot(dx, dz);
    if (this.phase === 'climb' && p.y > this.alt - 1.5) this.phase = 'go';
    if (this.phase === 'go' && d < 2) this.phase = 'land';

    // wanted velocity
    const sp = this.phase === 'climb' ? 0 : this.phase === 'go' ? Math.min(14, d * 0.45 + 0.4) : Math.min(2.5, d * 0.9);
    const vx = d > 0.05 ? (dx / d) * sp : 0, vz = d > 0.05 ? (dz / d) * sp : 0;
    let vy = clamp((this.alt - p.y) * 0.9, -3, 6);
    if (this.phase === 'land') {
      const agl = p.y - h.y;
      vy = d < 1.6 ? -clamp(agl * 0.45, 0.45, 3.5) : 0;
      if (s.onGround && agl < 1.5) { this.done = true; }
    }

    // horizontal acceleration, with an integral that cancels the wind
    const ex = vx - v.x, ez = vz - v.z;
    this.ix = clamp(this.ix + ex * dt * 0.5, -4, 4); this.iz = clamp(this.iz + ez * dt * 0.5, -4, 4);
    const ax = ex * 1.3 + this.ix, az = ez * 1.3 + this.iz;
    _f.set(0, 0, -1).applyQuaternion(s.q);
    const yaw = Math.atan2(-_f.x, -_f.z);
    const fwd = -Math.sin(yaw) * ax - Math.cos(yaw) * az, right = Math.cos(yaw) * ax - Math.sin(yaw) * az;
    const maxA = this.rates.angleMax * Math.PI / 180;
    out.pitch = clamp(Math.atan2(fwd, G), -MAX_TILT, MAX_TILT) / maxA;
    out.roll = clamp(Math.atan2(right, G), -MAX_TILT, MAX_TILT) / maxA;

    // nose towards home
    out.yaw = 0;
    if (this.phase === 'go' && d > 6) {
      let e = Math.atan2(-dx, -dz) - yaw;
      e = Math.atan2(Math.sin(e), Math.cos(e));
      out.yaw = clamp(-e * 0.8, -0.45, 0.45);
    }

    // throttle for the wanted climb rate
    const ey = vy - v.y;
    this.iy = clamp(this.iy + ey * dt * 1.5, -5, 8);
    _up.set(0, 1, 0).applyQuaternion(s.q);
    const T = (ph.mass * Math.max(1.5, G + ey * 3 + this.iy)) / Math.max(0.5, _up.y);
    const motor = Math.sqrt(T / (ph.thrust4 * Math.max(0.3, s.thrustK)));
    out.throttle = clamp((motor - ph.minThr) / (1 - ph.minThr), 0, 1);
    return out;
  }
}
