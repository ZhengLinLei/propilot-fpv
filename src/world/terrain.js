// Terrain mesh with non-uniform grid (dense in the play area) and 3-layer texture splatting.
import * as THREE from 'three';
import { Tex } from '../core/textures.js';

export function buildTerrain({ size = 1100, res = 340, heightAt, splatAt, layers, tile = [0.25, 0.3, 0.12], tint = [1, 1, 1] }) {
  const N = res + 1;
  const pos = new Float32Array(N * N * 3);
  const uv = new Float32Array(N * N * 2);
  const spl = new Float32Array(N * N * 3);
  const warp = (s) => (0.32 * s + 0.68 * s * s * s) * (size / 2);
  const out = [1, 0, 0];
  for (let j = 0; j < N; j++) {
    const z = warp((j / res) * 2 - 1);
    for (let i = 0; i < N; i++) {
      const x = warp((i / res) * 2 - 1);
      const k = j * N + i;
      const y = heightAt(x, z);
      pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
      uv[k * 2] = x; uv[k * 2 + 1] = z;
      out[0] = 1; out[1] = 0; out[2] = 0;
      splatAt(x, z, y, out);
      spl[k * 3] = out[0]; spl[k * 3 + 1] = out[1]; spl[k * 3 + 2] = out[2];
    }
  }
  const idx = new Uint32Array(res * res * 6);
  let p = 0;
  for (let j = 0; j < res; j++) {
    for (let i = 0; i < res; i++) {
      const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
      idx[p++] = a; idx[p++] = c; idx[p++] = b;
      idx[p++] = b; idx[p++] = c; idx[p++] = d;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('splat', new THREE.BufferAttribute(spl, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();

  const [L0, L1, L2] = layers.map((f) => f());
  const mat = new THREE.MeshStandardMaterial({ map: L0.map, roughness: 0.95, metalness: 0 });
  const useN = !!(L0.normalMap && L1.normalMap && L2.normalMap);
  if (useN) { mat.normalMap = L0.normalMap; mat.normalScale.set(0.9, 0.9); }
  const uniforms = {
    tex1: { value: L1.map }, tex2: { value: L2.map }, macro: { value: Tex.macro().map },
    nrm1: { value: L1.normalMap }, nrm2: { value: L2.normalMap },
    tiles: { value: new THREE.Vector3(...tile) }, tint0: { value: new THREE.Vector3(...tint) },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 splat;\nvarying vec3 vSplat;\nvarying vec2 vWUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvSplat = splat;\nvWUv = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tex1;\nuniform sampler2D tex2;\nuniform sampler2D nrm1;\nuniform sampler2D nrm2;\nuniform sampler2D macro;\nuniform vec3 tiles;\nuniform vec3 tint0;\nvarying vec3 vSplat;\nvarying vec2 vWUv;')
      .replace('#include <map_fragment>', `
        vec2 u0 = vWUv * tiles.x, u1 = vWUv * tiles.y, u2 = vWUv * tiles.z;
        vec3 c0 = mix(texture2D(map, u0).rgb, texture2D(map, u0 * 0.27 + 0.31).rgb, 0.4) * tint0;
        vec3 c1 = mix(texture2D(tex1, u1).rgb, texture2D(tex1, u1 * 0.31 + 0.17).rgb, 0.35);
        vec3 c2 = texture2D(tex2, u2).rgb;
        vec3 w = vSplat;
        float m0 = texture2D(macro, vWUv * 0.004).r;
        // sharpen blend with texture detail
        w.y = clamp(w.y + (c1.r - 0.35) * 0.6 * w.y * (1.0 - w.y) * 4.0, 0.0, 1.0);
        w /= max(0.001, w.x + w.y + w.z);
        vec3 col = c0 * w.x + c1 * w.y + c2 * w.z;
        float m = texture2D(macro, vWUv * 0.011).r;
        col *= 0.72 + 0.56 * m * (0.6 + 0.8 * m0);
        diffuseColor.rgb *= col;
      `);
    if (useN) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `
        vec3 tn = (texture2D(normalMap, u0).xyz * 2.0 - 1.0) * w.x
                + (texture2D(nrm1, u1).xyz * 2.0 - 1.0) * w.y
                + (texture2D(nrm2, u2).xyz * 2.0 - 1.0) * w.z;
        tn.xy *= normalScale;
        normal = normalize(tbn * normalize(tn));
      `);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}
