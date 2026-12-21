// Static collision world: yaw-rotated boxes, capsules, spheres in a uniform grid + analytic terrain.

export class CollisionWorld {
  constructor(cell = 6) {
    this.cell = cell;
    this.grid = new Map();
    this.stamp = 1;
    this.heightAt = () => 0;
    this.water = -1e9;
    this.count = 0;
    this.dynamic = [];
  }
  // moving box (cars): update cx/cy/cz/cos/sin each frame
  addDynamicBox(hx, hy, hz) {
    const c = { t: 0, cx: 0, cy: -1e4, cz: 0, hx, hy, hz, cos: 1, sin: 0, dyn: true };
    this.dynamic.push(c);
    return c;
  }
  _key(ix, iz) { return (ix + 4096) * 8192 + (iz + 4096); }
  _insert(c, minx, minz, maxx, maxz) {
    c._s = 0;
    const cs = this.cell;
    const x0 = Math.floor(minx / cs), x1 = Math.floor(maxx / cs);
    const z0 = Math.floor(minz / cs), z1 = Math.floor(maxz / cs);
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const k = this._key(ix, iz);
        let a = this.grid.get(k);
        if (!a) { a = []; this.grid.set(k, a); }
        a.push(c);
      }
    }
    this.count++;
  }
  addBox(cx, cy, cz, hx, hy, hz, yaw = 0) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const c = { t: 0, cx, cy, cz, hx, hy, hz, cos, sin };
    const ex = Math.abs(cos) * hx + Math.abs(sin) * hz;
    const ez = Math.abs(sin) * hx + Math.abs(cos) * hz;
    this._insert(c, cx - ex, cz - ez, cx + ex, cz + ez);
    return c;
  }
  addCapsule(ax, ay, az, bx, by, bz, r) {
    const c = { t: 1, ax, ay, az, bx, by, bz, r };
    this._insert(c, Math.min(ax, bx) - r, Math.min(az, bz) - r, Math.max(ax, bx) + r, Math.max(az, bz) + r);
    return c;
  }
  addSphere(cx, cy, cz, r) {
    const c = { t: 2, cx, cy, cz, r };
    this._insert(c, cx - r, cz - r, cx + r, cz + r);
    return c;
  }

  // Returns contacts (normal + depth) for a sphere at p with radius r.
  collide(p, r, out) {
    const st = ++this.stamp;
    const cs = this.cell;
    const x0 = Math.floor((p.x - r) / cs), x1 = Math.floor((p.x + r) / cs);
    const z0 = Math.floor((p.z - r) / cs), z1 = Math.floor((p.z + r) / cs);
    let n = 0;
    for (let ix = x0; ix <= x1; ix++) {
      for (let iz = z0; iz <= z1; iz++) {
        const a = this.grid.get(this._key(ix, iz));
        if (!a) continue;
        for (let i = 0; i < a.length; i++) {
          const c = a[i];
          if (c._s === st) continue;
          c._s = st;
          const res = c.t === 0 ? sphereBox(p, r, c) : c.t === 1 ? sphereCapsule(p, r, c) : sphereSphere(p, r, c);
          if (res) {
            if (!out[n]) out[n] = { nx: 0, ny: 0, nz: 0, d: 0 };
            out[n].nx = res[0]; out[n].ny = res[1]; out[n].nz = res[2]; out[n].d = res[3];
            n++;
            if (n >= 8) return n;
          }
        }
      }
    }
    for (let i = 0; i < this.dynamic.length && n < 8; i++) {
      const res = sphereBox(p, r, this.dynamic[i]);
      if (res) {
        if (!out[n]) out[n] = { nx: 0, ny: 0, nz: 0, d: 0 };
        out[n].nx = res[0]; out[n].ny = res[1]; out[n].nz = res[2]; out[n].d = res[3];
        n++;
      }
    }
    return n;
  }

  // Ray-march style line-of-sight test (for chase camera). Returns max safe t in [0,1].
  segmentClear(a, b, r = 0.15, steps = 12) {
    const p = { x: 0, y: 0, z: 0 };
    const tmp = [];
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      p.x = a.x + (b.x - a.x) * t; p.y = a.y + (b.y - a.y) * t; p.z = a.z + (b.z - a.z) * t;
      if (p.y < this.heightAt(p.x, p.z) + r || this.collide(p, r, tmp) > 0) return (i - 1) / steps;
    }
    return 1;
  }
}

const R = [0, 0, 0, 0];

function sphereBox(p, r, c) {
  const dx = p.x - c.cx, dy = p.y - c.cy, dz = p.z - c.cz;
  if (dy > c.hy + r || dy < -c.hy - r) return null;
  const lx = dx * c.cos - dz * c.sin;
  const lz = dx * c.sin + dz * c.cos;
  const ly = dy;
  const qx = lx < -c.hx ? -c.hx : lx > c.hx ? c.hx : lx;
  const qy = ly < -c.hy ? -c.hy : ly > c.hy ? c.hy : ly;
  const qz = lz < -c.hz ? -c.hz : lz > c.hz ? c.hz : lz;
  let ex = lx - qx, ey = ly - qy, ez = lz - qz;
  const d2 = ex * ex + ey * ey + ez * ez;
  if (d2 > r * r) return null;
  let nlx, nly, nlz, depth;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    nlx = ex / d; nly = ey / d; nlz = ez / d; depth = r - d;
  } else {
    const px = c.hx - Math.abs(lx), py = c.hy - Math.abs(ly), pz = c.hz - Math.abs(lz);
    nlx = nly = nlz = 0;
    if (px < py && px < pz) { nlx = Math.sign(lx) || 1; depth = px + r; }
    else if (py < pz) { nly = Math.sign(ly) || 1; depth = py + r; }
    else { nlz = Math.sign(lz) || 1; depth = pz + r; }
  }
  R[0] = nlx * c.cos + nlz * c.sin;
  R[1] = nly;
  R[2] = -nlx * c.sin + nlz * c.cos;
  R[3] = depth;
  return R;
}

function sphereCapsule(p, r, c) {
  const abx = c.bx - c.ax, aby = c.by - c.ay, abz = c.bz - c.az;
  const apx = p.x - c.ax, apy = p.y - c.ay, apz = p.z - c.az;
  const L = abx * abx + aby * aby + abz * abz;
  let t = L > 0 ? (apx * abx + apy * aby + apz * abz) / L : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const dx = apx - abx * t, dy = apy - aby * t, dz = apz - abz * t;
  const rr = r + c.r;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 > rr * rr) return null;
  const d = Math.sqrt(d2) || 1e-6;
  R[0] = dx / d; R[1] = dy / d; R[2] = dz / d; R[3] = rr - d;
  return R;
}

function sphereSphere(p, r, c) {
  const dx = p.x - c.cx, dy = p.y - c.cy, dz = p.z - c.cz;
  const rr = r + c.r;
  const d2 = dx * dx + dy * dy + dz * dz;
  if (d2 > rr * rr) return null;
  const d = Math.sqrt(d2) || 1e-6;
  R[0] = dx / d; R[1] = dy / d; R[2] = dz / d; R[3] = rr - d;
  return R;
}
