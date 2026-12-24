// Training targets: decommissioned vehicles and equipment used on drone ranges. Each target is a
// small group of meshes with a hit box, hit points, an optional movement path and a wreck state.
import * as THREE from 'three';

const PALETTES = {
  woodland: ['#4b5a32', '#2f3a22', '#6b5a3a', '#1d211a'],
  desert: ['#b89a6a', '#8d7450', '#d2b98a', '#6d5a3e'],
  grey: ['#6d7276', '#545a5f', '#848a8e', '#3c4044'],
  navy: ['#5d6873', '#47515b', '#77828c', '#2e353c'],
};
const texCache = new Map();
function camoTex(pal) {
  if (texCache.has(pal)) return texCache.get(pal);
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  const cols = PALETTES[pal] || PALETTES.woodland;
  g.fillStyle = cols[0]; g.fillRect(0, 0, 256, 256);
  for (let k = 1; k < cols.length; k++) for (let i = 0; i < 16; i++) {
    g.fillStyle = cols[k];
    g.beginPath();
    const x = Math.random() * 256, y = Math.random() * 256, r = 14 + Math.random() * 30;
    for (let a = 0; a < 6.28; a += 0.5) { const rr = r * (0.6 + Math.random() * 0.6); g.lineTo(x + Math.cos(a) * rr * 1.6, y + Math.sin(a) * rr); }
    g.fill();
  }
  // grime
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set(pal, t);
  return t;
}

function mats(pal) {
  const camo = new THREE.MeshStandardMaterial({ map: camoTex(pal), roughness: 0.85, metalness: 0.15 });
  return {
    camo,
    dark: new THREE.MeshStandardMaterial({ color: 0x1c1e1f, roughness: 0.8, metalness: 0.3 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x55595c, roughness: 0.55, metalness: 0.7 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.95 }),
    canvas: new THREE.MeshStandardMaterial({ color: pal === 'desert' ? 0xa08a62 : 0x4f5838, roughness: 0.95 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x223038, roughness: 0.15, metalness: 0.6 }),
    white: new THREE.MeshStandardMaterial({ color: 0xd8d8d2, roughness: 0.6 }),
    red: new THREE.MeshStandardMaterial({ color: 0xc8302a, roughness: 0.6 }),
    crate: new THREE.MeshStandardMaterial({ color: 0x4a5530, roughness: 0.9 }),
    tank: new THREE.MeshStandardMaterial({ color: 0xd4d6d2, roughness: 0.35, metalness: 0.7 }),
  };
}
const CHAR = new THREE.MeshStandardMaterial({ color: 0x1b1918, roughness: 0.95, metalness: 0.1 });

const box = (g, m, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
  o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
};
const cyl = (g, m, r, h, x, y, z, rx = 0, ry = 0, rz = 0, seg = 12, rTop) => {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(rTop ?? r, r, h, seg), m);
  o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; o.receiveShadow = true; g.add(o); return o;
};
const wheels = (g, M, xs, zs, r, y = r) => { for (const x of xs) for (const z of zs) cyl(g, M.tyre, r, 0.35, x, y, z, 0, 0, Math.PI / 2, 14); };

// Builders: vehicle forward is +z. Return { hx, hy, hz } half extents of the hit box (above ground).
const BUILD = {
  tank(g, M) {
    box(g, M.camo, 3.3, 1.1, 6.6, 0, 1.0, 0);
    box(g, M.camo, 3.2, 0.5, 2.2, 0, 1.6, 2.6, -0.35);
    for (const s of [-1, 1]) { box(g, M.dark, 0.6, 0.9, 6.9, s * 1.75, 0.55, 0); for (let i = 0; i < 6; i++) cyl(g, M.steel, 0.36, 0.62, s * 1.75, 0.45, -2.6 + i * 1.04, 0, 0, Math.PI / 2, 10); }
    const tur = new THREE.Group(); tur.position.set(0, 1.85, -0.3); g.add(tur);
    box(tur, M.camo, 2.4, 0.75, 3.0, 0, 0.1, 0);
    box(tur, M.camo, 1.8, 0.5, 1.0, 0, 0.0, -1.8);
    cyl(tur, M.steel, 0.1, 4.8, 0, 0.15, 3.6, Math.PI / 2, 0, 0, 10);
    cyl(tur, M.dark, 0.28, 0.6, 0.7, 0.55, -0.3);
    tur.userData.detach = true;
    return { hx: 1.8, hy: 1.3, hz: 3.5 };
  },
  apc(g, M) {
    box(g, M.camo, 2.9, 1.6, 7.0, 0, 1.55, 0);
    box(g, M.camo, 2.9, 0.8, 1.4, 0, 1.25, 3.8, 0.6);
    wheels(g, M, [-1.5, 1.5], [-2.6, -0.9, 0.9, 2.6], 0.6);
    cyl(g, M.camo, 0.55, 0.4, 0.3, 2.55, -0.5);
    cyl(g, M.steel, 0.06, 1.8, 0.3, 2.65, 0.4, Math.PI / 2);
    return { hx: 1.6, hy: 1.4, hz: 3.8 };
  },
  truck(g, M) {
    box(g, M.camo, 2.4, 1.8, 2.0, 0, 1.8, 2.9);
    box(g, M.glass, 2.2, 0.7, 0.1, 0, 2.3, 3.92);
    box(g, M.dark, 2.4, 0.4, 7.4, 0, 0.95, 0);
    box(g, M.canvas, 2.5, 2.1, 4.6, 0, 2.3, -1.1);
    wheels(g, M, [-1.1, 1.1], [-2.4, -1.2, 2.8], 0.55);
    return { hx: 1.3, hy: 1.7, hz: 3.8 };
  },
  jeep(g, M) {
    box(g, M.camo, 1.9, 0.8, 4.2, 0, 0.95, 0);
    box(g, M.camo, 1.8, 0.7, 1.9, 0, 1.6, -0.6);
    box(g, M.glass, 1.7, 0.5, 0.06, 0, 1.6, 0.36, -0.3);
    wheels(g, M, [-0.95, 0.95], [-1.4, 1.4], 0.42);
    return { hx: 1.05, hy: 1.0, hz: 2.2 };
  },
  artillery(g, M) {
    box(g, M.camo, 2.2, 0.5, 1.6, 0, 0.9, 0);
    box(g, M.camo, 1.8, 1.3, 0.12, 0, 1.6, 0.6);
    cyl(g, M.steel, 0.14, 6.0, 0, 2.3, 2.6, Math.PI / 2 - 0.35, 0, 0, 10);
    cyl(g, M.camo, 0.32, 1.6, 0, 1.6, 0.2, Math.PI / 2 - 0.35);
    for (const s of [-1, 1]) box(g, M.camo, 0.2, 0.2, 4.0, s * 0.8, 0.35, -2.0, 0, s * 0.25, 0);
    wheels(g, M, [-1.2, 1.2], [0.1], 0.55);
    return { hx: 1.4, hy: 1.4, hz: 3.4 };
  },
  radar(g, M) {
    box(g, M.camo, 2.4, 1.1, 5.2, 0, 1.3, 0);
    wheels(g, M, [-1.2, 1.2], [-1.6, 1.6], 0.5);
    cyl(g, M.steel, 0.15, 2.4, 0, 3.0, 0);
    const dish = new THREE.Group(); dish.position.set(0, 4.3, 0); g.add(dish);
    box(dish, M.white, 4.6, 1.6, 0.18, 0, 0, 0, -0.25);
    box(dish, M.steel, 0.2, 0.2, 1.2, 0, 0, 0.6);
    dish.userData.spin = 0.9; dish.userData.detach = true;
    return { hx: 1.4, hy: 2.6, hz: 2.8 };
  },
  sam(g, M) {
    box(g, M.camo, 2.6, 1.2, 7.0, 0, 1.4, 0);
    box(g, M.camo, 2.4, 1.0, 1.8, 0, 2.4, 2.6);
    wheels(g, M, [-1.25, 1.25], [-2.4, -1.0, 2.4], 0.55);
    const L = new THREE.Group(); L.position.set(0, 2.4, -1.0); L.rotation.x = -0.6; g.add(L);
    for (const x of [-0.55, 0.55]) for (const y of [0, 0.75]) cyl(L, M.camo, 0.32, 5.0, x, y, 1.0, Math.PI / 2, 0, 0, 10);
    L.userData.detach = true;
    return { hx: 1.4, hy: 1.8, hz: 3.6 };
  },
  jammer(g, M) {
    box(g, M.camo, 2.4, 1.7, 2.0, 0, 1.7, 2.6);
    box(g, M.dark, 2.4, 0.4, 6.8, 0, 0.9, 0);
    box(g, M.camo, 2.5, 2.2, 4.0, 0, 2.2, -0.9);
    wheels(g, M, [-1.1, 1.1], [-2.2, -1.0, 2.5], 0.55);
    cyl(g, M.steel, 0.12, 8, 0, 7.3, -1.5, 0, 0, 0, 8, 0.06);
    for (let i = 0; i < 4; i++) box(g, M.white, 1.6 - i * 0.25, 0.08, 0.08, 0, 6.5 + i * 1.1, -1.5, 0, i * 0.8);
    return { hx: 1.3, hy: 2.6, hz: 3.5 };
  },
  crates(g, M) {
    for (let i = 0; i < 6; i++) box(g, M.crate, 1.1, 0.55, 0.7, (i % 2) * 1.15 - 0.57, 0.28 + Math.floor(i / 4) * 0.56, ((i >> 1) % 2) * 0.75 - 0.37);
    box(g, M.red, 0.5, 0.06, 0.4, 0, 1.15, 0);
    return { hx: 1.2, hy: 0.85, hz: 0.8 };
  },
  fuel(g, M) {
    cyl(g, M.tank, 1.5, 6.5, 0, 1.9, 0, Math.PI / 2, 0, 0, 18);
    for (const z of [-2.2, 2.2]) box(g, M.dark, 2.4, 0.5, 0.4, 0, 0.25, z);
    box(g, M.red, 0.1, 0.5, 1.4, 1.52, 2.0, 0);
    return { hx: 1.6, hy: 1.7, hz: 3.3 };
  },
  boat(g, M) {
    box(g, M.camo, 3.0, 1.4, 10, 0, 0.5, 0);
    box(g, M.camo, 2.0, 1.0, 2.6, 0, 1.0, 5.4, 0, Math.PI / 4);
    box(g, M.camo, 2.3, 1.6, 3.6, 0, 2.0, -0.5);
    box(g, M.glass, 2.1, 0.5, 0.1, 0, 2.5, 1.32);
    cyl(g, M.steel, 0.08, 3.2, 0, 3.8, -1.2, 0, 0, 0, 6);
    cyl(g, M.dark, 0.35, 0.5, 0, 1.6, 3.4);
    cyl(g, M.steel, 0.05, 1.6, 0, 1.75, 4.2, Math.PI / 2);
    return { hx: 1.6, hy: 1.5, hz: 5.4 };
  },
  gun(g, M) { // coastal / bunker gun on a pedestal
    cyl(g, M.camo, 1.0, 1.2, 0, 0.6, 0, 0, 0, 0, 14);
    box(g, M.camo, 1.8, 1.2, 2.2, 0, 1.7, 0);
    cyl(g, M.steel, 0.16, 5.2, 0, 1.9, 3.4, Math.PI / 2 - 0.08, 0, 0, 10);
    return { hx: 1.1, hy: 1.4, hz: 2.6 };
  },
  board(g) { // bullseye drop target on the ground
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d');
    for (let i = 5; i > 0; i--) { x.fillStyle = i % 2 ? '#f2f2ee' : '#d22a22'; x.beginPath(); x.arc(128, 128, i * 25, 0, 7); x.fill(); }
    x.fillStyle = '#111'; x.fillRect(126, 0, 4, 256); x.fillRect(0, 126, 256, 4);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.CircleGeometry(5.2, 48), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.06; m.receiveShadow = true; g.add(m);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6), new THREE.MeshStandardMaterial({ color: 0xd22a22 }));
    pole.position.set(5.8, 1.25, 0); g.add(pole);
    return { hx: 5.2, hy: 0.4, hz: 5.2, flat: true };
  },
};

export const TARGET_HP = { tank: 2.5, apc: 2, truck: 1.4, jeep: 1, artillery: 1.8, radar: 1.4, sam: 1.6, jammer: 1.5, crates: 1, fuel: 1, boat: 2, gun: 2.5, board: 1 };
export const TARGET_NAME = { tank: 'Tank hulk', apc: 'APC', truck: 'Supply truck', jeep: 'Light vehicle', artillery: 'Artillery piece', radar: 'Radar', sam: 'Launcher', jammer: 'EW jammer', crates: 'Ammo cache', fuel: 'Fuel tank', boat: 'Patrol boat', gun: 'Coastal gun', board: 'Drop target' };

const _v = new THREE.Vector3();

export class Target {
  constructor(spec, ctx) {
    const { scene, cw, heightAt, water, palette } = ctx;
    this.spec = spec; this.type = spec.type; this.scene = scene; this.h = heightAt; this.water = water;
    this.name = spec.name || TARGET_NAME[spec.type];
    this.hp = this.maxHp = spec.hp ?? TARGET_HP[spec.type] ?? 1;
    this.alive = true; this.protected = !!spec.protected; this.jam = spec.jam || 0;
    const M = (this.M = mats(spec.palette || palette || 'woodland'));
    this.group = new THREE.Group();
    this.body = new THREE.Group(); this.group.add(this.body);
    const dims = BUILD[spec.type](this.body, M);
    Object.assign(this, dims);
    this.pos = new THREE.Vector3(spec.x, 0, spec.z);
    this.yaw = spec.yaw ?? 0;
    this.fixedY = spec.y;
    this.speed = 0;
    if (spec.path) {
      const pts = spec.path.pts.map(([x, z]) => new THREE.Vector3(x, 0, z));
      this.curve = new THREE.CatmullRomCurve3(pts, spec.path.loop !== false, 'centripetal');
      this.L = this.curve.getLength();
      this.s = (spec.path.offset || 0) % this.L;
      this.speed = spec.path.speed || 8; this.dir = 1;
    }
    this.place(0);
    scene.add(this.group);
    if (!this.flat) { this.col = cw.addDynamicBox(this.hx, this.hy, this.hz); this.syncCollider(); }
    this.spinners = []; this.body.traverse((o) => { if (o.userData.spin) this.spinners.push(o); });
  }

  groundY(x, z) {
    if (this.fixedY !== undefined) return this.fixedY;
    return this.type === 'boat' ? this.water : this.h(x, z);
  }

  place(dt) {
    if (this.curve) {
      if (this.alive) this.s += this.speed * dt;
      else { this.speed = Math.max(0, this.speed - 6 * dt); this.s += this.speed * dt; }
      let u = this.s / this.L;
      if (this.curve.closed) u = ((u % 1) + 1) % 1;
      else { // ping-pong
        const k = ((u % 2) + 2) % 2; u = k > 1 ? 2 - k : k; this.dir = k > 1 ? -1 : 1;
      }
      this.curve.getPointAt(u, this.pos);
      const t = this.curve.getTangentAt(u, _v);
      const ty = Math.atan2(t.x, t.z) + (this.dir < 0 ? Math.PI : 0);
      let d = ty - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 4 + (dt === 0 ? 1 : 0));
    }
    const y = this.groundY(this.pos.x, this.pos.z);
    this.pos.y = y;
    this.group.position.copy(this.pos);
    this.group.rotation.set(0, this.yaw, 0);
    // pitch/roll to the terrain for land vehicles
    if (this.type !== 'boat' && this.fixedY === undefined && !this.flat) {
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw), L = this.hz * 0.8, W = this.hx * 0.8;
      const yf = this.h(this.pos.x + s * L, this.pos.z + c * L), yb = this.h(this.pos.x - s * L, this.pos.z - c * L);
      const yr = this.h(this.pos.x + c * W, this.pos.z - s * W), yl = this.h(this.pos.x - c * W, this.pos.z + s * W);
      this.group.rotation.set(-Math.atan2(yf - yb, 2 * L), this.yaw, Math.atan2(yl - yr, 2 * W) * -1, 'YXZ');
      this.group.position.y = Math.max(y, (yf + yb) / 2);
    }
  }

  syncCollider() {
    if (!this.col) return;
    const c = this.col;
    c.cx = this.pos.x; c.cy = this.group.position.y + this.hy; c.cz = this.pos.z;
    c.cos = Math.cos(this.yaw); c.sin = Math.sin(this.yaw);
  }

  // distance from point p to the hit box (0 inside)
  dist(p) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const dx = p.x - this.pos.x, dz = p.z - this.pos.z, dy = p.y - (this.group.position.y + this.hy);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const ox = Math.max(0, Math.abs(lx) - this.hx), oy = Math.max(0, Math.abs(dy) - this.hy), oz = Math.max(0, Math.abs(lz) - this.hz);
    return Math.hypot(ox, oy, oz);
  }
  center(out = new THREE.Vector3()) { return out.set(this.pos.x, this.group.position.y + this.hy, this.pos.z); }

  update(dt) {
    if (this.curve) { this.place(dt); this.syncCollider(); }
    if (this.alive) for (const sp of this.spinners) sp.rotation.y += sp.userData.spin * dt;
    if (this.flyer) {
      const f = this.flyer; f.t += dt;
      if (!f.rest) {
        f.v.y -= 9.81 * dt; f.o.position.addScaledVector(f.v, dt);
        f.o.rotation.x += f.w.x * dt; f.o.rotation.z += f.w.z * dt;
        const gy = Math.max(this.h(f.o.position.x, f.o.position.z), this.water) + 0.4;
        if (f.o.position.y < gy) { f.o.position.y = gy; f.rest = true; }
      }
    }
  }

  // vehicles show up lukewarm in the thermal camera, running gear and wrecks hot
  setThermal(k) {
    CHAR.emissive.setScalar(k * 0.5);
    if (!this.M || !this.alive) return;
    for (const n of ['camo', 'canvas', 'crate', 'tank']) this.M[n].emissive.setScalar(k * 0.2);
    for (const n of ['dark', 'steel', 'tyre']) this.M[n].emissive.setScalar(k * 0.4);
  }

  // returns true when this hit destroyed the target
  damage(dmg) {
    if (!this.alive) return false;
    this.hp -= dmg;
    if (this.hp > 0) return false;
    this.alive = false;
    this.body.traverse((o) => { if (o.isMesh && this.type !== 'board') o.material = CHAR; });
    // turret / dish blown off
    const det = this.body.children.find((o) => o.userData.detach);
    if (det) {
      const wp = new THREE.Vector3(); det.getWorldPosition(wp);
      this.body.remove(det); this.scene.add(det); det.position.copy(wp); det.rotation.y = this.yaw + (det.rotation.y || 0);
      this.flyer = { o: det, v: new THREE.Vector3((Math.random() - 0.5) * 6, 9 + Math.random() * 6, (Math.random() - 0.5) * 6), w: new THREE.Vector3(Math.random() * 6 - 3, 0, Math.random() * 6 - 3), t: 0, rest: false };
    }
    if (this.type === 'boat') { this.sinking = true; }
    return true;
  }

  dispose(cw) {
    this.scene.remove(this.group);
    if (this.flyer) this.scene.remove(this.flyer.o);
    if (this.col) { this.col.cy = -1e4; const i = cw.dynamic.indexOf(this.col); if (i >= 0) cw.dynamic.splice(i, 1); }
    this.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  }
}
