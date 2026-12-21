// Race gates for one circuit: frames (or a start ring), colliders, crossing detection, racing line.
import * as THREE from 'three';
import { labelTexture } from '../core/textures.js';

const C_NEXT = new THREE.Color(0x3dff6e);
const C_AFTER = new THREE.Color(0xff3fd2);

function bannerTex() {
  return labelTexture('gate-banner', 512, 64, (g, w, h) => {
    g.fillStyle = '#101214'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffffff'; g.font = 'italic 800 40px system-ui, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('PROPILOT  ·  FPV', w / 2, h / 2 + 2);
  });
}

export function buildGates(scene, cw, specs, heightAt, { color = '#ffffff', ring = false } = {}) {
  const centers = specs.map((s) => {
    const H = s.h ?? 2.1;
    const bottom = s.y ?? heightAt(s.x, s.z) + (s.alt ?? 0) + 0.12;
    return new THREE.Vector3(s.x, bottom + H / 2 + 0.16, s.z);
  });
  const curve = new THREE.CatmullRomCurve3(centers, true, 'centripetal', 0.5);
  const N = specs.length;
  const gates = [];
  const T = 0.16, D = 0.16;
  const banner = new THREE.MeshStandardMaterial({ map: bannerTex(), roughness: 0.6 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.5, metalness: 0.7 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 });
  const idle = new THREE.Color(color);

  specs.forEach((s, i) => {
    const W = s.w ?? 2.4, H = s.h ?? 2.1;
    const c = centers[i];
    let yaw = s.yaw;
    if (yaw === undefined) {
      const t = curve.getTangent(i / N);
      yaw = Math.atan2(-t.x, -t.z);
    }
    const g = new THREE.Group();
    g.position.copy(c);
    g.rotation.y = yaw;
    const mat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: idle.clone(), emissiveIntensity: 0.6, roughness: 0.4 });
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const isRing = ring && i === 0;
    let R = 0;
    if (isRing) {
      R = Math.max(W, H) / 2 + 0.35;
      const tor = new THREE.Mesh(new THREE.TorusGeometry(R, 0.14, 14, 64), mat);
      tor.castShadow = true;
      g.add(tor);
      const inner = new THREE.Mesh(new THREE.TorusGeometry(R - 0.16, 0.035, 8, 64), trimMat);
      g.add(inner);
      const K = 16;
      for (let k = 0; k < K; k++) {
        const a0 = (k / K) * Math.PI * 2, a1 = ((k + 1) / K) * Math.PI * 2;
        const p = (a) => [c.x + Math.cos(a) * R * cosY, c.y + Math.sin(a) * R, c.z - Math.cos(a) * R * sinY];
        const A = p(a0), B = p(a1);
        cw.addCapsule(A[0], A[1], A[2], B[0], B[1], B[2], 0.15);
      }
      // stand
      const groundY = heightAt(c.x, c.z);
      const L = c.y - R - groundY;
      if (L > 0.05 && !s.noLegs) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, L, 10), legMat);
        post.position.set(0, -R - L / 2, 0); post.castShadow = true; g.add(post);
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 0.08, 20), legMat);
        base.position.set(0, -R - L + 0.04, 0); g.add(base);
        cw.addCapsule(c.x, groundY, c.z, c.x, c.y - R, c.z, 0.1);
      }
    } else {
      const bars = [
        [W + 2 * T, T, D, 0, H / 2 + T / 2],
        [W + 2 * T, T, D, 0, -H / 2 - T / 2],
        [T, H, D, -W / 2 - T / 2, 0],
        [T, H, D, W / 2 + T / 2, 0],
      ];
      for (const [sx, sy, sz, ox, oy] of bars) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
        m.position.set(ox, oy, 0);
        m.castShadow = true;
        g.add(m);
        const tr = new THREE.Mesh(new THREE.BoxGeometry(sx === T ? 0.04 : sx - 2 * T, sy === T ? 0.04 : sy, sz + 0.02), trimMat);
        tr.position.set(ox + (sx === T ? -Math.sign(ox) * (T / 2 - 0.02) : 0), oy + (sy === T ? -Math.sign(oy) * (T / 2 - 0.02) : 0), 0);
        g.add(tr);
        const wx = c.x + ox * cosY, wz = c.z - ox * sinY;
        cw.addBox(wx, c.y + oy, wz, sx / 2, sy / 2, sz / 2, yaw);
      }
      for (const side of [1, -1]) {
        const b = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.8, W * 0.1), banner);
        b.position.set(0, H / 2 + T / 2, (side * D) / 2 + side * 0.002);
        if (side < 0) b.rotation.y = Math.PI;
        g.add(b);
      }
      const groundY = heightAt(c.x, c.z);
      const bottomY = c.y - H / 2 - T;
      if (!s.noLegs && bottomY - groundY > 0.3) {
        for (const sx of [-1, 1]) {
          const lx = sx * (W / 2 + T / 2);
          const L = bottomY - groundY + 0.1;
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, L, 8), legMat);
          leg.position.set(lx, -H / 2 - T - L / 2, 0);
          leg.castShadow = true;
          g.add(leg);
          const foot = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.8), legMat);
          foot.position.set(lx, -H / 2 - T - L + 0.03, 0);
          g.add(foot);
          const wx = c.x + lx * cosY, wz = c.z - lx * sinY;
          cw.addCapsule(wx, groundY, wz, wx, bottomY, wz, 0.06);
        }
      } else if (!s.noLegs) {
        for (const sx of [-1, 1]) {
          const foot = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.7), legMat);
          foot.position.set(sx * (W / 2 + T / 2), -H / 2 - T - 0.04, 0);
          g.add(foot);
        }
      }
    }
    scene.add(g);
    const n = new THREE.Vector3(-sinY, 0, -cosY);
    const right = new THREE.Vector3(cosY, 0, -sinY);
    gates.push({ i, c, yaw, n, right, w: W, h: H, mat, group: g, ring: isRing, R });
  });

  const lineGeo = new THREE.TubeGeometry(curve, N * 60, 0.022, 5, true);
  const lineMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7dff4a).multiplyScalar(1.6), transparent: true, opacity: 0.75, depthWrite: false });
  const line = new THREE.Mesh(lineGeo, lineMat);
  line.renderOrder = 3;
  line.visible = false;
  scene.add(line);

  // next < 0 => circuit inactive (gates show the circuit colour)
  function setStates(next) {
    for (const g of gates) {
      if (next < 0) { g.mat.emissive.copy(idle); g.mat.emissiveIntensity = g.ring ? 1.6 : 0.55; continue; }
      if (g.i === next) { g.mat.emissive.copy(C_NEXT); g.mat.emissiveIntensity = 2.2; }
      else if (g.i === (next + 1) % N) { g.mat.emissive.copy(C_AFTER); g.mat.emissiveIntensity = 1.2; }
      else { g.mat.emissive.copy(C_AFTER); g.mat.emissiveIntensity = 0.5; }
    }
  }
  setStates(-1);

  const _d0 = new THREE.Vector3(), _d1 = new THREE.Vector3();
  function crossed(i, p0, p1) {
    const g = gates[i];
    _d0.subVectors(p0, g.c); _d1.subVectors(p1, g.c);
    const a0 = _d0.dot(g.n), a1 = _d1.dot(g.n);
    if (!(a0 < 0 && a1 >= 0)) return false;
    const t = a0 / (a0 - a1);
    const x = THREE.MathUtils.lerp(_d0.dot(g.right), _d1.dot(g.right), t);
    const y = THREE.MathUtils.lerp(_d0.y, _d1.y, t);
    if (g.ring) return Math.hypot(x, y) < g.R - 0.05;
    return Math.abs(x) < g.w / 2 + 0.05 && Math.abs(y) < g.h / 2 + 0.05;
  }

  return { gates, curve, line, setStates, crossed };
}
