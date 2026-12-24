// Helpers shared by all map definitions.
import * as THREE from 'three';
import { Tex } from '../core/textures.js';

export function slopeAt(h, x, z) {
  const e = 1.5;
  return Math.hypot(h(x + e, z) - h(x - e, z), h(x, z + e) - h(x, z - e)) / (2 * e);
}

// Distance (in metres, XZ) to the nearest of a set of polylines, precomputed on a grid.
export function distanceField(polylines, R = 220, cs = 2) {
  const samples = [];
  for (const pts of polylines) samples.push(...pts);
  if (!samples.length) return () => 999; // no circuits (military maps): nothing to search
  const n = Math.round((2 * R) / cs);
  const grid = new Float32Array(n * n);
  // bucket samples for speed
  const B = 16, buckets = new Map();
  for (const p of samples) {
    const k = Math.floor(p.x / B) + ',' + Math.floor(p.z / B);
    (buckets.get(k) || buckets.set(k, []).get(k)).push(p);
  }
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = -R + i * cs, z = -R + j * cs;
      let best = 1e9;
      const bx = Math.floor(x / B), bz = Math.floor(z / B);
      for (let rr = 0; rr < 40; rr++) {
        for (let dx = -rr; dx <= rr; dx++) for (let dz = -rr; dz <= rr; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== rr) continue;
          const a = buckets.get(bx + dx + ',' + (bz + dz));
          if (!a) continue;
          for (const p of a) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) best = d; }
        }
        if (best < (rr * B) ** 2) break;
      }
      grid[j * n + i] = Math.sqrt(best);
    }
  }
  return (x, z) => {
    const fx = (x + R) / cs, fz = (z + R) / cs;
    if (fx < 0 || fz < 0 || fx >= n - 1 || fz >= n - 1) return 999;
    const i = Math.floor(fx), j = Math.floor(fz), tx = fx - i, tz = fz - j;
    const a = grid[j * n + i], b = grid[j * n + i + 1], c = grid[(j + 1) * n + i], d = grid[(j + 1) * n + i + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  };
}

export function closedCurve(points, tension = 0.5) {
  return new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0] ?? p.x, 0, p[1] ?? p.z)), true, 'centripetal', tension);
}

export function waterMesh(level, size, cx = 0, cz = 0, color = 0x1c3a3c, opacity = 0.9) {
  const wn = Tex.waterNormal();
  const nm = wn.normalMap.clone(); nm.needsUpdate = true;
  const mat = new THREE.MeshPhysicalMaterial({
    color, roughness: 0.05, metalness: 0.05, transparent: true, opacity,
    normalMap: nm, normalScale: new THREE.Vector2(0.35, 0.35), clearcoat: 1, clearcoatRoughness: 0.08,
  });
  nm.repeat.set(size / 12, size / 12);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(cx, level, cz);
  m.receiveShadow = true;
  m.userData.update = (t) => { nm.offset.set(t * 0.01, t * 0.006); };
  return m;
}
