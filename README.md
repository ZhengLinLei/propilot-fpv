# ProPilot FPV

**A browser FPV drone simulator.** Fly a quad with real-gravity physics in ACRO, HORIZON or ANGLE mode, using your RC radio, a gamepad or the keyboard. No install needed.

▶ **Play:** https://zll.me/propilot-fpv/

Built with [Three.js](https://threejs.org) and [Vite](https://vitejs.dev).

---

## Features

**Flight**
- Quad physics stepped at 500 Hz: thrust and drag, propwash, ground effect, wind and gusts, and a battery that sags and drains as you fly.
- ACRO, HORIZON and ANGLE flight modes with Betaflight-style rates.
- Betaflight-like arming rules (throttle down, quad level), turtle mode to flip back over after a crash, and a beeper.
- Analog video breakup with distance and obstacles.
- FPV, third-person and pilot (line-of-sight) cameras.

**Maps (20)**
- **Freestyle & racing (9):** Sawmill Valley, Green Lake Park, Industrial Harbor, Frostpeak Resort, Coral Bay, Red Rock Canyon, Metro Heights, Ashfield Ruins and Redline Raceway.
- Every map is free flight. Each has 1–3 timed circuits that start when you fly through the start ring or land on the start pad.
- Freestyle trick scoring with combos: flips, rolls, power loops, dives, proximity and stunt gaps.
- **Military training ranges (6):** mission-based target practice against decommissioned vehicles.
- **Hunt maps (5):** Night Pines, Mistwood, Dune Sea, Scorpion Gorge and Oasis Outpost. Forests and deserts where soldiers of a fictional enemy force patrol, crawl, climb and hide. Find them and dive your one-way drone into them. They hear you coming and run for cover.
- **Night vision and thermal camera** on every map: switch with **I**. The thermal palette (white hot, black hot or iron) is in the settings.

**Drones**
- Eleven presets in many styles, each customizable in the hangar:
  - racing: Racer 5", Spec Racer 4S;
  - freestyle: Freestyle 5", Deadcat 5", Bando Basher 5", Toothpick 3";
  - indoor and cinematic: Tiny Whoop 65, Cinewhoop 3.5", X8 Cinelifter (coaxial, 8 motors);
  - long range: Long Range 7", Heavy Lifter 10".
  - **Simplified:** pick frame, motors, props, battery and camera.
  - **Advanced:** physics sliders.
  - **Rates:** stick response.
- Swap drones in flight from the pause menu or with **V**.

**Racing & replay**
- **Ghost** of your best lap on every circuit, with split times at each gate.
- **Instant replay** of the last 10–60 s, with chase, cinematic orbit, FPV and tripod cameras and seek and speed controls.
- Best laps and records are saved per circuit.

**Pilot profile**
- Career stats: flight time, distance, top speed, laps, crashes and more.
- 21 achievements.

**Settings you can change mid-flight**
- The pause menu changes these while you see the result behind it:
  - **Camera:** FPV field of view, FPV camera tilt, third-person distance, height and smoothing.
  - **HUD:** size, opacity, clean mode, radar map, ghost, racing line and FPS counter.
  - **Graphics & audio:** quality, brightness, bloom, video breakup and volume.
  - **Gameplay:** wind, battery, damage and replay length.

## Controls

| Key | Action |
|---|---|
| **E** | Arm / disarm |
| **W / S** | Throttle up / down (held) · **Space** boost · **X** cut |
| **A / D** | Yaw |
| **Arrows** | Pitch / roll |
| **M** | Cycle flight mode |
| **C** | Cycle camera |
| **V** | Next drone |
| **I** | Day / night vision / thermal camera |
| **R** | Reset / restart circuit |
| **F** | Turtle mode |
| **B** | Beeper (hold) |
| **J** | Return to home: climbs, flies back, lands and disarms (roll or pitch takes over) |
| **Y** | Instant replay |
| **K** | Screenshot |
| **N** | Map (radar) on / off |
| **H** | Show all controls |
| **Esc / P** | Pause & settings |

The keyboard works, but an RC radio or a gamepad is much better.

## Using an RC radio

Any radio that works as a USB joystick works here, including RadioMaster, TBS, Jumper and others on EdgeTX / OpenTX:

1. Connect the radio over USB and choose **USB Joystick (HID)**. You can also set *Radio setup → USB mode → Joystick* so it doesn't ask.
2. Open the game in **Chrome, Edge or Firefox**, click the page, and move a stick. Browsers only show a controller to a page once it has sent some input.
3. Go to **Controller → Calibrate** to map the sticks.
4. Press **Set up step by step** (there, or in flight under *Pause → Controls*) and flip each switch when asked: ARM, flight mode, buzzer, turtle and return to home.
5. If a switch does nothing, the radio isn't sending it. In *Model → Mixes*, add a line on CH5, CH6, CH7… with the switch (SA, SB, SC…) as its source.

> **Safari doesn't work with radios.** It only recognizes console gamepads (Xbox, PlayStation) and has no WebHID, so the page cannot read a generic USB joystick. Use Chrome, Edge or Firefox.

Gamepads use Mode 2 by default: left stick throttle/yaw, right stick pitch/roll, **RB** arm.

## Run locally

Requires Node.js 18 or later.

```bash
npm install
npm run dev       # http://localhost:5173
```

```bash
npm run build     # production build in dist/
npm run preview   # serve the build
```

## Deploy

On every push to `main`, the workflow `.github/workflows/deploy.yml` builds the game and publishes it to GitHub Pages. Enable it once under **Settings → Pages → Source: GitHub Actions**.

The build uses relative paths (`base: './'`), so it works at any URL.

## Project structure

```
src/
  main.js        app, persistence, main loop
  flight.js      a flight session: physics, circuits, cameras, live settings
  core/          renderer, input (radio/gamepad/keyboard), audio, collision, weather, video link
  drone/         parts catalog, physics, 3D model
  world/         maps (data-driven), terrain, vegetation, gates, structures, traffic
  game/          tricks, missions, replay & ghost recorder, pilot profile
  ui/            menus, HUD, radar map, settings list
public/          textures and map cover images
```

For contribution conventions (adding maps, settings, input actions and covers), see [AGENTS.md](AGENTS.md).

## Credits

- Ground and material textures: [Poly Haven](https://polyhaven.com), CC0. See `public/tex/LICENSE.txt`.
- Everything else (3D models, maps, sounds, UI) is generated in code.
- Trailer music: "53" by Kevin Graham (`trailer/music.m4a`, used to build the trailer). It is a third-party track and is not covered by this project's MIT license.

All progress (settings, records, ghosts, achievements) is saved only in your browser's local storage.

## License

[MIT](LICENSE) © 2026 Zheng Lin Lei. The Poly Haven textures in `public/tex/` are CC0 (public domain).
