// Gameplay trailer renderer (dev only, never bundled). Run it with `node trailer/capture.mjs`, which loads this
// module in headless Chrome, calls render() for the cinematic shots and screenshots the gameplay (gp) shots.
// Renders every frame offline at 1920×1080 / 30 fps with the game's own renderer, draws the titles on
// top and saves the frames through the dev server (/__frame → trailer/frames/). trailer/build.sh then
// adds the music (trailer/music.m4a) and encodes trailer/propilot-trailer.mp4.
//
// Every cut sits on the music's beat grid: BEAT is the track's pulse (80.5 BPM) and the timeline starts
// on a downbeat of the compressed excerpt, so shot lengths are written in beats.
//
// The drone follows the maps' racing lines. Its attitude is not keyframed: it comes from the
// acceleration the path demands plus gravity and air drag, the same balance of forces the flight model
// solves, so banking, pitching into speed and flaring when braking look like real flight.
import * as THREE from 'three';
import { Flight } from '../flight.js';
import { buildDroneModel } from '../drone/model.js';
import { Target } from '../game/targets.js';

export const W = 1920, H = 1080, FPS = 30;
const ACC = '#c6ff3d';
const G = 9.81, DRAG = 0.011; // drag acceleration = DRAG·v² (≈ a 5" racer)
const URL_PLAY = 'zll.me/propilot-fpv';
const URL_CODE = 'github.com/ZhengLinLei/propilot-fpv';
export const BEAT = 0.74523; // seconds per beat of trailer/music.m4a
const b = (n) => n * BEAT;
const MIL_TITLE = ['Military training ranges', 'One-way and strike drills on decommissioned targets'];

// ---------------------------------------------------------------- timeline
// map: MAPS index · circuit: index · u: start along the lap (0..1) · v: speed m/s · cam · drone
// title: drawn over the shot · card: a title on black instead of a shot
export const SHOTS = [
  // `gp` shots are gameplay with the game's real HUD (HTML, so those frames are page screenshots: trailer/capture.mjs)
  { map: 0, circuit: 1, u: 0.05, v: 24, dur: b(4), cam: 'fpv', drone: 0, alt: 1.0 },
  { card: 'logo', dur: b(2) },
  { map: 2, circuit: 0, u: 0.20, v: 20, dur: b(2), cam: 'side', drone: 1 },
  { map: 4, circuit: 0, u: 0.62, v: 14, dur: b(1), cam: 'fpv', drone: 0, alt: 1.2, title: ['Freestyle tricks, scored', 'Flips, rolls, dives and combos'], titleSpan: b(2) },
  { map: 0, circuit: 0, u: 0.60, v: 20, dur: b(1), cam: 'flyby', drone: 2 },
  { map: 7, circuit: 0, u: 0.30, v: 19, dur: b(4), cam: 'chase', drone: 1, roll: [b(1), b(1)] },
  { map: 6, dive: true, circuit: 0, gate: 2, v: 16, dur: b(4), cam: 'fpv', drone: 1 },
  { map: 8, circuit: 0, u: 0.15, v: 24, dur: b(4), cam: 'fpv', drone: 0, alt: 1.6, title: ['Real gravity · momentum · drag', 'Propwash, ground effect and gusty wind'] },
  { gp: 'race', map: 2, circuit: 0, v: 22, dur: b(4), drone: 0 },
  { map: 3, circuit: 0, u: 0.40, v: 17, dur: b(4), cam: 'side', drone: 1, alt: 1.2, roll: [b(1), b(1)], title: ['ACRO · HORIZON · ANGLE', 'Betaflight-style rates, arming and turtle mode'] },
  { map: 5, circuit: 0, u: 0.10, v: 26, dur: b(4), cam: 'fpv', drone: 0, title: ['Fly with your RC radio', 'EdgeTX / OpenTX joystick · gamepad · keyboard'] },
  { gp: 'race', map: 5, circuit: 0, v: 22, dur: b(4), drone: 1, view: 'chase' },
  { map: 1, circuit: 0, u: 0.55, v: 18, dur: b(4), cam: 'chase', drone: 0, alt: 2.0, ghost: 0.18, title: ['Race your own ghost', 'Split times at every gate · instant replay'] },
  // the music's break
  { card: ['NOT CHASING', 'PHOTOREALISM.'], dur: b(2) },
  { card: ['CHASING', 'REAL PHYSICS.'], dur: b(2), accent: 1 },
  { map: 7, circuit: 0, u: 0.70, v: 26, dur: b(4), cam: 'fpv', drone: 0, browser: true, title: ['Runs in your browser', 'Open a link and fly'] },
  { map: 3, circuit: 0, u: 0.75, v: 17, dur: b(6), cam: 'chase', drone: 1, alt: 2.0, dim: 0.55, checklist: [
    ['No 50 GB install', 'About 14 MB, loaded in your browser'],
    ['No gaming GPU', 'Runs on integrated graphics'],
    ['Light on RAM', 'Made on an 8 GB laptop'],
  ] },
  { map: 0, circuit: 0, u: 0.30, v: 24, dur: b(4), cam: 'fpv', drone: 0, alt: 1.2, title: ['Free & open source', 'MIT license · updates shaped by the community'] },
  // military training ranges: a one-way run onto a tank hulk in the game, then the hit from the ground
  { gp: 'mission', map: 9, mission: 0, to: 0, pts: [[-4, 26, 122], [-20, 14, 86], [-34, 5, 57], [-39, 2.6, 47]], v: 24, dur: b(4), hitAt: b(3), drone: 0, quiet: true },
  { map: 9, mission: 0, cam: 'tripod', look: 0, from: [-15, 2.2, 17], dur: b(2), booms: [[0.02, 0, 'kamikaze']], title: MIL_TITLE, titleSpan: b(8) },
  { map: 13, mission: 1, advance: 9, cam: 'tripod', look: 1, from: 'side', dur: b(2), booms: [[0.02, 2, 'bomb'], [BEAT + 0.02, 1, 'bomb']] },
  { map: 12, mission: 1, to: 2, pts: [[38, 30, 22], [47, 18, -14], [53, 8, -38], [55, 4, -48]], v: 24, dur: b(4), cam: 'fpv', drone: 0 },
  { map: 10, mission: 0, to: 0, pts: [[0, 14, 80], [0, 6, 44], [0.4, 3.6, 5], [0.2, 2.4, -30]], v: 21, dur: b(4), cam: 'fpv', drone: 0 },
  { map: 10, cam: 'tripod', look: 0, from: [-4.5, 2.6, 20], dur: b(2), booms: [[0.02, 0, 'kamikaze']] },
  { map: 7, circuit: 0, u: 0.55, v: 26, dur: b(1), cam: 'fpv', drone: 0 },
  { map: 3, circuit: 0, u: 0.15, v: 18, dur: b(1), cam: 'chase', drone: 1, alt: 1.5 },
  { map: 5, circuit: 0, u: 0.50, v: 12, dur: b(12), cam: 'orbit', drone: 1, alt: 2.5, end: true },
];

export const LENGTH = SHOTS.reduce((s, x) => s + x.dur, 0);
export const startF = (i) => Math.round(SHOTS.slice(0, i).reduce((s, x) => s + x.dur, 0) * FPS);

// ---------------------------------------------------------------- gameplay shots
// The game runs as usual, with its HUD; only the physics step is replaced by the same
// force-balanced path the cinematic shots use, so the OSD, lap timer, gates and mission feedback are real.
// Driven one frame at a time by trailer/capture.mjs, which screenshots the whole page after each frame.
let GP = null;
export async function gpStart(app, si) {
  const shot = SHOTS[si], R = app.renderer;
  R.fixed = null; R.resize();
  document.getElementById('ui').style.visibility = '';
  GP = { shot, toast: app.profile.allowToast, si, n: startF(si + 1) - startF(si) };
  app.profile.allowToast = () => false;
  // less text on screen: no keyboard hint; on `quiet` shots only the hit itself is announced
  const css = document.getElementById('gp-css') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'gp-css' }));
  css.textContent = '.hud-help{display:none!important}' + (shot.quiet
    ? '.mis-brief,.mis-panel,.hud-flash,.hud-center,.mis-feed .mp:not(.kill){display:none!important}' : '');
  GP.settings = { ...app.settings };
  Object.assign(app.settings, { lastMap: shot.map, lastDrone: shot.drone ?? 0, lastMode: 'ACRO', osd: 'full', fps: false, battery: 'off' });
  if (shot.view === 'chase') Object.assign(app.settings, { chaseDist: 0.8, chaseHeight: 0.42, chaseFov: 60, chaseSmooth: 0.3, motionBlur: 0 });
  await app.startFlight();
  const f = app.flight, map = f.map;
  app.mode = 'trailer';
  app.ui.overlay?.remove(); app.ui.overlay = null; // the mission board: the mission is started below
  f.paused = false; app.ui.flightHud(); f.view = shot.view || 'fpv';
  let path, s0 = 0;
  if (shot.gp === 'race') {
    const c = map.circuits[shot.circuit || 0], L = c.curve.getLength();
    let u0 = 0, bd = 1e9; // the racing line's point at the start gate
    for (let i = 0; i < 600; i++) { const d = c.curve.getPointAt(i / 600, _a).distanceToSquared(c.gates[0].c); if (d < bd) { bd = d; u0 = i / 600; } }
    path = lapPath(map, c, u0, 0); s0 = 2;
    f.activateCircuit(c, true);
    c.line.visible = false;
  } else {
    f.missions.start(shot.mission);
    const T = f.missions.targets[shot.to];
    const pts = shot.pts.map(([x, agl, z]) => new THREE.Vector3(x, map.heightAt(x, z) + agl, z));
    pts.push(T.center(new THREE.Vector3()));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5), L = curve.getLength();
    path = { L, at: (s, out) => curve.getPointAt(Math.min(1, Math.max(0, s / L)), out) };
    s0 = L - Math.max(T.hz, T.hx) - 1.2 - shot.v * shot.hitAt;
    GP.target = T;
  }
  const baked = bake(path, map, shot, s0 - 8, s0 + shot.v * shot.dur + 8, shot.gp !== 'race');
  const sim = f.sim, q = new THREE.Quaternion();
  let s = s0, first = true;
  const place = () => {
    const p = pose(baked, s, shot);
    if (first) { q.copy(p.q); first = false; } else q.slerp(p.q, 1 - Math.exp(-STEP_GP * 18));
    sim.pos.copy(p.pos); sim.vel.copy(p.vel); sim.q.copy(q);
    sim.armed = true; sim.crashed = false; sim.onGround = false;
    sim.motor = Math.min(1, 0.35 + p.thrust / 60);
    sim.agl = p.pos.y - Math.max(map.heightAt(p.pos.x, p.pos.z), map.cw.water);
    sim.airRel.copy(p.vel);
    app.input.kb.throttle = sim.motor; // the OSD's throttle readout
  };
  sim.step = (dt) => { s += shot.v * dt; place(); };
  place(); f.prevPos.copy(sim.pos);
  f.chasePos.copy(sim.pos).add(_a.set(0, 0.45, 0)).addScaledVector(sim.vel, -1.3 / Math.max(1, sim.vel.length()));
  f.airborne = true;
  R.resetHistory();
  return { start: startF(si), n: GP.n };
}
const STEP_GP = 1 / 500;

export async function gpFrame(app, k) {
  const { shot } = GP, t = k / FPS, dt = 1 / FPS;
  const f = app.flight;
  if (shot.hitAt != null && !GP.hit && t >= shot.hitAt) {
    GP.hit = true;
    f.missions.detonate(f.sim.pos.clone(), GP.target, 'IMPACT');
  }
  if (GP.hit) f.sim.armed = true; // keep the OSD on the hit, not on the re-arm hint
  f.update(dt);
}

export function gpEnd(app) {
  app.flight?.dispose(); app.flight = null;
  app.profile.allowToast = GP.toast;
  document.getElementById('gp-css')?.remove();
  if (GP.settings) Object.assign(app.settings, GP.settings);
  app.input.kb.throttle = 0;
  app.ui.menu(); app.mode = 'menu';
  GP = null;
}


// ---------------------------------------------------------------- render
export async function render(app, { from = 0, to = SHOTS.length, step = 1, save = true, reset = true, onFrame } = {}) {
  const R = app.renderer;
  const prevMode = app.mode;
  app.mode = 'trailer';
  document.getElementById('ui').style.visibility = 'hidden';
  R.fixed = [W, H]; R.resize();
  const comp = document.createElement('canvas'); comp.width = W; comp.height = H;
  const g = comp.getContext('2d');
  const stub = app.profile.sessionStart; app.profile.sessionStart = () => {};
  if (save && from === 0 && reset) await fetch('/__frame?reset', { method: 'POST' });
  let frame = startF(from);
  let flight = null, mapIndex = -1;
  const pending = [];
  try {
    for (let si = from; si < Math.min(to, SHOTS.length); si++) {
      const shot = SHOTS[si];
      const n = startF(si + 1) - startF(si);
      if (shot.gp) { frame += n; continue; } // captured with the real HUD by trailer/capture.mjs
      let ctx = null;
      if (!shot.card) {
        if (shot.map !== mapIndex) {
          flight?.dispose();
          flight = new Flight(app, { mapIndex: shot.map, droneIndex: shot.drone ?? 0, mode: 'ACRO' });
          await flight.load(() => {});
          flight.hud.el.style.display = 'none';
          if (flight.missions) flight.missions.fx.viewH = H;
          mapIndex = shot.map;
        }
        ctx = setupShot(app, flight, shot);
      }
      for (let i = 0; i < n; i += step) {
        const t = i / FPS, k = i / n;
        if (ctx) renderShot(app, flight, ctx, t, i === 0 ? 1 / FPS : step / FPS);
        g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
        if (ctx) {
          if (shot.browser) drawBrowser(g, R.canvas, t); else g.drawImage(R.canvas, 0, 0, W, H);
          if (shot.dim) { g.fillStyle = `rgba(0,0,0,${shot.dim * Math.min(1, t / 0.4)})`; g.fillRect(0, 0, W, H); }
        }
        drawOverlay(g, shot, t, k, si);
        // a very short dip from black at the start of a shot (not on the hard cuts into a hit)
        const fadeIn = shot.card || shot.booms ? 0 : Math.max(0, 1 - t / 0.07);
        if (fadeIn > 0) { g.fillStyle = `rgba(0,0,0,${fadeIn})`; g.fillRect(0, 0, W, H); }
        onFrame?.(comp, frame);
        if (save) {
          const blob = await new Promise((r) => comp.toBlob(r, 'image/jpeg', 0.93));
          pending.push(fetch(`/__frame?n=${frame}`, { method: 'POST', body: blob }));
          if (pending.length > 6) await pending.shift();
        }
        frame += step;
      }
      if (ctx?.ghost) { flight.map.scene.remove(ctx.ghost.group); ctx.ghost.dispose(); }
      if (ctx) flight.model.group.visible = true;
    }
    await Promise.all(pending);
  } finally {
    flight?.dispose();
    app.profile.sessionStart = stub;
    R.fixed = null; R.resize(); R.resetHistory();
    R.videoSig = 0;
    document.getElementById('ui').style.visibility = '';
    app.mode = prevMode;
    app.ui.menu();
  }
  return { frames: frame, seconds: frame / FPS };
}

// quick check without saving frames: `per` stills of each shot in [from, to) as one contact sheet,
// saved as trailer/frames/99999.jpg
export async function sheet(app, from = 0, to = SHOTS.length, per = 4) {
  const tw = 384, th = 216, c = document.createElement('canvas');
  c.width = tw * per; c.height = th * (to - from);
  const g = c.getContext('2d'), picks = new Map();
  const cum = (i) => Math.round(SHOTS.slice(0, i).reduce((a, x) => a + x.dur, 0) * FPS);
  for (let i = from; i < to; i++) {
    const st = cum(i), n = cum(i + 1) - st;
    for (let k = 0; k < per; k++) picks.set(st + Math.min(n - 1, Math.round(((k + 0.5) / per) * n)), [i - from, k]);
  }
  await render(app, { from, to, save: false, onFrame: (src, f) => { const p = picks.get(f); if (p) g.drawImage(src, p[1] * tw, p[0] * th, tw, th); } });
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
  await fetch('/__frame?n=99999', { method: 'POST', body: blob });
}

// ---------------------------------------------------------------- shots
function setupShot(app, f, shot) {
  const map = f.map;
  if (shot.drone != null && shot.drone !== f.droneIndex) { f.droneIndex = shot.drone; f.applyDrone(); }
  f.model.setFpv(shot.cam === 'fpv');
  f.model.group.visible = shot.cam !== 'tripod';
  for (const c of map.circuits) { for (const m of c.markers) m.visible = false; c.line.visible = false; c.setStates(-1); }
  const c = map.circuits.length ? map.circuits[Math.min(shot.circuit || 0, map.circuits.length - 1)] : null;
  c?.setStates(0);
  if (shot.mission != null) spawnTargets(f, shot);
  const targets = f.missions?.targets || [];
  const ctx = { shot, s0: 0, cam: new THREE.Vector3(), camInit: false, fwd: new THREE.Vector3(), c, q: new THREE.Quaternion(), qInit: false, booms: (shot.booms || []).map((x) => [...x]), later: f._trLater || (f._trLater = []) };
  if (shot.cam === 'tripod') {
    const T = targets[shot.look];
    ctx.look = T.center(new THREE.Vector3());
    if (shot.from === 'side') { // beside the convoy's road, the vehicles driving towards the lens
      const fw = new THREE.Vector3(Math.sin(T.yaw), 0, Math.cos(T.yaw)), rt = new THREE.Vector3(fw.z, 0, -fw.x);
      ctx.tripod = ctx.look.clone().addScaledVector(rt, 13).addScaledVector(fw, 16);
    } else ctx.tripod = ctx.look.clone().add(new THREE.Vector3(...shot.from));
    ctx.tripod.y = Math.max(ctx.tripod.y, map.heightAt(ctx.tripod.x, ctx.tripod.z) + (shot.from === 'side' ? 2.2 : 1.2));
    app.renderer.resetHistory();
    return ctx;
  }
  let path, s0 = 0;
  if (shot.pts) {
    const pts = shot.pts.map(([x, agl, z]) => new THREE.Vector3(x, map.heightAt(x, z) + agl, z));
    const T = targets[shot.to], aim = T.center(new THREE.Vector3());
    pts.push(aim);
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5), L = curve.getLength();
    path = { L, at: (s, out) => curve.getPointAt(Math.min(1, Math.max(0, s / L)), out) };
    // finish the shot just short of the hull: the impact is the cut
    s0 = L - Math.max(T.hz, T.hx) - 1.4 - shot.v * shot.dur;
  } else if (shot.dive) path = divePath(map, c, shot.gate || 0);
  else path = lapPath(map, c, shot.u || 0, shot.alt || 0);
  ctx.s0 = s0;
  ctx.path = bake(path, map, shot, s0 - 8, s0 + shot.v * shot.dur + 8, !!shot.pts);
  ctx.pose = (s) => pose(ctx.path, s, shot);
  if (shot.ghost) {
    const gm = buildDroneModel(app.drones[shot.drone ?? 0]);
    const mat = new THREE.MeshBasicMaterial({ color: 0x5fe8ff, transparent: true, opacity: 0.38, depthWrite: false });
    gm.group.traverse((o) => { if (o.isMesh) { o.material = mat; o.castShadow = false; } });
    map.scene.add(gm.group);
    ctx.ghost = { ...gm, dispose: () => { gm.dispose(); mat.dispose(); } };
  }
  // fixed spot for the flyby camera: beside the middle of the shot
  const mid = ctx.pose(s0 + shot.v * shot.dur * 0.5);
  const side = new THREE.Vector3().crossVectors(mid.vel, new THREE.Vector3(0, 1, 0)).normalize();
  ctx.flyby = mid.pos.clone().addScaledVector(side, 6).add(new THREE.Vector3(0, -0.4, 0)).addScaledVector(mid.vel.clone().normalize(), 3.5);
  ctx.flyby.y = Math.max(ctx.flyby.y, map.heightAt(ctx.flyby.x, ctx.flyby.z) + 1.2);
  app.renderer.resetHistory();
  return ctx;
}

// training targets from one of the map's missions (kept across the shots of that map)
function spawnTargets(f, shot) {
  const ms = f.missions;
  ms.clear(); f._trLater = [];
  const map = f.map;
  const tctx = { scene: map.scene, cw: map.cw, heightAt: map.heightAt, water: map.cw.water, palette: map.def.palette };
  ms.targets = ms.defs[shot.mission].targets.map((sp) => new Target(sp, tctx));
  if (shot.advance) for (const t of ms.targets) for (let i = 0; i < shot.advance * 10; i++) t.update(0.1);
}

const BOOM = { kamikaze: 1.2, bomb: 1, cookoff: 1.8 };
function boom(f, T, kind, later) {
  const p = T.center(new THREE.Vector3());
  if (kind !== 'cookoff') p.y += T.hy * 0.6;
  f.missions.fx.explosion(p, BOOM[kind], { ground: true });
  if (kind === 'cookoff') return;
  T.damage(99);
  later.push([0.45 + Math.random() * 0.25, () => boom(f, T, 'cookoff', later)]);
  f.missions.fx.burn(T.center(new THREE.Vector3()).setY(T.center(_a).y + T.hy * 0.4), { fire: 0.9, smoke: 1, life: 70 });
}

function renderShot(app, f, ctx, t, dt) {
  const { shot } = ctx, map = f.map, R = app.renderer;
  const cam = f.camera, aspect = W / H;
  cam.aspect = aspect;
  // explosions on their beats, then the follow-up cook-offs
  if (f.missions) {
    for (const bm of ctx.booms) if (bm[0] != null && t >= bm[0]) { boom(f, f.missions.targets[bm[1]], bm[2], ctx.later); bm[0] = null; }
    for (const l of ctx.later) if (l[0] != null) { l[0] -= dt; if (l[0] <= 0) { l[1](); l[0] = null; } }
    for (const T of f.missions.targets) T.update(dt);
  }
  let p = null;
  if (shot.cam === 'tripod') {
    cam.fov = 50; cam.near = 0.1;
    cam.position.copy(ctx.tripod);
    cam.lookAt(ctx.look.x, ctx.look.y + 1.2, ctx.look.z);
  } else {
    const s = ctx.s0 + shot.v * t;
    p = ctx.pose(s);
    // the attitude still gets a light time filter, like a flight controller's response
    if (!ctx.qInit) { ctx.q.copy(p.q); ctx.qInit = true; } else ctx.q.slerp(p.q, 1 - Math.exp(-dt * 18));
    const q = ctx.q;
    const m = f.model;
    m.group.position.copy(p.pos);
    m.group.quaternion.copy(q);
    m.update(0.55 + 0.35 * Math.min(1, p.thrust / 25), dt, true);
    if (ctx.ghost) {
      const gp = ctx.pose(s + shot.v * shot.ghost);
      const side = _x.crossVectors(gp.vel, _up.set(0, 1, 0)).normalize();
      ctx.ghost.group.position.copy(gp.pos).addScaledVector(side, 0.7); ctx.ghost.group.quaternion.copy(gp.q);
      ctx.ghost.update(0.8, dt, true);
    }
    // gate colours follow the drone like in a real run
    if (ctx.c) {
      const gates = ctx.c.gates;
      let best = 0, bd = 1e9;
      gates.forEach((gt, i) => { const d = gt.c.distanceToSquared(p.pos); if (d < bd) { bd = d; best = i; } });
      const ahead = gates[best].n.dot(p.vel) > 0 && gates[best].c.clone().sub(p.pos).dot(gates[best].n) < 0 ? (best + 1) % gates.length : best;
      ctx.c.setStates(ahead);
    }
    const fwdH = p.vel.clone().setY(0);
    if (fwdH.lengthSq() < 0.5) fwdH.copy(ctx.camInit ? ctx.fwd : _x.set(0, 0, -1).applyQuaternion(q).setY(0));
    fwdH.normalize();
    if (!ctx.camInit) ctx.fwd.copy(fwdH);
    ctx.fwd.lerp(fwdH, 1 - Math.exp(-dt * 4.5)).normalize();
    if (shot.cam === 'fpv') {
      const hf = THREE.MathUtils.degToRad(120);
      cam.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hf / 2) / aspect));
      cam.near = 0.02;
      cam.position.copy(p.pos).add(new THREE.Vector3(0, m.camY, m.frontZ - 0.01).applyQuaternion(q));
      cam.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), f.ph.camAngle));
    } else if (shot.cam === 'chase') {
      cam.fov = 48; cam.near = 0.05;
      // close and at a fixed distance behind the drone; only the heading is smoothed, so the drone stays big and sharp
      cam.position.copy(p.pos).addScaledVector(ctx.fwd, -1.1).add(_up.set(0, 0.3, 0));
      cam.lookAt(p.pos.clone().addScaledVector(ctx.fwd, 2.2).add(_up.set(0, 0.12, 0)));
    } else if (shot.cam === 'side') {
      cam.fov = 46; cam.near = 0.05;
      const right = new THREE.Vector3().crossVectors(ctx.fwd, new THREE.Vector3(0, 1, 0));
      cam.position.copy(p.pos).addScaledVector(right, 1.6).addScaledVector(ctx.fwd, -0.4).add(_up.set(0, 0.25, 0));
      cam.lookAt(p.pos);
    } else if (shot.cam === 'flyby') {
      cam.near = 0.1; cam.position.copy(ctx.flyby);
      cam.fov = THREE.MathUtils.clamp(240 / Math.max(3, ctx.flyby.distanceTo(p.pos)), 22, 55);
      cam.lookAt(p.pos);
    } else { // orbit: slow cinematic circle around the drone
      cam.fov = 42; cam.near = 0.05;
      const a = 0.9 + t * 0.3;
      cam.position.set(p.pos.x + Math.cos(a) * 3.2, p.pos.y + 0.9 + Math.sin(t * 0.4) * 0.3, p.pos.z + Math.sin(a) * 3.2);
      const gh = map.heightAt(cam.position.x, cam.position.z) + 0.4;
      if (cam.position.y < gh) cam.position.y = gh;
      cam.lookAt(p.pos);
    }
    if (shot.cam !== 'fpv') {
      const gy = Math.max(map.heightAt(cam.position.x, cam.position.z), map.cw.water) + 1.1;
      if (cam.position.y < gy) { cam.position.y = gy; cam.lookAt(p.pos); }
    }
  }
  ctx.camInit = true;
  cam.updateProjectionMatrix();
  map.env.follow(p ? p.pos : ctx.look);
  map.update(f.t + t, cam.position);
  f.missions?.fx.update(dt, cam, null);
  R.bloom = 1;
  R.videoSig = 0;
  R.r.toneMappingExposure = map.def.env.exposure ?? 0.8;
  // motion blur reprojects the static world: on a drone that moves with the camera it only smears it
  const mb = shot.cam === 'fpv' ? 0.32 : 0;
  R.render(map.scene, cam, { post: true, motionBlur: mb, dt });
}

// ---------------------------------------------------------------- paths
// a path is { at(s) -> Vector3, length }; s = metres travelled
function lapPath(map, c, u0, alt) {
  const curve = c.curve, L = curve.getLength();
  return { L, at: (s, out) => curve.getPointAt((((u0 + s / L) % 1) + 1) % 1, out).add(_up.set(0, alt, 0)) };
}

// start high above a gate, plunge through it, then follow the racing line
function divePath(map, c, gi) {
  const N = c.gates.length, g0 = c.gates[gi % N];
  const pts = [];
  const top = g0.c.clone().addScaledVector(g0.n, -14); top.y = Math.max(top.y + 46, map.heightAt(top.x, top.z) + 46);
  pts.push(top, g0.c.clone().addScaledVector(g0.n, -8).add(new THREE.Vector3(0, 10, 0)), g0.c.clone().addScaledVector(g0.n, -2.5), g0.c.clone());
  for (let k = 1; k <= 3; k++) pts.push(c.gates[(gi + k) % N].c.clone());
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
  const L = curve.getLength();
  return { L, at: (s, out) => curve.getPointAt(Math.min(1, Math.max(0, s / L)), out) };
}

// Sample the path every DS metres, keep it clear of the ground and low-pass it (Gaussian, σ ≈ 3.5 m):
// the racing lines have kinks and the ground clamp adds corners, and both shook the camera.
const DS = 0.25;
function bake(path, map, shot, s0, s1, open) {
  const n = Math.ceil((s1 - s0) / DS) + 1, raw = [];
  const minAgl = shot.minAgl ?? (shot.pts ? 0 : 1.4);
  const clamp = (p) => { const gy = Math.max(map.heightAt(p.x, p.z), map.cw.water) + minAgl; if (p.y < gy) p.y = gy; return p; };
  for (let i = 0; i < n; i++) raw.push(clamp(path.at(s0 + i * DS, new THREE.Vector3())));
  const sig = (shot.pts ? 2.2 : 3.5) / DS, R = Math.ceil(sig * 2.5), w = [];
  for (let k = -R; k <= R; k++) w.push(Math.exp(-(k * k) / (2 * sig * sig)));
  const out = raw.map((_, i) => {
    const o = new THREE.Vector3(); let ws = 0;
    for (let k = -R; k <= R; k++) {
      let j = i + k;
      if (j < 0 || j >= n) { if (open) continue; j = Math.min(n - 1, Math.max(0, j)); }
      o.addScaledVector(raw[j], w[k + R]); ws += w[k + R];
    }
    return clamp(o.multiplyScalar(1 / ws));
  });
  return {
    at(s, o) {
      const x = Math.min(n - 1.001, Math.max(0, (s - s0) / DS)), i = Math.floor(x), f = x - i;
      return o.copy(out[i]).lerp(out[i + 1], f);
    },
  };
}

const _up = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();

// position + attitude from the forces needed to follow the (baked, smooth) path
function pose(path, s, shot) {
  const h = 1.2;
  const v = shot.v;
  const p0 = path.at(s - h, new THREE.Vector3()), p1 = path.at(s, new THREE.Vector3()), p2 = path.at(s + h, new THREE.Vector3());
  const vel = _a.subVectors(p2, p0).normalize().multiplyScalar(v);
  // centripetal/vertical acceleration at speed v: d²p/ds² · v²
  const acc = _b.copy(p2).addScaledVector(p1, -2).add(p0).multiplyScalar((v * v) / (h * h));
  // a real quad has limited thrust (~4 g here) and never needs to fall faster than gravity on a line
  if (acc.length() > 38) acc.setLength(38);
  if (acc.y < -6.5) acc.y = -6.5;
  // the thrust must supply acceleration + gravity + drag; the quad's up axis points along it
  const thrust = _c.copy(acc).add(_up.set(0, G, 0)).addScaledVector(vel, DRAG * v);
  const tmag = thrust.length();
  _y.copy(thrust).normalize();
  _z.copy(vel).multiplyScalar(-1);
  _z.addScaledVector(_y, -_z.dot(_y)).normalize(); // forward (-z) along the velocity, square to up
  _x.crossVectors(_y, _z).normalize();
  const q = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  if (shot.roll) { // a full roll over [start, duration] seconds
    const t = s / v, [t0, d] = shot.roll;
    const k = THREE.MathUtils.smoothstep(t, t0, t0 + d);
    if (k > 0 && k < 1) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), k * Math.PI * 2));
  }
  return { pos: p1, q, vel: vel.clone(), thrust: tmag };
}

// ---------------------------------------------------------------- overlay
const ease = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

function txt(g, s, x, y, size, { color = '#fff', weight = 900, italic = true, align = 'left', alpha = 1, shadow = true, spacing = 0 } = {}) {
  g.save();
  g.globalAlpha = alpha;
  g.font = `${italic ? 'italic ' : ''}${weight} ${size}px "SF Pro Display", system-ui, -apple-system, "Segoe UI", sans-serif`;
  g.textAlign = align; g.textBaseline = 'alphabetic';
  if (spacing) g.letterSpacing = spacing + 'px';
  if (shadow) { g.shadowColor = 'rgba(0,0,0,.65)'; g.shadowBlur = size * 0.35; g.shadowOffsetY = size * 0.04; }
  g.fillStyle = color; g.fillText(s, x, y);
  g.restore();
}

function logo(g, x, y, size, alpha = 1, align = 'center') {
  g.save();
  g.font = `italic 900 ${size}px "SF Pro Display", system-ui, sans-serif`;
  const w1 = g.measureText('PRO').width, w2 = g.measureText('PILOT').width;
  const x0 = align === 'center' ? x - (w1 + w2) / 2 : x;
  g.restore();
  txt(g, 'PRO', x0, y, size, { alpha, spacing: -size * 0.02 });
  txt(g, 'PILOT', x0 + w1, y, size, { alpha, color: ACC, spacing: -size * 0.02 });
}

function drawOverlay(g, shot, t, k, si) {
  if (shot.card === 'logo') {
    const a = ease(t / 0.35), sc = 1.12 - 0.12 * ease(t / 0.5);
    g.save(); g.translate(W / 2, H / 2); g.scale(sc, sc); g.translate(-W / 2, -H / 2);
    logo(g, W / 2, H / 2 + 40, 190, a);
    txt(g, 'FPV DRONE SIMULATOR', W / 2, H / 2 + 130, 38, { align: 'center', weight: 700, italic: false, alpha: ease((t - 0.35) / 0.4), spacing: 14, color: '#c9d0d6' });
    g.restore();
    return;
  }
  if (Array.isArray(shot.card)) {
    const [l1, l2] = shot.card;
    txt(g, l1, W / 2, H / 2 - 10, 110, { align: 'center', alpha: ease(t / 0.18) });
    txt(g, l2, W / 2, H / 2 + 110, 110, { align: 'center', alpha: ease((t - BEAT) / 0.12), color: shot.accent ? ACC : '#fff' });
    return;
  }
  if (shot.title) {
    const span = shot.titleSpan || shot.dur;
    const tt = t; // montage titles stay through the next cuts (handled by titleSpan on the first shot)
    lowerThird(g, shot.title, tt, span);
  } else if (si > 0) {
    // titles spanning a montage: find the shot that started it
    let acc = 0;
    for (let j = si - 1; j >= 0; j--) {
      acc += SHOTS[j].dur;
      if (SHOTS[j].title && SHOTS[j].titleSpan) { if (acc + t < SHOTS[j].titleSpan) lowerThird(g, SHOTS[j].title, acc + t, SHOTS[j].titleSpan); break; }
      if (SHOTS[j].card || SHOTS[j].title) break;
    }
  }
  if (shot.checklist) checklist(g, shot.checklist, t);
  if (shot.end) endCard(g, t);
}

function lowerThird(g, [l1, l2], t, span) {
  const a = ease(t / 0.3) * (1 - ease((t - (span - 0.3)) / 0.3));
  const x = 120 - 40 * (1 - ease(t / 0.4)), y = H - 190;
  g.save(); g.globalAlpha = a;
  g.fillStyle = ACC; g.fillRect(x - 28, y - 78, 10, 136);
  g.restore();
  txt(g, l1, x, y, 76, { alpha: a });
  txt(g, l2, x, y + 52, 34, { alpha: a * ease((t - 0.15) / 0.3), weight: 600, italic: false, color: '#dfe5ea' });
}

function checklist(g, items, t) {
  txt(g, 'NOTHING TO INSTALL', W / 2, 250, 44, { align: 'center', weight: 800, italic: false, spacing: 10, color: ACC, alpha: ease(t / 0.3) });
  items.forEach(([a, b], i) => {
    const t0 = BEAT * (1 + i), e = ease((t - t0) / 0.25); // one item per beat
    const y = 420 + i * 190, x = W / 2 - 520 + 60 * (1 - e);
    g.save(); g.globalAlpha = e;
    g.strokeStyle = ACC; g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x, y - 30); g.lineTo(x + 24, y - 4); g.lineTo(x + 66, y - 62); g.stroke();
    g.restore();
    txt(g, a, x + 110, y - 6, 84, { alpha: e });
    txt(g, b, x + 112, y + 46, 34, { alpha: e, weight: 600, italic: false, color: '#dfe5ea' });
  });
}

function endCard(g, t) {
  const a = ease((t - 0.2) / 0.5);
  g.fillStyle = `rgba(0,0,0,${0.45 * a})`; g.fillRect(0, 0, W, H);
  logo(g, W / 2, H / 2 - 40, 170, a);
  txt(g, 'PLAY FREE IN YOUR BROWSER', W / 2, H / 2 + 60, 46, { align: 'center', weight: 800, italic: false, spacing: 8, alpha: ease((t - BEAT) / 0.3) });
  const b = ease((t - 2 * BEAT) / 0.3);
  g.save(); g.globalAlpha = b;
  const w = 860, x = W / 2 - w / 2, y = H / 2 + 110;
  g.fillStyle = ACC; roundRect(g, x, y, w, 86, 43); g.fill();
  g.restore();
  txt(g, URL_PLAY, W / 2, y + 58, 44, { align: 'center', weight: 800, italic: false, color: '#0b0d10', shadow: false, alpha: b });
  txt(g, `Open source (MIT) · ${URL_CODE}`, W / 2, y + 160, 30, { align: 'center', weight: 600, italic: false, color: '#c9d0d6', alpha: ease((t - 3 * BEAT) / 0.4) });
}

// the gameplay inside a browser window that zooms out
function drawBrowser(g, src, t) {
  const e = ease((t - 0.2) / 1.0), s = 1 - 0.27 * e;
  const w = W * s, h = H * s, x = (W - w) / 2, y = (H - h) / 2 + 40 * e;
  g.fillStyle = '#0d1014'; g.fillRect(0, 0, W, H);
  const bar = 64 * e;
  g.save();
  g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 60 * e;
  g.fillStyle = '#1d2228'; roundRect(g, x, y - bar, w, h + bar, 18 * e); g.fill();
  g.restore();
  g.save(); roundRect(g, x, y - bar, w, h + bar, 18 * e); g.clip();
  g.drawImage(src, x, y, w, h);
  if (e > 0.02) {
    g.globalAlpha = e;
    ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(x + 34 + i * 30, y - bar / 2, 9, 0, 7); g.fill(); });
    g.fillStyle = '#2c333b'; roundRect(g, x + 150, y - bar + 13, w - 300, bar - 26, (bar - 26) / 2); g.fill();
    g.fillStyle = '#e8edf1'; g.font = '500 24px system-ui, sans-serif'; g.textBaseline = 'middle';
    lockIcon(g, x + 186, y - bar / 2, 22, '#9aa5ae');
    g.fillText(URL_PLAY, x + 208, y - bar / 2 + 1);
  }
  g.restore();
}

// padlock icon (address bar), drawn as vectors: s = height in px, centred on (cx, cy)
function lockIcon(g, cx, cy, s, color) {
  const bw = s * 0.72, bh = s * 0.52, top = cy - s / 2 + s * 0.46;
  g.save();
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = s * 0.12; g.lineCap = 'round';
  g.beginPath(); // shackle
  g.moveTo(cx - bw * 0.3, top); g.lineTo(cx - bw * 0.3, top - s * 0.14);
  g.arc(cx, top - s * 0.14, bw * 0.3, Math.PI, 0);
  g.lineTo(cx + bw * 0.3, top);
  g.stroke();
  roundRect(g, cx - bw / 2, top, bw, bh, s * 0.1); g.fill(); // body
  g.restore();
}

function roundRect(g, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
