// Red Rock Canyon: a winding river canyon cut into a desert plateau. An old dam with tunnels to fly
// through, a steel railway trestle with a moving freight train, hoodoos and arches, cacti and a
// ghost town on the rim.
import * as THREE from 'three';
import { fbm, ridged, smoothstep } from '../../core/noise.js';
import { Tex } from '../../core/textures.js';
import { slopeAt, waterMesh } from '../mapUtil.js';
import { Train } from '../cars.js';

const cx = (z) => 38 * Math.sin(z * 0.011) + 16 * Math.sin(z * 0.029 + 1.3);
const FLOOR = 0, RIM = 40, WATER = 0.7;
const DAM_Z = -70, BRIDGE_Z = 72;
const terrace = (t) => { const k = t * 5, f = k - Math.floor(k); return (Math.floor(k) + smoothstep(0.55, 0.95, f)) / 5; };

export const CANYON = {
  id: 'canyon',
  name: 'Red Rock Canyon',
  desc: 'Desert canyon with a river: an old dam with tunnels, a railway trestle with a freight train, hoodoos, arches and a ghost town.',
  color: '#e07a3f',
  seed: 151,
  water: WATER,
  env: { wind: 'gusty', windDir: 20, elevation: 30, azimuth: 250, turbidity: 3.5, rayleigh: 1.3, fog: 0xe8d3bd, fogDensity: 0.0014, sunIntensity: 3.6, exposure: 0.72 },
  spawn: { x: cx(150), z: 150, yaw: 0 },
  grassLayer: 2,
  grassTint: '#9a8a4a',
  groundTint: [1.95, 0.68, 0.42],
  cover: { pos: [cx(-10) + 18, 26, -10], look: [cx(-70), 14, -70], fov: 64 },
  freestyle: [{ type: 'watertower', at: [150, 120] }, { type: 'turbine', rMin: 120, rMax: 210 }, { type: 'pylons', rMin: 110, rMax: 200 }, { type: 'mast', rMin: 90, rMax: 180 }, { type: 'balloon', alt: 75, colors: ['#e07a3f', '#3d405b', '#f2cc8f'] }],
  freestyleAvoid: (x, z) => Math.abs(x - cx(z)) < 46 || Math.abs(z - BRIDGE_Z) < 10,
  circuits: [
    { id: 'river', name: 'River Run', color: '#21d4fd', start: 'ring', laps: 2, gates: [
      { x: cx(130), z: 130, alt: 1.5 }, { x: cx(BRIDGE_Z), z: BRIDGE_Z + 6, alt: 2 }, { x: cx(20), z: 20, alt: 2 }, { x: cx(-30), z: -30, alt: 2 },
      { x: cx(DAM_Z), z: DAM_Z, alt: 0.6, w: 3.6, h: 3.4 }, { x: cx(-120), z: -120, alt: 2 }, { x: cx(-165) + 30, z: -165, alt: 1, y: RIM + 2 },
      { x: cx(-40) + 70, z: -40, y: RIM + 6 }, { x: cx(60) + 62, z: 60, y: RIM + 3 }, { x: cx(140) + 40, z: 140, y: RIM + 2 },
    ] },
    { id: 'mesa', name: 'Mesa Hop', color: '#ff8a1f', start: 'pad', laps: 1, gates: [
      { x: -120, z: 120, alt: 1 }, { x: -150, z: 40, alt: 2 }, { x: -118, z: -38, alt: 2.5 }, { x: cx(-20) - 10, z: -20, alt: 14, noLegs: true },
      { x: cx(BRIDGE_Z), z: BRIDGE_Z, alt: 26, noLegs: true }, { x: 110, z: 40, alt: 2 }, { x: 140, z: -60, alt: 3 }, { x: 60, z: -150, alt: 2 },
    ] },
  ],
  height(x, z, n) {
    const d = Math.abs(x - cx(z)) + fbm(n, x * 0.03, z * 0.03, 2) * 4;
    const wall = smoothstep(13, 34, d);
    let h = FLOOR - 0.6 + 0.6 * smoothstep(6, 13, d) + (RIM - FLOOR) * terrace(wall);
    // plateau undulation + mesas and buttes
    const far = smoothstep(40, 70, d);
    h += far * (fbm(n, x * 0.008, z * 0.008, 3) * 6 + smoothstep(0.42, 0.62, fbm(n, x * 0.006 + 3, z * 0.006, 3)) * 34);
    // flatten the rim where the railway crosses
    const rb = 1 - smoothstep(6, 14, Math.abs(z - BRIDGE_Z));
    h = h * (1 - rb * far) + (RIM + 1) * rb * far;
    const r = Math.hypot(x, z);
    h += smoothstep(260, 460, r) * (30 + 120 * ridged(n, x * 0.003, z * 0.003, 4));
    return h;
  },
  layers: [Tex.rock, Tex.sand, Tex.dirt],
  tile: [0.08, 0.22, 0.3],
  splat(x, z, y, o, n, corr, h) {
    const sl = slopeAt(h, x, z);
    const d = Math.abs(x - cx(z));
    const rock = Math.max(smoothstep(0.45, 0.8, sl), d > 12 && d < 36 ? 0.75 : 0);
    const dirt = (1 - rock) * smoothstep(0.2, 0.55, n(x * 0.02, z * 0.02)) * 0.6;
    o[0] = rock; o[1] = (1 - rock) * (1 - dirt); o[2] = dirt;
  },
  build(ctx) {
    const { kit, M, h, rng, cw, scene } = ctx;
    const adobe = new THREE.MeshStandardMaterial({ color: 0xc89b72, roughness: 0.95, map: Tex.concrete().map }); adobe.userData.tile = 4;
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x4d7a3a, roughness: 0.85 });
    const redRock = new THREE.MeshStandardMaterial({ map: Tex.rock().map, normalMap: Tex.rock().normalMap, color: 0xc9744a, roughness: 0.95 }); redRock.userData.tile = 4;

    const river = waterMesh(WATER, 800, 0, 0, 0x2d5a4f, 0.86);
    scene.add(river); ctx.updaters.push(river.userData.update);

    // ---- dam across the canyon with three tunnels through it ----
    {
      const x0 = cx(DAM_Z), z = DAM_Z, T = 7, top = RIM - 2;
      const spans = [];
      let a = x0 - 40;
      for (const tx of [-12, 0, 12]) { spans.push([a, x0 + tx - 2.4]); a = x0 + tx + 2.4; }
      spans.push([a, x0 + 40]);
      for (const [p, q] of spans) kit.box({ x: (p + q) / 2, y: FLOOR - 4, z, sx: q - p, sy: top + 4, sz: T, mat: M.concrete, ground: false, ...{ y: (FLOOR - 4 + top) / 2 } });
      for (const tx of [-12, 0, 12]) kit.box({ x: x0 + tx, y: 0, z, sx: 4.8, sy: top - 4.6, sz: T, mat: M.concrete, ground: false, ...{ y: 4.6 + (top - 4.6) / 2 } });
      // spillway notch, walkway and railings, tower
      kit.box({ x: x0, y: 0, z: z + T / 2 + 1.2, sx: 80, sy: 0.4, sz: 2.4, mat: M.concrete, ground: false, ...{ y: top - 0.2 } });
      for (const sd of [-1, 1]) kit.box({ x: x0, y: 0, z: z + sd * (T / 2 + (sd > 0 ? 2.3 : 0)), sx: 80, sy: 1, sz: 0.12, mat: M.metal, ground: false, collide: false, ...{ y: top + 0.5 } });
      kit.box({ x: x0 + 22, y: 0, z: z - T / 2 - 3, sx: 6, sy: 10, sz: 6, mat: M.concrete, ground: false, ...{ y: top + 5 } });
      ctx.addStunts([-12, 0, 12].map((tx) => ({ name: 'Dam Tunnel', pts: 350, c: [tx, 2.3, 0], axis: 'z', w: 4.4, h: 4.2 })), x0, z, 0, FLOOR);
      ctx.addStunts([{ name: 'Dam Face Dive', pts: 400, c: [0, top - 12, -T / 2 - 4], axis: 'y', w: 70, h: 6 }], x0, z, 0, 0);
    }

    // ---- steel railway trestle across the canyon ----
    const deckY = RIM + 1.2;
    {
      const x0 = cx(BRIDGE_Z), z = BRIDGE_Z, half = 46;
      for (let x = x0 - half; x <= x0 + half; x += 4) kit.box({ x, y: 0, z, sx: 4.05, sy: 0.6, sz: 4.4, mat: M.woodDark, ground: false, ...{ y: deckY - 0.3 } });
      for (const sd of [-1, 1]) kit.box({ x: x0, y: 0, z: z + sd * 0.75, sx: half * 2 + 30, sy: 0.15, sz: 0.12, mat: M.metal, ground: false, collide: false, ...{ y: deckY + 0.08 } });
      for (let x = x0 - half + 6; x <= x0 + half - 6; x += 12) {
        const gy = Math.min(h(x, z - 3), h(x, z + 3));
        if (deckY - gy < 3) continue;
        for (const sd of [-1, 1]) kit.beam({ a: [x, gy - 1, z + sd * 3.6], b: [x, deckY - 0.6, z + sd * 1.8], r: 0.3, mat: M.steelDark });
        for (let y = gy + 6; y < deckY - 2; y += 7) {
          const w = 1.8 + 1.8 * ((deckY - y) / (deckY - gy));
          kit.beam({ a: [x, y, z - w], b: [x, y, z + w], r: 0.12, mat: M.steelDark });
          kit.beam({ a: [x, y, z - w], b: [x, Math.min(deckY - 1, y + 7), z + w * 0.8], r: 0.08, mat: M.steelDark });
        }
      }
      // truss sides
      for (const sd of [-1, 1]) for (let x = x0 - half; x < x0 + half; x += 6) {
        kit.beam({ a: [x, deckY, z + sd * 2], b: [x + 6, deckY, z + sd * 2], r: 0.12, mat: M.steelDark });
        kit.beam({ a: [x, deckY + 3.5, z + sd * 2], b: [x + 6, deckY + 3.5, z + sd * 2], r: 0.12, mat: M.steelDark });
        kit.beam({ a: [x, deckY, z + sd * 2], b: [x + 6, deckY + 3.5, z + sd * 2], r: 0.08, mat: M.steelDark });
        kit.beam({ a: [x, deckY, z + sd * 2], b: [x, deckY + 3.5, z + sd * 2], r: 0.08, mat: M.steelDark });
      }
      ctx.addStunts([{ name: 'Trestle Gap', pts: 300, c: [6, deckY - 10, 0], axis: 'z', w: 10, h: 16 }], x0, z, 0, 0);
    }

    // ---- natural arch and hoodoo fields ----
    const blob = (x, y, z, r, sy = 1) => {
      const g = new THREE.IcosahedronGeometry(r, 1);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = 0.8 + rng() * 0.35; p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * sy, p.getZ(i) * k); }
      g.computeVertexNormals();
      kit.mesh(g, redRock, new THREE.Matrix4().makeTranslation(x, y, z));
      cw.addSphere(x, y, z, r * 0.85 * Math.min(1, sy + 0.2));
    };
    {
      const ax = 150, az = -20, ay = h(ax, az);
      for (let i = 0; i <= 12; i++) {
        const a = (i / 12) * Math.PI;
        blob(ax + Math.cos(a) * 11, ay + Math.sin(a) * 13, az, 3.4 + (i % 3) * 0.4);
      }
      ctx.addStunts([{ name: 'Desert Arch', pts: 350, c: [0, 5, 0], axis: 'z', w: 14, h: 9 }], ax, az, 0, ay);
    }
    const hoodoos = [];
    for (let i = 0; i < 26; i++) {
      const a = rng() * 6.28, r = 70 + rng() * 120;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(x - cx(z)) < 50 || Math.abs(z - BRIDGE_Z) < 16) continue;
      const y = h(x, z), H = 10 + rng() * 16;
      kit.cyl({ x, y: -1, z, r: 2.4, rTop: 1.5, h: H * 0.55, mat: redRock, seg: 8 });
      kit.cyl({ x, y: H * 0.55 - 1, z, r: 1.5, rTop: 1.0, h: H * 0.35, mat: redRock, seg: 8 });
      blob(x, y + H * 0.9, z, 2.4, 0.55);
      hoodoos.push([x, z]);
    }

    // ---- ghost town on the east rim ----
    const town = (x, z, yaw, w, d, H, front) => {
      const gy = Math.min(h(x - w / 2, z - d / 2), h(x + w / 2, z + d / 2)) - 0.1;
      kit.box({ x, y: 0, z, sx: w, sy: H, sz: d, yaw, mat: M.wood, ground: false, ...{ y: gy + H / 2 } });
      if (front) { const c = Math.cos(yaw), s = Math.sin(yaw); kit.box({ x: x + (d / 2 + 0.1) * s, y: 0, z: z + (d / 2 + 0.1) * c, sx: w + 0.6, sy: H + 2.4, sz: 0.25, yaw, mat: M.woodDark, ground: false, ...{ y: gy + (H + 2.4) / 2 } });
        kit.box({ x: x + (d / 2 + 1.5) * s, y: 0, z: z + (d / 2 + 1.5) * c, sx: w, sy: 0.15, sz: 2.8, yaw, mat: M.wood, ground: false, ...{ y: gy + 3 } }); }
      kit.box({ x, y: 0, z, sx: w + 0.4, sy: 0.2, sz: d + 0.4, yaw, mat: M.roofGrey, ground: false, ...{ y: gy + H + 0.1 } });
    };
    const TX = 132, TZ = 112;
    for (let i = 0; i < 5; i++) { town(TX - 8, TZ - 24 + i * 11, Math.PI / 2, 9, 8, 4.5 + (i % 2) * 2, true); town(TX + 10, TZ - 24 + i * 11, -Math.PI / 2, 9, 8, 4 + (i % 3), true); }
    // gas station with canopy
    { const x = 104, z = 150, gy = h(x, z);
      for (const [a, b] of [[-5, -3], [5, -3], [-5, 3], [5, 3]]) kit.cyl({ x: x + a, z: z + b, r: 0.2, h: 5, mat: M.white });
      kit.box({ x, y: 0, z, sx: 13, sy: 0.6, sz: 9, mat: M.container(0xd8202a), ground: false, ...{ y: gy + 5.3 } });
      kit.box({ x: x + 14, z, sx: 8, sy: 4, sz: 7, mat: adobe });
      for (const a of [-2.5, 2.5]) kit.box({ x: x + a, z, sx: 0.8, sy: 1.8, sz: 0.6, mat: M.white });
      ctx.addStunts([{ name: 'Gas Station Skim', pts: 200, c: [0, 3.3, 0], axis: 'x', w: 8, h: 3 }], x, z, 0, gy);
    }
    // windmill-pump towers and cacti
    for (let i = 0; i < 160; i++) {
      const a = rng() * 6.28, r = 30 + rng() * 200;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (Math.abs(x - cx(z)) < 40 || slopeAt(h, x, z) > 0.35 || Math.abs(z - BRIDGE_Z) < 8) continue;
      if (Math.abs(x - TX) < 18 && Math.abs(z - TZ) < 32) continue;
      const H = 2.5 + rng() * 3.5;
      kit.cyl({ x, z, r: 0.32, h: H, mat: cactusMat, seg: 8 });
      const y = h(x, z);
      for (const sd of [-1, 1]) if (rng() < 0.7) {
        const ay = y + H * (0.35 + rng() * 0.3), L = 0.8 + rng() * 0.6, ux = sd * L;
        kit.beam({ a: [x, ay, z], b: [x + ux, ay, z], r: 0.22, mat: cactusMat, collide: false });
        kit.beam({ a: [x + ux, ay, z], b: [x + ux, ay + 0.9 + rng(), z], r: 0.22, mat: cactusMat, collide: false });
      }
    }
    ctx.forest('rock', 220, 20, 320, 4);
    ctx.forest('bush', 260, 20, 260, 4, (x, z) => Math.abs(x - cx(z)) > 12);
    ctx.forest('dead', 40, 40, 260, 6, (x, z) => Math.abs(x - cx(z)) > 40);
    ctx.grassScatter(2500, 220, (x, z) => Math.abs(x - cx(z)) > 40);
    void hoodoos;
  },
  async extras(ctx, tick) {
    await tick('Loading the freight train…');
    const z = BRIDGE_Z, y = RIM + 1.25;
    const pts = [];
    for (let x = -230; x <= 230; x += 10) pts.push(new THREE.Vector3(x, Math.max(y, ctx.h(x, z) + 0.3), z));
    const curve = new THREE.CatmullRomCurve3(pts, false);
    const train = new Train(ctx.scene, ctx.cw, curve, { cars: 6, len: 13, speed: 11, w: 3.1, hgt: 3.8, color: 0x5b3a29, stripe: 0xe0a400, closed: false });
    let last = null;
    ctx.updaters.push((t) => { const dt = last === null ? 0 : t - last; last = t; if (dt > 0) train.update(dt); });
  },
};
