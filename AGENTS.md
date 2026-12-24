# AGENTS.md — ProPilot FPV

Instructions for coding agents working on this repository.

## What this is

ProPilot FPV is a browser FPV drone simulator built with **Three.js + Vite** (plain ES modules, no framework, no TypeScript). The goal is to feel like a real FPV sim: realistic rendering, real-gravity quad physics, gamepad / RC radio (USB joystick) support, and ACRO / HORIZON / ANGLE flight modes.

Maps come in two kinds:
- **Freestyle & racing**: every map is freestyle. It has 1–3 circuits, and a circuit starts when you fly through its start ring or land on its start pad.
- **Military training ranges**: kamikaze and strike training missions against decommissioned targets. The hunt maps (`hunt: true`) add soldiers of a fictional enemy force.

The player picks only a map to fly. The drone is swapped during flight, from the pause menu or with the **V** key.

## Commands

```bash
npm install
npm run dev      # vite dev server (http://localhost:5173)
npm run build    # production build into dist/
npm run preview  # serve dist/
```

There are no tests and no linter. The check is `npm run build` (it must print `✓ built`) plus running the game.

## Layout

```
src/
  main.js            app object, settings/drones/records persistence, main loop, flight start/exit
  flight.js          one flight session: physics stepping, circuits & laps, cameras, events, live settings (onSetting)
  garage.js          hangar 3D view and drone thumbnails
  core/              renderer (post FX, quality), input (gamepad/radio/keyboard, calibration), audio,
                     collision world, weather (wind, battery), analog video link, textures, noise
  drone/             catalog.js (parts, presets, stats), physics.js (QuadSim, MODES, rates), model.js (3D drone)
  world/             maps.js (MAPS array + buildMap), maps/*.js (one file per map), terrain, vegetation,
                     gates, freestyle structures, traffic cars, environment
  game/              tricks (freestyle scoring), missions + targets + fx (military ranges),
                     recorder (instant replay + ghost laps), profile (career stats + achievements)
  ui/                screens.js (all menus + pause), hud.js, minimap.js, settingsDefs.js
public/covers/       menu cover image per map (real renders of the map, see below)
public/tex/          CC0 Poly Haven textures (see public/tex/LICENSE.txt)
```

## Conventions

- **Keep content data-driven.** Maps are entries in the `MAPS` array in `src/world/maps.js`, with each larger map in its own file under `src/world/maps/`. Drones and parts live in `src/drone/catalog.js`. New content should not need changes to the engine code. A map/track editor is planned.
- **Drone presets:** add new ones at the end of `PRESETS`. Saved drone slots match presets by index, and players who already have saved drones get the new presets appended. A frame's `style`, `coax`, `k` and `plastic` fields choose its 3D shape in `src/drone/model.js`.
- **Settings have one source of truth: `src/ui/settingsDefs.js`.**
  - Each entry sets its key, group, type (`slider` / `choice` / `toggle`), default and `live` flag.
  - Both the Settings screen and the pause menu are built from this list. Defaults come from `DEFAULTS`.
  - Change a setting with `app.setSetting(k, v)`, which saves it and calls `flight.onSetting(k, v)`.
  - A `live` setting must take effect immediately while flying, including while paused. Values read every frame need nothing extra. Anything cached at load time must be rebuilt in `Flight.onSetting`.
- **Persistence is `localStorage` only.** All keys use the `propilot.` prefix and carry a version: `settings.v1`, `drones.v1`, `records.v2`, `input.v1`, `tricks.v1`, `missions.v1`, `profile.v1` and `ghosts.v1`. If you change a stored shape, bump the version or migrate the old data (see `Input.mappingFor`).
- **Input actions:**
  - Add new actions to `ACTIONS` in `src/core/input.js`. Give them a default button, using `-1` when there is none, in both `defaultMapping` branches.
  - Radio switches are in `m.switches` (`axis` or `btn`, plus `invert`) and every action gets one. Actions in `STATES` follow the switch position and send `id:on` / `id:off`; the others fire once. `bindPanel` in `screens.js` assigns them by movement.
  - Add any keyboard key to `keyEvent`.
  - Handle the action in `Flight.handleEvent`.
  - Update the controls list in `Hud` (shown with the **H** key).
- **UI text is in English.** Menus are template strings in `src/ui/screens.js`. Escape user text with `esc()`.
- **Visuals must be original.** They can be inspired by commercial FPV sims, but must not copy their art, names or levels. Only use textures and assets with a clear license (CC0 preferred), and credit them in `public/tex/LICENSE.txt`.
- **Physics runs at a fixed 500 Hz** (`STEP` in `flight.js`). Keep per-step work cheap. Rendering and HUD work happen once per frame.
- **Performance:** avoid allocating inside per-frame code. Reuse module-level `THREE.Vector3` / `Quaternion` scratch objects, as the existing code does.
- **Military content:** keep it framed as game training ranges against decommissioned targets, or hunts for soldiers of a fictional enemy force. No real armies, flags or insignia, and no gore. Do not add real-world tactical, weapon or electronic-warfare detail beyond what a game needs.

## Soldiers and camera vision

- Soldiers (`src/game/soldiers.js`) are mission targets with `type: 'soldier'`. `pts` is one point (hiding) or a path (patrol, `loop` optional). `gait` is `walk`, `run`, `sneak` or `crawl`; `idle` is `stand`, `crouch` or `prone`. `climb: { h, yaw }` goes up and down a trunk or ladder at `pts[0]`, and `y` fixes the floor height on a roof. Steep ground on a path is climbed. Put tree climbers on `broad` trees: pine branches hide them.
- Mission `markers`: `'near'`, `false`, or `'spot'` (a marker appears once the camera has had a clear view of the target).
- `flight.vision` is `off`, `night` or `thermal` (the shader is in `FINAL_FRAG` in `src/core/renderer.js`). A map sets its starting mode with `vision`, and its sensor gain with `env.visionGain`. `env.night: true` gives a night sky and moonlight.
- Anything that should glow in thermal needs `setThermal(k)`, or a very bright material such as a fire.
- A cover can show a mission: `cover.mission` (index), `cover.advance` (seconds to run it first) and `cover.vision`.

## Deploying (GitHub Pages)

`.github/workflows/deploy.yml` builds and publishes `dist/` to GitHub Pages on every push to `main`. It needs the repository's *Settings → Pages → Source* set to **GitHub Actions**, once.

`vite.config.js` uses `base: './'`, so the build works under `https://<user>.github.io/<repo>/`. Reference files in `public/` through `import.meta.env.BASE_URL`, never with an absolute `/path`.

## Map covers

The menu covers in `public/covers/<id>.jpg` must be real renders of each map. After changing how a map looks, regenerate its cover in the dev server's browser console:

```js
await __app.captureCovers()        // every map
await __app.captureCovers([3, 4])  // by MAPS index
```

These renders are saved through the dev-only `/__cover` endpoint in `vite.config.js`.

## Trailer

`src/dev/trailer.js` renders the gameplay trailer with the game's own renderer. It is a dev-only module and is never bundled.
- The shot list is `SHOTS`. The drone's attitude in each shot comes from the forces needed to follow the racing line.
- Shots with `gp` are gameplay: the game runs with its real HUD, and only the physics step is replaced by the shot's path. The HUD is HTML, so those frames are page screenshots.
- Render every frame with the dev server running: `node trailer/capture.mjs [http://localhost:5174]`. It drives headless Chrome over the DevTools protocol (Node 22, no dependencies). It draws the cinematic shots through `/__frame` into `trailer/frames/` and screenshots the gameplay shots. `--only-gameplay` redoes just those.
- For a quick look from the dev server console: `const t = await import('/src/dev/trailer.js'); await t.sheet(__app, from, to)` saves a contact sheet of the cinematic shots as `trailer/frames/99999.jpg` (delete it before encoding).
- The soundtrack is `trailer/music.m4a`, an excerpt of a third-party track that starts on a downbeat. Shot lengths in `SHOTS` are written in its beats (`b(n)` = n × `BEAT`), so keep cuts on whole beats.
- `bash trailer/build.sh` encodes `trailer/propilot-trailer.mp4` from the frames and `music.m4a` at high quality.
- The music is committed so the trailer can be rebuilt; the frames and the MP4 are git-ignored. The music is a third-party track, not covered by the MIT license (credited in the README).

## Verifying changes

- `window.__app` exposes the app. `__app.settings.lastMap = i; await __app.startFlight()` loads a map, and `__app.flight` is the running session.
- `requestAnimationFrame` does not run when the browser tab is hidden. In that case, advance the game manually with `__app.flight.update(1/60)` in a loop.
- To test circuit or ghost logic without flying, replace `flight.sim.step` with a function that moves `sim.pos` to a target. Gate crossings are checked against the position before and after the physics step, so moving the drone between frames does not count.
- Test data goes into that origin's `localStorage`. Use a different port, or clear the `propilot.*` keys afterwards.
- `.claude/launch.json` has two dev server configs: `propilot` on port 5173 and `propilot-alt` on port 5174. Use the second one when another session is already using 5173.
