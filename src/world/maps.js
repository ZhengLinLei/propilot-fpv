// Maps: Sawmill Valley, Green Lake Park, Industrial Harbor (+ Beach, Ruins, Track in ./maps/).
import * as THREE from 'three';
import { createNoise2D, fbm, ridged, smoothstep, mulberry32, clamp } from '../core/noise.js';
import { Tex, loadPhotoTextures } from '../core/textures.js';
import { CollisionWorld } from '../core/collision.js';
import { buildTerrain } from './terrain.js';
import { Kit, makeMaterials } from './kit.js';
import { treeTypes, Scatter, wind } from './vegetation.js';
import { buildGates } from './gates.js';
import { setupEnvironment } from './environment.js';
import { createGrassField } from './grassField.js';
import { slopeAt, waterMesh, distanceField, closedCurve } from './mapUtil.js';
import { addFreestyle, DEFAULT_FREESTYLE, makeStuntAdder } from './freestyle.js';
import { DOWNTOWN } from './maps/downtown.js';
import { RANGE_KILO, MOCK_TOWN, FOREST_LINE } from './maps/military/kamikaze.js';
import { NIGHT_PINES, MISTWOOD, DUNE_SEA, SCORPION_GORGE, OASIS } from './maps/military/hunt.js';
import { DROP_ZONE, CONVOY_PASS, COASTAL } from './maps/military/strike.js';
import { ALPINE } from './maps/alpine.js';
import { CANYON } from './maps/canyon.js';
import { BEACH } from './maps/beach.js';
import { RUINS } from './maps/ruins.js';
import { TRACK } from './maps/track.js';

const Y = new THREE.Vector3(0, 1, 0);

// ---------- shared helpers ----------
function corridorField(circuits) {
  return distanceField(circuits.map((c) => {
    const curve = closedCurve(c.gates);
    return curve.getSpacedPoints(Math.max(120, Math.round(curve.getLength() / 1.5)));
  }), 260);
}

// ---------- map definitions ----------
export const MAPS = [
  {
    id: 'sawmill',
    freestyle: [{ type: 'bando' }, { type: 'mast' }, { type: 'aqueduct' }, { type: 'pylons' }, { type: 'crane' }, { type: 'watertower' }, { type: 'turbine' }, { type: 'balloon' }],
    name: 'Sawmill Valley',
    desc: 'Forest clearing with a sawmill shed, log piles, wooden platforms and a water tower.',
    color: '#c58a42',
    seed: 11,
    env: { wind: 'calm', elevation: 32, azimuth: 120, turbidity: 5, rayleigh: 1.4, fog: 0xbfcbd4, fogDensity: 0.0024, sunIntensity: 3.2 },
    spawn: { x: 0, z: 0, yaw: 0 },
    cover: { pos: [-48, 6, -24], look: [-78, 7, 2], fov: 62 },
    groundTint: [0.85, 1.02, 0.7],
    grassLayer: 0,
    circuits: [
      { id: 'loop', name: 'Sawmill Loop', color: '#21d4fd', start: 'ring', laps: 2, gates: [
        { x: 0, z: 62 }, { x: 50, z: 46, alt: 2.1 }, { x: 76, z: 0 }, { x: 54, z: -50, onPlatform: 4.2 },
        { x: 0, z: -58 }, { x: -50, z: -46 }, { x: -78, z: 0 }, { x: -50, z: 44, alt: 3.2 },
      ] },
      { id: 'forest', name: 'Forest Dash', color: '#ff8a1f', start: 'pad', laps: 1, gates: [
        { x: 118, z: -20, alt: 1 }, { x: 122, z: 45 }, { x: 75, z: 108 }, { x: 0, z: 128, alt: 2 }, { x: -75, z: 110 },
        { x: -122, z: 50 }, { x: -125, z: -30, alt: 3 }, { x: -80, z: -105 }, { x: 10, z: -122 }, { x: 80, z: -105 },
      ] },
      { id: 'sprint', name: 'Clearing Sprint', color: '#ff3fd2', start: 'pad', laps: 3, gates: [
        { x: 30, z: 5 }, { x: 5, z: -30, alt: 1.2 }, { x: -30, z: -2 }, { x: 0, z: 30 },
      ] },
    ],
    height(x, z, n) {
      const r = Math.hypot(x, z);
      let h = fbm(n, x * 0.006, z * 0.006, 4) * 7 + fbm(n, x * 0.03 + 7, z * 0.03, 2) * 0.7;
      h *= 1 - (1 - smoothstep(70, 140, r)) * 0.8;
      h += smoothstep(170, 470, r) * (30 + 130 * ridged(n, x * 0.003 + 3, z * 0.003, 4));
      return h;
    },
    layers: [Tex.grass, Tex.dirt, Tex.rock],
    splat(x, z, y, o, n, corr, h) {
      const r = Math.hypot(x, z);
      let dirt = 1 - smoothstep(50, 95, r + n(x * 0.04, z * 0.04) * 22);
      dirt = Math.max(dirt * 0.85, 1 - smoothstep(2, 5, corr(x, z) + n(x * 0.2, z * 0.2) * 1.5));
      const rock = smoothstep(0.45, 0.8, slopeAt(h, x, z)) * smoothstep(120, 200, r);
      o[0] = (1 - dirt) * (1 - rock); o[1] = dirt * (1 - rock); o[2] = rock;
    },
    build(ctx) {
      const { kit, M, h, gates, rng, cw } = ctx;
      const G = (i) => gates.gates[i];
      // --- Shed (aserradero) around gate 4, aligned with gate yaw ---
      {
        const g = G(4), yaw = g.yaw, c = g.c;
        const L = 22, W = 12, H = 5.6;
        const loc = (lx, lz) => [c.x + lx * Math.cos(yaw) + lz * Math.sin(yaw), c.z - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
        for (let k = 0; k <= 4; k++) for (const sx of [-1, 1]) {
          const [x, z] = loc(sx * W / 2, -L / 2 + (k * L) / 4);
          kit.box({ x, z, sx: 0.3, sy: H, sz: 0.3, yaw, mat: M.wood });
        }
        const [rx, rz] = loc(0, 0);
        const gy = h(rx, rz);
        kit.box({ x: rx, y: gy + H + 0.15, z: rz, sx: W + 1.6, sy: 0.3, sz: L + 1.6, yaw, mat: M.roofRed, ground: false });
        for (const sx of [-1, 1]) {
          const [x, z] = loc(sx * W / 2, 0);
          kit.box({ x, y: gy + H - 0.3, z, sx: 0.25, sy: 0.35, sz: L, yaw, mat: M.wood, ground: false });
        }
        // workbench + plank stacks inside, off the line
        { const [x, z] = loc(4.2, 3); kit.box({ x, z, sx: 1.4, sy: 0.9, sz: 6, yaw, mat: M.woodDark }); }
        { const [x, z] = loc(-4.3, -4); kit.box({ x, z, sx: 1.6, sy: 1.2, sz: 5, yaw, mat: M.wood }); }
        for (let k = 0; k < 5; k++) {
          const [x1, z1] = loc(-4.6 + (k % 3) * 0.45, 4 - 3);
          const [x2, z2] = loc(-4.6 + (k % 3) * 0.45, 4 + 3);
          const yy = h(x1, z1) + 0.25 + Math.floor(k / 3) * 0.42;
          kit.beam({ a: [x1, yy, z1], b: [x2, yy, z2], r: 0.22, mat: M.bark, caps: M.logEnd });
        }
      }
      // --- Platform with gate on top (gate 3) ---
      {
        const g = G(3), c = g.c, yaw = g.yaw;
        const gy = h(c.x, c.z), top = 4.2;
        kit.box({ x: c.x, y: gy + top - 0.15, z: c.z, sx: 7, sy: 0.3, sz: 7, yaw, mat: M.wood, ground: false });
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const x = c.x + sx * 3.2 * Math.cos(yaw) + sz * 3.2 * Math.sin(yaw);
          const z = c.z - sx * 3.2 * Math.sin(yaw) + sz * 3.2 * Math.cos(yaw);
          kit.box({ x, z, sx: 0.3, sy: top, sz: 0.3, yaw, mat: M.woodDark });
        }
      }
      // --- Elevated deck to fly under (between gates 5 and 6) ---
      {
        const p = gates.curve.getPoint(5.5 / 8), t = gates.curve.getTangent(5.5 / 8);
        const yaw = Math.atan2(-t.x, -t.z), gy = h(p.x, p.z);
        kit.box({ x: p.x, y: gy + 4.4, z: p.z, sx: 9, sy: 0.35, sz: 5, yaw, mat: M.wood, ground: false });
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const x = p.x + sx * 4.2 * Math.cos(yaw) + sz * 2.2 * Math.sin(yaw);
          const z = p.z - sx * 4.2 * Math.sin(yaw) + sz * 2.2 * Math.cos(yaw);
          kit.box({ x, z, sx: 0.3, sy: 4.4, sz: 0.3, yaw, mat: M.woodDark });
        }
      }
      // --- Big fallen log under gate 1 ---
      {
        const g = G(1), c = g.c;
        const a = [c.x - g.right.x * 7, 0, c.z - g.right.z * 7], b = [c.x + g.right.x * 7, 0, c.z + g.right.z * 7];
        a[1] = h(a[0], a[2]) + 0.95; b[1] = h(b[0], b[2]) + 0.95;
        kit.beam({ a, b, r: 1.0, mat: M.bark, caps: M.logEnd, seg: 18 });
      }
      // --- Log piles flanking gate 2 ---
      {
        const g = G(2), c = g.c;
        for (const side of [-1, 1]) {
          const ox = c.x + g.right.x * side * 6.5, oz = c.z + g.right.z * side * 6.5;
          for (let row = 0; row < 3; row++) for (let k = 0; k < 4 - row; k++) {
            const off = (k - (3 - row) / 2) * 0.62;
            const px = ox + g.right.x * off, pz = oz + g.right.z * off;
            const y = h(px, pz) + 0.3 + row * 0.52;
            kit.beam({ a: [px - g.n.x * 4, y, pz - g.n.z * 4], b: [px + g.n.x * 4, y, pz + g.n.z * 4], r: 0.3, mat: M.bark, caps: M.logEnd, collide: false });
          }
          cw.addBox(ox, h(ox, oz) + 0.8, oz, 1.4, 0.8, 4, g.yaw);
        }
      }
      // --- Water tower at gate 6 ---
      {
        const c = G(6).c, gy = h(c.x, c.z), yaw = G(6).yaw;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const x = c.x + sx * 2.7 * Math.cos(yaw) + sz * 2.7 * Math.sin(yaw);
          const z = c.z - sx * 2.7 * Math.sin(yaw) + sz * 2.7 * Math.cos(yaw);
          kit.cyl({ x, z, r: 0.18, h: 7.5, mat: M.wood, seg: 8 });
        }
        kit.cyl({ x: c.x, y: gy + 7.4, z: c.z, r: 3.4, h: 0.3, mat: M.wood, ground: false, seg: 20 });
        kit.cyl({ x: c.x, y: gy + 7.7, z: c.z, r: 3.1, h: 4.6, mat: M.woodDark, ground: false, seg: 24 });
        kit.cyl({ x: c.x, y: gy + 12.3, z: c.z, r: 3.4, rTop: 0.3, h: 2.2, mat: M.roofRed, ground: false, seg: 24 });
      }
      // --- Cabins, barrels, fences ---
      const cabins = [[-100, -80, 0.6], [95, -85, -0.4], [110, 60, 1.2], [-105, 70, 2.1], [20, -110, 0.2]];
      for (const [x, z, yaw] of cabins) {
        if (ctx.corr(x, z) < 12) continue;
        kit.box({ x, z, sx: 7, sy: 3.2, sz: 5, yaw, mat: M.wood });
        kit.box({ x, y: h(x, z) + 3.4, z, sx: 8, sy: 0.4, sz: 6.2, yaw, mat: M.roofRed, ground: false });
      }
      for (let i = 0; i < 40; i++) {
        const a = rng() * Math.PI * 2, r = 25 + rng() * 70;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (ctx.corr(x, z) < 6) continue;
        if (i % 3 === 0) kit.cyl({ x, z, r: 0.3, h: 0.9, mat: M.steelDark, seg: 12 });
        else {
          const yaw = rng() * 6, y = h(x, z) + 0.35;
          const dx = Math.cos(yaw) * 2.5, dz = Math.sin(yaw) * 2.5;
          kit.beam({ a: [x - dx, y, z - dz], b: [x + dx, y, z + dz], r: 0.35, mat: M.bark, caps: M.logEnd });
        }
      }
      // --- Forest ---
      ctx.forest('pine', 2600, 30, 430, 9, (x, z) => Math.hypot(x, z) > 85 || rng() < 0.08);
      ctx.forest('broad', 120, 60, 200, 10);
      ctx.forest('bush', 500, 20, 200, 4);
      ctx.forest('rock', 160, 30, 300, 6);
      ctx.grass(26000, 140, (x, z) => Math.hypot(x, z) > 60 + Math.sin(x * 0.1) * 10 || ctx.corr(x, z) > 10);
    },
  },

  {
    id: 'lake',
    freestyle: [{ type: 'skatepark' }, { type: 'aqueduct' }, { type: 'mast' }, { type: 'billboard', ad: ['GREEN LAKE', 'PARK · BOATS · CAFE'], adBg: ['#1f4d2b', '#5aa05a'] }, { type: 'pylons' }, { type: 'turbine' }, { type: 'balloon' }, { type: 'watertower' }],
    name: 'Green Lake Park',
    desc: 'Lakeside park with a floating dock, pergola tunnel, gazebo and tree groves.',
    color: '#3fae6a',
    seed: 23,
    water: -0.8,
    env: { wind: 'breezy', elevation: 48, azimuth: 200, turbidity: 3.5, rayleigh: 1.2, fog: 0xc4d4e0, fogDensity: 0.0019, sunIntensity: 3.4 },
    spawn: { x: -20, z: 30, yaw: 0 },
    cover: { pos: [-70, 9, 40], look: [20, 0, -14], fov: 58 },
    groundTint: [0.72, 1.05, 0.58],
    grassLayer: 0,
    circuits: [
      { id: 'lakeside', name: 'Lakeside Loop', color: '#21d4fd', start: 'ring', laps: 2, gates: [
        { x: 0, z: 54 }, { x: 46, z: 42 }, { x: 80, z: 4 }, { x: 54, z: -42 },
        { x: 6, z: -21, dock: true }, { x: -46, z: -44 }, { x: -82, z: 0 }, { x: -48, z: 40 },
      ] },
      { id: 'treetop', name: 'Treetop Tour', color: '#ff8a1f', start: 'pad', laps: 1, gates: [
        { x: 125, z: -15, alt: 3 }, { x: 110, z: 62 }, { x: 45, z: 100, alt: 2 }, { x: -40, z: 105 },
        { x: -115, z: 62, alt: 3 }, { x: -125, z: -35 }, { x: -60, z: -100 }, { x: 30, z: -105, alt: 2 },
      ] },
    ],
    height(x, z, n) {
      const r = Math.hypot(x, z);
      let h = fbm(n, x * 0.008, z * 0.008, 4) * 3 + fbm(n, x * 0.04, z * 0.04, 2) * 0.35;
      const e = Math.hypot(x / 46, z / 29) + n(x * 0.03, z * 0.03) * 0.08;
      h = h * smoothstep(0.9, 1.4, e) + 0.4 * (1 - smoothstep(0.9, 1.4, e));
      h -= (1 - smoothstep(0.75, 1.05, e)) * 3.6;
      h += smoothstep(200, 480, r) * (18 + 80 * ridged(n, x * 0.004, z * 0.004, 4));
      if (e > 1.15) h = Math.max(h, -0.5 + (e - 1.15) * 0.4);
      return h;
    },
    layers: [Tex.grass, Tex.dirt, Tex.rock],
    tile: [0.3, 0.35, 0.15],
    splat(x, z, y, o, n, corr, h) {
      const e = Math.hypot(x / 58, z / 41);
      const path = 1 - smoothstep(1.2, 2.4, Math.abs(e - 1) * 50 + n(x * 0.1, z * 0.1));
      const shore = 1 - smoothstep(-0.6, 0.1, y);
      const rock = smoothstep(0.5, 0.9, slopeAt(h, x, z));
      const dirt = Math.max(path, shore * 0.9);
      o[0] = (1 - dirt) * (1 - rock); o[1] = dirt * (1 - rock); o[2] = rock;
    },
    build(ctx) {
      const { kit, M, h, gates, rng, cw, scene } = ctx;
      const G = (i) => gates.gates[i];
      scene.add(waterMesh(-0.8, 260));
      ctx.updaters.push(scene.children[scene.children.length - 1].userData.update);
      // floating dock under gate 4
      {
        const g = G(4), c = g.c;
        kit.box({ x: c.x, y: -0.8 + 0.1, z: c.z, sx: 7, sy: 0.3, sz: 5, yaw: g.yaw, mat: M.wood, ground: false });
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const x = c.x + sx * 3 * Math.cos(g.yaw) + sz * 2 * Math.sin(g.yaw), z = c.z - sx * 3 * Math.sin(g.yaw) + sz * 2 * Math.cos(g.yaw);
          kit.cyl({ x, y: -1.4, z, r: 0.35, h: 0.75, mat: M.white, ground: false, collide: false });
        }
        // pier from south shore
        for (let k = 0; k < 8; k++) {
          const z = 26 + k * 2.2;
          kit.box({ x: 20, y: -0.15, z, sx: 2.4, sy: 0.15, sz: 2.1, mat: M.wood, ground: false });
          for (const sx of [-1, 1]) kit.cyl({ x: 20 + sx * 1.1, y: -2.5, z, r: 0.1, h: 2.5, mat: M.woodDark, ground: false });
        }
      }
      // pergola tunnel after gate 2
      for (let k = 0; k < 7; k++) {
        const t = (2 + 0.12 + k * 0.05) / 8;
        const p = gates.curve.getPoint(t), tg = gates.curve.getTangent(t);
        const yaw = Math.atan2(-tg.x, -tg.z), rx = Math.cos(yaw), rz = -Math.sin(yaw);
        for (const s of [-1, 1]) kit.box({ x: p.x + rx * 2.3 * s, z: p.z + rz * 2.3 * s, sx: 0.22, sy: 3.4, sz: 0.22, yaw, mat: M.white });
        const gy = h(p.x, p.z);
        kit.box({ x: p.x, y: gy + 3.5, z: p.z, sx: 5.2, sy: 0.22, sz: 0.3, yaw, mat: M.white, ground: false });
        for (let j = -2; j <= 2; j++) kit.box({ x: p.x + rx * j, y: gy + 3.72, z: p.z + rz * j, sx: 0.12, sy: 0.12, sz: 1.8, yaw, mat: M.white, ground: false, collide: false });
      }
      // gazebo at gate 6
      {
        const c = G(6).c, gy = h(c.x, c.z);
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
          kit.cyl({ x: c.x + Math.cos(a) * 4.6, z: c.z + Math.sin(a) * 4.6, r: 0.14, h: 3.6, mat: M.white, seg: 8 });
        }
        kit.cyl({ x: c.x, y: gy + 3.6, z: c.z, r: 5.4, rTop: 0.2, h: 2.4, mat: M.roofGrey, ground: false, seg: 8 });
        kit.cyl({ x: c.x, y: gy - 0.2, z: c.z, r: 5.2, h: 0.35, mat: M.concrete, ground: false, seg: 8, collide: false });
        cw.addBox(c.x, gy + 0.05, c.z, 5, 0.1, 5, 0);
      }
      // benches, lamps, bins along the path
      for (let i = 0; i < 70; i++) {
        const a = (i / 70) * Math.PI * 2 + rng() * 0.05;
        const x = Math.cos(a) * 58 * (i % 2 ? 1.06 : 0.94), z = Math.sin(a) * 41 * (i % 2 ? 1.06 : 0.94);
        if (ctx.corr(x, z) < 4) continue;
        const yaw = -a + Math.PI / 2;
        if (i % 3 === 0) {
          kit.cyl({ x, z, r: 0.07, h: 4, mat: M.steelDark, seg: 8 });
          kit.box({ x, y: h(x, z) + 4, z, sx: 0.35, sy: 0.25, sz: 0.35, mat: M.lamp, ground: false, collide: false });
        } else if (i % 3 === 1) {
          kit.box({ x, y: 0.42, z, sx: 1.8, sy: 0.08, sz: 0.5, yaw, mat: M.wood });
          kit.box({ x: x + Math.cos(a) * 0.25, y: 0.5, z: z + Math.sin(a) * 0.25, sx: 1.8, sy: 0.5, sz: 0.06, yaw, mat: M.wood, collide: false });
          kit.box({ x, z, sx: 1.6, sy: 0.42, sz: 0.06, yaw, mat: M.steelDark, collide: false });
        } else kit.cyl({ x, z, r: 0.28, h: 0.9, mat: M.steelDark, seg: 10 });
      }
      // picnic tables
      for (let i = 0; i < 10; i++) {
        const x = (rng() - 0.5) * 220, z = (rng() - 0.5) * 220;
        if (ctx.corr(x, z) < 8 || h(x, z) < 0) continue;
        const yaw = rng() * 6;
        kit.box({ x, y: 0.72, z, sx: 2, sy: 0.07, sz: 0.8, yaw, mat: M.wood });
        kit.box({ x, z, sx: 1.8, sy: 0.72, sz: 0.1, yaw, mat: M.woodDark, collide: false });
      }
      // trees around gate 7 (fly between)
      { const g = G(7); for (const s of [-1, 1]) ctx.tree('broad', g.c.x + g.right.x * s * 5.5, g.c.z + g.right.z * s * 5.5, 1.25); }
      ctx.forest('broad', 650, 20, 260, 9, (x, z) => h(x, z) > 0.2);
      ctx.forest('pine', 900, 180, 430, 10);
      ctx.forest('bush', 900, 15, 220, 4, (x, z) => h(x, z) > 0);
      ctx.forest('rock', 90, 30, 70, 5, (x, z) => h(x, z) > -0.9 && h(x, z) < 0.5);
      ctx.grass(48000, 150, (x, z) => h(x, z) > -0.3);
      // reeds at the shore
      const reeds = new Scatter(scene, treeTypes().grass);
      for (let i = 0; i < 5000 * ctx.q.grass; i++) {
        const a = rng() * Math.PI * 2, r = 0.82 + rng() * 0.2;
        const x = Math.cos(a) * 46 * r, z = Math.sin(a) * 29 * r, y = h(x, z);
        if (y < -1.3 || y > 0) continue;
        reeds.add(x, y, z, 1.4, rng() * 6, '#7f8a3c', 4 + rng() * 2);
      }
      reeds.build();
    },
  },

  {
    id: 'port',
    freestyle: [{ type: 'crane' }, { type: 'bando' }, { type: 'mast' }, { type: 'pylons' }, { type: 'billboard', ad: ['PORT AUTHORITY', 'CARGO · LOGISTICS'], adBg: ['#3a3a3a', '#d98e04'] }, { type: 'stack' }, { type: 'stack' }, { type: 'overpass' }, { type: 'balloon', colors: ['#ff5a1f', '#222', '#ffd23f'] }],
    name: 'Industrial Harbor',
    desc: 'Harbor yard: container stacks, a warehouse to fly through, gantry crane, pipe racks and a quay.',
    color: '#4f8fd6',
    seed: 37,
    water: -1.5,
    env: { wind: 'gusty', elevation: 22, azimuth: 250, turbidity: 8, rayleigh: 2.0, fog: 0xc9c3b8, fogDensity: 0.0021, sunIntensity: 3.0 },
    spawn: { x: -100, z: 20, yaw: 0 },
    cover: { pos: [30, 14, 40], look: [90, 4, 20], fov: 60 },
    grassLayer: 2,
    circuits: [
      { id: 'harbor', name: 'Harbor Run', color: '#21d4fd', start: 'ring', laps: 2, gates: [
        { x: 0, z: 46 }, { x: 44, z: 30 }, { x: 102, z: 30 }, { x: 120, z: -28 }, { x: 36, z: -50 },
        { x: 0, z: -50 }, { x: -36, z: -48 }, { x: -72, z: -8, alt: 0.6 }, { x: -34, z: 56 },
      ] },
      { id: 'maze', name: 'Container Maze', color: '#ff8a1f', start: 'ring', laps: 2, gates: [
        { x: 30, z: 85 }, { x: 100, z: 85 }, { x: 112, z: 11 }, { x: 80, z: 11 }, { x: 48, z: 11 }, { x: 18, z: -12 },
      ] },
      { id: 'rooftop', name: 'Rooftop Line', color: '#ff3fd2', start: 'pad', laps: 1, gates: [
        { x: -70, z: 62, alt: 6 }, { x: 0, z: -50, y: 11.45, noLegs: true }, { x: 70, z: -90, alt: 4 },
        { x: 135, z: -60, alt: 2 }, { x: 120, z: 100, alt: 6 }, { x: 20, z: 110, alt: 6 },
      ] },
    ],
    height(x, z, n) {
      const r = Math.hypot(x, z);
      const yard = (1 - smoothstep(140, 160, Math.abs(z))) * (1 - smoothstep(140, 165, -x));
      let h = (fbm(n, x * 0.01, z * 0.01, 3) * 2.5 + 0.6) * (1 - yard) + yard * 0.02 * n(x * 0.05, z * 0.05);
      h += smoothstep(260, 520, r) * (25 + 110 * ridged(n, x * 0.003, z * 0.003, 4)) * (1 - smoothstep(60, 200, x));
      const sea = smoothstep(149, 151, x);
      return h * (1 - sea) - 6 * sea;
    },
    layers: [Tex.concrete, Tex.asphalt, Tex.grass],
    tile: [0.22, 0.2, 0.3],
    splat(x, z, y, o, n, corr) {
      const yard = (1 - smoothstep(135, 150, Math.abs(z))) * (1 - smoothstep(135, 150, -x));
      const lane = (1 - smoothstep(3, 6, corr(x, z))) * yard;
      const asph = Math.max(lane, yard * (1 - smoothstep(0.35, 0.55, n(x * 0.012, z * 0.012) * 0.5 + 0.5)) * 0.9);
      o[0] = yard * (1 - asph); o[1] = asph; o[2] = 1 - yard;
    },
    build(ctx) {
      const { kit, M, h, gates, rng, cw, scene } = ctx;
      scene.add(waterMesh(-1.5, 900, 600, 0, 0x1d3440));
      ctx.updaters.push(scene.children[scene.children.length - 1].userData.update);
      // quay wall + bollards
      kit.box({ x: 149, y: -6, z: 0, sx: 2, sy: 6.5, sz: 900, mat: M.concrete, ground: false });
      for (let z = -140; z <= 140; z += 14) kit.cyl({ x: 147.6, z, r: 0.25, h: 0.6, mat: M.steelDark, seg: 10 });

      // warehouse
      {
        const x0 = -25, x1 = 25, z0 = -62, z1 = -38, H = 11, dz0 = -54, dz1 = -46, DH = 7.5, t = 0.4;
        const wall = (x, z, sx, sy, sz, y = 0) => kit.box({ x, y, z, sx, sy, sz, mat: M.roofGrey });
        wall(0, z0, 50, H, t); wall(0, z1, 50, H, t);
        for (const xw of [x0, x1]) {
          wall(xw, (z0 + dz0) / 2, t, H, dz0 - z0);
          wall(xw, (dz1 + z1) / 2, t, H, z1 - dz1);
          wall(xw, (dz0 + dz1) / 2, t, H - DH, dz1 - dz0, DH);
          kit.box({ x: xw + Math.sign(xw) * 0.3, y: DH, z: (dz0 + dz1) / 2, sx: 0.2, sy: 0.4, sz: 8.4, mat: M.yellowSteel, collide: false });
        }
        kit.box({ x: 0, y: H, z: -50, sx: 51, sy: 0.4, sz: 25, mat: M.roofGrey });
        for (let xb = -20; xb <= 20; xb += 8) kit.box({ x: xb, y: H - 0.8, z: -50, sx: 0.3, sy: 0.6, sz: 24, mat: M.steelDark });
        // racks along walls
        for (const zr of [-60, -40]) for (let xr = -20; xr <= 20; xr += 5) {
          kit.box({ x: xr, z: zr, sx: 4.4, sy: 5, sz: 1.6, mat: M.yellowSteel, cast: true });
          kit.box({ x: xr, y: 5, z: zr, sx: 4, sy: 1, sz: 1.4, mat: M.woodDark, collide: false });
        }
        // interior lights
        for (let xl = -15; xl <= 15; xl += 15) {
          kit.box({ x: xl, y: H - 1.4, z: -50, sx: 1.6, sy: 0.12, sz: 0.4, mat: M.lamp, collide: false, cast: false });
          const pl = new THREE.PointLight(0xfff2d8, 40, 22, 2); pl.position.set(xl, H - 2, -50); scene.add(pl);
        }
      }
      // container yard with alley at z≈30
      const cols = [0xb23a2a, 0x2a5fa8, 0x2f7d4a, 0xd27a1e, 0x7c8288, 0x6d3b8c, 0xc9b22c];
      const cmats = cols.map((c) => { const m = M.container(c); m.userData.tile = 3; return m; });
      for (let zr = -6; zr <= 70; zr += 3) {
        if ((zr > 25 && zr < 34) || (zr > 7 && zr < 15)) continue;
        for (let xr = 50; xr <= 92; xr += 13) {
          if (rng() < 0.12) continue;
          const stack = 1 + Math.floor(rng() * 3);
          for (let s = 0; s < stack; s++) {
            const m = cmats[Math.floor(rng() * cmats.length)];
            kit.box({ x: xr + (rng() - 0.5) * 0.3, y: s * 2.6, z: zr, sx: 12.2, sy: 2.59, sz: 2.44, yaw: (rng() - 0.5) * 0.02, mat: m });
          }
        }
      }
      for (let i = 0; i < 14; i++) {
        const x = -110 + rng() * 60, z = 90 + rng() * 40;
        kit.box({ x, z, sx: 6.1, sy: 2.59, sz: 2.44, yaw: rng() * 3, mat: cmats[i % cmats.length] });
      }
      // gantry crane over gate 7
      {
        const c = gates.gates[7].c, gy = h(c.x, c.z), Hc = 18;
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) kit.box({ x: c.x + sx * 11, z: c.z + sz * 4, sx: 0.8, sy: Hc, sz: 0.8, mat: M.yellowSteel });
          kit.box({ x: c.x + sx * 11, y: gy + 1, z: c.z, sx: 0.6, sy: 0.6, sz: 8.8, mat: M.yellowSteel, ground: false });
          kit.box({ x: c.x + sx * 11, y: gy + Hc - 2, z: c.z, sx: 0.6, sy: 0.6, sz: 8.8, mat: M.yellowSteel, ground: false });
        }
        for (const sz of [-1, 1]) kit.box({ x: c.x, y: gy + Hc, z: c.z + sz * 4, sx: 32, sy: 1.6, sz: 1.2, mat: M.yellowSteel, ground: false });
        kit.box({ x: c.x - 3, y: gy + Hc - 1.2, z: c.z, sx: 4, sy: 2.4, sz: 7, mat: M.steelDark, ground: false });
        kit.beam({ a: [c.x - 3, gy + 9, c.z], b: [c.x - 3, gy + Hc - 2.4, c.z], r: 0.04, mat: M.steelDark, collide: false });
        kit.box({ x: c.x - 3, y: gy + 8.2, z: c.z, sx: 1.2, sy: 0.8, sz: 0.6, mat: M.yellowSteel, ground: false });
      }
      // pipe rack (fly under) crossing gates 8 -> 0
      {
        const xr = -18;
        for (let z = 18; z <= 92; z += 8) for (const s of [-1, 1]) kit.box({ x: xr + s * 2, z, sx: 0.4, sy: 5, sz: 0.4, mat: M.steelDark });
        for (let z = 18; z <= 92; z += 8) kit.box({ x: xr, y: 5, z, sx: 4.6, sy: 0.4, sz: 0.4, mat: M.steelDark });
        for (let k = 0; k < 4; k++) kit.beam({ a: [xr - 1.5 + k, 5.5, 14], b: [xr - 1.5 + k, 5.5, 96], r: 0.22 + (k % 2) * 0.1, mat: k % 2 ? M.metal : M.yellowSteel, seg: 12 });
      }
      // tanks
      for (const [x, z, r] of [[-95, -75, 7], [-75, -95, 6], [-112, -45, 6.5]]) {
        kit.cyl({ x, z, r, h: 13, mat: M.white, seg: 32 });
        kit.cyl({ x, y: h(x, z) + 13, z, r, rTop: r * 0.3, h: 1.8, mat: M.white, ground: false, seg: 32 });
      }
      // light poles, barriers, pallets
      for (let i = 0; i < 26; i++) {
        const x = -120 + rng() * 250, z = -120 + rng() * 240;
        if (ctx.corr(x, z) < 6 || (x > 45 && x < 100 && z > -10 && z < 75) || (Math.abs(x) < 30 && z > -66 && z < -34)) continue;
        kit.cyl({ x, z, r: 0.15, rTop: 0.1, h: 14, mat: M.metal, seg: 8 });
        kit.box({ x, y: h(x, z) + 14, z, sx: 1.4, sy: 0.3, sz: 0.6, mat: M.lamp, ground: false, collide: false });
      }
      for (let i = 0; i < 40; i++) {
        const x = -100 + rng() * 220, z = -100 + rng() * 200;
        if (ctx.corr(x, z) < 5 || (x > 45 && x < 100 && z > -10 && z < 75) || (Math.abs(x) < 30 && z > -66 && z < -34)) continue;
        if (i % 2) kit.box({ x, z, sx: 3, sy: 0.8, sz: 0.5, yaw: rng() * 3, mat: M.concrete });
        else kit.box({ x, z, sx: 1.2, sy: 0.15 * (1 + Math.floor(rng() * 6)), sz: 1.0, yaw: rng() * 3, mat: M.woodDark });
      }
      ctx.forest('broad', 160, 170, 330, 12, (x, z) => x < 140);
      ctx.forest('pine', 900, 200, 450, 12, (x, z) => x < 140);
      ctx.forest('bush', 300, 150, 260, 5, (x, z) => x < 140);
      ctx.grass(9000, 220, (x, z) => (Math.abs(z) > 140 || x < -140) && x < 145);
    },
  },
  BEACH, RUINS, TRACK, DOWNTOWN, ALPINE, CANYON,
  RANGE_KILO, MOCK_TOWN, FOREST_LINE, DROP_ZONE, CONVOY_PASS, COASTAL,
  NIGHT_PINES, MISTWOOD, DUNE_SEA, SCORPION_GORGE, OASIS,
];

// ---------- builder ----------
export async function buildMap(index, renderer, quality, progress = () => {}) {
  const def = MAPS[index];
  const tick = async (msg) => { progress(msg); await new Promise((r) => setTimeout(r, 0)); };
  await tick('Loading textures…');
  await loadPhotoTextures();
  const scene = new THREE.Scene();
  const n = createNoise2D(def.seed);
  const rng = mulberry32(def.seed * 7 + 1);
  const heightAt = (x, z) => def.height(x, z, n);
  const cw = new CollisionWorld(6);
  cw.heightAt = heightAt;
  cw.water = def.water ?? -1e9;

  await tick('Computing track…');
  const corr = corridorField(def.circuits);

  await tick('Generating terrain…');
  const terrain = buildTerrain({
    heightAt, layers: def.layers, tile: def.tile, tint: def.groundTint,
    splatAt: (x, z, y, o) => def.splat(x, z, y, o, n, corr, heightAt),
  });
  scene.add(terrain);

  await tick('Lighting and sky…');
  const env = setupEnvironment(scene, renderer.r, { ...def.env, shadowSize: renderer.q.shadow });

  await tick('Placing gates…');
  const circuits = def.circuits.map((cd) => {
    const specs = cd.gates.map((g) => (g.onPlatform ? { ...g, y: heightAt(g.x, g.z) + g.onPlatform + 0.05, noLegs: true } : g.dock ? { ...g, y: -0.8 + 0.3 } : g));
    const gates = buildGates(scene, cw, specs, heightAt, { color: cd.color, ring: cd.start === 'ring' });
    return { ...cd, ...gates, def: cd };
  });
  const gates = circuits[0];
  const keep = [[def.spawn.x, def.spawn.z]];
  for (const c of circuits) { addStartMarker(scene, cw, c, heightAt); keep.push([c.spawn.pos.x, c.spawn.pos.z]); }

  await tick('Building scenery…');
  const M = makeMaterials();
  const kit = new Kit(scene, cw, heightAt);
  const types = treeTypes();
  const scatters = {};
  const scatter = (type) => (scatters[type] ??= new Scatter(scene, types[type]));
  const pending = [];
  const ctx = {
    scene, kit, M, h: heightAt, gates, circuits, rng, cw, n, corr, q: renderer.q, updaters: [], def, keep,
    // trees are queued and planted after the freestyle spots, which clear their own footprint
    tree(type, x, z, s = 1) {
      const yaw = rng() * Math.PI * 2;
      const tint = type === 'grass' || type === 'pine' || type === 'palm' || type === 'dead' ? null : new THREE.Color().setHSL(0.22 + rng() * 0.08, 0.25 + rng() * 0.2, 0.42 + rng() * 0.2);
      pending.push([type, x, z, s, yaw, tint]);
    },
    plant(type, x, z, s, yaw, tint) {
      const y = heightAt(x, z);
      if (type === 'grass') { scatter(type).add(x, y, z, s, yaw); return; }
      scatter(type).add(x, y - (type === 'rock' ? 0.3 * s : 0.05), z, s, yaw, tint);
      if (Math.hypot(x, z) > 280) return;
      if (type === 'pine') {
        cw.addCapsule(x, y, z, x, y + 13 * s, z, 0.3 * s);
        cw.addCapsule(x, y + 4 * s, z, x, y + 9 * s, z, 1.25 * s);
      } else if (type === 'broad') {
        cw.addCapsule(x, y, z, x, y + 5.5 * s, z, 0.35 * s);
        cw.addSphere(x, y + 7.3 * s, z, 2.7 * s);
      } else if (type === 'rock') {
        cw.addSphere(x, y - 0.1 * s, z, 0.75 * s);
      } else if (type === 'palm') {
        const c = Math.cos(yaw), sn = Math.sin(yaw);
        cw.addCapsule(x, y, z, x + 1.3 * s * c, y + 6 * s, z - 1.3 * s * sn, 0.3 * s);
        cw.addCapsule(x + 1.3 * s * c, y + 6 * s, z - 1.3 * s * sn, x + 2.4 * s * c, y + 8.6 * s, z - 2.4 * s * sn, 0.3 * s);
        cw.addSphere(x + 2.4 * s * c, y + 8.4 * s, z - 2.4 * s * sn, 1.6 * s);
      } else if (type === 'dead') {
        cw.addCapsule(x, y, z, x, y + 6.5 * s, z, 0.35 * s);
        cw.addSphere(x, y + 5 * s, z, 1.8 * s);
      }
    },
    forest(type, count, rMin, rMax, minCorr, accept) {
      const c = Math.round(count * (type === 'bush' || type === 'rock' || type === 'palm' || type === 'dead' ? 1 : renderer.q.trees));
      let placed = 0, tries = 0;
      while (placed < c && tries < c * 6) {
        tries++;
        const a = rng() * Math.PI * 2, r = Math.sqrt(rMin * rMin + rng() * (rMax * rMax - rMin * rMin));
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (corr(x, z) < minCorr) continue;
        if (keep.some(([kx, kz]) => (x - kx) ** 2 + (z - kz) ** 2 < 144)) continue;
        if (accept && !accept(x, z)) continue;
        if (cw.water > -1e8 && heightAt(x, z) < cw.water + 0.2 && type !== 'rock') continue;
        if (type !== 'bush' && type !== 'rock' && slopeAt(heightAt, x, z) > 0.9) continue;
        const s = type === 'pine' ? 0.7 + rng() * 0.7 : type === 'palm' || type === 'dead' ? 0.8 + rng() * 0.45 : type === 'broad' ? 0.75 + rng() * 0.55 : type === 'rock' ? 0.4 + rng() * 1.4 : 0.6 + rng() * 0.8;
        this.tree(type, x, z, s);
        placed++;
      }
    },
    grass() {},
    grassScatter(count, radius, accept) {
      const c = Math.round(count * renderer.q.grass);
      const sc = scatter('grass');
      let placed = 0, tries = 0;
      while (placed < c && tries < c * 4) {
        tries++;
        const r = radius * Math.pow(rng(), 0.7), a = rng() * Math.PI * 2;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (accept && !accept(x, z)) continue;
        const y = heightAt(x, z);
        const hue = 0.2 + rng() * 0.06;
        sc.add(x, y, z, 0.8 + rng() * 0.9, rng() * 6, new THREE.Color().setHSL(hue, 0.45, 0.26 + rng() * 0.12));
        placed++;
      }
    },
  };
  makeStuntAdder(ctx);
  def.build(ctx);
  await tick('Building freestyle spots…');
  const spots = addFreestyle(ctx, def.freestyle || DEFAULT_FREESTYLE);
  for (const [type, x, z, s, yaw, tint] of pending) {
    if (spots.some((p) => { const dx = x - p.x, dz = z - p.z, c = Math.cos(p.yaw), sn = Math.sin(p.yaw); return Math.abs(dx * c - dz * sn) < p.hx + 5 && Math.abs(dx * sn + dz * c) < p.hz + 5; })) continue;
    ctx.plant(type, x, z, s, yaw, tint);
  }
  if (def.extras) await def.extras(ctx, tick);
  await tick('Optimizing geometry…');
  kit.finalize();
  for (const s of Object.values(scatters)) s.build();

  await tick('Growing grass…');
  const grassLayer = def.grassLayer ?? 0;
  const so = [1, 0, 0];
  const grass = createGrassField({
    heightAt,
    maskAt: (x, z, y) => {
      if (cw.water > -1e8 && y < cw.water + 0.15) return 0;
      if (def.noGrass && def.noGrass(x, z)) return 0;
      so[0] = 1; so[1] = 0; so[2] = 0;
      def.splat(x, z, y, so, n, corr, heightAt);
      const w = so[grassLayer];
      return w < 0.25 ? 0 : Math.min(1, (w - 0.25) / 0.5);
    },
    count: Math.round(42000 * renderer.q.grass),
    radius: renderer.q.grass > 1.2 ? 38 : 30,
    tint: def.grassTint || '#6a8a34',
  });
  scene.add(grass);

  // freestyle spawn pad
  const sp = new THREE.Vector3(def.spawn.x, heightAt(def.spawn.x, def.spawn.z), def.spawn.z);
  makePad(scene, cw, sp, def.spawn.yaw, '#e9edf1');
  const spawn = { pos: new THREE.Vector3(sp.x, sp.y + 0.07, sp.z), yaw: def.spawn.yaw };

  return {
    def, scene, cw, gates, circuits, env, spawn, heightAt, terrain, traffic: ctx.traffic, freestyle: ctx.freestyle, stunts: ctx.stunts,
    update(t, cam) {
      wind.value = t;
      for (const u of ctx.updaters) u(t, cam);
      if (cam) { grass.update(cam, t); env.update(cam, t); }
    },
    dispose() {
      env.dispose();
      scene.traverse((o) => {
        if (o.isMesh || o.isInstancedMesh) {
          if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose?.();
        }
      });
    },
  };
}

function makePad(scene, cw, p, yaw, color) {
  const g = new THREE.Group();
  g.position.copy(p); g.rotation.y = yaw;
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.06, 1.8), new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.75 }));
  base.position.y = 0.03; base.receiveShadow = true; base.castShadow = true;
  g.add(base);
  const glow = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: new THREE.Color(color), emissiveIntensity: 1.6 });
  for (const [sx, sz, x, z] of [[1.8, 0.06, 0, 0.87], [1.8, 0.06, 0, -0.87], [0.06, 1.8, 0.87, 0], [0.06, 1.8, -0.87, 0]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.065, sz), glow);
    b.position.set(x, 0.033, z); g.add(b);
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.025, 6, 40), glow);
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.065; g.add(ring);
  scene.add(g);
  cw.addBox(p.x, p.y + 0.03, p.z, 0.9, 0.03, 0.9, yaw);
  return g;
}

function labelSprite(text, color) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(10,12,15,0.75)'; g.beginPath(); g.roundRect(8, 16, 496, 96, 20); g.fill();
  g.fillStyle = color; g.fillRect(8, 16, 12, 96);
  g.fillStyle = '#fff'; g.font = 'italic 800 46px system-ui, sans-serif'; g.textBaseline = 'middle';
  g.fillText(text.toUpperCase(), 40, 66);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, fog: false, depthWrite: false }));
  s.scale.set(6, 1.5, 1);
  return s;
}

function addStartMarker(scene, cw, c, heightAt) {
  const g0 = c.gates[0];
  let base;
  if (c.start === 'pad') {
    const p = g0.c.clone().addScaledVector(g0.n, -12);
    p.y = Math.max(heightAt(p.x, p.z), cw.water);
    makePad(scene, cw, p, g0.yaw, c.color);
    c.pad = p.clone(); c.pad.y += 0.06;
    c.spawn = { pos: c.pad.clone().add(new THREE.Vector3(0, 0.01, 0)), yaw: g0.yaw };
    base = p.clone();
  } else {
    const p = g0.c.clone().addScaledVector(g0.n, -10);
    p.y = Math.max(heightAt(p.x, p.z), cw.water);
    c.spawn = { pos: p, yaw: g0.yaw };
    base = g0.c.clone(); base.y += g0.R;
  }
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.8, 0.8, 90, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(c.color).multiplyScalar(0.6), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
  );
  beam.position.set(base.x, base.y + 45, base.z);
  const label = labelSprite(c.name, c.color);
  label.position.set(base.x, base.y + (c.start === 'pad' ? 3.2 : 1.6), base.z);
  scene.add(beam, label);
  c.markers = [beam, label];
}

export { clamp };
