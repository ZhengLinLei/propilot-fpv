// WebGL renderer with a small post pipeline: camera motion blur + lens/vignette + tone mapping,
// and the night vision / thermal camera looks.
import * as THREE from 'three';

const FS_VERT = /* glsl */`
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const BLUR_FRAG = /* glsl */`
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform mat4 uInvVP;
uniform mat4 uPrevVP;
uniform float uStrength;
varying vec2 vUv;
void main(){
  float d = texture2D(tDepth, vUv).x;
  vec4 clip = vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  vec4 wp = uInvVP * clip; wp /= wp.w;
  vec4 pp = uPrevVP * wp;
  vec2 vel = vec2(0.0);
  if (pp.w > 0.0) {
    vec2 prevUv = (pp.xy / pp.w) * 0.5 + 0.5;
    vel = (vUv - prevUv) * uStrength;
    float l = length(vel);
    if (l > 0.06) vel *= 0.06 / l;
  }
  vec3 acc = vec3(0.0);
  const int N = 14;
  for (int i = 0; i < N; i++) {
    float t = float(i) / float(N - 1) - 0.5;
    acc += texture2D(tDiffuse, clamp(vUv + vel * t, 0.001, 0.999)).rgb;
  }
  gl_FragColor = vec4(acc / float(N), 1.0);
}`;

const DOWN_FRAG = /* glsl */`
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold; uniform float uFirst;
varying vec2 vUv;
void main(){
  vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
  c += texture2D(tSrc, vUv + vec2(-1.0, -1.0) * uTexel).rgb;
  c += texture2D(tSrc, vUv + vec2( 1.0, -1.0) * uTexel).rgb;
  c += texture2D(tSrc, vUv + vec2(-1.0,  1.0) * uTexel).rgb;
  c += texture2D(tSrc, vUv + vec2( 1.0,  1.0) * uTexel).rgb;
  c /= 8.0;
  if (uFirst > 0.5) {
    c = min(c, vec3(40.0));
    float br = max(c.r, max(c.g, c.b));
    float soft = clamp(br - uThreshold + 0.5, 0.0, 1.0); soft = soft * soft * 0.5;
    c *= max(soft, br - uThreshold) / max(br, 1e-4);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const UP_FRAG = /* glsl */`
uniform sampler2D tSmall; uniform sampler2D tCur; uniform vec2 uTexel;
varying vec2 vUv;
void main(){
  vec3 s = vec3(0.0);
  s += texture2D(tSmall, vUv + vec2(-1.0, 0.0) * uTexel).rgb * 2.0;
  s += texture2D(tSmall, vUv + vec2( 1.0, 0.0) * uTexel).rgb * 2.0;
  s += texture2D(tSmall, vUv + vec2(0.0, -1.0) * uTexel).rgb * 2.0;
  s += texture2D(tSmall, vUv + vec2(0.0,  1.0) * uTexel).rgb * 2.0;
  s += texture2D(tSmall, vUv + vec2(-1.0, -1.0) * uTexel).rgb;
  s += texture2D(tSmall, vUv + vec2( 1.0, -1.0) * uTexel).rgb;
  s += texture2D(tSmall, vUv + vec2(-1.0,  1.0) * uTexel).rgb;
  s += texture2D(tSmall, vUv + vec2( 1.0,  1.0) * uTexel).rgb;
  gl_FragColor = vec4(s / 12.0 + texture2D(tCur, vUv).rgb, 1.0);
}`;

const FINAL_FRAG = /* glsl */`
uniform sampler2D tDiffuse;
uniform sampler2D tBloom;
uniform float uBloom;
uniform float uSat;
uniform float uTime;
uniform float uVignette;
uniform float uAberr;
uniform float uGrain;
uniform float uSig;
uniform vec2 uRes;
uniform float uVision; uniform float uGain; uniform float uPal;
varying vec2 vUv;
float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vnoise(float x){ float i = floor(x), f = fract(x); return mix(rnd(vec2(i, 3.1)), rnd(vec2(i + 1.0, 3.1)), f * f * (3.0 - 2.0 * f)); }
void main(){
  vec2 uv0 = vUv;
  vec2 vUv = uv0;
  // ---- analog video breakup (uSig 0..1) ----
  float S = clamp((uSig - 0.04) / 0.96, 0.0, 1.0);
  float line = floor(uv0.y * 240.0);            // ~240 analog lines
  float tq = floor(uTime * 60.0);                // per video field
  if (S > 0.001) {
    // vertical roll when sync is lost
    float roll = step(0.72, S) * (vnoise(uTime * 0.7) - 0.3) * 0.6 * (S - 0.72) * 3.0;
    vUv.y = fract(vUv.y + roll);
    // per-line horizontal jitter + tearing bands
    float jit = (rnd(vec2(line, tq)) - 0.5) * 0.012 * S * S;
    float band = step(1.0 - S * 0.35, vnoise(uv0.y * 9.0 + uTime * 7.0));
    jit += band * (rnd(vec2(tq, 7.0)) - 0.5) * 0.12 * S;
    vUv.x = fract(vUv.x + jit + sin(uv0.y * 40.0 + uTime * 30.0) * 0.002 * S);
  }
  vec2 c = vUv - 0.5;
  float r2 = dot(c, c);
  vec2 off = c * uAberr * (0.5 + r2 * 4.0);
  vec3 col;
  col.r = texture2D(tDiffuse, vUv + off).r;
  col.g = texture2D(tDiffuse, vUv).g;
  col.b = texture2D(tDiffuse, vUv - off).b;
  col += texture2D(tBloom, vUv).rgb * uBloom;
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(mix(vec3(l), col, uSat), 0.0);
  col *= vec3(1.02, 1.0, 0.97);
  col *= 1.0 - uVignette * smoothstep(0.08, 0.5, r2);
  gl_FragColor = vec4(col, 1.0);
  if (uVision > 1.5) {
    // thermal: the scene is a dim backdrop, warm bodies emit far above any lit surface (HEAT in renderer.js)
    float raw = dot(texture2D(tDiffuse, vUv).rgb, vec3(0.3333));
    float v = 0.08 + 0.42 * (1.0 - exp(-raw * uGain * 1.8));
    v = mix(v, 1.0, smoothstep(4.0, 22.0, raw));
    v += (rnd(floor(uv0 * uRes / 2.0) + tq) - 0.5) * 0.045;
    v *= 1.0 - 0.35 * smoothstep(0.12, 0.5, r2);
    v = clamp(v, 0.0, 1.0);
    vec3 pal = vec3(v);
    if (uPal > 1.5) pal = clamp(vec3(v * 2.1 - 0.15, v * v * 1.35 - 0.2, v < 0.5 ? 0.62 * sin(v * 6.2832) + 0.08 : (v - 0.72) * 3.4), 0.0, 1.0);
    else if (uPal > 0.5) pal = vec3(1.0 - v * 0.95);
    gl_FragColor = vec4(pal, 1.0);
  } else if (uVision > 0.5) {
    // image intensifier: strong gain, green phosphor, noise and a round tube edge
    float lum = max(l, 0.0) * uGain;
    float v = 1.0 - exp(-lum * 1.25);
    v += (rnd(floor(uv0 * uRes / 1.5) + tq * 1.7) - 0.5) * 0.16 * (1.1 - v);
    v *= 1.0 - 0.8 * smoothstep(0.16, 0.42, r2);
    v = clamp(v, 0.0, 1.0);
    gl_FragColor = vec4(vec3(0.16, 0.95, 0.32) * v + vec3(0.6, 0.05, 0.45) * v * v * v, 1.0);
  } else {
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
  gl_FragColor.rgb += (rnd(vUv * 731.0 + uTime) - 0.5) * uGrain;
  if (S > 0.001) {
    vec3 o = gl_FragColor.rgb;
    float Y = dot(o, vec3(0.299, 0.587, 0.114));
    // chroma dies first, then luma smears
    vec3 chroma = o - Y;
    float chromaKeep = 1.0 - smoothstep(0.15, 0.6, S);
    vec2 px = floor(uv0 * uRes / vec2(1.5, 2.0));
    float snow = rnd(px + vec2(tq * 1.37, tq * 0.71));
    float snowAmt = smoothstep(0.05, 0.95, S);
    o = Y + chroma * chromaKeep + chroma.bgr * 0.3 * (1.0 - chromaKeep) * step(0.5, rnd(vec2(line, tq + 3.0)));
    o = mix(o, vec3(snow), snowAmt * 0.92);
    // white sparkle streaks and black dropout lines
    float streak = step(1.0 - S * S * 0.04, rnd(vec2(line * 0.37, tq)));
    o = mix(o, vec3(0.95), streak * rnd(vec2(px.x * 0.1, line)) * S);
    o *= 1.0 - step(1.0 - S * S * 0.07, rnd(vec2(line, tq + 9.0))) * 0.8;
    // faint scanlines + brightness pumping
    o *= 1.0 - 0.12 * S * step(0.5, fract(uv0.y * uRes.y * 0.25));
    o *= 1.0 + (vnoise(uTime * 13.0) - 0.5) * 0.4 * S;
    gl_FragColor.rgb = o;
  }
}`;

// emission given to a body at full heat while the thermal camera is on
export const HEAT = 30;
export const VISIONS = ['off', 'night', 'thermal'];
const PALS = ['white', 'black', 'iron'];

export const QUALITY = {
  low: { pr: 0.75, shadow: 1024, msaa: 0, grass: 0.25, trees: 0.5, shadows: true },
  medium: { pr: 1, shadow: 2048, msaa: 2, grass: 0.55, trees: 0.75, shadows: true },
  high: { pr: 1, shadow: 2048, msaa: 4, grass: 1, trees: 1, shadows: true },
  ultra: { pr: 1.5, shadow: 4096, msaa: 4, grass: 1.6, trees: 1.3, shadows: true },
};

export class Renderer {
  constructor(canvas) {
    const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.canvas = canvas;
    this.qualityName = 'high';
    this.q = QUALITY.high;

    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null }, tDepth: { value: null },
        uInvVP: { value: new THREE.Matrix4() }, uPrevVP: { value: new THREE.Matrix4() },
        uStrength: { value: 0.5 },
      },
      vertexShader: FS_VERT, fragmentShader: BLUR_FRAG, depthTest: false, depthWrite: false,
    });
    this.finalMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null }, tBloom: { value: null }, uBloom: { value: 0.06 }, uSat: { value: 1.12 }, uTime: { value: 0 },
        uVignette: { value: 0.45 }, uAberr: { value: 0.0011 }, uGrain: { value: 0.018 }, uSig: { value: 0 }, uRes: { value: new THREE.Vector2(1280, 720) },
        uVision: { value: 0 }, uGain: { value: 1 }, uPal: { value: 0 },
      },
      vertexShader: FS_VERT, fragmentShader: FINAL_FRAG, depthTest: false, depthWrite: false,
    });
    this.downMat = new THREE.ShaderMaterial({
      uniforms: { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 2.6 }, uFirst: { value: 0 } },
      vertexShader: FS_VERT, fragmentShader: DOWN_FRAG, depthTest: false, depthWrite: false,
    });
    this.upMat = new THREE.ShaderMaterial({
      uniforms: { tSmall: { value: null }, tCur: { value: null }, uTexel: { value: new THREE.Vector2() } },
      vertexShader: FS_VERT, fragmentShader: UP_FRAG, depthTest: false, depthWrite: false,
    });
    this.blackTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.blackTex.needsUpdate = true;
    this.bloom = 1;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.finalMat);
    this.quad.frustumCulled = false;
    this.quadScene = new THREE.Scene();
    this.quadScene.add(this.quad);
    this.prevVP = new THREE.Matrix4();
    this.curVP = new THREE.Matrix4();
    this.hasPrev = false;
    this.time = 0;
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  setQuality(name) {
    this.qualityName = name;
    this.q = QUALITY[name] || QUALITY.high;
    this.resize();
  }

  get width() { return this.canvas.clientWidth; }
  get height() { return this.canvas.clientHeight; }

  resize() {
    // a hidden tab or a collapsed pane can report a 0×0 window: keep at least 1 px (a 0-sized
    // canvas or render target breaks WebGL and drawImage); the real size comes with the next resize
    // this.fixed = [w, h] renders at an exact size regardless of the window (video capture)
    const w = this.fixed ? this.fixed[0] : Math.max(1, innerWidth), h = this.fixed ? this.fixed[1] : Math.max(1, innerHeight);
    const pr = this.fixed ? 1 : Math.min(devicePixelRatio || 1, 2) * this.q.pr;
    this.r.setPixelRatio(pr);
    this.r.setSize(w, h, false);
    const W = Math.floor(w * pr), H = Math.floor(h * pr);
    this.rtA?.dispose(); this.rtB?.dispose();
    this.rtA = new THREE.WebGLRenderTarget(W, H, {
      type: THREE.HalfFloatType, samples: this.q.msaa,
      depthTexture: new THREE.DepthTexture(W, H),
    });
    this.rtB = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false });
    for (const t of [...(this.down || []), ...(this.up || [])]) t.dispose();
    this.down = []; this.up = [];
    let bw = W, bh = H;
    for (let i = 0; i < 6; i++) {
      bw = Math.max(1, bw >> 1); bh = Math.max(1, bh >> 1);
      const o = { type: THREE.HalfFloatType, depthBuffer: false };
      this.down.push(new THREE.WebGLRenderTarget(bw, bh, o));
      this.up.push(new THREE.WebGLRenderTarget(bw, bh, o));
    }
    this.hasPrev = false;
    this.onResize?.(w, h);
  }

  resetHistory() { this.hasPrev = false; }

  pass(mat, target) {
    this.quad.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.quadScene, this.quadCam);
  }

  runBloom(src) {
    const d = this.downMat.uniforms, u = this.upMat.uniforms;
    let prev = src, pw = this.rtA.width, ph = this.rtA.height;
    for (let i = 0; i < this.down.length; i++) {
      d.tSrc.value = prev; d.uTexel.value.set(1 / pw, 1 / ph); d.uFirst.value = i === 0 ? 1 : 0;
      this.pass(this.downMat, this.down[i]);
      prev = this.down[i].texture; pw = this.down[i].width; ph = this.down[i].height;
    }
    let small = this.down[this.down.length - 1];
    for (let i = this.down.length - 2; i >= 0; i--) {
      u.tSmall.value = small.texture; u.tCur.value = this.down[i].texture;
      u.uTexel.value.set(1 / small.width, 1 / small.height);
      this.pass(this.upMat, this.up[i]);
      small = this.up[i];
    }
    return small.texture;
  }

  render(scene, camera, { post = false, motionBlur = 0, dt = 1 / 60 } = {}) {
    const r = this.r;
    this.time += dt;
    if (!post) {
      r.setRenderTarget(null);
      r.render(scene, camera);
      return;
    }
    camera.updateMatrixWorld();
    this.curVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    r.setRenderTarget(this.rtA);
    r.render(scene, camera);
    let src = this.rtA.texture;
    if (motionBlur > 0.01 && this.hasPrev) {
      const u = this.blurMat.uniforms;
      u.tDiffuse.value = this.rtA.texture;
      u.tDepth.value = this.rtA.depthTexture;
      u.uInvVP.value.copy(this.curVP).invert();
      u.uPrevVP.value.copy(this.prevVP);
      // frame-rate independent shutter (~1/120 s scaled by strength)
      u.uStrength.value = motionBlur * Math.min(1.5, (1 / 60) / Math.max(dt, 1 / 240));
      this.quad.material = this.blurMat;
      r.setRenderTarget(this.rtB);
      r.render(this.quadScene, this.quadCam);
      src = this.rtB.texture;
    }
    this.finalMat.uniforms.tBloom.value = this.bloom > 0 ? this.runBloom(src) : this.blackTex;
    this.finalMat.uniforms.uBloom.value = 0.07 * this.bloom;
    this.finalMat.uniforms.tDiffuse.value = src;
    this.finalMat.uniforms.uTime.value = this.time % 100;
    this.finalMat.uniforms.uSig.value = this.videoSig || 0;
    this.finalMat.uniforms.uVision.value = Math.max(0, VISIONS.indexOf(this.vision));
    this.finalMat.uniforms.uGain.value = this.visionGain || 1;
    this.finalMat.uniforms.uPal.value = Math.max(0, PALS.indexOf(this.thermalPalette));
    this.finalMat.uniforms.uRes.value.set(r.domElement.width, r.domElement.height);
    this.quad.material = this.finalMat;
    r.setRenderTarget(null);
    r.render(this.quadScene, this.quadCam);
    this.prevVP.copy(this.curVP);
    this.hasPrev = true;
  }
}
