// Dense grass that follows the camera: instances wrap toroidally around it, heights and
// grass mask come from a baked float texture, so the field is world-stable and needs no CPU updates.
import { windFx } from './vegetation.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../core/noise.js';

function tuftGeometry() {
  const rng = mulberry32(17);
  const blades = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI + rng() * 0.6;
    const h = 0.22 + rng() * 0.3, w = 0.028 + rng() * 0.012;
    const lean = (rng() - 0.3) * 0.16;
    const P = [-w, 0, 0, w, 0, 0, -w * 0.55, h * 0.55, lean * 0.35, w * 0.55, h * 0.55, lean * 0.35, 0, h, lean];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    const cc = [];
    for (let i = 0; i < 5; i++) { const y = P[i * 3 + 1] / h; cc.push(0.3 + 0.7 * y, 0.3 + 0.7 * y, 0.3 + 0.7 * y); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
    g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
    g.rotateY(a);
    g.translate((rng() - 0.5) * 0.14, 0, (rng() - 0.5) * 0.14);
    blades.push(g);
  }
  return mergeGeometries(blades);
}

export function createGrassField({ heightAt, maskAt, count = 40000, radius = 30, extent = 230, res = 1.25, tint = '#5d7a2a' }) {
  const N = Math.round((2 * extent) / res) + 1;
  const data = new Float32Array(N * N * 2);
  for (let j = 0; j < N; j++) {
    const z = -extent + j * res;
    for (let i = 0; i < N; i++) {
      const x = -extent + i * res;
      const k = (j * N + i) * 2;
      data[k] = heightAt(x, z);
      data[k + 1] = maskAt(x, z, data[k]);
    }
  }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;

  const base = tuftGeometry();
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  for (const k of ['position', 'normal', 'color']) geo.setAttribute(k, base.attributes[k]);
  const rng = mulberry32(3);
  const inst = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    inst[i * 4] = (rng() * 2 - 1) * radius;
    inst[i * 4 + 1] = (rng() * 2 - 1) * radius;
    inst[i * 4 + 2] = rng();
    inst[i * 4 + 3] = rng();
  }
  geo.setAttribute('aInst', new THREE.InstancedBufferAttribute(inst, 4));
  geo.instanceCount = count;

  const uniforms = {
    uCam: { value: new THREE.Vector3() }, uR: { value: radius }, uHM: { value: tex },
    uN: { value: N }, uExt: { value: extent }, uRes: { value: res }, uTime: { value: 0 },
    uWindAmp: windFx.amp, uWindDir: windFx.dir,
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, color: tint });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aInst;
        uniform vec3 uCam; uniform float uR; uniform sampler2D uHM; uniform float uN; uniform float uExt; uniform float uRes; uniform float uTime; uniform float uWindAmp; uniform vec2 uWindDir;
        vec2 hmAt(vec2 w){
          vec2 f = (w + uExt) / uRes;
          vec2 i0 = clamp(floor(f), vec2(0.0), vec2(uN - 2.0));
          vec2 t = clamp(f - i0, 0.0, 1.0);
          ivec2 a = ivec2(i0);
          vec2 h00 = texelFetch(uHM, a, 0).rg, h10 = texelFetch(uHM, a + ivec2(1,0), 0).rg;
          vec2 h01 = texelFetch(uHM, a + ivec2(0,1), 0).rg, h11 = texelFetch(uHM, a + ivec2(1,1), 0).rg;
          return mix(mix(h00, h10, t.x), mix(h01, h11, t.x), t.y);
        }`)
      .replace('#include <begin_vertex>', `
        vec2 wp = uCam.xz + mod(aInst.xy - uCam.xz + uR, 2.0 * uR) - uR;
        vec2 hm = hmAt(wp);
        float d = length(wp - uCam.xz);
        float s = hm.y * (0.65 + aInst.w * 0.9) * (1.0 - smoothstep(uR * 0.55, uR * 0.98, d));
        if (abs(wp.x) > uExt - 2.0 || abs(wp.y) > uExt - 2.0) s = 0.0;
        float an = aInst.z * 6.2831853;
        vec3 p = position * s;
        p.xz = mat2(cos(an), -sin(an), sin(an), cos(an)) * p.xz;
        float hw = position.y * position.y * s;
        // gust waves rolling across the field in the wind direction
        float along = dot(wp, uWindDir);
        float wave = 0.5 + 0.5 * sin(along * 0.18 - uTime * (0.6 + uWindAmp * 0.55) + sin(dot(wp, vec2(-uWindDir.y, uWindDir.x)) * 0.07) * 2.0);
        float wk = 0.4 + uWindAmp * 0.12;
        float lean = uWindAmp * 0.09 * (0.4 + wave);
        p.x += (sin(uTime * 1.8 + wp.x * 0.37 + wp.y * 0.21) * 0.9 * wk + lean * uWindDir.x) * hw;
        p.z += (cos(uTime * 1.4 + wp.y * 0.33) * 0.5 * wk + lean * uWindDir.y) * hw;
        vec3 transformed = vec3(wp.x + p.x, hm.x + p.y - 0.02, wp.y + p.z);`)
      .replace('#include <color_vertex>', `#include <color_vertex>
        vColor.rgb *= mix(0.72, 1.18, aInst.w) * mix(vec3(1.0), vec3(1.15, 1.05, 0.7), step(0.85, aInst.z));`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.update = (cam, t) => { uniforms.uCam.value.copy(cam); uniforms.uTime.value = t; };
  return mesh;
}
