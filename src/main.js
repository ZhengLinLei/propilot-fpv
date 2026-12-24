import './styles.css';
import { Renderer } from './core/renderer.js';
import { setAnisotropy } from './core/textures.js';
import { Input } from './core/input.js';
import { Audio } from './core/audio.js';
import { Garage } from './garage.js';
import { UI } from './ui/screens.js';
import { Flight } from './flight.js';
import { PRESETS, clonePreset } from './drone/catalog.js';
import { MAPS } from './world/maps.js';
import { Profile } from './game/profile.js';
import { DEFAULTS } from './ui/settingsDefs.js';

const SETTINGS_KEY = 'propilot.settings.v1';
const DRONES_KEY = 'propilot.drones.v1';
const RECORDS_KEY = 'propilot.records.v2';

const defaults = { ...DEFAULTS, lastMap: 0, lastDrone: 0, lastMode: 'ACRO' };

function load(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; }
}

const app = {
  settings: { ...defaults, ...load(SETTINGS_KEY, {}) },
  drones: load(DRONES_KEY, null) || PRESETS.map((_, i) => clonePreset(i)),
  records: load(RECORDS_KEY, {}),
  thumbs: [],
  mode: 'boot',
  flight: null,
};
if (app.drones.length < PRESETS.length) for (let i = app.drones.length; i < PRESETS.length; i++) app.drones.push(clonePreset(i));

const renderer = (app.renderer = new Renderer(document.getElementById('gl')));
renderer.setQuality(app.settings.quality);
setAnisotropy(Math.min(8, renderer.r.capabilities.getMaxAnisotropy()));
app.input = new Input();
app.audio = new Audio();
app.audio.setVolume(app.settings.volume);
app.garage = new Garage(renderer);
app.ui = new UI(app);
app.profile = new Profile();
app.profile.allowToast = () => app.settings.toasts !== false;
app.profile.onToast = () => app.audio.beep(1320, 0.12, 'triangle', 0.1);
const fpsEl = document.createElement('div');
fpsEl.className = 'fps';
document.body.appendChild(fpsEl);
let fpsN = 0, fpsT = 0;

app.saveSettings = () => localStorage.setItem(SETTINGS_KEY, JSON.stringify(app.settings));
// change one setting and apply it at once (menus and the in-flight pause menu)
app.setSetting = (k, v) => {
  app.settings[k] = v;
  app.saveSettings();
  if (k === 'volume') app.audio.setVolume(v);
  if (k === 'quality') { renderer.setQuality(v); renderer.resetHistory(); }
  app.flight?.onSetting(k, v);
};
app.saveDrones = () => localStorage.setItem(DRONES_KEY, JSON.stringify(app.drones));
app.refreshThumb = (i) => {
  app.thumbs[i] = app.garage.thumbnail(app.drones[i]);
  app.garage.setDrone(app.drones[app.settings.lastDrone] || app.drones[0]);
};

app.startFlight = async () => {
  const s = app.settings;
  app.audio.ensure();
  app.mode = 'loading';
  app.ui.loading('Loading…');
  try {
    app.flight?.dispose();
    const f = new Flight(app, { mapIndex: s.lastMap, droneIndex: Math.min(s.lastDrone, app.drones.length - 1), mode: s.lastMode });
    await f.load((msg) => app.ui.loading(msg));
    app.flight = f;
    app.ui.flightHud();
    if (f.missions) { f.paused = true; app.ui.missionBoard(); }
    app.input.resync(); app.input.takeEvents();
    app.mode = 'flight';
  } catch (e) {
    console.error(e);
    alert('Failed to load map: ' + e.message);
    app.ui.menu();
  }
};

// Dev helper: render each map from its cover viewpoint and save to public/covers/<id>.jpg (vite dev only).
app.captureCovers = async (which = MAPS.map((_, i) => i)) => {
  const done = [];
  for (const i of which) {
    app.settings.lastMap = i;
    await app.startFlight();
    const f = app.flight;
    f.camOverride = MAPS[i].cover;
    f.view = 'chase';
    f.hud.el.style.display = 'none';
    // covers with soldiers in them: run a mission and use the map's own camera sensor
    const cv = MAPS[i].cover;
    if (cv.mission !== undefined) { app.ui.overlay?.remove(); app.ui.overlay = null; f.missions.start(cv.mission); f.paused = false; for (let k = 0; k < (cv.advance || 0) * 30; k++) f.missions.update(1 / 30); }
    f.setVision(cv.vision || 'off');
    await new Promise((r) => setTimeout(r, MAPS[i].id === 'ruins' ? 9000 : 2500));
    const tr = f.map.traffic;
    if (tr) {
      let car = null;
      for (let k = 0; k < 300 && !car; k++) { await new Promise((r) => setTimeout(r, 50)); car = tr.cars.find((c) => Math.abs(c.beta) > 0.42); }
      car = car || tr.cars[0];
      const follow = () => { const p = car.group.position, y = car.group.rotation.y - car.beta;
        f.camOverride = { pos: [p.x - Math.sin(y) * 9 + Math.cos(y) * 5 * Math.sign(car.beta), p.y + 2.6, p.z - Math.cos(y) * 9 - Math.sin(y) * 5 * Math.sign(car.beta)], look: [p.x + Math.sin(y) * 4, p.y + 0.9, p.z + Math.cos(y) * 4], fov: 52 }; };
      const iv = setInterval(follow, 10); await new Promise((r) => setTimeout(r, 700)); clearInterval(iv); follow();
    }
    f.render(1 / 60);
    const blob = await new Promise((r) => renderer.r.domElement.toBlob(r, 'image/jpeg', 0.86));
    await fetch('/__cover?id=' + MAPS[i].id, { method: 'POST', body: blob });
    done.push(MAPS[i].id);
    app.exitFlight();
  }
  return done;
};

app.exitFlight = () => {
  app.flight?.dispose();
  app.flight = null;
  app.audio.motor(0, 0, false, false);
  app.audio.buzzer(false);
  app.audio.staticNoise(0);
  renderer.resetHistory();
  app.ui.menu();
};

app.onRaceFinished = (f, c, r) => {
  const id = MAPS[f.mapIndex].id;
  const recMap = (app.records[id] ??= {});
  const rec = (recMap[c.id] ??= {});
  const best = Math.min(...r.lapTimes);
  let isRecord = false;
  if (!rec.bestLap || best < rec.bestLap) { rec.bestLap = best; isRecord = true; }
  if (!rec.bestTotal || r.total < rec.bestTotal) rec.bestTotal = r.total;
  localStorage.setItem(RECORDS_KEY, JSON.stringify(app.records));
  f.paused = true;
  app.ui.results(c, r, isRecord);
};

app.input.onConnect = (pad, on) => {
  if (on && app.mode === 'menu' && app.ui.screen === 'menu') app.ui.menu();
};

// boot: drone thumbnails, then menu
app.ui.loading('Preparing hangar…');
requestAnimationFrame(() => {
  for (let i = 0; i < app.drones.length; i++) app.thumbs[i] = app.garage.thumbnail(app.drones[i]);
  app.garage.loadSpareProps(app.drones);
  app.garage.setDrone(app.drones[app.settings.lastDrone] || app.drones[0]);
  app.ui.menu();
  requestAnimationFrame(loop);
});

let last = performance.now();
function loop(now) {
  const rawDt = (now - last) / 1000;
  const dt = Math.min(0.1, rawDt);
  last = now;
  fpsN++; fpsT += rawDt;
  if (fpsT >= 0.5) { fpsEl.textContent = `${Math.round(fpsN / fpsT)} FPS`; fpsN = 0; fpsT = 0; }
  fpsEl.style.display = app.settings.fps ? '' : 'none';
  if (app.mode === 'trailer') { requestAnimationFrame(loop); return; } // src/dev/trailer.js draws every frame itself
  if (app.mode === 'flight' && app.flight) {
    app.flight.update(dt);
  } else {
    const g = app.garage;
    const W = Math.max(1, innerWidth), H = Math.max(1, innerHeight);
    if (app.ui.screen === 'menu') g.camera.setViewOffset(W, H, -W * 0.18, 0, W, H);
    else g.camera.clearViewOffset();
    g.controls.enabled = app.mode === 'garage';
    g.update(dt, { auto: app.mode !== 'garage', spinProps: app.ui.screen === 'menu' });
    g.render();
    app.ui.tick(dt);
  }
  requestAnimationFrame(loop);
}

window.__app = app;
