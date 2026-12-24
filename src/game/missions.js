// Military training missions on drone ranges.
//  kamikaze: one-way drones with a warhead that arms 25 m from the launch pad and detonates on impact.
//  strike:   the drone carries bombs (dropped, ballistic) and/or missiles (fired along the camera axis);
//            land on the launch pad to reload from the reserve and swap the battery.
// Targets are decommissioned vehicles and equipment, or soldiers of a fictional enemy force.
// markers: true = always, 'near' = within 70 m, 'spot' = once seen by the camera, false = never. Optional EW jammers degrade the video link.
import * as THREE from 'three';
import { FX } from './fx.js';
import { Target } from './targets.js';
import { Soldier } from './soldiers.js';

const STORE = 'propilot.missions.v1';
const WARHEADS = {
  kamikaze: { dmg: 3, R: 5, direct: 0.9, size: 1.2 },
  bomb: { dmg: 2.6, R: 4, direct: 1.0, size: 1 },
  missile: { dmg: 3, R: 3.4, direct: 0.9, size: 1 },
  cookoff: { dmg: 0.6, R: 4, direct: 0, size: 1.8 },
  fuel: { dmg: 2.2, R: 9, direct: 0, size: 3 },
};
const MASS = { bomb: 0.16, missile: 0.2, warhead: 0.25 };
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Vector3(), _f = new THREE.Vector3();
const _tmp = [];
// how far away the camera can pick out a hidden soldier
const SPOT = { off: 45, night: 70, thermal: 130 };

export function missionRecords() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } }

export class Missions {
  constructor(flight) {
    this.f = flight;
    const map = flight.map;
    this.defs = map.def.missions || [];
    this.mapId = map.def.id;
    this.fx = new FX(map.scene, map.heightAt, map.cw.water);
    this.targets = [];
    this.proj = [];
    this.active = null;
    this.pending = [];
    this.jamSig = 0;
    this.buildDom();
    this.bombGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.22, 8); this.bombGeo.rotateX(Math.PI / 2);
    this.misGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8); this.misGeo.rotateX(Math.PI / 2);
    this.ordMat = new THREE.MeshStandardMaterial({ color: 0x3d4a2c, roughness: 0.6, metalness: 0.4 });
    this.payloadGroup = new THREE.Group();
  }

  get palette() { return this.f.map.def.palette; }

  // ---------------- mission lifecycle ----------------
  start(i) {
    this.clear();
    const d = this.defs[i];
    const f = this.f;
    const ctx = { scene: f.map.scene, cw: f.map.cw, heightAt: f.map.heightAt, water: f.map.cw.water, palette: this.palette };
    this.targets = d.targets.map((s) => (s.type === 'soldier' ? new Soldier(s, ctx) : new Target(s, ctx)));
    this.setThermal(f.heat);
    const p = d.payload || {};
    this.active = {
      i, d, t: 0, state: 'run', score: 0, kills: 0, used: 0, shots: 0, hits: 0,
      need: d.need ?? d.targets.length,
      drones: d.drones ?? 3,
      cap: { bomb: p.bombs || 0, missile: p.missiles || 0 },
      load: { bomb: p.bombs || 0, missile: p.missiles || 0 },
      reserve: { bomb: p.reserveBombs ?? p.reserve ?? 0, missile: p.reserveMissiles ?? p.reserve ?? 0 },
      reloadT: 0, endT: 0,
    };
    if (!p.bombs) this.active.reserve.bomb = 0;
    if (!p.missiles) this.active.reserve.missile = 0;
    this.lost = null;
    this.f.frozen = false;
    this.f.respawn(this.f.map.spawn);
    this.f.model.group.visible = true;
    this.applyPayload();
    this.k.panel.style.display = '';
    this.brief(d);
    f.app.audio.beep(660, 0.12, 'square', 0.1); setTimeout(() => f.app.audio.beep(990, 0.18, 'square', 0.1), 140);
  }

  // the camera switched to or from thermal: k = emission at full heat, 0 when off
  setThermal(k) {
    for (const t of this.targets) t.setThermal(k);
    this.fx.fire.mat.uniforms.uHot.value = k ? k * 0.4 : 1;
  }

  // 'spot' markers: a target is revealed while it is in the picture, in range and not behind something
  spot(dt) {
    this.spotT = (this.spotT || 0) - dt;
    if (this.spotT > 0) return;
    this.spotT = 0.2;
    const f = this.f, cam = f.camera, now = f.t;
    const R = SPOT[f.vision] * (f.vision === 'off' && f.map.def.env.night ? 0.4 : 1);
    for (const t of this.targets) {
      if (!t.alive) continue;
      t.center(_c);
      if (_c.distanceTo(cam.position) > R) continue;
      _w.copy(_c).project(cam);
      if (_w.z > 1 || Math.abs(_w.x) > 0.85 || Math.abs(_w.y) > 0.85) continue;
      if (f.map.cw.segmentClear(cam.position, _c, 0.05, 30) < 0.95) continue;
      if (!t.seenT) { this.pop(`${t.name.toUpperCase()} SPOTTED`, ''); f.app.audio.beep(1800, 0.04, 'square', 0.05); }
      t.seenT = now;
    }
  }

  freeFlight() {
    this.clear();
    this.free = true;
    this.active = null;
    this.f.respawn(this.f.map.spawn);
    this.k.panel.style.display = 'none';
    this.pop('FREE FLIGHT — G drops practice bombs, T fires practice missiles', '');
  }

  clear() {
    for (const t of this.targets) t.dispose(this.f.map.cw);
    this.targets = [];
    for (const p of this.proj) this.f.map.scene.remove(p.mesh);
    this.proj = []; this.pending = [];
    this.active = null; this.free = false; this.lost = null; this.jamSig = 0;
    this.f.frozen = false;
    if (this.f.model) this.f.model.group.visible = true;
    this.applyPayload();
    this.k.markers.innerHTML = ''; this.markerEls = [];
  }

  restart() { if (this.active) this.start(this.active.i); }

  finish(ok, reason) {
    const a = this.active;
    if (!a || a.state !== 'run') return;
    a.state = ok ? 'won' : 'failed';
    a.reason = reason;
    a.endT = 1.8;
    const d = a.d;
    if (ok) {
      const timeBonus = Math.max(0, Math.round(((d.par || 120) * 2 - a.t) * 10));
      const spare = a.d.kind === 'kamikaze' ? (a.drones - a.used) * 400 : (a.load.bomb + a.load.missile + a.reserve.bomb + a.reserve.missile) * 150 + (a.drones - a.used) * 300;
      a.bonus = { time: timeBonus, spare };
      a.score += timeBonus + spare;
      const eff = d.kind === 'kamikaze' ? a.used <= a.need : a.shots <= Math.ceil(a.need * 1.5);
      a.stars = 1 + (a.t <= (d.par || 120) ? 1 : 0) + (eff ? 1 : 0);
      const rec = missionRecords();
      const r = ((rec[this.mapId] ??= {})[d.id] ??= {});
      a.record = !r.score || a.score > r.score;
      if (a.record) r.score = a.score;
      r.stars = Math.max(r.stars || 0, a.stars);
      if (!r.time || a.t < r.time) r.time = a.t;
      localStorage.setItem(STORE, JSON.stringify(rec));
      this.f.app.audio.beep(880, 0.15, 'triangle', 0.2); setTimeout(() => this.f.app.audio.beep(1320, 0.3, 'triangle', 0.2), 160);
    } else this.f.app.audio.error();
  }

  // ---------------- payload ----------------
  applyPayload() {
    const f = this.f, a = this.active;
    if (!f.ph) return;
    if (f.baseMass === undefined) f.baseMass = f.ph.mass;
    let m = 0;
    if (a) m = a.d.kind === 'kamikaze' ? MASS.warhead : a.load.bomb * MASS.bomb + a.load.missile * MASS.missile;
    f.ph.mass = f.baseMass + m;
    // visible ordnance under the frame
    const g = this.payloadGroup;
    while (g.children.length) g.remove(g.children[0]);
    if (f.model && g.parent !== f.model.group) f.model.group.add(g);
    if (!a) return;
    if (a.d.kind === 'kamikaze') {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 10).rotateX(Math.PI / 2), this.ordMat);
      w.position.set(0, -0.045, -0.06); g.add(w);
    }
    for (let i = 0; i < a.load.bomb; i++) { const b = new THREE.Mesh(this.bombGeo, this.ordMat); b.position.set((i - (a.load.bomb - 1) / 2) * 0.08, -0.06, 0); g.add(b); }
    for (let i = 0; i < a.load.missile; i++) { const b = new THREE.Mesh(this.misGeo, this.ordMat); b.position.set(i % 2 ? 0.09 : -0.09, -0.03, -0.04 - Math.floor(i / 2) * 0.05); g.add(b); }
  }

  release(kind) {
    const f = this.f, s = f.sim, a = this.active;
    if (this.lost || !s.armed) return;
    if (a) {
      if (a.state !== 'run') return;
      if (a.d.kind === 'kamikaze') { if (kind === 'missile' && this.warheadArmed()) this.detonate(s.pos.clone(), null, 'MANUAL DETONATION'); return; }
      if (a.load[kind] <= 0) { f.app.audio.beep(300, 0.08, 'square', 0.08); this.pop(kind === 'bomb' ? 'NO BOMBS — land on the pad to reload' : 'NO MISSILES — land on the pad to reload', '', 'warn'); return; }
      a.load[kind]--; a.shots++;
      this.applyPayload();
    } else if (!this.free) return;
    const q = s.q;
    const down = _v.set(0, -1, 0).applyQuaternion(q);
    if (kind === 'bomb') {
      const p = s.pos.clone().addScaledVector(down, 0.12);
      const vel = s.vel.clone(); vel.y -= 0.5;
      const mesh = new THREE.Mesh(this.bombGeo, this.ordMat); mesh.castShadow = true; mesh.scale.setScalar(1.6);
      f.map.scene.add(mesh);
      this.proj.push({ kind, p, v: vel, mesh, t: 0 });
      f.app.audio.beep(520, 0.05, 'square', 0.06);
    } else {
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(f.camera.quaternion);
      if (f.view !== 'fpv') fwd.set(0, 0, -1).applyQuaternion(q).applyAxisAngle(new THREE.Vector3(1, 0, 0).applyQuaternion(q), f.ph.camAngle);
      const p = s.pos.clone().addScaledVector(fwd, 0.35).addScaledVector(down, 0.06);
      const mesh = new THREE.Mesh(this.misGeo, this.ordMat); mesh.scale.setScalar(1.8);
      f.map.scene.add(mesh);
      this.proj.push({ kind, p, v: s.vel.clone().addScaledVector(fwd, 22), dir: fwd.clone(), mesh, t: 0 });
      f.app.audio.launch();
      s.vel.addScaledVector(fwd, -0.4); // small recoil
    }
  }

  // ---------------- kamikaze ----------------
  warheadArmed() {
    const s = this.f.sim, sp = this.f.map.spawn.pos;
    return s.armed && Math.hypot(s.pos.x - sp.x, s.pos.z - sp.z) > 25;
  }

  onImpact(impact) {
    const a = this.active;
    if (!a || a.state !== 'run' || this.lost || a.d.kind !== 'kamikaze') return;
    if (impact > 4 && this.warheadArmed()) this.detonate(this.f.sim.pos.clone(), null, 'IMPACT');
  }

  onCrash() {
    const a = this.active;
    if (!a || a.state !== 'run' || this.lost) return false;
    if (a.d.kind === 'kamikaze' && this.warheadArmed()) { this.detonate(this.f.sim.pos.clone(), null, 'IMPACT'); return true; }
    this.droneLost('DRONE CRASHED');
    return true;
  }

  detonate(p, target, why) {
    this.explode(p, 'kamikaze', target);
    this.droneLost(why === 'IMPACT' ? 'WARHEAD DETONATED' : why, true);
  }

  droneLost(msg, boom = false) {
    const f = this.f, a = this.active;
    if (this.lost) return;
    this.lost = { t: 0, msg, boom };
    f.frozen = true;
    f.sim.armed = false; f.sim.vel.set(0, 0, 0);
    f.model.group.visible = !boom;
    if (a) a.used++;
    this.pop(msg, '', boom ? 'boom' : 'warn');
  }

  // ---------------- explosions ----------------
  explode(p, kind, direct = null) {
    const W = WARHEADS[kind];
    const f = this.f, a = this.active;
    const gy = f.map.heightAt(p.x, p.z), water = f.map.cw.water;
    const onWater = water > -1e8 && p.y < water + 0.6 && gy < water;
    this.fx.explosion(p, W.size, { ground: p.y - gy < 3, water: onWater });
    f.app.audio.explosion(f.camera.position.distanceTo(p), W.size);
    const dc = f.camera.position.distanceTo(p);
    f.shake = Math.max(f.shake || 0, Math.min(1, 6 / (dc + 2)) * W.size);
    let hitAny = false;
    for (const t of this.targets) {
      if (!t.alive) continue;
      let dmg = 0;
      if (t.type === 'board') {
        const d = Math.hypot(p.x - t.pos.x, p.z - t.pos.z);
        if (d < 5.2 && p.y - t.pos.y < 2.5 && kind !== 'cookoff' && kind !== 'fuel') {
          const ring = Math.min(4, Math.floor(d / 1.04));
          const pts = [1000, 800, 600, 400, 250][ring];
          t.damage(9); hitAny = true;
          t.mark = p.clone();
          this.kill(t, pts, d < 1.04 ? 'BULLSEYE!' : `RING ${5 - ring} · ${d.toFixed(1)} m`);
        }
        continue;
      }
      const d = t === direct ? 0 : t.dist(p);
      if (t.type === 'soldier' && kind !== 'cookoff' && t.pos.distanceTo(p) < 40) t.scare(p);
      if (t.protected && d > 1.3) {
        if (t.type !== 'soldier') continue;
        // a soldier indoors: only the walls between them and the blast protect them
        t.center(_c); _w.copy(_c).sub(p).setLength(0.35).add(p); _w.y += 0.3;
        if (this.f.map.cw.segmentClear(_w, _c, 0.05, 24) < 0.99) continue;
      }
      if (d < W.direct) dmg = W.dmg;
      else if (d < W.R) dmg = W.dmg * 0.8 * (1 - (d - W.direct) / (W.R - W.direct));
      if (dmg <= 0) continue;
      hitAny = true;
      const killed = t.damage(dmg, p);
      if (killed) this.kill(t, 1000 + (d < W.direct && kind !== 'cookoff' && kind !== 'fuel' ? 250 : 0), d < W.direct ? 'DIRECT HIT' : t.type === 'soldier' ? 'DOWN' : 'DESTROYED');
      else if (kind !== 'cookoff') { this.pop(`${t.name.toUpperCase()} DAMAGED`, '+100', 'dmg'); if (a) a.score += 100; t.smoke ??= this.fx.burn(t.center(_c), { fire: 0, smoke: 0.5, life: 60 }); }
    }
    if (a && (kind === 'bomb' || kind === 'missile' || kind === 'kamikaze') && hitAny) a.hits++;
  }

  kill(t, pts, label) {
    const a = this.active;
    if (a) { a.score += pts; a.kills++; }
    this.pop(`${t.name.toUpperCase()} ${label}`, `+${pts}`, 'kill');
    if (t.type === 'board' || t.type === 'soldier') return;
    const c = t.center(new THREE.Vector3());
    if (t.type === 'fuel') this.pending.push({ t: 0.05, fn: () => this.explode(c, 'fuel') });
    else this.pending.push({ t: 0.3 + Math.random() * 0.8, fn: () => this.explode(c.clone().add(new THREE.Vector3(0, 0.6, 0)), 'cookoff') });
    if (t.smoke) t.smoke.life = 0;
    if (t.type !== 'boat') this.fx.burn(c.clone().setY(c.y + t.hy * 0.4), { fire: t.type === 'fuel' ? 1.6 : 0.9, smoke: 1, life: 70 });
  }

  // ---------------- per frame ----------------
  update(dt) {
    const f = this.f, s = f.sim, a = this.active;
    this.fx.update(dt, f.camera, f.wind ? { x: f.wind.dir.x * f.wind.global, z: f.wind.dir.y * f.wind.global } : null);
    // a drone in the air can be heard; one sitting on the pad cannot
    const threat = s.armed && !this.lost && s.agl > 0.3 ? s.pos : null;
    if (a && a.d.markers === 'spot' && !this.lost && !f.camOverride) this.spot(dt);
    for (const t of this.targets) {
      t.update(dt, threat);
      if (t.sinking) { t.sinkY = Math.min(5, (t.sinkY || 0) + dt * 0.35); t.group.position.y = t.pos.y - t.sinkY; t.group.rotation.z = t.sinkY * 0.08; }
    }
    for (let i = this.pending.length - 1; i >= 0; i--) { const p = this.pending[i]; p.t -= dt; if (p.t <= 0) { this.pending.splice(i, 1); p.fn(); } }
    this.updateProjectiles(dt);

    // jamming
    let jam = 0;
    for (const t of this.targets) if (t.alive && t.jam) {
      const d = t.pos.distanceTo(s.pos);
      jam = Math.max(jam, Math.min(1, t.jam * (1 - d / (t.spec.jamR || 90)) * 1.4));
    }
    this.jamSig = Math.max(0, jam);

    if (a) {
      if (a.state === 'run') {
        if (a.t > 0 || s.armed) a.t += dt;
        // kamikaze: direct contact with a target
        if (a.d.kind === 'kamikaze' && !this.lost && s.armed && this.warheadArmed()) {
          for (const t of this.targets) if (t.alive && t.type !== 'board' && t.dist(s.pos) < 0.5) { this.detonate(s.pos.clone(), t, 'IMPACT'); break; }
        }
        // reload / battery swap on the launch pad
        if (a.d.kind !== 'kamikaze' && !this.lost) {
          const sp = f.map.spawn.pos;
          const onPad = Math.hypot(s.pos.x - sp.x, s.pos.z - sp.z) < 1.4 && s.onGround && s.speed < 1;
          const need = (a.load.bomb < a.cap.bomb && a.reserve.bomb > 0) || (a.load.missile < a.cap.missile && a.reserve.missile > 0);
          if (onPad && need && f.airborne) {
            a.reloadT += dt;
            if (a.reloadT > 1.6) {
              for (const k of ['bomb', 'missile']) { const n = Math.min(a.cap[k] - a.load[k], a.reserve[k]); a.load[k] += n; a.reserve[k] -= n; }
              a.reloadT = 0; f.airborne = false;
              f.battery.reset();
              this.applyPayload();
              this.pop('RELOADED · BATTERY SWAPPED', '', 'ok');
              f.app.audio.gate();
            }
          } else a.reloadT = 0;
        }
        // out of the range
        if (!this.lost && (Math.abs(s.pos.x) > 480 || Math.abs(s.pos.z) > 480 || s.pos.y > 380)) this.droneLost('LEFT THE RANGE');
        // win / lose
        if (a.kills >= a.need) this.finish(true);
        else if (a.d.time && a.t > a.d.time) this.finish(false, 'TIME UP');
        else if (!this.lost && a.d.kind !== 'kamikaze' && a.load.bomb + a.load.missile + a.reserve.bomb + a.reserve.missile === 0 && !this.proj.length && !this.pending.length) this.finish(false, 'OUT OF AMMUNITION');
      } else if (a.endT > 0) {
        a.endT -= dt;
        if (a.endT <= 0) { f.paused = true; f.app.ui.missionResults(this, a); }
      }
    }

    // lost drone: static, then a fresh drone on the pad
    if (this.lost) {
      this.lost.t += dt;
      if (this.lost.t > 1.6) {
        const left = a ? a.drones - a.used : 1;
        if (a && a.state === 'run' && left <= 0) { this.lost.t = -1e9; this.finish(false, 'NO DRONES LEFT'); }
        else if (this.lost.t > 1.6) {
          this.lost = null; f.frozen = false;
          f.respawn(f.map.spawn); f.model.group.visible = true;
          if (a) {
            for (const k of ['bomb', 'missile']) { const n = Math.min(a.cap[k] - a.load[k], a.reserve[k]); a.load[k] += n; a.reserve[k] -= n; }
            if (a.state === 'run') this.pop(a.d.kind === 'kamikaze' ? `NEW DRONE · ${left} LEFT` : 'NEW DRONE ON THE PAD', '', 'ok');
          }
          this.applyPayload();
        }
      }
    }
    this.updateHud(dt);
  }

  signal() { return this.lost ? 1 : this.jamSig; }

  updateProjectiles(dt) {
    const f = this.f, cw = f.map.cw, h = f.map.heightAt, water = cw.water;
    for (let i = this.proj.length - 1; i >= 0; i--) {
      const P = this.proj[i];
      P.t += dt;
      const steps = Math.max(1, Math.ceil((P.v.length() * dt) / 0.4));
      const sdt = dt / steps;
      let hit = null;
      for (let k = 0; k < steps && !hit; k++) {
        if (P.kind === 'bomb') {
          const sp = P.v.length();
          P.v.addScaledVector(P.v, -0.012 * sp * sdt); P.v.y -= 9.81 * sdt;
        } else {
          const burn = P.t < 1.8;
          if (burn) { P.v.addScaledVector(P.dir, 140 * sdt); const sp = P.v.length(); if (sp > 95) P.v.multiplyScalar(95 / sp); P.v.y -= 1.5 * sdt; }
          else { P.v.y -= 9.81 * sdt; P.v.multiplyScalar(1 - 0.01 * sdt); }
        }
        P.p.addScaledVector(P.v, sdt);
        const gy = Math.max(h(P.p.x, P.p.z), water);
        if (P.p.y <= gy) { P.p.y = gy + 0.05; hit = 'ground'; break; }
        if (cw.collide(P.p, 0.1, _tmp) > 0) { hit = 'object'; break; }
        for (const t of this.targets) if (t.alive && t.type !== 'board' && t.dist(P.p) < 0.15) { hit = t; break; }
      }
      // orient
      P.mesh.position.copy(P.p);
      _w.copy(P.v).normalize(); P.mesh.quaternion.setFromUnitVectors(_f.set(0, 0, 1), _w);
      if (P.kind === 'missile' && P.t < 1.8) { this.fx.trail(P.p, P.v); if (Math.random() < 0.5) this.fx.trail(P.p.clone().addScaledVector(P.v, -dt * 0.5), P.v); }
      if (hit || P.t > 14) {
        f.map.scene.remove(P.mesh);
        this.proj.splice(i, 1);
        if (hit) this.explode(P.p, P.kind, hit instanceof Target ? hit : null);
      }
    }
  }

  // bomb impact prediction (CCIP)
  predictImpact(out) {
    const s = this.f.sim, h = this.f.map.heightAt, water = this.f.map.cw.water;
    const p = _c.copy(s.pos), v = _v.copy(s.vel); v.y -= 0.5;
    const dt = 0.03;
    for (let i = 0; i < 400; i++) {
      const sp = v.length();
      v.addScaledVector(v, -0.012 * sp * dt); v.y -= 9.81 * dt;
      p.addScaledVector(v, dt);
      if (p.y <= Math.max(h(p.x, p.z), water)) { out.copy(p); return i * dt; }
    }
    return -1;
  }

  // ---------------- HUD ----------------
  buildDom() {
    const el = (this.el = document.createElement('div'));
    el.className = 'mis';
    el.innerHTML = `<div class="mis-markers" data-k="markers"></div>
      <div class="mis-ccip" data-k="ccip"><i></i><span></span></div>
      <div class="mis-cross" data-k="cross"><i></i><b></b></div>
      <div class="mis-panel" data-k="panel" style="display:none">
        <div class="mp-top"><b data-k="name"></b><span data-k="time"></span></div>
        <div class="mp-obj" data-k="obj"></div>
        <div class="mp-row" data-k="row"></div>
        <div class="mp-score" data-k="score"></div>
      </div>
      <div class="mis-alert" data-k="alert"></div>
      <div class="mis-feed" data-k="feed"></div>
      <div class="mis-brief" data-k="brief"></div>`;
    this.k = {}; el.querySelectorAll('[data-k]').forEach((n) => (this.k[n.dataset.k] = n));
    this.f.hud.el.appendChild(el);
    // the panel and the alerts live in the HUD's top column, so they never overlap other messages
    const hud = this.f.hud;
    hud.k.top.insertBefore(this.k.panel, hud.k.slot);
    hud.k.slot.appendChild(this.k.alert); hud.alertEl = this.k.alert;
    this.markerEls = [];
  }

  brief(d) {
    const b = this.k.brief;
    b.innerHTML = `<small>${d.kind === 'kamikaze' ? 'ONE-WAY STRIKE' : 'DROP & STRIKE'} · MISSION</small><h2>${d.name}</h2><p>${d.brief}</p>`;
    b.classList.add('on');
    clearTimeout(this.briefT);
    this.briefT = setTimeout(() => b.classList.remove('on'), 5200);
  }

  pop(text, pts, cls = '') {
    const d = document.createElement('div');
    d.className = 'mp ' + cls;
    d.innerHTML = `${text}${pts ? ` <b>${pts}</b>` : ''}`;
    this.k.feed.prepend(d);
    while (this.k.feed.children.length > 4) this.k.feed.lastChild.remove();
    setTimeout(() => d.classList.add('out'), 2600);
    setTimeout(() => d.remove(), 3200);
  }

  updateHud() {
    const f = this.f, a = this.active, k = this.k, cam = f.camera, s = f.sim;
    const fpv = f.view === 'fpv' && !f.camOverride;
    // panel
    if (a) {
      const d = a.d;
      k.name.textContent = d.name.toUpperCase();
      const tt = d.time ? Math.max(0, d.time - a.t) : a.t;
      k.time.textContent = `${Math.floor(tt / 60)}:${String(Math.floor(tt % 60)).padStart(2, '0')}`;
      k.time.className = d.time && d.time - a.t < 30 ? 'low' : '';
      k.obj.textContent = `${d.objective || 'DESTROY TARGETS'}  ${Math.min(a.kills, a.need)}/${a.need}`;
      const left = Math.max(0, a.drones - a.used);
      let row = `<span>DRONES ${'<i class="dr"></i>'.repeat(left)}${'<i class="dr x"></i>'.repeat(Math.min(a.used, a.drones))}</span>`;
      if (d.kind === 'kamikaze') row += `<span class="${this.warheadArmed() ? 'armed' : 'safe'}">WARHEAD ${this.warheadArmed() ? 'ARMED' : 'SAFE'}</span>`;
      else {
        if (a.cap.bomb) row += `<span>BOMBS <b>${a.load.bomb}</b><em>+${a.reserve.bomb}</em></span>`;
        if (a.cap.missile) row += `<span>MISSILES <b>${a.load.missile}</b><em>+${a.reserve.missile}</em></span>`;
      }
      if (row !== this._row) { k.row.innerHTML = row; this._row = row; }
      k.score.textContent = a.score.toLocaleString('en-US') + ' PTS';
    }
    // alerts
    let alert = '';
    if (this.lost) alert = '<b class="nosig">NO SIGNAL</b>';
    else if (this.jamSig > 0.25) alert = '<b class="jam">EW JAMMING — VIDEO DEGRADED</b>';
    else if (a && a.state === 'run' && a.d.kind !== 'kamikaze' && a.load.bomb + a.load.missile === 0 && a.reserve.bomb + a.reserve.missile > 0) alert = '<span>EMPTY — LAND ON THE PAD TO RELOAD</span>';
    else if (a && a.reloadT > 0) alert = `<span>RELOADING ${Math.round((a.reloadT / 1.6) * 100)}%</span>`;
    if (alert !== this._alert) { k.alert.innerHTML = alert; this._alert = alert; }

    // target markers
    const show = a ? a.d.markers ?? true : false;
    const W = innerWidth, H = innerHeight;
    let n = 0;
    if (show && !f.camOverride) for (const t of this.targets) {
      if (!t.alive && t.type !== 'board') continue;
      if (t.type === 'board' && !t.alive) continue;
      const dist = t.pos.distanceTo(cam.position);
      if (show === 'near' && dist > 70) continue;
      if (show === 'spot' && !(t.seenT && f.t - t.seenT < 5)) continue;
      t.center(_c); _c.y += t.hy + 0.6;
      _w.copy(_c).project(cam);
      if (_w.z > 1 || Math.abs(_w.x) > 1.2 || Math.abs(_w.y) > 1.2) continue;
      let m = this.markerEls[n];
      if (!m) { m = document.createElement('div'); m.className = 'mk'; m.innerHTML = '<i></i><span></span>'; k.markers.appendChild(m); this.markerEls.push(m); }
      m.style.display = '';
      m.style.transform = `translate(${((_w.x + 1) / 2) * W}px, ${((1 - _w.y) / 2) * H}px)`;
      m.className = 'mk' + (t.hp < t.maxHp ? ' dmg' : '');
      m.lastChild.textContent = `${Math.round(dist)}m`;
      n++;
    }
    for (let i = n; i < this.markerEls.length; i++) this.markerEls[i].style.display = 'none';

    // bomb CCIP and missile crosshair (FPV only)
    const ccip = k.ccip, cross = k.cross;
    const bombs = a ? a.load.bomb > 0 : this.free;
    const miss = a ? a.load.missile > 0 || (a.d.kind === 'kamikaze') : this.free;
    if (fpv && bombs && !this.lost && s.agl > 1.5) {
      const t = this.predictImpact(_f);
      if (t > 0) {
        _w.copy(_f).project(cam);
        if (_w.z < 1 && Math.abs(_w.x) < 1.1 && Math.abs(_w.y) < 1.1) {
          ccip.style.display = '';
          ccip.style.transform = `translate(${((_w.x + 1) / 2) * W}px, ${((1 - _w.y) / 2) * H}px)`;
          const on = this.targets.some((tg) => tg.alive && (tg.type === 'board' ? Math.hypot(_f.x - tg.pos.x, _f.z - tg.pos.z) < 5 : tg.dist(_f) < 1.5));
          ccip.classList.toggle('on', on);
          ccip.lastChild.textContent = `${t.toFixed(1)}s`;
        } else ccip.style.display = 'none';
      } else ccip.style.display = 'none';
    } else ccip.style.display = 'none';
    cross.style.display = fpv && miss && !this.lost ? '' : 'none';
  }

  dispose() {
    this.clear();
    this.fx.dispose();
    this.el.remove();
  }
}
