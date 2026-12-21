// Instanced vegetation: pines, broadleaf trees, bushes, grass tufts (with wind), rocks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Tex, CTex } from '../core/textures.js';
import { mulberry32 } from '../core/noise.js';

export const wind = { value: 0 };
// live wind for sway: amp = m/s, dir = unit xz the wind blows towards
export const windFx = { amp: { value: 1.5 }, dir: { value: new THREE.Vector2(1, 0) } };

function addWind(mat, amount, heightPow = 2) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = wind;
    sh.uniforms.uWindAmp = windFx.amp; sh.uniforms.uWindDir = windFx.dir;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uWindAmp; uniform vec2 uWindDir;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec2 ip = instanceMatrix[3].xz;
        #else
          vec2 ip = vec2(0.0);
        #endif
        float hw = pow(max(position.y, 0.0), ${heightPow.toFixed(1)});
        float wk = 0.35 + uWindAmp * 0.28;
        float lean = uWindAmp * 0.22 * (0.8 + 0.2 * sin(uTime * 0.9 + ip.x * 0.05));
        transformed.x += (sin(uTime * (1.4 + uWindAmp * 0.12) + ip.x * 0.35 + ip.y * 0.2) * wk + lean * uWindDir.x) * ${amount.toFixed(4)} * hw;
        transformed.z += (cos(uTime * (1.1 + uWindAmp * 0.1) + ip.y * 0.3) * wk * 0.6 + lean * uWindDir.y) * ${amount.toFixed(4)} * hw;`);
  };
}

function colorize(g, fn) {
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) { fn(pos.getX(i), pos.getY(i), pos.getZ(i), c); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function card(w, h, m) {
  const g = new THREE.PlaneGeometry(w, h);
  g.applyMatrix4(m);
  return g;
}

let cachedTypes = null;
export function treeTypes() {
  if (cachedTypes) return cachedTypes;
  const rng = mulberry32(99);
  const barkT = Tex.bark();
  const barkMat = new THREE.MeshStandardMaterial({ map: barkT.map, normalMap: barkT.normalMap, roughness: 0.95 });
  barkMat.map = barkT.map;

  // ---- Pine (14 m) ----
  const H = 14;
  const trunk = new THREE.CylinderGeometry(0.12, 0.34, H, 8, 4);
  trunk.translate(0, H / 2, 0);
  { const uv = trunk.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.5, uv.getY(i) * 6); }
  const coneParts = [];
  for (let l = 0; l < 6; l++) {
    const y0 = 3 + l * 1.75, rr = 3.0 * (1 - l / 6.5) + 0.4;
    const c = new THREE.ConeGeometry(rr, 3.4, 10, 3, true);
    const p = c.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = p.getY(i);
      const j = 1 + (rng() - 0.5) * 0.35;
      p.setXYZ(i, x * j, y + (rng() - 0.5) * 0.25 - (y < 0 ? 0.3 : 0), z * j);
    }
    c.translate(0, y0 + 1.7, 0);
    c.deleteAttribute('uv');
    coneParts.push(c);
  }
  const cones = mergeGeometries(coneParts);
  cones.computeVertexNormals();
  colorize(cones, (x, y, z, c) => { const r = Math.hypot(x, z); c.setRGB(0.06 + r * 0.02, 0.11 + r * 0.025, 0.05 + r * 0.01); });
  const branchCards = [];
  for (let l = 0; l < 9; l++) {
    const y = 2.6 + l * 1.25, rr = 3.3 * (1 - l / 10) + 0.5;
    const n = 7 - Math.floor(l / 3);
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + rng();
      const m = new THREE.Matrix4().makeRotationY(-a);
      m.multiply(new THREE.Matrix4().makeRotationZ(-0.28 - rng() * 0.2));
      m.multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2 + (rng() - 0.5) * 0.6));
      m.multiply(new THREE.Matrix4().makeTranslation(rr / 2, 0, 0));
      const g = card(rr * 1.1, rr * 0.55, m);
      g.translate(0, y, 0);
      branchCards.push(g);
    }
  }
  const pineCards = mergeGeometries(branchCards);
  colorize(pineCards, (x, y, z, c) => { const v = 0.75 + y / 30; c.setRGB(v, v, v); });
  for (let i = 0; i < pineCards.attributes.normal.count; i++) {
    const p = pineCards.attributes.position;
    const nx = p.getX(i), nz = p.getZ(i); const l = Math.hypot(nx, nz) || 1;
    pineCards.attributes.normal.setXYZ(i, (nx / l) * 0.6, 0.8, (nz / l) * 0.6);
  }
  const needleMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, map: Tex.needles().map });
  const pineCardMat = new THREE.MeshStandardMaterial({ map: CTex.pineBranch(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9, vertexColors: true });
  addWind(pineCardMat, 0.004, 1.5);

  // ---- Broadleaf (10 m) ----
  const bt = new THREE.CylinderGeometry(0.18, 0.38, 5.5, 8, 3);
  bt.translate(0, 2.75, 0);
  const branches = [bt];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const b = new THREE.CylinderGeometry(0.06, 0.14, 3.2, 6);
    b.translate(0, 1.6, 0);
    b.applyMatrix4(new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeRotationZ(0.75)));
    b.translate(0, 4.6, 0);
    branches.push(b);
  }
  const broadTrunk = mergeGeometries(branches.map((g) => { g.deleteAttribute('uv'); return g; }));
  const leafCards = [];
  for (let k = 0; k < 64; k++) {
    const u = rng(), v = rng();
    const th = u * Math.PI * 2, ph = Math.acos(2 * v - 1);
    const rr = 0.55 + 0.45 * Math.cbrt(rng());
    const x = Math.sin(ph) * Math.cos(th) * 3.6 * rr, y = 7.4 + Math.cos(ph) * 2.6 * rr, z = Math.sin(ph) * Math.sin(th) * 3.6 * rr;
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rng() * 6, rng() * 6, rng() * 6));
    const s = 2.2 + rng() * 1.4;
    const g = card(s, s, m);
    g.translate(x, y, z);
    leafCards.push(g);
  }
  const leaves = mergeGeometries(leafCards);
  colorize(leaves, (x, y, z, c) => { const v = 0.55 + (y - 5) / 8; c.setRGB(v, v, v); });
  { // spherical normals for soft canopy lighting
    const p = leaves.attributes.position, n = leaves.attributes.normal;
    for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i), p.getY(i) - 7.2, p.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  }
  const leafMat = new THREE.MeshStandardMaterial({ map: CTex.leaves(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85, vertexColors: true });
  addWind(leafMat, 0.003, 2);
  const core = new THREE.IcosahedronGeometry(2.6, 1);
  core.scale(1.15, 0.85, 1.15); core.translate(0, 7.3, 0);
  core.deleteAttribute('uv');
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x1d2a12, roughness: 1 });

  // ---- Bush ----
  const bushCards = [];
  for (let k = 0; k < 14; k++) {
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rng() * 6, rng() * 6, rng() * 6));
    const g = card(1.3, 1.3, m);
    g.translate((rng() - 0.5) * 1.2, 0.55 + rng() * 0.5, (rng() - 0.5) * 1.2);
    bushCards.push(g);
  }
  const bush = mergeGeometries(bushCards);
  { const p = bush.attributes.position, n = bush.attributes.normal; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i), p.getY(i) - 0.4, p.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); } }
  const bushMat = new THREE.MeshStandardMaterial({ map: CTex.leaves(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 });
  addWind(bushMat, 0.02, 1.5);

  // ---- Grass tuft ----
  const blades = [];
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI + rng() * 0.5;
    const h = 0.28 + rng() * 0.22, w = 0.035;
    const g = new THREE.BufferGeometry();
    const lean = (rng() - 0.3) * 0.12;
    const P = [-w, 0, 0, w, 0, 0, -w * 0.6, h * 0.5, lean * 0.4, w * 0.6, h * 0.5, lean * 0.4, 0, h, lean];
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    const cc = [];
    for (let i = 0; i < 5; i++) { const y = P[i * 3 + 1] / h; cc.push(0.35 + 0.65 * y, 0.35 + 0.65 * y, 0.35 + 0.65 * y); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
    g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
    g.rotateY(a);
    g.translate((rng() - 0.5) * 0.12, 0, (rng() - 0.5) * 0.12);
    blades.push(g);
  }
  const tuft = mergeGeometries(blades);
  const grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  addWind(grassMat, 0.35, 2);

  // ---- Rock ----
  const rock = new THREE.IcosahedronGeometry(1, 2);
  { const p = rock.attributes.position; const rn = mulberry32(5); for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)); const s = 0.8 + Math.sin(v.x * 3.1 + v.z * 2.3) * 0.12 + rn() * 0.06; v.multiplyScalar(s); v.y *= 0.65; p.setXYZ(i, v.x, v.y, v.z); } }
  rock.computeVertexNormals();
  const rockT = Tex.rock();
  const rockMat = new THREE.MeshStandardMaterial({ map: rockT.map, normalMap: rockT.normalMap, roughness: 0.92 });

  // ---- Palm (≈9 m, curved trunk, frond crown) ----
  const palmPath = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.4, 3, 0), new THREE.Vector3(1.3, 6, 0), new THREE.Vector3(2.4, 8.6, 0)]);
  const palmTrunk = new THREE.TubeGeometry(palmPath, 16, 0.2, 8, false);
  { const p = palmTrunk.attributes.position, uv = palmTrunk.attributes.uv;
    for (let i = 0; i < p.count; i++) { const t = uv.getX(i); const k = 1.35 - t * 0.5; const c = palmPath.getPointAt(Math.min(1, t));
      p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, p.getY(i), c.z + (p.getZ(i) - c.z) * k); uv.setXY(i, uv.getY(i) * 2, t * 14); } }
  palmTrunk.computeVertexNormals();
  const palmBark = new THREE.MeshStandardMaterial({ map: barkT.map, normalMap: barkT.normalMap, color: 0xc9b9a0, roughness: 0.95 });
  const fronds = [];
  const top = palmPath.getPointAt(1);
  for (let k = 0; k < 15; k++) {
    const young = k >= 12;
    const L = young ? 2.4 : 3.4 + rng() * 1.3, a0 = young ? 1.0 : 0.25 + rng() * 0.45, droop = young ? 0.05 : 0.2 + rng() * 0.08;
    const g = new THREE.PlaneGeometry(1.5, L, 2, 10);
    g.translate(0, L / 2, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const sAl = p.getY(i), wz = p.getX(i) * (1 - (sAl / L) * 0.55);
      const y = sAl * Math.sin(a0) - droop * sAl * sAl * (4 / L) - Math.abs(wz) * 0.35;
      p.setXYZ(i, sAl * Math.cos(a0 * 0.5), y, wz);
    }
    g.rotateY((k / 12) * Math.PI * 2 + rng() * 0.25);
    g.translate(top.x, top.y - 0.1, top.z);
    fronds.push(g);
  }
  const palmCrown = mergeGeometries(fronds);
  palmCrown.computeVertexNormals();
  const frondMat = new THREE.MeshStandardMaterial({ map: CTex.palmFrond(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.85 });
  addWind(frondMat, 0.0025, 2.4);

  // ---- Dead tree (bare branches) ----
  const deadParts = [];
  const limb = (a, b, r0, r1) => { const d = b.clone().sub(a), L = d.length(); const g = new THREE.CylinderGeometry(r1, r0, L, 6); g.translate(0, L / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z); deadParts.push(g); };
  limb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.2, 6.5, 0.1), 0.32, 0.12);
  for (let k = 0; k < 7; k++) {
    const y = 2.4 + k * 0.6, a = k * 2.4, L = 2.6 - k * 0.22;
    const s = new THREE.Vector3(0.05 * y, y, 0), e = s.clone().add(new THREE.Vector3(Math.cos(a) * L, L * 0.75, Math.sin(a) * L));
    limb(s, e, 0.11 - k * 0.008, 0.03);
    limb(e, e.clone().add(new THREE.Vector3(Math.cos(a + 0.8) * 0.9, 0.8, Math.sin(a + 0.8) * 0.9)), 0.03, 0.01);
  }
  const dead = mergeGeometries(deadParts.map((g) => g.toNonIndexed()));
  const deadMat = new THREE.MeshStandardMaterial({ map: barkT.map, normalMap: barkT.normalMap, color: 0x8a8076, roughness: 0.95 });

  cachedTypes = {
    palm: { parts: [[palmTrunk, palmBark, true], [palmCrown, frondMat, true]], height: 9 },
    dead: { parts: [[dead, deadMat, true]], height: 8 },
    pine: { parts: [[trunk, barkMat, true], [cones, needleMat, true], [pineCards, pineCardMat, true]], height: H },
    broad: { parts: [[broadTrunk, barkMat, true], [core, coreMat, true], [leaves, leafMat, true]], height: 10 },
    bush: { parts: [[bush, bushMat, true]] },
    grass: { parts: [[tuft, grassMat, false]] },
    rock: { parts: [[rock, rockMat, true]] },
  };
  return cachedTypes;
}

// Collects instance transforms and builds chunked InstancedMeshes (for frustum culling).
export class Scatter {
  constructor(scene, type, chunk = 60) {
    this.scene = scene; this.type = type; this.chunk = chunk;
    this.cells = new Map();
  }
  add(x, y, z, scale = 1, yaw = 0, tint = null, sy = null) {
    const k = Math.floor(x / this.chunk) + ',' + Math.floor(z / this.chunk);
    let c = this.cells.get(k);
    if (!c) { c = []; this.cells.set(k, c); }
    c.push([x, y, z, scale, yaw, tint, sy ?? scale]);
  }
  build() {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
    const meshes = [];
    for (const list of this.cells.values()) {
      for (const [geo, mat, cast] of this.type.parts) {
        const im = new THREE.InstancedMesh(geo, mat, list.length);
        list.forEach(([x, y, z, sc, yaw, tint, sy], i) => {
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
          m.compose(p.set(x, y, z), q, s.set(sc, sy, sc));
          im.setMatrixAt(i, m);
          if (tint) im.setColorAt(i, col.set(tint));
        });
        im.castShadow = cast; im.receiveShadow = true;
        im.computeBoundingSphere();
        this.scene.add(im);
        meshes.push(im);
      }
    }
    return meshes;
  }
}
