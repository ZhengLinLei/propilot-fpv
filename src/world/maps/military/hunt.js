// Hunt maps: forests and deserts where soldiers of a fictional enemy force patrol, sneak, crawl,
// hide and climb. Night vision and the thermal camera (I) are how you find them. One-way drones only.
import * as THREE from 'three';
import { fbm, ridged, smoothstep } from '../../../core/noise.js';
import { Tex } from '../../../core/textures.js';
import { slopeAt, waterMesh } from '../../mapUtil.js';
import { flatten, segDist, sandbags, bunker, watchTower, campNet, tent, wreck, house, container, flag } from './milkit.js';

const far = (x, z, n, r0 = 220, r1 = 430, H = 110) => smoothstep(r0, r1, Math.hypot(x, z)) * (20 + H * ridged(n, x * 0.003, z * 0.003, 4));
const S = (pts, o = {}) => ({ type: 'soldier', pts, ...o });
const patrol = (pts, o) => S(pts, { gait: 'walk', pause: 2, ...o });
const sneak = (pts, o) => S(pts, { gait: 'sneak', idle: 'crouch', pause: 3, ...o });
const crawl = (pts, o) => S(pts, { gait: 'crawl', idle: 'prone', pause: 2, ...o });
const hide = (x, z, o) => S([[x, z]], { idle: 'crouch', ...o });
// up and down a trunk at (x, z): the climber hangs on its +z side, facing it
const treeClimb = ([x, z, s], o) => S([[x, z + 0.42 * s + 0.12]], { climb: { h: 2.9 * s, yaw: Math.PI }, idle: 'climb', ...o });

function launch(ctx, x, z) {
  container(ctx, x + 11, z + 6, 0.1, 0x4d5a36);
  tent(ctx, x - 9, z + 9, 0.15);
  for (const i of [-2, -1, 1, 2]) sandbags(ctx, x + i * 2.7, z - 6, 2.4, 0);
  flag(ctx, x + 6, z + 3, '#2a5d8a');
}

// log fire: always hot, so it shows in night vision and thermal
function campfire(ctx, x, z) {
  const { kit, M, scene, h } = ctx, y = h(x, z);
  for (let i = 0; i < 6; i++) { const a = i * 1.05; kit.beam({ a: [x + Math.cos(a) * 0.6, y + 0.05, z + Math.sin(a) * 0.6], b: [x, y + 0.45, z], r: 0.07, mat: M.bark, collide: false }); }
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 3.4, 0.7) });
  const f = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 7), mat); f.position.set(x, y + 0.5, z); scene.add(f);
  const l = new THREE.PointLight(0xff8a3c, 14, 26, 1.8); l.position.set(x, y + 1.3, z); scene.add(l);
  ctx.updaters.push((t) => { const k = 0.8 + 0.2 * Math.sin(t * 11) * Math.sin(t * 7.3); l.intensity = 14 * k; f.scale.set(k, 0.8 + 0.4 * k, k); f.rotation.y = t * 3; });
}

function ladder(ctx, x, z, H, y = ctx.h(x, z)) {
  const { kit, M } = ctx;
  for (const s of [-0.24, 0.24]) kit.beam({ a: [x + s, y, z], b: [x + s, y + H, z], r: 0.035, mat: M.woodDark, collide: false });
  for (let k = 0.3; k < H; k += 0.32) kit.beam({ a: [x - 0.24, y + k, z], b: [x + 0.24, y + k, z], r: 0.025, mat: M.woodDark, collide: false });
}

const keepOut = (list) => (x, z) => list.every(([cx, cz, r]) => Math.hypot(x - cx, z - cz) > r);
const NIGHT = { night: true, turbidity: 2, sunIntensity: 0.55, envIntensity: 1.4, clouds: 0.5, exposure: 1.4 };

// ---------------------------------------------------------------- Night Pines
const NP_CAMP = [-10, -48], NP_POST = [62, -86];
const NP_TREES = [[-46, 22, 1.1], [34, 6, 1.2], [70, -30, 1.1], [-72, -70, 1.2]];
const npClear = keepOut([[...NP_CAMP, 17], [...NP_POST, 12], [0, 140, 22], ...NP_TREES.map(([x, z]) => [x, z, 5])]);

export const NIGHT_PINES = {
  id: 'nightpines', military: 'kamikaze', hunt: true, vision: 'night', palette: 'woodland',
  name: 'Night Pines',
  desc: 'Pine forest under a half moon. An enemy camp around a fire, patrols on the trails and lookouts climbing the trees.',
  color: '#5fd38a', seed: 311,
  env: { ...NIGHT, wind: 'calm', elevation: 42, azimuth: 150, fog: 0x0b1119, fogDensity: 0.0045 },
  spawn: { x: 0, z: 140, yaw: 0 },
  cover: { pos: [-23, 5.5, -30], look: [-9, 1.8, -49], fov: 60, mission: 0, advance: 6, vision: 'night' },
  circuits: [], freestyle: [],
  height(x, z, n) {
    let h = fbm(n, x * 0.007, z * 0.007, 4) * 12 + fbm(n, x * 0.05, z * 0.05, 2) * 0.4;
    h = flatten(h, x, z, 0, 140, 16, 14, 1);
    h = flatten(h, x, z, ...NP_CAMP, 15, 14, 2);
    h = flatten(h, x, z, ...NP_POST, 8, 12, 5);
    return h + far(x, z, n);
  },
  layers: [Tex.grass, Tex.dirt, Tex.rock], tile: [0.3, 0.32, 0.15],
  grassTint: '#55702f',
  splat(x, z, y, o, n, corr, h) {
    let dirt = Math.max(1 - smoothstep(8, 16, Math.hypot(x - NP_CAMP[0], z - NP_CAMP[1])), 1 - smoothstep(1.2, 2.6, segDist(x, z, 0, 130, ...NP_CAMP)), smoothstep(0.1, 0.6, n(x * 0.04, z * 0.04)) * 0.7);
    const rock = smoothstep(0.7, 1.1, slopeAt(h, x, z));
    o[0] = (1 - dirt) * (1 - rock); o[1] = dirt * (1 - rock); o[2] = rock;
  },
  build(ctx) {
    launch(ctx, 0, 140);
    const [cx, cz] = NP_CAMP;
    campfire(ctx, cx, cz);
    tent(ctx, cx - 9, cz - 4, 0.9); tent(ctx, cx + 8, cz - 7, -0.7); tent(ctx, cx, cz - 11, 0);
    campNet(ctx, cx + 12, cz + 5, 0.4, 9, 8, 3);
    for (const [dx, dz, y] of [[-6, 9, 0], [4, 10, 0.1], [11, -2, 1.5]]) sandbags(ctx, cx + dx, cz + dz, 3, y);
    watchTower(ctx, ...NP_POST, 6); ladder(ctx, NP_POST[0], NP_POST[1] + 1.95, 6.2);
    for (const [x, z, s] of NP_TREES) ctx.tree('broad', x, z, s); // bare trunks: pine branches would hide a climber completely
    wreck(ctx, 34, 50, 0.7);
    const trail = (x, z) => segDist(x, z, 0, 130, cx, cz) > 3.5;
    ctx.forest('pine', 1500, 24, 420, 0, (x, z) => npClear(x, z) && trail(x, z));
    ctx.forest('dead', 40, 30, 180, 0, (x, z) => npClear(x, z) && trail(x, z));
    ctx.forest('bush', 420, 8, 220, 0, (x, z) => npClear(x, z) && trail(x, z));
    ctx.forest('rock', 90, 20, 240, 0, npClear);
  },
  missions: [
    { id: 'campfire', kind: 'kamikaze', name: 'Campfire', drones: 5, time: 360, par: 140, markers: 'near', objective: 'ELIMINATE THE CAMP',
      brief: 'Six enemy soldiers around a fire in the clearing. They scatter when they hear you, so come in fast and low.',
      targets: [hide(-13, -45.5, { yaw: 2.2 }), hide(-7.5, -46, { yaw: -2.2 }), patrol([[-22, -40], [-20, -58], [2, -62], [6, -42]], { loop: true }), patrol([[0, -36], [-22, -36]]), hide(-15, -55, { idle: 'stand' }), S([[NP_POST[0] - 60, NP_POST[1] + 34]], { idle: 'crouch' })] },
    { id: 'lookouts', kind: 'kamikaze', name: 'Lookouts', drones: 6, time: 420, par: 180, markers: 'spot', objective: 'ELIMINATE LOOKOUTS',
      brief: 'Lookouts climb the old oaks between the pines, and one the watchtower. Markers appear only once your camera has seen them.',
      targets: [...NP_TREES.map((t) => treeClimb(t)), S([[NP_POST[0], NP_POST[1] + 2.25]], { climb: { h: 5.6, yaw: Math.PI }, idle: 'climb' })] },
    { id: 'infiltrators', kind: 'kamikaze', name: 'Infiltrators', drones: 6, need: 6, time: 420, par: 200, markers: 'spot', objective: 'STOP THE INFILTRATORS',
      brief: 'Eight soldiers crawl and sneak through the undergrowth towards your pad. Find six. Switch to thermal (I) when the bushes hide them.',
      targets: [crawl([[-30, 60], [-14, 100]]), crawl([[24, 40], [16, 96]]), sneak([[-60, 30], [-40, 84]]), sneak([[52, 62], [28, 104]]), sneak([[4, 10], [-6, 66]]), crawl([[-8, 44], [-22, 84]]), hide(40, 86, { idle: 'prone' }), hide(-52, 100, { idle: 'prone' })] },
  ],
};

// ---------------------------------------------------------------- Mistwood
const streamX = (z) => 26 * Math.sin(z * 0.018) + 8 * Math.sin(z * 0.05 + 1);
const MW_TREES = [[-38, 40, 1.2], [58, 16, 1.15], [-64, -34, 1.2]];
const MW_CAMP = [-48, -80];
const mwClear = keepOut([[0, 135, 22], [...MW_CAMP, 13], [66, -58, 9], ...MW_TREES.map(([x, z]) => [x, z, 5])]);

export const MISTWOOD = {
  id: 'mistwood', military: 'kamikaze', hunt: true, vision: 'thermal', palette: 'woodland',
  name: 'Mistwood',
  desc: 'Old forest at dawn, thick with fog. A dry stream bed cuts through it. The eye sees 60 metres; the thermal camera sees much further.',
  color: '#a9c7b4', seed: 337,
  env: { wind: 'calm', elevation: 9, azimuth: 80, turbidity: 10, rayleigh: 2.4, fog: 0x9aa7a4, fogDensity: 0.017, sunIntensity: 1.7, clouds: 1.3 },
  spawn: { x: 0, z: 135, yaw: 0 },
  cover: { pos: [-30, 4.5, -59], look: [-48, 0, -80], fov: 58, mission: 1, advance: 4, vision: 'thermal' },
  circuits: [], freestyle: [],
  height(x, z, n) {
    let h = 2 + fbm(n, x * 0.009, z * 0.009, 4) * 9 + fbm(n, x * 0.05, z * 0.05, 2) * 0.5;
    h -= 3 * (1 - smoothstep(3, 11, Math.abs(x - streamX(z)))); // stream bed
    h = flatten(h, x, z, 0, 135, 15, 14, 2);
    h = flatten(h, x, z, ...MW_CAMP, 11, 12, 3);
    return h + far(x, z, n);
  },
  layers: [Tex.grass, Tex.dirt, Tex.rock], tile: [0.3, 0.32, 0.15],
  grassTint: '#66803a',
  splat(x, z, y, o, n, corr, h) {
    const bed = 1 - smoothstep(3, 7, Math.abs(x - streamX(z)) + n(x * 0.2, z * 0.2));
    const dirt = Math.max(bed * 0.6, smoothstep(0, 0.6, n(x * 0.035, z * 0.035)) * 0.8);
    const rock = Math.max(smoothstep(0.7, 1.1, slopeAt(h, x, z)), bed * 0.6);
    o[0] = (1 - dirt) * (1 - rock); o[1] = dirt * (1 - rock); o[2] = rock;
  },
  build(ctx) {
    const { kit, M, h } = ctx;
    launch(ctx, 0, 135);
    const [cx, cz] = MW_CAMP;
    campNet(ctx, cx, cz, 0.3, 14, 11, 3.6); tent(ctx, cx - 9, cz + 4, 1.2); sandbags(ctx, cx + 5, cz + 8, 4, 0.2);
    bunker(ctx, 66, -58, 0.5);
    // fallen trunks: some bridge the stream bed
    for (const [z, a] of [[60, 0.3], [8, -0.2], [-44, 0.15], [-100, -0.3]]) {
      const x = streamX(z), dx = Math.cos(a) * 9, dz = Math.sin(a) * 9;
      kit.beam({ a: [x - dx, h(x - dx, z - dz) + 0.3, z - dz], b: [x + dx, h(x + dx, z + dz) + 0.3, z + dz], r: 0.38, mat: M.bark, caps: M.logEnd });
    }
    for (const [x, z, s] of MW_TREES) ctx.tree('broad', x, z, s);
    const ok = (x, z) => mwClear(x, z) && Math.abs(x - streamX(z)) > 5;
    ctx.forest('broad', 700, 24, 300, 0, ok);
    ctx.forest('pine', 500, 90, 400, 0, ok);
    ctx.forest('dead', 80, 24, 200, 0, ok);
    ctx.forest('bush', 520, 8, 220, 0, mwClear);
    ctx.forest('rock', 160, 10, 220, 0, (x, z) => mwClear(x, z) && Math.abs(x - streamX(z)) < 9);
  },
  missions: [
    { id: 'streambed', kind: 'kamikaze', name: 'Dry Stream', drones: 5, time: 360, par: 150, markers: 'near', objective: 'ELIMINATE THE SQUAD',
      brief: 'A squad of five moves along the dry stream bed. Fly down into it and follow it through the fog.',
      targets: [0, 1, 2, 3, 4].map((i) => { const z0 = 62 - i * 26; return (i % 2 ? sneak : patrol)([0, 1, 2, 3].map((k) => [streamX(z0 - k * 7) + (i % 2 ? 1.2 : -1.2), z0 - k * 7])); }) },
    { id: 'netcamp', kind: 'kamikaze', name: 'Under the Net', drones: 5, time: 420, par: 170, markers: 'spot', objective: 'ELIMINATE THE CAMP',
      brief: 'A camouflaged camp somewhere in the south-west of the forest. Fog and netting hide it from the eye, but not from the thermal camera.',
      targets: [hide(-50, -79, { idle: 'crouch' }), hide(-45, -82, { idle: 'stand' }), patrol([[-60, -70], [-38, -68], [-34, -88], [-58, -92]], { loop: true }), sneak([[-30, -72], [-28, -96]]), hide(-41, -71, { idle: 'prone' }), { type: 'crates', x: -52, z: -84, yaw: 0.4 }] },
    { id: 'canopy', kind: 'kamikaze', name: 'Eyes in the Trees', drones: 6, need: 7, time: 480, par: 220, markers: 'spot', objective: 'ELIMINATE SOLDIERS',
      brief: 'Climbers in the old trees and men flat in the bushes, spread over the whole forest. Seven of the eight will do.',
      targets: [...MW_TREES.map((t) => treeClimb(t)), hide(20, 66, { idle: 'prone' }), hide(-14, 26, { idle: 'prone' }), crawl([[40, -20], [54, -36]]), crawl([[-20, -30], [-36, -14]]), hide(63.5, -52, { idle: 'crouch', yaw: 0.5 })] },
  ],
};

// ---------------------------------------------------------------- Dune Sea
const DS_WRECK = [20, -40], DS_POST = [-74, -78];
const dune = (x, z, n) => { // long crests with a gentle windward side and a steep lee
  const w = (z + x * 0.35 + 16 * n(x * 0.006, z * 0.006) + 5 * n(x * 0.02, z * 0.02)) / 46, f = w - Math.floor(w);
  return 6.5 * (f < 0.72 ? smoothstep(0, 0.72, f) : 1 - smoothstep(0.72, 1, f)) * (0.65 + 0.5 * n(x * 0.008 + 9, z * 0.008));
};

export const DUNE_SEA = {
  id: 'dunesea', military: 'kamikaze', hunt: true, vision: 'night', palette: 'desert',
  name: 'Dune Sea',
  desc: 'Endless dunes under a bright moon, with the broken hull of a cargo plane half buried in the sand. The crests hide everything behind them.',
  color: '#d9b36a', seed: 353,
  env: { ...NIGHT, wind: 'breezy', elevation: 28, azimuth: 60, fog: 0x101319, fogDensity: 0.0028, sunIntensity: 0.6, clouds: 0, visionGain: 16 },
  spawn: { x: 0, z: 140, yaw: 0 },
  cover: { pos: [36, 8, -14], look: [17, 3, -44], fov: 58, mission: 0, advance: 5, vision: 'night' },
  circuits: [], freestyle: [],
  height(x, z, n) {
    let h = dune(x, z, n) + fbm(n, x * 0.005, z * 0.005, 2) * 5;
    h = flatten(h, x, z, 0, 140, 15, 16, 3);
    h = flatten(h, x, z, ...DS_WRECK, 14, 16, 2);
    h = flatten(h, x, z, ...DS_POST, 12, 14, 4);
    return h + far(x, z, n, 230, 440, 45);
  },
  layers: [Tex.sand, Tex.dirt, Tex.rock], tile: [0.22, 0.3, 0.1],
  noGrass: () => true,
  splat(x, z, y, o, n) { const d = smoothstep(0.55, 0.9, n(x * 0.02, z * 0.02)) * 0.3; o[0] = 1 - d; o[1] = d; o[2] = 0; },
  build(ctx) {
    const { kit, M, h } = ctx;
    launch(ctx, 0, 140);
    // cargo plane: open hull rings with skin panels, a wing and the tail
    const [wx, wz] = DS_WRECK, y = h(wx, wz);
    for (let i = 0; i < 9; i++) {
      const z = wz - 10 + i * 2.6;
      for (let k = 0; k < 9; k++) {
        const a0 = (k / 9) * Math.PI, a1 = ((k + 1) / 9) * Math.PI, p = (a) => [wx + Math.cos(a) * 2.7, y + 0.2 + Math.sin(a) * 3, z];
        kit.beam({ a: p(a0), b: p(a1), r: 0.07, mat: M.steelDark, collide: false });
        const am = (a0 + a1) / 2;
        if (i < 8 && (i * 7 + k * 5) % 4) kit.boxR({ x: wx + Math.cos(am) * 2.75, y: y + 0.2 + Math.sin(am) * 3.05, z: z + 1.3, sx: 1.06, sy: 0.05, sz: 2.55, rz: am + Math.PI / 2, mat: M.metal, collide: false });
      }
      if (i < 8) for (const s of [-1, 1]) ctx.cw.addBox(wx + s * 2.6, y + 1.2, z + 1.3, 0.15, 1.2, 1.3);
    }
    kit.boxR({ x: wx + 11, y: y + 1.0, z: wz + 2, sx: 15, sy: 0.35, sz: 3.4, ry: 0.25, rz: 0.1, mat: M.metal, collide: true });
    kit.boxR({ x: wx - 1, y: y + 3.2, z: wz - 17, sx: 0.3, sy: 6, sz: 3.6, rx: -0.2, rz: 0.25, mat: M.metal, collide: true });
    for (const [dx, dz, a] of [[-9, 6, 0.4], [-7, -8, 1.2], [8, 14, 0.8]]) kit.box({ x: wx + dx, z: wz + dz, sx: 1.4, sy: 1.1, sz: 1.4, yaw: a, mat: M.wood });
    // desert post
    const [px, pz] = DS_POST;
    house(ctx, px, pz, { w: 8, d: 8, H: 3.2, hollow: true });
    watchTower(ctx, px + 11, pz + 6, 6); ladder(ctx, px + 11, pz + 7.95, 6.2);
    for (const [dx, dz, a] of [[-7, 9, 0], [0, 10, 0], [-10, 0, 1.57]]) sandbags(ctx, px + dx, pz + dz, 4, a);
    campfire(ctx, px + 3, pz + 13);
    wreck(ctx, -30, 40, 0.5); wreck(ctx, 66, 30, 2, 'tank'); wreck(ctx, 78, -92, 1);
    ctx.forest('rock', 110, 20, 260, 0, (x, z) => Math.hypot(x - wx, z - wz) > 12 && Math.hypot(x - px, z - pz) > 14);
    ctx.forest('dead', 26, 30, 240, 0, (x, z) => Math.hypot(x - wx, z - wz) > 18 && Math.hypot(x - px, z - pz) > 18);
  },
  missions: [
    { id: 'wreck', kind: 'kamikaze', name: 'The Wreck', drones: 5, time: 360, par: 140, markers: 'near', objective: 'CLEAR THE CRASH SITE',
      brief: 'Six soldiers are stripping a crashed cargo plane. Two are inside the hull: fly in through the open end.',
      targets: [hide(20, -38, { idle: 'stand' }), hide(20.6, -46, { idle: 'crouch' }), patrol([[10, -28], [8, -50], [18, -58]]), patrol([[30, -30], [38, -46]]), sneak([[4, -40], [-8, -52]]), hide(24, -24, { idle: 'crouch' })] },
    { id: 'column', kind: 'kamikaze', name: 'Dune Column', drones: 6, time: 420, par: 170, markers: 'spot', objective: 'STOP THE COLUMN',
      brief: 'A column on foot is crossing the crests with a light vehicle. They drop flat behind the dunes when they hear you.',
      targets: [...[0, 1, 2, 3, 4].map((i) => patrol([[-90 + i * 9, 10 + (i % 2) * 5], [-30 + i * 9, 26 + (i % 2) * 5], [40 + i * 8, 10 + (i % 2) * 5]], { pause: 1 })), { type: 'jeep', x: 0, z: 0, path: { pts: [[-95, 0], [-30, 14], [60, 0]], loop: false, speed: 4 } }] },
    { id: 'post', kind: 'kamikaze', name: 'Desert Post', drones: 6, time: 420, par: 190, markers: 'spot', objective: 'ELIMINATE THE POST',
      brief: 'An outpost in the north-west: one climbing the tower, one inside the house, others crawling on the dunes around it.',
      targets: [S([[DS_POST[0] + 11, DS_POST[1] + 8.25]], { climb: { h: 5.6, yaw: Math.PI }, idle: 'climb' }), hide(DS_POST[0], DS_POST[1], { idle: 'crouch', protected: true }), hide(DS_POST[0] + 5, DS_POST[1] + 14.5), crawl([[-52, -50], [-44, -66]]), crawl([[-96, -56], [-104, -74]]), patrol([[-62, -90], [-88, -92], [-90, -70]], { loop: true })] },
  ],
};

// ---------------------------------------------------------------- Scorpion Gorge
const gx = (z) => 30 * Math.sin(z * 0.013 + 0.6) + 9 * Math.sin(z * 0.034);
const RIM = 24;
const cliff = (z, sd, o) => sneak([[gx(z) + sd * 13, z], [gx(z) + sd * 32, z + 3]], { pause: 2.5, ...o }); // floor to rim and back

export const SCORPION_GORGE = {
  id: 'scorpion', military: 'kamikaze', hunt: true, vision: 'thermal', palette: 'desert',
  name: 'Scorpion Gorge',
  desc: 'A red rock gorge at sunset. Soldiers climb its walls, hide on the ledges between boulders and hold a rope bridge over the drop.',
  color: '#e0673c', seed: 367,
  env: { wind: 'breezy', elevation: 7, azimuth: 262, turbidity: 6, rayleigh: 2.6, fog: 0xd9a582, fogDensity: 0.003, sunIntensity: 2.6, exposure: 0.75, visionGain: 0.8 },
  spawn: { x: gx(150), z: 150, yaw: 0 },
  cover: { pos: [gx(30) + 10, 13, 34], look: [gx(4) - 18, 9, 4], fov: 62, mission: 0, advance: 13, vision: 'thermal' },
  circuits: [], freestyle: [],
  height(x, z, n) {
    const d = Math.abs(x - gx(z)) + fbm(n, x * 0.035, z * 0.035, 2) * 2.5;
    // two steep steps with a ledge in between
    let h = 9 * smoothstep(13, 19, d) + (RIM - 9) * smoothstep(23, 33, d);
    h += smoothstep(34, 60, d) * (3 + fbm(n, x * 0.01, z * 0.01, 3) * 7 + smoothstep(0.35, 0.6, fbm(n, x * 0.007 + 5, z * 0.007, 3)) * 22);
    h += fbm(n, x * 0.06, z * 0.06, 2) * 0.4;
    h = flatten(h, x, z, gx(150), 150, 9, 5, 0.5);
    return h + far(x, z, n, 250, 450, 90);
  },
  layers: [Tex.rock, Tex.sand, Tex.dirt], tile: [0.08, 0.22, 0.3],
  groundTint: [1.8, 0.72, 0.46], grassLayer: 2, noGrass: () => true,
  splat(x, z, y, o, n, corr, h) {
    const rock = smoothstep(0.4, 0.8, slopeAt(h, x, z)), dirt = (1 - rock) * smoothstep(0.2, 0.6, n(x * 0.02, z * 0.02)) * 0.5;
    o[0] = rock; o[1] = 1 - rock - dirt; o[2] = dirt;
  },
  build(ctx) {
    const { kit, M, h } = ctx;
    const sx = gx(150);
    tent(ctx, sx - 7, 158, 0.2); for (const i of [-1, 1]) sandbags(ctx, sx + i * 3, 143, 2.4, 0); flag(ctx, sx + 5, 156, '#2a5d8a');
    // rope bridge between the rims
    const bz = -36, x0 = gx(bz) - 34, x1 = gx(bz) + 34, y = Math.max(h(x0, bz), h(x1, bz)) + 0.1;
    const N = 46, P = (k) => { const t = k / N; return [x0 + (x1 - x0) * t, y - 5 * 4 * t * (1 - t) * 0.6]; };
    for (let k = 0; k < N; k++) {
      const [ax, ay] = P(k), [bx, by] = P(k + 1);
      kit.boxR({ x: (ax + bx) / 2, y: (ay + by) / 2, z: bz, sx: 1.25, sy: 0.08, sz: 1.5, rz: Math.atan2(by - ay, bx - ax), mat: M.wood, collide: true });
      for (const s of [-0.8, 0.8]) kit.beam({ a: [ax, ay + 1, bz + s], b: [bx, by + 1, bz + s], r: 0.03, mat: M.woodDark, collide: false });
    }
    for (const x of [x0, x1]) for (const s of [-0.9, 0.9]) kit.cyl({ x, z: bz + s, r: 0.14, h: 2, mat: M.woodDark });
    // ropes hanging down the walls next to the climbers
    for (const [z, s] of [[2, -1], [-18, 1], [46, 1]]) for (let k = 0; k < 9; k++) {
      const u = 12 + k * 2.4, v = u + 2.4, xa = gx(z) + s * u, xb = gx(z) + s * v;
      kit.beam({ a: [xa, h(xa, z) + 0.12, z + 0.9], b: [xb, h(xb, z) + 0.12, z + 0.9], r: 0.03, mat: M.wood, collide: false });
    }
    wreck(ctx, gx(80) + 5, 80, 0.4); wreck(ctx, gx(-90) - 4, -90, 1.8, 'tank');
    campNet(ctx, gx(-110), -112, 0.2, 13, 10, 3.4);
    const free = (x, z) => Math.hypot(x - sx, z - 150) > 16 && Math.abs(z - bz) > 3;
    ctx.forest('rock', 420, 8, 220, 0, (x, z) => free(x, z) && Math.abs(x - gx(z)) < 60 && slopeAt(h, x, z) < 0.8);
    ctx.forest('dead', 45, 20, 230, 0, (x, z) => free(x, z) && Math.abs(x - gx(z)) > 38);
    ctx.forest('bush', 90, 20, 200, 0, (x, z) => free(x, z) && slopeAt(h, x, z) < 0.6);
  },
  missions: [
    { id: 'climbers', kind: 'kamikaze', name: 'Wall Climbers', drones: 5, time: 360, par: 150, markers: 'near', objective: 'STOP THE CLIMBERS',
      brief: 'Five soldiers are scaling the gorge walls. Warm bodies on cooling rock: hit them before they reach the rim.',
      targets: [cliff(2, -1), cliff(-18, 1), cliff(46, 1), cliff(24, -1, { pause: 1 }), cliff(-8, -1)] },
    { id: 'ledges', kind: 'kamikaze', name: 'Among the Boulders', drones: 6, need: 6, time: 420, par: 190, markers: 'spot', objective: 'CLEAR THE LEDGES',
      brief: 'Soldiers lie flat on the ledges halfway up both walls. Look along the rock, not down at it. Six out of seven.',
      targets: [[70, -1], [52, 1], [28, -1], [6, 1], [-22, -1], [-50, 1], [-70, -1]].map(([z, s], i) => (i % 3 === 2 ? crawl([[gx(z) + s * 21, z], [gx(z - 9) + s * 21, z - 9]]) : hide(gx(z) + s * 21, z, { idle: i % 2 ? 'prone' : 'crouch' }))) },
    { id: 'gorgecamp', kind: 'kamikaze', name: 'End of the Gorge', drones: 6, time: 480, par: 210, markers: 'spot', objective: 'ELIMINATE THE CAMP',
      brief: 'Follow the gorge to its northern end. A netted camp, a patrol and a supply truck are waiting there.',
      targets: [hide(gx(-110) - 2, -111), hide(gx(-110) + 3, -114, { idle: 'stand' }), patrol([[gx(-86) + 4, -86], [gx(-104) - 6, -104], [gx(-126), -126]]), sneak([[gx(-66), -66], [gx(-80) - 5, -80]]), cliff(-100, 1), { type: 'truck', x: gx(-128) + 4, z: -130, yaw: 0.2 }] },
  ],
};

// ---------------------------------------------------------------- Oasis Outpost
const OA = [0, -40], WATER = 0; // pond
const OA_HOUSES = [[-34, -22, 9, 9, 1], [-40, -46, 9, 8, 2], [34, -26, 10, 9, 1], [38, -52, 8, 9, 2], [-14, -78, 10, 8, 1], [16, -80, 9, 9, 1, true]];
const GROUND = 1.6, roofY = (i) => GROUND - 0.2 + 3.2 * OA_HOUSES[i][4] + 0.3;
const pond = (x, z) => Math.hypot((x - OA[0]) / 17, (z - OA[1]) / 13);
const oaClear = (x, z) => pond(x, z) > 1.15 && Math.hypot(x, z - 135) > 20 && OA_HOUSES.every(([hx, hz, w, d]) => Math.abs(x - hx) > w / 2 + 2.2 || Math.abs(z - hz) > d / 2 + 2.8);

export const OASIS = {
  id: 'oasis', military: 'kamikaze', hunt: true, vision: 'thermal', palette: 'desert',
  name: 'Oasis Outpost',
  desc: 'Mud-brick houses around a palm oasis at night. Soldiers on the roofs and ladders, between the palms and behind the walls.',
  color: '#4fc3b0', seed: 389, water: WATER,
  env: { ...NIGHT, wind: 'calm', elevation: 50, azimuth: 200, fog: 0x0e1218, fogDensity: 0.003, clouds: 0, visionGain: 16 },
  spawn: { x: 0, z: 135, yaw: 0 },
  cover: { pos: [-20, 11, -2], look: [-39, 4, -36], fov: 60, mission: 0, advance: 4, vision: 'thermal' },
  circuits: [], freestyle: [],
  height(x, z, n) {
    const r = Math.hypot(x, z + 45);
    let h = (dune(x, z, n) + 1.5) * smoothstep(70, 110, r) + GROUND * (1 - smoothstep(70, 110, r));
    h -= 3.2 * (1 - smoothstep(0.55, 1.12, pond(x, z)));
    h = flatten(h, x, z, 0, 135, 14, 14, 3);
    return Math.max(h, r > 60 ? 0.6 : -9) + far(x, z, n, 230, 440, 45);
  },
  layers: [Tex.sand, Tex.grass, Tex.dirt], tile: [0.22, 0.3, 0.3],
  grassLayer: 1, grassTint: '#7a8a3c',
  splat(x, z, y, o, n) {
    const g = (1 - smoothstep(1.15, 1.9, pond(x, z) + n(x * 0.06, z * 0.06) * 0.25)), d = (1 - g) * (1 - smoothstep(45, 70, Math.hypot(x, z + 45))) * 0.5;
    o[0] = 1 - g - d; o[1] = g; o[2] = d;
  },
  build(ctx) {
    const { scene, kit, M, h } = ctx;
    launch(ctx, 0, 135);
    const wm = waterMesh(WATER, 44, ...OA, 0x16323a, 0.9); scene.add(wm); ctx.updaters.push((t) => wm.userData.update(t));
    const mud = new THREE.MeshStandardMaterial({ color: 0xb58f62, roughness: 0.96, map: Tex.concrete().map }); mud.userData.tile = 4;
    for (const [x, z, w, d, floors, hollow] of OA_HOUSES) {
      house(ctx, x, z, { w, d, H: 3.2, floors, hollow, mat: mud });
      const y = GROUND - 0.2 + 3.2 * floors + 0.3; // parapet
      for (const [dx, dz, sx, sz] of [[0, -d / 2, w, 0.25], [-w / 2, 0, 0.25, d], [w / 2, 0, 0.25, d]]) kit.box({ x: x + dx, y: y + 0.3, z: z + dz, sx, sy: 0.6, sz, mat: mud, ground: false });
    }
    for (const i of [0, 3]) { const [x, z, , d, f] = OA_HOUSES[i]; ladder(ctx, x, z + d / 2 + 0.35, 3.2 * f + 0.6, GROUND); }
    for (const [x, z, sx, sz] of [[-22, -8, 16, 0.4], [24, -8, 18, 0.4], [-52, -34, 0.4, 20], [52, -40, 0.4, 22], [0, -94, 26, 0.4]]) kit.box({ x, z, sx, sy: 1.5, sz, mat: mud });
    campfire(ctx, -22, -60);
    container(ctx, 28, -70, 0.3, 0x8a7a55); wreck(ctx, 14, 20, 0.6); wreck(ctx, -60, 30, 1.9);
    ctx.forest('palm', 90, 0, 95, 0, (x, z) => oaClear(x, z) && pond(x, z) < 3.2);
    ctx.forest('bush', 120, 0, 110, 0, (x, z) => oaClear(x, z) && pond(x, z) < 3);
    ctx.forest('rock', 80, 60, 260, 0, oaClear);
  },
  missions: [
    { id: 'rooftops', kind: 'kamikaze', name: 'Rooftops', drones: 5, time: 360, par: 140, markers: 'near', objective: 'CLEAR THE ROOFS',
      brief: 'Four guards on the roofs and two on the ladders. On a roof they have nowhere to run.',
      targets: [[1, 0, 0], [2, 1, 1], [4, -1, 1], [5, 0, 0]].map(([i, dx, dz]) => { const [x, z] = OA_HOUSES[i]; return patrol([[x - 2.5 + dx, z + dz], [x + 2.5, z - 1]], { y: roofY(i), idle: 'crouch' }); })
        .concat([0, 3].map((i) => { const [x, z, , d, f] = OA_HOUSES[i]; return S([[x, z + d / 2 + 0.65]], { climb: { h: 3.2 * f + 0.2, yaw: Math.PI }, idle: 'climb' }); })) },
    { id: 'palms', kind: 'kamikaze', name: 'Between the Palms', drones: 6, need: 7, time: 420, par: 190, markers: 'spot', objective: 'ELIMINATE SOLDIERS',
      brief: 'They heard you coming and went to ground around the water. The thermal camera picks them out between the palms.',
      targets: [hide(-22, -36, { idle: 'prone' }), hide(23, -42, { idle: 'prone' }), hide(8, -60), sneak([[-26, -30], [-24, -52]]), sneak([[25, -34], [16, -62]]), crawl([[-10, -20], [10, -20]]), hide(-20, -57.5, { idle: 'crouch', yaw: 3 }), patrol([[-46, -20], [-48, -58], [-28, -68]], { loop: true })] },
    { id: 'commander', kind: 'kamikaze', name: 'The Commander', drones: 4, need: 1, time: 300, par: 110, markers: 'spot', objective: 'ELIMINATE THE COMMANDER',
      brief: 'The commander hides in the hollow house at the north-east end of the village. Enter through a door or a window; the walls stop the blast.',
      targets: [hide(16, -80, { name: 'Enemy commander', idle: 'crouch', protected: true })] },
  ],
};
