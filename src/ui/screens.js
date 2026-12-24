// Menus: main, flight setup, hangar (simplified / advanced / rates), controller, settings, pause, results.
import {
  FRAMES, MOTORS, BATTERIES, HDCAMS, PID_BEHAVIORS, PROPWASH, COLOR_SWATCHES, ADV_LIMITS,
  compatibleProps, fitsFrame, getFrame, getMotor, getProp, getBattery, getHdcam, getAdv, advFromSimple, stats, clonePreset, PRESETS,
} from '../drone/catalog.js';
import { MAPS } from '../world/maps.js';
import { MODES, actualRate } from '../drone/physics.js';
import { CHANNELS, ACTIONS } from '../core/input.js';
import { fmtTime } from './hud.js';
import { missionRecords } from '../game/missions.js';
import { ACHIEVEMENTS } from '../game/profile.js';
import { ghostInfo, clearGhosts } from '../game/recorder.js';
import { SETTINGS, GROUPS, choiceList } from './settingsDefs.js';

const $ = (root, sel) => root.querySelector(sel);
// Safari (WebKit) on macOS ignores generic USB joysticks such as RC radios in joystick mode, and has no WebHID
const IS_SAFARI = /^((?!chrome|chromium|crios|fxios|edg|opr|android).)*safari/i.test(navigator.userAgent);
const SAFARI_NOTE = 'Safari does not detect RC radios or other generic USB joysticks — open the game in Chrome, Edge or Firefox to fly with one. Xbox and PlayStation gamepads work in Safari.';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export class UI {
  constructor(app) {
    this.app = app;
    this.root = document.getElementById('ui');
    this.screen = null;
    this.tickFn = null;
    this.overlay = null;
  }

  set(html, cls = '') {
    this.root.innerHTML = `<div class="screen ${cls}">${html}</div>`;
    this.tickFn = null;
    return this.root.firstElementChild;
  }

  tick(dt) { this.tickFn?.(dt); }

  // ---------------- main menu ----------------
  menu() {
    const app = this.app;
    this.screen = 'menu';
    app.mode = 'menu';
    const el = this.set(`
      <div class="brand"><div class="logo">PRO<span>PILOT</span></div><div class="tag">FPV drone simulator</div></div>
      <nav class="mainnav">
        <button class="big" data-go="select">Fly</button>
        <button data-go="garage">Hangar</button>
        <button data-go="pilot">Pilot</button>
        <button data-go="controller">Controller</button>
        <button data-go="settings">Settings</button>
      </nav>
      <div class="padstatus" data-k="pad"></div>
      <div class="padhelp" data-k="padhelp" hidden>${padHelp()}</div>
      <div class="version">v0.2 · ${MAPS.length} maps · ${this.app.drones.length} drones</div>
    `, 'menu');
    el.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { app.audio.ensure(); this[b.dataset.go](); }));
    app.garage.setDrone(app.drones[app.settings.lastDrone] || app.drones[0]);
    const pad = $(el, '[data-k=pad]'), help = $(el, '[data-k=padhelp]');
    let last = null;
    pad.addEventListener('click', (e) => { if (e.target.closest('[data-k=why]')) help.hidden = !help.hidden; });
    help.addEventListener('click', (e) => { if (e.target.closest('[data-k=close]')) help.hidden = true; });
    this.tickFn = () => {
      const p = app.input.activePad();
      const focus = document.hasFocus();
      const state = p ? 'ok:' + p.id : focus ? 'none' : 'blur';
      if (state === last) return;
      last = state;
      if (p) { help.hidden = true; pad.innerHTML = `<b class="ok">●</b> Controller detected: ${esc(p.id.slice(0, 60))}`; }
      else if (!focus) pad.innerHTML = '<b class="no">●</b> Click this window first — browsers only send controller input to the window in front. <button class="linkbtn" data-k="why">Help</button>';
      else if (IS_SAFARI) pad.innerHTML = '<b class="no">●</b> No controller — <b>radios don\'t work in Safari</b>: use Chrome, Edge or Firefox. <button class="linkbtn" data-k="why">Why?</button>';
      else pad.innerHTML = '<b class="no">●</b> No controller — move a stick or press a button on it (or use the keyboard). <button class="linkbtn" data-k="why">Not detected?</button>';
    };
  }

  // ---------------- map select ----------------
  select(tab) {
    const app = this.app, s = app.settings;
    this.screen = 'select';
    app.mode = 'menu';
    const recs = app.records, mrec = missionRecords();
    tab = tab || (MAPS[s.lastMap]?.military ? 'mil' : 'free');
    const stars = (n) => `<span class="stars">${[1, 2, 3].map((k) => `<i class="${k <= (n || 0) ? 'on' : ''}">★</i>`).join('')}</span>`;
    const list = MAPS.map((m, i) => [m, i]).filter(([m]) => (tab === 'mil') === !!m.military);
    const el = this.set(`
      <header><button class="back">‹ Back</button><h1>Choose a map</h1>
        <div class="seg maptabs"><button data-tab="free" class="${tab === 'free' ? 'on' : ''}">Freestyle & Racing</button><button data-tab="mil" class="${tab === 'mil' ? 'on' : ''}">Military</button></div></header>
      <section><div class="cards maps">
        ${list.map(([m, i]) => `
          <div class="card map ${i === s.lastMap ? 'sel' : ''}" data-map="${i}" style="--c:${m.color}">
            <div class="mapart" style="background-image:url(${import.meta.env.BASE_URL}covers/${m.id}.jpg)">${m.military ? `<em class="miltag ${m.military}">${m.hunt ? `HUNT · ${m.vision === 'night' ? 'NIGHT VISION' : 'THERMAL'}` : m.military === 'kamikaze' ? 'ONE-WAY STRIKE' : 'DROP & MISSILES'}</em>` : ''}</div>
            <div class="cbody"><h3>${m.name}</h3><p>${m.desc}</p>
            <div class="mapcircs">${m.military
              ? m.missions.map((c) => `<div><i style="background:${m.color}"></i>${c.name}${stars(mrec[m.id]?.[c.id]?.stars)}</div>`).join('')
              : m.circuits.map((c) => `<div><i style="background:${c.color}"></i>${c.name} · ${c.laps} lap${c.laps > 1 ? 's' : ''}<b>${fmtTime(recs[m.id]?.[c.id]?.bestLap)}</b></div>`).join('')}</div></div>
          </div>`).join('')}
      </div></section>
      <p class="selhint">${tab === 'mil'
        ? 'Drone ranges with decommissioned vehicles, and hunts for hidden soldiers of a fictional enemy force (press I to switch day, night vision and thermal). One-way strike: the warhead arms 25 m from the pad and detonates on impact (Fire detonates manually). Drop & missiles: G / LT drops a bomb, T / RT fires a missile; land on the pad to reload.'
        : 'Every map is freestyle. Fly through a glowing start ring or land on a start pad to begin a circuit. Change drone any time from the pause menu (or press V).'}</p>
    `, 'select');
    $(el, '.back').onclick = () => this.menu();
    el.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => this.select(b.dataset.tab)));
    el.querySelectorAll('[data-map]').forEach((c) => (c.onclick = () => {
      s.lastMap = +c.dataset.map; app.saveSettings(); app.startFlight();
    }));
  }

  // ---------------- hangar ----------------
  garage(tab = 'simple') {
    const app = this.app;
    this.screen = 'garage';
    app.mode = 'garage';
    const idx = app.settings.lastDrone;
    const cfg = app.drones[idx];
    if (tab !== 'rates') tab = cfg.mode === 'advanced' ? 'advanced' : 'simple';
    app.garage.setDrone(cfg);
    app.garage.frame();
    const el = this.set(`
      <div class="gtop">
        <button class="back">‹ Menu</button>
        <div class="dtabs">${app.drones.map((d, i) => `<button class="dtab ${i === idx ? 'on' : ''}" data-i="${i}"><img src="${app.thumbs[i] || ''}"><span>${esc(d.name)}</span></button>`).join('')}</div>
        <div class="gname"><input data-k="name" value="${esc(cfg.name)}" maxlength="24"><small>Current setup</small></div>
        <div class="seg tabs">
          <button data-t="simple" class="${tab === 'simple' ? 'on' : ''}">Simplified</button>
          <button data-t="advanced" class="${tab === 'advanced' ? 'on' : ''}">Advanced</button>
          <button data-t="rates" class="${tab === 'rates' ? 'on' : ''}">Rates</button>
        </div>
        <button class="ghost" data-k="restore">Restore</button>
      </div>
      <div class="gbody" data-k="body"></div>
      <div class="gstats" data-k="stats"></div>
      <div class="ghint">Drag to orbit · scroll to zoom</div>
    `, 'garage');
    $(el, '.back').onclick = () => { app.refreshThumb(idx); this.menu(); };
    el.querySelector('.dtab.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    el.querySelectorAll('.dtab').forEach((b) => (b.onclick = () => { app.refreshThumb(idx); app.settings.lastDrone = +b.dataset.i; app.saveSettings(); this.garage(); }));
    $(el, '[data-k=name]').oninput = (e) => { cfg.name = e.target.value || 'Drone'; app.saveDrones(); };
    el.querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => {
      const t = b.dataset.t;
      if (t === 'advanced' && cfg.mode !== 'advanced') { cfg.adv = advFromSimple(cfg); cfg.mode = 'advanced'; }
      if (t === 'simple' && cfg.mode === 'advanced') {
        if (!confirm('Switching back to simplified discards your advanced settings. Continue?')) return;
        cfg.mode = 'simple'; delete cfg.adv;
      }
      app.saveDrones(); this.garage(t);
    }));
    $(el, '[data-k=restore]').onclick = () => {
      if (!confirm('Restore this drone to its factory setup?')) return;
      app.drones[idx] = clonePreset(idx); app.saveDrones(); app.refreshThumb(idx); this.garage();
    };
    const body = $(el, '[data-k=body]');
    const statsEl = $(el, '[data-k=stats]');
    const refresh = (rebuild = true) => {
      app.saveDrones();
      if (rebuild) app.garage.setDrone(cfg);
      renderStats(statsEl, cfg);
    };
    if (tab === 'simple') this.simplePanel(body, cfg, refresh);
    else if (tab === 'advanced') this.advancedPanel(body, cfg, refresh);
    else this.ratesPanel(body, cfg, refresh);
    renderStats(statsEl, cfg);
  }

  simplePanel(body, cfg, refresh) {
    const p = cfg.parts;
    const part = (key, label, list, getName) => `
      <div class="part" data-part="${key}"><div class="ptitle">${label}</div>
        <div class="pval"><button data-d="-1">‹</button><span>${esc(getName())}</span><button data-d="1">›</button></div></div>`;
    body.innerHTML = `
      <div class="col left">
        ${part('frame', 'Frame', FRAMES, () => getFrame(p.frame).name)}
        ${part('motor', 'Motor', MOTORS, () => getMotor(p.motor).name)}
        ${part('prop', 'Propellers', null, () => getProp(p.prop).name)}
      </div>
      <div class="col right">
        ${part('battery', 'Battery', BATTERIES, () => getBattery(p.battery).name)}
        ${part('hdcam', 'HD camera', HDCAMS, () => getHdcam(p.hdcam).name)}
        <div class="panel">
          ${slider('camAngle', 'FPV camera angle', cfg.camAngle, 0, 60, 1, '°')}
          ${choice('pid', 'PID behavior', PID_BEHAVIORS, cfg.pid)}
          ${choice('propwash', 'Propwash', PROPWASH, cfg.propwash)}
        </div>
        <div class="panel colors">
          ${['tpu', 'prop', 'led'].map((k) => `<div class="crow"><span>${{ tpu: 'TPU', prop: 'Props', led: 'LED' }[k]}</span>
            <div class="sw">${COLOR_SWATCHES.map((c) => `<i data-c="${k}" data-v="${c}" style="background:${c}" class="${cfg.colors[k] === c ? 'on' : ''}"></i>`).join('')}</div></div>`).join('')}
        </div>
      </div>`;
    const lists = { frame: FRAMES, motor: MOTORS, battery: BATTERIES, hdcam: HDCAMS };
    body.querySelectorAll('.part').forEach((n) => n.querySelectorAll('button').forEach((b) => (b.onclick = () => {
      const key = n.dataset.part, d = +b.dataset.d;
      const list = key === 'prop' ? compatibleProps(p.frame) : lists[key];
      let i = list.findIndex((x) => x.id === p[key]);
      i = (i + d + list.length) % list.length;
      p[key] = list[i].id;
      if (key === 'frame') {
        const cp = compatibleProps(p.frame);
        if (!cp.find((x) => x.id === p.prop)) p.prop = cp[cp.length - 1].id;
        // swap in the frame's recommended parts where the current ones no longer fit it
        const f = getFrame(p.frame), fit = fitsFrame(p.frame, p.motor, p.battery);
        const rec = f.rec || { motor: f.size >= 7 ? '2806-1300' : f.size >= 4 ? '2207-1900' : '1404-4600', battery: f.size >= 4 ? '6s1100' : '4s650' };
        if (!fit.motor) p.motor = rec.motor;
        if (!fit.battery) p.battery = rec.battery;
      }
      refresh();
      this.simplePanel(body, cfg, refresh);
    })));
    bindSliders(body, (k, v) => { cfg[k] = v; refresh(); });
    bindChoices(body, (k, v) => { cfg[k] = v; refresh(false); });
    body.querySelectorAll('[data-c]').forEach((s) => (s.onclick = () => {
      cfg.colors[s.dataset.c] = s.dataset.v; refresh();
      body.querySelectorAll(`[data-c=${s.dataset.c}]`).forEach((x) => x.classList.toggle('on', x === s));
    }));
  }

  advancedPanel(body, cfg, refresh) {
    const a = cfg.adv;
    const S = (k, label, step, unit = '') => slider(k, label, a[k], ADV_LIMITS[k][0], ADV_LIMITS[k][1], step, unit, ADV_LIMITS[k]);
    body.innerHTML = `
      <div class="advgrid">
        <div class="panel"><h3>Drone settings</h3>
          ${S('camAngle', 'FPV camera angle', 1, '°')}
          ${S('propSize', 'Propeller size', 0.1, '"')}
          ${S('propPitch', 'Propeller pitch', 0.1, '"')}
          ${choice('blades', 'Blades', [{ id: 2, name: '2' }, { id: 3, name: '3' }, { id: 4, name: '4' }], a.blades)}
          ${S('motorKV', 'Motor KV', 50)}
          ${S('cells', 'Battery cells', 1, 'S')}
          ${S('weight', 'Drone weight', 5, ' g')}
          ${S('minThrottle', 'Min throttle', 0.5, '%')}
          ${S('motorEff', 'Motor efficiency', 0.01)}
        </div>
        <div class="panel"><h3>Drone behavior</h3>
          ${choice('pid', 'PID behavior', PID_BEHAVIORS, a.pid)}
          ${choice('propwash', 'Propwash', PROPWASH, a.propwash)}
          <h3>Motor response</h3>
          ${S('respLow', 'Low throttle', 0.01)}
          ${S('respMid', 'Medium throttle', 0.01)}
          ${S('respHigh', 'High throttle', 0.01)}
        </div>
        <div class="panel"><h3>Advanced physics</h3>
          ${S('gravity', 'Gravity', 0.01, ' m/s²')}
          ${S('instantPower', 'Instant power', 0.01)}
          ${S('airFriction', 'Air friction', 0.01)}
          ${S('airGrip', 'Air grip', 0.01)}
          ${S('dynThrust', 'Thrust loss at speed', 0.01)}
        </div>
      </div>
      <div class="warnline">Values in <b>red</b> are outside a realistic range.</div>`;
    bindSliders(body, (k, v) => { a[k] = v; refresh(['camAngle', 'propSize', 'propPitch'].includes(k)); });
    bindChoices(body, (k, v) => { a[k] = k === 'blades' ? +v : v; refresh(k === 'blades'); });
  }

  ratesPanel(body, cfg, refresh) {
    const r = cfg.rates;
    const axis = (k, label) => `
      <div class="panel rate"><h3>${label}</h3>
        ${slider(k + '.center', 'Center sensitivity', r[k].center, 50, 500, 5, '°/s')}
        ${slider(k + '.max', 'Max rate', r[k].max, 100, 1800, 10, '°/s')}
        ${slider(k + '.expo', 'Expo', r[k].expo, 0, 1, 0.01)}
      </div>`;
    body.innerHTML = `
      <div class="advgrid">
        ${axis('roll', 'Roll')}${axis('pitch', 'Pitch')}${axis('yaw', 'Yaw')}
        <div class="panel"><h3>Curves (Actual rates)</h3><canvas width="360" height="220" data-k="curve"></canvas>
          ${slider('angleMax', 'Max angle (Angle/Horizon)', r.angleMax, 20, 85, 1, '°')}
        </div>
      </div>`;
    const cv = $(body, '[data-k=curve]');
    const draw = () => {
      const g = cv.getContext('2d'), W = cv.width, H = cv.height;
      g.clearRect(0, 0, W, H);
      g.strokeStyle = 'rgba(255,255,255,0.1)';
      for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, (i * H) / 4); g.lineTo(W, (i * H) / 4); g.stroke(); }
      const top = 1800;
      [['roll', '#c6ff3d'], ['pitch', '#21d4fd'], ['yaw', '#ff5a1f']].forEach(([k, c]) => {
        g.strokeStyle = c; g.lineWidth = 2; g.beginPath();
        for (let i = 0; i <= 100; i++) { const x = i / 100; const v = actualRate(x, r[k].center, r[k].max, r[k].expo); const px = x * W, py = H - (v / top) * H; i ? g.lineTo(px, py) : g.moveTo(px, py); }
        g.stroke();
        g.fillStyle = c; g.font = '12px system-ui'; g.fillText(`${k} ${r[k].max}°/s`, 8, 16 + ['roll', 'pitch', 'yaw'].indexOf(k) * 15);
      });
    };
    draw();
    bindSliders(body, (k, v) => {
      if (k === 'angleMax') r.angleMax = v; else { const [ax, f] = k.split('.'); r[ax][f] = v; }
      draw(); refresh(false);
    });
  }

  // ---------------- controller ----------------
  controller() {
    const app = this.app, inp = app.input;
    this.screen = 'controller';
    app.mode = 'menu';
    const el = this.set(`
      <header><button class="back">‹ Back</button><h1>Controller / Radio</h1></header>
      <div class="ctlgrid">
        <div class="panel">
          <h3>Device</h3><div data-k="dev"></div>
          <div class="btnrow"><button data-k="cal">Calibrate (wizard)</button><button class="ghost" data-k="rst">Reset mapping</button></div>
          <h3>Channels</h3><div data-k="chans"></div>
          <h3>Raw axes</h3><div data-k="raw" class="raw"></div>
        </div>
        <div class="panel">
          <h3>Manual mapping</h3><div data-k="map"></div>
        </div>
        <div class="panel"><h3>Switches and buttons</h3><div data-k="binds"></div></div>
        <div class="panel help">
          <h3>Tips</h3>
          <p><b>Radio (RadioMaster, TBS, Jumper…):</b> connect it over USB in <i>Joystick (HID)</i> mode, move a stick and press <b>Calibrate</b>.</p>
          <p><b>Gamepad (Xbox/PlayStation):</b> mode 2 — left stick throttle/yaw, right stick pitch/roll. Centered throttle = 50%.</p>
          <p><b>Arming:</b> like Betaflight — throttle must be down and the quad level. On a radio, put ARM on a switch (AUX); on a gamepad it is RB. LB = beeper (find your quad), Back = turtle mode (flip it over after a crash), D-pad down = return to home.</p>
          <p><b>Keyboard:</b> E arm/disarm · B beeper · F turtle · J return to home · W/S throttle · A/D yaw · arrows pitch/roll · Space quick climb · X cut throttle · R reset · M mode · C camera · Esc pause. ANGLE mode recommended.</p>
          <p>Changes are saved automatically per device.</p>
        </div>
      </div>`, 'controller');
    $(el, '.back').onclick = () => this.menu();
    const k = (n) => $(el, `[data-k=${n}]`);
    let lastId = null;
    const build = (pad) => {
      const m = inp.mappingFor(pad);
      const pads = inp.pads();
      k('dev').innerHTML = `<select data-k="padsel">${pads.map((p) => `<option ${p.id === pad.id ? 'selected' : ''}>${esc(p.id)}</option>`).join('')}</select>
        <div class="muted">${pad.axes.length} axes · ${pad.buttons.length} buttons · ${m.kind === 'radio' ? 'radio profile' : 'gamepad profile'}${m.calibrated ? ' · calibrated ✓' : ''}</div>`;
      k('dev').querySelector('select').onchange = (e) => { inp.store.preferred = e.target.value; inp.save(); lastId = null; };
      k('map').innerHTML = CHANNELS.map((c) => `
        <div class="maprow"><span>${chName(c)}</span>
          <select data-ch="${c}">${pad.axes.map((_, i) => `<option value="${i}" ${m.axes[c].axis === i ? 'selected' : ''}>Axis ${i}</option>`).join('')}</select>
          <label><input type="checkbox" data-inv="${c}" ${m.axes[c].invert ? 'checked' : ''}> Invert</label></div>`).join('') +
        slider('deadband', 'Deadband', m.deadband, 0, 0.15, 0.005);
      k('map').querySelectorAll('[data-ch]').forEach((s) => (s.onchange = () => { m.axes[s.dataset.ch].axis = +s.value; inp.save(); }));
      k('map').querySelectorAll('[data-inv]').forEach((s) => (s.onchange = () => { m.axes[s.dataset.inv].invert = s.checked; inp.save(); }));
      bindSliders(k('map'), (key, v) => { m.deadband = v; inp.save(); });
      k('raw').innerHTML = pad.axes.map((_, i) => `<div class="bar"><span>E${i}</span><i><b data-ax="${i}"></b></i></div>`).join('') +
        `<div class="btnlamps">${pad.buttons.map((_, i) => `<span data-bt="${i}">${i}</span>`).join('')}</div>`;
      k('chans').innerHTML = CHANNELS.map((c) => `<div class="bar ch"><span>${chName(c)}</span><i><b data-cv="${c}"></b></i><em data-cn="${c}"></em></div>`).join('');
    };
    this.bindPanel(k('binds'));
    k('cal').onclick = () => { const p = inp.activePad(); if (p) this.calibrate(p); else alert('Connect a gamepad or radio and press any button.'); };
    k('rst').onclick = () => { const p = inp.activePad(); if (p) { inp.resetMapping(p); this.controller(); } };
    this.tickFn = (dt) => {
      const pad = inp.activePad();
      if (!pad) {
        if (lastId !== 'none') {
          lastId = 'none';
          k('dev').innerHTML = `${IS_SAFARI ? `<div class="safari-note">${SAFARI_NOTE}</div>` : ''}<div class="muted">No controller detected yet — move a stick or press a button with this window in front.</div><div class="padhelp inline">${padHelp(false)}</div>`;
          ['map', 'raw'].forEach((n) => (k(n).innerHTML = ''));
          k('chans').innerHTML = CHANNELS.map((c) => `<div class="bar ch"><span>${chName(c)}</span><i><b data-cv="${c}"></b></i><em data-cn="${c}"></em></div>`).join('');
        }
      } else if (pad.id !== lastId) { lastId = pad.id; build(pad); }
      const st = inp.poll(dt);
      inp.takeEvents();
      CHANNELS.forEach((c) => {
        const b = el.querySelector(`[data-cv=${c}]`), n = el.querySelector(`[data-cn=${c}]`);
        if (!b) return;
        const v = st[c];
        if (c === 'throttle') { b.style.left = '0%'; b.style.width = v * 100 + '%'; n.textContent = Math.round(v * 100) + '%'; }
        else { b.style.left = (v < 0 ? 50 + v * 50 : 50) + '%'; b.style.width = Math.abs(v) * 50 + '%'; n.textContent = v.toFixed(2); }
      });
      if (pad) {
        pad.axes.forEach((v, i) => { const b = el.querySelector(`[data-ax="${i}"]`); if (b) { b.style.left = (v < 0 ? 50 + v * 50 : 50) + '%'; b.style.width = Math.abs(v) * 50 + '%'; } });
        pad.buttons.forEach((b, i) => {
          const s = el.querySelector(`[data-bt="${i}"]`); if (s) s.classList.toggle('on', b.pressed);
        });
      }
    };
  }

  // Assign switches and buttons by moving them. Used by the Controller screen and by the pause menu.
  bindPanel(host) {
    const inp = this.app.input;
    const MAIN = ['arm', 'mode', 'beeper', 'turtle', 'rth'];
    const names = { ...Object.fromEntries(ACTIONS.map((a) => [a.id, a.name])), mode: 'Flight mode' };
    const ids = [...MAIN, ...ACTIONS.map((a) => a.id).filter((id) => !MAIN.includes(id))];
    const ASK = { arm: 'Flip your <b>ARM</b> switch to ON and leave it there.', mode: 'Flip the <b>flight mode</b> switch (3 positions work best).', beeper: 'Flip or hold the <b>BUZZER</b> switch.', turtle: 'Flip the <b>TURTLE</b> switch to ON and leave it there.', rth: 'Flip the <b>RETURN TO HOME</b> switch to ON and leave it there.' };
    let learn = null, queue = [], shown = null, note = '', last = performance.now();
    const start = (id) => { learn = { id, t: 0, fn: inp.learner(id) }; note = ''; draw(); };
    const nextStep = () => { const id = queue.shift(); if (id) start(id); else { learn = null; draw(); } };
    const draw = () => {
      const pad = inp.activePad();
      shown = pad?.id ?? null;
      if (!pad) { learn = null; queue = []; host.innerHTML = `<p class="muted">${IS_SAFARI ? SAFARI_NOTE : 'No controller detected. Move a stick or press a button on it with this window in front.'}</p>`; return; }
      const m = inp.mappingFor(pad), radio = m.kind === 'radio';
      const row = (id) => {
        const s = inp.sourceOf(pad, m, id);
        return `<div class="bindrow ${learn?.id === id ? 'learn' : ''}" data-row="${id}"><span>${names[id]}</span><em data-live="${id}">${s ? s.text : 'Not assigned'}</em>
          <button class="ghost sm" data-learn="${id}">${learn?.id === id ? 'Cancel' : s ? 'Change' : 'Assign'}</button>
          ${s?.sw ? `<button class="ghost sm" data-inv="${id}" title="Swap ON and OFF">⇅</button>` : '<i></i>'}${s ? `<button class="ghost sm" data-del="${id}" title="Remove">✕</button>` : '<i></i>'}</div>
          ${id === 'mode' && m.modeAxis >= 0 ? `<div class="modepos">${['Down', 'Middle', 'Up'].map((n, i) => `<label data-pos="${i}">${n}<select data-mo="${i}">${MODES.map((x, k) => `<option value="${k}" ${m.modeOrder[i] === k ? 'selected' : ''}>${x}</option>`).join('')}</select></label>`).join('')}</div>` : ''}`;
      };
      host.innerHTML = `
        ${learn ? `<div class="learnbox"><p>${ASK[learn.id] || `Move the switch or press the button for <b>${names[learn.id]}</b>.`}</p>
          <p class="muted" data-k="wait" hidden>Nothing is moving. ${radio ? 'The radio only sends switches that have a channel: on the radio open <b>Model › Mixes</b> and add a line on CH5, CH6, CH7… with the switch (SA, SB, SC…) as its source.' : 'Press a button or a trigger on the gamepad.'}</p>
          <div class="btnrow">${queue.length || learn.wiz ? '<button class="ghost sm" data-k="skip">Skip this one</button>' : ''}<button class="ghost sm" data-k="stop">${learn.wiz ? 'Stop' : 'Cancel'}</button></div></div>`
          : `<div class="btnrow"><button data-k="wiz">Set up step by step</button></div>`}
        ${note ? `<p class="bindnote">${note}</p>` : ''}
        ${MAIN.map(row).join('')}<div class="lbl">More actions</div>${ids.slice(MAIN.length).map(row).join('')}
        <p class="muted">Saved for ${esc(pad.id.slice(0, 48))}. The text turns green while a switch is ON.</p>`;
      const on = (sel, fn) => host.querySelectorAll(sel).forEach((b) => (b.onclick = () => fn(b)));
      on('[data-k=wiz]', () => { queue = MAIN.slice(); wizard(); });
      on('[data-k=skip]', () => wizard());
      on('[data-k=stop]', () => { queue = []; learn = null; draw(); });
      on('[data-learn]', (b) => { queue = []; if (learn?.id === b.dataset.learn) { learn = null; draw(); } else start(b.dataset.learn); });
      on('[data-inv]', (b) => { const c = m.switches[b.dataset.inv]; c.invert = !c.invert; inp.save(); inp.resync(); });
      on('[data-del]', (b) => { inp.clearBind(m, b.dataset.del); inp.save(); inp.resync(); note = ''; draw(); });
      host.querySelectorAll('[data-mo]').forEach((x) => (x.onchange = () => { m.modeOrder[+x.dataset.mo] = +x.value; inp.save(); inp.resync(); }));
    };
    const wizard = () => { nextStep(); if (learn) { learn.wiz = true; draw(); } };
    const tick = (now) => {
      if (!host.isConnected) return;
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      const pad = inp.activePad();
      if ((pad?.id ?? null) !== shown) draw();
      if (pad) {
        const m = inp.mappingFor(pad);
        if (learn) {
          learn.t += dt;
          const src = learn.fn(dt);
          if (src) {
            const { id, wiz } = learn, old = inp.assign(m, id, src);
            note = `${names[id]} is now on ${inp.sourceOf(pad, m, id).text}.${old ? ` ${names[old]} was there and is now unassigned.` : ''}`;
            const keep = note;
            learn = null;
            if (wiz) { wizard(); note = keep; }
            draw();
          } else if (learn.t > 5) host.querySelector('[data-k=wait]')?.removeAttribute('hidden');
        }
        for (const id of ids) {
          const e = host.querySelector(`[data-live="${id}"]`), s = inp.sourceOf(pad, m, id);
          if (e) e.className = s?.on || s?.slot !== undefined ? 'on' : '';
          if (s?.slot !== undefined) host.querySelectorAll('[data-pos]').forEach((l) => l.classList.toggle('on', +l.dataset.pos === s.slot));
        }
      }
      requestAnimationFrame(tick);
    };
    draw();
    requestAnimationFrame(tick);
  }

  calibrate(pad) {
    const inp = this.app.input;
    const m = inp.mappingFor(pad);
    const steps = [
      { id: 'rest', text: 'Center the sticks and put the <b>throttle at minimum</b>.' },
      { id: 'throttle', text: 'Move <b>only THROTTLE</b> fully down and up a few times, then leave it <b>UP</b>.' },
      { id: 'yaw', text: 'Move <b>only YAW</b> side to side, then leave it <b>RIGHT</b>.' },
      { id: 'pitch', text: 'Move <b>only PITCH</b> up and down, then leave it <b>UP</b> (forward).' },
      { id: 'roll', text: 'Move <b>only ROLL</b> side to side, then leave it <b>RIGHT</b>.' },
    ];
    let si = 0;
    const rest = [];
    const used = new Set();
    let mins = [], maxs = [];
    const ov = document.createElement('div');
    ov.className = 'modal';
    document.body.appendChild(ov);
    const pads = () => inp.pads().find((p) => p.id === pad.id) || pad;
    const render = () => {
      const s = steps[si];
      ov.innerHTML = `<div class="mbox"><h2>Calibration ${si + 1}/${steps.length}</h2><p>${s.text}</p>
        <div class="raw">${pads().axes.map((_, i) => `<div class="bar"><span>E${i}</span><i><b data-ax="${i}"></b></i></div>`).join('')}</div>
        <div class="btnrow"><button class="ghost" data-k="x">Cancel</button><button data-k="n">Next ›</button></div></div>`;
      const p = pads();
      mins = p.axes.map((v) => v); maxs = p.axes.map((v) => v);
      ov.querySelector('[data-k=x]').onclick = close;
      ov.querySelector('[data-k=n]').onclick = next;
    };
    let raf = 0;
    const loop = () => {
      const p = pads();
      p.axes.forEach((v, i) => {
        mins[i] = Math.min(mins[i], v); maxs[i] = Math.max(maxs[i], v);
        const b = ov.querySelector(`[data-ax="${i}"]`);
        if (b) { b.style.left = (v < 0 ? 50 + v * 50 : 50) + '%'; b.style.width = Math.abs(v) * 50 + '%'; }
      });
      raf = requestAnimationFrame(loop);
    };
    const close = () => { cancelAnimationFrame(raf); ov.remove(); };
    const next = () => {
      const s = steps[si], p = pads();
      if (s.id === 'rest') { p.axes.forEach((v, i) => (rest[i] = v)); }
      else {
        let best = -1, range = 0.3;
        maxs.forEach((mx, i) => { if (used.has(i)) return; const r = mx - mins[i]; if (r > range) { range = r; best = i; } });
        if (best < 0) { alert('Not enough movement detected. Repeat this step.'); render(); return; }
        used.add(best);
        const cur = p.axes[best];
        const a = { axis: best, min: mins[best], max: maxs[best], center: s.id === 'throttle' ? (mins[best] + maxs[best]) / 2 : rest[best], invert: false };
        if (s.id === 'throttle') a.invert = Math.abs(cur - a.min) < Math.abs(cur - a.max);
        else a.invert = cur < a.center;
        m.axes[s.id] = a;
      }
      si++;
      if (si >= steps.length) {
        m.calibrated = true;
        m.kind = m.kind || 'radio';
        for (const id of Object.keys(m.switches)) if (inp.isStick(m, m.switches[id].axis)) inp.clearBind(m, id); // a stick is not a switch
        if (inp.isStick(m, m.modeAxis)) m.modeAxis = -1;
        inp.save();
        close();
        this.controller();
        return;
      }
      render();
    };
    render();
    loop();
  }

  // ---------------- settings ----------------
  settings() {
    const app = this.app, s = app.settings;
    this.screen = 'settings';
    app.mode = 'menu';
    const el = this.set(`
      <header><button class="back">‹ Back</button><h1>Settings</h1></header>
      <div class="ctlgrid">
        ${GROUPS.map((g) => `<div class="panel"><h3>${g.name}</h3>${settingRows(SETTINGS.filter((d) => d.g === g.id), s)}</div>`).join('')}
        <div class="panel"><h3>Reset</h3><p class="muted">Everything on this page can also be changed while flying, from the pause menu (Esc), and you see the result at once.</p>
          <div class="btnrow"><button class="ghost" data-k="defaults">Restore default settings</button></div></div>
      </div>`, 'settings');
    $(el, '.back').onclick = () => this.menu();
    bindSettingRows(el, SETTINGS, (k, v) => app.setSetting(k, v));
    $(el, '[data-k=defaults]').onclick = () => {
      if (!confirm('Restore every setting on this page to its default?')) return;
      for (const d of SETTINGS) app.setSetting(d.k, d.def);
      this.settings();
    };
  }

  // ---------------- pilot profile ----------------
  pilot() {
    const app = this.app, P = app.profile, d = P.d;
    this.screen = 'pilot';
    app.mode = 'menu';
    const kmh = app.settings.units === 'mph';
    const sp = (v) => kmh ? `${Math.round(v / 1.609)} mph` : `${Math.round(v)} km/h`;
    const hm = (t) => { const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = Math.floor(t % 60); return h ? `${h} h ${m} min` : `${m} min ${s} s`; };
    const got = ACHIEVEMENTS.filter((a) => P.has(a.id)).length;
    const laps = [];
    for (const m of MAPS) for (const c of m.circuits || []) {
      const r = app.records[m.id]?.[c.id];
      if (r?.bestLap) laps.push({ map: m.name, c: c.name, lap: r.bestLap, total: r.bestTotal, ghost: ghostInfo(m.id, c.id) });
    }
    const el = this.set(`
      <header><button class="back">‹ Back</button><h1>Pilot</h1></header>
      <div class="pilot">
        <div class="panel"><h3>Career</h3><div class="pstats">
          ${[['Flight time', hm(d.flightTime)], ['Distance', `${(d.distance / 1000).toFixed(2)} km`], ['Top speed', sp(d.topSpeed)], ['Highest climb', `${Math.round(d.maxAlt)} m`],
            ['Laps', d.laps], ['Circuits finished', d.races], ['Crashes', d.crashes], ['Flights', d.sessions], ['Maps flown', `${d.maps.length} / ${MAPS.length}`], ['Achievements', `${got} / ${ACHIEVEMENTS.length}`]]
            .map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}
        </div></div>
        <div class="panel"><h3>Achievements · ${got}/${ACHIEVEMENTS.length}</h3><div class="ach">
          ${ACHIEVEMENTS.map((a) => `<div class="a ${P.has(a.id) ? 'on' : ''}" title="${esc(a.desc)}"><i>${a.icon}</i><div><b>${esc(a.name)}</b><span>${esc(a.desc)}</span></div></div>`).join('')}
        </div></div>
        <div class="panel"><h3>Best laps</h3>
          ${laps.length ? `<table class="laps"><tr><th>Map</th><th>Circuit</th><th>Best lap</th><th>Best total</th><th>Ghost</th></tr>${laps.map((l) => `<tr><td>${esc(l.map)}</td><td>${esc(l.c)}</td><td>${fmtTime(l.lap)}</td><td>${fmtTime(l.total)}</td><td>${l.ghost ? `👻 ${fmtTime(l.ghost.t)}` : '—'}</td></tr>`).join('')}</table>` : '<p class="muted">No timed laps yet — fly through a start ring or land on a start pad.</p>'}
          <div class="btnrow"><button class="ghost" data-k="ghosts">Delete ghosts</button><button class="ghost" data-k="reset">Reset career</button></div>
        </div>
      </div>`, 'settings');
    $(el, '.back').onclick = () => this.menu();
    $(el, '[data-k=ghosts]').onclick = () => { if (confirm('Delete every saved ghost lap? This cannot be undone.')) { clearGhosts(); this.pilot(); } };
    $(el, '[data-k=reset]').onclick = () => { if (confirm('Reset career stats and achievements? This cannot be undone.')) { P.reset(); this.pilot(); } };
  }

  // ---------------- overlays ----------------
  loading(msg) {
    this.screen = 'loading';
    let el = $(this.root, '.loading');
    if (!el) el = this.set('<div class="loading"><div class="spinner"></div><div class="lmsg"></div></div>', 'loadingscreen');
    $(this.root, '.lmsg').textContent = msg;
  }

  flightHud() { this.set('', 'inflight'); this.screen = 'flight'; }

  pause(on, tab) {
    const app = this.app, f = app.flight;
    if (!on) { this.overlay?.remove(); this.overlay = null; return; }
    this.overlay?.remove();
    tab = tab || this.pauseTab || 'flight';
    this.pauseTab = tab;
    const ov = (this.overlay = document.createElement('div'));
    ov.className = 'modal pause side';
    const tabs = [{ id: 'flight', name: 'Flight' }, { id: 'controls', name: 'Controls' }, ...GROUPS];
    const defs = SETTINGS.filter((d) => d.live && d.g === tab);
    const body = tab === 'flight' ? `
      <div class="lbl">Drone</div>
      <div class="dpick">${app.drones.map((d, i) => `<button data-d="${i}" class="${i === f.droneIndex ? 'on' : ''}"><img src="${app.thumbs[i] || ''}"><span>${esc(d.name)}</span></button>`).join('')}</div>
      <div class="lbl">Flight mode · Camera</div>
      <div class="seg" data-k="mode">${MODES.map((m) => `<button data-v="${m}" class="${m === f.mode ? 'on' : ''}">${m}</button>`).join('')}</div>
      <div class="seg" data-k="view">${[['fpv', 'FPV'], ['chase', '3rd person'], ['los', 'Pilot']].map(([v, n]) => `<button data-v="${v}" class="${v === f.view ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="vbtns"><button data-a="resume">Resume</button>
        ${f.missions ? `${f.missions.active ? '<button data-a="mrestart">Restart mission</button>' : ''}<button class="ghost" data-a="board">Mission board</button>` : f.circuit ? `<button data-a="reset">Restart ${esc(f.circuit.c.name)}</button><button class="ghost" data-a="leave">Leave circuit (freestyle)</button>` : '<button data-a="reset">Back to spawn</button>'}
        <button class="ghost" data-a="replay">Watch replay (last ${app.settings.replayLen || 20} s)</button>
        <button class="ghost" data-a="exit">Exit to menu</button></div>`
      : tab === 'controls' ? '<div data-k="binds"></div><div class="vbtns"><button data-a="resume">Resume</button></div>'
      : `${tab === 'camera' ? `<div class="lbl">Preview with camera</div><div class="seg" data-k="view">${[['fpv', 'FPV'], ['chase', '3rd person'], ['los', 'Pilot']].map(([v, n]) => `<button data-v="${v}" class="${v === f.view ? 'on' : ''}">${n}</button>`).join('')}</div>` : ''}
        ${settingRows(defs, app.settings)}
        <p class="muted live">Changes apply right away — look at the screen behind this panel.</p>
        <div class="vbtns"><button data-a="resume">Resume</button><button class="ghost" data-a="defaults">Restore defaults for ${esc(GROUPS.find((g) => g.id === tab).name)}</button></div>`;
    ov.innerHTML = `<div class="mbox"><h2>Paused</h2>
      <div class="ptabs">${tabs.map((t) => `<button data-tab="${t.id}" class="${t.id === tab ? 'on' : ''}">${t.name}</button>`).join('')}</div>
      <div class="pbody">${body}</div></div>`;
    document.body.appendChild(ov);
    ov.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => this.pause(true, b.dataset.tab)));
    ov.querySelectorAll('[data-d]').forEach((b) => (b.onclick = () => {
      f.setDrone(+b.dataset.d);
      ov.querySelectorAll('[data-d]').forEach((x) => x.classList.toggle('on', x === b));
    }));
    if (ov.querySelector('.seg[data-k=mode]')) segs(ov, 'mode', (v) => f.setMode(v));
    if (ov.querySelector('.seg[data-k=view]')) segs(ov, 'view', (v) => { f.view = v; app.renderer.resetHistory(); });
    if (tab === 'controls') this.bindPanel(ov.querySelector('[data-k=binds]'));
    bindSettingRows(ov, defs, (k, v) => app.setSetting(k, v));
    ov.querySelector('[data-a=resume]').onclick = () => f.togglePause();
    ov.querySelector('[data-a=defaults]')?.addEventListener('click', () => { for (const d of defs) app.setSetting(d.k, d.def); this.pause(true, tab); });
    ov.querySelector('[data-a=reset]')?.addEventListener('click', () => { f.togglePause(); f.reset(); });
    ov.querySelector('[data-a=mrestart]')?.addEventListener('click', () => { f.togglePause(); f.missions.restart(); });
    ov.querySelector('[data-a=board]')?.addEventListener('click', () => { this.pause(false); f.paused = true; this.missionBoard(); });
    ov.querySelector('[data-a=leave]')?.addEventListener('click', () => { f.togglePause(); f.leaveCircuit(); });
    ov.querySelector('[data-a=replay]')?.addEventListener('click', () => { f.togglePause(); f.startReplay(); });
    ov.querySelector('[data-a=exit]')?.addEventListener('click', () => { this.pause(false); app.exitFlight(); });
  }
  // ---------------- missions ----------------
  missionBoard() {
    const app = this.app, f = app.flight, M = f.missions, def = f.map.def;
    const rec = missionRecords()[def.id] || {};
    this.overlay?.remove();
    const ov = (this.overlay = document.createElement('div'));
    ov.className = 'modal';
    const stars = (n) => `<span class="stars">${[1, 2, 3].map((k) => `<i class="${k <= (n || 0) ? 'on' : ''}">★</i>`).join('')}</span>`;
    ov.innerHTML = `<div class="mbox board"><small class="kicker">${def.military === 'kamikaze' ? def.hunt ? 'HUNT · PRESS I FOR NIGHT VISION AND THERMAL' : 'ONE-WAY STRIKE TRAINING' : 'DROP & MISSILE TRAINING'}</small><h2>${esc(def.name)}</h2>
      <div class="mlist">${M.defs.map((d, i) => `<button class="mrow" data-m="${i}"><div><b>${i + 1}. ${esc(d.name)}</b>${stars(rec[d.id]?.stars)}<p>${esc(d.brief)}</p>
        <small>${d.kind === 'kamikaze' ? `${d.drones ?? 3} drones` : [d.payload?.bombs ? `${d.payload.bombs} bombs/sortie` : '', d.payload?.missiles ? `${d.payload.missiles} missiles/sortie` : ''].filter(Boolean).join(' · ')}${d.time ? ` · ${Math.round(d.time / 60)} min` : ''} · par ${fmtTime(d.par || 120).replace(/\.\d+$/, '')}${rec[d.id]?.score ? ` · best ${rec[d.id].score.toLocaleString('en-US')} pts` : ''}</small></div></button>`).join('')}</div>
      <div class="vbtns row"><button class="ghost" data-a="free">Free flight (practice ordnance)</button><button class="ghost" data-a="exit">Exit to menu</button></div></div>`;
    document.body.appendChild(ov);
    const close = () => { ov.remove(); this.overlay = null; f.paused = false; app.input.takeEvents(); };
    ov.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { close(); M.start(+b.dataset.m); }));
    ov.querySelector('[data-a=free]').onclick = () => { close(); M.freeFlight(); };
    ov.querySelector('[data-a=exit]').onclick = () => { ov.remove(); this.overlay = null; app.exitFlight(); };
  }

  missionResults(M, a) {
    const app = this.app, f = app.flight;
    this.overlay?.remove();
    const ov = (this.overlay = document.createElement('div'));
    ov.className = 'modal';
    const ok = a.state === 'won';
    const next = M.defs[a.i + 1];
    ov.innerHTML = `<div class="mbox results mres ${ok ? 'won' : 'lost'}"><small class="kicker">${esc(a.d.name)}</small><h2>${ok ? 'Mission complete' : 'Mission failed'}</h2>
      ${ok ? `<div class="bigstars">${[1, 2, 3].map((k) => `<i class="${k <= a.stars ? 'on' : ''}">★</i>`).join('')}</div>` : `<div class="muted fail">${esc(a.reason || '')}</div>`}
      <div class="bigtime">${a.score.toLocaleString('en-US')} <small>PTS</small></div>
      <div class="mstats">
        <div><span>Targets</span><b>${a.kills}/${a.need}</b></div>
        <div><span>Time</span><b>${fmtTime(a.t)}</b></div>
        <div><span>Drones lost</span><b>${a.used}/${a.drones}</b></div>
        ${a.d.kind === 'kamikaze' ? '' : `<div><span>Ordnance used</span><b>${a.shots}</b></div>`}
        ${ok ? `<div><span>Time bonus</span><b>+${a.bonus.time}</b></div><div><span>Spare bonus</span><b>+${a.bonus.spare}</b></div>` : ''}
      </div>
      ${ok ? `<div class="muted">★ complete · ★ under par ${fmtTime(a.d.par || 120)} · ★ ${a.d.kind === 'kamikaze' ? 'one drone per target' : 'efficient ordnance use'}${a.record ? ' · <b class="ok">New best score!</b>' : ''}</div>` : ''}
      <div class="vbtns">${ok && next ? '<button data-a="next">Next mission</button>' : ''}<button data-a="again" class="${ok && next ? 'ghost' : ''}">Retry mission</button><button class="ghost" data-a="board">Mission board</button><button class="ghost" data-a="exit">Menu</button></div></div>`;
    document.body.appendChild(ov);
    const close = () => { ov.remove(); this.overlay = null; f.paused = false; app.input.takeEvents(); };
    ov.querySelector('[data-a=next]')?.addEventListener('click', () => { close(); M.start(a.i + 1); });
    ov.querySelector('[data-a=again]').onclick = () => { close(); M.start(a.i); };
    ov.querySelector('[data-a=board]').onclick = () => { ov.remove(); this.overlay = null; M.clear(); this.missionBoard(); };
    ov.querySelector('[data-a=exit]').onclick = () => { ov.remove(); this.overlay = null; app.exitFlight(); };
  }

  results(c, r, isRecord) {
    const app = this.app, f = app.flight;
    const ov = (this.overlay = document.createElement('div'));
    ov.className = 'modal';
    const best = Math.min(...r.lapTimes);
    ov.innerHTML = `<div class="mbox results"><h2>${esc(c.name)} complete!</h2>
      <div class="bigtime">${fmtTime(r.total)}</div>
      <div class="muted">Best lap ${fmtTime(best)}${isRecord ? ' · <b class="ok">New record!</b>' : ''}</div>
      <ol>${r.lapTimes.map((t) => `<li class="${t === best ? 'best' : ''}">${fmtTime(t)}</li>`).join('')}</ol>
      <div class="vbtns"><button data-a="again">Retry circuit</button><button class="ghost" data-a="free">Keep flying (freestyle)</button><button class="ghost" data-a="exit">Menu</button></div></div>`;
    document.body.appendChild(ov);
    const close = () => { ov.remove(); this.overlay = null; f.paused = false; };
    ov.querySelector('[data-a=again]').onclick = () => { close(); f.restartCircuit(); };
    ov.querySelector('[data-a=free]').onclick = () => { close(); f.leaveCircuit(); };
    ov.querySelector('[data-a=exit]').onclick = () => { ov.remove(); this.overlay = null; app.exitFlight(); };
  }
}

// ---------- controller troubleshooting ----------
function padHelp(closable = true) {
  return `${closable ? '<button class="ghost sm close" data-k="close">✕</button>' : ''}
    <h3>Controller not detected?</h3>
    ${IS_SAFARI ? `<div class="safari-note">${SAFARI_NOTE}</div>` : ''}
    <ol>
      <li><b>Wake it up:</b> with this window in front, move a stick or press a button. Browsers hide controllers from a page until it receives input from one.</li>
      <li><b>Keep the window in front:</b> controller input only goes to the focused window. Click on the page if you switched apps.</li>
      <li><b>Radio in joystick mode</b> (RadioMaster, TBS, Jumper… on EdgeTX/OpenTX): unplug and plug the USB cable again and choose <i>USB Joystick (HID)</i>, not <i>USB Storage</i> or <i>Serial</i>. To skip the question, set <i>Radio setup → USB mode</i> to <i>Joystick</i>.</li>
      <li><b>Use a data cable</b> plugged straight into the computer; some cables only charge. A radio in joystick mode appears in the system as <i>… Joystick</i>.</li>
      <li><b>Browser:</b> Chrome, Edge and Firefox work with radios. Safari only sees console gamepads (Xbox, PlayStation), not radios.</li>
      <li><b>Bluetooth gamepads:</b> pair them in the system settings first, then press a button.</li>
    </ol>
    <p class="muted">When it shows up, open <b>Controller</b> and run <b>Calibrate</b> for the sticks, then <b>Set up step by step</b> for the switches.</p>`;
}

// ---------- small widgets ----------
function chName(c) { return { throttle: 'Throttle', yaw: 'Yaw', pitch: 'Pitch', roll: 'Roll' }[c]; }

function fmtNum(v, step) {
  const d = step >= 1 ? 0 : step >= 0.1 ? 1 : 2;
  return (+v).toFixed(d);
}

function slider(key, label, value, min, max, step, unit = '', lim = null) {
  const pct = ((value - min) / (max - min)) * 100;
  const warn = lim && (value < lim[2] || value > lim[3]);
  const rl = lim ? `style="--a:${((lim[2] - min) / (max - min)) * 100}%;--b:${((lim[3] - min) / (max - min)) * 100}%"` : '';
  return `<div class="srow ${warn ? 'warn' : ''}" data-lim='${lim ? JSON.stringify(lim) : ''}'><span>${label}</span>
    <div class="sl ${lim ? 'lim' : ''}" ${rl}><input type="range" data-s="${key}" min="${min}" max="${max}" step="${step}" value="${value}" style="--p:${pct}%"></div>
    <b data-sv="${key}">${fmtNum(value, step)}${unit}</b></div>`;
}

function bindSliders(root, cb) {
  root.querySelectorAll('input[type=range][data-s]').forEach((inp) => {
    inp.oninput = () => {
      const v = +inp.value, min = +inp.min, max = +inp.max, step = +inp.step;
      inp.style.setProperty('--p', ((v - min) / (max - min)) * 100 + '%');
      const lab = root.querySelector(`[data-sv="${inp.dataset.s}"]`);
      const unit = lab.textContent.replace(/^[-\d.]+/, '');
      lab.textContent = fmtNum(v, step) + unit;
      const row = inp.closest('.srow');
      const lim = row.dataset.lim ? JSON.parse(row.dataset.lim) : null;
      if (lim) row.classList.toggle('warn', v < lim[2] || v > lim[3]);
      cb(inp.dataset.s, v);
    };
  });
}

function choice(key, label, list, value) {
  const i = Math.max(0, list.findIndex((x) => String(x.id) === String(value)));
  return `<div class="srow choice" data-ch="${key}" data-list='${JSON.stringify(list.map((x) => [x.id, x.name]))}' data-i="${i}">
    <span>${label}</span><div class="pval"><button data-d="-1">‹</button><span>${list[i].name}</span><button data-d="1">›</button></div></div>`;
}

function settingRows(defs, s) {
  return defs.map((d) => {
    const v = s[d.k] ?? d.def;
    const row = d.type === 'slider' ? slider(d.k, d.label, v, d.min, d.max, d.step, d.unit || '') : choice(d.k, d.label, choiceList(d), v);
    return row + (d.note ? `<p class="muted snote">${d.note}</p>` : '');
  }).join('');
}

function bindSettingRows(root, defs, cb) {
  bindSliders(root, cb);
  bindChoices(root, (k, v) => {
    const d = defs.find((x) => x.k === k);
    const item = d && choiceList(d).find((x) => String(x.id) === v);
    cb(k, item ? item.id : v);
  });
}

function bindChoices(root, cb) {
  root.querySelectorAll('.choice').forEach((row) => {
    const list = JSON.parse(row.dataset.list);
    row.querySelectorAll('button').forEach((b) => (b.onclick = () => {
      let i = (+row.dataset.i + +b.dataset.d + list.length) % list.length;
      row.dataset.i = i;
      row.querySelector('.pval span').textContent = list[i][1];
      cb(row.dataset.ch, String(list[i][0]));
    }));
  });
}

function segs(root, key, cb) {
  const s = root.querySelector(`.seg[data-k=${key}]`);
  s.querySelectorAll('button').forEach((b) => (b.onclick = () => {
    s.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    cb(b.dataset.v);
  }));
}

function renderStats(el, cfg) {
  const st = stats(getAdv(cfg));
  const bar = (label, v, max, txt) => `<div class="stat"><span>${label}</span><i><b style="width:${Math.min(100, (v / max) * 100)}%"></b></i><em>${txt}</em></div>`;
  el.innerHTML = [
    bar('Top speed', st.topSpeed, 260, `${st.topSpeed} km/h`),
    bar('Weight', st.weight, 1200, `${st.weight} g`),
    bar('Thrust', st.thrustKg, 12, `${st.thrustKg.toFixed(2)} kg`),
    bar('Thrust/weight', st.twr, 20, `${st.twr.toFixed(1)} : 1`),
    bar('Aerodynamics', st.aero, 2, st.aero.toFixed(2)),
  ].join('');
}

void PRESETS;
