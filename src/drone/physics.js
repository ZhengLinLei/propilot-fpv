// Quadcopter flight model: motor lag, dynamic thrust, per-axis drag, rate controller (ACRO/HORIZON/ANGLE),
// propwash, ground effect, collisions with terrain/objects/water.
import * as THREE from 'three';

export const MODES = ['ACRO', 'HORIZON', 'ANGLE'];
const DEG = Math.PI / 180;

// Betaflight "Actual" rates. x in [-1,1] -> deg/s
export function actualRate(x, center, max, expo) {
  const ax = Math.abs(x);
  const expof = ax * (Math.pow(x, 5) * expo + x * (1 - expo));
  return x * center + Math.max(0, max - center) * expof;
}

const _up = new THREE.Vector3(), _f = new THREE.Vector3(), _vb = new THREE.Vector3(), _tmp = new THREE.Vector3();
const _qi = new THREE.Quaternion(), _dq = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _qa = new THREE.Quaternion();
const _wt = new THREE.Vector3(), _e = new THREE.Vector3(), _upd = new THREE.Vector3();
const AX_X = new THREE.Vector3(1, 0, 0), AX_Y = new THREE.Vector3(0, 1, 0), AX_Z = new THREE.Vector3(0, 0, 1);

export class QuadSim {
  constructor(ph, world) {
    this.ph = ph;
    this.world = world;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.q = new THREE.Quaternion();
    this.w = new THREE.Vector3(); // body rates rad/s
    this.pw = new THREE.Vector3();
    this.motor = 0;
    this.armed = false;
    this.turtle = false;
    this.crashed = false;
    this.crashReason = '';
    this.onGround = false;
    this.contacts = [];
    this.agl = 0;
    this.impact = 0;
    this.accel = new THREE.Vector3();
    this.air = new THREE.Vector3(); // wind (air velocity), set each frame by the flight
    this.turb = 0; // turbulence intensity (m/s)
    this.thrustK = 1; // battery voltage factor
    this.td = new THREE.Vector3(); // filtered turbulence torque
    this.airRel = new THREE.Vector3();
  }

  reset(pos, yaw) {
    this.pos.copy(pos);
    this.vel.set(0, 0, 0);
    this.w.set(0, 0, 0);
    this.q.setFromAxisAngle(AX_Y, yaw);
    this.motor = 0;
    this.armed = false;
    this.turtle = false;
    this.crashed = false;
    this.crashReason = '';
    this.pw.set(0, 0, 0);
  }

  crash(reason) {
    if (this.crashed) return;
    this.crashed = true;
    this.armed = false;
    this.crashReason = reason;
    this.onCrash?.(reason);
  }

  targetRates(inp, mode, rates, out) {
    const rr = actualRate(inp.roll, rates.roll.center, rates.roll.max, rates.roll.expo) * DEG;
    const pr = actualRate(inp.pitch, rates.pitch.center, rates.pitch.max, rates.pitch.expo) * DEG;
    const yr = actualRate(inp.yaw, rates.yaw.center, rates.yaw.max, rates.yaw.expo) * DEG;
    // body frame: +x right, +y up, -z forward. Pitch forward = nose down = negative about x.
    out.set(-pr, -yr, -rr);
    if (mode === 'ACRO') return out;

    // self-level: desired up vector from stick angles in heading frame
    _f.set(0, 0, -1).applyQuaternion(this.q);
    _up.set(0, 1, 0).applyQuaternion(this.q);
    let hx = _f.x, hz = _f.z;
    if (hx * hx + hz * hz < 0.02) { hx = -_up.x; hz = -_up.z; } // pointing straight up/down
    const yaw = Math.atan2(-hx, -hz);
    const maxA = rates.angleMax * DEG;
    _qh.setFromAxisAngle(AX_Y, yaw);
    _qa.setFromAxisAngle(AX_X, -inp.pitch * maxA); _qh.multiply(_qa);
    _qa.setFromAxisAngle(AX_Z, -inp.roll * maxA); _qh.multiply(_qa);
    _upd.set(0, 1, 0).applyQuaternion(_qh);
    _e.crossVectors(_up, _upd);
    const s = _e.length(), c = _up.dot(_upd);
    const ang = Math.atan2(s, c);
    if (s > 1e-5) _e.multiplyScalar(1 / s); else if (c < 0) _e.set(1, 0, 0).applyQuaternion(this.q); else _e.set(0, 0, 0);
    _e.multiplyScalar(ang * 9); // P gain
    _qi.copy(this.q).invert();
    _e.applyQuaternion(_qi);
    const lim = 12;
    const lx = THREE.MathUtils.clamp(_e.x, -lim, lim), lz = THREE.MathUtils.clamp(_e.z, -lim, lim);
    if (mode === 'ANGLE') {
      out.x = lx; out.z = lz;
    } else {
      // HORIZON: angle-like near centre, full acro (flips) at full deflection
      const defl = Math.min(1, Math.max(Math.abs(inp.roll), Math.abs(inp.pitch)));
      const k = Math.pow(defl, 1.6);
      out.x = out.x * k + lx * (1 - k);
      out.z = out.z * k + lz * (1 - k);
    }
    return out;
  }

  step(dt, inp, mode, rates) {
    const ph = this.ph;
    const turtle = this.armed && this.turtle && !this.crashed;
    const live = this.armed && !this.crashed && !turtle;

    // ---- motors (collective) ----
    const stick = Math.max(Math.abs(inp.roll), Math.abs(inp.pitch));
    const cmd = turtle ? stick * 0.45 : live ? ph.minThr + (1 - ph.minThr) * THREE.MathUtils.clamp(inp.throttle, 0, 1) : 0;
    const m = this.motor;
    const resp = m < 0.33 ? ph.resp[0] + (ph.resp[1] - ph.resp[0]) * (m / 0.33) : ph.resp[1] + (ph.resp[2] - ph.resp[1]) * ((m - 0.33) / 0.67);
    const tau = (ph.tauMotor * (1.5 - 1.2 * ph.instant)) / Math.max(0.2, resp);
    this.motor += (cmd - this.motor) * (1 - Math.exp(-dt / Math.max(0.002, tau)));

    // ---- forces ----
    _up.set(0, 1, 0).applyQuaternion(this.q);
    const rel = this.airRel.copy(this.vel).sub(this.air); // velocity through the air
    const vAx = rel.dot(_up);
    const ps = ph.pitchSpeed * this.motor;
    let dyn = 1 - ph.dynLoss * THREE.MathUtils.clamp(vAx / (ps + 0.5), -0.25, 1);
    if (dyn < 0) dyn = 0;
    let thrust = turtle ? 0 : ph.thrust4 * this.motor * this.motor * dyn * this.thrustK;
    const gh = this.world.heightAt(this.pos.x, this.pos.z);
    this.agl = this.pos.y - Math.max(gh, this.world.water);
    if (this.agl < ph.propD * 2.5) thrust *= 1 + 0.12 * (1 - Math.max(0, this.agl) / (ph.propD * 2.5));

    const F = this.accel.copy(_up).multiplyScalar(thrust);
    F.y -= ph.mass * ph.g;
    // drag in body frame
    _qi.copy(this.q).invert();
    _vb.copy(rel).applyQuaternion(_qi);
    const k = 0.5 * 1.225;
    _vb.set(-k * ph.cd.x * Math.abs(_vb.x) * _vb.x, -k * ph.cd.y * Math.abs(_vb.y) * _vb.y, -k * ph.cd.z * Math.abs(_vb.z) * _vb.z);
    _vb.applyQuaternion(this.q);
    F.add(_vb);
    F.multiplyScalar(1 / ph.mass);
    this.vel.addScaledVector(F, dt);
    this.pos.addScaledVector(this.vel, dt);

    // ---- rotation ----
    if (live) {
      this.targetRates(inp, mode, rates, _wt);
      const a = 1 - Math.exp(-dt / ph.tauRate);
      const lim = ph.alphaMax * dt;
      const auth = 0.35 + 0.65 * Math.min(1, this.motor * 2.2); // less authority at idle
      let d = (_wt.x - this.w.x) * a; this.w.x += THREE.MathUtils.clamp(d, -lim * auth, lim * auth);
      d = (_wt.y - this.w.y) * a; this.w.y += THREE.MathUtils.clamp(d, -lim * 0.35 * auth, lim * 0.35 * auth);
      d = (_wt.z - this.w.z) * a; this.w.z += THREE.MathUtils.clamp(d, -lim * auth, lim * auth);
      // propwash: descending into own wash
      if (ph.propwash > 0 && vAx < -1.2 && this.motor > 0.12) {
        const amp = ph.propwash * THREE.MathUtils.clamp((-vAx - 1.2) / 5, 0, 1) * (0.4 + this.motor) * 60;
        this.pw.x += ((Math.random() - 0.5) * amp - this.pw.x) * Math.min(1, dt * 40);
        this.pw.y += ((Math.random() - 0.5) * amp * 0.3 - this.pw.y) * Math.min(1, dt * 40);
        this.pw.z += ((Math.random() - 0.5) * amp - this.pw.z) * Math.min(1, dt * 40);
        this.w.addScaledVector(this.pw, dt);
      }
    } else if (turtle) {
      // turtle mode (flip over after crash): props spin reversed, roll/pitch stick flips the quad on the ground
      // _up holds the current body up vector (computed above): only push while still tipped over
      if (this.agl < ph.radius * 3 && _up.y < 0.75) {
        _wt.set(-inp.pitch * 7, 0, -inp.roll * 7);
        this.w.lerp(_wt, Math.min(1, dt * 12));
        if (stick > 0.3 && this.onGround && _up.y < 0.2) this.vel.y = Math.max(this.vel.y, 0.5);
      } else this.w.multiplyScalar(Math.exp(-dt * 8));
    } else {
      this.w.multiplyScalar(Math.exp(-dt * 0.6));
    }
    // turbulence buffets the airframe (rate controller has to fight it)
    // td = coherent turbulence (unit noise, set by the weather each frame)
    if (this.turb > 0.01 && this.agl > 0.15) {
      const amp = this.turb * (14 + rel.length() * 0.4) / Math.sqrt(Math.max(0.15, ph.mass) / 0.6);
      this.w.x += this.td.x * amp * dt; this.w.y += this.td.y * amp * 0.4 * dt; this.w.z += this.td.z * amp * dt;
    }
    const wl = this.w.length();
    if (wl > 1e-8) {
      _tmp.copy(this.w).multiplyScalar(1 / wl);
      _dq.setFromAxisAngle(_tmp, wl * dt);
      this.q.multiply(_dq).normalize();
    }

    this.collide(dt, gh);
  }

  collide(dt, gh) {
    const ph = this.ph, p = this.pos, v = this.vel, r = ph.radius;
    this.onGround = false;
    this.impact = 0;
    const world = this.world;

    // water
    if (world.water > gh && p.y - r * 0.3 < world.water) {
      if (!this.crashed) this.crash('Splashdown!');
      v.multiplyScalar(Math.exp(-dt * 4));
      if (p.y < world.water - 0.05) { p.y = world.water - 0.05; if (v.y < 0) v.y = 0; }
      this.onGround = true;
    }

    // terrain
    if (p.y - r < gh) {
      const e = 0.3;
      const hx = world.heightAt(p.x + e, p.z) - world.heightAt(p.x - e, p.z);
      const hz = world.heightAt(p.x, p.z + e) - world.heightAt(p.x, p.z - e);
      _tmp.set(-hx, 2 * e, -hz).normalize();
      const depth = (gh - (p.y - r)) * _tmp.y;
      this.resolve(_tmp.x, _tmp.y, _tmp.z, depth, 0.45);
    }

    // static objects
    const n = world.collide(p, r, this.contacts);
    for (let i = 0; i < n; i++) {
      const c = this.contacts[i];
      this.resolve(c.nx, c.ny, c.nz, c.d, 0.25);
    }

    // resting on ground: settle flat, kill jitter
    if (this.onGround && v.lengthSq() < 1.5 && this.motor < 0.2 && !(this.turtle && this.armed)) {
      _up.set(0, 1, 0).applyQuaternion(this.q);
      if (_up.y > 0.3) {
        _e.crossVectors(_up, AX_Y);
        _qi.copy(this.q).invert();
        _e.applyQuaternion(_qi).multiplyScalar(12);
        this.w.lerp(_e, Math.min(1, dt * 20));
      } else {
        this.w.multiplyScalar(Math.exp(-dt * 6));
      }
      v.multiplyScalar(Math.exp(-dt * 8));
    }
  }

  resolve(nx, ny, nz, depth, friction) {
    const p = this.pos, v = this.vel;
    p.x += nx * depth; p.y += ny * depth; p.z += nz * depth;
    const vn = v.x * nx + v.y * ny + v.z * nz;
    if (ny > 0.55) this.onGround = true;
    if (vn >= 0) return;
    const impact = -vn;
    this.impact = Math.max(this.impact, impact);
    const rest = impact > 3 ? 0.3 : 0.05;
    v.x -= nx * vn * (1 + rest); v.y -= ny * vn * (1 + rest); v.z -= nz * vn * (1 + rest);
    // tangential friction
    const vn2 = v.x * nx + v.y * ny + v.z * nz;
    const tx = v.x - nx * vn2, ty = v.y - ny * vn2, tz = v.z - nz * vn2;
    const f = Math.min(1, friction * (impact > 1 ? 1 : 0.4));
    v.x -= tx * f; v.y -= ty * f; v.z -= tz * f;
    // tumble
    if (impact > 2) {
      _tmp.set(nz * tx - ny * tz, nx * tz - nz * tx, ny * tx - nx * ty).multiplyScalar(-1.5);
      _qi.copy(this.q).invert();
      _tmp.applyQuaternion(_qi);
      this.w.add(_tmp);
      this.w.x += (Math.random() - 0.5) * impact * 1.5;
      this.w.z += (Math.random() - 0.5) * impact * 1.5;
    }
    if (impact > this.ph.crashSpeed && !this.crashed) this.crash('Crash!');
    this.onImpact?.(impact);
  }

  get speed() { return this.vel.length(); }
}
