// Sky, sun with camera-following shadows, image-based lighting, fog.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { tfbm } from '../core/textures.js';

let cloudTex = null;
function cloudTexture() {
  if (cloudTex) return cloudTex;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S;
    const n = tfbm(u, v, 4, 6, 501) * 0.75 + tfbm(u, v, 16, 3, 502) * 0.25;
    const a = Math.max(0, Math.min(1, (n - 0.5) * 3.2));
    const shade = 0.78 + 0.22 * Math.min(1, (n - 0.45) * 2);
    const i = (y * S + x) * 4;
    img.data[i] = img.data[i + 1] = 255 * shade; img.data[i + 2] = 255 * Math.min(1, shade * 1.03); img.data[i + 3] = 255 * a;
  }
  g.putImageData(img, 0, 0);
  cloudTex = new THREE.CanvasTexture(c);
  cloudTex.wrapS = cloudTex.wrapT = THREE.RepeatWrapping;
  cloudTex.colorSpace = THREE.SRGBColorSpace;
  return cloudTex;
}

// Night sky: dark gradient, stars and a moon in the direction of the light.
function nightSky(dir, horizon) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uMoon: { value: dir.clone() }, uHor: { value: new THREE.Color(horizon) } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uMoon; uniform vec3 uHor;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
      void main(){
        vec3 d = normalize(vD);
        vec3 c = mix(uHor, vec3(0.004, 0.007, 0.016), smoothstep(-0.02, 0.55, d.y));
        vec3 g = d * 170.0, id = floor(g);
        float s = h(id);
        c += step(0.9965, s) * smoothstep(0.45, 0.1, length(fract(g) - 0.5)) * (0.25 + 0.75 * h(id + 7.0)) * smoothstep(0.0, 0.25, d.y);
        float m = dot(d, uMoon);
        c += vec3(1.6, 1.65, 1.5) * smoothstep(0.99975, 0.99985, m) + vec3(0.05, 0.06, 0.09) * pow(max(m, 0.0), 220.0);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  m.scale.setScalar(2800); m.frustumCulled = false; m.renderOrder = -2;
  return m;
}

function makeClouds(coverage = 1, dim = 1) {
  const size = 5600, seg = 40;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(Math.PI / 2);
  const pos = geo.attributes.position, col = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i), pos.getZ(i));
    const a = 1 - THREE.MathUtils.smoothstep(r, 900, 2700);
    col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = 1; col[i * 4 + 3] = a * coverage;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  const tex = cloudTexture().clone(); tex.needsUpdate = true; tex.repeat.set(4, 4);
  const mat = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, color: new THREE.Color(1.15, 1.15, 1.18).multiplyScalar(dim) });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 520; m.renderOrder = -1; m.frustumCulled = false;
  m.update = (cam, t) => {
    m.position.x = cam.x; m.position.z = cam.z;
    tex.offset.set((cam.x + t * 4) / (size / 4), -(cam.z + t * 1.5) / (size / 4));
  };
  return m;
}

export function setupEnvironment(scene, renderer, opts) {
  const { clouds = 1, elevation = 35, azimuth = 140, turbidity = 6, rayleigh = 1.6, fog = 0xb9c8d6, fogDensity = 0.0022, sunIntensity = 3.2, envIntensity = 0.75, shadowSize = 2048, night = false } = opts;
  const sunDir = new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - elevation), THREE.MathUtils.degToRad(azimuth));

  const sky = night ? nightSky(sunDir, fog) : new Sky();
  if (!night) sky.scale.setScalar(5000);
  const u = sky.material.uniforms;
  if (!night) {
    u.turbidity.value = turbidity; u.rayleigh.value = rayleigh;
    u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82;
    u.sunPosition.value.copy(sunDir);
  }
  scene.add(sky);

  // IBL from the sky
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const sky2 = night ? nightSky(sunDir, fog) : new Sky(); sky2.scale.setScalar(night ? 90 : 5000);
  Object.keys(u).forEach((k) => { if (sky2.material.uniforms[k]) sky2.material.uniforms[k].value = u[k].value?.clone ? u[k].value.clone() : u[k].value; });
  envScene.add(sky2);
  const hemiGround = new THREE.Mesh(new THREE.SphereGeometry(100, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshBasicMaterial({ color: night ? 0x06080a : 0x3a4030, side: THREE.BackSide }));
  envScene.add(hemiGround);
  const envRT = pmrem.fromScene(envScene, 0.02);
  scene.environment = envRT.texture;
  scene.environmentIntensity = envIntensity;
  pmrem.dispose();

  scene.fog = new THREE.FogExp2(fog, fogDensity);

  const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x4a4632, night ? 0.035 : 0.5);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(night ? 0xa9c0ff : 0xfff0dc, sunIntensity);
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  const S = 55;
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 400 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  const texel = (2 * S) / shadowSize;
  function follow(p) {
    // snap to shadow texels to avoid shimmering
    const x = Math.round(p.x / texel) * texel, z = Math.round(p.z / texel) * texel;
    sun.target.position.set(x, p.y, z);
    sun.position.set(x + sunDir.x * 200, p.y + sunDir.y * 200, z + sunDir.z * 200);
  }
  const cloud = clouds > 0 ? makeClouds(clouds, night ? 0.02 : 1) : null;
  if (cloud) scene.add(cloud);
  function update(cam, t) { cloud?.update(cam, t); }
  return { sky, sun, hemi, sunDir, follow, update, dispose: () => envRT.dispose() };
}
