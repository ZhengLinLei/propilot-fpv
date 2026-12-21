// Heading-up radar in the corner of the HUD: the drone in the centre, gates of the active circuit
// (next one highlighted), circuit beacons in freestyle, the launch pad and the ghost drone.
const SIZE = 168; // default size in CSS px; range and size come from the settings

export class Minimap {
  constructor(flight) {
    this.f = flight;
    const c = (this.canvas = document.createElement('canvas'));
    c.className = 'minimap';
    this.g = c.getContext('2d');
    this.setSize(SIZE);
    flight.hud.el.appendChild(c);
    this.t = 0;
  }

  setSize(size) {
    const c = this.canvas, dpr = Math.min(2, devicePixelRatio || 1);
    this.size = size;
    c.width = c.height = Math.round(size * dpr);
    c.style.width = c.style.height = size + 'px';
    this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.t = 0;
  }

  update(dt) {
    const f = this.f, set = f.app.settings, on = set.minimap !== false && f.view !== 'los';
    this.canvas.style.display = on ? '' : 'none';
    if (!on) return;
    const size = set.minimapSize || 168;
    if (size !== this.size) this.setSize(size);
    const SIZE = this.size, RANGE = set.minimapRange || 140;
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 1 / 20;
    const g = this.g, s = f.sim, R = SIZE / 2, k = (R - 8) / RANGE;
    // heading from the camera so the map turns with what you see
    const q = f.camera.quaternion;
    const fx = -2 * (q.x * q.z + q.w * q.y), fz = -(1 - 2 * (q.x * q.x + q.y * q.y));
    const head = Math.atan2(fx, -fz);
    const cos = Math.cos(head), sin = Math.sin(head);
    const px = s.pos.x, pz = s.pos.z;
    // world (x,z) -> screen; forward is up
    const proj = (x, z) => {
      const dx = x - px, dz = z - pz;
      const rx = dx * cos + dz * sin, ry = -dx * sin + dz * cos;
      return [R + rx * k, R + ry * k];
    };
    const clampEdge = (p) => {
      const dx = p[0] - R, dy = p[1] - R, d = Math.hypot(dx, dy), m = R - 7;
      return d > m ? [R + (dx / d) * m, R + (dy / d) * m, true] : [p[0], p[1], false];
    };
    g.clearRect(0, 0, SIZE, SIZE);
    g.save();
    g.beginPath(); g.arc(R, R, R - 1, 0, Math.PI * 2); g.clip();
    g.fillStyle = 'rgba(8,12,16,.55)'; g.fillRect(0, 0, SIZE, SIZE);
    g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1;
    for (const r of [50, 100]) { g.beginPath(); g.arc(R, R, r * k, 0, Math.PI * 2); g.stroke(); }
    // north tick
    const n = proj(px, pz - RANGE * 0.92);
    g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '700 10px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('N', n[0], n[1]);

    const circ = f.circuit;
    if (circ) {
      const { c, race } = circ;
      // racing line
      g.strokeStyle = c.color + '88'; g.lineWidth = 1.5; g.beginPath();
      c.gates.forEach((gt, i) => { const p = proj(gt.c.x, gt.c.z); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); });
      g.closePath(); g.stroke();
      c.gates.forEach((gt, i) => {
        const next = i === race.next;
        const [x, y, edge] = clampEdge(proj(gt.c.x, gt.c.z));
        if (edge && !next) return;
        g.fillStyle = next ? '#ffffff' : c.color;
        g.beginPath(); g.arc(x, y, next ? 4.5 : 2.5, 0, Math.PI * 2); g.fill();
        if (next) { g.strokeStyle = c.color; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 7 + Math.sin(f.t * 6) * 1.5, 0, Math.PI * 2); g.stroke(); }
      });
    } else if (!f.missions) {
      for (const c of f.map.circuits) {
        const b = c.pad || c.gates[0].c;
        const [x, y] = clampEdge(proj(b.x, b.z));
        g.fillStyle = c.color; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 5, y); g.lineTo(x, y + 6); g.lineTo(x - 5, y); g.closePath(); g.fill(); g.stroke();
      }
    }
    // home pad
    const sp = circ ? circ.c.spawn.pos : f.map.spawn.pos;
    const [hx, hy] = clampEdge(proj(sp.x, sp.z));
    g.fillStyle = '#3dff6e'; g.font = '800 10px system-ui'; g.fillText('H', hx, hy);
    // ghost
    const gm = f.recorder?.ghost?.model?.group;
    if (gm?.visible) {
      const [x, y] = clampEdge(proj(gm.position.x, gm.position.z));
      g.fillStyle = 'rgba(95,232,255,.85)'; g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    // the drone, pointing up
    g.fillStyle = '#ffd23f'; g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(R, R - 8); g.lineTo(R + 6, R + 6); g.lineTo(R, R + 3); g.lineTo(R - 6, R + 6); g.closePath(); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; g.beginPath(); g.arc(R, R, R - 1.5, 0, Math.PI * 2); g.stroke();
  }

  dispose() { this.canvas.remove(); }
}
