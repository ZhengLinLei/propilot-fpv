// Ashfield: an abandoned farming village in ruins. Broken houses to fly through, a church with a
// collapsed bell tower, a barn, craters, burned-out cars and smoke columns.
import * as THREE from 'three';
import { fbm, ridged, smoothstep } from '../../core/noise.js';
import { Tex } from '../../core/textures.js';
import { slopeAt } from '../mapUtil.js';
import { buildCar, Smoke } from '../cars.js';

const CRATERS = [[-62, 34, 7], [48, -40, 6], [-20, -118, 8], [96, 52, 6.5], [-104, -82, 7], [70, 120, 6]];

function loc(cx, cz, yaw, lx, lz) {
  return [cx + lx * Math.cos(yaw) + lz * Math.sin(yaw), cz - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
}

// A wall along local x (length L) at local z = oz, with openings and a damaged top edge.
function wall(ctx, { cx, cz, yaw, gy, L, H, oz = 0, alongZ = false, openings = [], dmg = 0.5, mat, t = 0.32 }) {
  const { kit, rng } = ctx;
  const brk = { c: (rng() - 0.5) * L * 0.8, w: L * (0.2 + rng() * 0.35), d: H * dmg * (0.4 + rng() * 0.8) };
  const topAt = (u) => Math.max(0, H - Math.max(0, brk.d * (1 - Math.abs(u - brk.c) / brk.w)) - rng() * 0.6 * dmg);
  const ops = openings.slice().sort((a, b) => a.u0 - b.u0);
  const pieces = [];
  let u = -L / 2;
  const solid = (a, b) => { for (let s = a; s < b - 0.05;) { const e = Math.min(b, s + 0.8 + rng() * 0.9); pieces.push([s, e, 0, topAt((s + e) / 2)]); s = e; } };
  for (const o of ops) { solid(u, o.u0); const top = topAt((o.u0 + o.u1) / 2); if (o.v0 > 0.05) pieces.push([o.u0, o.u1, 0, Math.min(o.v0, top)]); if (top > o.v1 + 0.25) pieces.push([o.u0, o.u1, o.v1, top]); u = o.u1; }
  solid(u, L / 2);
  const wy = yaw + (alongZ ? Math.PI / 2 : 0);
  for (const [a, b, y0, y1] of pieces) {
    if (y1 - y0 < 0.25) continue;
    const lu = (a + b) / 2;
    const [x, z] = alongZ ? loc(cx, cz, yaw, oz, -lu) : loc(cx, cz, yaw, lu, oz);
    kit.box({ x, y: gy + (y0 + y1) / 2, z, sx: b - a + 0.02, sy: y1 - y0, sz: t, yaw: wy, mat, ground: false });
  }
  // rubble at the foot of the break
  const [rx, rz] = alongZ ? loc(cx, cz, yaw, oz + 1.3, -brk.c) : loc(cx, cz, yaw, brk.c, oz + 1.3);
  if (brk.d > 1) rubble(ctx, rx, rz, Math.min(2.5, brk.w * 0.5), mat, 5 + Math.floor(brk.d * 2));
}

function rubble(ctx, x, z, r, mat, count = 8) {
  const { kit, rng, h, cw, M } = ctx;
  const gy = h(x, z);
  for (let i = 0; i < count; i++) {
    const a = rng() * 6.28, d = Math.sqrt(rng()) * r, s = 0.3 + rng() * 0.8;
    kit.boxR({ x: x + Math.cos(a) * d, y: gy + s * 0.25, z: z + Math.sin(a) * d, sx: s * 1.4, sy: s * 0.5, sz: s, rx: rng() * 0.8, ry: rng() * 6, rz: rng() * 0.8, mat: i % 3 ? mat : M.concrete });
  }
  cw.addBox(x, gy + 0.3, z, r * 0.75, 0.35, r * 0.75, 0);
}

// House centred at (cx, cz). through=true → big blown-out openings front/back on the local z axis.
function house(ctx, { cx, cz, yaw, w, d, floors = 1, through = false, mat, dmg = 0.5, roof = 0.3 }) {
  const { kit, h, rng, M } = ctx;
  const gy = Math.min(h(cx, cz), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => { const [x, z] = loc(cx, cz, yaw, a * w / 2, b * d / 2); return h(x, z); })) - 0.05;
  const H = floors * 3.1;
  kit.box({ x: cx, y: gy - 0.3, z: cz, sx: w + 0.6, sy: 0.5, sz: d + 0.6, yaw, mat: M.concrete, ground: false });
  const win = (L, side) => {
    const o = [];
    const nw = Math.max(1, Math.floor(L / 3.2));
    for (let f = 0; f < floors; f++) for (let k = 0; k < nw; k++) {
      const c = -L / 2 + (k + 0.5) * (L / nw);
      if (f === 0 && side === 'door' && k === Math.floor(nw / 2)) { o.push({ u0: c - 0.6, u1: c + 0.6, v0: 0, v1: 2.2 }); continue; }
      o.push({ u0: c - 0.6, u1: c + 0.6, v0: f * 3.1 + 0.95, v1: f * 3.1 + 2.25 });
    }
    return o;
  };
  const big = [{ u0: -2.1, u1: 2.1, v0: 0, v1: 3.5 }];
  const holes = (L, side) => { const o = through ? big : win(L, side); return o.filter((a, i, arr) => !arr.some((b, j) => j < i && b.u1 > a.u0 - 0.2 && b.u0 < a.u1 + 0.2 && b.v1 > a.v0 && b.v0 < a.v1)); };
  wall(ctx, { cx, cz, yaw, gy, L: w, H, oz: d / 2, openings: through ? big : win(w, 'door'), dmg, mat });
  wall(ctx, { cx, cz, yaw, gy, L: w, H, oz: -d / 2, openings: holes(w, 'back'), dmg, mat });
  for (const s of [-1, 1]) wall(ctx, { cx, cz, yaw, gy, L: d - 0.64, H, oz: s * w / 2, alongZ: true, openings: win(d - 0.64, 'side'), dmg: dmg * 1.2, mat });
  // upper floor slab (part fallen)
  if (floors > 1 && !through) {
    const [x, z] = loc(cx, cz, yaw, -w * 0.2, 0);
    kit.box({ x, y: gy + 3.1, z, sx: w * 0.6, sy: 0.22, sz: d - 0.7, yaw, mat: M.concrete, ground: false });
    const [x2, z2] = loc(cx, cz, yaw, w * 0.3, 0);
    kit.boxR({ x: x2, y: gy + 1.6, z: z2, sx: w * 0.42, sy: 0.22, sz: d - 0.9, rx: 0, ry: yaw, rz: 0.75 * (rng() < 0.5 ? 1 : -1), mat: M.concrete, collide: true });
  }
  // roof remains: a few rafters and a tilted plank panel
  if (rng() < roof + 0.3) {
    for (let k = 0; k < 4; k++) {
      if (rng() < 0.4) continue;
      const lz = -d / 2 + (k + 0.5) * (d / 4);
      const [ax, az] = loc(cx, cz, yaw, -w / 2, lz), [bx, bz] = loc(cx, cz, yaw, 0, lz);
      kit.beam({ a: [ax, gy + H, az], b: [bx, gy + H + 2, bz], r: 0.09, mat: M.woodDark, seg: 6 });
    }
    if (rng() < roof) {
      const [px, pz] = loc(cx, cz, yaw, w / 4, 0);
      kit.boxR({ x: px, y: gy + H + 0.9, z: pz, sx: w / 2 + 0.6, sy: 0.12, sz: d * 0.6, rx: 0, ry: yaw, rz: -0.5, mat: M.roofRed, collide: true });
    }
  }
  return gy;
}

export const RUINS = {
  id: 'ruins',
  freestyle: [{ type: 'bando' }, { type: 'bando' }, { type: 'aqueduct' }, { type: 'pylons' }, { type: 'mast' }, { type: 'overpass' }, { type: 'watertower' }, { type: 'turbine' }, { type: 'stack' }],
  name: 'Ashfield Ruins',
  desc: 'Abandoned village in ruins: shattered houses to fly through, a broken church tower, barn, craters and smoke.',
  color: '#a37a5c',
  seed: 71,
  env: { wind: 'breezy', elevation: 24, azimuth: 160, turbidity: 9, rayleigh: 2.6, fog: 0xaeb0ac, fogDensity: 0.0027, sunIntensity: 2.6, envIntensity: 0.8, clouds: 1.4, exposure: 0.85 },
  spawn: { x: 6, z: 112, yaw: 0 },
  grassLayer: 0,
  grassTint: '#7d8044',
  groundTint: [0.92, 1.0, 0.82],
  cover: { pos: [30, 13, 58], look: [-14, 4, -6] },
  circuits: [
    { id: 'street', name: 'Main Street', color: '#21d4fd', start: 'ring', laps: 2, gates: [
      { x: 0, z: 78 }, { x: -15, z: 40, through: true }, { x: 6, z: 0 }, { x: -42, z: -2, church: true },
      { x: -84, z: -40, alt: 1 }, { x: -34, z: -72, through: true }, { x: 22, z: -92 }, { x: 40, z: -14, through: true },
      { x: 42, z: 40, alt: 0.5 }, { x: 18, z: 92 },
    ] },
    { id: 'fields', name: 'Field Run', color: '#ff8a1f', start: 'pad', laps: 1, gates: [
      { x: -60, z: 100 }, { x: -122, z: 40, alt: 1 }, { x: -116, z: -40, barn: true }, { x: -56, z: -126, alt: 2 },
      { x: 40, z: -134, alt: 1 }, { x: 112, z: -76 }, { x: 124, z: 12, through: true }, { x: 92, z: 92, alt: 3 }, { x: 24, z: 134 },
    ] },
  ],
  height(x, z, n) {
    const r = Math.hypot(x, z);
    let h = fbm(n, x * 0.005, z * 0.005, 4) * 6 + fbm(n, x * 0.04, z * 0.04, 2) * 0.4;
    h *= 0.35 + 0.65 * smoothstep(60, 150, r);
    for (const [cx, cz, cr] of CRATERS) {
      const d = Math.hypot(x - cx, z - cz) / cr;
      if (d < 1.6) h += d < 1 ? -1.6 * (1 - d * d) : 0.35 * Math.sin((d - 1) / 0.6 * Math.PI);
    }
    h += smoothstep(240, 480, r) * (22 + 110 * ridged(n, x * 0.003, z * 0.003, 4));
    return h;
  },
  layers: [Tex.grass, Tex.dirt, Tex.rock],
  tile: [0.3, 0.3, 0.14],
  splat(x, z, y, o, n, corr, h) {
    let dirt = Math.max(1 - smoothstep(3.5, 5.5, Math.abs(x) + n(x * 0.2, z * 0.2) * 1.2) * 1, 0) * (1 - smoothstep(130, 140, Math.abs(z)));
    dirt = Math.max(dirt, (1 - smoothstep(18, 24, Math.max(Math.abs(x - 2), Math.abs(z)))) * 0.9);
    for (const [cx, cz, cr] of CRATERS) dirt = Math.max(dirt, 1 - smoothstep(cr * 0.9, cr * 1.5, Math.hypot(x - cx, z - cz)));
    const field = smoothstep(0.25, 0.4, n(x * 0.006 + 9, z * 0.006)) * smoothstep(110, 140, Math.hypot(x, z)) * 0.85;
    dirt = Math.max(dirt, field * (0.75 + 0.25 * Math.sin(x * 0.9 + z * 0.4)));
    const rock = smoothstep(0.5, 0.9, slopeAt(h, x, z));
    o[0] = (1 - dirt) * (1 - rock); o[1] = dirt * (1 - rock); o[2] = rock;
  },
  build(ctx) {
    const { kit, M, h, rng, cw, scene, circuits } = ctx;
    const brick = new THREE.MeshStandardMaterial({ map: Tex.brick().map, normalMap: Tex.brick().normalMap, roughness: 0.9 }); brick.userData.tile = 3;
    const plaster = new THREE.MeshStandardMaterial({ map: M.concrete.map, normalMap: M.concrete.normalMap, color: 0xd9cdb8, roughness: 0.95 }); plaster.userData.tile = 4;
    const plaster2 = new THREE.MeshStandardMaterial({ map: M.concrete.map, normalMap: M.concrete.normalMap, color: 0xb9a48a, roughness: 0.95 }); plaster2.userData.tile = 4;
    const stone = new THREE.MeshStandardMaterial({ map: M.rock.map, normalMap: M.rock.normalMap, color: 0xcfc6b8, roughness: 0.95 }); stone.userData.tile = 3;
    const mats = [brick, plaster, plaster2, brick];
    const allGates = circuits.flatMap((c) => c.gates.map((g, i) => ({ g, spec: c.def.gates[i] })));
    const nearGate = (x, z, r) => allGates.some(({ g }) => Math.hypot(g.c.x - x, g.c.z - z) < r);

    // --- buildings built around gates ---
    for (const { g, spec } of allGates) {
      if (spec.through) house(ctx, { cx: g.c.x, cz: g.c.z, yaw: g.yaw, w: 8.5, d: 7.5, floors: 1, through: true, mat: mats[Math.floor(rng() * 4)], dmg: 0.6, roof: 0.1 });
      if (spec.church) church(ctx, g, stone);
      if (spec.barn) barn(ctx, g);
    }

    // --- street houses ---
    for (let z = -120; z <= 130; z += 19) {
      for (const s of [-1, 1]) {
        const x = s * (14 + rng() * 2), zz = z + (rng() - 0.5) * 4;
        if (Math.abs(zz) < 24 && s < 0) continue;
        if (ctx.corr(x, zz) < 9 || nearGate(x, zz, 13)) continue;
        const floors = rng() < 0.45 ? 2 : 1;
        house(ctx, { cx: x, cz: zz, yaw: s > 0 ? -Math.PI / 2 : Math.PI / 2, w: 8 + rng() * 3, d: 7 + rng() * 2, floors, mat: mats[Math.floor(rng() * 4)], dmg: 0.3 + rng() * 0.6 });
      }
    }
    // --- outlying farmhouses ---
    for (let i = 0; i < 16; i++) {
      const a = rng() * 6.28, r = 60 + rng() * 120, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (ctx.corr(x, z) < 12 || nearGate(x, z, 16) || Math.abs(x) < 24) continue;
      house(ctx, { cx: x, cz: z, yaw: rng() * 6, w: 7 + rng() * 4, d: 6 + rng() * 3, floors: rng() < 0.3 ? 2 : 1, mat: mats[i % 4], dmg: 0.4 + rng() * 0.6 });
    }
    // --- plaza: broken fountain, well ---
    {
      const gy = h(2, 0);
      kit.cyl({ x: 2, z: 0, r: 3.2, h: 0.6, mat: stone, seg: 16 });
      kit.cyl({ x: 2, z: 0, r: 0.4, h: 1.8, mat: stone, seg: 8 });
      rubble(ctx, 4.5, 2.5, 1.2, stone, 5);
      kit.cyl({ x: -12, z: 14, r: 0.9, h: 0.9, mat: stone, seg: 12 });
      kit.beam({ a: [-12.8, gy + 0.9, 14], b: [-12.8, gy + 2.6, 14], r: 0.07, mat: M.woodDark });
    }
    // --- telegraph poles along the road, some leaning ---
    for (let z = -130; z <= 130; z += 26) {
      const x = 7.5, gy = h(x, z), lean = rng() < 0.35 ? (rng() - 0.5) * 0.7 : 0;
      kit.beam({ a: [x, gy, z], b: [x + Math.sin(lean) * 8, gy + Math.cos(lean) * 8, z + lean * 2], r: 0.12, mat: M.woodDark });
      if (!lean) kit.box({ x, y: gy + 7.4, z, sx: 1.8, sy: 0.12, sz: 0.12, mat: M.woodDark, ground: false, collide: false });
    }
    // --- burned cars ---
    for (const [x, z, yaw] of [[4, 56, 0.3], [-4, 22, 2.8], [10, -40, 1.6], [-5, -100, 0.2], [26, 4, 2.0], [-70, -12, 1], [60, 70, 2.4]]) {
      if (nearGate(x, z, 5)) continue;
      const car = buildCar({ burnt: true });
      car.group.position.set(x, h(x, z), z); car.group.rotation.y = yaw;
      scene.add(car.group);
      cw.addBox(x, h(x, z) + 0.6, z, 0.95, 0.6, 2.25, yaw);
    }
    // --- haystacks, broken fences, crates ---
    const hay = new THREE.MeshStandardMaterial({ map: Tex.planks().map, color: 0xb59a5a, roughness: 1 }); hay.userData.tile = 1;
    for (let i = 0; i < 26; i++) {
      const a = rng() * 6.28, r = 50 + rng() * 140, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (ctx.corr(x, z) < 6 || nearGate(x, z, 8) || Math.abs(x) < 20) continue;
      const gy = h(x, z), yaw = rng() * 6;
      const [ax, az] = loc(x, z, yaw, -0.7, 0), [bx, bz] = loc(x, z, yaw, 0.7, 0);
      kit.beam({ a: [ax, gy + 0.75, az], b: [bx, gy + 0.75, bz], r: 0.75, mat: hay, seg: 14, caps: hay });
    }
    for (let i = 0; i < 18; i++) {
      const a = rng() * 6.28, r = 40 + rng() * 120, x = Math.cos(a) * r, z = Math.sin(a) * r, yaw = rng() * 6;
      for (let k = 0; k < 8; k++) {
        if (rng() < 0.3) continue;
        const [px, pz] = loc(x, z, yaw, k * 2.2, 0);
        if (ctx.corr(px, pz) < 4) continue;
        kit.box({ x: px, z: pz, sx: 0.12, sy: 1.1 + rng() * 0.3, sz: 0.12, yaw: yaw + rng() * 0.2, mat: M.woodDark, collide: false });
        if (rng() < 0.6) { const gy = h(px, pz); const [qx, qz] = loc(x, z, yaw, k * 2.2 + 2.2, 0); kit.beam({ a: [px, gy + 0.8, pz], b: [qx, gy + 0.55 + rng() * 0.4, qz], r: 0.05, mat: M.wood, collide: false }); }
      }
    }
    // --- trees: dead ones in the village, live ones around ---
    ctx.forest('dead', 60, 25, 160, 8);
    ctx.forest('broad', 380, 120, 300, 10);
    ctx.forest('pine', 700, 200, 450, 10);
    ctx.forest('bush', 500, 20, 260, 4);
    ctx.forest('rock', 70, 40, 220, 5);

    // --- smoke columns from a few ruins ---
    const smoke = new Smoke(scene, 600, 0x6f6a64, 3.2);
    const sources = [[16, -60], [-48, 18], [110, -20], [-16, 84]];
    let last = null;
    ctx.updaters.push((t) => {
      const dt = last === null ? 0 : Math.min(0.05, t - last); last = t;
      for (const [x, z] of sources) if (Math.random() < dt * 10) smoke.emit(x + (Math.random() - 0.5) * 2, h(x, z) + 1.5, z + (Math.random() - 0.5) * 2, 0.6, 2.2 + Math.random(), 0.2, 2.6, 9 + Math.random() * 4);
      smoke.update(dt, 0.7);
    });
  },
};

function church(ctx, g, stone) {
  const { kit, h, M } = ctx;
  const yaw = g.yaw, cx = g.c.x, cz = g.c.z;
  const w = 11, d = 24, H = 8;
  const gy = Math.min(h(cx, cz) - 0.1, ...[[-1, -1], [1, 1], [1, -1], [-1, 1]].map(([a, b]) => { const [x, z] = loc(cx, cz, yaw, a * w / 2, b * d / 2); return h(x, z); }));
  kit.box({ x: cx, y: gy - 0.3, z: cz, sx: w + 1, sy: 0.6, sz: d + 1, yaw, mat: M.concrete, ground: false });
  const door = [{ u0: -2.6, u1: 2.6, v0: 0, v1: 5 }];
  wall(ctx, { cx, cz, yaw, gy, L: w, H: H + 2, oz: d / 2, openings: door, dmg: 0.5, mat: stone, t: 0.6 });
  wall(ctx, { cx, cz, yaw, gy, L: w, H: H + 2, oz: -d / 2, openings: [{ u0: -2.4, u1: 2.4, v0: 0, v1: 4.6 }], dmg: 0.9, mat: stone, t: 0.6 });
  const arch = [];
  for (let k = 0; k < 4; k++) { const c = -d / 2 + 3 + k * ((d - 6) / 3); arch.push({ u0: c - 0.8, u1: c + 0.8, v0: 2.5, v1: 6.4 }); }
  for (const s of [-1, 1]) wall(ctx, { cx, cz, yaw, gy, L: d - 1.2, H, oz: s * w / 2, alongZ: true, openings: arch, dmg: 0.45, mat: stone, t: 0.6 });
  // a few roof trusses still standing
  for (const lz of [-d / 2 + 4, -2, d / 2 - 5]) {
    for (const s of [-1, 1]) {
      const [ax, az] = loc(cx, cz, yaw, s * w / 2, lz), [bx, bz] = loc(cx, cz, yaw, 0, lz);
      kit.beam({ a: [ax, gy + H, az], b: [bx, gy + H + 4, bz], r: 0.16, mat: M.woodDark, seg: 6 });
    }
  }
  // bell tower beside the facade, top collapsed
  const [tx, tz] = loc(cx, cz, yaw, w / 2 + 2.8, d / 2 - 2.5);
  const T = 15;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const [px, pz] = loc(tx, tz, yaw, a * 2.1, b * 2.1);
    kit.box({ x: px, y: gy + (T - (a + b + 2) * 0.9) / 2, z: pz, sx: 1.2, sy: T - (a + b + 2) * 0.9, sz: 1.2, yaw, mat: stone, ground: false });
  }
  for (const [lx, lz] of [[0, -2.1], [0, 2.1], [-2.1, 0], [2.1, 0]]) {
    const [px, pz] = loc(tx, tz, yaw, lx, lz);
    kit.box({ x: px, y: gy + 4.5, z: pz, sx: lx ? 0.5 : 3, sy: 9, sz: lx ? 3 : 0.5, yaw, mat: stone, ground: false });
  }
  const [rx, rz] = loc(tx, tz, yaw, 4.5, 3);
  rubble(ctx, rx, rz, 3, stone, 14);
  // fallen bell
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.8, 1.1, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x5c4a2e, metalness: 0.9, roughness: 0.4, side: THREE.DoubleSide }));
  bell.position.set(rx + 1, h(rx, rz) + 0.5, rz); bell.rotation.z = 1.2; bell.castShadow = true; ctx.scene.add(bell);
}

function barn(ctx, g) {
  const { kit, h, M, rng } = ctx;
  const yaw = g.yaw, cx = g.c.x, cz = g.c.z, w = 12, d = 18, H = 6;
  const gy = h(cx, cz) - 0.1;
  const red = new THREE.MeshStandardMaterial({ map: M.wood.map, normalMap: M.wood.normalMap, color: 0x9a3b2c, roughness: 0.9 }); red.userData.tile = 2;
  const doors = [{ u0: -2.8, u1: 2.8, v0: 0, v1: 4.6 }];
  for (const s of [-1, 1]) wall(ctx, { cx, cz, yaw, gy, L: w, H, oz: s * d / 2, openings: doors, dmg: 0.3, mat: red, t: 0.25 });
  for (const s of [-1, 1]) wall(ctx, { cx, cz, yaw, gy, L: d - 0.5, H, oz: s * w / 2, alongZ: true, openings: [], dmg: 0.4, mat: red, t: 0.25 });
  // one roof side intact, the other caved in
  const [ax, az] = loc(cx, cz, yaw, -w / 4, 0), [bx, bz] = loc(cx, cz, yaw, w / 4 + 0.6, 2);
  kit.boxR({ x: ax, y: gy + H + 1.4, z: az, sx: w / 2 + 0.8, sy: 0.15, sz: d + 0.6, rx: 0, ry: yaw, rz: -0.48, mat: M.roofRed, collide: true });
  kit.boxR({ x: bx, y: gy + H - 1.2, z: bz, sx: w / 2 + 0.5, sy: 0.15, sz: d * 0.55, rx: 0.15, ry: yaw, rz: 0.9, mat: M.roofRed, collide: true });
  for (let k = 0; k < 5; k++) {
    if (rng() < 0.3) continue;
    const lz = -d / 2 + 1 + k * ((d - 2) / 4);
    const [px, pz] = loc(cx, cz, yaw, 0, lz), [qx, qz] = loc(cx, cz, yaw, w / 2, lz);
    kit.beam({ a: [px, gy + H + 2.8, pz], b: [qx, gy + H, qz], r: 0.12, mat: M.woodDark, seg: 6 });
  }
}
