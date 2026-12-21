// Procedural textures (tileable), generated once and cached.
import * as THREE from 'three';
import { smoothstep as ss } from './noise.js';

let ANISO = 8;
export function setAnisotropy(a) { ANISO = a; }
const cache = new Map();

function hash(x, y, s) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, per, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % per) + per) % per, y0 = ((yi % per) + per) % per;
  const x1 = (x0 + 1) % per, y1 = (y0 + 1) % per;
  const a = hash(x0, y0, seed), b = hash(x1, y0, seed), c = hash(x0, y1, seed), d = hash(x1, y1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function tfbm(u, v, base, oct, seed, gain = 0.5) {
  let s = 0, a = 1, n = 0, per = base;
  for (let i = 0; i < oct; i++) { s += a * vnoise(u * per, v * per, per, seed + i * 31); n += a; a *= gain; per *= 2; }
  return s / n;
}
const clamp8 = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : (v * 255) | 0);

function setup(t, srgb) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = ANISO;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.needsUpdate = true;
}

// Photo-scanned CC0 textures (Poly Haven, see public/tex/LICENSE.txt). When loaded they replace
// the procedural versions with the same key; otherwise the procedural fallback is used.
const PHOTO = {
  grass: 'leafy_grass', dirt: 'brown_mud_leaves_01', rock: 'rocky_terrain_02', bark: 'pine_bark',
  planks: 'wood_planks', concrete: 'concrete_floor_worn_001', asphalt: 'asphalt_02',
  sand: 'coast_sand_01', corrugated: 'corrugated_iron_02', forest: 'forest_ground_04', containerSide: 'container_side', rust: 'rusty_metal_02',
};
const photos = new Map();
let photoPromise = null;
export function loadPhotoTextures() {
  if (photoPromise) return photoPromise;
  const loader = new THREE.TextureLoader();
  const base = import.meta.env.BASE_URL + 'tex/';
  const load = (file, srgb) => loader.loadAsync(base + file).then((t) => { setup(t, srgb); return t; });
  photoPromise = Promise.all(Object.entries(PHOTO).map(async ([key, id]) => {
    try {
      const [map, normalMap] = await Promise.all([load(id + '_diff.jpg', true), load(id + '_nor.jpg', false)]);
      if (key === 'containerSide') greyscale(map);
      photos.set(key, { map, normalMap, photo: true });
    } catch (e) { console.warn('texture missing, using procedural', id); }
  }));
  return photoPromise;
}
// Turn a painted texture into neutral grey (mean ~0.8) so it can be tinted with material.color.
function greyscale(t) {
  const img = t.image, c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
  let sum = 0;
  for (let i = 0; i < p.length; i += 4) sum += p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11;
  const k = (0.8 * 255) / (sum / (p.length / 4));
  for (let i = 0; i < p.length; i += 4) { const l = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) * k; p[i] = p[i + 1] = p[i + 2] = l; }
  g.putImageData(d, 0, 0);
  t.image = c; t.needsUpdate = true;
}
export function photoTex(key, fallback) { return photos.get(key) || (fallback ? Tex[fallback]() : null); }

function gen(key, size, fn, normalStrength = 0, srgb = true) {
  if (photos.has(key)) return photos.get(key);
  if (cache.has(key)) return cache.get(key);
  const N = size * size;
  const col = new Uint8Array(N * 4);
  const hs = normalStrength ? new Float32Array(N) : null;
  const o = { r: 0, g: 0, b: 0, a: 1, h: 0 };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      o.r = o.g = o.b = 0; o.a = 1; o.h = 0;
      fn(x / size, y / size, o);
      const i = y * size + x, j = i * 4;
      col[j] = clamp8(o.r); col[j + 1] = clamp8(o.g); col[j + 2] = clamp8(o.b); col[j + 3] = clamp8(o.a);
      if (hs) hs[i] = o.h;
    }
  }
  const map = new THREE.DataTexture(col, size, size);
  setup(map, srgb);
  let normalMap = null;
  if (hs) {
    const nd = new Uint8Array(N * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const xl = (x - 1 + size) % size, xr = (x + 1) % size, yd = (y - 1 + size) % size, yu = (y + 1) % size;
        const dx = (hs[y * size + xr] - hs[y * size + xl]) * normalStrength;
        const dy = (hs[yu * size + x] - hs[yd * size + x]) * normalStrength;
        const len = Math.hypot(dx, dy, 1);
        const j = (y * size + x) * 4;
        nd[j] = clamp8((-dx / len) * 0.5 + 0.5);
        nd[j + 1] = clamp8((-dy / len) * 0.5 + 0.5);
        nd[j + 2] = clamp8((1 / len) * 0.5 + 0.5);
        nd[j + 3] = 255;
      }
    }
    normalMap = new THREE.DataTexture(nd, size, size);
    setup(normalMap, false);
  }
  const res = { map, normalMap };
  cache.set(key, res);
  return res;
}

function set(o, r, g, b, s = 1) { o.r = r * s; o.g = g * s; o.b = b * s; }

export const Tex = {
  snow: () => gen('snow', 512, (u, v, o) => {
    const n1 = tfbm(u, v, 4, 5, 411), n2 = tfbm(u, v, 128, 2, 412), d = tfbm(u, v, 2, 3, 413);
    const s = 0.9 + 0.06 * n1 + 0.04 * n2;
    set(o, 0.92, 0.95, 1.0, s);
    o.h = n1 * 0.7 + n2 * 0.3 + d * 0.4;
  }, 1.4),
  sand: () => gen('sand', 512, (u, v, o) => {
    const n1 = tfbm(u, v, 4, 5, 301), n2 = tfbm(u, v, 256, 1, 302), w = tfbm(u, v, 3, 3, 303);
    const rip = Math.sin((v * 22 + w * 5 + u * 3) * Math.PI * 2) * 0.5 + 0.5;
    const s = 0.86 + 0.1 * n1 + 0.1 * n2 + rip * 0.05;
    set(o, 0.80, 0.70, 0.53, s);
    o.h = rip * 0.6 + n2 * 0.5;
  }, 2.2),

  brick: () => gen('brick', 512, (u, v, o) => {
    const rows = 16, cols = 8;
    const r = Math.floor(v * rows), lv = v * rows - r;
    const uu = u * cols + (r % 2) * 0.5, c = Math.floor(uu), lu = uu - c;
    const mortar = Math.min(ss(0.0, 0.08, lv), ss(1.0, 0.92, lv), ss(0.0, 0.04, lu), ss(1.0, 0.96, lu));
    const tone = 0.75 + 0.35 * hash(c, r, 401);
    const n = tfbm(u, v, 64, 2, 402), soot = ss(0.55, 0.8, tfbm(u, v, 3, 4, 403));
    const k = (1 - soot * 0.55);
    if (mortar < 0.5) set(o, 0.58, 0.55, 0.5, (0.8 + 0.2 * n) * k);
    else set(o, 0.55 * tone, 0.27 * tone, 0.18 * tone, (0.85 + 0.25 * n) * k);
    o.h = mortar * 0.8 + n * 0.2;
  }, 3),

  grass: () => gen('grass', 512, (u, v, o) => {
    const n1 = tfbm(u, v, 6, 5, 11), n2 = tfbm(u, v, 128, 1, 12), n3 = tfbm(u, v, 2, 3, 13), n4 = tfbm(u, v, 32, 2, 14);
    let r = 0.19 + 0.2 * n1, g = 0.27 + 0.2 * n1, b = 0.08 + 0.07 * n1;
    const dry = ss(0.55, 0.8, n3);
    r += dry * 0.14; g += dry * 0.05; b += dry * 0.03;
    const s = 0.68 + 0.64 * n2 * (0.5 + n4);
    set(o, r, g, b, s);
    o.h = n2 * 0.7 + n4 * 0.3;
  }, 2.0),

  dirt: () => gen('dirt', 512, (u, v, o) => {
    const n1 = tfbm(u, v, 4, 5, 21), n2 = tfbm(u, v, 64, 2, 22), n3 = tfbm(u, v, 16, 2, 23);
    let r = 0.40 + 0.16 * n1, g = 0.31 + 0.13 * n1, b = 0.21 + 0.1 * n1;
    const peb = ss(0.66, 0.74, n2) * (0.5 + n3);
    const s = 0.8 + 0.35 * n2 + peb * 0.35;
    set(o, r, g, b, s);
    o.h = n2 + peb;
  }, 2.5),

  rock: () => gen('rock', 512, (u, v, o) => {
    const n1 = tfbm(u, v, 4, 6, 31), n2 = tfbm(u, v, 32, 3, 32);
    const crack = ss(0.04, 0.0, Math.abs(tfbm(u, v, 8, 3, 33) - 0.5));
    const g = 0.36 + 0.22 * n1 + 0.12 * n2 - crack * 0.18;
    set(o, g * 1.02, g, g * 0.95);
    o.h = n1 + n2 * 0.5 - crack;
  }, 3),

  bark: () => gen('bark', 512, (u, v, o) => {
    const w = tfbm(u, v, 4, 3, 41);
    const ridge = Math.abs(Math.sin((u * 18 + w * 3.5) * Math.PI));
    const n = tfbm(u * 1, v, 32, 2, 42);
    const s = 0.45 + 0.55 * ridge * (0.7 + 0.5 * n);
    set(o, 0.27, 0.2, 0.14, s);
    o.h = ridge + n * 0.3;
  }, 4),

  logEnd: () => gen('logEnd', 256, (u, v, o) => {
    const dx = u - 0.5, dy = v - 0.5;
    const r = Math.hypot(dx, dy) * 2 + tfbm(u, v, 8, 2, 51) * 0.05;
    const ring = 0.5 + 0.5 * Math.sin(r * 70);
    if (r > 0.94) set(o, 0.25, 0.18, 0.12, 0.7 + 0.3 * ring);
    else set(o, 0.72, 0.56, 0.36, 0.78 + 0.2 * ring - r * 0.15);
    o.h = ring * 0.3;
  }, 1.5),

  planks: () => gen('planks', 512, (u, v, o) => {
    const rows = 6;
    const k = Math.floor(v * rows), lv = v * rows - k;
    const off = hash(k, 3, 7);
    const grain = Math.sin((u * 6 + tfbm((u + off) % 1, v, 4, 3, 61) * 4) * Math.PI * 6) * 0.5 + 0.5;
    const tone = 0.8 + 0.35 * hash(k, 5, 9);
    const seam = ss(0.06, 0.0, Math.min(lv, 1 - lv));
    const n = tfbm(u, v, 32, 2, 62);
    const s = tone * (0.75 + 0.18 * grain + 0.12 * n) * (1 - seam * 0.7);
    set(o, 0.52, 0.38, 0.25, s);
    o.h = grain * 0.4 - seam;
  }, 2),

  concrete: () => gen('concrete', 512, (u, v, o) => {
    const n1 = tfbm(u, v, 4, 5, 71), n2 = tfbm(u, v, 128, 1, 72), st = tfbm(u, v, 2, 3, 73);
    const crack = ss(0.012, 0.0, Math.abs(tfbm(u, v, 6, 3, 74) - 0.5)) * ss(0.5, 0.7, st);
    const g = (0.56 + 0.12 * n1 - 0.12 * ss(0.6, 0.9, st)) * (0.9 + 0.15 * n2) - crack * 0.25;
    set(o, g, g * 0.99, g * 0.96);
    o.h = n2 * 0.5 - crack;
  }, 1.5),

  asphalt: () => gen('asphalt', 512, (u, v, o) => {
    const n1 = tfbm(u, v, 4, 4, 81), n2 = tfbm(u, v, 128, 1, 82), n3 = tfbm(u, v, 256, 1, 83);
    const g = 0.18 + 0.06 * n1 + 0.1 * ss(0.6, 0.8, n2) * n3;
    set(o, g, g, g * 1.04);
    o.h = n2 * n3;
  }, 2),

  corrugated: () => gen('corrugated', 512, (u, v, o) => {
    const s = Math.sin(u * Math.PI * 2 * 16);
    const rust = ss(0.62, 0.8, tfbm(u, v, 4, 4, 91)) * (0.4 + 0.6 * ss(0.4, 0.0, v));
    const dirt = tfbm(u, v, 16, 3, 92);
    const base = 0.78 + 0.12 * s + 0.1 * dirt;
    o.r = base * (1 - rust) + 0.42 * rust;
    o.g = base * (1 - rust) + 0.24 * rust;
    o.b = base * (1 - rust) + 0.12 * rust;
    o.h = s;
  }, 3),

  carbon: () => gen('carbon', 256, (u, v, o) => {
    const cx = Math.floor(u * 32), cy = Math.floor(v * 32);
    const fx = u * 32 - cx, fy = v * 32 - cy;
    const dir = (cx + cy) & 1;
    const f = dir ? fx : fy;
    const fiber = 0.5 + 0.5 * Math.sin(f * Math.PI * 8);
    const edge = ss(0.0, 0.15, Math.min(dir ? fy : fx, 1 - (dir ? fy : fx)));
    const g = 0.06 + 0.1 * fiber * edge + (dir ? 0.05 : 0);
    set(o, g, g, g * 1.05);
    o.h = edge * (dir ? 1 : 0.6);
  }, 1.2),

  cuttingMat: () => gen('cuttingMat', 1024, (u, v, o) => {
    const minor = Math.min(Math.abs(((u * 64) % 1) - 0.5), Math.abs(((v * 64) % 1) - 0.5));
    const major = Math.min(Math.abs(((u * 8) % 1) - 0.5), Math.abs(((v * 8) % 1) - 0.5));
    const lm = ss(0.47, 0.5, minor), lM = ss(0.485, 0.5, major);
    const n = tfbm(u, v, 16, 3, 99);
    const s = 0.92 + 0.12 * n;
    o.r = (0.05 + 0.3 * lm + 0.45 * lM) * s;
    o.g = (0.36 + 0.3 * lm + 0.4 * lM) * s;
    o.b = (0.30 + 0.3 * lm + 0.4 * lM) * s;
  }),

  needles: () => gen('needles', 256, (u, v, o) => {
    const n = tfbm(u, v, 32, 3, 111), m = tfbm(u, v, 4, 3, 112);
    set(o, 0.12, 0.2, 0.09, 0.6 + 0.6 * n * (0.6 + m));
  }),

  macro: () => gen('macro', 256, (u, v, o) => {
    const n = tfbm(u, v, 4, 5, 121);
    o.r = o.g = o.b = n;
  }, 0, false),

  waterNormal: () => gen('water', 512, (u, v, o) => {
    o.h = tfbm(u, v, 8, 4, 131) + 0.5 * tfbm(u, v, 32, 2, 132);
  }, 6),
};

function canvasTex(key, w, h, draw, srgb = true) {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = ANISO;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  cache.set(key, t);
  return t;
}

function rnd(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

export const CTex = {
  palmFrond: () => canvasTex('palmFrond', 256, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.lineCap = 'round';
    for (let y = h - 12; y > 4; y -= 3) {
      const t = 1 - y / h, L = (w / 2 - 6) * Math.min(1, Math.sin(Math.min(1, (1 - t) * 1.25) * Math.PI * 0.95) + 0.12);
      for (const s of [-1, 1]) {
        const c = 35 + ((y * 7919) % 30);
        g.strokeStyle = `rgb(${c + 25},${c + 75},${c})`; g.lineWidth = 4.5;
        g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + s * L * 0.55, y - 10, w / 2 + s * L, y - 4 + L * 0.12); g.stroke();
      }
    }
    g.strokeStyle = '#8a7a3a'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, 0); g.stroke();
  }),
  leaves: () => canvasTex('leaves', 256, 256, (g, w, h) => {
    const r = rnd(7);
    g.strokeStyle = 'rgba(70,50,30,0.9)'; g.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      g.beginPath(); g.moveTo(128, 128);
      g.lineTo(128 + (r() - 0.5) * 200, 128 + (r() - 0.5) * 200); g.stroke();
    }
    for (let i = 0; i < 260; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 105;
      const x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d;
      g.save(); g.translate(x, y); g.rotate(r() * Math.PI * 2);
      const l = 20 + r() * 26;
      g.fillStyle = `hsl(${78 + r() * 34},${38 + r() * 25}%,${16 + r() * 24}%)`;
      g.beginPath(); g.ellipse(0, 0, 8 + r() * 6, 3.5 + r() * 3, 0, 0, Math.PI * 2); g.fill();
      g.restore();
      void l;
    }
  }),
  pineBranch: () => canvasTex('pineBranch', 256, 128, (g, w, h) => {
    const r = rnd(11);
    g.strokeStyle = 'rgb(60,42,28)'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 64); g.quadraticCurveTo(128, 70, 250, 80); g.stroke();
    for (let i = 0; i < 520; i++) {
      const t = r();
      const x = t * 245, y = 64 + t * 16 * t;
      const len = (1 - t * 0.6) * (22 + r() * 22);
      const a = (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.9) + 0.2;
      g.strokeStyle = `hsl(${105 + r() * 30},${28 + r() * 20}%,${12 + r() * 16}%)`;
      g.lineWidth = 1.4 + r();
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len * 0.5 + len * 0.3, y + Math.sin(a) * len); g.stroke();
    }
  }),
  grassCard: () => canvasTex('grassCard', 128, 128, (g) => {
    const r = rnd(5);
    for (let i = 0; i < 70; i++) {
      const x = 4 + r() * 120, hgt = 50 + r() * 76, bend = (r() - 0.5) * 30;
      g.strokeStyle = `hsl(${70 + r() * 30},${35 + r() * 20}%,${18 + r() * 22}%)`;
      g.lineWidth = 1.5 + r() * 2;
      g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + bend * 0.3, 128 - hgt * 0.5, x + bend, 128 - hgt); g.stroke();
    }
  }),
  propBlur: () => canvasTex('propBlur', 256, 256, (g) => {
    const grd = g.createRadialGradient(128, 128, 10, 128, 128, 127);
    grd.addColorStop(0, 'rgba(255,255,255,0)');
    grd.addColorStop(0.12, 'rgba(255,255,255,0.15)');
    grd.addColorStop(0.45, 'rgba(255,255,255,0.55)');
    grd.addColorStop(0.85, 'rgba(255,255,255,0.4)');
    grd.addColorStop(0.97, 'rgba(255,255,255,0.65)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  }),
};

export function labelTexture(key, w, h, draw) {
  return canvasTex('label:' + key, w, h, draw);
}
