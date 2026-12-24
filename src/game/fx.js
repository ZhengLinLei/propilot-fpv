// Explosion effects: fireball + smoke particles, flash light, shockwave ring, flying debris,
// scorch marks and long-lived wreck fires. One pooled system per map.
import * as THREE from 'three';

const VS = `
attribute float aSize; attribute vec4 aCol; attribute float aRot;
uniform float uScale;
varying vec4 vCol; varying float vRot;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(900.0, aSize * uScale / max(0.1, -mv.z));
  vCol = aCol; vRot = aRot;
}`;
const FS = `
uniform sampler2D uTex; uniform float uAdd; uniform float uHot;
varying vec4 vCol; varying float vRot;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float c = cos(vRot), s = sin(vRot);
  p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5;
  vec4 t = texture2D(uTex, p);
  float a = t.a * vCol.a;
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol.rgb * mix(t.rgb, vec3(1.0), 0.35) * uHot, a);
}`;

function puffTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 18; i++) {
    const x = 64 + (Math.random() - 0.5) * 50, y = 64 + (Math.random() - 0.5) * 50, r = 18 + Math.random() * 30;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const v = 200 + Math.random() * 55;
    gr.addColorStop(0, `rgba(${v},${v},${v},0.38)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  }
  // fade the square edges
  const id = g.getImageData(0, 0, 128, 128);
  for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) {
    const d = Math.hypot(i - 64, j - 64) / 64, k = (j * 128 + i) * 4 + 3;
    id.data[k] *= Math.max(0, 1 - d * d);
  }
  g.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

class Particles {
  constructor(scene, max, additive, tex) {
    this.max = max; this.n = 0;
    this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.age = new Float32Array(max);
    this.s0 = new Float32Array(max); this.s1 = new Float32Array(max);
    this.c0 = new Float32Array(max * 4); this.c1 = new Float32Array(max * 4);
    this.drag = new Float32Array(max); this.lift = new Float32Array(max); this.rs = new Float32Array(max);
    const g = (this.geo = new THREE.BufferGeometry());
    this.aPos = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aRot = new THREE.BufferAttribute(new Float32Array(max), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos); g.setAttribute('aSize', this.aSize); g.setAttribute('aCol', this.aCol); g.setAttribute('aRot', this.aRot);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uTex: { value: tex }, uScale: { value: 600 }, uAdd: { value: additive ? 1 : 0 }, uHot: { value: 1 } },
    });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = additive ? 3 : 2;
    scene.add(this.pts);
  }
  // o: {p, v, life, s0, s1, c0:[r,g,b,a], c1, drag, lift}
  emit(px, py, pz, vx, vy, vz, life, s0, s1, c0, c1, drag = 1, lift = 0) {
    let i = this.n;
    if (i >= this.max) { i = Math.floor(Math.random() * this.max); } else this.n++;
    this.p[i * 3] = px; this.p[i * 3 + 1] = py; this.p[i * 3 + 2] = pz;
    this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz;
    this.life[i] = life; this.age[i] = 0; this.s0[i] = s0; this.s1[i] = s1;
    this.c0.set(c0, i * 4); this.c1.set(c1, i * 4); this.drag[i] = drag; this.lift[i] = lift;
    this.rs[i] = Math.random() * 6.28;
  }
  update(dt, wind, scale) {
    this.mat.uniforms.uScale.value = scale;
    const P = this.aPos.array, S = this.aSize.array, C = this.aCol.array, R = this.aRot.array;
    let i = 0;
    while (i < this.n) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) {
        const j = --this.n; // swap-remove
        if (j !== i) {
          for (const [a, k] of [[this.p, 3], [this.v, 3], [this.c0, 4], [this.c1, 4]]) for (let q = 0; q < k; q++) a[i * k + q] = a[j * k + q];
          for (const a of [this.life, this.age, this.s0, this.s1, this.drag, this.lift, this.rs]) a[i] = a[j];
        }
        continue;
      }
      const k = Math.exp(-this.drag[i] * dt);
      this.v[i * 3] = (this.v[i * 3] - wind.x) * k + wind.x;
      this.v[i * 3 + 1] = this.v[i * 3 + 1] * k + this.lift[i] * dt;
      this.v[i * 3 + 2] = (this.v[i * 3 + 2] - wind.z) * k + wind.z;
      this.p[i * 3] += this.v[i * 3] * dt; this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt;
      const t = this.age[i] / this.life[i], e = 1 - (1 - t) * (1 - t);
      P[i * 3] = this.p[i * 3]; P[i * 3 + 1] = this.p[i * 3 + 1]; P[i * 3 + 2] = this.p[i * 3 + 2];
      S[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * e;
      for (let q = 0; q < 4; q++) C[i * 4 + q] = this.c0[i * 4 + q] + (this.c1[i * 4 + q] - this.c0[i * 4 + q]) * t;
      C[i * 4 + 3] *= Math.min(1, this.age[i] * 12);
      R[i] = this.rs[i] + this.age[i] * 0.3;
      i++;
    }
    this.geo.setDrawRange(0, this.n);
    this.aPos.needsUpdate = this.aSize.needsUpdate = this.aCol.needsUpdate = this.aRot.needsUpdate = true;
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

export class FX {
  constructor(scene, heightAt, water = -1e9) {
    this.scene = scene; this.h = heightAt; this.water = water;
    const tex = puffTexture();
    this.smoke = new Particles(scene, 2600, false, tex);
    this.fire = new Particles(scene, 1400, true, tex);
    this.wind = new THREE.Vector3();
    // one flash light that always exists (adding lights later would recompile every material)
    this.light = new THREE.PointLight(0xffa040, 0, 60, 1.6);
    this.light.position.set(0, -1000, 0); scene.add(this.light);
    this.flashT = 0; this.flashI = 0;
    // debris
    const DN = 160;
    this.deb = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x23211f, roughness: 0.9 }), DN);
    this.deb.castShadow = true; this.deb.frustumCulled = false; this.deb.count = 0;
    scene.add(this.deb);
    this.debris = [];
    this.rings = [];
    this.scorch = [];
    this.emitters = [];
    this.ringGeo = new THREE.RingGeometry(0.85, 1, 48); this.ringGeo.rotateX(-Math.PI / 2);
    const sc = document.createElement('canvas'); sc.width = sc.height = 128;
    const g = sc.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    gr.addColorStop(0, 'rgba(12,10,8,0.95)'); gr.addColorStop(0.55, 'rgba(25,20,16,0.7)'); gr.addColorStop(1, 'rgba(30,25,20,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.4})`; const a = Math.random() * 6.28, r = 20 + Math.random() * 40; g.beginPath(); g.arc(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, 2 + Math.random() * 6, 0, 7); g.fill(); }
    this.scorchMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._e = new THREE.Euler();
  }

  // size ~1 = small warhead, 2 = vehicle cook-off, 3 = fuel tank
  explosion(p, size = 1, { ground = true, water = false } = {}) {
    const S = size, R = Math.random;
    // fireball
    for (let i = 0; i < 26 * S; i++) {
      const a = R() * 6.28, u = R() * 2 - 1, sp = (4 + R() * 9) * Math.sqrt(S);
      const r = Math.sqrt(1 - u * u);
      this.fire.emit(p.x, p.y + 0.3, p.z, Math.cos(a) * r * sp, Math.abs(u) * sp * 0.9 + 2, Math.sin(a) * r * sp,
        0.35 + R() * 0.45, 1.2 * S, (3.2 + R() * 2.5) * S, [1.0, 0.75 + R() * 0.2, 0.35, 1], [0.9, 0.22, 0.04, 0], 3.5, 3);
    }
    // core flash
    this.fire.emit(p.x, p.y + 0.5, p.z, 0, 1, 0, 0.16, 4 * S, 9 * S, [1, 0.95, 0.8, 1], [1, 0.6, 0.2, 0], 1, 0);
    // smoke: dark billowing column
    for (let i = 0; i < 30 * S; i++) {
      const a = R() * 6.28, sp = (1.5 + R() * 5) * Math.sqrt(S);
      const g0 = 0.08 + R() * 0.08;
      this.smoke.emit(p.x + (R() - 0.5) * S, p.y + R() * S, p.z + (R() - 0.5) * S, Math.cos(a) * sp, 2 + R() * 5 * S, Math.sin(a) * sp,
        3.5 + R() * 4 * S, 2 * S, (7 + R() * 6) * S, [g0, g0 * 0.95, g0 * 0.9, 0.85], [0.32, 0.31, 0.3, 0], 1.3, 0.6);
    }
    // ground dust ring / water spray
    if (ground || water) {
      for (let i = 0; i < 22 * S; i++) {
        const a = (i / (22 * S)) * 6.28, sp = 9 + R() * 6;
        const col = water ? [0.85, 0.9, 0.95, 0.75] : [0.48, 0.42, 0.34, 0.7];
        this.smoke.emit(p.x, (water ? this.water : this.h(p.x, p.z)) + 0.4, p.z, Math.cos(a) * sp, water ? 6 + R() * 8 : 0.6, Math.sin(a) * sp,
          1.6 + R() * 1.4, 1.2 * S, 4.5 * S, col, [col[0], col[1], col[2], 0], 2.6, water ? -9 : 0.2);
      }
      if (water) for (let i = 0; i < 30 * S; i++) this.smoke.emit(p.x, this.water, p.z, (R() - 0.5) * 6, 10 + R() * 14 * S, (R() - 0.5) * 6, 1.4 + R(), 0.8, 2.4 * S, [0.9, 0.95, 1, 0.85], [0.9, 0.95, 1, 0], 0.6, -14);
      else this.addScorch(p, 2.2 * Math.sqrt(S) + 0.8);
    }
    // sparks
    for (let i = 0; i < 24 * S; i++) {
      const a = R() * 6.28, u = R(), sp = 14 + R() * 22;
      this.fire.emit(p.x, p.y + 0.3, p.z, Math.cos(a) * sp * (1 - u * 0.5), u * sp, Math.sin(a) * sp * (1 - u * 0.5), 0.5 + R() * 0.7, 0.25, 0.08, [1, 0.8, 0.4, 1], [1, 0.3, 0.05, 0], 0.4, -9.8);
    }
    // debris chunks
    for (let i = 0; i < 9 * S; i++) {
      const a = R() * 6.28, sp = 5 + R() * 12;
      this.debris.push({ p: p.clone().add(new THREE.Vector3(0, 0.5, 0)), v: new THREE.Vector3(Math.cos(a) * sp, 6 + R() * 12, Math.sin(a) * sp), r: new THREE.Euler(R() * 6, R() * 6, R() * 6), w: new THREE.Vector3(R() * 10 - 5, R() * 10 - 5, R() * 10 - 5), s: 0.08 + R() * 0.3 * Math.sqrt(S), t: 0, rest: false });
    }
    if (this.debris.length > 160) this.debris.splice(0, this.debris.length - 160);
    // shockwave
    const ring = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    ring.position.set(p.x, (ground ? this.h(p.x, p.z) : p.y) + 0.3, p.z);
    this.scene.add(ring); this.rings.push({ m: ring, t: 0, S });
    // flash
    this.light.position.copy(p).add(new THREE.Vector3(0, 1.5, 0));
    this.flashT = 0.35; this.flashI = 400 * S;
  }

  addScorch(p, r) {
    const geo = new THREE.PlaneGeometry(r * 2, r * 2, 6, 6); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, this.h(p.x + pos.getX(i), p.z + pos.getZ(i)) + 0.05);
    const m = new THREE.Mesh(geo, this.scorchMat); m.position.set(p.x, 0, p.z);
    this.scene.add(m); this.scorch.push(m);
    if (this.scorch.length > 40) { const o = this.scorch.shift(); this.scene.remove(o); o.geometry.dispose(); }
  }

  // persistent burning: wreck fire and smoke column. Returns a handle with .stop()
  burn(p, { fire = 1, smoke = 1, life = 40 } = {}) {
    const e = { p: p.clone(), fire, smoke, life, t: 0, acc: 0 };
    this.emitters.push(e);
    return e;
  }

  trail(p, v) { // missile smoke trail puff
    const R = Math.random;
    this.smoke.emit(p.x, p.y, p.z, v.x * 0.05 + (R() - 0.5), v.y * 0.05 + (R() - 0.5), v.z * 0.05 + (R() - 0.5), 1.6 + R(), 0.35, 2.2, [0.85, 0.85, 0.85, 0.55], [0.75, 0.75, 0.75, 0], 1.5, 0.4);
    this.fire.emit(p.x, p.y, p.z, -v.x * 0.1, -v.y * 0.1, -v.z * 0.1, 0.07, 0.5, 0.2, [1, 0.8, 0.4, 1], [1, 0.4, 0.1, 0], 2, 0);
  }

  update(dt, cam, wind) {
    if (wind) this.wind.set(wind.x, 0, wind.z);
    // viewH: drawing-buffer height override (the trailer renders at a fixed 1080p)
    const scale = cam ? ((this.viewH ?? innerHeight * Math.min(2, devicePixelRatio || 1)) * 0.5) / Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) : 600;
    // emitters
    for (let i = this.emitters.length - 1; i >= 0; i--) {
      const e = this.emitters[i]; e.t += dt; e.acc += dt;
      if (e.t > e.life) { this.emitters.splice(i, 1); continue; }
      const fade = Math.min(1, (e.life - e.t) / 8);
      const R = Math.random;
      while (e.acc > 0.06) {
        e.acc -= 0.06;
        if (e.fire > 0 && R() < e.fire * fade) this.fire.emit(e.p.x + (R() - 0.5) * 1.6, e.p.y + R() * 0.6, e.p.z + (R() - 0.5) * 1.6, (R() - 0.5), 2 + R() * 2, (R() - 0.5), 0.5 + R() * 0.5, 1.4 * e.fire, 0.4, [1, 0.62, 0.2, 0.9], [0.9, 0.2, 0.03, 0], 1, 2);
        if (R() < e.smoke * fade) { const g = 0.08 + R() * 0.07; this.smoke.emit(e.p.x + (R() - 0.5), e.p.y + 1, e.p.z + (R() - 0.5), (R() - 0.5), 2.5 + R() * 2, (R() - 0.5), 6 + R() * 5, 1.6, 9 * e.smoke, [g, g, g, 0.8], [0.35, 0.35, 0.36, 0], 0.4, 0.3); }
      }
    }
    this.smoke.update(dt, this.wind, scale);
    this.fire.update(dt, this.wind, scale);
    // flash
    if (this.flashT > 0) { this.flashT -= dt; this.light.intensity = Math.max(0, this.flashI * (this.flashT / 0.35) ** 2); } else this.light.intensity = 0;
    // rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.t += dt;
      const k = r.t / 0.45;
      if (k >= 1) { this.scene.remove(r.m); r.m.material.dispose(); this.rings.splice(i, 1); continue; }
      const s = 1 + k * 14 * Math.sqrt(r.S); r.m.scale.set(s, 1, s); r.m.material.opacity = 0.6 * (1 - k);
    }
    // debris
    const D = this.deb;
    for (const d of this.debris) {
      d.t += dt;
      if (!d.rest) {
        d.v.y -= 9.81 * dt; d.p.addScaledVector(d.v, dt);
        d.r.x += d.w.x * dt; d.r.y += d.w.y * dt; d.r.z += d.w.z * dt;
        const gy = Math.max(this.h(d.p.x, d.p.z), this.water) + d.s * 0.5;
        if (d.p.y < gy) { d.p.y = gy; if (d.p.y <= this.water + d.s) d.rest = true; d.v.y *= -0.3; d.v.x *= 0.5; d.v.z *= 0.5; d.w.multiplyScalar(0.5); if (Math.abs(d.v.y) < 1) d.rest = true; }
      }
    }
    this.debris = this.debris.filter((d) => d.t < 25);
    D.count = this.debris.length;
    this.debris.forEach((d, i) => {
      this._q.setFromEuler(d.r); this._s.set(d.s, d.s * 0.6, d.s * 1.3);
      this._m.compose(d.p, this._q, this._s); D.setMatrixAt(i, this._m);
    });
    D.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.smoke.dispose(); this.fire.dispose();
    for (const s of this.scorch) s.geometry.dispose();
  }
}
