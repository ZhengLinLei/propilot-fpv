// Metro Heights: a downtown grid with skyscrapers, alleys to gap, twin towers linked by a sky bridge,
// an open parking garage, a steel skeleton under construction, an elevated monorail with a moving
// train and city traffic.
import * as THREE from 'three';
import { ridged, smoothstep } from '../../core/noise.js';
import { Tex } from '../../core/textures.js';
import { closedCurve } from '../mapUtil.js';
import { Traffic, Train } from '../cars.js';
import { adTexture } from '../freestyle.js';

const ST = []; for (let v = -160; v <= 160; v += 40) ST.push(v); // street centre lines
const BL = []; for (let v = -140; v <= 140; v += 40) BL.push(v); // block centres
const SW = 7; // street half width
const CITY = 172;
const near40 = (v) => Math.abs(v - Math.round(v / 40) * 40);
const inCity = (x, z) => Math.abs(x) < CITY && Math.abs(z) < CITY;
const isStreet = (x, z) => inCity(x, z) && (near40(x) < SW || near40(z) < SW);
const PARK = new Set(['-20,20', '20,20']);
const SPECIAL = { '60,-20': 'garage', '-60,-60': 'skeleton', '-20,-60': 'twinA', '20,-60': 'twinB', '100,-100': 'heli', '-100,100': 'plaza' };

// rounded rectangle along streets (stays inside the street at the corners)
function rectLoop(x0, z0, x1, z1, r = 5) {
  const p = [];
  for (const [cx, cz, dx, dz] of [[x0, z0, 1, 1], [x1, z0, -1, 1], [x1, z1, -1, -1], [x0, z1, 1, -1]]) {
    p.push([cx + (dx < 0 ? 0 : 0), cz + dz * r], [cx + dx * r, cz]);
  }
  // order: walk the rectangle corners anticlockwise with two points per corner
  return [[x0, z0 + r], [x0 + r, z0], [x1 - r, z0], [x1, z0 + r], [x1, z1 - r], [x1 - r, z1], [x0 + r, z1], [x0, z1 - r]];
}
const MONO = closedCurve(rectLoop(-80, -120, 80, 120, 6), 0.5);
const MONO_Y = 12;

function facade(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const W = 512, bays = 3, floors = 2, bw = W / bays, fh = W / floors;
  const pal = {
    glass: { wall: '#6f8796', win: ['#22394a', '#2d4a5e', '#1b2e3c'], frame: '#9fb3bf', ribbon: true },
    office: { wall: '#b9b4aa', win: ['#2a333b', '#36414a', '#232b31'], frame: '#8d887f', ribbon: true },
    brick: { wall: '#8d4b3a', win: ['#1f2428', '#2b3136', '#3a3328'], frame: '#d8cfc0', ribbon: false },
    beige: { wall: '#d9cbb0', win: ['#2b3238', '#3a434a', '#40382c'], frame: '#f2ede3', ribbon: false },
    dark: { wall: '#2f3439', win: ['#141a1f', '#1c252c', '#0f1418'], frame: '#4a5157', ribbon: true },
  }[kind];
  g.fillStyle = pal.wall; g.fillRect(0, 0, W, W);
  if (kind === 'brick') { g.globalAlpha = 0.25; for (let y = 0; y < W; y += 8) { g.fillStyle = y % 16 ? '#5e2e22' : '#a5604c'; g.fillRect(0, y, W, 1); } g.globalAlpha = 1; }
  for (let f = 0; f < floors; f++) {
    const y0 = f * fh;
    if (pal.ribbon) {
      g.fillStyle = pal.frame; g.fillRect(0, y0 + fh * 0.12, W, fh * 0.74);
      for (let b = 0; b < bays * 2; b++) {
        g.fillStyle = pal.win[(b + f * 3) % pal.win.length];
        g.fillRect(b * (W / (bays * 2)) + 3, y0 + fh * 0.15, W / (bays * 2) - 6, fh * 0.68);
        g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(b * (W / (bays * 2)) + 3, y0 + fh * 0.15, (W / (bays * 2) - 6) * 0.35, fh * 0.68);
      }
    } else {
      for (let b = 0; b < bays; b++) {
        const x = b * bw + bw * 0.22, w = bw * 0.56, y = y0 + fh * 0.22, h = fh * 0.56;
        g.fillStyle = pal.frame; g.fillRect(x - 6, y - 6, w + 12, h + 14);
        g.fillStyle = pal.win[(b + f) % pal.win.length]; g.fillRect(x, y, w, h);
        g.fillStyle = pal.frame; g.fillRect(x + w / 2 - 2, y, 4, h);
        g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x, y, w * 0.4, h);
      }
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ map: t, roughness: kind === 'glass' || kind === 'dark' ? 0.35 : 0.8, metalness: kind === 'glass' || kind === 'dark' ? 0.45 : 0.05 });
  m.userData.tile = 8;
  return m;
}

function helipadTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#3b3f44'; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#f2c500'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 104, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#ffffff'; g.font = 'bold 150px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 128, 136);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 });
}

export const DOWNTOWN = {
  id: 'downtown',
  name: 'Metro Heights',
  desc: 'Downtown grid: skyscraper canyons, alleys, a sky bridge, a parking garage, a monorail with a train and city traffic.',
  color: '#7b61ff',
  seed: 113,
  env: { wind: 'breezy', elevation: 21, azimuth: 235, turbidity: 6, rayleigh: 1.7, fog: 0xc9ccd2, fogDensity: 0.0016, sunIntensity: 3.3, exposure: 0.78 },
  spawn: { x: 0, z: -184, yaw: Math.PI },
  grassLayer: 2,
  grassTint: '#5f8a34',
  groundTint: [1, 1, 1],
  cover: { pos: [-34, 26, -128], look: [10, 34, -54], fov: 62 },
  freestyle: [{ type: 'turbine', rMin: 200, rMax: 240 }, { type: 'balloon', r: 110, alt: 95, colors: ['#7b61ff', '#ffd23f', '#ffffff'] }, { type: 'pylons', rMin: 195, rMax: 240 }],
  freestyleAvoid: (x, z) => Math.abs(x) < CITY + 12 && Math.abs(z) < CITY + 12,
  noGrass: (x, z) => inCity(x, z) && !(PARK.has(`${Math.round((x - 20) / 40) * 40 + 20},${Math.round((z - 20) / 40) * 40 + 20}`) && !isStreet(x, z)),
  circuits: [
    { id: 'loop', name: 'Downtown Loop', color: '#21d4fd', start: 'ring', laps: 2, gates: [
      { x: 0, z: -140, alt: 1 }, { x: 0, z: -60, alt: 1 }, { x: 0, z: 10, alt: 1.5 }, { x: 0, z: 76, alt: 1 },
      { x: 40, z: 80, alt: 2 }, { x: 120, z: 80, alt: 1 }, { x: 120, z: 4, alt: 1 }, { x: 64, z: 0, alt: 1 },
      { x: 60, z: -20, alt: 0.3, w: 3.2, h: 2.2 }, { x: 60, z: -40, alt: 1 }, { x: 40, z: -92, alt: 1.5 }, { x: 36, z: -158, alt: 1 },
    ] },
    { id: 'skyline', name: 'Skyline Rush', color: '#ff3fd2', start: 'pad', laps: 1, gates: [
      { x: -120, z: -20, alt: 2 }, { x: -120, z: -96, alt: 20, noLegs: true }, { x: -40, z: -80, alt: 32, noLegs: true },
      { x: 0, z: -60, alt: 45, noLegs: true }, { x: 0, z: -18, alt: 10, noLegs: true }, { x: 60, z: 0, alt: 24, noLegs: true },
      { x: 120, z: 0, alt: 34, noLegs: true }, { x: 120, z: -78, alt: 70, noLegs: true }, { x: 100, z: -100, onPlatform: 92 },
    ] },
  ],
  height(x, z, n) {
    const e = Math.max(Math.abs(x), Math.abs(z));
    const k = smoothstep(CITY + 20, 420, e);
    return k * (8 + 95 * ridged(n, x * 0.004, z * 0.004, 4)) + smoothstep(CITY + 4, CITY + 60, e) * 3 * Math.sin(x * 0.03) * Math.cos(z * 0.025);
  },
  layers: [Tex.asphalt, Tex.concrete, Tex.grass],
  tile: [0.14, 0.22, 0.3],
  splat(x, z, y, o) {
    if (!inCity(x, z)) { const r = smoothstep(CITY + 30, 300, Math.max(Math.abs(x), Math.abs(z))); o[0] = 0; o[1] = 0.15 * (1 - r); o[2] = 1 - o[1]; return; }
    if (isStreet(x, z)) { o[0] = 1; o[1] = 0; o[2] = 0; return; }
    const bx = Math.round((x - 20) / 40) * 40 + 20, bz = Math.round((z - 20) / 40) * 40 + 20;
    const park = PARK.has(`${bx},${bz}`) && near40(x) > SW + 2.5 && near40(z) > SW + 2.5;
    o[0] = 0; o[1] = park ? 0 : 1; o[2] = park ? 1 : 0;
  },
  build(ctx) {
    const { kit, M, h, rng, cw, scene, circuits } = ctx;
    const mats = ['glass', 'office', 'brick', 'beige', 'dark'].map(facade);
    const capMat = M.concrete;
    const lamp = M.lamp;
    // circuit flight path (3D) for keeping buildings out of the way
    const segs = [];
    for (const c of circuits) {
      const G = c.gates.map((g) => g.c);
      const pts = c.start === 'pad' ? [c.pad.clone().setY(c.pad.y + 1), ...G] : [...G, G[0]];
      for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i], pts[i + 1]]);
    }
    const blocked = (x, z, hw, top) => {
      for (const [a, b] of segs) {
        const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2));
        const px = a.x + dx * t, pz = a.z + dz * t, py = a.y + (b.y - a.y) * t;
        if (Math.max(Math.abs(px - x), Math.abs(pz - z)) < hw + 6 && py < top + 8) return true;
      }
      return false;
    };
    const building = (x, z, sx, sz, H, mi, opts = {}) => {
      if (!opts.force && blocked(x, z, Math.max(sx, sz) / 2, H)) {
        if (H > 10 && !blocked(x, z, Math.max(sx, sz) / 2, 6)) H = 6; else return 0;
      }
      kit.box({ x, y: 0, z, sx, sy: H, sz, mat: mats[mi] });
      kit.box({ x, y: H, z, sx: sx + 0.3, sy: 0.6, sz: sz + 0.3, mat: capMat });
      // ground-floor band (shops)
      kit.box({ x, y: 0, z, sx: sx + 0.12, sy: 3.6, sz: sz + 0.12, mat: M.woodDark, collide: false, cast: false });
      if (opts.bare) return H;
      // rooftop clutter
      const top = H + 0.6;
      const nAC = 1 + Math.floor(rng() * 3);
      for (let i = 0; i < nAC; i++) kit.box({ x: x + (rng() - 0.5) * (sx - 4), y: top, z: z + (rng() - 0.5) * (sz - 4), sx: 1.8, sy: 1.2, sz: 2.4, mat: M.metal, ground: false, ...{ y: h(x, z) + top + 0.6 } });
      if (rng() < 0.35 && H < 50) {
        const tx = x + (rng() - 0.5) * (sx - 6), tz = z + (rng() - 0.5) * (sz - 6);
        for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) kit.beam({ a: [tx + a * 1.2, top, tz + b * 1.2], b: [tx + a * 1.2, top + 3, tz + b * 1.2], r: 0.08, mat: M.steelDark });
        kit.cyl({ x: tx, y: top + 3, z: tz, r: 1.8, h: 3.4, mat: M.woodDark, ground: false });
        kit.cyl({ x: tx, y: top + 6.4, z: tz, r: 1.9, rTop: 0.2, h: 1.2, mat: M.roofGrey, ground: false, collide: false });
      }
      if (H > 45) kit.beam({ a: [x + sx * 0.25, top, z - sz * 0.25], b: [x + sx * 0.25, top + 10, z - sz * 0.25], r: 0.12, mat: M.white });
      if (rng() < 0.18 && H < 30) {
        const ad = new THREE.MeshStandardMaterial({ map: adTexture([['FLY MORE', 'NEON COLA', 'METRO BANK', 'SKY FPV'][Math.floor(rng() * 4)], ['DOWNTOWN', 'TASTE THE CITY', 'SINCE 1987', 'RIP THE GAPS'][Math.floor(rng() * 4)]], [['#2b1055', '#7597de'], ['#c31432', '#240b36'], ['#0f2027', '#2c5364'], ['#ff512f', '#dd2476']][Math.floor(rng() * 4)], '#fff'), roughness: 0.6, side: THREE.DoubleSide });
        const bx = x, bz = z;
        for (const s of [-1, 1]) kit.beam({ a: [bx + s * 4, top, bz], b: [bx + s * 4, top + 7, bz], r: 0.15, mat: M.steelDark });
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(10, 4.2), ad); pl.position.set(bx, h(bx, bz) + top + 5, bz); pl.rotation.y = rng() < 0.5 ? 0 : Math.PI / 2; pl.castShadow = true; scene.add(pl);
        cw.addBox(bx, h(bx, bz) + top + 5, bz, pl.rotation.y ? 0.2 : 5, 2.1, pl.rotation.y ? 5 : 0.2, 0);
      }
      return H;
    };

    for (const bx of BL) for (const bz of BL) {
      const key = `${bx},${bz}`;
      const sp = SPECIAL[key];
      const r = Math.hypot(bx - 10, bz + 30);
      const Hmax = 12 + 62 * Math.exp(-((r / 90) ** 2)) + (Math.abs(bx) > 120 || Math.abs(bz) > 120 ? -4 : 0);
      if (PARK.has(key)) {
        for (let i = 0; i < 9; i++) ctx.tree('broad', bx + (rng() - 0.5) * 20, bz + (rng() - 0.5) * 20, 0.8 + rng() * 0.4);
        continue;
      }
      if (sp === 'plaza') {
        kit.cyl({ x: bx, z: bz, r: 6, h: 0.7, mat: M.concrete });
        kit.cyl({ x: bx, z: bz, r: 1.2, h: 5, mat: M.concrete });
        kit.cyl({ x: bx, y: 5, z: bz, r: 0.6, rTop: 0.1, h: 3, mat: M.metal });
        for (let i = 0; i < 4; i++) ctx.tree('broad', bx + (i % 2 ? 9 : -9), bz + (i < 2 ? 9 : -9), 0.7);
        continue;
      }
      if (sp === 'garage') {
        // 4-level open parking garage: fly through the decks
        const L = 24, lv = [0, 3.4, 6.8, 10.2, 13.6];
        for (let i = 1; i < lv.length; i++) kit.box({ x: bx, y: lv[i] - 0.3, z: bz, sx: L, sy: 0.3, sz: L, mat: M.concrete });
        for (const x of [-11.5, -4, 4, 11.5]) for (const z of [-11.5, 11.5]) kit.box({ x: bx + x, y: 0, z: bz + z, sx: 0.6, sy: 13.6, sz: 0.6, mat: M.concrete });
        for (let i = 1; i < lv.length; i++) for (const s of [-1, 1]) kit.box({ x: bx + s * 11.9, y: lv[i], z: bz, sx: 0.25, sy: 1.0, sz: L, mat: M.concrete });
        kit.box({ x: bx, y: lv[4], z: bz - 11.6, sx: L, sy: 1.0, sz: 0.25, mat: M.concrete });
        for (let i = 0; i < 6; i++) { const car = { x: bx + (i % 3 - 1) * 6.5, z: bz + (i < 3 ? -7 : 7) }; kit.box({ x: car.x, y: lv[1 + (i % 3)], z: car.z, sx: 1.9, sy: 1.4, sz: 4.4, mat: M.container([0xb0322a, 0x2f6db0, 0xdedede, 0x222222][i % 4]), ground: false, ...{ y: h(car.x, car.z) + lv[1 + (i % 3)] + 0.7 } }); }
        continue;
      }
      if (sp === 'skeleton') {
        // steel skeleton under construction, 10 floors
        const n = 10, fh = 3.8, xs = [-10, -3.3, 3.3, 10];
        for (const x of xs) for (const z of xs) kit.box({ x: bx + x, y: 0, z: bz + z, sx: 0.45, sy: n * fh - (x === 10 && z === 10 ? fh * 3 : 0), sz: 0.45, mat: M.yellowSteel });
        for (let f = 1; f <= n; f++) {
          const y = f * fh;
          for (const x of xs) kit.box({ x: bx + x, y: y - 0.4, z: bz, sx: 0.35, sy: 0.4, sz: 20.4, mat: M.steelDark });
          for (const z of xs) kit.box({ x: bx, y: y - 0.4, z: bz + z, sx: 20.4, sy: 0.4, sz: 0.35, mat: M.steelDark });
          if (f % 3 === 1) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if ((i + j + f) % 3) kit.box({ x: bx + xs[i] + 3.3, y: y - 0.55, z: bz + xs[j] + 3.3, sx: 6.4, sy: 0.15, sz: 6.4, mat: M.concrete });
        }
        kit.box({ x: bx + 12, y: 0, z: bz - 8, sx: 3, sy: 2.6, sz: 6, mat: M.container(0xd98e04) });
        ctx.addStunts([{ name: 'Skeleton Floor Gap', pts: 300, c: [0, 2 + 4 * 3.8, 0], axis: 'x', w: 20, h: 2.8 }], bx, bz, 0, 0);
        continue;
      }
      if (sp === 'twinA' || sp === 'twinB') {
        const Ht = sp === 'twinA' ? 70 : 64;
        building(bx, bz, 22, 22, Ht, sp === 'twinA' ? 0 : 4, { force: true });
        continue;
      }
      if (sp === 'heli') {
        building(bx, bz, 20, 20, 91.4, 4, { force: true, bare: true });
        const pad = new THREE.Mesh(new THREE.CircleGeometry(7.5, 32), helipadTexture());
        pad.rotation.x = -Math.PI / 2; pad.position.set(bx, 92.02, bz); pad.receiveShadow = true; scene.add(pad);
        for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) kit.box({ x: bx + a * 9.6, y: 92, z: bz + b * 9.6, sx: 0.4, sy: 0.4, sz: 0.4, mat: M.lamp, ground: false, collide: false, ...{ y: 92.2 } });
        continue;
      }
      // normal block: 1, 2 or 4 buildings with alleys
      const lay = rng();
      const mi = () => Math.floor(rng() * mats.length);
      const Hh = () => Math.max(8, Math.round((Hmax * (0.4 + rng() * 0.6)) / 4) * 4);
      if (lay < 0.38) building(bx, bz, 24, 24, Hh(), mi());
      else if (lay < 0.68) { const ax = rng() < 0.5; for (const s of [-1, 1]) building(bx + (ax ? s * 6.4 : 0), bz + (ax ? 0 : s * 6.4), ax ? 10.8 : 24, ax ? 24 : 10.8, Hh(), mi()); }
      else for (const a of [-1, 1]) for (const b of [-1, 1]) building(bx + a * 6.5, bz + b * 6.5, 10.5, 10.5, Hh(), mi());
    }
    // sky bridge between the twin towers, across the x=0 street
    kit.box({ x: 0, y: 38, z: -60, sx: 18, sy: 0.5, sz: 4.4, mat: M.steelDark });
    kit.box({ x: 0, y: 41.4, z: -60, sx: 18, sy: 0.4, sz: 4.4, mat: M.steelDark });
    kit.box({ x: 0, y: 38.5, z: -61.9, sx: 18, sy: 2.9, sz: 0.12, mat: mats[0], collide: false });
    kit.box({ x: 0, y: 38.5, z: -58.1, sx: 18, sy: 2.9, sz: 0.12, mat: mats[0], collide: false });
    cw.addBox(0, 40, -60, 9, 2, 2.2, 0);
    ctx.addStunts([{ name: 'Sky Bridge Gap', pts: 400, c: [0, 24, 0], axis: 'z', w: 13, h: 26 }], 0, -60, 0, 0);

    // street furniture: lamps, traffic lights, lane dashes
    for (const s of ST) for (let t = -CITY + 10; t < CITY - 4; t += 24) {
      if (near40(t) < 10) continue;
      for (const side of [-1, 1]) for (const ax of [0, 1]) {
        const x = ax ? t : s + side * (SW - 0.6), z = ax ? s + side * (SW - 0.6) : t;
        if (!inCity(x, z)) continue;
        kit.cyl({ x, z, r: 0.1, h: 6.5, mat: M.steelDark, seg: 6 });
        const ex = ax ? 0 : -side * 1.6, ez = ax ? -side * 1.6 : 0;
        kit.beam({ a: [x, 6.4, z], b: [x + ex, 6.6, z + ez], r: 0.06, mat: M.steelDark, collide: false });
        kit.box({ x: x + ex, y: 6.35, z: z + ez, sx: 0.5, sy: 0.15, sz: 0.5, mat: lamp, collide: false, cast: false });
      }
    }
    for (const sx of ST) for (const sz of ST) {
      if (!inCity(sx, sz)) continue;
      const x = sx + SW - 0.5, z = sz + SW - 0.5;
      kit.cyl({ x, z, r: 0.1, h: 4.2, mat: M.black, seg: 6 });
      kit.box({ x, y: 4.2, z, sx: 0.4, sy: 1.1, sz: 0.35, mat: M.black });
    }
    for (const s of ST) for (let t = -CITY; t < CITY; t += 8) {
      if (near40(t) < SW + 1) continue;
      kit.box({ x: s, y: 0.01, z: t, sx: 0.18, sy: 0.02, sz: 3, mat: M.white, collide: false, cast: false });
      kit.box({ x: t, y: 0.01, z: s, sx: 3, sy: 0.02, sz: 0.18, mat: M.white, collide: false, cast: false });
    }

    // monorail viaduct
    const ML = MONO.getLength();
    for (let s = 0; s < ML; s += 3) {
      const p = MONO.getPointAt(s / ML), q = MONO.getPointAt(Math.min(1, (s + 3) / ML));
      const yaw = Math.atan2(q.x - p.x, q.z - p.z);
      kit.box({ x: (p.x + q.x) / 2, y: MONO_Y - 0.9, z: (p.z + q.z) / 2, sx: 1.4, sy: 0.9, sz: 3.15, yaw, mat: M.concrete, ground: false, ...{ y: MONO_Y - 0.45 } });
    }
    for (let s = 0; s < ML; s += 24) {
      const p = MONO.getPointAt(s / ML);
      if (near40(p.x) < 9 && near40(p.z) < 9) continue;
      kit.cyl({ x: p.x, z: p.z, r: 0.55, h: MONO_Y - 0.9, mat: M.concrete });
    }
    // forest/hills around the city
    ctx.forest('pine', 500, 230, 420, 0, (x, z) => !inCity(x, z));
    ctx.forest('broad', 160, 185, 280, 0, (x, z) => !inCity(x, z));
    ctx.forest('bush', 120, 180, 260, 0, (x, z) => !inCity(x, z));
  },
  async extras(ctx, tick) {
    await tick('Rush hour…');
    const A = closedCurve(rectLoop(-40, -80, 40, 80, 5));
    const B = closedCurve(rectLoop(-120, -40, 120, 40, 5).reverse());
    const t1 = new Traffic(ctx.scene, ctx.cw, A, { count: 7, heightAt: ctx.h, vMax: 15, aLat: 3.5, drift: false, lanes: [-3.2] });
    const t2 = new Traffic(ctx.scene, ctx.cw, B, { count: 9, heightAt: ctx.h, vMax: 16, aLat: 3.5, drift: false, lanes: [-3.2] });
    const P = MONO.getSpacedPoints(400).map((p) => new THREE.Vector3(p.x, MONO_Y, p.z));
    const railCurve = new THREE.CatmullRomCurve3(P, true);
    const train = new Train(ctx.scene, ctx.cw, railCurve, { cars: 4, len: 12, speed: 15, w: 2.8, hgt: 3.2, color: 0xeef1f4, stripe: 0x7b61ff });
    let last = null;
    ctx.updaters.push((t) => { const dt = last === null ? 0 : t - last; last = t; if (dt > 0) { t1.update(dt); t2.update(dt); train.update(dt); } });
    ctx.traffic = t1;
  },
};
