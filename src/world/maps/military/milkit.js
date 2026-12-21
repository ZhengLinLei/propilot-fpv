// Scenery for drone training ranges: sandbags, HESCO barriers, bunkers with embrasures, watch
// towers, camouflage nets, tank traps, lane posts, hollow training houses and helpers for terrain.
import * as THREE from 'three';
import { smoothstep } from '../../../core/noise.js';

export const clamp01 = (v) => Math.max(0, Math.min(1, v));

// distance from (x,z) to segment a-b
export function segDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
}
// smooth earth mound along a segment
export function berm(x, z, [ax, az, bx, bz, r, H]) {
  const d = segDist(x, z, ax, az, bx, bz);
  if (d >= r) return 0;
  const k = 1 - d / r;
  return H * k * k * (3 - 2 * k);
}
// flatten towards level y inside radius r (blend over b metres)
export function flatten(h, x, z, cx, cz, r, b, y) {
  const d = Math.hypot(x - cx, z - cz);
  const k = 1 - smoothstep(r, r + b, d);
  return h * (1 - k) + y * k;
}

let MAT = null;
export function milMats(M) {
  if (MAT) return MAT;
  const canvasMat = (draw, tile = 1, rough = 0.95, color = 0xffffff) => {
    const c = document.createElement('canvas'); c.width = c.height = 128; draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: rough, color }); m.userData.tile = tile; return m;
  };
  const noise = (g, base, n = 1800, a = 0.15) => { g.fillStyle = base; g.fillRect(0, 0, 128, 128); for (let i = 0; i < n; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * a})`; g.fillRect(Math.random() * 128, Math.random() * 128, 3, 2); } };
  MAT = {
    sandbag: canvasMat((g) => { noise(g, '#9d8b66'); g.strokeStyle = 'rgba(40,30,20,.45)'; g.lineWidth = 3; for (let y = 0; y < 128; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); for (let x = (y / 32) % 2 ? 0 : 32; x < 128; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); } } }, 0.9),
    hesco: canvasMat((g) => { noise(g, '#a8996f'); g.strokeStyle = 'rgba(60,60,55,.55)'; g.lineWidth = 2; for (let i = 0; i <= 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); } }, 1.1),
    plaster: canvasMat((g) => noise(g, '#cbbf a6'.replace(' ', ''), 2500, 0.1), 3),
    plasterGrey: canvasMat((g) => noise(g, '#a9aaa4', 2500, 0.12), 3),
    olive: new THREE.MeshStandardMaterial({ color: 0x4d5636, roughness: 0.8, metalness: 0.2 }),
    tent: new THREE.MeshStandardMaterial({ color: 0x5b6142, roughness: 0.95, side: THREE.DoubleSide }),
    red: new THREE.MeshStandardMaterial({ color: 0xc8302a, roughness: 0.6 }),
    window: new THREE.MeshStandardMaterial({ color: 0x111417, roughness: 0.4, metalness: 0.4 }),
    charred: new THREE.MeshStandardMaterial({ color: 0x1d1b19, roughness: 0.95 }),
    net: (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
      g.clearRect(0, 0, 128, 128);
      const cols = ['#3f4a2a', '#59603a', '#2c3320', '#6b6440'];
      for (let i = 0; i < 260; i++) { g.fillStyle = cols[i % 4]; g.beginPath(); const x = Math.random() * 128, y = Math.random() * 128; g.ellipse(x, y, 4 + Math.random() * 7, 3 + Math.random() * 5, Math.random() * 3, 0, 7); g.fill(); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
      return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
    })(),
  };
  return MAT;
}

// local -> world for a yawed frame
export function L(cx, cz, yaw, lx, lz) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return [cx + lx * c + lz * s, cz - lx * s + lz * c];
}

export function sandbags(ctx, x, z, len, yaw = 0, H = 0.9) {
  const T = milMats(ctx.M);
  ctx.kit.box({ x, z, sx: len, sy: H, sz: 0.7, yaw, mat: T.sandbag, y: -0.1 });
}
export function hescoLine(ctx, x0, z0, x1, z1, H = 1.4) {
  const T = milMats(ctx.M);
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.1));
  const yaw = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
    ctx.kit.box({ x, z, sx: 1.08, sy: H, sz: 1.08, yaw, mat: T.hesco, y: -0.15 });
  }
}
// U-shaped revetment opening towards local +z; returns centre
export function revetment(ctx, x, z, yaw, w = 11, d = 12) {
  const c = (lx, lz) => L(x, z, yaw, lx, lz);
  const [a1, a2] = c(-w / 2, d / 2), [b1, b2] = c(-w / 2, -d / 2), [c1, c2] = c(w / 2, -d / 2), [e1, e2] = c(w / 2, d / 2);
  hescoLine(ctx, a1, a2, b1, b2, 2.2); hescoLine(ctx, b1, b2, c1, c2, 2.2); hescoLine(ctx, c1, c2, e1, e2, 2.2);
}

// concrete bunker with a horizontal firing slot on its local +z face. Returns the inside floor point.
export function bunker(ctx, x, z, yaw, { w = 8, d = 6, H = 3, slotW = 2.6, slotH = 1.3, slotY = 1.1 } = {}) {
  const { kit, M, h } = ctx;
  const gy = Math.min(h(x - w / 2, z - d / 2), h(x + w / 2, z + d / 2), h(x, z)) - 0.3;
  const t = 0.6;
  const put = (lx, ly, lz, sx, sy, sz) => { const [wx, wz] = L(x, z, yaw, lx, lz); kit.box({ x: wx, y: gy + ly, z: wz, sx, sy, sz, yaw, mat: M.concrete, ground: false }); };
  put(0, H / 2, -d / 2 + t / 2, w, H, t); // back
  put(-w / 2 + t / 2, H / 2, 0, t, H, d); put(w / 2 - t / 2, H / 2, 0, t, H, d); // sides
  put(0, H + 0.4, 0, w + 0.6, 0.8, d + 0.6); // roof
  // front wall with slot
  const fz = d / 2 - t / 2, sw = (w - slotW) / 2;
  put(-(slotW / 2 + sw / 2), H / 2, fz, sw, H, t); put(slotW / 2 + sw / 2, H / 2, fz, sw, H, t);
  put(0, slotY / 2, fz, slotW, slotY, t); put(0, slotY + slotH + (H - slotY - slotH) / 2, fz, slotW, H - slotY - slotH, t);
  // earth / sandbags on the roof edge
  const T = milMats(M);
  const [sx, sz] = L(x, z, yaw, 0, d / 2 + 1.0);
  kit.box({ x: sx, y: gy + 0, z: sz, sx: w + 1, sy: 0.7, sz: 0.8, yaw, mat: T.sandbag, ground: false, collide: true, ...{ y: gy + 0.35 } });
  return { x, z, y: gy + 0.05 };
}

export function watchTower(ctx, x, z, H = 8) {
  const { kit, M } = ctx;
  const y = ctx.h(x, z);
  for (const [a, b] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) kit.beam({ a: [x + a * 1.2, y - 0.3, z + b * 1.2], b: [x + a, y + H, z + b], r: 0.12, mat: M.woodDark });
  kit.box({ x, y: y + H, z, sx: 3.4, sy: 0.2, sz: 3.4, mat: M.wood, ground: false });
  for (const [a, b, sx, sz] of [[0, 1.6, 3.4, 0.12], [0, -1.6, 3.4, 0.12], [1.6, 0, 0.12, 3.4], [-1.6, 0, 0.12, 3.4]]) kit.box({ x: x + a, y: y + H + 0.55, z: z + b, sx, sy: 1.0, sz, mat: M.woodDark, ground: false });
  for (const [a, b] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) kit.cyl({ x: x + a, y: y + H, z: z + b, r: 0.07, h: 2.4, mat: M.woodDark, ground: false, collide: false });
  kit.box({ x, y: y + H + 2.5, z, sx: 4, sy: 0.15, sz: 4, mat: M.roofGrey, ground: false });
}

export function campNet(ctx, x, z, yaw, w = 12, d = 10, H = 3.6) {
  const { kit, M, h, scene } = ctx;
  const T = milMats(M);
  const geo = new THREE.PlaneGeometry(w, d, 10, 8); geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const lx = p.getX(i), lz = p.getZ(i);
    const [wx, wz] = L(x, z, yaw, lx, lz);
    const edge = Math.max(Math.abs(lx) / (w / 2), Math.abs(lz) / (d / 2));
    const sag = Math.sin(lx * 1.3) * 0.15 + Math.cos(lz * 1.1) * 0.15;
    p.setY(i, h(wx, wz) + H * (1 - smoothstep(0.75, 1, edge) * 0.92) + sag);
    p.setX(i, wx - x); p.setZ(i, wz - z);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, T.net); m.position.set(x, 0, z); m.castShadow = true; m.receiveShadow = true;
  scene.add(m);
  for (const [a, b] of [[-w * 0.3, 0], [w * 0.3, 0]]) { const [px, pz] = L(x, z, yaw, a, b); kit.cyl({ x: px, z: pz, r: 0.08, h: H, mat: M.woodDark, collide: false }); }
}

export function tankTrap(ctx, x, z, s = 1) {
  const { kit, M } = ctx; const y = ctx.h(x, z);
  const r = 0.12 * s, l = 1.0 * s;
  kit.beam({ a: [x - l, y, z - l * 0.3], b: [x + l, y + 1.5 * s, z + l * 0.3], r, mat: M.steelDark, collide: false });
  kit.beam({ a: [x + l, y, z - l * 0.3], b: [x - l, y + 1.5 * s, z + l * 0.3], r, mat: M.steelDark, collide: false });
  kit.beam({ a: [x, y, z + l], b: [x, y + 1.5 * s, z - l], r, mat: M.steelDark, collide: false });
  ctx.cw.addSphere(x, y + 0.7 * s, z, 0.9 * s);
}

export function lanePost(ctx, x, z, red = true) {
  const T = milMats(ctx.M);
  ctx.kit.cyl({ x, z, r: 0.06, h: 1.6, mat: red ? T.red : ctx.M.white, seg: 6, collide: false });
}

export function tent(ctx, x, z, yaw, w = 5, d = 7) {
  const { kit, h } = ctx; const T = milMats(ctx.M);
  const y = h(x, z);
  for (const sd of [-1, 1]) { const [px, pz] = L(x, z, yaw, sd * w * 0.25, 0); kit.boxR({ x: px, y: y + 1.05, z: pz, sx: w * 0.58, sy: 0.06, sz: d, rx: 0, ry: yaw, rz: -sd * 0.68, mat: T.tent, collide: false }); }
  ctx.cw.addBox(x, y + 1, z, w / 2 * 0.8, 1, d / 2, yaw);
}

export function wreck(ctx, x, z, yaw, kind = 'car') {
  const { kit } = ctx; const T = milMats(ctx.M);
  const y = ctx.h(x, z);
  const put = (lx, ly, lz, sx, sy, sz, rz = 0) => { const [wx, wz] = L(x, z, yaw, lx, lz); kit.boxR({ x: wx, y: y + ly, z: wz, sx, sy, sz, rx: 0, ry: yaw, rz, mat: T.charred, collide: true }); };
  if (kind === 'tank') { put(0, 0.9, 0, 3.2, 1.2, 6.4, 0.06); put(0.4, 1.8, -0.6, 2.3, 0.7, 2.8, 0.3); }
  else { put(0, 0.6, 0, 1.8, 0.8, 4.2, 0.04); put(0, 1.2, -0.3, 1.6, 0.5, 2, -0.05); }
}

// training house built from walls with openings. sides: { n, s, e, w } -> array of openings
// {u: centre offset along the wall, w, y, h}. Axis aligned (n = -z side).
export function house(ctx, x, z, { w = 10, d = 10, H = 3.2, floors = 1, hollow = false, mat, openings } = {}) {
  const { kit, h } = ctx; const T = milMats(ctx.M);
  mat = mat || T.plaster;
  const gy = Math.min(h(x - w / 2, z - d / 2), h(x + w / 2, z + d / 2), h(x - w / 2, z + d / 2), h(x + w / 2, z - d / 2)) - 0.2;
  const HH = H * floors;
  const t = 0.3;
  if (!hollow) {
    kit.box({ x, y: gy, z, sx: w, sy: HH + 0.2, sz: d, mat, ground: false, ...{ y: gy + (HH + 0.2) / 2 } });
    // dark window decals
    for (let f = 0; f < floors; f++) for (const [nx, nz, len, alongX] of [[0, -d / 2 - 0.02, w, true], [0, d / 2 + 0.02, w, true], [-w / 2 - 0.02, 0, d, false], [w / 2 + 0.02, 0, d, false]]) {
      const n = Math.max(1, Math.floor(len / 3.2));
      for (let i = 0; i < n; i++) {
        const u = -len / 2 + (i + 0.5) * (len / n);
        kit.box({ x: x + nx + (alongX ? u : 0), y: gy + f * H + 1.0 + 0.6, z: z + nz + (alongX ? 0 : u), sx: alongX ? 1.2 : 0.05, sy: 1.2, sz: alongX ? 0.05 : 1.2, mat: T.window, ground: false, collide: false, cast: false });
      }
    }
  } else {
    const ops = openings || { n: [{ u: -2, w: 1.5, y: 0, h: 2.2 }, { u: 2.4, w: 1.6, y: 1.0, h: 1.2 }], s: [{ u: 2, w: 1.5, y: 0, h: 2.2 }, { u: -2.4, w: 1.6, y: 1.0, h: 1.2 }], e: [{ u: 0, w: 1.6, y: 1.0, h: 1.2 }], w: [{ u: 0, w: 1.6, y: 1.0, h: 1.2 }] };
    const wall = (cx, cz, len, alongX, list = []) => {
      const segs = []; let a = -len / 2;
      for (const o of list.slice().sort((p, q) => p.u - q.u)) {
        if (o.u - o.w / 2 > a) segs.push([a, o.u - o.w / 2, 0, HH]);
        if (o.y > 0) segs.push([o.u - o.w / 2, o.u + o.w / 2, 0, o.y]);
        segs.push([o.u - o.w / 2, o.u + o.w / 2, o.y + o.h, HH]);
        a = o.u + o.w / 2;
      }
      if (a < len / 2) segs.push([a, len / 2, 0, HH]);
      for (const [u0, u1, y0, y1] of segs) {
        if (u1 - u0 < 0.02 || y1 - y0 < 0.02) continue;
        const u = (u0 + u1) / 2, L2 = u1 - u0, hh = y1 - y0;
        kit.box({ x: cx + (alongX ? u : 0), y: gy + y0 + hh / 2, z: cz + (alongX ? 0 : u), sx: alongX ? L2 : t, sy: hh, sz: alongX ? t : L2, mat, ground: false });
      }
    };
    wall(x, z - d / 2 + t / 2, w, true, ops.n); wall(x, z + d / 2 - t / 2, w, true, ops.s);
    wall(x - w / 2 + t / 2, z, d - 2 * t, false, ops.w); wall(x + w / 2 - t / 2, z, d - 2 * t, false, ops.e);
    kit.box({ x, y: gy, z, sx: w, sy: 0.2, sz: d, mat: ctx.M.concrete, ground: false, ...{ y: gy + 0.1 } });
  }
  kit.box({ x, y: gy + HH + 0.15, z, sx: w + 0.3, sy: 0.3, sz: d + 0.3, mat: ctx.M.concrete, ground: false });
  return { x, z, y: gy + 0.2 };
}

export function container(ctx, x, z, yaw, color = 0x5d6b3a, stack = 1) {
  for (let i = 0; i < stack; i++) ctx.kit.box({ x, z, y: i * 2.6, sx: 2.44, sy: 2.59, sz: 6.06, yaw, mat: ctx.M.container(color) });
}

export function flag(ctx, x, z, color = '#3d6b2a') {
  const { kit, M, scene } = ctx;
  kit.cyl({ x, z, r: 0.06, h: 8, mat: M.metal, seg: 6 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1, 8, 1), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.9 }));
  const y = ctx.h(x, z);
  m.position.set(x + 0.95, y + 7.3, z); scene.add(m);
  const base = Float32Array.from(m.geometry.attributes.position.array);
  ctx.updaters.push((t) => { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(t * 6 + base[i * 3] * 3) * 0.12 * (base[i * 3] + 0.9)); p.needsUpdate = true; });
}
