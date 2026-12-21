// Procedural cars (drift coupes) and the traffic that laps the race track, plus tyre smoke and skid marks.
import * as THREE from 'three';
import { WIND_NOW } from '../core/weather.js';
import { photoTex } from '../core/textures.js';

const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0d1218, roughness: 0.05, metalness: 0.2, clearcoat: 1 });
const tyreMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.92 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.3, metalness: 0.9 });
const blackMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.6 });
const headMat = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff4d6, emissiveIntensity: 2.2 });
const tailMat = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff1a10, emissiveIntensity: 2.0 });

function profile(pts, arches) {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  // bottom edge from front to rear with wheel arches
  for (const [cz, r] of arches) {
    s.lineTo(cz + r + 0.06, 0.28);
    s.absarc(cz, 0.34, r + 0.06, 0, Math.PI, false);
  }
  s.lineTo(pts[0][0], pts[0][1]);
  return s;
}

function extrudeAlongWidth(shape, width, bevel = 0.06) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - 2 * bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 10 });
  g.translate(0, 0, -(width - 2 * bevel) / 2);
  g.rotateY(-Math.PI / 2); // shape x (length) -> world z
  return g;
}

const geoCache = {};
function carGeos() {
  if (geoCache.body) return geoCache;
  const arches = [[1.35, 0.36], [-1.35, 0.36]];
  const body = profile([
    [-2.2, 0.3], [-2.28, 0.62], [-2.18, 0.9], [-1.9, 0.98], [-1.2, 1.0], [0.9, 0.98], [1.7, 0.88], [2.18, 0.72], [2.25, 0.5], [2.15, 0.28],
  ], arches);
  geoCache.body = extrudeAlongWidth(body, 1.82, 0.07);
  const cabin = new THREE.Shape();
  cabin.moveTo(-1.35, 0.96); cabin.lineTo(-0.7, 1.36); cabin.lineTo(0.35, 1.37); cabin.lineTo(1.1, 0.96); cabin.lineTo(-1.35, 0.96);
  geoCache.cabin = extrudeAlongWidth(cabin, 1.56, 0.04);
  const roof = new THREE.Shape();
  roof.moveTo(-0.7, 1.35); roof.lineTo(0.36, 1.35); roof.lineTo(0.32, 1.4); roof.lineTo(-0.66, 1.4); roof.lineTo(-0.7, 1.35);
  geoCache.roof = extrudeAlongWidth(roof, 1.5, 0.02);
  geoCache.tyre = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 20); geoCache.tyre.rotateZ(Math.PI / 2);
  geoCache.rim = new THREE.CylinderGeometry(0.23, 0.23, 0.27, 10); geoCache.rim.rotateZ(Math.PI / 2);
  geoCache.spoke = new THREE.BoxGeometry(0.28, 0.05, 0.42);
  for (const g of Object.values(geoCache)) g.userData.shared = true;
  return geoCache;
}

export function buildCar({ color = 0xd0202a, burnt = false, spoiler = true } = {}) {
  const G = carGeos();
  const group = new THREE.Group();
  let paint;
  if (burnt) {
    const rust = photoTex('rust');
    paint = new THREE.MeshStandardMaterial({ map: rust?.map, normalMap: rust?.normalMap, color: 0xa08672, roughness: 0.95, metalness: 0.2 });
  } else {
    paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.45, clearcoat: 1, clearcoatRoughness: 0.08 });
  }
  const add = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; group.add(m); return m; };
  add(G.body, paint);
  add(G.cabin, burnt ? blackMat : glassMat);
  add(G.roof, paint);
  if (!burnt) {
    for (const s of [-1, 1]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.04), headMat); h.position.set(s * 0.62, 0.74, 2.24); group.add(h);
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.09, 0.04), tailMat); t.position.set(s * 0.6, 0.82, -2.27); group.add(t);
    }
    if (spoiler) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.04, 0.32), blackMat); w.position.set(0, 1.16, -2.0); w.castShadow = true; group.add(w);
      for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.12), blackMat); p.position.set(s * 0.6, 1.04, -2.0); group.add(p); }
    }
  }
  const wheels = [], pivots = [];
  for (const [x, z] of [[-0.8, 1.35], [0.8, 1.35], [-0.8, -1.35], [0.8, -1.35]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, burnt ? 0.24 : 0.34, z);
    const wheel = new THREE.Group();
    if (!burnt) { const t = new THREE.Mesh(G.tyre, tyreMat); t.castShadow = true; wheel.add(t); }
    wheel.add(new THREE.Mesh(G.rim, burnt ? blackMat : rimMat));
    for (let k = 0; k < 2; k++) { const sp = new THREE.Mesh(G.spoke, rimMat); sp.rotation.x = k * Math.PI / 2; wheel.add(sp); }
    pivot.add(wheel); group.add(pivot);
    wheels.push(wheel); pivots.push(pivot);
  }
  if (burnt) { group.rotation.z = (Math.random() - 0.5) * 0.08; }
  return { group, wheels, front: [pivots[0], pivots[1]] };
}

// ---------- tyre smoke ----------
function smokeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}

export class Smoke {
  constructor(scene, max = 700, color = 0xdedede, buoyancy = 0.5) {
    this.max = max; this.i = 0; this.buoy = buoyancy;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.age = new Float32Array(max).fill(1e9); this.life = new Float32Array(max).fill(1); this.size0 = new Float32Array(max);
    this.sizeA = new Float32Array(max); this.alphaA = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.sizeA, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alphaA, 1));
    this.uniforms = { map: { value: smokeTexture() }, uScale: { value: 600 }, uColor: { value: new THREE.Color(color) }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: `attribute float size; attribute float alpha; varying float vA; uniform float uScale;
        void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = size * uScale / max(0.1, -mv.z); vA = alpha * clamp(-mv.z * 0.5, 0.0, 1.0); }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 uColor; varying float vA;
        void main(){ float a = texture2D(map, gl_PointCoord).a * vA; if (a < 0.003) discard; gl_FragColor = vec4(uColor, a); }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, size = 0.8, life = 2.6) {
    const i = this.i; this.i = (this.i + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.age[i] = 0; this.life[i] = life; this.size0[i] = size;
  }
  update(dt, strength = 0.35) {
    for (let i = 0; i < this.max; i++) {
      const a = (this.age[i] += dt);
      const L = this.life[i];
      if (a > L) { this.alphaA[i] = 0; this.sizeA[i] = 0; continue; }
      const t = a / L;
      const k = Math.exp(-dt * 1.4);
      this.vel[i * 3] *= k; this.vel[i * 3 + 2] *= k; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * k + dt * this.buoy;
      this.pos[i * 3] += (this.vel[i * 3] + WIND_NOW.x * 0.8) * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += (this.vel[i * 3 + 2] + WIND_NOW.z * 0.8) * dt;
      this.sizeA[i] = this.size0[i] * (1 + t * 5);
      this.alphaA[i] = strength * Math.min(1, t * 6) * (1 - t) * (1 - t);
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.size.needsUpdate = true; g.attributes.alpha.needsUpdate = true;
    this.uniforms.uScale.value = innerHeight * Math.min(2, devicePixelRatio) * 0.6;
  }
}

// ---------- traffic on a closed curve ----------
// Cars follow the centre line with a speed profile from curvature and slide sideways (drift) in corners.
export class Traffic {
  constructor(scene, cw, curve, { count = 6, colors, heightAt, width = 12, vMax: VMAX = 46, aLat: ALAT = 9.5, drift = true, lanes = [-2.2, 0, 2.2] } = {}) {
    this.scene = scene; this.heightAt = heightAt; this.drift = drift;
    const L = curve.getLength(), N = Math.ceil(L);
    this.L = L; this.N = N;
    const P = [], T = [], H = [];
    for (let i = 0; i < N; i++) {
      const u = i / N;
      P.push(curve.getPointAt(u)); const t = curve.getTangentAt(u); T.push(t); H.push(Math.atan2(t.x, t.z));
    }
    // signed curvature dθ/ds (smoothed)
    const K = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      let d = H[(i + 2) % N] - H[(i - 2 + N) % N];
      while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      K[i] = d / 4;
    }
    const Ks = new Float32Array(N);
    for (let i = 0; i < N; i++) { let s = 0; for (let k = -6; k <= 6; k++) s += K[(i + k + N) % N]; Ks[i] = s / 13; }
    // speed profile: lateral accel limit, then backward/forward passes for braking/accel
    const V = new Float32Array(N), aLat = ALAT, vMax = VMAX;
    for (let i = 0; i < N; i++) V[i] = Math.min(vMax, Math.sqrt(aLat / Math.max(1e-4, Math.abs(Ks[i]))));
    for (let pass = 0; pass < 3; pass++) {
      for (let i = N - 1; i >= 0; i--) { const j = (i + 1) % N; V[i] = Math.min(V[i], Math.sqrt(V[j] * V[j] + 2 * 11 * 1)); }
      for (let i = 0; i < N; i++) { const j = (i - 1 + N) % N; V[i] = Math.min(V[i], Math.sqrt(V[j] * V[j] + 2 * 6.5 * 1)); }
    }
    Object.assign(this, { P, T, H, K: Ks, V });
    colors = colors || [0xd8202a, 0x1f6fe0, 0xf2f2f2, 0xffb400, 0x1b1b1b, 0x18b26b, 0xff5a1f, 0x8a2be2];
    this.smoke = new Smoke(scene);
    this.cars = [];
    for (let c = 0; c < count; c++) {
      const car = buildCar({ color: colors[c % colors.length], spoiler: c % 3 !== 2 });
      scene.add(car.group);
      const col = cw.addDynamicBox(0.95, 0.7, 2.25);
      this.cars.push({ ...car, col, s: (c / count) * L, lane: lanes[c % lanes.length], style: 0.8 + (c % 4) * 0.12, beta: 0, roll: 0, spin: 0 });
    }
    if (drift) this.skid(width);
  }
  sample(arr, s) {
    const f = ((s % this.L) + this.L) % this.L, i = Math.floor(f) % this.N, j = (i + 1) % this.N, t = f - Math.floor(f);
    return arr[i] + (arr[j] - arr[i]) * t;
  }
  // static skid marks where cars drift hardest
  skid(width) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, side: THREE.DoubleSide });
    const pos = [];
    const strip = (off) => {
      let prev = null;
      for (let i = 0; i < this.N; i += 1) {
        const v = this.V[i], b = Math.abs(this.K[i]) > 0.007 ? Math.min(0.6, Math.abs(this.K[i]) * v * v * 0.05) : 0;
        const p = this.P[i], t = this.T[i];
        const nx = t.z, nz = -t.x;
        const lat = off - Math.sign(this.K[i]) * b * 2;
        const cx = p.x + nx * lat, cz = p.z + nz * lat, y = this.heightAt(cx, cz) + 0.02;
        const w = 0.16;
        const cur = b > 0.22 ? [cx - nx * w, cz - nz * w, cx + nx * w, cz + nz * w, y] : null;
        if (cur && prev) pos.push(prev[0], prev[4], prev[1], prev[2], prev[4], prev[3], cur[0], y, cur[1], prev[2], prev[4], prev[3], cur[2], y, cur[3], cur[0], y, cur[1]);
        prev = cur;
      }
    };
    for (const lane of [-2.2, 0, 2.2]) for (const w of [-0.8, 0.8]) strip(lane + w);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const m = new THREE.Mesh(g, mat); m.renderOrder = 1; this.scene.add(m);
  }
  update(dt) {
    dt = Math.min(dt, 0.05);
    for (const c of this.cars) {
      const v = this.sample(this.V, c.s + 4) * (0.97 + 0.03 * c.style);
      c.s = (c.s + v * dt) % this.L;
      const k = this.sample(this.K, c.s);
      const target = this.drift && Math.abs(k) > 0.007 ? Math.min(0.62, Math.abs(k) * v * v * 0.05 * c.style) : 0;
      c.beta += ((target > 0.18 ? target : 0) * Math.sign(k) - c.beta) * (1 - Math.exp(-dt * 3));
      const i = Math.floor(c.s) % this.N, j = (i + 1) % this.N, f = c.s - Math.floor(c.s);
      const p = this.P[i].clone().lerp(this.P[j], f), t = this.T[i];
      const nx = t.z, nz = -t.x;
      const lat = c.lane - c.beta * 2.0;
      const x = p.x + nx * lat, z = p.z + nz * lat, y = this.heightAt(x, z);
      const heading = this.sample(this.H, c.s);
      const hd = this.H[j] - this.H[i];
      const yaw = (Math.abs(hd) > Math.PI ? this.H[i] : heading) + c.beta;
      c.roll += (-c.beta * 0.06 - c.roll) * (1 - Math.exp(-dt * 4));
      c.group.position.set(x, y, z);
      c.group.rotation.set(0, yaw, 0); c.group.rotateZ(c.roll);
      c.spin += (v / 0.34) * dt;
      for (const w of c.wheels) w.rotation.x = c.spin;
      for (const fp of c.front) fp.rotation.y = -c.beta * 0.9 + k * 2.5;
      c.col.cx = x; c.col.cy = y + 0.7; c.col.cz = z; c.col.cos = Math.cos(yaw); c.col.sin = Math.sin(yaw);
      if (Math.abs(c.beta) > 0.2) {
        const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
        for (const sd of [-0.8, 0.8]) {
          this.smoke.emit(x - fx * 1.35 + rx * sd, y + 0.3, z - fz * 1.35 + rz * sd,
            -fx * v * 0.15 + (Math.random() - 0.5) * 1.5, 0.6 + Math.random() * 0.6, -fz * v * 0.15 + (Math.random() - 0.5) * 1.5, 1.2, 2.4 + Math.random());
        }
      }
    }
    this.smoke.update(dt, 0.55);
  }
}

// Train / monorail following a closed or open curve. Cars are solid (yaw-aligned boxes).
export class Train {
  constructor(scene, cw, curve, { cars = 5, len = 14, gap = 1.2, speed = 14, color = 0xd8d8d8, stripe = 0xe5383b, w = 3.0, hgt = 3.6, closed = true, yOff = 0 } = {}) {
    this.curve = curve; this.L = curve.getLength(); this.speed = speed; this.closed = closed; this.s = 0; this.dir = 1; this.yOff = yOff;
    this.cars = [];
    const body = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.5 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x1d2a33, roughness: 0.1, metalness: 0.7 });
    const band = new THREE.MeshStandardMaterial({ color: stripe, roughness: 0.5 });
    for (let i = 0; i < cars; i++) {
      const g = new THREE.Group();
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, hgt, len), body); b.position.y = hgt / 2 + 0.3; b.castShadow = true; g.add(b);
      const win = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, hgt * 0.28, len * 0.86), glass); win.position.y = hgt * 0.68 + 0.3; g.add(win);
      const st = new THREE.Mesh(new THREE.BoxGeometry(w + 0.05, 0.3, len * 0.98), band); st.position.y = hgt * 0.3 + 0.3; g.add(st);
      if (i === 0 || i === cars - 1) { const nose = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, hgt * 0.5, 0.6), glass); nose.position.set(0, hgt * 0.65 + 0.3, (i === 0 ? 1 : -1) * len / 2); g.add(nose); }
      scene.add(g);
      this.cars.push({ g, col: cw.addDynamicBox(w / 2, hgt / 2 + 0.2, len / 2), off: i * (len + gap) });
    }
    this.span = cars * (len + gap);
  }
  update(dt) {
    dt = Math.min(dt, 0.05);
    this.s += this.speed * dt * this.dir;
    if (!this.closed) {
      const max = this.L - this.span - 2;
      if (this.s > max) { this.s = max; this.dir = -1; }
      if (this.s < 2) { this.s = 2; this.dir = 1; }
    }
    for (const c of this.cars) {
      let s = this.s + this.span - c.off;
      s = this.closed ? ((s % this.L) + this.L) % this.L : Math.min(this.L, Math.max(0, s));
      const u = s / this.L;
      const p = this.curve.getPointAt(u), t = this.curve.getTangentAt(u);
      const yaw = Math.atan2(t.x, t.z);
      c.g.position.set(p.x, p.y + this.yOff, p.z);
      c.g.rotation.set(0, yaw, 0);
      c.g.rotateX(-Math.asin(Math.max(-1, Math.min(1, t.y))));
      c.col.cx = p.x; c.col.cy = p.y + this.yOff + 2.1; c.col.cz = p.z; c.col.cos = Math.cos(yaw); c.col.sin = Math.sin(yaw);
    }
  }
}
