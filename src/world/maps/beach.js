// Coral Bay: sandy beach, dunes with palms, a long pier you can fly under, a rock arch on the headland.
import * as THREE from 'three';
import { fbm, ridged, smoothstep } from '../../core/noise.js';
import { Tex } from '../../core/textures.js';
import { slopeAt, waterMesh } from '../mapUtil.js';

const shoreX = (z, n) => 30 + 12 * Math.sin(z * 0.012) + n(z * 0.01, 3.3) * 6;
const DECK = 3.0; // pier deck centre height

const paint = (hex, rough = 0.8) => { const m = new THREE.MeshStandardMaterial({ map: Tex.planks().map, normalMap: Tex.planks().normalMap, color: hex, roughness: rough }); m.userData.tile = 2; return m; };

export const BEACH = {
  id: 'beach',
  freestyle: [{ type: 'bando' }, { type: 'skatepark' }, { type: 'mast' }, { type: 'billboard', ad: ['CORAL BAY', 'SURF · SUN · FPV'], adBg: ['#0a7d8c', '#f4b860'] }, { type: 'crane' }, { type: 'turbine' }, { type: 'balloon', colors: ['#00b4d8', '#f4b860', '#ffffff', '#ef476f'] }, { type: 'watertower' }],
  name: 'Coral Bay',
  desc: 'Sunny beach with a long wooden pier, palm-covered dunes, beach huts and a rock arch on the headland.',
  color: '#f2c14e',
  seed: 53,
  water: 0,
  env: { wind: 'gusty', windDir: -90, elevation: 34, azimuth: 235, turbidity: 2.2, rayleigh: 2.2, fog: 0xc6dbe8, fogDensity: 0.0009, sunIntensity: 3.5, exposure: 0.75 },
  spawn: { x: -12, z: 12, yaw: -Math.PI / 2 },
  grassLayer: 1,
  grassTint: '#8c9a4a',
  cover: { pos: [128, 16, 62], look: [10, 2, -16] },
  circuits: [
    { id: 'pier', name: 'Pier Run', color: '#21d4fd', start: 'ring', laps: 2, gates: [
      { x: -4, z: 46 }, { x: 12, z: -34 }, { x: 62, z: -32, y: 1.2 }, { x: 70, z: 0, y: 0.25, noLegs: true, w: 2.6, h: 2.0 },
      { x: 76, z: 36, y: 1.2 }, { x: 36, z: 78, y: 0.8 }, { x: -34, z: 70, alt: 0.8 },
    ] },
    { id: 'arch', name: 'Cliff Arch', color: '#ff8a1f', start: 'pad', laps: 1, gates: [
      { x: -10, z: -60 }, { x: 30, z: -110, y: 1.2 }, { x: 64, z: -136, y: 1.6, noLegs: true, w: 3, h: 2.6 },
      { x: 112, z: -128, y: 3 }, { x: 128, z: -40, y: 2 }, { x: 118, z: 0, y: DECK + 0.2, noLegs: true }, { x: 70, z: 86, y: 2 },
      { x: -70, z: 30, alt: 2 },
    ] },
  ],
  height(x, z, n) {
    const sx = shoreX(z, n), d = x - sx, r = Math.hypot(x, z);
    let h;
    if (d > 0) h = -d * 0.05 - smoothstep(0, 90, d) * 5;
    else {
      const dd = -d;
      h = dd * 0.035 + smoothstep(40, 85, dd) * (1.5 + (fbm(n, x * 0.025, z * 0.025, 3) * 0.5 + 0.5) * 4.5);
      h += smoothstep(110, 160, dd) * (1 + fbm(n, x * 0.01, z * 0.01, 3) * 3);
      h += smoothstep(240, 480, r) * (18 + 75 * ridged(n, x * 0.0025, z * 0.0025, 4));
    }
    // headland in the south
    const head = smoothstep(110, 170, -z) * (1 - smoothstep(sx + 5, sx + 35, x));
    h = Math.max(h, h * (1 - head) + head * (8 + 26 * ridged(n, x * 0.012, z * 0.012, 4)));
    return h;
  },
  layers: [Tex.sand, Tex.grass, Tex.rock],
  tile: [0.22, 0.3, 0.12],
  splat(x, z, y, o, n, corr, h) {
    const d = x - shoreX(z, n);
    const grass = smoothstep(45, 85, -d + n(x * 0.05, z * 0.05) * 22) * smoothstep(1.0, 1.8, y);
    const rock = Math.max(smoothstep(0.5, 0.85, slopeAt(h, x, z)), smoothstep(3, 9, y) * smoothstep(110, 150, -z));
    o[0] = (1 - grass) * (1 - rock); o[1] = grass * (1 - rock); o[2] = rock;
  },
  build(ctx) {
    const { kit, M, h, rng, cw, scene, n } = ctx;
    const sea = waterMesh(0, 1600, 500, 0, 0x0c5866, 0.88);
    scene.add(sea); ctx.updaters.push(sea.userData.update);
    const sx0 = shoreX(0, n);

    // --- pier: deck at y=DECK from the dunes out to a T-head ---
    const x0 = sx0 - 8, x1 = 112, W = 5.6;
    kit.box({ x: (x0 + x1) / 2, y: DECK, z: 0, sx: x1 - x0, sy: 0.25, sz: W, mat: M.wood, ground: false });
    kit.box({ x: x1 + 6, y: DECK, z: 0, sx: 12, sy: 0.25, sz: 16, mat: M.wood, ground: false });
    for (let x0p = x0 + 2; x0p <= x1 + 11; x0p += 5.5) {
      const x = Math.abs(x0p - 70) < 2 ? 70 + Math.sign(x0p - 70 || 1) * 2 : x0p; // keep the under-pier gate clear
      const half = x > x1 ? 7.6 : W / 2 - 0.15;
      for (const s of [-1, 1]) {
        const gy = Math.min(0, h(x, s * half)) - 4;
        kit.cyl({ x, y: gy, z: s * half, r: 0.2, h: DECK - gy, mat: M.woodDark, ground: false, seg: 8 });
        kit.box({ x, y: DECK + 0.6, z: s * half, sx: 0.12, sy: 1.0, sz: 0.12, mat: M.woodDark, ground: false, collide: false });
      }
    }
    for (const s of [-1, 1]) kit.box({ x: (x0 + x1) / 2, y: DECK + 1.05, z: s * (W / 2 - 0.15), sx: x1 - x0, sy: 0.08, sz: 0.1, mat: M.woodDark, ground: false });
    // stairs down to the sand + kiosk on the T-head
    for (let k = 0; k < 6; k++) kit.box({ x: x0 - 1 - k * 0.6, y: DECK - 0.45 - k * 0.45, z: 0, sx: 0.6, sy: 0.12, sz: 2.4, mat: M.wood, ground: false });
    kit.box({ x: x1 + 9, y: DECK + 0.12, z: 5, sx: 4, sy: 2.6, sz: 3.4, mat: paint(0x2f9ad6), ground: false });
    kit.box({ x: x1 + 9, y: DECK + 2.9, z: 5, sx: 4.8, sy: 0.2, sz: 4.2, mat: M.white, ground: false });

    // --- rock arch on the headland (sea stack) ---
    {
      const ax = 64, az = -136, base = h(ax, az);
      const rockM = M.rock;
      const blob = (x, y, z, sx, sy, sz, seed) => {
        const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
          const k = 1 + 0.18 * Math.sin(vx * 3.1 + seed) * Math.cos(vz * 2.7 + seed * 1.7) + 0.1 * Math.sin(vy * 5.3 + seed * 3.1) + n(vx * 2 + seed, vz * 2) * 0.08;
          p.setXYZ(i, vx * k * sx, vy * k * sy, vz * k * sz);
        }
        g.computeVertexNormals();
        kit.mesh(g, rockM, new THREE.Matrix4().makeTranslation(x, y, z));
        cw.addSphere(x, y, z, Math.min(sx, sy, sz) * 0.95);
      };
      let sd = 1;
      for (const s of [-1, 1]) {
        for (let k = 0; k < 5; k++) blob(ax + s * 0.3 + (rng() - 0.5) * 0.6, -2 + k * 2.4, az + s * (4.6 + k * 0.15), 2.6 - k * 0.12, 1.9, 2.2 - k * 0.1, sd++);
      }
      for (let k = 0; k <= 6; k++) {
        const a = Math.PI * (k / 6);
        blob(ax + (rng() - 0.5) * 0.5, 9.6 + Math.sin(a) * 2.6, az + Math.cos(a) * 4.8, 2.4, 1.8, 1.7, sd++);
      }
      for (let k = 0; k < 14; k++) { const sd = k % 2 ? 1 : -1; ctx.tree('rock', ax + (rng() - 0.5) * 18, az + sd * (8 + rng() * 12), 1.2 + rng() * 2.2); }
    }

    // --- lifeguard towers ---
    for (const [x, z] of [[sx0 - 14, -70], [sx0 - 6, 95]]) {
      const gy = h(x, z);
      for (const a of [-1, 1]) for (const b of [-1, 1]) kit.beam({ a: [x + a * 1.1, gy, z + b * 1.1], b: [x + a * 0.8, gy + 3, z + b * 0.8], r: 0.08, mat: M.white });
      kit.box({ x, y: gy + 3, z, sx: 2.4, sy: 0.15, sz: 2.4, mat: M.white, ground: false });
      kit.box({ x, y: gy + 3.15, z, sx: 2.2, sy: 1.5, sz: 2.2, mat: paint(0xd9342b, 0.6), ground: false });
      kit.box({ x, y: gy + 4.7, z, sx: 2.8, sy: 0.15, sz: 2.8, mat: M.white, ground: false });
      for (let k = 0; k < 6; k++) kit.box({ x: x - 1.6 - k * 0.5, y: gy + 2.7 - k * 0.5, z, sx: 0.5, sy: 0.08, sz: 0.9, mat: M.wood, ground: false, collide: false });
    }

    // --- beach huts in a row ---
    const hutCols = [0xf4f1e8, 0x3aa7d8, 0xf2c14e, 0xe86a5a, 0x77c18b, 0xf4f1e8, 0x9a7fd1];
    for (let i = 0; i < 12; i++) {
      const z = -48 + i * 7.5, x = shoreX(z, n) - 52 + Math.sin(i) * 1.5;
      if (ctx.corr(x, z) < 5) continue;
      const gy = h(x, z), yaw = -Math.PI / 2;
      kit.box({ x, z, sx: 3.2, sy: 2.6, sz: 3.6, yaw, mat: paint(hutCols[i % hutCols.length]) });
      kit.boxR({ x: x - 0.0, y: gy + 3.05, z: z - 0.85, sx: 3.9, sy: 0.12, sz: 2.2, rx: -0.42, ry: 0, mat: M.roofRed });
      kit.boxR({ x: x - 0.0, y: gy + 3.05, z: z + 0.85, sx: 3.9, sy: 0.12, sz: 2.2, rx: 0.42, ry: 0, mat: M.roofRed });
      cw.addBox(x, gy + 3.2, z, 1.9, 0.5, 2.0, 0);
    }

    // --- beach bar with thatched roof near the pier root ---
    {
      const x = sx0 - 22, z = -14, gy = h(x, z);
      const straw = new THREE.MeshStandardMaterial({ map: Tex.planks().map, color: 0xc9a66b, roughness: 1 });
      kit.cyl({ x, z, r: 4.2, h: 1.1, mat: M.wood, seg: 16 });
      for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; kit.cyl({ x: x + Math.cos(a) * 3.8, z: z + Math.sin(a) * 3.8, r: 0.12, h: 3.2, mat: M.woodDark, seg: 6 }); }
      kit.cyl({ x, y: gy + 3.2, z, r: 6, rTop: 0.2, h: 2.4, mat: straw, ground: false, seg: 12 });
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; kit.cyl({ x: x + Math.cos(a) * 6, z: z + Math.sin(a) * 6, r: 0.25, h: 0.7, mat: M.woodDark, seg: 8 }); }
    }

    // --- umbrellas, towels, volleyball, boats, buoys ---
    const umb = [0xe94b3c, 0x2e86de, 0xf9ca24, 0x6ab04c, 0xffffff, 0xf0932b].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, side: THREE.DoubleSide }));
    for (let i = 0; i < 34; i++) {
      const z = -90 + rng() * 190, x = shoreX(z, n) - 6 - rng() * 30;
      if (ctx.corr(x, z) < 4 || Math.abs(z) < 5) continue;
      const gy = h(x, z), m = umb[i % umb.length];
      kit.cyl({ x, z, r: 0.03, h: 2.3, mat: M.white, seg: 6, collide: false });
      kit.cyl({ x, y: gy + 2.0, z, r: 1.3, rTop: 0.05, h: 0.45, mat: m, ground: false, seg: 10, open: true, collide: false });
      cw.addCapsule(x, gy, z, x, gy + 2.2, z, 0.1);
      cw.addBox(x, gy + 2.15, z, 1.2, 0.2, 1.2, 0);
      const yaw = rng() * 3;
      kit.box({ x: x + 1.5, z: z + 0.6, sx: 0.8, sy: 0.02, sz: 1.8, yaw, mat: umb[(i + 2) % umb.length], collide: false, cast: false });
    }
    {
      const z = 30, x = shoreX(z, n) - 20, gy = h(x, z);
      for (const s of [-1, 1]) kit.cyl({ x, z: z + s * 4.5, r: 0.06, h: 2.5, mat: M.white, seg: 6 });
      kit.box({ x, y: gy + 1.7, z, sx: 0.04, sy: 0.8, sz: 9, mat: new THREE.MeshStandardMaterial({ color: 0x222222, transparent: true, opacity: 0.6 }), ground: false, collide: false });
    }
    const hullM = paint(0xf0f0f0, 0.5);
    for (const [x, z, yaw] of [[150, -60, 0.4], [180, 40, 1.9], [125, 70, 2.6], [210, -10, 0.1]]) {
      kit.box({ x, y: 0.1, z, sx: 2.2, sy: 1.1, sz: 7, yaw, mat: hullM, ground: false });
      kit.box({ x, y: 1.2, z: z, sx: 1.6, sy: 1.0, sz: 2.4, yaw, mat: M.white, ground: false });
      kit.cyl({ x, y: 1.2, z, r: 0.06, h: 6, mat: M.metal, ground: false, seg: 6 });
    }
    const buoyR = new THREE.MeshStandardMaterial({ color: 0xff4d2e, roughness: 0.5 }), buoyW = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.5 });
    for (let z = -100; z <= 110; z += 9) {
      if (Math.abs(z) < 12) continue;
      const x = shoreX(z, n) + 34;
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), (z / 9) % 2 ? buoyR : buoyW);
      m.position.set(x, 0.1, z); m.castShadow = true; scene.add(m);
      ctx.updaters.push((t) => { m.position.y = 0.08 + Math.sin(t * 1.3 + z) * 0.06; });
    }

    // --- vegetation ---
    for (let i = 0; i < 170; i++) {
      const z = -110 + rng() * 260, x = shoreX(z, n) - 38 - Math.pow(rng(), 1.2) * 130;
      if (ctx.corr(x, z) < 7 || Math.abs(z) < 7 && x > sx0 - 30) continue;
      if (slopeAt(h, x, z) > 0.6) continue;
      ctx.tree('palm', x, z, 0.85 + rng() * 0.5);
    }
    ctx.forest('bush', 500, 60, 260, 4, (x, z) => x < shoreX(z, n) - 45);
    ctx.forest('broad', 260, 150, 320, 10, (x, z) => x < shoreX(z, n) - 120);
    ctx.forest('pine', 500, 220, 450, 10, (x, z) => x < shoreX(z, n) - 150);
    ctx.forest('rock', 60, 100, 200, 5, (x, z) => z < -95);
  },
};
