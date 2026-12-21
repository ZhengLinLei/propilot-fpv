// Frostpeak: a snowy ski resort. A long mountain slope with a moving chairlift, a big ski jump,
// chalets, a frozen lake, cliffs to dive and falling snow.
import * as THREE from 'three';
import { fbm, ridged, smoothstep } from '../../core/noise.js';
import { Tex } from '../../core/textures.js';
import { slopeAt } from '../mapUtil.js';
import { WIND_NOW } from '../../core/weather.js';

const LIFT = { x: -34, z0: 104, z1: -150 };
const LAKE = { x: 92, z: 70, r: 30 };
const JUMP = { x: 64, zTop: -46, zTake: 6 };
const pisteX = (z) => 6 * Math.sin(z * 0.02);

export const ALPINE = {
  id: 'alpine',
  name: 'Frostpeak Resort',
  desc: 'Snowy ski resort: a moving chairlift, a giant ski jump, chalets, a frozen lake, cliffs and falling snow.',
  color: '#8fd3ff',
  seed: 131,
  env: { wind: 'breezy', elevation: 26, azimuth: 150, turbidity: 2.4, rayleigh: 1.9, fog: 0xd7e3ee, fogDensity: 0.0018, sunIntensity: 3.0, exposure: 0.62 },
  spawn: { x: 14, z: 128, yaw: 0 },
  cover: { pos: [70, 30, 150], look: [-6, 50, -40], fov: 60 },
  noGrass: () => true,
  freestyle: [{ type: 'mast', at: [118, -10] }, { type: 'turbine', rMin: 120, rMax: 200 }, { type: 'watertower', at: [-80, 120] }, { type: 'pylons', rMin: 120, rMax: 200 }],
  freestyleAvoid: (x, z) => Math.abs(x - LIFT.x) < 14 || (Math.abs(x - JUMP.x) < 12 && z > JUMP.zTop - 10 && z < JUMP.zTake + 30),
  circuits: [
    { id: 'slalom', name: 'Slalom & Lift', color: '#21d4fd', start: 'ring', laps: 1, gates: [
      { x: pisteX(-130), z: -130, alt: 1 }, { x: pisteX(-100) + 14, z: -100, alt: 1 }, { x: pisteX(-70) - 14, z: -70, alt: 1 }, { x: pisteX(-40) + 14, z: -40, alt: 1 },
      { x: pisteX(-10) - 14, z: -10, alt: 1 }, { x: pisteX(20) + 14, z: 20, alt: 1 }, { x: pisteX(50) - 12, z: 50, alt: 1 }, { x: 4, z: 92, alt: 1.5 },
      { x: LIFT.x + 9, z: 60, alt: 8, noLegs: true }, { x: LIFT.x + 9, z: -20, alt: 10, noLegs: true }, { x: LIFT.x + 9, z: -100, alt: 10, noLegs: true },
    ] },
    { id: 'summit', name: 'Summit Chase', color: '#ff8a1f', start: 'pad', laps: 1, gates: [
      { x: 30, z: 96, alt: 1 }, { x: JUMP.x, z: 30, alt: 1.5 }, { x: JUMP.x, z: -16, alt: 3, noLegs: true, w: 3, h: 2.4 }, { x: 110, z: -90, alt: 3 },
      { x: 60, z: -170, alt: 4 }, { x: -20, z: -178, alt: 3 }, { x: -90, z: -110, alt: 2 }, { x: -96, z: 0, alt: 2 }, { x: LAKE.x - 6, z: LAKE.z + 6, alt: 1.5 },
    ] },
  ],
  height(x, z, n) {
    const rise = smoothstep(96, -215, z);
    const valley = 0.0012 * x * x * smoothstep(80, -120, z);
    let h = 142 * rise + valley + fbm(n, x * 0.01, z * 0.01, 4) * (3 + 8 * rise) + fbm(n, x * 0.05, z * 0.05, 2) * 0.5;
    // cliffs / rock bands on the flanks
    h += smoothstep(55, 95, Math.abs(x)) * rise * 26 * (0.5 + ridged(n, x * 0.02, z * 0.02, 3));
    // big peaks behind and around
    const r = Math.hypot(x, z);
    h += smoothstep(220, 420, r) * (40 + 170 * ridged(n, x * 0.0035, z * 0.0035, 4));
    // frozen lake
    const dl = Math.hypot(x - LAKE.x, z - LAKE.z);
    if (dl < LAKE.r + 14) h = h * smoothstep(LAKE.r - 2, LAKE.r + 14, dl) + (-0.6) * (1 - smoothstep(LAKE.r - 2, LAKE.r + 14, dl));
    return h;
  },
  layers: [Tex.rock, Tex.snow, Tex.dirt],
  tile: [0.12, 0.18, 0.3],
  groundTint: [1.22, 0.92, 1.08],
  splat(x, z, y, o, n, corr, h) {
    const sl = slopeAt(h, x, z);
    const rock = smoothstep(1.05, 1.6, sl + n(x * 0.08, z * 0.08) * 0.15);
    const road = (1 - smoothstep(2.5, 4, Math.abs(z - 116 - 4 * Math.sin(x * 0.05)))) * (Math.abs(x) < 70 ? 1 : 0) * 0.85;
    o[1] = (1 - rock) * (1 - road); o[0] = rock * (1 - road); o[2] = road;
  },
  build(ctx) {
    const { kit, M, h, rng, cw, scene } = ctx;
    const wood = M.woodDark, roof = M.roofGrey;
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f8fc, roughness: 0.85 });
    snowMat.userData.tile = 4;

    // chalets in the village: wooden walls, steep snowy gable roofs, balconies
    const chalet = (x, z, yaw, w, d, H) => {
      const gy = Math.min(h(x - w / 2, z - d / 2), h(x + w / 2, z + d / 2), h(x, z)) - 0.2;
      kit.box({ x, y: gy - 0.6, z, sx: w + 0.4, sy: 1.2, sz: d + 0.4, yaw, mat: M.concrete, ground: false, ...{ y: gy } });
      kit.box({ x, y: gy + 0.6 + H / 2, z, sx: w, sy: H, sz: d, yaw, mat: wood, ground: false });
      const c = Math.cos(yaw), s = Math.sin(yaw);
      for (const sd of [-1, 1]) {
        const lx = sd * w * 0.27;
        kit.boxR({ x: x + lx * c, y: gy + 0.6 + H + w * 0.2, z: z - lx * s, sx: w * 0.62, sy: 0.35, sz: d + 1.6, rx: 0, ry: yaw, rz: -sd * 0.72, mat: snowMat, collide: true });
      }
      kit.box({ x: x + (d / 2 + 0.7) * s, y: gy + 0.6 + 3.1, z: z + (d / 2 + 0.7) * c, sx: w * 0.8, sy: 0.15, sz: 1.4, yaw, mat: wood, ground: false, ...{ y: gy + 3.7 } });
      kit.box({ x: x - w * 0.3 * c, y: gy + H + 2, z: z + w * 0.3 * s, sx: 0.8, sy: 3, sz: 0.8, yaw, mat: M.concrete, ground: false, ...{ y: gy + 0.6 + H + 1.6 } });
    };
    const village = [[-6, 140, 0.1, 9, 8, 5], [18, 150, -0.2, 8, 7, 4.5], [40, 136, 0.3, 10, 8, 5.5], [-28, 128, -0.1, 8, 8, 4.5], [58, 112, 0.5, 7, 7, 4], [-52, 146, 0.2, 9, 7, 5], [30, 168, 0, 12, 9, 6]];
    for (const v of village) chalet(...v);
    // big hotel
    chalet(-74, 92, 0.15, 22, 12, 11);

    // chairlift: stations, towers, cables
    const towers = [];
    const L = LIFT.z0 - LIFT.z1;
    for (let z = LIFT.z0 - 16; z > LIFT.z1 + 10; z -= 30) towers.push(z);
    const topY = (z) => h(LIFT.x, z) + 11;
    for (const z of towers) {
      const y = h(LIFT.x, z);
      kit.cyl({ x: LIFT.x, z, r: 0.42, h: 11.2, mat: M.steelDark });
      kit.box({ x: LIFT.x, y: y + 11, z, sx: 6.4, sy: 0.4, sz: 0.5, mat: M.yellowSteel, ground: false, ...{ y: y + 11.2 } });
      for (const sd of [-1, 1]) kit.cyl({ x: LIFT.x + sd * 2.8, y: y + 11.3, z, r: 0.35, h: 0.25, mat: M.black, ground: false, collide: false });
    }
    const station = (z, gy) => {
      kit.box({ x: LIFT.x, y: gy, z, sx: 10, sy: 6, sz: 12, mat: wood, ground: false, ...{ y: gy + 3 } });
      kit.boxR({ x: LIFT.x, y: gy + 7.2, z, sx: 12, sy: 0.4, sz: 14, rx: 0, ry: 0, rz: 0, mat: snowMat, collide: true });
      kit.cyl({ x: LIFT.x, y: gy + 7.5, z, r: 3.2, h: 0.6, mat: M.yellowSteel, ground: false, collide: false });
    };
    station(LIFT.z0, h(LIFT.x, LIFT.z0));
    station(LIFT.z1, h(LIFT.x, LIFT.z1));
    const cablePts = [[LIFT.z0, h(LIFT.x, LIFT.z0) + 7.6], ...towers.map((z) => [z, topY(z) + 0.4]), [LIFT.z1, h(LIFT.x, LIFT.z1) + 7.6]];
    for (const sd of [-1, 1]) for (let i = 0; i < cablePts.length - 1; i++) {
      const [za, ya] = cablePts[i], [zb, yb] = cablePts[i + 1];
      kit.beam({ a: [LIFT.x + sd * 2.8, ya, za], b: [LIFT.x + sd * 2.8, yb, zb], r: 0.04, mat: M.black, seg: 4 });
    }
    ctx.addStunts([{ name: 'Lift Cable Thread', pts: 400, c: [0, 0, 0], axis: 'z', w: 4.4, h: 3 }], LIFT.x, towers[3], 0, topY(towers[3]) - 2.2);
    // chairs: moving instanced seats on the cable loop
    {
      const chairG = new THREE.Group();
      const seat = new THREE.BoxGeometry(1.8, 0.12, 0.7), back = new THREE.BoxGeometry(1.8, 0.7, 0.1), bar = new THREE.CylinderGeometry(0.03, 0.03, 2.2, 5);
      const mat = new THREE.MeshStandardMaterial({ color: 0x2a4a7a, roughness: 0.6, metalness: 0.4 });
      const N = 34;
      const im = [seat, back, bar].map((g) => { const m = new THREE.InstancedMesh(g, g === bar ? M.steelDark : mat, N); m.castShadow = true; chairG.add(m); return m; });
      scene.add(chairG);
      const pathY = (z) => { for (let i = 0; i < cablePts.length - 1; i++) { const [za, ya] = cablePts[i], [zb, yb] = cablePts[i + 1]; if (z <= za && z >= zb) return ya + (yb - ya) * ((za - z) / (za - zb)) - 0.25 * Math.sin(((za - z) / (za - zb)) * Math.PI); } return cablePts[0][1]; };
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
      ctx.updaters.push((t) => {
        for (let i = 0; i < N; i++) {
          let u = ((t * 2.4) / (2 * L) + i / N) % 1;
          const up = u < 0.5; const f = up ? u * 2 : (u - 0.5) * 2;
          const z = up ? LIFT.z0 - f * L : LIFT.z1 + f * L;
          const x = LIFT.x + (up ? 2.8 : -2.8);
          const y = pathY(z);
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), up ? Math.PI : 0);
          p.set(x, y - 1.1, z); m4.compose(p, q, s1); im[2].setMatrixAt(i, m4);
          p.set(x, y - 2.25, z); m4.compose(p, q, s1); im[0].setMatrixAt(i, m4);
          p.set(x, y - 1.9, z + (up ? 0.32 : -0.32)); m4.compose(p, q, s1); im[1].setMatrixAt(i, m4);
        }
        for (const m of im) m.instanceMatrix.needsUpdate = true;
      });
    }

    // ski jump: inrun on a steel trestle, takeoff table, landing hill follows the slope
    {
      const x = JUMP.x, zA = JUMP.zTop, zB = JUMP.zTake;
      const yA = h(x, zA) + 30, yB = h(x, zB) + 5;
      const N = 26;
      for (let i = 0; i < N; i++) {
        const t0 = i / N, t1 = (i + 1) / N;
        const za = zA + (zB - zA) * t0, zb = zA + (zB - zA) * t1;
        const bend = (t) => (t > 0.75 ? (t - 0.75) ** 2 * 18 : 0);
        const ya = yA + (yB - yA) * t0 + bend(t0) * 0.3, yb = yA + (yB - yA) * t1 + bend(t1) * 0.3;
        const pitch = Math.atan2(ya - yb, zb - za);
        kit.boxR({ x, y: (ya + yb) / 2, z: (za + zb) / 2, sx: 4.2, sy: 0.4, sz: Math.hypot(zb - za, ya - yb) + 0.05, rx: pitch, ry: 0, rz: 0, mat: snowMat });
        cw.addBox(x, (ya + yb) / 2, (za + zb) / 2, 2.1, 0.3, (zb - za) / 2, 0);
        for (const sd of [-1, 1]) kit.box({ x: x + sd * 2.2, y: (ya + yb) / 2 + 0.5, z: (za + zb) / 2, sx: 0.15, sy: 1.0, sz: zb - za, mat: wood, ground: false, collide: false });
        if (i % 3 === 0) for (const sd of [-1, 1]) { const gy = h(x + sd * 1.8, za); if (ya - gy > 1.5) kit.beam({ a: [x + sd * 1.8, gy, za], b: [x + sd * 1.8, ya - 0.2, za], r: 0.16, mat: M.steelDark }); }
      }
      kit.box({ x, y: h(x, zA) + 30, z: zA - 4, sx: 6, sy: 6, sz: 6, mat: wood, ground: false, ...{ y: yA + 2.6 } });
      ctx.addStunts([{ name: 'Ski Jump Gap', pts: 350, c: [0, 0, 0], axis: 'z', w: 3, h: 4 }], x, zA + (zB - zA) * 0.5, 0, h(x, zA + (zB - zA) * 0.5) + 2.2);
      // judges tower
      kit.box({ x: x + 16, z: zB + 30, sx: 5, sy: 12, sz: 5, mat: M.concrete });
      kit.box({ x: x + 16, y: 12, z: zB + 30, sx: 6.5, sy: 3, sz: 6.5, mat: M.white });
    }

    // frozen lake (ice sheet) with a little pier
    {
      const ice = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r + 2, 48), new THREE.MeshStandardMaterial({ color: 0xd8eef8, roughness: 0.55, metalness: 0, emissive: 0x6d8796, emissiveIntensity: 0.35 }));
      ice.rotation.x = -Math.PI / 2; ice.position.set(LAKE.x, -0.52, LAKE.z); ice.receiveShadow = true; scene.add(ice);
      for (let i = 0; i < 4; i++) kit.box({ x: LAKE.x - LAKE.r - 2 + i * 2.2, y: 0.2, z: LAKE.z - 10, sx: 2.2, sy: 0.25, sz: 2, mat: M.wood });
    }

    // rock spires to gap on the flanks
    for (const [x, z, H] of [[-112, -60, 22], [-104, -66, 18], [122, -120, 26], [130, -112, 20], [-70, -200, 30]]) {
      const y = h(x, z);
      kit.cyl({ x, y: -2, z, r: 3.4, rTop: 2.2, h: H * 0.6 + 2, mat: M.rock, seg: 9 });
      kit.cyl({ x: x + 0.6, y: H * 0.6, z, r: 2.4, rTop: 1.1, h: H * 0.45, mat: M.rock, seg: 8 });
      void y;
    }
    ctx.addStunts([{ name: 'Spire Gap', pts: 300, c: [0, 8, 0], axis: 'x', w: 4, h: 14 }], -108, -63, Math.atan2(-6, 8), h(-108, -63));

    // piste markers & snow fences
    for (let z = 80; z > -140; z -= 14) for (const sd of [-1, 1]) {
      const x = pisteX(z) + sd * 26;
      kit.cyl({ x, z, r: 0.05, h: 1.8, mat: sd < 0 ? M.white : M.container(0xd8202a), seg: 5, collide: false });
    }
    // forests
    ctx.forest('pine', 1100, 60, 430, 8, (x, z) => Math.abs(x - LIFT.x) > 10 && Math.abs(x - pisteX(z)) > 34 && Math.hypot(x - LAKE.x, z - LAKE.z) > LAKE.r + 6 && !(Math.abs(x - JUMP.x) < 14 && z > JUMP.zTop - 12 && z < JUMP.zTake + 40) && !(z > 100 && Math.abs(x) < 80));
    ctx.forest('rock', 140, 60, 300, 6);
  },
  async extras(ctx) {
    // falling snow around the camera
    const N = 4500, R = 40, H = 26;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * R * 2; pos[i * 3 + 1] = Math.random() * H; pos[i * 3 + 2] = (Math.random() - 0.5) * R * 2; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32; const cx = c.getContext('2d');
    const gr = cx.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); cx.fillStyle = gr; cx.fillRect(0, 0, 32, 32);
    const mat = new THREE.PointsMaterial({ size: 0.11, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0.9 });
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; ctx.scene.add(pts);
    let last = null;
    const base = new THREE.Vector3();
    ctx.updaters.push((t, cam) => {
      if (!cam) return;
      const dt = last === null ? 0 : Math.min(0.05, t - last); last = t;
      base.set(Math.floor(cam.x / 4) * 4, Math.floor(cam.y / 4) * 4, Math.floor(cam.z / 4) * 4);
      pts.position.copy(base).sub(new THREE.Vector3(0, H / 2, 0));
      for (let i = 0; i < N; i++) {
        let x = pos[i * 3] + (WIND_NOW.x * 0.7 + Math.sin(t * 0.7 + i) * 0.3) * dt, y = pos[i * 3 + 1] - 1.1 * dt, z = pos[i * 3 + 2] + (WIND_NOW.z * 0.7 + Math.cos(t * 0.6 + i * 1.3) * 0.3) * dt;
        if (y < 0) y += H; if (x > R) x -= 2 * R; if (x < -R) x += 2 * R; if (z > R) z -= 2 * R; if (z < -R) z += 2 * R;
        pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      }
      g.attributes.position.needsUpdate = true;
    });
  },
};
