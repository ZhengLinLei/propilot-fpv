// Redline Raceway: a motor circuit with drifting traffic, grandstands with crowd, pits, a footbridge,
// tyre walls and floodlights. Gates hang above the asphalt so cars pass underneath.
import * as THREE from 'three';
import { fbm, ridged, smoothstep } from '../../core/noise.js';
import { Tex, labelTexture } from '../../core/textures.js';
import { distanceField, closedCurve } from '../mapUtil.js';
import { Traffic } from '../cars.js';

const PTS = [
  [-120, -80], [0, -82], [110, -80], [160, -55], [170, -5], [140, 30], [100, 35], [70, 60], [90, 100], [40, 125],
  [-20, 105], [-40, 60], [-80, 40], [-140, 70], [-175, 30], [-170, -40],
];
const HALF = 6;
const curve = closedCurve(PTS);
const LEN = curve.getLength();
const NS = Math.ceil(LEN);
const SP = [], ST = [];
for (let i = 0; i < NS; i++) { SP.push(curve.getPointAt(i / NS)); ST.push(curve.getTangentAt(i / NS)); }
const SK = new Float32Array(NS);
for (let i = 0; i < NS; i++) {
  const a = ST[(i - 3 + NS) % NS], b = ST[(i + 3) % NS];
  SK[i] = (a.z * b.x - a.x * b.z) / 6; // signed curvature (dθ/ds), θ = atan2(x, z)
}
let trackD = null;
const td = (x, z) => (trackD ??= distanceField([SP], 280, 2))(x, z);
// corners (for gravel traps) — outside side
const APEX = [];
for (let i = 0; i < NS; i += 6) if (Math.abs(SK[i]) > 0.014) { const t = ST[i], s = -Math.sign(SK[i]); APEX.push([SP[i].x + t.z * s * 14, SP[i].z - t.x * s * 14]); }
const nearApex = (x, z) => { let b = 1e9; for (const [ax, az] of APEX) { const d = (ax - x) ** 2 + (az - z) ** 2; if (d < b) b = d; } return Math.sqrt(b); };

const at = (u) => { const i = Math.floor(u * NS) % NS; const t = ST[i]; return { x: SP[i].x, z: SP[i].z, yaw: Math.atan2(-t.x, -t.z) }; };
const nearest = (x, z) => { let b = 1e9, bi = 0; for (let i = 0; i < NS; i++) { const d = (SP[i].x - x) ** 2 + (SP[i].z - z) ** 2; if (d < b) { b = d; bi = i; } } return bi / NS; };
const U_BRIDGE = nearest(-30, 84);
const trackGate = (u) => { const p = at(u); return { x: p.x, z: p.z, yaw: p.yaw, alt: 2.7, w: 11, h: 3.1 }; };

export const TRACK = {
  id: 'track',
  freestyle: [{ type: 'crane' }, { type: 'bando' }, { type: 'mast' }, { type: 'billboard', ad: ['REDLINE', 'RACE DAY EVERY DAY'], adBg: ['#7a0d10', '#e5383b'] }, { type: 'pylons' }, { type: 'skatepark' }, { type: 'overpass' }, { type: 'balloon', colors: ['#e5383b', '#ffffff'] }, { type: 'stack' }],
  freestyleAvoid: (x, z) => td(x, z) < 22 || (z < -40 && z > -115 && x > -100 && x < 50),
  name: 'Redline Raceway',
  desc: 'Motor circuit with cars drifting and lapping non-stop, grandstands, pits, a footbridge and tyre walls.',
  color: '#e5383b',
  seed: 89,
  env: { wind: 'breezy', elevation: 38, azimuth: 300, turbidity: 4.5, rayleigh: 1.5, fog: 0xc8d2da, fogDensity: 0.0017, sunIntensity: 3.3, exposure: 0.8 },
  spawn: { x: -30, z: -36, yaw: Math.PI },
  grassLayer: 0,
  grassTint: '#5f8a34',
  groundTint: [0.72, 1.05, 0.56],
  cover: { pos: [178, 7, -78], look: [150, 1, -22], fov: 50 },
  circuits: [
    { id: 'gp', name: 'Grand Prix Lap', color: '#21d4fd', start: 'ring', laps: 1, gates: [
      { ...trackGate(0.035), h: 3.4, w: 3.4, alt: 2.4, noLegs: true }, trackGate(0.13), trackGate(0.2), trackGate(0.29), trackGate(0.37), trackGate(0.46),
      trackGate(U_BRIDGE), trackGate(0.66), trackGate(0.75), trackGate(0.86), trackGate(0.95),
    ] },
    { id: 'infield', name: 'Infield Dash', color: '#ff8a1f', start: 'pad', laps: 2, gates: [
      { x: -60, z: -36, alt: 1 }, { x: -10, z: -52.5, onPlatform: 7.3 }, { x: 60, z: -30, alt: 1 }, { x: 112, z: 2, alt: 1 },
      { x: 40, z: 20, alt: 2 }, { x: -20, z: 30, alt: 1 }, { x: -100, z: 0, alt: 3 },
    ] },
  ],
  height(x, z, n) {
    const d = td(x, z), r = Math.hypot(x, z);
    let h = (fbm(n, x * 0.006, z * 0.006, 4) * 5 + 1.5) * smoothstep(12, 70, d);
    h += smoothstep(300, 520, r) * (25 + 120 * ridged(n, x * 0.003, z * 0.003, 4));
    return h;
  },
  noGrass: (x, z) => td(x, z) < HALF + 2.4 || (Math.abs(z + 60.5) < 10 && x > -105 && x < 70),
  layers: [Tex.grass, Tex.asphalt, Tex.dirt],
  tile: [0.3, 0.14, 0.3],
  splat(x, z, y, o, n) {
    const d = td(x, z);
    const asph = Math.max(1 - smoothstep(HALF + 0.1, HALF + 0.5, d), (1 - smoothstep(9, 10, Math.abs(z + 60.5))) * (x > -105 && x < 70 ? 1 : 0));
    const grav = (1 - smoothstep(26, 34, nearApex(x, z))) * smoothstep(7.5, 8.5, d) * (1 - smoothstep(20, 24, d));
    o[0] = (1 - asph) * (1 - grav); o[1] = asph; o[2] = grav * (1 - asph);
  },
  build(ctx) {
    const { kit, M, h, rng, cw, scene } = ctx;
    // ---- painted lines, curbs, start line ----
    const ribbon = (o1, o2, mask, mat, y = 0.025, uvLen = 2) => {
      const pos = [], uv = [];
      let acc = 0;
      for (let i = 0; i < NS; i++) {
        const j = (i + 1) % NS;
        if (!mask(i) || !mask(j)) { acc += 1; continue; }
        const v = [];
        for (const k of [i, j]) { const p = SP[k], t = ST[k], nx = t.z, nz = -t.x; v.push([p.x + nx * o1, p.z + nz * o1], [p.x + nx * o2, p.z + nz * o2]); }
        const [a, b, c, d] = v, u0 = acc / uvLen, u1 = (acc + 1) / uvLen;
        const Y = (q) => h(q[0], q[1]) + y;
        pos.push(a[0], Y(a), a[1], b[0], Y(b), b[1], c[0], Y(c), c[1], b[0], Y(b), b[1], d[0], Y(d), d[1], c[0], Y(c), c[1]);
        uv.push(u0, 0, u0, 1, u1, 0, u0, 1, u1, 1, u1, 0);
        acc += 1;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.renderOrder = 1; scene.add(m);
    };
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide });
    for (const s of [-1, 1]) ribbon(s * (HALF - 0.45), s * (HALF - 0.2), () => true, lineMat);
    const curbTex = labelTexture('curb', 64, 16, (g, w, hh) => { g.fillStyle = '#d42a24'; g.fillRect(0, 0, w / 2, hh); g.fillStyle = '#f4f4f4'; g.fillRect(w / 2, 0, w / 2, hh); });
    curbTex.wrapS = THREE.RepeatWrapping;
    const curbMat = new THREE.MeshStandardMaterial({ map: curbTex, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -3, side: THREE.DoubleSide });
    const corner = (i) => { for (let k = -14; k <= 14; k += 2) if (Math.abs(SK[(i + k + NS) % NS]) > 0.012) return true; return false; };
    for (const s of [-1, 1]) ribbon(s * (HALF - 0.1), s * (HALF + 1.3), corner, curbMat, 0.06, 3);
    {
      const chk = labelTexture('checker', 128, 32, (g, w, hh) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; g.fillRect(i * 8, j * 8, 8, 8); } });
      const p = at(0.0);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, 1.6), new THREE.MeshStandardMaterial({ map: chk, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4 }));
      m.rotation.x = -Math.PI / 2; m.rotation.z = p.yaw; m.position.set(p.x, h(p.x, p.z) + 0.03, p.z); m.receiveShadow = true; scene.add(m);
    }

    // ---- footbridge over the track ----
    {
      const p = at(U_BRIDGE), cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);
      const rx = cy, rz = -sy; // across the track
      for (const s of [-1, 1]) {
        const x = p.x + rx * s * 10, z = p.z + rz * s * 10;
        kit.box({ x, z, sx: 2.6, sy: 9.2, sz: 2.6, yaw: p.yaw, mat: M.concrete });
      }
      const gy = h(p.x, p.z);
      kit.box({ x: p.x, y: gy + 7.3, z: p.z, sx: 22.6, sy: 0.7, sz: 2.6, yaw: p.yaw, mat: M.concrete, ground: false });
      for (const s of [-1, 1]) kit.box({ x: p.x - sy * s * 1.2, y: gy + 8.2, z: p.z - cy * s * 1.2, sx: 22.6, sy: 1.1, sz: 0.1, yaw: p.yaw, mat: M.steelDark, ground: false });
      const ad = labelTexture('bridge-ad', 1024, 64, (g, w, hh) => { g.fillStyle = '#c6ff3d'; g.fillRect(0, 0, w, hh); g.fillStyle = '#0b0d10'; g.font = 'italic 900 48px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PROPILOT  FPV   ·   REDLINE RACEWAY   ·   PROPILOT  FPV', w / 2, hh / 2 + 2); });
      for (const s of [-1, 1]) {
        const b = new THREE.Mesh(new THREE.PlaneGeometry(22, 1.3), new THREE.MeshStandardMaterial({ map: ad, roughness: 0.6, emissive: 0xffffff, emissiveMap: ad, emissiveIntensity: 0.15 }));
        b.position.set(p.x - sy * s * 1.32, gy + 7.3, p.z - cy * s * 1.32); b.rotation.y = p.yaw + (s > 0 ? Math.PI : 0); scene.add(b);
      }
    }

    // ---- grandstand with crowd (south of the main straight) ----
    {
      const x0 = -90, x1 = 40, zf = -94, rows = 11;
      for (let r = 0; r < rows; r++) kit.box({ x: (x0 + x1) / 2, y: 0, z: zf - r * 0.85, sx: x1 - x0, sy: 0.9 + r * 0.5, sz: 0.85, mat: M.concrete });
      kit.box({ x: (x0 + x1) / 2, y: 0, z: zf - rows * 0.85 - 0.3, sx: x1 - x0, sy: 11.5, sz: 0.5, mat: M.roofGrey });
      for (let x = x0; x <= x1; x += 13) kit.cyl({ x, z: zf + 0.5, r: 0.18, h: 12, mat: M.white, seg: 8 });
      kit.box({ x: (x0 + x1) / 2, y: h(0, zf) + 12, z: zf - 4.6, sx: x1 - x0 + 2, sy: 0.35, sz: 11, mat: M.roofGrey, ground: false });
      // crowd
      const per = Math.floor((x1 - x0) / 0.62);
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.58, 0.26), new THREE.MeshStandardMaterial({ roughness: 0.9 }), per * rows);
      const heads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshStandardMaterial({ roughness: 0.8 }), per * rows);
      const m4 = new THREE.Matrix4(), col = new THREE.Color();
      const shirts = [0xb83a3a, 0x3a64a8, 0xdedad2, 0xc99a2e, 0x2a2a2a, 0x3d8a5a, 0x7a7f86, 0x5a4a7a, 0x9ab84a, 0x1f2a44];
      const skins = [0xe0b394, 0xc68a64, 0x8d5a3b, 0xf1c9a8, 0x5c3a24];
      let k = 0;
      for (let r = 0; r < rows; r++) for (let i = 0; i < per; i++) {
        if (rng() < 0.18) continue;
        const x = x0 + 0.4 + i * 0.62 + (rng() - 0.5) * 0.12, z = zf - r * 0.85 - 0.15 + (rng() - 0.5) * 0.1;
        const y = h((x0 + x1) / 2, zf - r * 0.85) + 0.9 + r * 0.5 + 0.29 + (rng() < 0.15 ? 0.25 : 0);
        m4.makeTranslation(x, y, z); im.setMatrixAt(k, m4); im.setColorAt(k, col.set(shirts[Math.floor(rng() * shirts.length)]).multiplyScalar(0.7 + rng() * 0.3));
        m4.makeTranslation(x, y + 0.42, z); heads.setMatrixAt(k, m4); heads.setColorAt(k, col.set(skins[Math.floor(rng() * skins.length)]));
        k++;
      }
      for (const m of [im, heads]) { m.count = k; m.castShadow = true; m.receiveShadow = true; scene.add(m); }
      let last = 0;
      ctx.updaters.push((t) => { if (t - last < 0.12) return; last = t; for (let q = 0; q < 40; q++) { const j = Math.floor(Math.random() * k), dy = (Math.random() - 0.5) * 0.05; for (const m of [im, heads]) { m.getMatrixAt(j, m4); m4.elements[13] += dy; m.setMatrixAt(j, m4); m.instanceMatrix.needsUpdate = true; } } });
    }

    // ---- pit building + control tower + pit wall ----
    {
      const z = -60.5;
      kit.box({ x: -10, y: 0, z: -52.5, sx: 100, sy: 7, sz: 8, mat: M.white });
      kit.box({ x: -10, y: 7, z: -52.5, sx: 101, sy: 0.25, sz: 9, mat: M.roofGrey });
      const doorM = new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.5, metalness: 0.4 });
      for (let x = -55; x <= 35; x += 9) kit.box({ x, y: 0, z: -56.55, sx: 7, sy: 4.4, sz: 0.1, mat: doorM, collide: false });
      kit.box({ x: -72, y: 0, z: -54, sx: 7, sy: 16, sz: 7, mat: M.white });
      kit.box({ x: -72, y: 16, z: -54, sx: 8.4, sy: 3, sz: 8.4, mat: new THREE.MeshPhysicalMaterial({ color: 0x1a2a38, roughness: 0.05, metalness: 0.6, clearcoat: 1 }) });
      kit.box({ x: -72, y: 19, z: -54, sx: 9, sy: 0.4, sz: 9, mat: M.steelDark });
      kit.box({ x: -10, y: 0, z: -71.5, sx: 190, sy: 1.1, sz: 0.6, mat: M.concrete });
      for (let x = -100; x <= 90; x += 4) kit.box({ x, y: 1.1, z: -71.5, sx: 0.08, sy: 2.4, sz: 0.08, mat: M.metal, collide: false });
      kit.box({ x: -10, y: 3.4, z: -71.5, sx: 190, sy: 0.06, sz: 0.06, mat: M.metal, collide: false });
      void z;
    }

    // ---- tyre walls on the outside of corners ----
    for (let i = 0; i < NS; i += 2) {
      if (Math.abs(SK[i]) < 0.016) continue;
      const t = ST[i], s = -Math.sign(SK[i]), p = SP[i];
      const x = p.x + t.z * s * 19, z = p.z - t.x * s * 19;
      if (td(x, z) < 15) continue;
      for (const o of [0, 0.75]) kit.cyl({ x: x + t.z * s * o, z: z - t.x * s * o, r: 0.36, h: 1.1, mat: M.rubber, seg: 10, collide: o === 0 });
    }

    // ---- floodlights, billboards ----
    for (const [x, z] of [[-150, -110], [150, -110], [190, 40], [-200, 90], [60, 160], [-60, -10]]) {
      const gy = h(x, z);
      kit.cyl({ x, z, r: 0.5, rTop: 0.3, h: 26, mat: M.metal, seg: 10 });
      kit.box({ x, y: gy + 26, z, sx: 6, sy: 3, sz: 0.6, yaw: Math.atan2(x, z), mat: M.steelDark, ground: false });
      kit.box({ x: x - Math.sin(Math.atan2(x, z)) * 0.35, y: gy + 26.3, z: z - Math.cos(Math.atan2(x, z)) * 0.35, sx: 5.4, sy: 2.4, sz: 0.1, yaw: Math.atan2(x, z), mat: M.lamp, ground: false, collide: false });
    }
    const boards = [['PROPILOT FPV', '#c6ff3d', '#0b0d10'], ['VOLTEX LIPO', '#ffb400', '#111'], ['STRIKE FRAMES', '#e5383b', '#fff'], ['REDLINE', '#111', '#e5383b']];
    for (let i = 0; i < 10; i++) {
      const u = (i + 0.5) / 10, j = Math.floor(u * NS), t = ST[j], p = SP[j], s = i % 2 ? 1 : -1;
      const x = p.x + t.z * s * 13, z = p.z - t.x * s * 13;
      if (td(x, z) < 11) continue;
      const [txt, bg, fg] = boards[i % boards.length];
      const tex = labelTexture('board' + (i % boards.length), 512, 128, (g, w, hh) => { g.fillStyle = bg; g.fillRect(0, 0, w, hh); g.fillStyle = fg; g.font = 'italic 900 64px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, hh / 2 + 4); });
      const gy = h(x, z), yaw = Math.atan2(t.x, t.z) + (s > 0 ? Math.PI / 2 : -Math.PI / 2);
      const b = new THREE.Mesh(new THREE.BoxGeometry(8, 2, 0.2), [M.steelDark, M.steelDark, M.steelDark, M.steelDark, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }), M.steelDark]);
      b.position.set(x, gy + 2.2, z); b.rotation.y = yaw; b.castShadow = true; scene.add(b);
      for (const q of [-3, 3]) kit.cyl({ x: x + Math.cos(yaw) * q, z: z - Math.sin(yaw) * q, r: 0.08, h: 1.2, mat: M.steelDark, seg: 6 });
      cw.addBox(x, gy + 2.2, z, 4, 1, 0.15, yaw);
    }

    // ---- scenery ----
    const away = (min) => (x, z) => td(x, z) > min && !(z < -85 && z > -112 && x > -95 && x < 45) && !(z > -66 && z < -48 && x > -80 && x < 45);
    ctx.forest('broad', 260, 60, 330, 10, away(26));
    ctx.forest('pine', 800, 200, 460, 10, away(30));
    ctx.forest('bush', 300, 40, 300, 4, away(22));
  },
  async extras(ctx, tick) {
    await tick('Starting engines…');
    const traffic = new Traffic(ctx.scene, ctx.cw, curve, { count: 7, heightAt: ctx.h, width: HALF * 2 });
    let last = null;
    ctx.updaters.push((t) => { const dt = last === null ? 0 : t - last; last = t; if (dt > 0) traffic.update(dt); });
    ctx.traffic = traffic;
  },
};
