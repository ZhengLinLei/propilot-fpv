// In-flight HUD (DOM overlay).
import * as THREE from 'three';

export function fmtTime(t) {
  if (t == null || !isFinite(t)) return '-:--.---';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

const _v = new THREE.Vector3();

export class Hud {
  constructor(app, flight) {
    this.app = app; this.f = flight;
    const el = (this.el = document.createElement('div'));
    el.className = 'hud';
    el.innerHTML = `
      <div class="hud-tl"><div class="hud-mode" data-k="mode">ACRO</div><div class="hud-sub" data-k="view"></div></div>
      <div class="hud-tr"><div class="hud-unit" data-k="unit">km/h</div><div class="hud-speed" data-k="speed">0</div></div>
      <div class="hud-free" data-k="free"><div class="hud-fs">FREESTYLE</div><div class="hud-fsub" data-k="freesub"></div></div>
      <div class="hud-l" data-k="race">
        <div class="hud-lbl">Time</div><div class="hud-val" data-k="time">0:00.000</div>
        <div class="hud-lbl">Laps</div><div class="hud-val" data-k="laps">0/3</div>
        <div class="hud-lbl">Best</div><div class="hud-val sm" data-k="best">-:--.---</div>
      </div>
      <div class="hud-r">
        <div class="hud-row"><span>Altitude (m)</span><b data-k="alt">0</b></div>
        <div class="hud-row"><span>Gate (m)</span><b data-k="dist">0</b></div>
        <div class="hud-row"><span>Throttle</span><b data-k="thr">0%</b></div>
        <div class="hud-row"><span>Battery</span><b data-k="bat">25.2V</b></div>
        <div class="hud-row"><span>Wind</span><b data-k="wind"><i data-k="warrow" class="warrow">➤</i> <span data-k="wspd">0</span></b></div>
      </div>
      <svg class="hud-ah" data-k="ah" viewBox="-200 -200 400 400">
        <defs><clipPath id="ahclip"><circle r="150"/></clipPath></defs>
        <g class="ah-roll"><path d="M-145.5 -84.0 A168 168 0 0 1 145.5 -84.0" fill="none"/><line x1="-145.5" y1="-84.0" x2="-152.4" y2="-88.0"/><line x1="-118.8" y1="-118.8" x2="-122.3" y2="-122.3"/><line x1="-84.0" y1="-145.5" x2="-88.0" y2="-152.4"/><line x1="-57.5" y1="-157.9" x2="-59.2" y2="-162.6"/><line x1="-29.2" y1="-165.4" x2="-30.0" y2="-170.4"/><line x1="0.0" y1="-168.0" x2="0.0" y2="-176.0"/><line x1="29.2" y1="-165.4" x2="30.0" y2="-170.4"/><line x1="57.5" y1="-157.9" x2="59.2" y2="-162.6"/><line x1="84.0" y1="-145.5" x2="88.0" y2="-152.4"/><line x1="118.8" y1="-118.8" x2="122.3" y2="-122.3"/><line x1="145.5" y1="-84.0" x2="152.4" y2="-88.0"/><path class="ah-ptr" data-k="ahptr" d="M0 -164 L-6 -154 L6 -154 Z"/></g>
        <g clip-path="url(#ahclip)"><g class="ah-lad" data-k="ahlad">
          <path class="ah-hz" d="M-150 0 L-22 0 M22 0 L150 0"/><path d="M-14 320 L-44 320 L-44 315" stroke-dasharray="6 4"/><path d="M14 320 L44 320 L44 315" stroke-dasharray="6 4"/><text x="-50" y="323.5" text-anchor="end">80</text><text x="50" y="323.5">80</text><path d="M-14 280 L-44 280 L-44 275" stroke-dasharray="6 4"/><path d="M14 280 L44 280 L44 275" stroke-dasharray="6 4"/><text x="-50" y="283.5" text-anchor="end">70</text><text x="50" y="283.5">70</text><path d="M-14 240 L-44 240 L-44 235" stroke-dasharray="6 4"/><path d="M14 240 L44 240 L44 235" stroke-dasharray="6 4"/><text x="-50" y="243.5" text-anchor="end">60</text><text x="50" y="243.5">60</text><path d="M-14 200 L-44 200 L-44 195" stroke-dasharray="6 4"/><path d="M14 200 L44 200 L44 195" stroke-dasharray="6 4"/><text x="-50" y="203.5" text-anchor="end">50</text><text x="50" y="203.5">50</text><path d="M-14 160 L-44 160 L-44 155" stroke-dasharray="6 4"/><path d="M14 160 L44 160 L44 155" stroke-dasharray="6 4"/><text x="-50" y="163.5" text-anchor="end">40</text><text x="50" y="163.5">40</text><path d="M-14 120 L-44 120 L-44 115" stroke-dasharray="6 4"/><path d="M14 120 L44 120 L44 115" stroke-dasharray="6 4"/><text x="-50" y="123.5" text-anchor="end">30</text><text x="50" y="123.5">30</text><path d="M-14 80 L-44 80 L-44 75" stroke-dasharray="6 4"/><path d="M14 80 L44 80 L44 75" stroke-dasharray="6 4"/><text x="-50" y="83.5" text-anchor="end">20</text><text x="50" y="83.5">20</text><path d="M-14 40 L-44 40 L-44 35" stroke-dasharray="6 4"/><path d="M14 40 L44 40 L44 35" stroke-dasharray="6 4"/><text x="-50" y="43.5" text-anchor="end">10</text><text x="50" y="43.5">10</text><path d="M-14 -40 L-44 -40 L-44 -35"/><path d="M14 -40 L44 -40 L44 -35"/><text x="-50" y="-36.5" text-anchor="end">10</text><text x="50" y="-36.5">10</text><path d="M-14 -80 L-44 -80 L-44 -75"/><path d="M14 -80 L44 -80 L44 -75"/><text x="-50" y="-76.5" text-anchor="end">20</text><text x="50" y="-76.5">20</text><path d="M-14 -120 L-44 -120 L-44 -115"/><path d="M14 -120 L44 -120 L44 -115"/><text x="-50" y="-116.5" text-anchor="end">30</text><text x="50" y="-116.5">30</text><path d="M-14 -160 L-44 -160 L-44 -155"/><path d="M14 -160 L44 -160 L44 -155"/><text x="-50" y="-156.5" text-anchor="end">40</text><text x="50" y="-156.5">40</text><path d="M-14 -200 L-44 -200 L-44 -195"/><path d="M14 -200 L44 -200 L44 -195"/><text x="-50" y="-196.5" text-anchor="end">50</text><text x="50" y="-196.5">50</text><path d="M-14 -240 L-44 -240 L-44 -235"/><path d="M14 -240 L44 -240 L44 -235"/><text x="-50" y="-236.5" text-anchor="end">60</text><text x="50" y="-236.5">60</text><path d="M-14 -280 L-44 -280 L-44 -275"/><path d="M14 -280 L44 -280 L44 -275"/><text x="-50" y="-276.5" text-anchor="end">70</text><text x="50" y="-276.5">70</text><path d="M-14 -320 L-44 -320 L-44 -315"/><path d="M14 -320 L44 -320 L44 -315"/><text x="-50" y="-316.5" text-anchor="end">80</text><text x="50" y="-316.5">80</text>
        </g></g>
        <g class="ah-sym"><path d="M-46 0 L-16 0 L-9 7 M46 0 L16 0 L9 7"/><circle r="2.6"/></g>
        <text class="ah-num" data-k="ahnum" x="0" y="196" text-anchor="middle"></text>
      </svg>
      <div class="hud-top" data-k="top">
        <div class="hud-gate" data-k="gate"></div>
        <div class="hud-slot" data-k="slot"><div class="hud-flash" data-k="flash"></div><div class="hud-center" data-k="center"></div></div>
      </div>
      <svg class="hud-chev" data-k="chev" viewBox="0 0 60 40" width="60" height="40"><path d="M6 32 L30 8 L54 32" fill="none" stroke="#111" stroke-width="12" stroke-linejoin="round" stroke-linecap="round"/><path d="M6 32 L30 8 L54 32" fill="none" stroke="#3dff6e" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/></svg>
      <div class="hud-sticks" data-k="sticks">
        <div class="stick"><i data-k="s1"></i></div><div class="stick"><i data-k="s2"></i></div>
      </div>
      <div class="hud-help" data-k="help"></div>
      <div class="hud-keys" data-k="keys"></div>
    `;
    this.k = {};
    el.querySelectorAll('[data-k]').forEach((n) => (this.k[n.dataset.k] = n));
    document.body.appendChild(el);
    this.flashT = -1;
    this.alertEl = null; // mission alerts, set by Missions
    this.textT = 0;
    this.k.help.textContent = app.input.source === 'keyboard'
      ? 'Keyboard: E arm/disarm · W/S throttle · A/D yaw · Arrows pitch/roll · R reset · C camera · Y replay · H all controls · Esc pause'
      : 'H — show all controls';
    this.k.keys.innerHTML = `<h3>Controls</h3><div class="kgrid">${[
      ['E', 'Arm / disarm'], ['W / S', 'Throttle up / down (held)'], ['Space', 'Throttle boost'], ['X', 'Cut throttle'],
      ['A / D', 'Yaw'], ['↑ ↓ ← →', 'Pitch / roll'], ['M', 'Cycle flight mode'], ['C', 'Cycle camera'], ['V', 'Next drone'], ['I', 'Day / night vision / thermal'],
      ['R', 'Reset / restart circuit'], ['F', 'Turtle mode'], ['B', 'Beeper (hold)'], ['J', 'Return to home'], ['Y', 'Instant replay (last 20 s)'],
      ['K', 'Screenshot'], ['N', 'Map on / off'], ['H', 'This help'], ['Esc / P', 'Pause'],
      ...(flight.map.def.military ? [['G', 'Drop (missions)'], ['T', 'Fire (missions)']] : []),
    ].map(([k, d]) => `<kbd>${k}</kbd><span>${d}</span>`).join('')}</div><p>Gamepads and radios: Pause › Controls.</p>`;
    setTimeout(() => (this.k.help.style.opacity = 0), 9000);
  }

  reset() { this.flashT = -1; this.k.flash.className = 'hud-flash'; }

  // The slot under the top panel shows one message at a time: signal loss, flash, alert, arming status.
  slot(lost) {
    const k = this.k, al = this.alertEl, hasAlert = !!al?.firstChild;
    const show = lost && hasAlert ? al : this.flashT > -0.25 ? k.flash : hasAlert ? al : k.center;
    if (show === this.slotEl) return;
    this.slotEl = show;
    for (const el of [k.flash, k.center, al]) if (el) el.style.display = el === show ? '' : 'none';
  }

  toggleHelp() { this.k.keys.classList.toggle('show'); }

  flash(kind, data, sub) {
    const f = this.k.flash;
    let html = '';
    if (kind === 'crash') html = `<div class="fl-crash">${data}</div><div class="fl-sub">Press Reset · Y to watch the replay</div>`;
    else if (kind === 'mode') html = `<div class="fl-mode">${data}</div>`;
    else if (kind === 'circuit') html = `<div class="fl-lap">${data.name}</div><div class="fl-sub">${data.laps} lap${data.laps > 1 ? 's' : ''} · ${data.started ? 'Timer started!' : 'Fly through gate 1 to start'}</div>`;
    else if (kind === 'lap') html = `<div class="fl-lap">Lap ${data.n}</div><div class="fl-sub">${fmtTime(data.t)}${data.best ? ' · Best lap!' : ''}</div>`;
    else if (kind === 'warn') html = `<div class="fl-warn">${data}</div>${sub ? `<div class="fl-sub">${sub}</div>` : ''}`;
    else html = `<div class="fl-mode">${data}</div>`;
    f.innerHTML = html;
    f.className = 'hud-flash show';
    this.flashT = kind === 'crash' || sub ? 3 : 1.6;
  }

  update(dt, inp) {
    const f = this.f, s = f.sim, set = this.app.settings, k = this.k;
    const circ = f.circuit, r = circ?.race;
    this.el.classList.toggle('clean', set.osd === 'clean');
    this.el.style.setProperty('--hs', (set.hudScale ?? 1) * Math.max(0.6, Math.min(1, innerHeight / 800)));
    this.el.style.setProperty('--ho', set.hudOpacity ?? 1);
    k.free.style.display = circ || f.missions?.active ? 'none' : '';
    k.race.style.display = circ ? '' : 'none';
    k.gate.style.display = circ ? '' : 'none';
    k.dist.parentElement.style.display = circ ? '' : 'none';
    // artificial horizon (attitude of the quad, OSD style)
    const showAH = set.horizon !== false && f.view !== 'los';
    k.ah.style.display = showAH ? '' : 'none';
    if (showAH) {
      const q = s.q;
      const fw = _v.set(0, 0, -1).applyQuaternion(q);
      const pitch = Math.asin(Math.max(-1, Math.min(1, fw.y))) * 57.2958;
      const rt = _v.set(1, 0, 0).applyQuaternion(q), ry = rt.y;
      const uy = _v.set(0, 1, 0).applyQuaternion(q).y;
      const roll = Math.atan2(-ry, uy) * 57.2958;
      k.ahlad.setAttribute('transform', `rotate(${(-roll).toFixed(2)}) translate(0 ${(pitch * 4).toFixed(2)})`);
      k.ahptr.setAttribute('transform', `rotate(${Math.max(-62, Math.min(62, -roll)).toFixed(2)})`);
      this.ahT = (this.ahT || 0) - dt;
      if (this.ahT <= 0) { this.ahT = 0.1; k.ahnum.textContent = `P ${pitch >= 0 ? '+' : ''}${Math.round(pitch)}°   R ${roll >= 0 ? '+' : ''}${Math.round(roll)}°`; }
    }
    if (this.flashT > -0.25) { this.flashT -= dt; if (this.flashT <= 0) k.flash.className = 'hud-flash'; }
    this.slot(!!f.missions?.lost);
    // arming status (centre)
    const inpx = this.app.input;
    let st = '';
    if (s.crashed) st = '';
    else if (!s.armed) {
      const how = inpx.armBySwitch ? (f.needCycle ? 'Flip the ARM switch off, then on' : 'Flip the ARM switch') : inpx.source === 'keyboard' ? 'Throttle down · press E to arm' : 'Throttle down · press the ARM button (RB)';
      st = `<div class="arm-off">DISARMED</div><div class="arm-sub">${how}${f.turtleOn ? ' · TURTLE ON' : ''}</div>`;
    } else if (s.turtle) st = '<div class="arm-turtle">TURTLE</div><div class="arm-sub">Push roll / pitch to flip over · then turn turtle off and re-arm</div>';
    else if (f.rth) st = `<div class="arm-rth">RETURN TO HOME</div><div class="arm-sub">${f.rth.label} · move roll or pitch to take over</div>`;
    if (inpx.sw.beeper) st += '<div class="arm-beep">BEEPER</div>';
    if (st !== this.lastSt) { k.center.innerHTML = st; this.lastSt = st; }

    this.textT -= dt;
    if (this.textT <= 0) {
      this.textT = 0.05;
      if (circ) { const b = k.top.getBoundingClientRect(); this.topB = b.bottom; this.topW = b.width / 2 + 40; }
      const mph = set.units === 'mph';
      k.unit.textContent = mph ? 'mph' : 'km/h';
      k.speed.textContent = Math.round(s.speed * (mph ? 2.237 : 3.6));
      k.mode.textContent = f.mode;
      k.mode.className = 'hud-mode m-' + f.mode.toLowerCase() + (s.armed ? '' : ' disarmed');
      k.view.textContent = { fpv: 'FPV', chase: 'Third person', los: 'Pilot view' }[f.view] + { off: '', night: ' · NIGHT VISION', thermal: ' · THERMAL' }[f.vision] + (s.armed ? '' : ' · DISARMED');
      if (f.missions) { k.free.firstChild.textContent = 'TRAINING RANGE'; k.freesub.textContent = `${f.droneCfg.name} · free flight — G drops, T fires · Esc for the mission board`; }
      else k.freesub.textContent = `${f.droneCfg.name} · ${f.map.circuits.length} circuit${f.map.circuits.length > 1 ? 's' : ''} on this map — find the beacons`;
      k.alt.textContent = Math.max(0, s.agl).toFixed(1);
      k.thr.textContent = Math.round(inp.throttle * 100) + '%';
      const b = f.battery;
      if (b) {
        const off = set.battery === 'off';
        k.bat.textContent = off ? '∞' : `${b.volts.toFixed(1)}V · ${Math.round(b.used)}mAh`;
        k.bat.className = off ? '' : b.soc < 0.2 || b.vCell < 3.45 ? 'bad' : b.soc < 0.4 ? 'warnc' : '';
      }
      const W = f.wind;
      if (W) {
        const sp = W.global * (set.units === 'mph' ? 2.237 : 3.6);
        k.wspd.textContent = W.level === 'off' ? 'off' : `${Math.round(sp)} ${set.units === 'mph' ? 'mph' : 'km/h'}`;
        // arrow relative to where the camera looks (up = blowing away from you)
        const fw = _v.set(0, 0, -1).applyQuaternion(f.camera.quaternion);
        const camA = Math.atan2(fw.x, -fw.z), wA = Math.atan2(W.dir.x, -W.dir.y);
        k.warrow.style.transform = `rotate(${((wA - camA) * 180) / Math.PI - 90}deg)`;
        k.wind.className = W.gust > 3 ? 'warnc' : '';
      }
      if (!circ) return this.sticks(inp, set, true);
      const now = f.t;
      k.time.textContent = r.started ? fmtTime(r.finished ? r.total : now - r.lapStart) : fmtTime(0);
      k.laps.textContent = `${Math.min(r.lap + (r.started ? 1 : 0), circ.c.laps)}/${circ.c.laps}`;
      k.best.textContent = r.lapTimes.length ? fmtTime(Math.min(...r.lapTimes)) : '-:--.---';
      const g = circ.c.gates[r.next];
      k.dist.textContent = Math.round(g.c.distanceTo(s.pos));
      k.gate.textContent = `${circ.c.name} · Gate ${r.next + 1}/${circ.c.gates.length}`;
    }
    this.sticks(inp, set, !circ);
    if (circ) this.chevron();
  }

  sticks(inp, set, hideChev) {
    const k = this.k;
    if (hideChev) k.chev.style.display = 'none';
    k.sticks.style.display = set.showSticks ? '' : 'none';
    if (set.showSticks) {
      k.s1.style.transform = `translate(${inp.yaw * 30}px, ${(0.5 - inp.throttle) * 60}px)`;
      k.s2.style.transform = `translate(${inp.roll * 30}px, ${-inp.pitch * 30}px)`;
    }
  }

  chevron() {
    const f = this.f, k = this.k, r = f.circuit.race;
    // chevron toward next gate
    const g = f.circuit.c.gates[r.next];
    _v.copy(g.c); _v.y += g.h / 2 + 0.6;
    _v.project(f.camera);
    const W = innerWidth, H = innerHeight;
    const ch = k.chev;
    const behind = _v.z > 1;
    let x = (_v.x * 0.5 + 0.5) * W, y = (-_v.y * 0.5 + 0.5) * H;
    if (behind) { x = W - x; y = H - y; }
    // keep the arrow below the messages at the top centre
    const minY = (px) => (Math.abs(px - W / 2) < (this.topW || 0) ? (this.topB || 0) + 30 : 0);
    const inside = !behind && x > 30 && x < W - 30 && y > Math.max(30, minY(x) + 20) && y < H - 30;
    const bob = Math.sin(f.t * 5) * 4;
    if (inside) {
      ch.style.transform = `translate(${x - 30}px, ${y - 40 + bob}px) rotate(0deg)`;
    } else {
      const cx = W / 2, cy = H / 2;
      let dx = x - cx, dy = y - cy;
      if (behind && Math.abs(dx) < 1 && Math.abs(dy) < 1) dy = 1;
      const sc = Math.min((W / 2 - 50) / Math.abs(dx || 1e-6), (H / 2 - 50) / Math.abs(dy || 1e-6));
      const ex = cx + dx * sc, ey = Math.max(cy + dy * sc, minY(ex));
      const ang = Math.atan2(dy, dx) * 180 / Math.PI + 90;
      ch.style.transform = `translate(${ex - 30}px, ${ey - 20}px) rotate(${ang}deg)`;
    }
    ch.style.display = r.finished ? 'none' : '';
  }

  dispose() { this.el.remove(); }
}
