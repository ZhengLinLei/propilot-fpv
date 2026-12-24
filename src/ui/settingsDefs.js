// One list of every setting, shared by the Settings screen and the in-flight pause menu.
// live: shown in the pause menu and applied immediately while flying.
// note: short hint shown under the row.
const ONOFF = [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }];
const LEVELS = [{ id: 'off', name: 'Off' }, { id: 'low', name: 'Low' }, { id: 'medium', name: 'Medium' }, { id: 'high', name: 'High' }];

export const GROUPS = [
  { id: 'camera', name: 'Camera' },
  { id: 'hud', name: 'HUD' },
  { id: 'graphics', name: 'Graphics & audio' },
  { id: 'gameplay', name: 'Gameplay' },
];

export const SETTINGS = [
  // camera
  { k: 'fov', g: 'camera', label: 'FPV field of view', type: 'slider', min: 80, max: 150, step: 1, unit: '°', def: 118, live: true },
  { k: 'camTilt', g: 'camera', label: 'FPV camera tilt (added to the drone\'s)', type: 'slider', min: -20, max: 30, step: 1, unit: '°', def: 0, live: true },
  { k: 'motionBlur', g: 'camera', label: 'Motion blur', type: 'slider', min: 0, max: 1.5, step: 0.05, def: 0.6, live: true },
  { k: 'camShake', g: 'camera', label: 'Camera shake on impacts', type: 'toggle', def: true, live: true },
  { k: 'chaseDist', g: 'camera', label: 'Third person: distance', type: 'slider', min: 0.6, max: 6, step: 0.1, unit: ' m', def: 1.3, live: true },
  { k: 'chaseHeight', g: 'camera', label: 'Third person: height', type: 'slider', min: 0, max: 3, step: 0.05, unit: ' m', def: 0.45, live: true },
  { k: 'chaseFov', g: 'camera', label: 'Third person: field of view', type: 'slider', min: 45, max: 110, step: 1, unit: '°', def: 70, live: true },
  { k: 'chaseSmooth', g: 'camera', label: 'Third person: smoothing', type: 'slider', min: 0, max: 1, step: 0.05, def: 0.5, live: true },
  { k: 'losHeight', g: 'camera', label: 'Pilot view: eye height', type: 'slider', min: 1, max: 6, step: 0.1, unit: ' m', def: 1.6, live: true },
  { k: 'defaultView', g: 'camera', label: 'Starting camera', type: 'choice', list: [{ id: 'fpv', name: 'FPV' }, { id: 'chase', name: 'Third person' }, { id: 'los', name: 'Pilot view' }], def: 'fpv' },

  // HUD
  { k: 'osd', g: 'hud', label: 'HUD', type: 'choice', list: [{ id: 'full', name: 'Full' }, { id: 'clean', name: 'Clean (no overlay)' }], def: 'full', live: true },
  { k: 'hudScale', g: 'hud', label: 'HUD size', type: 'slider', min: 0.7, max: 1.4, step: 0.05, unit: '×', def: 1, live: true },
  { k: 'hudOpacity', g: 'hud', label: 'HUD opacity', type: 'slider', min: 0.3, max: 1, step: 0.05, def: 1, live: true },
  { k: 'horizon', g: 'hud', label: 'Artificial horizon', type: 'toggle', def: true, live: true },
  { k: 'showSticks', g: 'hud', label: 'Show sticks', type: 'toggle', def: true, live: true },
  { k: 'minimap', g: 'hud', label: 'Map (radar)', type: 'toggle', def: true, live: true },
  { k: 'minimapRange', g: 'hud', label: 'Map range', type: 'slider', min: 50, max: 400, step: 10, unit: ' m', def: 140, live: true },
  { k: 'minimapSize', g: 'hud', label: 'Map size', type: 'slider', min: 110, max: 280, step: 2, unit: ' px', def: 168, live: true },
  { k: 'showLine', g: 'hud', label: 'Racing line', type: 'toggle', def: true, live: true },
  { k: 'ghost', g: 'hud', label: 'Ghost of your best lap', type: 'toggle', def: true, live: true },
  { k: 'ghostOpacity', g: 'hud', label: 'Ghost opacity', type: 'slider', min: 0.1, max: 0.8, step: 0.02, def: 0.32, live: true },
  { k: 'deltas', g: 'hud', label: 'Split times vs ghost', type: 'toggle', def: true, live: true },
  { k: 'units', g: 'hud', label: 'Units', type: 'choice', list: [{ id: 'kmh', name: 'km/h' }, { id: 'mph', name: 'mph' }], def: 'kmh', live: true },
  { k: 'toasts', g: 'hud', label: 'Achievement notifications', type: 'toggle', def: true, live: true },
  { k: 'fps', g: 'hud', label: 'FPS counter', type: 'toggle', def: false, live: true },

  // graphics & audio
  { k: 'quality', g: 'graphics', label: 'Quality', type: 'choice', list: [{ id: 'low', name: 'Low' }, { id: 'medium', name: 'Medium' }, { id: 'high', name: 'High' }, { id: 'ultra', name: 'Ultra' }], def: 'high', live: true, note: 'Resolution changes now; shadows, grass and trees on the next map load.' },
  { k: 'brightness', g: 'graphics', label: 'Brightness', type: 'slider', min: 0.5, max: 1.8, step: 0.05, unit: '×', def: 1, live: true },
  { k: 'bloom', g: 'graphics', label: 'Bloom (glow)', type: 'toggle', def: true, live: true },
  { k: 'thermalPalette', g: 'graphics', label: 'Thermal camera colours', type: 'choice', list: [{ id: 'white', name: 'White hot' }, { id: 'black', name: 'Black hot' }, { id: 'iron', name: 'Ironbow' }], def: 'white', live: true, note: 'Press I in flight to switch day, night vision and thermal.' },
  { k: 'videoLoss', g: 'graphics', label: 'Analog video breakup', type: 'choice', list: LEVELS, def: 'medium', live: true },
  { k: 'volume', g: 'graphics', label: 'Volume', type: 'slider', min: 0, max: 1, step: 0.01, def: 0.6, live: true },

  // gameplay
  { k: 'damage', g: 'gameplay', label: 'Damage', type: 'choice', list: [{ id: 'none', name: 'Invincible' }, { id: 'realistic', name: 'Realistic' }, { id: 'hard', name: 'Hard' }], def: 'realistic', live: true },
  { k: 'wind', g: 'gameplay', label: 'Wind & gusts', type: 'choice', list: LEVELS, def: 'medium', live: true },
  { k: 'battery', g: 'gameplay', label: 'Battery sag & drain', type: 'choice', list: [{ id: 'on', name: 'Realistic' }, { id: 'off', name: 'Infinite' }], def: 'on', live: true },
  { k: 'autoReset', g: 'gameplay', label: 'Reset after crash', type: 'choice', list: [{ id: true, name: 'Automatic' }, { id: false, name: 'Manual' }], def: true, live: true },
  { k: 'tricks', g: 'gameplay', label: 'Trick score (freestyle)', type: 'toggle', def: true, live: true },
  { k: 'replayLen', g: 'gameplay', label: 'Instant replay length', type: 'choice', list: [{ id: 10, name: '10 s' }, { id: 20, name: '20 s' }, { id: 30, name: '30 s' }, { id: 60, name: '60 s' }], def: 20, live: true, note: 'Changing it clears what is recorded so far.' },
];

export const DEFAULTS = Object.fromEntries(SETTINGS.map((s) => [s.k, s.def]));

// value -> list entry for choices; toggles use On/Off over true/false
export function choiceList(def) { return def.type === 'toggle' ? ONOFF.map((o) => ({ id: o.id === 'on', name: o.name })) : def.list; }
