// Gamepad / RC transmitter (USB joystick) + keyboard input with per-device calibration.

const STORE = 'propilot.input.v1';
export const ACTIONS = [
  { id: 'reset', name: 'Reset' },
  { id: 'mode', name: 'Cycle flight mode' },
  { id: 'camera', name: 'Cycle camera' },
  { id: 'pause', name: 'Pause' },
  { id: 'drone', name: 'Next drone' },
  { id: 'arm', name: 'Arm / disarm' },
  { id: 'beeper', name: 'Beeper (buzzer)' },
  { id: 'turtle', name: 'Turtle mode' },
  { id: 'rth', name: 'Return to home' },
  { id: 'drop', name: 'Drop bomb (missions)' },
  { id: 'fire', name: 'Fire missile / detonate (missions)' },
  { id: 'replay', name: 'Instant replay (last 20 s)' },
  { id: 'shot', name: 'Screenshot' },
  { id: 'vision', name: 'Camera: day / night vision / thermal' },
];
// Every action can sit on a gamepad button (m.buttons, one press = one event) or on a radio switch (m.switches).
// A switch is an axis (ON above +0.3, or below -0.3 when inverted) or a joystick button that stays pressed (btn).
export const STATES = ['arm', 'beeper', 'turtle', 'rth']; // these follow the switch position; the rest fire once when it turns ON
const noSwitch = () => ({ axis: -1, btn: -1, invert: false });
const defSwitches = () => Object.fromEntries(ACTIONS.map((a) => [a.id, noSwitch()]));
export const CHANNELS = ['throttle', 'yaw', 'pitch', 'roll'];

function defaultMapping(pad) {
  if (pad && pad.mapping === 'standard') {
    // Mode 2 gamepad: left stick throttle/yaw, right stick pitch/roll
    return {
      kind: 'gamepad',
      axes: {
        throttle: { axis: 1, invert: true, min: -1, max: 1, center: 0 },
        yaw: { axis: 0, invert: false, min: -1, max: 1, center: 0 },
        pitch: { axis: 3, invert: true, min: -1, max: 1, center: 0 },
        roll: { axis: 2, invert: false, min: -1, max: 1, center: 0 },
      },
      buttons: { reset: 0, mode: 3, camera: 1, pause: 9, drone: 2, arm: 5, beeper: 4, turtle: 8, drop: 6, fire: 7, replay: -1, shot: -1, vision: 12, rth: 13 },
      switches: defSwitches(),
      modeAxis: -1, deadband: 0.03, calibrated: false,
    };
  }
  // RC transmitter in USB joystick mode (EdgeTX/OpenTX default AETR)
  return {
    kind: 'radio',
    axes: {
      roll: { axis: 0, invert: false, min: -1, max: 1, center: 0 },
      pitch: { axis: 1, invert: false, min: -1, max: 1, center: 0 },
      throttle: { axis: 2, invert: false, min: -1, max: 1, center: 0 },
      yaw: { axis: 3, invert: false, min: -1, max: 1, center: 0 },
    },
    buttons: { reset: 0, mode: 1, camera: 2, pause: 3, drone: -1, arm: -1, beeper: -1, turtle: -1, drop: -1, fire: -1, replay: -1, shot: -1, vision: -1, rth: -1 },
    switches: { ...defSwitches(), arm: { axis: 4, btn: -1, invert: false } },
    modeAxis: -1, deadband: 0.01, calibrated: false,
  };
}

export class Input {
  constructor() {
    this.store = JSON.parse(localStorage.getItem(STORE) || '{}');
    this.keys = new Set();
    this.state = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };
    this.kb = { throttle: 0, yaw: 0, pitch: 0, roll: 0 };
    this.events = [];
    this.prevButtons = [];
    this.prevModeSlot = null;
    this.raw = {}; // last switch positions
    this.lastAxes = null;
    this.hinted = new Set(); // unassigned switches already reported
    // switch states: arm/turtle are latched (button toggles or radio switch), beeper is momentary
    this.sw = { arm: false, beeper: false, turtle: false };
    this.armBySwitch = false;
    this.source = 'keyboard';
    this.padIndex = -1;
    this.onConnect = null;
    addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      if (!this.keys.has(e.code)) this.keyEvent(e.code);
      this.keys.add(e.code);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('gamepadconnected', (e) => { this.onConnect?.(e.gamepad, true); });
    addEventListener('gamepaddisconnected', (e) => { this.onConnect?.(e.gamepad, false); });
  }

  save() { localStorage.setItem(STORE, JSON.stringify(this.store)); }

  pads() { return Array.from(navigator.getGamepads ? navigator.getGamepads() : []).filter(Boolean); }

  activePad() {
    const pads = this.pads();
    if (!pads.length) return null;
    const pref = this.store.preferred;
    return pads.find((p) => p.id === pref) || pads[0];
  }

  mappingFor(pad) {
    if (!pad) return null;
    if (!this.store[pad.id]) this.store[pad.id] = defaultMapping(pad);
    const m = this.store[pad.id];
    // older saved mappings: add the new controls
    const d = defaultMapping(pad);
    for (const k of Object.keys(d.buttons)) if (m.buttons[k] === undefined) m.buttons[k] = d.buttons[k];
    if (!m.switches) m.switches = d.switches;
    for (const k of Object.keys(d.switches)) { if (!m.switches[k]) m.switches[k] = noSwitch(); m.switches[k].btn ??= -1; }
    m.modeOrder ??= [0, 1, 2]; // MODES index for switch down / middle / up
    return m;
  }
  resetMapping(pad) { this.store[pad.id] = defaultMapping(pad); this.save(); this.resync(); }

  // Read the switch positions afresh: the next poll takes them as they are, without firing events for them
  // (an ARM switch that is already ON must not arm the drone).
  resync() { this.raw = {}; this.prevModeSlot = null; this.lastAxes = null; this.prevButtons = null; }

  // ---------- assigning controls ----------
  isStick(m, axis) { return CHANNELS.some((c) => m.axes[c].axis === axis); }
  userOfAxis(m, axis) { return m.modeAxis === axis ? 'mode' : Object.keys(m.switches).find((k) => m.switches[k].axis === axis); }
  userOfButton(m, i) { return Object.keys(m.buttons).find((k) => m.buttons[k] === i) || Object.keys(m.switches).find((k) => m.switches[k].btn === i); }

  // where an action is: { text, on } for the menus
  sourceOf(pad, m, id) {
    if (id === 'mode' && m.modeAxis >= 0) return { text: `Axis ${m.modeAxis}`, slot: Input.slot(pad.axes[m.modeAxis] ?? 0) };
    const c = m.switches[id];
    if (c.axis >= 0 || c.btn >= 0) return { text: c.axis >= 0 ? `Axis ${c.axis}` : `Button ${c.btn}`, on: !!this.swOn(pad, m, id), sw: true };
    if (m.buttons[id] >= 0) return { text: `Button ${m.buttons[id]}`, on: !!pad.buttons[m.buttons[id]]?.pressed };
    return null;
  }
  clearBind(m, id) { m.buttons[id] = -1; m.switches[id] = noSwitch(); if (id === 'mode') m.modeAxis = -1; }

  // src: { axis | btn, invert }. A control does one thing: whatever used it before is cleared.
  assign(m, id, src) {
    const old = src.axis >= 0 ? this.userOfAxis(m, src.axis) : this.userOfButton(m, src.btn);
    if (old) this.clearBind(m, old);
    this.clearBind(m, id);
    if (id === 'mode' && src.axis >= 0) m.modeAxis = src.axis;
    else if (m.kind === 'gamepad' && src.btn >= 0) m.buttons[id] = src.btn;
    else m.switches[id] = { axis: src.axis ?? -1, btn: src.btn ?? -1, invert: !!src.invert };
    this.save(); this.resync();
    return old && old !== id ? old : null;
  }

  // Finds the switch or button the pilot moves. Call it every frame until it returns a source.
  learner(id) {
    let base = null, cand = null;
    return (dt) => {
      const pad = this.activePad();
      if (!pad) return null;
      const m = this.mappingFor(pad), ax = Array.from(pad.axes), bt = pad.buttons.map((b) => (b.pressed || b.value > 0.5 ? 1 : 0));
      if (!base || base.id !== pad.id) { base = { id: pad.id, ax, bt }; return null; }
      const moved = (c, v, from) => {
        if (!cand || cand.axis !== c.axis || cand.btn !== c.btn) cand = { ...c, from, peak: v, last: v, t: 0 };
        if (Math.abs(v - from) > Math.abs(cand.peak - from)) cand.peak = v;
      };
      ax.forEach((v, i) => { if (!this.isStick(m, i) && Math.abs(v - base.ax[i]) > 0.5) moved({ axis: i, btn: -1 }, v, base.ax[i]); });
      bt.forEach((v, i) => { if (v !== base.bt[i]) moved({ axis: -1, btn: i }, v, base.bt[i]); });
      if (!cand) return null;
      if (cand.btn >= 0 && m.kind === 'gamepad') return cand;
      if (id === 'mode' && cand.axis >= 0) return cand;
      // ON is where the switch is left, or where it went if it springs back
      const v = cand.axis >= 0 ? ax[cand.axis] : bt[cand.btn];
      cand.t = Math.abs(v - cand.last) > 0.1 ? 0 : cand.t + dt;
      cand.last = v;
      if (cand.t < 0.5) return null;
      const on = Math.abs(v - cand.from) > 0.5 ? v : cand.peak;
      if (cand.axis >= 0) return Math.abs(on) < 0.3 ? null : { axis: cand.axis, btn: -1, invert: on < 0 };
      return { axis: -1, btn: cand.btn, invert: !on };
    };
  }

  static slot(v) { return v < -0.33 ? 0 : v > 0.33 ? 2 : 1; }
  swOn(pad, m, id) {
    const c = m.switches[id];
    if (c.btn >= 0 && pad.buttons[c.btn]) return pad.buttons[c.btn].pressed !== c.invert;
    if (c.axis < 0 || pad.axes[c.axis] === undefined) return null;
    return c.invert ? pad.axes[c.axis] < -0.3 : pad.axes[c.axis] > 0.3;
  }

  keyEvent(code) {
    const map = { KeyR: 'reset', KeyM: 'mode', KeyC: 'camera', Escape: 'pause', KeyP: 'pause', KeyV: 'drone', KeyE: 'arm', KeyF: 'turtle', KeyG: 'drop', KeyT: 'fire', Enter: 'fire', KeyY: 'replay', KeyK: 'shot', KeyH: 'help', KeyN: 'minimap', KeyI: 'vision', KeyJ: 'rth' };
    if (map[code]) this.events.push(map[code]);
  }

  static norm(raw, a) {
    let v;
    if (raw >= a.center) v = (raw - a.center) / Math.max(1e-3, a.max - a.center);
    else v = (raw - a.center) / Math.max(1e-3, a.center - a.min);
    v = Math.max(-1, Math.min(1, v));
    return a.invert ? -v : v;
  }
  static normThrottle(raw, a) {
    let v = (raw - a.min) / Math.max(1e-3, a.max - a.min);
    v = Math.max(0, Math.min(1, v));
    return a.invert ? 1 - v : v;
  }

  poll(dt) {
    const pad = this.activePad();
    const s = this.state;
    if (pad) {
      const m = this.mappingFor(pad);
      this.source = m.kind;
      this.padName = pad.id;
      const ax = (c) => pad.axes[m.axes[c].axis] ?? 0;
      const db = m.deadband;
      const dz = (v) => (Math.abs(v) < db ? 0 : (v - Math.sign(v) * db) / (1 - db));
      s.throttle = Input.normThrottle(ax('throttle'), m.axes.throttle);
      s.yaw = dz(Input.norm(ax('yaw'), m.axes.yaw));
      s.pitch = dz(Input.norm(ax('pitch'), m.axes.pitch));
      s.roll = dz(Input.norm(ax('roll'), m.axes.roll));
      // buttons -> events (edge triggered)
      const b = pad.buttons.map((x) => x.pressed || x.value > 0.5);
      let beepBtn = false;
      this.prevButtons ??= b;
      for (const [act, idx] of Object.entries(m.buttons)) {
        if (idx == null || idx < 0) continue;
        if (act === 'beeper') { beepBtn = !!b[idx]; continue; }
        if (b[idx] && !this.prevButtons[idx]) this.events.push(act);
      }
      // a radio switch nobody uses yet: say so once instead of doing nothing
      if (m.kind === 'radio') {
        if (this.lastAxes) for (let i = 0; i < pad.axes.length; i++) if (Math.abs(pad.axes[i] - this.lastAxes[i]) > 0.5 && !this.isStick(m, i) && !this.userOfAxis(m, i)) this.hint('a' + i);
        for (let i = 0; i < b.length; i++) if (b[i] !== this.prevButtons[i] && !this.userOfButton(m, i)) this.hint('b' + i);
        this.lastAxes = Array.from(pad.axes);
      }
      this.prevButtons = b;
      // switches
      for (const { id } of ACTIONS) {
        const v = this.swOn(pad, m, id), was = this.raw[id];
        if (id === 'arm') this.armBySwitch = v !== null;
        if (v === null) { this.raw[id] = undefined; continue; }
        this.raw[id] = v;
        if (id === 'beeper' || v === was) continue;
        if (STATES.includes(id)) {
          if (id !== 'rth') this.sw[id] = v;
          if (was !== undefined) this.events.push(v ? id + ':on' : id + ':off');
          else if (v && id === 'arm') this.events.push('arm:hold');
          else if (v && id === 'turtle') this.events.push('turtle:on');
        } else if (v && was !== undefined) this.events.push(id);
      }
      this.sw.beeper = beepBtn || !!this.raw.beeper || this.keys.has('KeyB');
      // 3-position switch on an axis selects the mode directly
      if (m.modeAxis >= 0) {
        const slot = Input.slot(pad.axes[m.modeAxis] ?? 0);
        if (slot !== this.prevModeSlot) { this.events.push('mode:' + m.modeOrder[slot]); this.prevModeSlot = slot; }
      }
      // keyboard still overrides when pressed
      if (this.keys.size === 0) return s;
    }
    if (!pad) { this.source = 'keyboard'; this.padName = null; this.armBySwitch = false; this.sw.beeper = this.keys.has('KeyB'); }
    // keyboard: W/S throttle (held), A/D yaw, arrows pitch/roll
    const k = this.keys, kb = this.kb;
    const ramp = (cur, target, rate) => cur + Math.max(-rate * dt, Math.min(rate * dt, target - cur));
    if (k.has('KeyW')) kb.throttle = Math.min(1, kb.throttle + dt * 0.9);
    if (k.has('KeyS')) kb.throttle = Math.max(0, kb.throttle - dt * 0.9);
    if (k.has('Space')) kb.throttle = Math.min(1, kb.throttle + dt * 2.5);
    if (k.has('KeyX')) kb.throttle = 0;
    kb.yaw = ramp(kb.yaw, (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0), 5);
    kb.pitch = ramp(kb.pitch, (k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0), 5);
    kb.roll = ramp(kb.roll, (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0), 5);
    s.throttle = kb.throttle; s.yaw = kb.yaw * 0.7; s.pitch = kb.pitch * 0.6; s.roll = kb.roll * 0.6;
    return s;
  }

  hint(key) { if (!this.hinted.has(key)) { this.hinted.add(key); this.events.push('unbound'); } }

  takeEvents() { const e = this.events; this.events = []; return e; }
}
