// Drop & missile training ranges: the drone carries bombs (G / LT) and missiles (T / RT).
// Land on the launch pad to reload from the reserve and swap the battery.
import * as THREE from 'three';
import { fbm, ridged, smoothstep } from '../../../core/noise.js';
import { Tex } from '../../../core/textures.js';
import { slopeAt, waterMesh, distanceField, closedCurve } from '../../mapUtil.js';
import { berm, flatten, sandbags, hescoLine, revetment, bunker, watchTower, tankTrap, lanePost, tent, wreck, house, container, flag } from './milkit.js';

const far = (x, z, n, r0 = 230, r1 = 430, H = 120) => smoothstep(r0, r1, Math.hypot(x, z)) * (25 + H * ridged(n, x * 0.003, z * 0.003, 4));
const ellipse = (cx, cz, rx, rz, N = 18, rev = false) => Array.from({ length: N }, (_, i) => { const a = ((rev ? -i : i) / N) * Math.PI * 2; return [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz]; });

function launchArea(ctx, sx, sz) {
  container(ctx, sx + 12, sz + 6, 0.1, 0x6a5a3a);
  watchTower(ctx, sx - 14, sz + 4, 7);
  tent(ctx, sx + 11, sz + 17, 0.2);
  // ordnance table next to the pad
  ctx.kit.box({ x: sx + 4, z: sz + 1, sx: 2.2, sy: 0.9, sz: 1, mat: ctx.M.woodDark });
  for (let i = -2; i <= 2; i++) if (i) sandbags(ctx, sx + i * 2.6, sz - 6, 2.4, 0);
  flag(ctx, sx + 7, sz + 3, '#3a5a8a');
}

// ---------------------------------------------------------------- Drop Zone Echo
const DZ_BOARDS = [[-40, 25], [0, 0], [45, 15], [10, -60]];
const DZ_REVS = [[-70, -40, 1.2], [0, -112, 0], [55, -55, -0.6]];
const DZ_TRACK = ellipse(0, -20, 90, 70, 22);

export const DROP_ZONE = {
  id: 'dropzone', military: 'strike', palette: 'desert',
  name: 'Drop Zone Echo',
  desc: 'Desert airstrip range: bullseye drop targets, vehicles in HESCO revetments and jeeps racing round a dirt track.',
  color: '#7fd8ff', seed: 263,
  env: { wind: 'breezy', windDir: 60, elevation: 40, azimuth: 230, turbidity: 4, rayleigh: 1.2, fog: 0xe3d6c2, fogDensity: 0.0016, sunIntensity: 3.6, exposure: 0.75 },
  spawn: { x: -20, z: 128, yaw: 0 },
  cover: { pos: [-62, 26, 70], look: [0, 0, -10], fov: 56 },
  groundTint: [1.25, 1.05, 0.85],
  circuits: [], freestyle: [],
  height(x, z, n) {
    let h = fbm(n, x * 0.006, z * 0.006, 3) * 3 + fbm(n, x * 0.04, z * 0.04, 2) * 0.3;
    const strip = 1 - smoothstep(14, 26, Math.abs(z - 110));
    h = h * (1 - strip * (Math.abs(x) < 170 ? 1 : 0));
    for (const [bx, bz] of DZ_BOARDS) h = flatten(h, x, z, bx, bz, 7, 5, 0.4);
    return h + far(x, z, n, 230, 440, 140);
  },
  layers: [Tex.sand, Tex.dirt, Tex.asphalt], tile: [0.2, 0.3, 0.2],
  noGrass: () => true,
  splat(x, z, y, o, n, corr, h) {
    const run = Math.abs(z - 110) < 9 && Math.abs(x) < 150 ? 1 : Math.abs(z - 124) < 12 && Math.abs(x + 20) < 30 ? 1 : 0;
    const e = Math.abs(Math.hypot(x / 90, (z + 20) / 70) - 1) * 80;
    const dirt = Math.max(1 - smoothstep(2.5, 4.5, e), smoothstep(0.35, 0.7, n(x * 0.02, z * 0.02)) * 0.7, smoothstep(0.5, 0.9, slopeAt(h, x, z)));
    o[2] = run; o[1] = dirt * (1 - run); o[0] = (1 - dirt) * (1 - run);
  },
  build(ctx) {
    const { kit, M } = ctx;
    launchArea(ctx, -20, 128);
    // runway markings
    for (let x = -140; x < 140; x += 12) kit.box({ x, y: 0.02, z: 110, sx: 6, sy: 0.04, sz: 0.5, mat: M.white, collide: false, cast: false });
    for (const sd of [-1, 1]) for (let i = 0; i < 6; i++) kit.box({ x: sd * 136, y: 0.02, z: 106 + i * 1.6, sx: 8, sy: 0.04, sz: 0.8, mat: M.white, collide: false, cast: false });
    // hangars with arched roofs
    for (const [hx, hz] of [[-75, 140], [40, 145]]) {
      const W = 22, D = 26, Hh = 5;
      for (const sd of [-1, 1]) kit.box({ x: hx + sd * W / 2, z: hz, sx: 0.4, sy: Hh, sz: D, mat: M.roofGrey });
      kit.box({ x: hx, z: hz + D / 2, sx: W, sy: Hh, sz: 0.4, mat: M.roofGrey });
      for (let i = 0; i < 10; i++) {
        const a0 = (i / 10) * Math.PI, a1 = ((i + 1) / 10) * Math.PI, am = (a0 + a1) / 2;
        const R = W / 2, RH = 5.5;
        const y = ctx.h(hx, hz) + Hh + Math.sin(am) * RH, xx = hx - Math.cos(am) * R;
        const len = Math.hypot(R * Math.sin(am), RH * Math.cos(am)) * (a1 - a0) * 1.06;
        kit.boxR({ x: xx, y, z: hz, sx: len, sy: 0.25, sz: D, rx: 0, ry: 0, rz: Math.atan2(RH * Math.cos(am), R * Math.sin(am)), mat: M.roofGrey, collide: true });
      }
    }
    // control tower
    kit.box({ x: 90, z: 132, sx: 5, sy: 11, sz: 5, mat: M.concrete });
    kit.box({ x: 90, y: 11, z: 132, sx: 7, sy: 3, sz: 7, mat: M.white });
    kit.box({ x: 90, y: 14.1, z: 132, sx: 7.6, sy: 0.3, sz: 7.6, mat: M.black });
    for (const [x, z, yaw] of DZ_REVS) revetment(ctx, x, z, yaw);
    for (let z = 90; z > -120; z -= 30) { lanePost(ctx, -110, z); lanePost(ctx, 110, z, false); }
    wreck(ctx, -100, -10, 0.4, 'tank'); wreck(ctx, 104, -70, 1.6); wreck(ctx, 30, 60, -0.6);
    for (let x = -60; x <= 60; x += 10) tankTrap(ctx, x, 72, 0.9);
    container(ctx, 110, 140, 0, 0x8a6a3a, 2); container(ctx, 114, 140, 0, 0x5a6a7a);
    ctx.forest('rock', 160, 40, 320, 0, (x, z) => Math.abs(z - 110) > 20);
    ctx.forest('bush', 240, 40, 300, 0, (x, z) => Math.abs(z - 110) > 20 && Math.abs(Math.hypot(x / 90, (z + 20) / 70) - 1) > 0.06);
    ctx.forest('dead', 30, 140, 300, 0);
  },
  missions: [
    { id: 'bullseye', kind: 'strike', name: 'Bullseye', drones: 2, time: 300, par: 150, markers: true, objective: 'HIT THE DROP TARGETS',
      payload: { bombs: 2, reserve: 4 },
      brief: 'Four bullseye targets. Fly over each one and drop (G / LT) — the white circle shows where the bomb will land. Closer to the centre scores more.',
      targets: DZ_BOARDS.map(([x, z]) => ({ type: 'board', x, z })) },
    { id: 'revet', kind: 'strike', name: 'Revetment Drop', drones: 2, time: 300, par: 150, markers: true,
      payload: { bombs: 2, reserve: 4 },
      brief: 'Three vehicles parked inside HESCO revetments. The walls catch shallow drops — hover high above and drop straight down.',
      targets: DZ_REVS.map(([x, z, yaw], i) => ({ type: ['truck', 'sam', 'radar'][i], x: x - Math.sin(yaw) * 1, z: z - Math.cos(yaw) * 1, yaw: yaw + (i === 2 ? 0.3 : 0) })) },
    { id: 'movingdrop', kind: 'strike', name: 'Moving Drop', drones: 2, time: 300, par: 160, markers: true,
      payload: { bombs: 2, reserve: 6 },
      brief: 'Two jeeps and a truck lap the dirt track. Match their speed, lead them and release early.',
      targets: [{ type: 'jeep', x: 0, z: 0, path: { pts: DZ_TRACK, speed: 9 } }, { type: 'jeep', x: 0, z: 0, path: { pts: DZ_TRACK, speed: 7, offset: 160 } }, { type: 'truck', x: 0, z: 0, path: { pts: DZ_TRACK, speed: 6, offset: 330 } }] },
  ],
};

// ---------------------------------------------------------------- Convoy Pass
const ROAD = [[-120, 40], [-82, 92], [0, 106], [80, 82], [122, 20], [104, -60], [40, -104], [-40, -94], [-104, -52]];
const roadCurve = closedCurve(ROAD);
const roadPts = roadCurve.getSpacedPoints(500);
let roadDist = null;
const rd = (x, z) => (roadDist ??= distanceField([roadPts], 260, 2))(x, z);
const DEPOT = [58, -18];

export const CONVOY_PASS = {
  id: 'convoypass', military: 'strike', palette: 'woodland',
  name: 'Convoy Pass',
  desc: 'Hilly valley with a looping supply road: hillside targets, a five-vehicle convoy and a fuel depot that goes up in a chain.',
  color: '#5ac8a8', seed: 281,
  env: { wind: 'breezy', elevation: 30, azimuth: 160, turbidity: 6, rayleigh: 1.7, fog: 0xbfc8c6, fogDensity: 0.0021, sunIntensity: 3.1 },
  spawn: { x: 0, z: 150, yaw: 0 },
  cover: { pos: [-70, 30, 120], look: [10, 4, 30], fov: 58 },
  circuits: [], freestyle: [],
  height(x, z, n) {
    const r = rd(x, z);
    const near = 1 - smoothstep(4, 14, r);
    let h = fbm(n, x * 0.007, z * 0.007, 3) * 8 + fbm(n, x * 0.04, z * 0.04, 2) * 0.8 * (1 - near);
    h += 20 * Math.exp(-((x * x + z * z) / (42 * 42))) * (1 - near);
    h += berm(x, z, [-150, -40, -150, 120, 30, 14]) * (1 - near) + berm(x, z, [150, -80, 150, 100, 30, 16]) * (1 - near);
    h = flatten(h, x, z, DEPOT[0], DEPOT[1], 22, 8, flatY(n, DEPOT[0], DEPOT[1]));
    h = flatten(h, x, z, 0, 150, 16, 10, flatY(n, 0, 150));
    return h + far(x, z, n, 210, 420, 150);
  },
  layers: [Tex.grass, Tex.dirt, Tex.rock], tile: [0.3, 0.3, 0.15],
  grassTint: '#6f8a3c',
  splat(x, z, y, o, n, corr, h) {
    const road = 1 - smoothstep(3, 4.5, rd(x, z));
    const depot = Math.hypot(x - DEPOT[0], z - DEPOT[1]) < 20 ? 0.9 : 0;
    const dirt = Math.max(road, depot);
    const rock = smoothstep(0.55, 0.95, slopeAt(h, x, z)) * (1 - dirt);
    o[0] = (1 - dirt) * (1 - rock); o[1] = dirt; o[2] = rock;
  },
  noGrass: (x, z) => rd(x, z) < 5,
  build(ctx) {
    const { kit, M } = ctx;
    launchArea(ctx, 0, 150);
    // depot: fuel bund, sheds, fence
    hescoLine(ctx, DEPOT[0] - 16, DEPOT[1] - 12, DEPOT[0] + 16, DEPOT[1] - 12, 1.1);
    hescoLine(ctx, DEPOT[0] + 16, DEPOT[1] - 12, DEPOT[0] + 16, DEPOT[1] + 6, 1.1);
    kit.box({ x: DEPOT[0] - 12, z: DEPOT[1] + 12, sx: 10, sy: 4, sz: 6, mat: M.roofGrey });
    container(ctx, DEPOT[0] + 4, DEPOT[1] + 14, Math.PI / 2, 0x4d5a36);
    // checkpoint on the road
    sandbags(ctx, -94, 72, 4, 0.9); sandbags(ctx, -86, 80, 4, 0.9);
    watchTower(ctx, -100, 82, 6);
    // ruined farm on the central hill flank
    house(ctx, -30, -40, { w: 9, d: 8, H: 3, floors: 1 }); house(ctx, -40, -30, { w: 6, d: 6, H: 2.6 });
    wreck(ctx, 90, 40, 0.8); wreck(ctx, -60, -80, 2.3, 'tank');
    for (let i = 0; i < 40; i++) { const p = roadPts[i * 12]; if (Math.hypot(p.x, p.z - 150) > 30 && i % 3 === 0) lanePost(ctx, p.x + 5, p.z + 5, i % 2 === 0); }
    ctx.forest('pine', 900, 40, 420, 0, (x, z) => rd(x, z) > 9 && Math.hypot(x - DEPOT[0], z - DEPOT[1]) > 26 && Math.hypot(x, z - 150) > 26 && Math.hypot(x, z) > 22);
    ctx.forest('broad', 260, 30, 330, 0, (x, z) => rd(x, z) > 9 && Math.hypot(x - DEPOT[0], z - DEPOT[1]) > 26 && Math.hypot(x, z - 150) > 26);
    ctx.forest('bush', 200, 20, 300, 0, (x, z) => rd(x, z) > 6);
  },
  missions: [
    { id: 'rockets', kind: 'strike', name: 'Rocket Range', drones: 2, time: 300, par: 150, markers: true,
      payload: { missiles: 2, reserve: 4 },
      brief: 'Four static targets on the hills. Missiles fly where the camera looks: put the crosshair on the target and fire (T / RT).',
      targets: [{ type: 'apc', x: -24, z: 26, yaw: 0.8 }, { type: 'truck', x: 32, z: -30, yaw: -0.4 }, { type: 'artillery', x: -62, z: -18, yaw: 2 }, { type: 'sam', x: 12, z: 62, yaw: 0.2 }] },
    { id: 'ambush', kind: 'strike', name: 'Convoy Ambush', drones: 2, time: 300, par: 140, markers: true, need: 3, objective: 'STOP THE CONVOY',
      payload: { missiles: 2, reserve: 4 },
      brief: 'A five-vehicle convoy drives the valley loop. Destroy any three — set up ahead of them and fire down the road.',
      targets: ['truck', 'apc', 'truck', 'jeep', 'truck'].map((type, i) => ({ type, x: 0, z: 0, path: { pts: ROAD, speed: 9, offset: i * 17 } })) },
    { id: 'depot', kind: 'strike', name: 'Supply Depot', drones: 2, time: 300, par: 140, markers: true, need: 6,
      payload: { bombs: 2, missiles: 2, reserveBombs: 2, reserveMissiles: 2 },
      brief: 'Fuel tanks, trucks and ammunition at the depot. A burning fuel tank sets off its neighbours — use the chain reaction.',
      targets: [
        ...[0, 1, 2, 3].map((i) => ({ type: 'fuel', x: DEPOT[0] - 6 + i * 4.2, z: DEPOT[1] - 4, yaw: 0 })),
        { type: 'truck', x: DEPOT[0] - 4, z: DEPOT[1] + 6, yaw: Math.PI / 2 }, { type: 'truck', x: DEPOT[0] + 9, z: DEPOT[1] + 5, yaw: 1.4 },
        { type: 'crates', x: DEPOT[0] - 14, z: DEPOT[1] + 3 }, { type: 'crates', x: DEPOT[0] + 12, z: DEPOT[1] - 6 }] },
  ],
};
function flatY(n, x, z) { return fbm(n, x * 0.007, z * 0.007, 3) * 8; }

// ---------------------------------------------------------------- Coastal Battery
const shore = (z) => -60 + 14 * Math.sin(z * 0.012) + 6 * Math.sin(z * 0.05);
const CASEMATES = [-80, -20, 40].map((z) => [shore(z) + 17, z]);
const RADAR = [62, -60];

export const COASTAL = {
  id: 'coastal', military: 'strike', palette: 'grey',
  name: 'Coastal Battery',
  desc: 'Clifftop coastal range: gun casemates facing the sea, a radar hill with launchers and patrol boats offshore.',
  color: '#4aa3ff', seed: 307,
  water: 0,
  env: { wind: 'gusty', windDir: 80, elevation: 22, azimuth: 260, turbidity: 5, rayleigh: 2, fog: 0xbcc9d2, fogDensity: 0.0019, sunIntensity: 3.0, exposure: 0.8 },
  spawn: { x: 60, z: 120, yaw: 0 },
  cover: { pos: [-110, 18, 70], look: [-30, 16, -10], fov: 58 },
  circuits: [], freestyle: [],
  height(x, z, n) {
    const d = x - shore(z);
    const cliff = 24 * (1 - smoothstep(70, 120, z)) + 3;
    if (d < 0) return -6 * smoothstep(0, 40, -d) + 1.2 * Math.exp(d / 4) - 0.8;
    let h = cliff * smoothstep(0, 9 + 8 * fbm(n, z * 0.03, 1.3, 2) ** 2, d) + fbm(n, x * 0.008, z * 0.008, 3) * 5 * smoothstep(10, 40, d);
    h += 18 * Math.exp(-(((x - RADAR[0]) ** 2 + (z - RADAR[1]) ** 2) / (40 * 40)));
    for (const [cx, cz] of CASEMATES) h = flatten(h, x, z, cx + 2, cz, 8, 5, cliff + 0.5);
    h = flatten(h, x, z, 60, 120, 14, 8, 6);
    return h + smoothstep(220, 420, Math.hypot(x - 100, z)) * smoothstep(-40, 40, x) * (20 + 120 * ridged(n, x * 0.003, z * 0.003, 4));
  },
  layers: [Tex.grass, Tex.sand, Tex.rock], tile: [0.3, 0.25, 0.12],
  grassTint: '#74893c',
  splat(x, z, y, o, n, corr, h) {
    const sl = slopeAt(h, x, z);
    const rock = smoothstep(0.55, 0.95, sl);
    const sand = (1 - smoothstep(1.2, 3, y)) * (1 - rock);
    o[0] = (1 - rock) * (1 - sand); o[1] = sand; o[2] = rock;
  },
  build(ctx) {
    const { kit, M, scene, h } = ctx;
    const sea = waterMesh(0, 1400, -300, 0, 0x16404f, 0.9);
    scene.add(sea); ctx.updaters.push(sea.userData.update);
    launchArea(ctx, 60, 120);
    for (const [x, z] of CASEMATES) bunker(ctx, x, z, -Math.PI / 2, { w: 10, d: 9, H: 3.8, slotW: 4.2, slotH: 1.7, slotY: 1.3 });
    // trench between casemates
    for (let i = 0; i < CASEMATES.length - 1; i++) { const [ax, az] = CASEMATES[i], [bx, bz] = CASEMATES[i + 1]; sandbags(ctx, (ax + bx) / 2 + 8, (az + bz) / 2, Math.hypot(bx - ax, bz - az) - 12, Math.atan2(bx - ax, bz - az) + Math.PI / 2); }
    // lighthouse + pier in the southern cove
    const lx = shore(150) + 6;
    kit.cyl({ x: lx, z: 150, r: 2.2, rTop: 1.6, h: 16, mat: M.white, seg: 16 });
    kit.cyl({ x: lx, y: 16, z: 150, r: 1.9, h: 2.2, mat: M.container(0xc8302a), seg: 12 });
    for (let i = 0; i < 9; i++) kit.box({ x: shore(110) - 4 - i * 3, y: 0, z: 110, sx: 3.05, sy: 0.3, sz: 3, mat: M.woodDark, ground: false, ...{ y: 1.1 } });
    for (let i = 0; i < 9; i += 2) for (const sd of [-1.3, 1.3]) kit.cyl({ x: shore(110) - 4 - i * 3, y: -4, z: 110 + sd, r: 0.18, h: 5.2, mat: M.woodDark, ground: false });
    // radar station fence and hut
    kit.box({ x: RADAR[0] + 12, z: RADAR[1] + 8, sx: 6, sy: 3, sz: 4, mat: M.concrete });
    for (let a = 0; a < 6.28; a += 0.2) kit.cyl({ x: RADAR[0] + Math.cos(a) * 26, z: RADAR[1] + Math.sin(a) * 26, r: 0.05, h: 2, mat: M.metal, collide: false, seg: 5 });
    for (let z = -130; z <= 80; z += 9) tankTrap(ctx, shore(z) - 3, z, 1);
    wreck(ctx, 20, 60, 0.5); wreck(ctx, 100, -10, -1, 'tank');
    const land = (x, z) => x - shore(z) > 14 && Math.hypot(x - RADAR[0], z - RADAR[1]) > 30 && Math.hypot(x - 60, z - 120) > 24 && CASEMATES.every(([cx, cz]) => Math.hypot(x - cx, z - cz) > 14);
    ctx.forest('pine', 500, 60, 400, 0, (x, z) => land(x, z) && x - shore(z) > 50);
    ctx.forest('bush', 300, 20, 320, 0, land);
    ctx.forest('rock', 120, 20, 300, 0, (x, z) => x - shore(z) > -4 && x - shore(z) < 20);
  },
  missions: [
    { id: 'radar', kind: 'strike', name: 'Radar Down', drones: 2, time: 300, par: 130, markers: true,
      payload: { missiles: 2, reserve: 2 },
      brief: 'Knock out the radar on the hill and the two launchers guarding it. Four missiles — make them count.',
      targets: [{ type: 'radar', x: RADAR[0], z: RADAR[1], yaw: 0.4 }, { type: 'sam', x: RADAR[0] - 16, z: RADAR[1] + 18, yaw: -0.6 }, { type: 'sam', x: RADAR[0] + 15, z: RADAR[1] - 15, yaw: 2.4 }] },
    { id: 'boats', kind: 'strike', name: 'Patrol Boats', drones: 2, time: 300, par: 150, markers: true,
      payload: { missiles: 2, reserve: 4 },
      brief: 'Three remote-controlled patrol boats circle offshore. Gusty sea wind — lead them and fire low over the water.',
      targets: [{ type: 'boat', x: 0, z: 0, path: { pts: ellipse(-160, -60, 40, 28), speed: 8 } }, { type: 'boat', x: 0, z: 0, path: { pts: ellipse(-140, 40, 34, 46, 18, true), speed: 10 } }, { type: 'boat', x: 0, z: 0, path: { pts: [[-200, -150], [-120, -10], [-210, 120]], loop: false, speed: 7 } }] },
    { id: 'battery', kind: 'strike', name: 'Battery Strike', drones: 2, time: 360, par: 170, markers: true, objective: 'SILENCE THE GUNS',
      payload: { missiles: 2, reserve: 4 },
      brief: 'Three guns inside concrete casemates facing the sea. Only a missile through the firing slot works — fly out over the water and turn back in.',
      targets: CASEMATES.map(([x, z]) => ({ type: 'gun', x, z, yaw: -Math.PI / 2, protected: true })) },
  ],
};
