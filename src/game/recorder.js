// Flight recorder: keeps the last 20 s of flight for the instant replay (DVR) and records each
// timed lap so the best one can come back as a ghost drone with gate-by-gate splits.
import * as THREE from 'three';
import { buildDroneModel } from '../drone/model.js';
import { fmtTime } from '../ui/hud.js';

const HZ = 30;
const DT = 1 / HZ;
const DVR_SECONDS = 20;
const GHOST_STORE = 'propilot.ghosts.v1';
const F = 9; // floats per frame: pos xyz, quat xyzw, motor, armed

function loadGhosts() { try { return JSON.parse(localStorage.getItem(GHOST_STORE)) || {}; } catch { return {}; } }

export class Recorder {
  constructor(flight) {
    this.f = flight;
    this.resize(flight.app.settings.replayLen || DVR_SECONDS);
    this.acc = 0;
    this.lap = null; // frames of the lap being flown
    this.ghost = null; // { key, t, splits, frames, model }
    this.ghostMat = new THREE.MeshBasicMaterial({ color: 0x5fe8ff, transparent: true, opacity: flight.app.settings.ghostOpacity ?? 0.32, depthWrite: false });
    this.deltaEl = document.createElement('div');
    this.deltaEl.className = 'hud-delta';
    flight.hud.k.top.appendChild(this.deltaEl);
    this.deltaT = 0;
  }

  resize(seconds) {
    this.cap = Math.round(seconds * HZ);
    this.buf = new Float32Array(this.cap * F);
    this.n = 0; this.head = 0;
  }

  setGhostOpacity(o) { this.ghostMat.opacity = o; }

  // ---------- continuous recording ----------
  // Samples are taken on an exact 1/30 s grid of *physics* time (flight.simT). Frames and physics
  // steps rarely land on that grid, so each sample is interpolated between the state at the start of
  // this frame and the state now. Taking whatever state the next frame had instead puts the drone up
  // to a frame off in time — tens of centimetres at speed — which made replays and ghosts shake.
  update(dt) {
    const f = this.f, s = f.sim, T = f.simT || 0;
    const pp = this.pp ??= s.pos.clone(), pq = this.pq ??= s.q.clone();
    if (this.pT == null) { this.pT = T; this.nextT = T; }
    if (pp.distanceToSquared(s.pos) > 400) { pp.copy(s.pos); pq.copy(s.q); } // teleport (reset): don't smear
    while (this.nextT <= T) {
      const a = T > this.pT ? Math.min(1, Math.max(0, (this.nextT - this.pT) / (T - this.pT))) : 1;
      this.nextT += DT;
      const P = _p.lerpVectors(pp, s.pos, a), Q = _qs.slerpQuaternions(pq, s.q, a);
      const o = this.head * F, b = this.buf;
      b[o] = P.x; b[o + 1] = P.y; b[o + 2] = P.z;
      b[o + 3] = Q.x; b[o + 4] = Q.y; b[o + 5] = Q.z; b[o + 6] = Q.w;
      b[o + 7] = s.motor; b[o + 8] = s.armed ? 1 : 0;
      this.head = (this.head + 1) % this.cap;
      this.n = Math.min(this.cap, this.n + 1);
      if (this.lap) {
        const fr = this.lap.frames;
        fr.push(+P.x.toFixed(2), +P.y.toFixed(2), +P.z.toFixed(2), +Q.x.toFixed(3), +Q.y.toFixed(3), +Q.z.toFixed(3), +Q.w.toFixed(3), +s.motor.toFixed(2));
        if (fr.length > 8 * HZ * 300) this.lap = null; // > 5 minutes: not worth keeping
      }
    }
    pp.copy(s.pos); pq.copy(s.q); this.pT = T;
    this.updateGhost(dt);
    if (this.deltaT > 0) { this.deltaT -= dt; if (this.deltaT <= 0) this.deltaEl.classList.remove('show'); }
  }

  // ordered copy of the DVR buffer (oldest first)
  snapshot() {
    const out = new Float32Array(this.n * F);
    const start = (this.head - this.n + this.cap) % this.cap;
    for (let i = 0; i < this.n; i++) out.set(this.buf.subarray(((start + i) % this.cap) * F, ((start + i) % this.cap) * F + F), i * F);
    return out;
  }

  clear() { this.n = 0; this.head = 0; this.lap = null; this.hideGhost(); }

  // ---------- laps & ghost ----------
  key() { const c = this.f.circuit?.c; return c ? `${this.f.map.def.id}/${c.id}` : null; }

  // called when the timer starts or a new lap begins
  lapStart() {
    this.lap = { frames: [], splits: [] };
    const k = this.key();
    if (!k || this.f.app.settings.ghost === false) { this.hideGhost(); return; }
    const g = loadGhosts()[k];
    if (!g) { this.hideGhost(); return; }
    if (!this.ghost || this.ghost.key !== k) {
      this.hideGhost();
      const model = buildDroneModel(this.f.droneCfg);
      model.group.traverse((o) => { if (o.isMesh) { o.material = this.ghostMat; o.castShadow = false; o.receiveShadow = false; } });
      model.setFpv(false);
      this.f.map.scene.add(model.group);
      this.ghost = { key: k, model };
    }
    Object.assign(this.ghost, { t: g.t, splits: g.splits, frames: g.frames, drone: g.drone, start: this.f.t });
    this.ghost.model.group.visible = true;
  }

  gate(i, t) {
    if (!this.lap) return;
    this.lap.splits[i] = t;
    const g = this.ghost;
    if (g && g.frames && g.splits?.[i] != null && i > 0) this.showDelta(t - g.splits[i]);
  }

  // lap finished in time t; returns true when it beat the stored ghost
  lapDone(t, gateCount) {
    const lap = this.lap, k = this.key();
    this.lap = null;
    if (!lap || !k || !lap.frames.length) return false;
    const all = loadGhosts();
    const old = all[k];
    if (old?.frames) this.showDelta(t - old.t, true);
    if (old && old.t <= t) return false;
    lap.splits[gateCount] = t;
    all[k] = { t, splits: lap.splits, frames: lap.frames, drone: this.f.droneCfg.name, date: Date.now() };
    try { localStorage.setItem(GHOST_STORE, JSON.stringify(all)); } catch { /* storage full: keep the old ghost */ }
    return !!old;
  }

  showDelta(d, lap = false) {
    if (this.f.app.settings.deltas === false) return;
    const el = this.deltaEl;
    el.textContent = `${lap ? 'LAP ' : ''}${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}s`;
    el.className = 'hud-delta show ' + (d <= 0 ? 'ahead' : 'behind');
    this.deltaT = lap ? 2.5 : 1.6;
  }

  updateGhost(dt) {
    const g = this.ghost;
    if (!g || !g.frames) return;
    const r = this.f.circuit?.race;
    const vis = !!r?.started && !r.finished && this.f.app.settings.ghost !== false;
    g.model.group.visible = vis;
    if (!vis) return;
    const t = this.f.t - r.lapStart;
    const n = g.frames.length / 8;
    const x = Math.min(n - 1, t * HZ), i = Math.floor(x), a = x - i, j = Math.min(n - 1, i + 1);
    if (t * HZ > n + HZ) { g.model.group.visible = false; return; }
    const fr = g.frames, o = i * 8, p = j * 8;
    const m = g.model;
    m.group.position.set(fr[o] + (fr[p] - fr[o]) * a, fr[o + 1] + (fr[p + 1] - fr[o + 1]) * a, fr[o + 2] + (fr[p + 2] - fr[o + 2]) * a);
    _qa.set(fr[o + 3], fr[o + 4], fr[o + 5], fr[o + 6]); _qb.set(fr[p + 3], fr[p + 4], fr[p + 5], fr[p + 6]);
    m.group.quaternion.slerpQuaternions(_qa.normalize(), _qb.normalize(), a);
    m.update(fr[o + 7], dt, true);
  }

  hideGhost() {
    if (!this.ghost) return;
    this.f.map.scene.remove(this.ghost.model.group);
    this.ghost.model.dispose();
    this.ghost = null;
  }

  dispose() { this.hideGhost(); this.ghostMat.dispose(); this.deltaEl.remove(); }
}
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
const _p = new THREE.Vector3(), _qs = new THREE.Quaternion();

export function ghostInfo(mapId, circuitId) {
  const g = loadGhosts()[`${mapId}/${circuitId}`];
  return g ? { t: g.t, drone: g.drone, date: g.date } : null;
}
export function clearGhosts() { localStorage.removeItem(GHOST_STORE); }

// ---------- instant replay (DVR) ----------
const CAMS = ['chase', 'orbit', 'fpv', 'tripod'];
const CAM_NAMES = { chase: 'Chase', orbit: 'Cinematic orbit', fpv: 'FPV', tripod: 'Tripod' };

export class Replay {
  constructor(flight, frames) {
    this.f = flight;
    this.fr = frames;
    this.n = frames.length / F;
    this.t = 0;
    this.len = Math.max(DT, (this.n - 1) * DT);
    this.speed = 1;
    this.playing = true;
    this.cam = 'chase';
    this.camPos = new THREE.Vector3();
    this.tripod = new THREE.Vector3();
    this.pos = new THREE.Vector3();
    this.q = new THREE.Quaternion();
    this.sample(0);
    this.placeTripod();
    this.camPos.copy(this.pos).add(new THREE.Vector3(2, 1, 2));
    const el = (this.el = document.createElement('div'));
    el.className = 'replay';
    el.innerHTML = `<div class="rp-top"><b class="rp-rec">● REPLAY</b><span data-r="cam"></span></div>
      <div class="rp-bar"><input type="range" min="0" max="1000" value="0" data-r="seek"><span data-r="time"></span></div>
      <div class="rp-help">Space play/pause · ←/→ seek · ↑/↓ speed · C camera · Y or Esc exit</div>`;
    document.body.appendChild(el);
    this.k = {}; el.querySelectorAll('[data-r]').forEach((x) => (this.k[x.dataset.r] = x));
    this.k.seek.oninput = () => { this.t = (+this.k.seek.value / 1000) * this.len; this.playing = false; };
    this.onKey = (e) => {
      if (e.code === 'Space') { this.playing = !this.playing; if (this.t >= this.len) this.t = 0; }
      else if (e.code === 'ArrowLeft') this.t = Math.max(0, this.t - 2);
      else if (e.code === 'ArrowRight') this.t = Math.min(this.len, this.t + 2);
      else if (e.code === 'ArrowUp') this.speed = Math.min(2, this.speed * 2);
      else if (e.code === 'ArrowDown') this.speed = Math.max(0.25, this.speed / 2);
      else return;
      e.preventDefault(); e.stopPropagation();
    };
    addEventListener('keydown', this.onKey, true);
    flight.hud.el.style.display = 'none';
  }

  nextCam() { this.cam = CAMS[(CAMS.indexOf(this.cam) + 1) % CAMS.length]; if (this.cam === 'tripod') this.placeTripod(); this.f.app.renderer.resetHistory(); }

  placeTripod() {
    // a spot beside the middle of the clip, looking at the drone
    this.sample(this.len / 2);
    const h = this.f.map.heightAt;
    this.tripod.copy(this.pos).add(new THREE.Vector3(6, 0, 6));
    this.tripod.y = Math.max(h(this.tripod.x, this.tripod.z), this.f.map.cw.water) + 1.7;
    this.sample(this.t || 0);
  }

  sample(t) {
    const x = Math.max(0, Math.min(this.n - 1, t * HZ)), i = Math.floor(x), a = x - i, j = Math.min(this.n - 1, i + 1);
    const fr = this.fr, o = i * F, p = j * F;
    this.pos.set(fr[o] + (fr[p] - fr[o]) * a, fr[o + 1] + (fr[p + 1] - fr[o + 1]) * a, fr[o + 2] + (fr[p + 2] - fr[o + 2]) * a);
    _qa.set(fr[o + 3], fr[o + 4], fr[o + 5], fr[o + 6]); _qb.set(fr[p + 3], fr[p + 4], fr[p + 5], fr[p + 6]);
    this.q.slerpQuaternions(_qa, _qb, a);
    this.motor = fr[o + 7]; this.armed = fr[o + 8] > 0.5;
  }

  update(dt) {
    const f = this.f;
    if (this.playing) { this.t += dt * this.speed; if (this.t >= this.len) { this.t = this.len; this.playing = false; } }
    this.sample(this.t);
    const m = f.model;
    m.group.position.copy(this.pos);
    m.group.quaternion.copy(this.q);
    m.update(this.motor, dt * this.speed, this.armed);
    m.setFpv(this.cam === 'fpv');
    f.app.audio.motor(this.playing ? this.motor : 0, 0, this.armed && this.playing, true);
    const cam = f.camera;
    cam.aspect = innerWidth / innerHeight;
    if (this.cam === 'fpv') {
      const hf = THREE.MathUtils.degToRad(f.app.settings.fov);
      cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hf / 2) / cam.aspect));
      cam.near = 0.02;
      cam.position.copy(this.pos).add(_v.set(0, m.camY, m.frontZ - 0.01).applyQuaternion(this.q));
      cam.quaternion.copy(this.q).multiply(_qa.setFromAxisAngle(_v.set(1, 0, 0), f.ph.camAngle));
    } else if (this.cam === 'tripod') {
      cam.near = 0.1; cam.position.copy(this.tripod);
      cam.fov = THREE.MathUtils.clamp(500 / Math.max(5, this.tripod.distanceTo(this.pos)), 14, 60);
      cam.lookAt(this.pos);
    } else {
      cam.near = 0.05; cam.fov = this.cam === 'orbit' ? 55 : 70;
      let target;
      if (this.cam === 'orbit') {
        const a = this.t * 0.35;
        target = _w.set(Math.cos(a) * 4.5, 1.4 + Math.sin(this.t * 0.5) * 0.6, Math.sin(a) * 4.5).add(this.pos);
      } else {
        // follow a smoothed heading so the drone's own attitude wobble doesn't swing the camera
        const fwd = _w.set(0, 0, -1).applyQuaternion(this.q).setY(0);
        if (fwd.lengthSq() < 0.01) fwd.copy(this.camFwd || _v.set(0, 0, -1));
        fwd.normalize();
        this.camFwd ??= fwd.clone();
        this.camFwd.lerp(fwd, 1 - Math.exp(-dt * 4 * this.speed)).normalize();
        target = _w.copy(this.camFwd).multiplyScalar(-1.8).add(this.pos).add(_v.set(0, 0.5, 0));
      }
      const g = f.map.heightAt(target.x, target.z) + 0.3;
      if (target.y < g) target.y = g;
      this.camPos.lerp(target, Math.min(1, 1 - Math.exp(-dt * 8 * this.speed)));
      cam.position.copy(this.camPos);
      cam.lookAt(this.pos);
    }
    cam.updateProjectionMatrix();
    if (document.activeElement !== this.k.seek) this.k.seek.value = Math.round((this.t / this.len) * 1000);
    this.k.time.textContent = `${fmtTime(this.t).slice(0, -2)} / ${fmtTime(this.len).slice(0, -2)}${this.speed !== 1 ? ` · ${this.speed}×` : ''}${this.playing ? '' : ' · ❚❚'}`;
    this.k.cam.textContent = CAM_NAMES[this.cam];
  }

  dispose() {
    removeEventListener('keydown', this.onKey, true);
    this.el.remove();
    this.f.hud.el.style.display = '';
    this.f.app.renderer.resetHistory();
  }
}
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
