// Freestyle spots: big structures to dive, gap, power-loop and proxy around.
// Each spot is placed automatically in a free, fairly flat area away from circuits and spawn pads.
import * as THREE from 'three';
import { Tex } from '../core/textures.js';

const std = (o) => new THREE.MeshStandardMaterial(o);
let MAT = null;
function mats(M) {
  if (MAT && MAT.M === M) return MAT;
  const brick = Tex.brick();
  const b = std({ map: brick.map, normalMap: brick.normalMap, color: 0xc9b7a2, roughness: 0.92 });
  b.userData.tile = 3;
  MAT = {
    M,
    brick: b,
    red: std({ color: 0xb8322a, roughness: 0.55, metalness: 0.35 }),
    paint: std({ color: 0xe9e7e1, roughness: 0.6, metalness: 0.3 }),
    cable: std({ color: 0x1b1b1d, roughness: 0.6, metalness: 0.4 }),
    redLamp: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2a1a).multiplyScalar(3) }),
    glass: std({ color: 0x2a3a44, roughness: 0.15, metalness: 0.6 }),
    tank: std({ color: 0x8c9aa3, roughness: 0.55, metalness: 0.5 }),
  };
  return MAT;
}

// local frame: x along the spot's yaw, y up from `base`, z across
function frame(kit, x0, z0, yaw, base) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const W = (lx, lz) => [x0 + lx * c + lz * s, z0 - lx * s + lz * c];
  return {
    W, base, yaw,
    box(lx, ly, lz, sx, sy, sz, mat, collide = true) {
      const [x, z] = W(lx, lz);
      kit.box({ x, y: base + ly + sy / 2, z, sx, sy, sz, yaw, mat, ground: false, collide });
    },
    // collision only (for curved visual meshes)
    col(lx, ly, lz, sx, sy, sz) {
      const [x, z] = W(lx, lz);
      kit.cw.addBox(x, base + ly + sy / 2, z, sx / 2, sy / 2, sz / 2, yaw);
    },
    // straight ramp rising from (x0, 0) to (x1, h) along local x
    ramp(x0, x1, ly, h, depth, mat) {
      const L = Math.hypot(x1 - x0, h), ang = Math.atan2(h, x1 - x0);
      const [x, z] = W((x0 + x1) / 2, 0);
      kit.boxR({ x, y: base + ly + h / 2 - 0.1 * Math.abs(Math.cos(ang)), z, sx: L, sy: 0.2, sz: depth, rz: ang, ry: yaw, mat });
      const n = 5;
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; this.col(x0 + (x1 - x0) * t, ly, 0, Math.abs(x1 - x0) / n, Math.max(0.05, h * t), depth); }
    },
    beam(a, b, r, mat, collide = true) {
      const [ax, az] = W(a[0], a[2]), [bx, bz] = W(b[0], b[2]);
      kit.beam({ a: [ax, base + a[1], az], b: [bx, base + b[1], bz], r, mat, seg: 6, collide });
    },
    rubble(lx, lz, n, rng, mat) {
      for (let i = 0; i < n; i++) {
        const [x, z] = W(lx + (rng() - 0.5) * 3, lz + (rng() - 0.5) * 3);
        const sx = 0.4 + rng() * 1.2;
        kit.boxR({ x, y: kit.h(x, z) + 0.15, z, sx, sy: 0.25 + rng() * 0.4, sz: 0.4 + rng() * 1.1, rx: (rng() - 0.5) * 0.6, ry: rng() * 3, rz: (rng() - 0.5) * 0.6, mat, collide: false });
      }
    },
    mesh(geo, mat, ly = 0) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x0, base + ly, z0), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, 1, 1));
      kit.mesh(geo, mat, m);
    },
  };
}

// square lattice column: corners at +-w/2 tapering, levels every `step`
function lattice(f, cx, cz, y0, H, w0, w1, step, matA, matB, r = 0.1) {
  const lv = Math.max(2, Math.round(H / step));
  const half = (y) => (w0 + (w1 - w0) * (y / H)) / 2;
  const C = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  for (let i = 0; i < lv; i++) {
    const ya = (H * i) / lv, yb = (H * (i + 1)) / lv, ha = half(ya), hb = half(yb);
    const mat = i % 2 ? matB : matA;
    for (let k = 0; k < 4; k++) {
      const [sx, sz] = C[k], [tx, tz] = C[(k + 1) % 4];
      f.beam([cx + sx * ha, y0 + ya, cz + sz * ha], [cx + sx * hb, y0 + yb, cz + sz * hb], r, mat);
      f.beam([cx + sx * hb, y0 + yb, cz + sz * hb], [cx + tx * hb, y0 + yb, cz + tz * hb], r * 0.55, mat);
      const flip = (i + k) % 2;
      f.beam([cx + (flip ? sx : tx) * ha, y0 + ya, cz + (flip ? sz : tz) * ha], [cx + (flip ? tx : sx) * hb, y0 + yb, cz + (flip ? tz : sz) * hb], r * 0.45, mat);
    }
  }
}

export function adTexture(lines, bg, fg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 212;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 512, 212); gr.addColorStop(0, bg[0]); gr.addColorStop(1, bg[1]);
  g.fillStyle = gr; g.fillRect(0, 0, 512, 212);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'italic 900 78px system-ui, sans-serif'; g.fillText(lines[0], 256, 88);
  g.font = '700 30px system-ui, sans-serif'; g.fillText(lines[1], 256, 158);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---------------- structures ----------------
const BUILD = {
  // unfinished concrete frame ("bando"): fly through floors, dive the stairwell hole
  bando: { hx: 9, hz: 7, H: 11, stunts: [{ name: 'Bando Floor Gap', pts: 250, c: [0, 1.9, 2.8], axis: 'x', w: 4.6, h: 2.8 }, { name: 'Bando Hole Dive', pts: 450, c: [-5.07, 8.6, -2.8], axis: 'y', w: 4.3, h: 4.8 }], build(f, A, rng) {
    const M = A.M;
    const xs = [-7.6, -2.53, 2.53, 7.6], zs = [-5.6, 0, 5.6];
    const lv = [0.3, 3.7, 7.1, 10.5];
    for (const x of xs) for (const z of zs) {
      const broken = (x === 7.6 && z === -5.6) || (x === -2.53 && z === 5.6);
      const top = broken ? lv[2] + 1.2 : lv[3];
      f.box(x, lv[0], z, 0.5, top - lv[0], 0.5, M.concrete);
      if (broken) for (let k = 0; k < 4; k++) f.beam([x - 0.15 + (k % 2) * 0.3, top, z - 0.15 + (k >> 1) * 0.3], [x - 0.15 + (k % 2) * 0.3 + (rng() - 0.5) * 0.4, top + 0.9, z - 0.15 + (k >> 1) * 0.3 + (rng() - 0.5) * 0.4], 0.025, M.steelDark, false);
    }
    // slabs as bay tiles, some missing
    const holes = [[[1, 0]], [[2, 1], [0, 0]], [[0, 0], [0, 1], [1, 1], [2, 0]]];
    for (let L = 1; L <= 3; L++) {
      for (let bx = 0; bx < 3; bx++) for (let bz = 0; bz < 2; bz++) {
        if (holes[L - 1].some(([a, b]) => a === bx && b === bz)) continue;
        const x0 = xs[bx], x1 = xs[bx + 1], z0 = zs[bz], z1 = zs[bz + 1];
        f.box((x0 + x1) / 2, lv[L] - 0.3, (z0 + z1) / 2, x1 - x0 + 0.5, 0.3, z1 - z0 + 0.5, M.concrete);
      }
    }
    // ground floor back wall with windows, a half side wall upstairs
    for (const [a, b] of [[-7.6, -5.6], [-3.6, -1.4], [1.4, 3.6], [5.6, 7.6]]) f.box((a + b) / 2, lv[0], 5.75, b - a, 3.1, 0.25, M.concrete);
    for (const [a, b] of [[-5.6, -3.6], [-1.4, 1.4], [3.6, 5.6]]) { f.box((a + b) / 2, lv[0], 5.75, b - a, 1.0, 0.25, M.concrete); f.box((a + b) / 2, lv[0] + 2.6, 5.75, b - a, 0.5, 0.25, M.concrete); }
    f.box(-7.75, lv[1], -2.8, 0.25, 1.2, 5.6, M.concrete);
    // stairs up to the first floor
    for (let i = 0; i < 8; i++) f.box(-0.6 + i * 0.55, lv[0], -3.6, 0.55, 0.42 * (i + 1), 1.2, M.concrete);
    // foundation slab
    f.box(0, -2.5, 0, 16.6, 2.8, 12.6, M.concrete);
    f.rubble(4, -3, 7, rng, M.concrete);
    f.rubble(-9.5, 2, 5, rng, M.concrete);
  } },

  // red/white radio mast with a landing platform halfway up
  mast: { hx: 4, hz: 4, H: 44, stunts: [{ name: 'Mast Dive', pts: 350, c: [0, 26, 0], axis: 'y', w: 9, h: 9 }], build(f, A) {
    const H = 38;
    lattice(f, 0, 0, 0, H, 4.2, 1.2, 3.2, A.red, A.paint, 0.11);
    const yp = 19, w = 4.2 + (1.2 - 4.2) * (yp / H) + 1.6;
    f.box(0, yp, 0, w, 0.14, w, A.M.steelDark);
    for (const [x, z, sx, sz] of [[w / 2, 0, 0.06, w], [-w / 2, 0, 0.06, w], [0, w / 2, w, 0.06], [0, -w / 2, w, 0.06]]) f.box(x, yp + 0.14, z, sx, 1.0, sz, A.M.metal, false);
    f.beam([0, H, 0], [0, H + 6, 0], 0.08, A.paint);
    f.mesh(new THREE.SphereGeometry(0.25, 10, 8).translate(0, H + 6.2, 0), A.redLamp);
    f.mesh(new THREE.SphereGeometry(0.2, 10, 8).translate(0, yp + 0.3, 0), A.redLamp);
    const dish = new THREE.CylinderGeometry(0.9, 0.6, 0.25, 16).rotateZ(Math.PI / 2);
    f.mesh(dish.clone().translate(1.3, 28, 0), A.paint);
    f.mesh(dish.clone().rotateY(2.1).translate(-0.7, 31, 1.0), A.paint);
    f.box(0, -1.2, 0, 6, 1.5, 6, A.M.concrete);
    for (const [x, z] of [[4, 3], [-3, 4]]) f.box(x, 0.3, z, 2.2, 2.4, 1.8, A.M.roofGrey);
  } },

  // ruined brick aqueduct: arches to gap and power-loop, broken end to dive
  aqueduct: { hx: 21, hz: 2, H: 13, stunts: [-13.85, -4.65, 4.55].map((x) => ({ name: 'Aqueduct Arch', pts: 200, c: [x, 4.5, 0], axis: 'z', w: 6.4, h: 9 })), build(f, A) {
    const N = 4, s = 7, p = 2.2, T = 2.4, hs = 7, R = s / 2, top = 12.5;
    const L = N * s + (N + 1) * p, x0 = -L / 2;
    for (let i = 0; i <= N; i++) {
      const px = x0 + i * (s + p) + p / 2;
      const ph = i === N ? hs + 1.5 : top;
      f.box(px, -1.5, 0, p, ph + 1.5, T, A.brick);
    }
    for (let i = 0; i < N - 1; i++) {
      const xc = x0 + p + i * (s + p) + s / 2;
      for (let y = hs; y < hs + R; y += 0.4) {
        const hw = Math.sqrt(Math.max(0, R * R - (y + 0.2 - hs) ** 2));
        const wdt = R - hw;
        if (wdt < 0.05) continue;
        f.box(xc - R + wdt / 2, y, 0, wdt, 0.4, T, A.brick);
        f.box(xc + R - wdt / 2, y, 0, wdt, 0.4, T, A.brick);
      }
      f.box(xc, hs + R, 0, s + 0.02, top - hs - R, T, A.brick);
    }
    // water channel walls on top, broken end
    const endX = x0 + (N - 1) * (s + p) + p;
    f.box((x0 + endX) / 2, top, 0.95, endX - x0, 0.7, 0.5, A.brick);
    f.box((x0 + endX) / 2 - 3, top, -0.95, endX - x0 - 6, 0.7, 0.5, A.brick);
  } },

  // concrete half-pipe, quarter pipes and a funbox: proxy & low tricks
  skatepark: { hx: 16, hz: 9, H: 4, stunts: [{ name: 'Funbox Skim', pts: 200, c: [0, 1.95, 0], axis: 'x', w: 2.8, h: 1.4 }], build(f, A, rng) {
    const M = A.M, R = 3.2;
    f.box(0, -1.5, 0, 31, 1.75, 17, M.concrete);
    const qp = (cx, dir, depth) => {
      const sh = new THREE.Shape();
      sh.moveTo(0, 0);
      for (let i = 0; i <= 12; i++) { const a = (i / 12) * (Math.PI / 2); sh.lineTo(R * Math.sin(a), R - R * Math.cos(a)); }
      sh.lineTo(R + 1.4, R); sh.lineTo(R + 1.4, 0); sh.lineTo(0, 0);
      const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 1 });
      g.translate(0, 0, -depth / 2);
      if (dir < 0) g.scale(-1, 1, 1);
      g.translate(cx, 0.25, 0);
      // planar UVs so the concrete texture doesn't stretch
      const pos = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + pos.getY(i)) / 4, pos.getZ(i) / 4);
      if (dir < 0) { const idx = g.index; if (idx) for (let i = 0; i < idx.count; i += 3) { const a = idx.getX(i); idx.setX(i, idx.getX(i + 1)); idx.setX(i + 1, a); } }
      g.computeVertexNormals();
      f.mesh(g, M.concrete);
      for (let i = 0; i < 8; i++) {
        const x = (i + 0.5) * (R / 8), y = R - Math.sqrt(R * R - x * x);
        f.col(cx + dir * x, 0.25, 0, R / 8, Math.max(0.05, y), depth);
      }
      f.box(cx + dir * (R + 0.7), 0.25, 0, 1.4, R, depth, M.concrete);
      f.beam([cx + dir * R, R + 0.3, -depth / 2], [cx + dir * R, R + 0.3, depth / 2], 0.06, M.metal);
    };
    qp(-10.5, -1, 10);
    qp(10.5, 1, 10);
    // funbox with kickers + rail
    f.box(0, 0.25, 0, 4, 0.9, 3, M.concrete);
    f.ramp(-4.2, -2, 0.25, 0.9, 3, M.concrete);
    f.ramp(4.2, 2, 0.25, 0.9, 3, M.concrete);
    f.beam([-3, 1.6, 5.5], [3, 1.6, 5.5], 0.05, M.metal);
    for (const x of [-2.6, 2.6]) f.beam([x, 0.25, 5.5], [x, 1.6, 5.5], 0.05, M.metal);
    // bowl-ish quarter at the far side, light poles
    for (const [x, z] of [[-14, 7.5], [14, -7.5]]) {
      f.box(x, 0.25, z, 0.25, 9, 0.25, M.steelDark);
      f.box(x, 9.25, z, 1.6, 0.3, 0.6, M.metal);
    }
  } },

  // tall billboard: gap under it, dive over it
  billboard: { hx: 7, hz: 2.5, H: 16, stunts: [{ name: 'Billboard Gap', pts: 200, c: [0, 5, 0], axis: 'z', w: 7.6, h: 9.6 }], build(f, A, rng, opts) {
    const M = A.M;
    for (const x of [-4.2, 4.2]) f.box(x, 0, 0, 0.6, 10.2, 0.6, M.steelDark);
    f.box(0, 10, 0, 13, 5.2, 0.35, M.steelDark);
    f.box(0, 9.6, -1.0, 13, 0.1, 1.2, M.steelDark);
    f.beam([-6.5, 10.6, -1.6], [6.5, 10.6, -1.6], 0.035, M.metal);
    const ad = std({ map: adTexture(opts.ad || ['PROPILOT', 'FLY FREE · FPV'], opts.adBg || ['#0d1b2a', '#1b6ca8'], '#fff'), roughness: 0.6 });
    for (const side of [-1, 1]) {
      const pl = new THREE.PlaneGeometry(12.6, 4.9);
      if (side > 0) pl.rotateY(Math.PI);
      pl.translate(0, 12.6, -0.19 * side);
      f.mesh(pl, ad);
    }
    f.box(0, -1.5, 0, 10, 1.7, 1.6, M.concrete);
  } },

  // steel pylon (used in lines of three with cables)
  pylon: { hx: 4, hz: 4, H: 26, build(f, A) {
    const M = A.M;
    lattice(f, 0, 0, 0, 20, 5, 1.6, 2.6, M.steelDark, M.steelDark, 0.11);
    lattice(f, 0, 0, 20, 5, 1.6, 0.6, 2.5, M.steelDark, M.steelDark, 0.08);
    for (const [y, w] of [[18.2, 6.5], [22.2, 4.5]]) {
      f.beam([-w, y, 0.7], [w, y, 0.7], 0.09, M.steelDark);
      f.beam([-w, y, -0.7], [w, y, -0.7], 0.09, M.steelDark);
      for (const s of [-1, 1]) { f.beam([s * w, y, 0], [s * 0.9, y + 1.6, 0], 0.07, M.steelDark); f.beam([s * w, y, -0.7], [s * w, y, 0.7], 0.07, M.steelDark); }
      for (const s of [-1, 1]) f.beam([s * (w - 0.3), y, 0], [s * (w - 0.3), y - 1.4, 0], 0.09, A.glass);
    }
    for (const [x, z] of [[2.5, 2.5], [-2.5, 2.5], [-2.5, -2.5], [2.5, -2.5]]) f.box(x, -1, z, 1.2, 1.3, 1.2, M.concrete);
  } },

  // tower crane with a hanging load: the classic dive + gap
  crane: { hx: 4, hz: 4, H: 42, stunts: [{ name: 'Under the Jib', pts: 300, c: [11, 27, 0], axis: 'z', w: 13, h: 11 }, { name: 'Crane Load Gap', pts: 450, c: [22, 5.2, 0], axis: 'z', w: 6.5, h: 9.5 }], build(f, A, rng) {
    const M = A.M, H = 34, Y = M.yellowSteel;
    lattice(f, 0, 0, 0, H, 2.0, 2.0, 2.5, Y, Y, 0.1);
    f.box(0, H, 0, 2.6, 1.2, 2.6, Y);
    f.box(1.2, H + 1.2, 1.7, 2.0, 2.0, 1.6, A.paint);
    f.box(1.2, H + 1.6, 2.55, 1.8, 1.1, 0.06, A.glass, false);
    // jib (+x) and counter-jib (-x)
    const J = 36, CJ = 12;
    for (const z of [-0.9, 0.9]) f.beam([1.3, H + 1.2, z], [J, H + 1.2, z], 0.08, Y);
    f.beam([1.3, H + 3.0, 0], [J, H + 1.6, 0], 0.08, Y);
    for (let x = 3; x < J; x += 3) {
      const yt = H + 3.0 - ((x - 1.3) / (J - 1.3)) * 1.4;
      for (const z of [-0.9, 0.9]) f.beam([x, H + 1.2, z], [x + 1.5, yt, 0], 0.05, Y);
      f.beam([x, H + 1.2, -0.9], [x, H + 1.2, 0.9], 0.05, Y);
    }
    for (const z of [-0.9, 0.9]) f.beam([-1.3, H + 1.2, z], [-CJ, H + 1.2, z], 0.09, Y);
    for (let x = -3; x > -CJ; x -= 3) f.beam([x, H + 1.2, -0.9], [x, H + 1.2, 0.9], 0.05, Y);
    for (let i = 0; i < 4; i++) f.box(-CJ + 1.2 + i * 1.0, H - 0.4, 0, 0.9, 1.6, 2.0, M.concrete);
    // apex and ties
    lattice(f, 0, 0, H + 1.2, 7, 1.6, 0.4, 2.4, Y, Y, 0.08);
    f.beam([0, H + 8.2, 0], [J * 0.62, H + 2.4, 0], 0.04, A.cable);
    f.beam([0, H + 8.2, 0], [-CJ + 0.5, H + 1.3, 0], 0.04, A.cable);
    // trolley, hook cable and a hanging container
    const tx = 22, hy = 12;
    f.box(tx, H + 0.6, 0, 1.6, 0.6, 2.0, Y, false);
    for (const z of [-0.25, 0.25]) f.beam([tx, H + 0.6, z], [tx, hy + 3.6, z], 0.025, A.cable);
    f.box(tx, hy + 2.9, 0, 0.7, 0.7, 0.5, Y);
    for (const [dx, dz] of [[-2.8, -1.1], [2.8, -1.1], [-2.8, 1.1], [2.8, 1.1]]) f.beam([tx, hy + 2.9, 0], [tx + dx, hy + 2.5, dz], 0.02, A.cable, false);
    f.box(tx, hy, 0, 6, 2.5, 2.4, M.container(0x2f6db0));
    f.box(0, -1.5, 0, 6, 1.8, 6, M.concrete);
  } },

  // 3-blade wind turbine; the rotor spins and its blades are solid
  turbine: { hx: 23, hz: 5, H: 70, stunts: [{ name: 'Rotor Punch', pts: 600, c: [0, 45.3, -3.9], axis: 'z', w: 30, h: 30 }], build(f, A, rng, opts, ctx) {
    const M = A.M, H = 44, R = 19;
    f.mesh(new THREE.CylinderGeometry(1.05, 1.9, H, 20, 1, true).translate(0, H / 2, 0), A.paint);
    f.col(0, 0, 0, 2.6, H, 2.6);
    f.box(0, -1.2, 0, 7, 1.6, 7, M.concrete);
    f.box(0, H - 0.2, 0.6, 2.8, 3, 7.5, A.paint);
    f.mesh(new THREE.SphereGeometry(1.2, 14, 10).scale(1, 1, 1.5).translate(0, H + 1.3, -3.6), A.paint);
    // rotor (own mesh, spins)
    const [wx, wz] = f.W(0, -3.9);
    const rotor = new THREE.Group();
    rotor.position.set(wx, f.base + H + 1.3, wz);
    rotor.rotation.y = f.yaw;
    const bladeGeo = new THREE.BufferGeometry();
    { // tapered, twisted blade along +y
      const sh = new THREE.Shape(); sh.moveTo(-0.9, 0); sh.quadraticCurveTo(-1.1, R * 0.25, -0.25, R); sh.lineTo(0.15, R); sh.quadraticCurveTo(0.6, R * 0.3, 0.7, 0); sh.lineTo(-0.9, 0);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 0.25, bevelEnabled: false, curveSegments: 6 });
      g.translate(0, 0.8, -0.12); bladeGeo.copy(g);
    }
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(bladeGeo, A.paint); b.rotation.z = (i * Math.PI * 2) / 3; b.castShadow = true; rotor.add(b); }
    ctx.scene.add(rotor);
    const cols = [];
    for (let i = 0; i < 3; i++) for (let k = 0; k < 6; k++) cols.push({ i, r: 2.5 + k * 3.1, c: ctx.cw.addDynamicBox(0.9, 0.9, 0.9) });
    const spd = 1.1 + rng() * 0.5;
    const fwd = new THREE.Vector3(Math.sin(f.yaw), 0, Math.cos(f.yaw));
    void fwd;
    ctx.updaters.push((t) => {
      const a = t * spd;
      rotor.rotation.z = a;
      const cy = Math.cos(f.yaw), sy = Math.sin(f.yaw);
      for (const { i, r, c } of cols) {
        const ang = a + (i * Math.PI * 2) / 3 + Math.PI / 2;
        const lx = Math.cos(ang) * r, ly = Math.sin(ang) * r;
        c.cx = rotor.position.x + lx * cy; c.cy = rotor.position.y + ly; c.cz = rotor.position.z - lx * sy;
        c.cos = cy; c.sin = sy;
      }
    });
  } },

  // old water tower on stilts: gap between the legs, dive past the tank
  watertower: { hx: 6, hz: 6, H: 24, stunts: [{ name: 'Tower Legs Gap', pts: 300, c: [0, 6, 0], axis: 'z', w: 5.5, h: 9 }], build(f, A) {
    const M = A.M, L = 3.6, top = 14;
    for (const [x, z] of [[L, L], [-L, L], [-L, -L], [L, -L]]) f.beam([x * 1.15, 0, z * 1.15], [x, top, z], 0.28, M.steelDark);
    for (const y of [5, 10]) for (const [a, b] of [[[L, L], [-L, L]], [[-L, -L], [L, -L]], [[L, L], [L, -L]], [[-L, L], [-L, -L]]]) {
      const s = 1 + (0.15 * (top - y)) / top;
      f.beam([a[0] * s, y, a[1] * s], [b[0] * s, y, b[1] * s], 0.08, M.steelDark);
    }
    f.box(0, top, 0, 9.4, 0.4, 9.4, M.steelDark);
    f.mesh(new THREE.CylinderGeometry(4.4, 4.4, 6.5, 28).translate(0, top + 0.4 + 3.25, 0), A.tank);
    f.col(0, top + 0.4, 0, 8.6, 6.5, 8.6);
    f.mesh(new THREE.ConeGeometry(4.7, 2.4, 28).translate(0, top + 7.1, 0), M.roofRed);
    for (let y = 0; y < top; y += 0.45) f.beam([L + 0.4, y, -0.3], [L + 0.4, y, 0.3], 0.025, M.metal, false);
    f.beam([L + 0.4, 0, -0.3], [L + 0.4, top + 6.9, -0.3], 0.03, M.metal, false);
    f.beam([L + 0.4, 0, 0.3], [L + 0.4, top + 6.9, 0.3], 0.03, M.metal, false);
  } },

  // broken highway overpass: dive through the collapsed span, gap under the deck
  overpass: { hx: 30, hz: 6, H: 12, stunts: [{ name: 'Overpass Gap', pts: 250, c: [-14, 3.5, 0], axis: 'x', w: 10, h: 6.5 }, { name: 'Broken Span Dive', pts: 400, c: [6, 9, 0], axis: 'y', w: 5, h: 10 }], build(f, A, rng) {
    const M = A.M, Y = 8;
    for (const x of [-26, -14, 14, 26]) { f.box(x, -1, -3.2, 1.6, Y + 1, 1.6, M.concrete); f.box(x, -1, 3.2, 1.6, Y + 1, 1.6, M.concrete); f.box(x, Y - 1, 0, 1.8, 1, 10, M.concrete); }
    f.box(-17.5, Y, 0, 27, 0.9, 11, M.concrete);
    f.box(21, Y, 0, 14, 0.9, 11, M.concrete);
    for (const [a, b] of [[-31, -4], [14, 28]]) for (const z of [-5.3, 5.3]) f.box((a + b) / 2, Y + 0.9, z, b - a, 0.9, 0.35, M.concrete);
    // fallen span slab leaning down into the gap, rebar hanging
    f.ramp(-4, 9, 0.2, Y - 0.6, 10, M.concrete);
    for (let i = 0; i < 9; i++) f.beam([-4 + (rng() - 0.5) * 0.4, Y + 0.3, -4.5 + i * 1.1], [-3 + rng() * 1.6, Y - 1.4 - rng(), -4.5 + i * 1.1], 0.03, M.steelDark, false);
    f.rubble(3, 6.5, 6, rng, M.concrete);
    f.box(-17.5, Y + 0.9, 0, 26, 0.02, 0.15, A.paint, false);
  } },

  // container stack with gaps between the boxes
  stack: { hx: 10, hz: 7, H: 10, stunts: [{ name: 'Container Slot', pts: 250, c: [0, 1.3, 0], axis: 'x', w: 2.4, h: 2.6 }], build(f, A, rng) {
    const M = A.M, cols = [0xb0322a, 0x2f6db0, 0x2e8b57, 0xd98e04, 0x6b6b6b, 0x8a2be2];
    const C = (x, y, z, yaw90) => f.box(x, y, z, yaw90 ? 2.44 : 6.06, 2.59, yaw90 ? 6.06 : 2.44, M.container(cols[Math.floor(rng() * cols.length)]));
    // two rows with a slot between them at ground, bridged on top
    for (const x of [-6.2, 0, 6.2]) { C(x, 0, -2.5); C(x, 0, 2.5); }
    for (const x of [-3.1, 3.1]) C(x, 2.59, 0);
    C(0, 5.18, 0, true);
    C(-9, 0, 0, true);
  } },
};

export function makeStuntAdder(ctx) {
  ctx.stunts = ctx.stunts || [];
  const addStunts = (list, x0, z0, yaw, base) => {
    if (!list) return;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const X = new THREE.Vector3(c, 0, -s), Z = new THREE.Vector3(s, 0, c), Y = new THREE.Vector3(0, 1, 0);
    for (const d of list) {
      const C = new THREE.Vector3(x0 + d.c[0] * c + d.c[2] * s, base + d.c[1], z0 - d.c[0] * s + d.c[2] * c);
      const [n, u, v] = d.axis === 'x' ? [X, Z, Y] : d.axis === 'z' ? [Z, X, Y] : [Y, X, Z];
      ctx.stunts.push({ name: d.name, pts: d.pts, c: C, n: n.clone(), u: u.clone(), v: v.clone(), hw: d.w / 2, hh: d.h / 2 });
    }
  };
  ctx.addStunts = addStunts;
  return addStunts;
}

// ---------------- placement ----------------
export function addFreestyle(ctx, spec) {
  const { kit, h, cw, corr, rng, def } = ctx;
  const A = mats(ctx.M);
  const placed = [];
  const tmp = [];
  const avoid = def.freestyleAvoid;
  const water = cw.water;

  const fits = (B, x0, z0, yaw, margin = 4) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    if (Math.hypot(x0, z0) > 230) return null;
    if (ctx.keep.some(([kx, kz]) => Math.hypot(kx - x0, kz - z0) < Math.max(B.hx, B.hz) + 14)) return null;
    if (placed.some((p) => Math.hypot(p.x - x0, p.z - z0) < p.r + Math.max(B.hx, B.hz) + 10)) return null;
    let lo = 1e9, hi = -1e9;
    const pts = [];
    const hx = B.hx + margin, hz = B.hz + margin;
    for (let u = -hx; u <= hx + 0.01; u += Math.max(2, hx / 6)) for (let v = -hz; v <= hz + 0.01; v += Math.max(2, hz / 4)) {
      const x = x0 + u * c + v * s, z = z0 - u * s + v * c;
      const y = h(x, z);
      if (y < water + 0.5) return null;
      if (avoid && avoid(x, z)) return null;
      if (corr(x, z) < 10) return null;
      lo = Math.min(lo, y); hi = Math.max(hi, y);
      pts.push([x, y, z]);
    }
    if (hi - lo > (B.flat ?? 3.5)) return null;
    const p = new THREE.Vector3();
    for (const [x, y, z] of pts) for (let dy = 1; dy < B.H; dy += 3) {
      p.set(x, Math.max(y, lo) + dy, z);
      if (cw.collide(p, 1.4, tmp)) return null;
    }
    return { lo, hi };
  };

  const addStunts = makeStuntAdder(ctx);
  const place = (type, opts = {}) => {
    const B = BUILD[type];
    const rMin = opts.rMin ?? 25, rMax = opts.rMax ?? 140;
    for (let tries = 0; tries < 500; tries++) {
      let x, z;
      if (opts.at && tries < 40) { x = opts.at[0] + (tries ? (rng() - 0.5) * tries : 0); z = opts.at[1] + (tries ? (rng() - 0.5) * tries : 0); }
      else { const a = rng() * Math.PI * 2, r = rMin + rng() * (rMax - rMin); x = Math.cos(a) * r; z = Math.sin(a) * r; }
      const yaw = opts.yaw ?? rng() * Math.PI;
      const ok = fits(B, x, z, yaw);
      if (!ok) continue;
      const f = frame(kit, x, z, yaw, ok.hi + (B.sink ?? 0));
      B.build(f, A, rng, opts, ctx);
      addStunts(B.stunts, x, z, yaw, ok.hi + (B.sink ?? 0));
      placed.push({ type, x, z, yaw, hx: B.hx, hz: B.hz, r: Math.max(B.hx, B.hz), base: ok.hi });
      return placed[placed.length - 1];
    }
    return null;
  };

  // a line of 3 pylons with sagging cables
  const pylonLine = (opts = {}) => {
    const B = BUILD.pylon, gap = 50;
    for (let tries = 0; tries < 200; tries++) {
      const a = rng() * Math.PI * 2, r = (opts.rMin ?? 30) + rng() * ((opts.rMax ?? 160) - (opts.rMin ?? 30));
      const yaw = rng() * Math.PI;
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
      const dx = Math.cos(yaw), dz = -Math.sin(yaw);
      const P = [-1, 0, 1].map((k) => [cx + dx * gap * k, cz + dz * gap * k]);
      const fitsAll = P.map(([x, z]) => fits(B, x, z, yaw));
      if (fitsAll.some((v) => !v)) continue;
      const tops = [];
      P.forEach(([x, z], i) => {
        const base = fitsAll[i].hi;
        B.build(frame(kit, x, z, yaw + Math.PI / 2, base), A, rng); // arms across the line
        placed.push({ type: 'pylon', x, z, yaw, hx: B.hx, hz: B.hz, r: B.hx, base });
        tops.push(base);
      });
      // cables between consecutive pylons (local x of the pylon is along the line)
      for (let i = 0; i < 2; i++) {
        for (const [off, y] of [[6.2, 16.8], [-6.2, 16.8], [4.2, 20.8], [-4.2, 20.8]]) {
          const ox = -Math.sin(yaw) * off, oz = -Math.cos(yaw) * off; // across the line
          const A0 = [P[i][0] + ox, tops[i] + y, P[i][1] + oz], A1 = [P[i + 1][0] + ox, tops[i + 1] + y, P[i + 1][1] + oz];
          const seg = 8, sag = 3.2;
          let prev = A0;
          for (let k = 1; k <= seg; k++) {
            const t = k / seg;
            const pt = [A0[0] + (A1[0] - A0[0]) * t, A0[1] + (A1[1] - A0[1]) * t - sag * 4 * t * (1 - t), A0[2] + (A1[2] - A0[2]) * t];
            kit.beam({ a: prev, b: pt, r: 0.045, mat: A.cable, seg: 4 });
            prev = pt;
          }
        }
      }
      for (let i = 0; i < 2; i++) {
        const mx = (P[i][0] + P[i + 1][0]) / 2, mz = (P[i][1] + P[i + 1][1]) / 2, my = (tops[i] + tops[i + 1]) / 2;
        // thread between the upper and lower wires at mid-span (local x of a yaw frame is along the line)
        addStunts([{ name: 'Wire Thread', pts: 500, c: [0, 15.6, 0], axis: 'x', w: 7, h: 2.6 }], mx, mz, yaw, my);
      }
      return true;
    }
    return false;
  };

  for (const s of spec) {
    if (s.type === 'balloon') balloon(ctx, A, s);
    else if (s.type === 'pylons') pylonLine(s);
    else place(s.type, s);
  }
  ctx.freestyle = placed;
  return placed;
}

// hot-air balloon drifting slowly around the map (solid: don't hit it)
function balloon(ctx, A, opts) {
  const { scene, cw, h, rng } = ctx;
  const c = document.createElement('canvas'); c.width = 256; c.height = 8;
  const g = c.getContext('2d');
  const pal = opts.colors || ['#e63946', '#f1c40f', '#1d3557', '#f1faee'];
  for (let i = 0; i < 16; i++) { g.fillStyle = pal[i % pal.length]; g.fillRect(i * 16, 0, 16, 8); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const pts = [];
  for (let i = 0; i <= 24; i++) { const t = i / 24; const y = -9 + t * 19; const r = t < 0.25 ? 1.4 + t * 18 : 8 * Math.sin(Math.min(1, (t - 0.25) / 0.75 + 0.35) * Math.PI * 0.82) + 0.4; pts.push(new THREE.Vector2(Math.max(0.01, t > 0.98 ? 0.5 : r), y)); }
  const env = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, side: THREE.DoubleSide }));
  env.castShadow = true;
  const grp = new THREE.Group(); grp.add(env);
  const basket = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 1.6), A.M.wood); basket.position.y = -12.2; basket.castShadow = true; grp.add(basket);
  const burner = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 6), A.redLamp); burner.position.y = -10.6; grp.add(burner);
  for (const [x, z] of [[0.75, 0.75], [-0.75, 0.75], [0.75, -0.75], [-0.75, -0.75]]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 3.4, 4), A.cable); r.position.set(x * 1.2, -10, z * 1.2); r.rotation.set(z * 0.25, 0, -x * 0.25); grp.add(r);
  }
  scene.add(grp);
  const colEnv = cw.addDynamicBox(6.5, 7.5, 6.5), colBasket = cw.addDynamicBox(0.9, 0.8, 0.9);
  const R = opts.r ?? 70 + rng() * 40, alt = opts.alt ?? 42 + rng() * 15, sp = 0.035 + rng() * 0.02, ph = rng() * 6.28;
  ctx.updaters.push((t) => {
    const a = ph + t * sp;
    const x = Math.cos(a) * R, z = Math.sin(a) * R * 0.8;
    const y = h(x, z) * 0.3 + alt + Math.sin(t * 0.21 + ph) * 3;
    grp.position.set(x, y, z); grp.rotation.y = t * 0.05;
    burner.visible = Math.sin(t * 0.9 + ph) > 0.6;
    colEnv.cx = x; colEnv.cy = y + 0.5; colEnv.cz = z;
    colBasket.cx = x; colBasket.cy = y - 12.2; colBasket.cz = z;
  });
}

export const DEFAULT_FREESTYLE = [{ type: 'bando' }, { type: 'mast' }, { type: 'aqueduct' }, { type: 'pylons' }];
