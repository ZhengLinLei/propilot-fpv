// Gamepad / RC transmitter (USB joystick) + keyboard input with per-device calibration.

const STORE = 'propilot.input.v1';
export const ACTIONS = [
  { id: 'reset', name: 'Reset' },
  { id: 'mode', name: 'Cycle flight mode' },
  { id: 'camera', name: 'Cycle camera' },
  { id: 'pause', name: 'Pause' },
  { id: 'drone', name: 'Next drone' },
  { id: 'arm', name: 'Arm / disarm (toggle)' },
  { id: 'beeper', name: 'Beeper (hold)' },
  { id: 'turtle', name: 'Turtle mode (toggle)' },
  { id: 'drop', name: 'Drop bomb (missions)' },
  { id: 'fire', name: 'Fire missile / detonate (missions)' },
  { id: 'replay', name: 'Instant replay (last 20 s)' },
  { id: 'shot', name: 'Screenshot' },
];
// Radio switches on an axis (AUX channels). ON when the value is above +0.3 (or below -0.3 when inverted).
export const SWITCHES = [
  { id: 'arm', name: 'ARM switch' },
  { id: 'beeper', name: 'BEEPER switch' },
  { id: 'turtle', name: 'TURTLE switch (flip over after crash)' },
  { id: 'drop', name: 'DROP switch (momentary)' },
  { id: 'fire', name: 'FIRE switch (momentary)' },
];
const defSwitches = () => ({ arm: { axis: -1, invert: false }, beeper: { axis: -1, invert: false }, turtle: { axis: -1, invert: false }, drop: { axis: -1, invert: false }, fire: { axis: -1, invert: false } });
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
      buttons: { reset: 0, mode: 3, camera: 1, pause: 9, drone: 2, arm: 5, beeper: 4, turtle: 8, drop: 6, fire: 7, replay: -1, shot: -1 },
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
    buttons: { reset: 0, mode: 1, camera: 2, pause: 3, drone: -1, arm: -1, beeper: -1, turtle: -1, drop: -1, fire: -1, replay: -1, shot: -1 },
    switches: { ...defSwitches(), arm: { axis: 4, invert: false } },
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
    for (const k of Object.keys(d.switches)) if (!m.switches[k]) m.switches[k] = d.switches[k];
    return m;
  }
  resetMapping(pad) { this.store[pad.id] = defaultMapping(pad); this.save(); }

  keyEvent(code) {
    const map = { KeyR: 'reset', KeyM: 'mode', KeyC: 'camera', Escape: 'pause', KeyP: 'pause', KeyV: 'drone', KeyE: 'arm', KeyF: 'turtle', KeyG: 'drop', KeyT: 'fire', Enter: 'fire', KeyY: 'replay', KeyK: 'shot', KeyH: 'help', KeyN: 'minimap' };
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
      for (const [act, idx] of Object.entries(m.buttons)) {
        if (idx == null || idx < 0) continue;
        if (act === 'beeper') { beepBtn = !!b[idx]; continue; }
        if (b[idx] && !this.prevButtons[idx]) this.events.push(act);
      }
      this.prevButtons = b;
      // AUX switches on axes
      const swOn = (id) => { const c = m.switches?.[id]; if (!c || c.axis < 0 || pad.axes[c.axis] === undefined) return null; const v = pad.axes[c.axis]; return c.invert ? v < -0.3 : v > 0.3; };
      const armSw = swOn('arm');
      this.armBySwitch = armSw !== null;
      if (armSw !== null && armSw !== this.sw.arm) { this.sw.arm = armSw; this.events.push(armSw ? 'arm:on' : 'arm:off'); }
      const turtleSw = swOn('turtle');
      if (turtleSw !== null && turtleSw !== this.sw.turtle) { this.sw.turtle = turtleSw; this.events.push(turtleSw ? 'turtle:on' : 'turtle:off'); }
      for (const id of ['drop', 'fire']) { const v = swOn(id); if (v && !this.sw[id]) this.events.push(id); this.sw[id] = !!v; }
      this.sw.beeper = beepBtn || !!swOn('beeper') || this.keys.has('KeyB');
      // 3-position switch on an axis selects mode directly
      if (m.modeAxis >= 0) {
        const v = pad.axes[m.modeAxis] ?? 0;
        const slot = v < -0.33 ? 0 : v > 0.33 ? 2 : 1;
        if (slot !== this.prevModeSlot) { this.events.push('mode:' + slot); this.prevModeSlot = slot; }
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

  takeEvents() { const e = this.events; this.events = []; return e; }
}
