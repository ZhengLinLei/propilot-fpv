// Helpers to place static props with colliders; batches geometry per material to keep draw calls low.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Tex, photoTex } from '../core/textures.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);

function std(opts) { return new THREE.MeshStandardMaterial(opts); }

export function makeMaterials() {
  const t = (f) => f();
  const rust = photoTex('rust'), cont = photoTex('containerSide') || Tex.corrugated();
  const bark = t(Tex.bark), planks = t(Tex.planks), conc = t(Tex.concrete), corr = t(Tex.corrugated), rock = t(Tex.rock), asph = t(Tex.asphalt);
  const M = {
    bark: std({ map: bark.map, normalMap: bark.normalMap, roughness: 0.95 }),
    logEnd: std({ map: Tex.logEnd().map, roughness: 0.85 }),
    wood: std({ map: planks.map, normalMap: planks.normalMap, roughness: 0.85 }),
    woodDark: std({ map: planks.map, normalMap: planks.normalMap, roughness: 0.9, color: 0x7a6a5a }),
    concrete: std({ map: conc.map, normalMap: conc.normalMap, roughness: 0.92 }),
    asphalt: std({ map: asph.map, roughness: 0.95 }),
    rock: std({ map: rock.map, normalMap: rock.normalMap, roughness: 0.9 }),
    metal: std({ color: 0x9aa0a6, roughness: 0.45, metalness: 0.85 }),
    steelDark: std({ map: rust?.map, normalMap: rust?.normalMap, color: rust ? 0x8a8a8a : 0x3a3d42, roughness: 0.6, metalness: rust ? 0.5 : 0.8 }),
    yellowSteel: std({ color: 0xe0a400, roughness: 0.5, metalness: 0.5 }),
    roofRed: std({ map: corr.map, normalMap: corr.normalMap, color: 0x8a3a2a, roughness: 0.6, metalness: 0.4 }),
    roofGrey: std({ map: corr.map, normalMap: corr.normalMap, color: 0x8a8f94, roughness: 0.5, metalness: 0.6 }),
    white: std({ color: 0xe8e6e0, roughness: 0.8 }),
    black: std({ color: 0x1a1a1a, roughness: 0.7 }),
    rubber: std({ color: 0x151515, roughness: 0.9 }),
    lamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff1c0).multiplyScalar(2) }),
    container: (hex) => std({ map: cont.map, normalMap: cont.normalMap, color: hex, roughness: 0.6, metalness: 0.35 }),
  };
  M.bark.userData.tile = 1.5; M.wood.userData.tile = 2; M.woodDark.userData.tile = 2;
  M.concrete.userData.tile = 4; M.asphalt.userData.tile = 4; M.rock.userData.tile = 3;
  M.roofRed.userData.tile = 3; M.roofGrey.userData.tile = 3; M.steelDark.userData.tile = 2;
  return M;
}

function scaleUV(g, fn) {
  const uv = g.attributes.uv, pos = g.attributes.position, nrm = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const r = fn(i, uv.getX(i), uv.getY(i), pos, nrm);
    uv.setXY(i, r[0], r[1]);
  }
}

export function boxGeo(sx, sy, sz, tile = 2) {
  const g = new THREE.BoxGeometry(sx, sy, sz);
  // face order: px nx py ny pz nz, 4 verts each
  const dims = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]];
  scaleUV(g, (i, u, v) => { const d = dims[Math.floor(i / 4)]; return [(u * d[0]) / tile, (v * d[1]) / tile]; });
  return g;
}
export function cylGeo(rTop, rBot, h, seg = 12, tile = 2, open = false) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open);
  const c = (2 * Math.PI * Math.max(rTop, rBot)) / tile;
  scaleUV(g, (i, u, v) => [u * c, (v * h) / tile]);
  return g;
}

export class Kit {
  constructor(scene, cw, heightAt) {
    this.scene = scene; this.cw = cw; this.h = heightAt;
    this.batches = new Map();
  }
  add(geo, mat, matrix, cast = true) {
    if (matrix) geo.applyMatrix4(matrix);
    if (!geo.index) geo = geo.toNonIndexed ? geo : geo;
    const key = mat.uuid + (cast ? 'c' : 'n');
    let b = this.batches.get(key);
    if (!b) { b = { mat, cast, geos: [] }; this.batches.set(key, b); }
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    b.geos.push(geo.index ? geo.toNonIndexed() : geo);
  }
  // box centred at (x, y, z); if ground=true, y is height above terrain of the box bottom
  box({ x, y = 0, z, sx, sy, sz, yaw = 0, mat, collide = true, cast = true, ground = true }) {
    const cy = ground ? this.h(x, z) + y + sy / 2 : y;
    _q.setFromAxisAngle(Y, yaw);
    _m.compose(_p.set(x, cy, z), _q, _s.set(1, 1, 1));
    this.add(boxGeo(sx, sy, sz, mat.userData.tile || 2), mat, _m, cast);
    if (collide) this.cw.addBox(x, cy, z, sx / 2, sy / 2, sz / 2, yaw);
    return cy;
  }
  cyl({ x, y = 0, z, r, rTop, h, mat, seg = 12, collide = true, cast = true, ground = true, open = false }) {
    const by = ground ? this.h(x, z) + y : y;
    _m.makeTranslation(x, by + h / 2, z);
    this.add(cylGeo(rTop ?? r, r, h, seg, mat.userData.tile || 2, open), mat, _m, cast);
    if (collide) this.cw.addCapsule(x, by + Math.min(r, h / 2), z, x, by + h - Math.min(r, h / 2), z, Math.max(r, rTop ?? r));
    return by;
  }
  // cylinder between two points (beams, logs, pipes)
  beam({ a, b, r, mat, seg = 10, collide = true, cast = true, caps = null }) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const d = B.clone().sub(A); const L = d.length();
    _q.setFromUnitVectors(Y, d.normalize());
    _m.compose(_p.copy(A).add(B).multiplyScalar(0.5), _q, _s.set(1, 1, 1));
    this.add(cylGeo(r, r, L, seg, mat.userData.tile || 2, !!caps), mat, _m, cast);
    if (caps) {
      for (const [P, s] of [[B, 1], [A, -1]]) {
        const c = new THREE.CircleGeometry(r, seg);
        c.rotateX(s > 0 ? -Math.PI / 2 : Math.PI / 2);
        const m2 = new THREE.Matrix4().compose(P, _q, _s.set(1, 1, 1));
        this.add(c, caps, m2, cast);
      }
    }
    if (collide) this.cw.addCapsule(a[0], a[1], a[2], b[0], b[1], b[2], r);
  }
  mesh(geo, mat, matrix, cast = true) { this.add(geo, mat, matrix, cast); }
  // freely rotated box (rubble, fallen roofs); collider is an upright box around it (optional)
  boxR({ x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, mat, collide = false, cast = true }) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(new THREE.Euler(rx, ry, rz)), _s.set(1, 1, 1));
    this.add(boxGeo(sx, sy, sz, mat.userData.tile || 2), mat, _m, cast);
    if (collide) {
      const hy = Math.abs(Math.cos(rx) * Math.cos(rz)) * sy / 2 + (Math.abs(Math.sin(rx)) * sz + Math.abs(Math.sin(rz)) * sx) / 2;
      this.cw.addBox(x, y, z, sx / 2 * Math.abs(Math.cos(rz)), Math.max(0.1, Math.min(hy, sy / 2 + Math.max(sx, sz) / 2)) * 0.8, sz / 2 * Math.abs(Math.cos(rx)), ry);
    }
  }

  finalize() {
    for (const b of this.batches.values()) {
      const g = mergeGeometries(b.geos, false);
      if (!g) continue;
      const mesh = new THREE.Mesh(g, b.mat);
      mesh.castShadow = b.cast; mesh.receiveShadow = true;
      this.scene.add(mesh);
      for (const x of b.geos) x.dispose();
    }
    this.batches.clear();
  }
}
