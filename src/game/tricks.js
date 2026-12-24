// Freestyle trick scoring: flips, rolls, power loops, dives, proximity, inverted hangs and
// "stunt gaps" placed on the map's structures. Tricks chain into a combo with a multiplier that
// banks after a short pause; crashing loses the combo.
import * as THREE from 'three';

const STORE = 'propilot.tricks.v1';
const TAU = Math.PI * 2;
const _f = new THREE.Vector3(), _u = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Vector3();
const _tmp = [];

export class Tricks {
  constructor(flight) {
    this.f = flight;
    this.mapId = flight.map.def.id;
    this.store = JSON.parse(localStorage.getItem(STORE) || '{}');
    this.rec = this.store[this.mapId] ??= { best: 0, found: [] };
    this.found = new Set(this.rec.found);
    this.stunts = flight.map.stunts || [];
    this.names = [...new Set(this.stunts.map((s) => s.name))];
    this.score = 0; this.pending = 0; this.chain = 0; this.comboT = 0;
    this.accP = 0; this.accR = 0; this.accY = 0; this.quietT = 0; this.loopSpeed = 0;
    this.invT = 0; this.invDone = false;
    this.diveTop = null; this.proxT = 0; this.proxSpeed = 0; this.skimT = 0;
    this.cool = new Map();
    this.buildDom();
  }

  buildDom() {
    const el = (this.el = document.createElement('div'));
    el.className = 'tricks';
    el.innerHTML = `<div class="tr-score"><span data-t="score">0</span><em>PTS</em></div>
      <div class="tr-combo" data-t="combo"><b data-t="mult">x1</b> <span data-t="pend">+0</span><i><s data-t="bar"></s></i></div>
      <div class="tr-gaps" data-t="gaps"></div>
      <div class="tr-feed" data-t="feed"></div>`;
    this.k = {}; el.querySelectorAll('[data-t]').forEach((n) => (this.k[n.dataset.t] = n));
    this.f.hud.k.top.insertBefore(el, this.f.hud.k.slot);
    this.f.hud.el.appendChild(this.k.feed); // event list on the left, away from the horizon
    this.refreshGaps();
  }
  refreshGaps() { this.k.gaps.textContent = this.names.length ? `GAPS FOUND ${this.names.filter((n) => this.found.has(n)).length}/${this.names.length} · BEST ${this.rec.best.toLocaleString('en-US')}` : `BEST ${this.rec.best.toLocaleString('en-US')}`; }

  pop(text, pts, cls = '') {
    const d = document.createElement('div');
    d.className = 'tr-pop ' + cls;
    d.innerHTML = `${text}${pts ? ` <b>+${pts}</b>` : ''}`;
    this.k.feed.prepend(d);
    while (this.k.feed.children.length > 4) this.k.feed.lastChild.remove();
    setTimeout(() => d.classList.add('out'), 1600);
    setTimeout(() => d.remove(), 2200);
  }

  award(name, pts, cls) {
    const t = this.f.t;
    if ((this.cool.get(name) || 0) > t) return;
    this.cool.set(name, t + 0.4);
    this.chain++;
    const mult = Math.min(5, 1 + (this.chain - 1) * 0.5);
    const p = Math.round(pts * mult);
    this.pending += p;
    this.comboT = 3.2;
    this.pop(name, p, cls);
    this.f.app.audio.beep(880 + Math.min(8, this.chain) * 90, 0.07, 'triangle', 0.12);
  }

  bank() {
    if (this.pending > 0) {
      this.score += this.pending;
      if (this.chain > 1) this.pop(`COMBO x${this.chain}`, this.pending, 'combo');
      if (this.score > this.rec.best) { this.rec.best = this.score; this.save(); }
      const pr = this.f.app.profile;
      if (this.chain >= 5) pr.unlock('combo5');
      if (this.score >= 10000) pr.unlock('tricks10k');
    }
    this.pending = 0; this.chain = 0;
  }

  crash() {
    if (this.pending > 0) this.pop('COMBO LOST', 0, 'lost');
    this.pending = 0; this.chain = 0; this.comboT = 0;
    this.accP = this.accR = this.accY = 0; this.diveTop = null; this.proxT = 0;
  }

  save() { this.rec.found = [...this.found]; localStorage.setItem(STORE, JSON.stringify(this.store)); }

  update(dt, prev) {
    const f = this.f, s = f.sim;
    const active = !f.circuit && !f.missions && f.app.settings.tricks !== false;
    this.el.style.display = active ? '' : 'none';
    if (!active) return;
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.bank(); }
    const airborne = s.armed && !s.crashed && s.agl > 0.6;
    if (airborne) this.detect(dt, prev);
    else { this.accP = this.accR = this.accY = 0; this.invT = 0; this.diveTop = null; }

    // HUD
    this.k.score.textContent = (this.score + 0).toLocaleString('en-US');
    const on = this.pending > 0;
    this.k.combo.classList.toggle('on', on);
    if (on) {
      this.k.mult.textContent = 'x' + Math.min(5, 1 + (this.chain - 1) * 0.5).toFixed(1).replace('.0', '');
      this.k.pend.textContent = '+' + this.pending.toLocaleString('en-US');
      this.k.bar.style.width = Math.max(0, (this.comboT / 3.2) * 100) + '%';
    }
  }

  detect(dt, prev) {
    const s = this.f.sim;
    const speed = s.speed;
    // rotations (body rates)
    this.accP += s.w.x * dt; this.accR += s.w.z * dt; this.accY += s.w.y * dt;
    const fast = Math.abs(s.w.x) > 1.5 || Math.abs(s.w.z) > 1.5 || Math.abs(s.w.y) > 2;
    this.quietT = fast ? 0 : this.quietT + dt;
    if (this.quietT > 0.5) { this.accP = this.accR = this.accY = 0; this.loopSpeed = 0; }
    this.loopSpeed = Math.max(this.loopSpeed * 0.995, speed);
    const full = TAU * 0.92;
    if (Math.abs(this.accP) > full) {
      const front = this.accP < 0;
      if (this.loopSpeed > 11) this.award(front ? 'INVERTED LOOP' : 'POWER LOOP', 400);
      else this.award(front ? 'FRONT FLIP' : 'BACK FLIP', 150);
      this.accP -= Math.sign(this.accP) * TAU; this.accR *= 0.3; this.diveTop = null;
    }
    if (Math.abs(this.accR) > full) {
      this.award(speed > 12 ? 'BARREL ROLL' : 'ROLL', speed > 12 ? 220 : 120);
      this.accR -= Math.sign(this.accR) * TAU;
    }
    if (Math.abs(this.accY) > full) { this.award(speed > 8 ? 'YAW SPIN' : 'HELICOPTER', 120); this.accY -= Math.sign(this.accY) * TAU; }

    // inverted hang
    _u.set(0, 1, 0).applyQuaternion(s.q);
    if (_u.y < -0.75) { this.invT += dt; if (this.invT > 1.0 && !this.invDone) { this.invDone = true; this.award('INVERTED HANG', 180); } }
    else { this.invT = 0; this.invDone = false; }

    // dives: nose down, falling fast; scored on recovery
    _f.set(0, 0, -1).applyQuaternion(s.q);
    if (s.vel.y < -7 && (_f.y < -0.45 || _u.y < -0.2)) { if (this.diveTop === null) this.diveTop = s.pos.y + (s.vel.y * s.vel.y) / (2 * 9.81); }
    else if (this.diveTop !== null && s.vel.y > -3) {
      const drop = this.diveTop - s.pos.y;
      if (drop > 14) this.award(`DIVE ${Math.round(drop)}M`, Math.round(drop * 12));
      this.diveTop = null;
    }

    // proximity to obstacles / ground skim
    const near = speed > 9 && (this.f.map.cw.collide(s.pos, 2.4, _tmp) > 0);
    if (near) { this.proxT += dt; this.proxSpeed = Math.max(this.proxSpeed, speed); }
    else if (this.proxT > 0) {
      if (this.proxT > 0.35) this.award(`PROXIMITY ${this.proxT.toFixed(1)}s`, Math.round(this.proxT * 160 * (this.proxSpeed / 14)));
      this.proxT = 0; this.proxSpeed = 0;
    }
    if (speed > 14 && s.agl < 1.4) this.skimT += dt;
    else { if (this.skimT > 0.6) this.award(`GROUND SKIM ${this.skimT.toFixed(1)}s`, Math.round(this.skimT * 120)); this.skimT = 0; }

    // stunt gaps
    for (const g of this.stunts) {
      _d.subVectors(prev, g.c); const a = _d.dot(g.n);
      _d.subVectors(s.pos, g.c); const b = _d.dot(g.n);
      if (a === 0 || Math.sign(a) === Math.sign(b)) continue;
      const t = a / (a - b);
      _q.copy(prev).lerp(s.pos, t).sub(g.c);
      if (Math.abs(_q.dot(g.u)) > g.hw || Math.abs(_q.dot(g.v)) > g.hh) continue;
      const fresh = !this.found.has(g.name);
      if (fresh) { this.found.add(g.name); this.save(); this.refreshGaps(); }
      this.award(fresh ? `NEW GAP · ${g.name.toUpperCase()}` : g.name.toUpperCase(), fresh ? g.pts * 2 : g.pts, 'gap');
    }
  }

  dispose() { this.bank(); this.el.remove(); }
}
