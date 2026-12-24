// A flight session on one map. Freestyle by default; flying through a start ring or landing on a
// start pad activates that circuit (timed laps). The drone can be swapped at any time.
import * as THREE from 'three';
import { buildMap } from './world/maps.js';
import { buildDroneModel } from './drone/model.js';
import { QuadSim, MODES } from './drone/physics.js';
import { ReturnHome } from './drone/autopilot.js';
import { getAdv, physicsFromAdv, getBattery } from './drone/catalog.js';
import { Wind, Battery, WIND_NOW } from './core/weather.js';
import { windFx } from './world/vegetation.js';
import { VideoLink } from './core/video.js';
import { Tricks } from './game/tricks.js';
import { Missions } from './game/missions.js';
import { Hud } from './ui/hud.js';
import { Recorder, Replay } from './game/recorder.js';
import { Minimap } from './ui/minimap.js';
import { VISIONS, HEAT } from './core/renderer.js';

const STEP = 1 / 500;
const VIEWS = ['fpv', 'chase', 'los'];

export class Flight {
  constructor(app, { mapIndex, droneIndex, mode }) {
    this.app = app;
    this.mapIndex = mapIndex;
    this.droneIndex = droneIndex;
    this.mode = mode;
    this.view = app.settings.defaultView || 'fpv';
    this.state = 'loading';
    this.paused = false;
    this.acc = 0;
    this.t = 0;
    this.circuit = null; // { c, race }
    this.landT = 0;
    this.losPos = new THREE.Vector3();
    this.vision = 'off'; // 'off' | 'night' | 'thermal'
  }

  get droneCfg() { return this.app.drones[this.droneIndex]; }

  async load(progress) {
    const app = this.app;
    this.map = await buildMap(this.mapIndex, app.renderer, app.renderer.q, progress);
    progress('Preparing drone…');
    this.camera = new THREE.PerspectiveCamera(80, innerWidth / innerHeight, 0.03, 3000);
    this.chasePos = new THREE.Vector3();
    this.sim = new QuadSim(null, this.map.cw);
    this.sim.onCrash = () => {
      app.audio.crash(); this.tricks?.crash(); app.profile.crash();
      if (this.missions?.onCrash()) return;
      this.hud.flash('crash', this.sim.crashReason); this.crashT = this.t;
    };
    this.sim.onImpact = (s) => { app.audio.hit(s); this.missions?.onImpact(s); };
    this.applyDrone();
    const env = this.map.def.env;
    const WMAP = { off: 'off', low: 'calm', medium: 'breezy', high: 'gusty' };
    const lvl = WMAP[app.settings.wind] || 'breezy';
    this.video = new VideoLink(app.settings.videoLoss || 'off');
    this.pilot = new THREE.Vector3();
    this.wind = new Wind(lvl, env.windDir ?? (env.azimuth ?? 0) + 70, this.map.def.seed);
    this.windArgs = [env.windDir ?? (env.azimuth ?? 0) + 70, this.map.def.seed];
    this.windsock = makeWindsock(this.map.scene, this.map.spawn.pos, this.map.def.spawn.yaw, this.map.cw);
    this.hud = new Hud(app, this);
    this.tricks = new Tricks(this);
    if (this.map.def.military) { this.missions = new Missions(this); this.missions.applyPayload(); }
    this.recorder = new Recorder(this);
    this.minimap = new Minimap(this);
    app.profile.sessionStart(this.map.def.id, this.droneCfg.name, app.drones.length);
    this.setVision(this.map.def.vision || 'off');
    this.respawn(this.map.spawn);
  }

  // camera sensor: normal colour, light amplification or thermal
  setVision(v) {
    this.vision = v;
    const fog = this.map.scene.fog;
    this.fogBase ??= fog.density;
    fog.density = this.fogBase * (v === 'thermal' ? 0.35 : 1); // heat carries through mist
    this.missions?.setThermal(this.heat);
    this.app.renderer.resetHistory();
  }
  get heat() { return this.vision === 'thermal' ? HEAT : 0; }

  applyDrone() {
    const adv = getAdv(this.droneCfg);
    this.ph = physicsFromAdv(adv, this.app.settings.damage);
    this.sim.ph = this.ph;
    this.baseMass = this.ph.mass;
    if (this.model) { this.map.scene.remove(this.model.group); this.model.dispose(); }
    this.model = buildDroneModel(this.droneCfg);
    this.model.group.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
    this.map.scene.add(this.model.group);
    const p = this.droneCfg.parts;
    const mah = (p && getBattery(p.battery)?.mah) || 1300;
    this.battery = new Battery(adv.cells || 6, mah, this.ph.thrust4);
    this.missions?.applyPayload();
  }

  // a setting changed in the menus: apply what is not read every frame
  onSetting(k, v) {
    const set = this.app.settings;
    if (k === 'showLine' && this.circuit) this.circuit.c.line.visible = !!v;
    else if (k === 'wind') {
      const lvl = { off: 'off', low: 'calm', medium: 'breezy', high: 'gusty' }[v] || 'breezy';
      this.wind = new Wind(lvl, ...this.windArgs);
    } else if (k === 'videoLoss') this.video = new VideoLink(v || 'off');
    else if (k === 'damage') {
      this.ph = physicsFromAdv(getAdv(this.droneCfg), v);
      this.sim.ph = this.ph; this.baseMass = this.ph.mass;
      this.missions?.applyPayload();
    } else if (k === 'ghostOpacity') this.recorder.setGhostOpacity(v);
    else if (k === 'ghost' && !v) this.recorder.hideGhost();
    else if (k === 'replayLen') this.recorder.resize(v);
    else if (k === 'autoReset' && v && this.crashT !== null) this.crashT = this.t;
    else if (k === 'battery' && v === 'off') this.battery.reset();
    void set;
  }

  setDrone(i) {
    if (i === this.droneIndex) return;
    const oldBottom = this.model.bottom;
    this.droneIndex = i;
    this.app.settings.lastDrone = i; this.app.saveSettings();
    this.applyDrone();
    // keep position; lift a little if the new frame sits lower
    this.sim.pos.y += Math.max(0, oldBottom - this.model.bottom) + 0.02;
    this.sim.crashed = false;
    this.crashT = null;
    this.hud.flash('mode', this.droneCfg.name);
    this.app.profile.drone(this.droneCfg.name, this.app.drones.length);
  }

  // ---------- arming (Betaflight-like rules) ----------
  tryArm(fromSwitch = false) {
    const s = this.sim, a = this.app, inp = a.input.state;
    if (s.armed) return;
    const fail = (msg) => { a.audio.error(); this.hud.flash('warn', msg); };
    if (fromSwitch && this.needCycle) return fail('ARM SWITCH WAS ON — flip it off, then on');
    if (s.crashed) return fail('CRASHED — press reset');
    if (inp.throttle > 0.06) return fail('THROTTLE TOO HIGH — lower it to arm');
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(s.q);
    if (up.y < Math.cos(THREE.MathUtils.degToRad(25)) && !this.turtleOn) return fail('NOT LEVEL — use turtle mode to flip over');
    s.armed = true;
    s.turtle = this.turtleOn;
    a.audio.armTone(true);
    this.hud.flash('mode', this.turtleOn ? 'TURTLE MODE' : 'ARMED');
  }

  disarm() {
    if (!this.sim.armed) return;
    this.sim.armed = false;
    this.sim.turtle = false;
    this.app.audio.armTone(false);
    this.hud.flash('mode', 'DISARMED');
  }

  batteryWarnings(dt) {
    const b = this.battery, a = this.app;
    this.lowT = (this.lowT || 0) - dt;
    const low = b.soc < 0.2 || (b.vCell < 3.45 && this.sim.motor > 0.2);
    if (low && !b.warned) { b.warned = true; this.hud.flash('warn', 'LOW BATTERY — land soon'); }
    if (low && this.lowT <= 0 && this.sim.armed) { a.audio.beep(2730, 0.12, 'square', 0.06); this.lowT = b.soc < 0.05 ? 0.4 : 1.2; }
    if (b.soc <= 0.02 && !b.emptyWarned) { b.emptyWarned = true; this.hud.flash('warn', 'BATTERY EMPTY'); this.app.profile.unlock('empty'); }
  }

  respawn(sp) {
    const p = sp.pos.clone();
    p.y += -this.model.bottom + 0.01;
    this.sim.reset(p, sp.yaw);
    this.prevPos = this.sim.pos.clone();
    this.chasePos.copy(p).add(new THREE.Vector3(Math.sin(sp.yaw) * 2, 0.8, Math.cos(sp.yaw) * 2));
    this.losPos.set(p.x + 2, p.y + 1.6, p.z + 2);
    this.state = 'flying';
    this.rth = null;
    this.battery?.reset();
    this.crashT = null;
    this.airborne = false;
    // like Betaflight: if the arm switch is already ON it must be cycled before arming
    this.needCycle = this.app.input.armBySwitch && this.app.input.sw.arm;
    this.turtleOn = this.app.input.sw.turtle;
    this.landT = 0;
    if (this.recorder) this.recorder.lap = null;
    this.app.renderer.resetHistory();
    this.hud?.reset();
    this.app.input.kb.throttle = 0;
  }

  // ---------- circuits ----------
  activateCircuit(c, startedByRing) {
    this.tricks?.bank();
    this.circuit = {
      c,
      race: { next: startedByRing ? 1 : 0, lap: 0, started: startedByRing, startT: this.t, lapStart: this.t, lapTimes: [], finished: false, gateCount: 0 },
    };
    this.airborne = false;
    for (const m of c.markers) m.visible = false;
    c.line.visible = this.app.settings.showLine;
    c.setStates(this.circuit.race.next);
    if (startedByRing) this.recorder.lapStart();
    this.app.audio.beep(990, 0.15); setTimeout(() => this.app.audio.beep(1320, 0.2), 120);
    this.hud.flash('circuit', { name: c.name, laps: c.laps, started: startedByRing });
  }

  leaveCircuit() {
    if (!this.circuit) return;
    const c = this.circuit.c;
    for (const m of c.markers) m.visible = true;
    c.line.visible = false;
    c.setStates(-1);
    this.circuit = null;
    this.hud.flash('mode', 'FREESTYLE');
  }

  restartCircuit() {
    const c = this.circuit.c;
    this.respawn(c.spawn);
    this.circuit.race = { next: 0, lap: 0, started: false, startT: 0, lapStart: 0, lapTimes: [], finished: false, gateCount: 0 };
    c.setStates(0);
  }

  reset() {
    if (this.missions?.active || this.missions?.lost) {
      const sp = this.map.spawn.pos, s = this.sim;
      if (this.missions.lost) return;
      if (Math.hypot(s.pos.x - sp.x, s.pos.z - sp.z) > 6 && this.missions.active.state === 'run') this.missions.droneLost('DRONE ABANDONED');
      else { this.respawn(this.map.spawn); }
      return;
    }
    if (this.circuit) this.restartCircuit();
    else this.respawn(this.map.spawn);
  }

  checkTriggers(dt) {
    const s = this.sim;
    for (const c of this.map.circuits) {
      if (c.start === 'ring') {
        if (c.crossed(0, this.prevPos, s.pos)) { this.activateCircuit(c, true); return; }
      } else if (c.pad) {
        const d = Math.hypot(s.pos.x - c.pad.x, s.pos.z - c.pad.z);
        if (this.airborne && d < 1.2 && s.onGround && s.speed < 1.5 && Math.abs(s.pos.y - c.pad.y) < 0.5) {
          this.landT += dt;
          if (this.landT > 0.5) { this.landT = 0; this.activateCircuit(c, false); return; }
        }
      }
    }
    if (!this.sim.onGround) this.landT = 0;
  }

  updateRace() {
    const { c, race: r } = this.circuit, N = c.gates.length;
    if (r.finished) return;
    if (!c.crossed(r.next, this.prevPos, this.sim.pos)) return;
    const now = this.t;
    this.app.audio.gate();
    if (r.next === 0) {
      if (!r.started) {
        r.started = true; r.startT = now; r.lapStart = now;
        this.hud.flash('mode', 'GO!');
        this.recorder.lapStart();
      } else if (r.gateCount >= N - 1) {
        const lt = now - r.lapStart;
        r.lapTimes.push(lt);
        r.lap++;
        if (this.recorder.lapDone(lt, N)) this.app.profile.unlock('ghost');
        this.app.profile.lap();
        r.lapStart = now;
        const best = Math.min(...r.lapTimes);
        this.hud.flash('lap', { n: r.lap, t: lt, best: lt === best && r.lapTimes.length > 1 });
        if (r.lap >= c.laps) {
          r.finished = true;
          r.total = now - r.startT;
          this.app.profile.race();
          this.app.onRaceFinished(this, c, r);
        } else this.recorder.lapStart();
      }
      r.gateCount = 0;
    } else {
      r.gateCount++;
      if (r.started) this.recorder.gate(r.next, now - r.lapStart);
    }
    r.next = (r.next + 1) % N;
    c.setStates(r.next);
  }

  // ---------- input / loop ----------
  // ---------- return to home ----------
  startRth() {
    const s = this.sim;
    if (this.rth) return;
    if (!s.armed || s.crashed || s.turtle) { this.app.audio.error(); this.hud.flash('warn', 'RETURN TO HOME needs an armed drone'); return; }
    this.rth = new ReturnHome(s, this.map.cw, (this.circuit ? this.circuit.c.spawn : this.map.spawn).pos, this.droneCfg.rates);
    this.app.audio.beep(1250, 0.12, 'square', 0.06);
    this.hud.flash('mode', 'RETURN TO HOME');
  }

  stopRth(msg) {
    if (!this.rth) return;
    this.app.input.kb.throttle = this.rth.inp.throttle; // keyboard pilots take over at the same throttle
    this.rth = null;
    if (msg) this.hud.flash('mode', msg);
  }

  flyRth(user, dt) {
    const s = this.sim;
    if (!s.armed || s.crashed) { this.rth = null; return user; }
    if (this.rth.overridden(user)) { this.stopRth('YOU HAVE CONTROL'); return user; }
    const inp = this.rth.update(dt);
    if (this.rth.done) {
      this.rth = null; this.app.input.kb.throttle = 0;
      this.disarm();
      this.needCycle = this.app.input.armBySwitch && this.app.input.sw.arm;
      this.hud.flash('mode', 'LANDED AT HOME');
    }
    return inp;
  }

  setMode(m) { this.mode = m; this.app.settings.lastMode = m; this.app.saveSettings(); this.hud.flash('mode', m); }

  handleEvent(e) {
    if (this.replay) {
      if (e === 'replay' || e === 'pause') this.stopReplay();
      else if (e === 'camera') this.replay.nextCam();
      else if (e === 'shot') this.wantShot = true;
      return;
    }
    if (e === 'shot') { this.wantShot = true; return; }
    if (e === 'help') { this.hud.toggleHelp(); return; }
    if (e === 'minimap') { const s = this.app.settings; s.minimap = s.minimap === false; this.app.saveSettings(); this.hud.flash('mode', s.minimap ? 'MAP ON' : 'MAP OFF'); return; }
    if (e === 'replay') { if (this.paused) { if (!this.app.ui.overlay?.classList.contains('pause')) return; this.togglePause(); } this.startReplay(); return; }
    if (e === 'pause') { this.togglePause(); return; }
    if (this.paused) return;
    if (e === 'reset') this.reset();
    else if (e === 'mode') this.setMode(MODES[(MODES.indexOf(this.mode) + 1) % MODES.length]);
    else if (e.startsWith('mode:')) { const m = MODES[+e.slice(5)]; if (m !== this.mode) this.setMode(m); }
    else if (e === 'camera') { this.view = VIEWS[(VIEWS.indexOf(this.view) + 1) % VIEWS.length]; this.app.renderer.resetHistory(); }
    else if (e === 'drone') this.setDrone((this.droneIndex + 1) % this.app.drones.length);
    else if (e === 'vision') {
      this.setVision(VISIONS[(VISIONS.indexOf(this.vision) + 1) % VISIONS.length]);
      this.app.audio.beep(this.vision === 'off' ? 700 : 1250, 0.05, 'square', 0.05);
      this.hud.flash('mode', { off: 'DAY CAMERA', night: 'NIGHT VISION', thermal: 'THERMAL CAMERA' }[this.vision]);
    } else if (e === 'drop') this.missions?.release('bomb');
    else if (e === 'fire') this.missions?.release('missile');
    else if (e === 'arm') { if (this.sim.armed) this.disarm(); else this.tryArm(false); }
    else if (e === 'arm:hold') this.needCycle = !this.sim.armed; // the switch was already ON when the flight started
    else if (e === 'rth') { if (this.rth) this.stopRth('YOU HAVE CONTROL'); else this.startRth(); }
    else if (e === 'rth:on') this.startRth();
    else if (e === 'rth:off') this.stopRth('YOU HAVE CONTROL');
    else if (e === 'unbound') this.hud.flash('warn', 'SWITCH NOT ASSIGNED', 'Pause (Esc) › Controls to choose what it does');
    else if (e === 'arm:on') this.tryArm(true);
    else if (e === 'arm:off') { this.needCycle = false; this.disarm(); }
    else if (e === 'turtle' || e === 'turtle:on' || e === 'turtle:off') {
      const on = e === 'turtle' ? !this.turtleOn : e === 'turtle:on';
      this.app.input.sw.turtle = on;
      this.turtleOn = on;
      if (this.sim.armed && this.sim.turtle !== on) this.disarm(); // Betaflight disarms when the turtle switch changes
      this.hud.flash('mode', on ? 'TURTLE ON — arm & push roll/pitch' : 'TURTLE OFF');
    }
  }

  startReplay() {
    if (this.replay || this.recorder.n < 15) { if (!this.replay) this.hud.flash('warn', 'NOTHING TO REPLAY YET'); return; }
    this.replay = new Replay(this, this.recorder.snapshot());
    this.app.audio.buzzer(false); this.app.audio.staticNoise(0);
    this.app.renderer.videoSig = 0;
    this.app.profile.unlock('replay');
  }

  stopReplay() {
    if (!this.replay) return;
    this.replay.dispose();
    this.replay = null;
    // back to where the drone really is
    this.model.group.position.copy(this.sim.pos);
    this.model.group.quaternion.copy(this.sim.q);
    this.app.input.kb.throttle = 0;
    if (!this.sim.crashed && this.sim.armed && !this.sim.onGround) { this.paused = true; this.app.ui.pause(true); }
  }

  togglePause() {
    this.paused = !this.paused;
    this.app.ui.pause(this.paused);
  }

  update(dt) {
    const app = this.app;
    for (const e of app.input.takeEvents()) this.handleEvent(e);
    if (this.replay) { this.replay.update(dt); this.map.update(this.t, this.camera.position); this.render(dt); return; }
    if (this.paused) {
      app.audio.motor(0, 0, false, false); app.audio.buzzer(false); app.audio.staticNoise(0);
      app.renderer.videoSig = 0;
      this.updateCamera(1 / 60);
      this.model.update(0, 0, false);
      this.hud.update(0, app.input.state);
      this.minimap.update(1);
      this.render(0);
      return;
    }
    const user = app.input.poll(dt);
    this.t += dt;
    const inp = this.rth ? this.flyRth(user, dt) : user;
    const mode = this.rth ? 'ANGLE' : this.mode;


    // weather + battery
    const W = this.wind, s = this.sim;
    W.update(dt);
    s.air.copy(W.sample(s.pos, this.map.cw, this.map.heightAt));
    s.turb = W.turbNow;
    if (W.torque) s.td.copy(W.torque);
    windFx.amp.value = W.global; windFx.dir.value.copy(W.dir);
    WIND_NOW.x = W.dir.x * W.global; WIND_NOW.z = W.dir.y * W.global;
    const batOn = app.settings.battery !== 'off';
    this.battery.step(dt, s.armed ? s.motor : 0, batOn && s.armed);
    s.thrustK = batOn ? this.battery.thrustFactor : 1;
    if (batOn) this.batteryWarnings(dt);
    this.windsock?.update(dt, W);
    // analog video link: the pilot stands at the active start pad
    const sp = this.circuit ? this.circuit.c.spawn.pos : this.map.spawn.pos;
    this.pilot.set(sp.x, sp.y + 1.6, sp.z);
    const vs = this.video.update(dt, this.pilot, s.pos, this.map.cw, this.map.heightAt);
    const ms = this.missions ? this.missions.signal() : 0;
    app.renderer.videoSig = this.view === 'fpv' && !this.camOverride ? Math.max(vs, ms) : 0;
    app.audio.staticNoise(app.renderer.videoSig);

    this.prevPos.copy(this.sim.pos);
    this.acc += Math.min(dt, 0.05);
    const rates = this.droneCfg.rates;
    if (this.frozen) this.acc = 0;
    while (this.acc >= STEP) { this.sim.step(STEP, inp, mode, rates); this.acc -= STEP; this.simT = (this.simT || 0) + STEP; }
    if (this.sim.agl > 1) this.airborne = true;
    if (this.circuit) this.updateRace(); else if (!this.missions) this.checkTriggers(dt);
    this.tricks.update(dt, this.prevPos);
    this.missions?.update(dt);
    this.recorder.update(dt);
    app.profile.tick(dt, s, this.airborne);
    if (s.turtle && s.armed && 1 - 2 * (s.q.x * s.q.x + s.q.z * s.q.z) > 0.85) { if (this.turtleFlip) app.profile.unlock('turtle'); }
    else this.turtleFlip = s.turtle && s.armed;
    // beeper: loud from the drone, quieter the further the camera is
    app.audio.buzzer(app.input.sw.beeper, this.view === 'fpv' ? 0 : this.camera.position.distanceTo(this.sim.pos));

    if (this.crashT !== null && this.t - this.crashT > (app.settings.autoReset ? 2.2 : 1e9)) this.reset();
    if (!this.missions?.active && (Math.abs(this.sim.pos.x) > 500 || Math.abs(this.sim.pos.z) > 500 || this.sim.pos.y > 400)) this.reset();

    const m = this.model;
    m.group.position.copy(this.sim.pos);
    m.group.quaternion.copy(this.sim.q);
    m.update(this.sim.motor, dt, this.sim.armed);
    this.map.env.follow(this.sim.pos);
    app.audio.motor(this.sim.motor, this.sim.airRel.length(), this.sim.armed && !this.frozen, !this.frozen);

    this.updateCamera(dt);
    this.map.update(this.t, this.camera.position);
    this.hud.update(dt, inp);
    this.minimap.update(dt);
    this.render(dt);
  }

  updateCamera(dt) {
    const cam = this.camera, s = this.sim, set = this.app.settings;
    const aspect = innerWidth / innerHeight;
    cam.aspect = aspect;
    if (this.camOverride) {
      const o = this.camOverride;
      this.model.setFpv(false);
      cam.position.set(...o.pos); cam.fov = o.fov || 55; cam.near = 0.1; cam.lookAt(...o.look);
      cam.updateProjectionMatrix();
      return;
    }
    this.model.setFpv(this.view === 'fpv');
    if (this.view === 'fpv') {
      const hf = THREE.MathUtils.degToRad(set.fov);
      cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hf / 2) / aspect));
      const off = new THREE.Vector3(0, this.model.camY, this.model.frontZ - 0.01).applyQuaternion(s.q);
      cam.position.copy(s.pos).add(off);
      cam.quaternion.copy(s.q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), this.ph.camAngle + THREE.MathUtils.degToRad(set.camTilt || 0)));
      cam.near = 0.02;
    } else if (this.view === 'chase') {
      cam.fov = set.chaseFov ?? 70; cam.near = 0.05;
      const dist = set.chaseDist ?? 1.3, hgt = set.chaseHeight ?? 0.45;
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(s.q);
      fwd.y = 0;
      if (fwd.lengthSq() < 0.01) fwd.set(0, 0, -1).applyQuaternion(s.q).setY(0);
      fwd.normalize();
      const speedBack = Math.min(1.5, s.speed * 0.02) * (dist / 1.3);
      const target = s.pos.clone().addScaledVector(fwd, -(dist + speedBack)).add(new THREE.Vector3(0, hgt, 0));
      const stiff = 30 * Math.pow(1 - (set.chaseSmooth ?? 0.5), 2) + 2.5;
      this.chasePos.lerp(target, 1 - Math.exp(-dt * stiff));
      const clear = this.map.cw.segmentClear(s.pos, this.chasePos, 0.1, 8);
      cam.position.copy(s.pos.clone().lerp(this.chasePos, Math.max(0.15, clear)));
      cam.lookAt(s.pos.clone().addScaledVector(fwd, 1.2).add(new THREE.Vector3(0, 0.1, 0)));
    } else {
      cam.near = 0.1;
      const sp = this.circuit ? this.circuit.c.spawn.pos : this.map.spawn.pos;
      if (this.losBase !== sp) { this.losBase = sp; this.losOff = this.losPos.clone().sub(sp); }
      this.losPos.copy(sp).add(this.losOff); this.losPos.y = sp.y + (set.losHeight ?? 1.6);
      cam.position.copy(this.losPos);
      cam.fov = THREE.MathUtils.clamp(900 / Math.max(5, cam.position.distanceTo(s.pos)) * 1.2, 12, 60);
      cam.lookAt(s.pos);
    }
    if (this.shake > 0.01 && set.camShake !== false) {
      const k = this.shake * 0.05;
      cam.position.x += (Math.random() - 0.5) * k; cam.position.y += (Math.random() - 0.5) * k;
      cam.rotateZ((Math.random() - 0.5) * k * 0.6); cam.rotateX((Math.random() - 0.5) * k * 0.6);
      this.shake *= Math.exp(-dt * 5);
    }
    cam.updateProjectionMatrix();
  }

  render(dt) {
    const set = this.app.settings;
    const mb = this.view === 'los' ? 0 : this.view === 'chase' ? set.motionBlur * 0.35 : set.motionBlur;
    this.app.renderer.bloom = set.bloom === false ? 0 : 1;
    this.app.renderer.r.toneMappingExposure = (this.map.def.env.exposure ?? 0.8) * (set.brightness ?? 1);
    const R = this.app.renderer;
    R.vision = this.vision; R.thermalPalette = set.thermalPalette;
    // sensor gain: night scenes are ~20x darker
    R.visionGain = (this.map.def.env.visionGain ?? (this.map.def.env.night ? 20 : 1.1)) * (set.brightness ?? 1);
    this.app.renderer.render(this.map.scene, this.camera, { post: true, motionBlur: mb, dt: dt || 1 / 60 });
    if (this.wantShot) { this.wantShot = false; this.screenshot(); }
  }

  // the canvas is read right after rendering, so no preserveDrawingBuffer is needed
  screenshot() {
    const name = `propilot-${this.map.def.id}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
    this.app.renderer.r.domElement.toBlob((b) => {
      if (!b) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
    this.app.audio.beep(1500, 0.05, 'square', 0.05);
    if (!this.replay) this.hud.flash('mode', 'SCREENSHOT SAVED');
  }

  dispose() {
    this.app.renderer.r.toneMappingExposure = 1;
    this.app.renderer.videoSig = 0;
    this.app.renderer.vision = 'off';
    this.app.audio.staticNoise(0);
    this.replay?.dispose();
    this.recorder?.dispose();
    this.minimap?.dispose();
    this.app.profile.save();
    this.tricks?.dispose();
    this.missions?.dispose();
    this.hud?.dispose();
    this.model?.dispose();
    this.map?.dispose();
  }
}

// windsock next to the freestyle pad: shows direction and strength of the wind
function makeWindsock(scene, pad, yaw, cw) {
  const x = pad.x + Math.cos(yaw) * 3.2, z = pad.z - Math.sin(yaw) * 3.2;
  const y = pad.y - 0.07;
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 4.2, 8), new THREE.MeshStandardMaterial({ color: 0xd8d8d8, metalness: 0.6, roughness: 0.4 }));
  pole.position.set(x, y + 2.1, z); pole.castShadow = true;
  scene.add(pole);
  cw.addCapsule(x, y, z, x, y + 4.2, z, 0.06);
  const c = document.createElement('canvas'); c.width = 64; c.height = 8;
  const cx = c.getContext('2d');
  for (let i = 0; i < 5; i++) { cx.fillStyle = i % 2 ? '#f2f2f2' : '#ff5a1f'; cx.fillRect(i * 12.8, 0, 12.8, 8); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.CylinderGeometry(0.1, 0.24, 1.5, 14, 6, true);
  geo.rotateZ(Math.PI / 2); geo.translate(-0.75, 0, 0); // opening at x=0, tail towards -x... we flip below
  geo.scale(-1, 1, 1);
  const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
  const sock = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.8 }));
  sock.castShadow = true;
  g.add(sock);
  g.position.set(x, y + 4.05, z);
  scene.add(g);
  const pos = geo.attributes.position, base = Float32Array.from(pos.array);
  let yawS = 0, droop = 1, t = 0;
  return {
    update(dt, W) {
      t += dt;
      const sp = W.global;
      const target = Math.atan2(-W.dir.y, W.dir.x);
      let d = target - yawS; d = Math.atan2(Math.sin(d), Math.cos(d));
      yawS += d * Math.min(1, dt * 2) + Math.sin(t * 3.3) * 0.004 * sp;
      droop += (Math.max(0, 1 - sp / 7) - droop) * Math.min(1, dt * 3);
      g.rotation.set(0, yawS, -droop * 1.25);
      // flutter along the tail
      for (let i = 0; i < pos.count; i++) {
        const bx = base[i * 3];
        const k = bx / 1.5;
        pos.setY(i, base[i * 3 + 1] + Math.sin(t * 11 - bx * 5) * 0.03 * k * Math.min(1, sp / 3));
        pos.setZ(i, base[i * 3 + 2] + Math.sin(t * 7 - bx * 4) * 0.04 * k * Math.min(1, sp / 3));
      }
      pos.needsUpdate = true;
    },
  };
}
