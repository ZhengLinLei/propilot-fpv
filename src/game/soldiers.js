// Enemy soldiers of a fictional force. They share the interface of Target (dist, center, damage,
// update, dispose…), so missions treat them like any other target. They patrol, sneak between cover,
// crawl, hide and climb, and scatter or drop flat when they hear the drone. No gore: a hit throws
// the figure over and it stays down.
//
// spec: { type: 'soldier', pts: [[x, z], …], loop, gait: 'walk' | 'run' | 'sneak' | 'crawl',
//         idle: 'stand' | 'crouch' | 'prone', pause: seconds at each waypoint,
//         climb: { h, yaw } (up and down a trunk, ladder or rope at pts[0]), y: fixed floor height (roofs) }
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const UNIFORM = {
  woodland: { cloth: '#4a5433', vest: '#2f3723', skin: '#b98d6c', boot: '#1d1a17', gun: '#17191a' },
  desert: { cloth: '#b59a6c', vest: '#7f6a48', skin: '#a87b58', boot: '#5a452e', gun: '#26241f' },
  grey: { cloth: '#6b6f70', vest: '#43484a', skin: '#b98d6c', boot: '#1f2021', gun: '#17191a' },
};
const SPEED = { walk: 1.3, run: 4.2, sneak: 1.5, crawl: 0.55 };
const HIP = 0.92, THIGH = 0.45, SHIN = 0.47;
const HEAR = 26; // m: distance at which a flying drone is noticed

// ---------------------------------------------------------------- body
// One merged geometry per limb, with colour and heat baked per vertex. Forward is +z.
const geoCache = new Map();
function limbs(pal) {
  if (geoCache.has(pal)) return geoCache.get(pal);
  const C = UNIFORM[pal] || UNIFORM.woodland, col = new THREE.Color();
  const part = (g, color, heat, x = 0, y = 0, z = 0, rx = 0) => {
    if (rx) g.rotateX(rx);
    g.translate(x, y, z);
    const n = g.attributes.position.count, c = new Float32Array(n * 3), h = new Float32Array(n).fill(heat);
    col.set(color);
    for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aHeat', new THREE.BufferAttribute(h, 1));
    return g;
  };
  const box = (sx, sy, sz) => new THREE.BoxGeometry(sx, sy, sz);
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 8);
  const G = {
    torso: [part(cap(0.155, 0.3), C.cloth, 0.75, 0, 0.27, 0), part(box(0.36, 0.38, 0.27), C.vest, 0.5, 0, 0.31, 0), part(box(0.3, 0.11, 0.07), C.vest, 0.45, 0, 0.22, 0.16),
      part(box(0.28, 0.36, 0.16), C.vest, 0.35, 0, 0.33, -0.21), part(cap(0.14, 0.08), C.cloth, 0.7, 0, 0, 0)],
    head: [part(new THREE.SphereGeometry(0.105, 12, 10), C.skin, 1, 0, 0.13, 0.015), part(new THREE.CylinderGeometry(0.055, 0.06, 0.1, 8), C.skin, 1, 0, 0.02, 0),
      part(new THREE.SphereGeometry(0.138, 14, 8, 0, 6.2832, 0, 1.75), C.vest, 0.45, 0, 0.15, -0.01)],
    arm: [part(cap(0.056, 0.2), C.cloth, 0.75, 0, -0.14, 0)],
    fore: [part(cap(0.047, 0.17), C.cloth, 0.8, 0, -0.12, 0), part(new THREE.SphereGeometry(0.05, 8, 6), C.skin, 1, 0, -0.27, 0)],
    gun: [part(box(0.045, 0.09, 0.5), C.gun, 0.1, 0, 0, 0.05), part(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 6), C.gun, 0.1, 0, 0.015, 0.45, Math.PI / 2), part(box(0.035, 0.17, 0.06), C.gun, 0.1, 0, -0.1, 0.1, 0.25), part(box(0.04, 0.11, 0.2), C.gun, 0.1, 0, -0.02, -0.28)],
    thigh: [part(cap(0.078, THIGH - 0.12), C.cloth, 0.75, 0, -THIGH / 2, 0)],
    shin: [part(cap(0.058, SHIN - 0.16), C.cloth, 0.65, 0, -SHIN / 2 + 0.02, 0), part(box(0.1, 0.1, 0.27), C.boot, 0.4, 0, -SHIN + 0.05, 0.05)],
  };
  const out = {};
  for (const k in G) { out[k] = mergeGeometries(G[k].map((g) => g.toNonIndexed())); out[k].userData.shared = true; }
  geoCache.set(pal, out);
  return out;
}

// heat is added as emission while the thermal camera is on (see the vision pass in renderer.js)
const injectHeat = function (sh) {
  sh.uniforms.uHeat = this.userData.heat;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHeat; varying float vHeat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = aHeat;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHeat; varying float vHeat;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(vHeat * uHeat);');
};
function bodyMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  m.userData.heat = { value: 0 };
  m.onBeforeCompile = injectHeat;
  m.customProgramCacheKey = () => 'soldier-heat';
  return m;
}

// ---------------------------------------------------------------- poses
// Joint angles about x. Negative swings a limb forward. hip = height of the hips above the feet.
const J = ['hip', 'pitch', 'spine', 'head', 'aL', 'fL', 'aR', 'fR', 'tL', 'sL', 'tR', 'sR'];
const POSE = {
  stand: [HIP, 0, 0.05, 0, -0.95, -0.75, -0.35, -1.35, -0.05, 0.05, 0.08, 0.05],
  crouch: [0.52, 0, 0.3, -0.25, -1.1, -0.7, -0.5, -1.3, -1.5, 1.5, 0.05, 1.5],
  sneak: [0.74, 0.1, 0.55, -0.55, -1.05, -0.7, -0.5, -1.3, -0.75, 1.1, -0.75, 1.1],
  run: [0.88, 0.12, 0.2, -0.2, -0.9, -1.0, -0.6, -1.3, -0.15, 0.4, -0.15, 0.4],
  prone: [0.15, 1.5, -0.1, -1.0, -2.3, -0.7, -2.1, -0.9, 0.05, 0, -0.05, 0],
  climb: [0.86, 0.06, 0.05, -0.5, -2.4, -0.5, -2.4, -0.5, -1.1, 1.5, -1.1, 1.5],
};
const _v = new THREE.Vector3(), _c = [];

export class Soldier {
  constructor(spec, ctx) {
    const { scene, cw, heightAt, water, palette } = ctx;
    this.spec = spec; this.type = 'soldier'; this.name = spec.name || 'Enemy soldier';
    this.scene = scene; this.cw = cw; this.h = heightAt; this.water = water;
    this.hp = this.maxHp = spec.hp ?? 1; this.alive = true; this.protected = !!spec.protected; this.jam = 0;
    this.pts = spec.pts;
    this.gait = spec.gait || 'walk'; this.idle = spec.idle || 'stand';
    this.pos = new THREE.Vector3(this.pts[0][0], 0, this.pts[0][1]);
    this.yaw = spec.yaw ?? spec.climb?.yaw ?? Math.random() * 6.28;
    this.i = 0; this.step = 1; this.wait = Math.random() * (spec.pause ?? 2);
    this.state = 'duty'; this.stT = 0; this.phase = Math.random() * 6.28; this.climbY = 0; this.climbDir = 1; this.calm = 0;
    this.clock = Math.random() * 10;
    this.cur = POSE[this.idle].slice(); this.tgt = POSE[this.idle].slice();
    this.tilt = 0; this.hx = 0.32; this.hy = 0.9; this.hz = 0.32;

    this.mat = bodyMaterial(); this.heat = 1; this.thermal = 0;
    const G = limbs(spec.palette || palette || 'woodland');
    const mesh = (g, parent, x, y, z) => { const m = new THREE.Mesh(g, this.mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };
    this.group = new THREE.Group(); this.group.rotation.order = 'YXZ';
    const r = (this.root = new THREE.Group()); this.group.add(r);
    const B = (this.b = {});
    B.spine = mesh(G.torso, r, 0, 0, 0);
    B.head = mesh(G.head, B.spine, 0, 0.55, 0.01);
    B.aL = mesh(G.arm, B.spine, 0.22, 0.46, 0); B.fL = mesh(G.fore, B.aL, 0, -0.28, 0);
    B.aR = mesh(G.arm, B.spine, -0.22, 0.46, 0); B.fR = mesh(G.fore, B.aR, 0, -0.28, 0);
    B.aL.rotation.z = -0.25; B.aR.rotation.z = 0.12;
    this.gun = mesh(G.gun, B.spine, 0.02, 0.24, 0.3); this.gun.rotation.set(0.1, 0.35, 0);
    B.tL = mesh(G.thigh, r, 0.095, 0, 0); B.sL = mesh(G.shin, B.tL, 0, -THIGH, 0);
    B.tR = mesh(G.thigh, r, -0.095, 0, 0); B.sR = mesh(G.shin, B.tR, 0, -THIGH, 0);
    scene.add(this.group);
    this.update(0);
  }

  // the floor under (x, z): a roof or the terrain
  floor(x, z) { return this.spec.y !== undefined ? this.spec.y : this.h(x, z); }

  // ---------------- behaviour ----------------
  // the drone was heard or something blew up nearby
  scare(from) {
    if (!this.alive || this.state !== 'duty' || this.calm > 0) return;
    this.state = 'react'; this.stT = 0.25 + Math.random() * 0.6; this.from = { x: from.x, z: from.z };
  }

  flee() {
    this.state = 'down'; this.stT = 5 + Math.random() * 4;
    if (this.spec.climb || this.spec.y !== undefined || this.gait === 'crawl') return;
    // sprint away from the noise, unless a cliff or water is in the way
    const a = Math.atan2(this.pos.x - this.from.x, this.pos.z - this.from.z) + (Math.random() - 0.5) * 1.4, d = 8 + Math.random() * 7;
    const gx = this.pos.x + Math.sin(a) * d, gz = this.pos.z + Math.cos(a) * d;
    if (Math.abs(this.h(gx, gz) - this.pos.y) > d * 0.6 || this.h(gx, gz) < this.water + 0.2) return;
    this.state = 'flee'; this.goal = [gx, gz]; this.stT = 3.5;
  }

  // walk towards (x, z); true when there
  moveTo(x, z, speed, dt) {
    const dx = x - this.pos.x, dz = z - this.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.25) { this.grade = 0; return true; }
    const ux = dx / d, uz = dz / d;
    // slower on steep ground: the speed is measured along the slope
    this.grade = this.spec.y !== undefined ? 0 : (this.h(this.pos.x + ux * 0.4, this.pos.z + uz * 0.4) - this.h(this.pos.x - ux * 0.1, this.pos.z - uz * 0.1)) / 0.5;
    const steep = Math.abs(this.grade) > 0.9, sp = (steep ? Math.min(speed, 1.1) : speed) / Math.hypot(1, this.grade);
    const s = Math.min(d, sp * dt);
    this.pos.x += ux * s; this.pos.z += uz * s;
    this.moved = s * Math.hypot(1, this.grade);
    // a climber faces the rock going up and coming down
    this.turn(Math.atan2(ux, uz) + (this.grade < -0.9 ? Math.PI : 0), dt);
    // slide around trunks and walls
    _v.set(this.pos.x, this.floor(this.pos.x, this.pos.z) + 0.9, this.pos.z);
    if (this.cw.collide(_v, 0.3, _c) > 0 && Math.abs(_c[0].ny) < 0.6) {
      const c = _c[0];
      this.pos.x += (c.nx * 1 - c.nz * 0.7) * c.d; this.pos.z += (c.nz * 1 + c.nx * 0.7) * c.d;
    }
    return false;
  }

  turn(a, dt) { let d = a - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, dt * 6); }

  duty(dt) {
    const S = this.spec;
    if (S.climb) {
      if (this.wait > 0) { this.wait -= dt; return 'climb'; }
      const v = 0.75 * dt * this.climbDir;
      this.climbY += v; this.moved = Math.abs(v) * 1.5;
      if (this.climbY >= S.climb.h || this.climbY <= 0) { this.climbY = Math.min(S.climb.h, Math.max(0, this.climbY)); this.climbDir *= -1; this.wait = 1.5 + Math.random() * 4; }
      return 'climb';
    }
    if (this.pts.length < 2) {
      // hidden: mostly down, now and then up for a look around
      const k = this.clock % 11;
      if (k > 8) { this.turn(this.yaw + Math.sin(this.clock) * 0.8, dt * 0.3); return this.idle === 'prone' ? 'crouch' : 'stand'; }
      return this.idle;
    }
    if (this.wait > 0) { this.wait -= dt; this.turn(this.yaw + Math.sin(this.clock * 0.9) * 0.7, dt * 0.25); return this.idle; }
    const [x, z] = this.pts[this.i];
    if (this.moveTo(x, z, S.speed ?? SPEED[this.gait], dt)) {
      if (S.loop) this.i = (this.i + 1) % this.pts.length;
      else { if (this.i + this.step < 0 || this.i + this.step >= this.pts.length) this.step *= -1; this.i += this.step; }
      this.wait = (S.pause ?? 2) * (0.5 + Math.random());
    }
    return Math.abs(this.grade) > 0.9 ? 'climb' : this.gait;
  }

  update(dt, threat = null) {
    this.clock += dt; this.moved = 0; this.grade = 0;
    if (this.calm > 0) this.calm -= dt;
    if (!this.alive) { this.fall(dt); return; }
    if (threat && _v.copy(threat).sub(this.pos).lengthSq() < HEAR * HEAR) this.scare(threat);
    let pose;
    if (this.state === 'duty') pose = this.duty(dt);
    else {
      this.stT -= dt;
      if (this.state === 'react') { pose = this.spec.climb ? 'climb' : this.idle; if (this.stT <= 0) this.flee(); }
      else if (this.state === 'flee') { pose = 'run'; if (this.moveTo(...this.goal, 4.8, dt) || this.stT <= 0) { this.state = 'down'; this.stT = 5 + Math.random() * 4; } }
      else { pose = this.spec.climb ? 'climb' : 'prone'; if (this.stT <= 0) { this.state = 'duty'; this.calm = 3; } }
    }
    this.pos.y = this.floor(this.pos.x, this.pos.z) + this.climbY;
    this.animate(pose, dt);
    const flat = pose === 'prone' || pose === 'crawl';
    this.hy = flat ? 0.25 : pose === 'crouch' ? 0.6 : pose === 'sneak' ? 0.72 : 0.9; this.hz = flat ? 0.9 : 0.35;
    // lie along the slope; lean into the rock while climbing it
    let tilt = 0;
    if (flat && this.spec.y === undefined) {
      const sx = Math.sin(this.yaw) * 0.8, sz = Math.cos(this.yaw) * 0.8;
      tilt = -Math.atan2(this.h(this.pos.x + sx, this.pos.z + sz) - this.h(this.pos.x - sx, this.pos.z - sz), 1.6);
    } else if (pose === 'climb' && !this.spec.climb) tilt = Math.PI / 2 - Math.atan(Math.abs(this.grade || 2));
    this.tilt += (tilt - this.tilt) * Math.min(1, dt * 6);
    this.group.position.copy(this.pos);
    this.group.rotation.set(this.tilt, this.yaw, 0);
  }

  animate(name, dt) {
    const base = POSE[name === 'walk' ? 'stand' : name === 'crawl' ? 'prone' : name], T = this.tgt;
    for (let i = 0; i < J.length; i++) T[i] = base[i];
    if (this.moved > 0) {
      const stride = { walk: 1.5, run: 2.4, sneak: 1.2, crawl: 0.9, climb: 0.9 }[name] || 1.5;
      this.phase += (this.moved / stride) * Math.PI * 2;
      const s = Math.sin(this.phase), c = Math.cos(this.phase);
      if (name === 'climb') { T[4] += 0.45 * s; T[6] -= 0.45 * s; T[8] += 0.45 * s; T[10] -= 0.45 * s; T[9] -= 0.4 * s; T[11] += 0.4 * s; }
      else if (name === 'crawl') { T[4] += 0.4 * s; T[6] -= 0.4 * s; T[8] = -0.25 * (1 + s); T[9] = 0.4 * (1 + s); T[10] = -0.25 * (1 - s); T[11] = 0.4 * (1 - s); }
      else {
        const A = name === 'run' ? 0.85 : name === 'sneak' ? 0.4 : 0.48, K = name === 'run' ? 1.3 : 0.7;
        T[8] -= A * s; T[10] += A * s; T[9] += K * Math.max(0, c); T[11] += K * Math.max(0, -c);
        T[0] += Math.abs(c) * 0.03;
      }
    } else if (name !== 'climb') T[2] += Math.sin(this.clock * 1.6) * 0.012; // breathing
    const k = dt === 0 ? 1 : 1 - Math.exp(-dt * 11), C = this.cur, b = this.b;
    for (let i = 0; i < J.length; i++) C[i] += (T[i] - C[i]) * k;
    this.root.position.y = C[0]; this.root.rotation.x = C[1];
    for (let i = 2; i < J.length; i++) b[J[i]].rotation.x = C[i];
    // slung on the back while climbing, held in front otherwise
    if (name === 'climb') { this.gun.position.set(0, 0.32, -0.33); this.gun.rotation.set(-1.3, 0, 0.3); }
    else if (C[1] > 0.9) { this.gun.position.set(-0.05, 0.75, 0.02); this.gun.rotation.set(-1.5, 0, 0); }
    else { this.gun.position.set(0.02, 0.24, 0.3); this.gun.rotation.set(0.1, 0.35, 0); }
  }

  // ---------------- target interface ----------------
  dist(p) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, dy = p.y - (this.pos.y + this.hy);
    return Math.hypot(Math.max(0, Math.abs(dx * c - dz * s) - this.hx), Math.max(0, Math.abs(dy) - this.hy), Math.max(0, Math.abs(dx * s + dz * c) - this.hz));
  }
  center(out = new THREE.Vector3()) { return out.set(this.pos.x, this.pos.y + this.hy, this.pos.z); }

  damage(dmg, from = null) {
    if (!this.alive) return false;
    this.hp -= dmg;
    if (this.hp > 0) return false;
    this.alive = false;
    const a = from ? Math.atan2(this.pos.x - from.x, this.pos.z - from.z) : Math.random() * 6.28;
    this.vel = new THREE.Vector3(Math.sin(a) * 4, 4 + Math.random() * 2, Math.cos(a) * 4);
    this.downT = 0;
    return true;
  }

  // thrown back by the blast, then lying still
  fall(dt) {
    this.downT += dt;
    this.heat = Math.max(0.35, 1 - this.downT / 60); this.applyHeat();
    if (this.rest) return;
    this.vel.y -= 9.81 * dt; this.pos.addScaledVector(this.vel, dt);
    const gy = this.spec.y !== undefined && this.pos.y > this.spec.y - 0.5 ? this.spec.y : Math.max(this.h(this.pos.x, this.pos.z), this.water);
    if (this.pos.y <= gy) { this.pos.y = gy; this.vel.y = 0; this.vel.x *= Math.exp(-dt * 6); this.vel.z *= Math.exp(-dt * 6); }
    this.moved = 0; this.animate('prone', dt);
    this.tilt += (0 - this.tilt) * Math.min(1, dt * 5);
    this.group.position.copy(this.pos); this.group.rotation.set(this.tilt, this.yaw, 0);
    if (this.downT > 3) this.rest = true;
  }

  setThermal(k) { this.thermal = k; this.applyHeat(); }
  applyHeat() { this.mat.userData.heat.value = this.thermal * this.heat; }

  dispose() { this.scene.remove(this.group); this.mat.dispose(); } // the limb geometries are shared
}
