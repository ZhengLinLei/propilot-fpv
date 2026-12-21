// One-way strike training ranges (FPV "kamikaze" drones). Targets are decommissioned hulks.
import * as THREE from 'three';
import { fbm, ridged, smoothstep } from '../../../core/noise.js';
import { Tex } from '../../../core/textures.js';
import { slopeAt } from '../../mapUtil.js';
import {
  berm, flatten, segDist, sandbags, hescoLine, bunker, watchTower, campNet, tankTrap, lanePost, tent, wreck, house, container, flag,
} from './milkit.js';

const far = (x, z, n, r0 = 230, r1 = 430, H = 120) => smoothstep(r0, r1, Math.hypot(x, z)) * (25 + H * ridged(n, x * 0.003, z * 0.003, 4));

// launch area: pad, control container, tower, sandbags, flag
function launchArea(ctx, sx, sz) {
  container(ctx, sx + 12, sz + 6, 0.1, 0x4d5a36);
  container(ctx, sx + 15.5, sz + 6, 0.1, 0x6a6a5a);
  watchTower(ctx, sx - 14, sz + 4, 7);
  tent(ctx, sx + 10, sz + 18, 0.2);
  tent(ctx, sx - 8, sz + 18, -0.1);
  for (let i = -2; i <= 2; i++) if (i) sandbags(ctx, sx + i * 2.6, sz - 6, 2.4, 0);
  flag(ctx, sx + 6, sz + 2);
}

// ---------------------------------------------------------------- Range Kilo
const K1_BERMS = [[-100, 70, -100, -130, 7, 3.2], [100, 70, 100, -130, 7, 3.2], [-45, -72, 45, -72, 6, 3.5], [-20, -118, 70, -118, 6, 4]];
const K1_ELLIPSE = Array.from({ length: 16 }, (_, i) => [Math.cos((i / 16) * Math.PI * 2) * 60, -20 + Math.sin((i / 16) * Math.PI * 2) * 35]);
const K1_ELLIPSE2 = Array.from({ length: 14 }, (_, i) => [Math.cos((-i / 14) * Math.PI * 2) * 38, -20 + Math.sin((-i / 14) * Math.PI * 2) * 20]);
const K1_BUNKERS = [[-62, -60, 0], [58, -96, -0.35], [0, -100, 0.2]];

export const RANGE_KILO = {
  id: 'rangekilo', military: 'kamikaze', palette: 'woodland',
  name: 'Range Kilo',
  desc: 'Open steppe range with tank hulks, earth berms and concrete bunkers. Learn one-way strikes on static and moving armour.',
  color: '#ff8a3c', seed: 201,
  env: { wind: 'breezy', elevation: 34, azimuth: 140, turbidity: 6, rayleigh: 1.6, fog: 0xc6cdc8, fogDensity: 0.0019, sunIntensity: 3.2 },
  spawn: { x: 0, z: 150, yaw: 0 },
  cover: { pos: [-22, 14, 70], look: [10, 2, 10], fov: 58 },
  circuits: [], freestyle: [],
  height(x, z, n) {
    let h = fbm(n, x * 0.008, z * 0.008, 3) * 4 + fbm(n, x * 0.05, z * 0.05, 2) * 0.35;
    for (const b of K1_BERMS) h += berm(x, z, b);
    h = flatten(h, x, z, 0, 150, 20, 12, 0.5);
    return h + far(x, z, n);
  },
  layers: [Tex.grass, Tex.dirt, Tex.rock], tile: [0.3, 0.35, 0.15],
  grassTint: '#7c8a44',
  splat(x, z, y, o, n, corr, h) {
    let dirt = 0;
    for (const b of K1_BERMS) dirt = Math.max(dirt, berm(x, z, b) > 0.3 ? 0.8 : 0);
    const e = Math.abs(Math.hypot(x / 60, (z + 20) / 35) - 1) * 40; dirt = Math.max(dirt, 1 - smoothstep(2, 4, e));
    dirt = Math.max(dirt, (1 - smoothstep(2, 3.5, Math.abs(x))) * (z > 20 && z < 145 ? 1 : 0));
    dirt = Math.max(dirt, smoothstep(0.25, 0.6, n(x * 0.03, z * 0.03)) * 0.6);
    const rock = smoothstep(0.6, 1.0, slopeAt(h, x, z));
    o[0] = (1 - dirt) * (1 - rock); o[1] = dirt * (1 - rock); o[2] = rock;
  },
  build(ctx) {
    launchArea(ctx, 0, 150);
    for (let z = 120; z > -110; z -= 25) { lanePost(ctx, -70, z, (z / 25) % 2 === 0); lanePost(ctx, 70, z, (z / 25) % 2 !== 0); }
    for (let x = -45; x <= 45; x += 9) if (Math.abs(x) > 6) tankTrap(ctx, x, 82 + (x % 2) * 2);
    for (const [x, z, y] of K1_BUNKERS) bunker(ctx, x, z, y);
    wreck(ctx, -82, -30, 0.6, 'tank'); wreck(ctx, 84, 10, -1.1, 'tank'); wreck(ctx, -30, 95, 2.2); wreck(ctx, 38, 100, 0.4);
    hescoLine(ctx, -30, 132, -5, 132); hescoLine(ctx, 5, 132, 30, 132);
    ctx.forest('broad', 160, 150, 330, 0, (x, z) => Math.abs(x) > 115 || z < -140 || z > 185);
    ctx.forest('pine', 260, 180, 360, 0);
    ctx.forest('bush', 220, 30, 260, 0, (x, z) => Math.abs(x) > 8 && Math.hypot(x, z - 150) > 25);
    ctx.forest('rock', 60, 40, 260, 0);
  },
  missions: [
    { id: 'first', kind: 'kamikaze', name: 'First Strike', drones: 5, time: 300, par: 110, markers: true,
      brief: 'Four decommissioned hulks on the range. The warhead arms 25 m from the pad — fly straight into each target.',
      targets: [{ type: 'tank', x: -40, z: 40, yaw: 0.4 }, { type: 'tank', x: 15, z: 28, yaw: -0.2 }, { type: 'apc', x: 50, z: -5, yaw: 1.2 }, { type: 'truck', x: -15, z: -32, yaw: 0.3 }] },
    { id: 'moving', kind: 'kamikaze', name: 'Moving Armour', drones: 4, time: 240, par: 90, markers: true,
      brief: 'Remote-driven targets are circling the range. Lead your target and hit it from the side or the rear.',
      targets: [{ type: 'tank', x: 0, z: 0, path: { pts: K1_ELLIPSE, speed: 5 } }, { type: 'apc', x: 0, z: 0, path: { pts: K1_ELLIPSE2, speed: 8, offset: 60 } },
        { type: 'jeep', x: 0, z: 0, path: { pts: [[-75, 55], [75, 55]], loop: false, speed: 11 } }] },
    { id: 'bunker', kind: 'kamikaze', name: 'Bunker Breach', drones: 5, time: 300, par: 140, markers: true,
      brief: 'Ammunition caches inside three bunkers. Only a hit through the firing slot counts — the concrete stops everything else.',
      targets: K1_BUNKERS.map(([x, z, yaw]) => ({ type: 'crates', x: x - Math.sin(yaw) * 0.4, z: z - Math.cos(yaw) * 0.4, yaw, protected: true })) },
  ],
};

// ---------------------------------------------------------------- Mock Town Delta
const TOWN_X = [-45, -15, 15, 45], TOWN_Z = [-60, -30, 0, 30];
const HOLLOW = [[-15, -30], [45, 0], [-45, 30]];
const PLAZA = [15, 0];
const CHURCH = [15, -60];

export const MOCK_TOWN = {
  id: 'mocktown', military: 'kamikaze', palette: 'grey',
  name: 'Mock Town Delta',
  desc: 'Urban training village: narrow streets, hollow houses to enter through windows, a church tower and a convoy route.',
  color: '#e0a03c', seed: 223,
  env: { wind: 'calm', elevation: 26, azimuth: 210, turbidity: 7, rayleigh: 1.8, fog: 0xc9c4b8, fogDensity: 0.0021, sunIntensity: 3.0 },
  spawn: { x: 0, z: 140, yaw: 0 },
  cover: { pos: [62, 22, 62], look: [0, 2, -10], fov: 56 },
  circuits: [], freestyle: [],
  height(x, z, n) {
    let h = fbm(n, x * 0.007, z * 0.007, 3) * 3;
    const town = 1 - smoothstep(75, 95, Math.max(Math.abs(x), Math.abs(z + 15)));
    h = h * (1 - town) + 0.3 * town;
    return h + far(x, z, n, 210, 420, 100);
  },
  layers: [Tex.grass, Tex.dirt, Tex.concrete], tile: [0.3, 0.35, 0.2],
  grassTint: '#86884a',
  splat(x, z, y, o, n) {
    const inTown = Math.max(Math.abs(x), Math.abs(z + 15)) < 72;
    const street = inTown && (TOWN_X.every((c) => Math.abs(x - c) > 7.5) || TOWN_Z.every((c) => Math.abs(z - c) > 7.5));
    const road = Math.abs(x) < 3.5 && z > 40 && z < 140 ? 1 : 0;
    const dirt = Math.max(street ? 0 : 0, road, inTown && !street ? 0.4 : 0, smoothstep(0.3, 0.6, n(x * 0.03, z * 0.03)) * 0.5);
    const conc = street ? 0.9 : 0;
    o[0] = (1 - dirt) * (1 - conc); o[1] = dirt * (1 - conc); o[2] = conc;
  },
  noGrass: (x, z) => Math.max(Math.abs(x), Math.abs(z + 15)) < 72,
  build(ctx) {
    const { kit, M } = ctx;
    launchArea(ctx, 0, 140);
    let k = 0;
    for (const x of TOWN_X) for (const z of TOWN_Z) {
      k++;
      if (x === PLAZA[0] && z === PLAZA[1]) continue;
      if (x === CHURCH[0] && z === CHURCH[1]) continue;
      const hollow = HOLLOW.some(([a, b]) => a === x && b === z);
      const floors = hollow ? 1 : 1 + (k % 3 === 0 ? 1 : 0);
      house(ctx, x + ((k * 7) % 3) - 1, z + ((k * 5) % 3) - 1, { w: hollow ? 10 : 11 + (k % 3), d: hollow ? 10 : 10 + (k % 2) * 2, H: 3.2, floors, hollow, mat: k % 2 ? undefined : undefined });
    }
    // church with a bell tower
    house(ctx, CHURCH[0], CHURCH[1] + 1, { w: 9, d: 13, H: 6.5, floors: 1 });
    house(ctx, CHURCH[0], CHURCH[1] - 7.5, { w: 4, d: 4, H: 18, floors: 1 });
    kit.cyl({ x: CHURCH[0], y: 18.5, z: CHURCH[1] - 7.5, r: 2.4, rTop: 0.05, h: 4, mat: M.roofGrey, seg: 4 });
    // plaza stalls
    for (let i = 0; i < 5; i++) kit.box({ x: PLAZA[0] - 7 + i * 3.5, z: PLAZA[1] + 6, sx: 2.6, sy: 1, sz: 1.6, mat: M.wood });
    kit.cyl({ x: PLAZA[0], z: PLAZA[1] - 4, r: 1.4, h: 1, mat: M.concrete, seg: 16 });
    // perimeter wall with gates on the streets
    for (const z of [-82, 52]) for (let x = -70; x < 70; x += 10) if (![-30, 0, 30].some((s) => Math.abs(x + 5 - s) < 6)) kit.box({ x: x + 5, z, sx: 10, sy: 1.6, sz: 0.4, mat: M.concrete });
    for (const x of [-70, 70]) for (let z = -82; z < 52; z += 10) if (![-45, -15, 15].some((s) => Math.abs(z + 5 - s) < 6)) kit.box({ x, z: z + 5, sx: 0.4, sy: 1.6, sz: 10, mat: M.concrete });
    wreck(ctx, -2, -15, 0.3); wreck(ctx, 30, 22, 1.4); wreck(ctx, -31, -40, 0.1); wreck(ctx, 3, 18, -1.2);
    container(ctx, -58, 64, 0.3, 0x7a3a2a); container(ctx, 52, 66, -0.2, 0x3a5a7a, 2);
    for (let x = -60; x <= 60; x += 12) if (Math.abs(x) > 8) tankTrap(ctx, x, 58 + (x % 24 ? 2 : -1));
    ctx.forest('broad', 140, 110, 330, 0, (x, z) => Math.hypot(x, z - 140) > 30);
    ctx.forest('bush', 160, 90, 260, 0, (x, z) => Math.hypot(x, z - 140) > 20);
  },
  missions: [
    { id: 'street', kind: 'kamikaze', name: 'Street Hunt', drones: 4, time: 300, par: 120, markers: 'near',
      brief: 'Four vehicles are hidden in the streets of the village. Markers appear only within 70 m — search street by street.',
      targets: [{ type: 'truck', x: 0, z: -47, yaw: 0.05 }, { type: 'jeep', x: -30, z: 12, yaw: 0.1 }, { type: 'apc', x: 24, z: -15, yaw: Math.PI / 2 }, { type: 'sam', x: PLAZA[0] + 2, z: PLAZA[1] - 2, yaw: 0.6 }] },
    { id: 'window', kind: 'kamikaze', name: 'Window Entry', drones: 5, time: 300, par: 150, markers: true,
      brief: 'Caches inside three empty houses. Enter through a door or window — hits on the outer walls do nothing.',
      targets: HOLLOW.map(([x, z], i) => ({ type: 'crates', x: x + ((i * 7 + [6, 14, 2][i]) % 3) - 1, z: z + (([10, 2, 9][i] * 5) % 3) - 1, yaw: i, protected: true })) },
    { id: 'convoy', kind: 'kamikaze', name: 'Convoy Run', drones: 4, time: 240, par: 110, markers: true,
      brief: 'A three-vehicle convoy loops through the streets. Catch them between the houses before time runs out.',
      targets: [0, 1, 2].map((i) => ({ type: ['truck', 'jeep', 'truck'][i], x: 0, z: 0, path: { pts: [[-30, 15], [30, 15], [30, -45], [-30, -45]], speed: 8, offset: i * 22 } })) },
  ],
};

// ---------------------------------------------------------------- Forest Line
const trenchZ = (x) => -28 + 9 * Math.sin(x * 0.045) + 3 * Math.sin(x * 0.13);
const DUGOUTS = [-82, -34, 18, 66].map((x) => [x, trenchZ(x) + 3.6]);
const GUNS = [[-72, -86, 0.4], [8, -98, -0.2], [78, -80, 0.6]];
const JAMMERS = [[-58, -142, 0.3], [64, -132, -0.5]];
const RADAR = [0, -176];
const CLEAR = [...GUNS.map(([x, z]) => [x, z, 11]), ...JAMMERS.map(([x, z]) => [x, z, 10]), [RADAR[0], RADAR[1], 12]];

export const FOREST_LINE = {
  id: 'forestline', military: 'kamikaze', palette: 'woodland',
  name: 'Forest Line',
  desc: 'Front-line training ground: a zig-zag trench with dugouts, artillery hidden under camouflage nets and EW jammers in the forest.',
  color: '#8fbf5a', seed: 241,
  env: { wind: 'breezy', elevation: 20, azimuth: 120, turbidity: 9, rayleigh: 2.2, fog: 0xa9b3aa, fogDensity: 0.0026, sunIntensity: 2.7, clouds: 1.3 },
  spawn: { x: 0, z: 120, yaw: 0 },
  cover: { pos: [-30, 9, -5], look: [10, 1, -36], fov: 60 },
  circuits: [], freestyle: [],
  height(x, z, n) {
    let h = fbm(n, x * 0.006, z * 0.006, 4) * 14 + fbm(n, x * 0.04, z * 0.04, 2) * 0.6;
    // craters in no-man's land
    const cr = n(x * 0.06 + 40, z * 0.06);
    if (z > -10 && z < 60) h -= smoothstep(0.55, 0.75, cr) * 1.6;
    // trench + parapet
    if (Math.abs(x) < 120) {
      const d = Math.abs(z - trenchZ(x)) * Math.cos(Math.atan(9 * 0.045 * Math.cos(x * 0.045)));
      h += -2.4 * (1 - smoothstep(1.4, 2.1, d)) + 0.7 * Math.exp(-((d - 3) ** 2) / 1.2);
      for (const [dx, dz] of DUGOUTS) if (Math.abs(x - dx) < 1.9 && z > dz - 2.2 && z < dz + 1.9) h = Math.min(h, h - 2.4 * (1 - smoothstep(1.5, 1.9, Math.abs(x - dx))));
    }
    h = flatten(h, x, z, 0, 120, 14, 10, flatSpawn);
    return h + far(x, z, n, 240, 430, 90);
  },
  layers: [Tex.grass, Tex.dirt, Tex.rock], tile: [0.3, 0.32, 0.15],
  grassTint: '#5f7a34',
  splat(x, z, y, o, n, corr, h) {
    const d = Math.abs(z - trenchZ(x));
    let dirt = Math.abs(x) < 120 ? 1 - smoothstep(2.4, 4.5, d) : 0;
    if (z > -10 && z < 60) dirt = Math.max(dirt, smoothstep(0.5, 0.7, n(x * 0.06 + 40, z * 0.06)), 0.35);
    const rock = smoothstep(0.7, 1.1, slopeAt(h, x, z));
    o[0] = (1 - dirt) * (1 - rock); o[1] = dirt * (1 - rock); o[2] = rock;
  },
  build(ctx) {
    const { kit, M, h } = ctx;
    launchArea(ctx, 0, 120);
    // dugout roofs: logs over the pits, entrance from the trench side
    for (const [x, z] of DUGOUTS) {
      const y = h(x + 3, z) + 0.1;
      for (let i = 0; i < 5; i++) kit.beam({ a: [x - 2.4, y, z - 0.6 + i * 0.6], b: [x + 2.4, y, z - 0.6 + i * 0.6], r: 0.17, mat: M.bark });
      kit.box({ x, y: y + 0.35, z: z + 0.6, sx: 5, sy: 0.4, sz: 3.2, mat: M.woodDark, ground: false, collide: false });
    }
    // revetted trench walls (wooden boards) along the trench
    for (let x = -118; x < 118; x += 3) {
      const z = trenchZ(x), yaw = Math.atan2(trenchZ(x + 1.5) - trenchZ(x - 1.5), 3);
      for (const sd of [-1.75, 1.75]) kit.boxR({ x, y: h(x, z + sd) - 0.4, z: z + sd, sx: 3, sy: 1.2, sz: 0.1, rx: 0, ry: -yaw, rz: 0, mat: M.woodDark });
    }
    for (const [x, z, yaw] of GUNS) campNet(ctx, x, z, yaw, 13, 11, 3.8);
    for (const [x, z, yaw] of JAMMERS) campNet(ctx, x + 2, z - 4, yaw, 10, 8, 3.2);
    for (let x = -100; x <= 100; x += 7) tankTrap(ctx, x, 40 + Math.sin(x) * 3, 0.9);
    // barbed wire posts
    for (let x = -110; x <= 110; x += 4) kit.cyl({ x, z: 22 + Math.sin(x * 0.3), r: 0.05, h: 1.2, mat: M.woodDark, collide: false, seg: 5 });
    wreck(ctx, -40, 18, 0.8, 'tank'); wreck(ctx, 52, 30, -0.4);
    const clear = (x, z) => CLEAR.every(([cx, cz, r]) => Math.hypot(x - cx, z - cz) > r) && Math.hypot(x, z - 120) > 26;
    ctx.forest('pine', 1800, 60, 420, 0, (x, z) => (z < -62 || z > 70 || Math.abs(x) > 125) && clear(x, z) && !(Math.abs(x) < 6 && z > 60));
    ctx.forest('broad', 300, 60, 400, 0, (x, z) => (z < -60 || z > 72) && clear(x, z));
    ctx.forest('dead', 40, 30, 120, 0, (x, z) => z > -5 && z < 60);
    ctx.forest('bush', 300, 30, 320, 0, (x, z) => clear(x, z) && Math.abs(z - trenchZ(x)) > 5);
  },
  missions: [
    { id: 'canopy', kind: 'kamikaze', name: 'Under the Canopy', drones: 4, time: 360, par: 170, markers: false,
      brief: 'Three artillery pieces are hidden under camouflage nets along the northern treeline. No markers — find them yourself and fly under the nets.',
      targets: GUNS.map(([x, z, yaw]) => ({ type: 'artillery', x, z, yaw: yaw + Math.PI })) },
    { id: 'jammer', kind: 'kamikaze', name: 'Jammer Hunt', drones: 5, time: 360, par: 160, markers: true, objective: 'DESTROY EW + RADAR',
      brief: 'Two EW jammers deep in the forest wreck your video the closer you get. Push through the static, kill them, then the radar.',
      targets: [...JAMMERS.map(([x, z, yaw]) => ({ type: 'jammer', x, z, yaw, jam: 1, jamR: 110 })), { type: 'radar', x: RADAR[0], z: RADAR[1], yaw: 0.3 }] },
    { id: 'trench', kind: 'kamikaze', name: 'Trench Run', drones: 6, time: 360, par: 170, markers: 'near', objective: 'DESTROY DUGOUT CACHES',
      brief: 'Ammunition caches in four dugouts along the trench. Drop into the trench, follow it low and turn into each dugout entrance.',
      targets: DUGOUTS.map(([x, z]) => ({ type: 'crates', x, z: z + 0.2, yaw: 0, protected: true })) },
  ],
};
const flatSpawn = 2;
