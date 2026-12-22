// Component catalog, the default drones, and conversion to physics parameters.

// Frame fields used by the 3D model: style ('x' | 'whoop' | 'deadcat' | 'toothpick'), coax (8 motors, two per arm),
// k (scale of the camera, stack and other parts), plastic (one-piece moulded frame), elec (FC, cam, VTX and wiring, g).
// rec is the build the hangar switches to when parts no longer fit the frame.
export const FRAMES = [
  { id: 'strike5', name: '5" Strike X', type: 'race', size: 5, weight: 108, wheelbase: 0.218, stretch: 1.22, thick: 0.005, duct: false, aero: 1.08, plate: [0.036, 0.11] },
  { id: 'squash5', name: '5" Squash Freestyle', type: 'freestyle', size: 5, weight: 136, wheelbase: 0.226, stretch: 1.0, thick: 0.006, duct: false, aero: 0.94, plate: [0.044, 0.1] },
  { id: 'whoop35', name: '3.5" Cinewhoop Duct', type: 'cinewhoop', size: 3.5, weight: 122, wheelbase: 0.152, stretch: 1.0, thick: 0.003, duct: true, aero: 0.62, plate: [0.05, 0.075] },
  { id: 'lr7', name: '7" Long Range', type: 'longrange', size: 7, weight: 170, wheelbase: 0.31, stretch: 1.06, thick: 0.0055, duct: false, aero: 0.92, plate: [0.042, 0.13] },
  { id: 'tw65', name: '65mm Tiny Whoop', type: 'whoop', style: 'whoop', size: 1.2, weight: 7, wheelbase: 0.065, stretch: 1.0, thick: 0.0018, duct: true, plastic: true, aero: 0.55, plate: [0.026, 0.03], k: 0.42, elec: 5,
    rec: { motor: '0802-22000', prop: '31mm', battery: '1s300' } },
  { id: 'tp3', name: '3" Toothpick', type: 'toothpick', style: 'toothpick', size: 3, weight: 24, wheelbase: 0.13, stretch: 1.0, thick: 0.0025, duct: false, aero: 1.1, plate: [0.026, 0.05], k: 0.62, elec: 14,
    rec: { motor: '1303-5500', prop: '3018', battery: '3s450' } },
  { id: 'dc5', name: '5" Deadcat Freestyle', type: 'freestyle', style: 'deadcat', size: 5, weight: 140, wheelbase: 0.23, stretch: 1.0, thick: 0.006, duct: false, aero: 0.94, plate: [0.044, 0.11] },
  { id: 'x8c5', name: '5" X8 Cinelifter', type: 'cinelifter', coax: true, size: 5, weight: 190, wheelbase: 0.25, stretch: 1.0, thick: 0.006, duct: false, aero: 0.78, plate: [0.05, 0.12], elec: 52,
    rec: { motor: '2306-1750', prop: '5143', battery: '6s2200' } },
  { id: 'hl10', name: '10" Heavy Lifter', type: 'longrange', size: 10, weight: 360, wheelbase: 0.44, stretch: 1.04, thick: 0.007, duct: false, aero: 0.85, plate: [0.06, 0.17], k: 1.2, elec: 60,
    rec: { motor: '3115-640', prop: '1050', battery: '6s6000li' } },
];

export const MOTORS = [
  { id: '0802-22000', name: '0802 - 22000kv', stator: 8, h: 2, kv: 22000, weight: 2.1, eff: 0.7, color: '#c0c4ca' },
  { id: '1303-5500', name: '1303.5 - 5500kv', stator: 13, h: 3.5, kv: 5500, weight: 6.5, eff: 0.62, color: '#21d4fd' },
  { id: '1404-4600', name: '1404 - 4600kv', stator: 14, h: 4, kv: 4600, weight: 9.5, eff: 0.6, color: '#e23b3b' },
  { id: '2207-1900', name: '2207 - 1900kv', stator: 22, h: 7, kv: 1900, weight: 33, eff: 0.78, color: '#6b4cff' },
  { id: '2207-2550', name: '2207 - 2550kv', stator: 22, h: 7, kv: 2550, weight: 33, eff: 0.75, color: '#ff8a00' },
  { id: '2306-1750', name: '2306 - 1750kv', stator: 23, h: 6, kv: 1750, weight: 31, eff: 0.79, color: '#1f9bff' },
  { id: '2806-1300', name: '2806.5 - 1300kv', stator: 28, h: 6.5, kv: 1300, weight: 48, eff: 0.8, color: '#9aa3ad' },
  { id: '3115-640', name: '3115 - 640kv', stator: 31, h: 15, kv: 640, weight: 78, eff: 0.82, color: '#2a2d33' },
];

export const PROPS = [
  { id: '31mm', name: '31mm 4-blade', size: 1.22, pitch: 0.9, blades: 4, weight: 0.25 },
  { id: '3018', name: '3" 3018 2-blade', size: 3, pitch: 1.8, blades: 2, weight: 1.6 },
  { id: '3528', name: '3.5" 3528 tri', size: 3.5, pitch: 2.8, blades: 3, weight: 2.6 },
  { id: '5143', name: '5" 5143 tri', size: 5, pitch: 4.3, blades: 3, weight: 4.3 },
  { id: '5146', name: '5.1" 5146 race', size: 5.1, pitch: 4.6, blades: 3, weight: 4.5 },
  { id: '5035', name: '5" 5035 2-blade', size: 5, pitch: 3.5, blades: 2, weight: 3.6 },
  { id: '7035', name: '7" 7035 tri', size: 7, pitch: 3.5, blades: 3, weight: 7.5 },
  { id: '1050', name: '10" 1050 2-blade', size: 10, pitch: 5, blades: 2, weight: 16 },
];

export const BATTERIES = [
  { id: '1s300', name: '1S 300mAh', cells: 1, mah: 300, weight: 8, dims: [0.012, 0.007, 0.05] },
  { id: '3s450', name: '3S 450mAh', cells: 3, mah: 450, weight: 40, dims: [0.018, 0.017, 0.052] },
  { id: '4s650', name: '4S 650mAh', cells: 4, mah: 650, weight: 80, dims: [0.03, 0.022, 0.058] },
  { id: '4s850', name: '4S 850mAh', cells: 4, mah: 850, weight: 102, dims: [0.033, 0.026, 0.062] },
  { id: '6s1100', name: '6S 1100mAh', cells: 6, mah: 1100, weight: 182, dims: [0.035, 0.034, 0.075] },
  { id: '6s1400', name: '6S 1400mAh', cells: 6, mah: 1400, weight: 228, dims: [0.037, 0.04, 0.078] },
  { id: '6s2200', name: '6S 2200mAh', cells: 6, mah: 2200, weight: 335, dims: [0.042, 0.045, 0.1] },
  { id: '6s6000li', name: '6S2P 6000mAh Li-ion', cells: 6, mah: 6000, weight: 610, dims: [0.084, 0.044, 0.078] },
];

export const HDCAMS = [
  { id: 'none', name: 'None', weight: 0 },
  { id: 'mini', name: 'Mini action cam', weight: 30 },
  { id: 'full', name: 'Full action cam', weight: 125 },
];

export const PID_BEHAVIORS = [
  { id: 'perfect', name: 'Perfect', tau: 0.007 },
  { id: 'responsive', name: 'Responsive', tau: 0.016 },
  { id: 'smooth', name: 'Smooth', tau: 0.032 },
  { id: 'floaty', name: 'Floaty', tau: 0.06 },
];
export const PROPWASH = [
  { id: 'none', name: 'None', amp: 0 },
  { id: 'low', name: 'Low', amp: 0.35 },
  { id: 'medium', name: 'Medium', amp: 0.7 },
  { id: 'high', name: 'High', amp: 1.15 },
];

export const ELECTRONICS_WEIGHT = 38; // FC/ESC stack, FPV camera, VTX, wiring (frames can override with `elec`)

export const COLOR_SWATCHES = ['#ffb000', '#ff5a1f', '#ff2d6f', '#b44cff', '#3d6bff', '#21d4fd', '#2bff88', '#c6ff3d', '#ffffff', '#1c1c1c'];

const defaultRates = () => ({
  roll: { center: 200, max: 670, expo: 0.54 },
  pitch: { center: 200, max: 670, expo: 0.54 },
  yaw: { center: 200, max: 500, expo: 0.3 },
  angleMax: 55,
});

export const PRESETS = [
  {
    id: 'racer', name: 'Racer 5"', mode: 'simple',
    parts: { frame: 'strike5', motor: '2207-1900', prop: '5146', battery: '6s1100', hdcam: 'none' },
    colors: { tpu: '#ffb000', prop: '#ff5a1f', led: '#ffb000' },
    camAngle: 32, pid: 'responsive', propwash: 'low',
    rates: defaultRates(),
  },
  {
    id: 'freestyle', name: 'Freestyle 5"', mode: 'simple',
    parts: { frame: 'squash5', motor: '2306-1750', prop: '5143', battery: '6s1400', hdcam: 'mini' },
    colors: { tpu: '#21d4fd', prop: '#b44cff', led: '#21d4fd' },
    camAngle: 25, pid: 'responsive', propwash: 'medium',
    rates: { ...defaultRates(), roll: { center: 180, max: 800, expo: 0.45 }, pitch: { center: 180, max: 800, expo: 0.45 } },
  },
  {
    id: 'cinewhoop', name: 'Cinewhoop 3.5"', mode: 'simple',
    parts: { frame: 'whoop35', motor: '1404-4600', prop: '3528', battery: '4s850', hdcam: 'mini' },
    colors: { tpu: '#2bff88', prop: '#ffffff', led: '#2bff88' },
    camAngle: 12, pid: 'smooth', propwash: 'medium',
    rates: { ...defaultRates(), roll: { center: 150, max: 520, expo: 0.4 }, pitch: { center: 150, max: 520, expo: 0.4 }, yaw: { center: 150, max: 380, expo: 0.2 } },
  },
  // New presets go at the end: saved drone slots are matched to presets by index.
  {
    id: 'tinywhoop', name: 'Tiny Whoop 65', mode: 'simple',
    parts: { frame: 'tw65', motor: '0802-22000', prop: '31mm', battery: '1s300', hdcam: 'none' },
    colors: { tpu: '#ff2d6f', prop: '#ffffff', led: '#ff2d6f' },
    camAngle: 18, pid: 'responsive', propwash: 'low',
    rates: { ...defaultRates(), roll: { center: 170, max: 720, expo: 0.35 }, pitch: { center: 170, max: 720, expo: 0.35 }, yaw: { center: 170, max: 600, expo: 0.2 } },
  },
  {
    id: 'toothpick', name: 'Toothpick 3"', mode: 'simple',
    parts: { frame: 'tp3', motor: '1303-5500', prop: '3018', battery: '3s450', hdcam: 'none' },
    colors: { tpu: '#c6ff3d', prop: '#21d4fd', led: '#c6ff3d' },
    camAngle: 25, pid: 'perfect', propwash: 'low',
    rates: { ...defaultRates(), roll: { center: 190, max: 760, expo: 0.45 }, pitch: { center: 190, max: 760, expo: 0.45 } },
  },
  {
    id: 'spec4s', name: 'Spec Racer 4S', mode: 'simple',
    parts: { frame: 'strike5', motor: '2207-2550', prop: '5146', battery: '4s850', hdcam: 'none' },
    colors: { tpu: '#ff5a1f', prop: '#ffb000', led: '#ff5a1f' },
    camAngle: 38, pid: 'perfect', propwash: 'none',
    rates: { ...defaultRates(), roll: { center: 220, max: 700, expo: 0.5 }, pitch: { center: 220, max: 700, expo: 0.5 } },
  },
  {
    id: 'deadcat', name: 'Deadcat 5"', mode: 'simple',
    parts: { frame: 'dc5', motor: '2306-1750', prop: '5143', battery: '6s1400', hdcam: 'full' },
    colors: { tpu: '#b44cff', prop: '#c6ff3d', led: '#b44cff' },
    camAngle: 28, pid: 'responsive', propwash: 'medium',
    rates: { ...defaultRates(), roll: { center: 180, max: 820, expo: 0.48 }, pitch: { center: 180, max: 820, expo: 0.48 } },
  },
  {
    id: 'basher', name: 'Bando Basher 5"', mode: 'simple',
    parts: { frame: 'squash5', motor: '2207-1900', prop: '5035', battery: '6s1100', hdcam: 'none' },
    colors: { tpu: '#1c1c1c', prop: '#ff2d6f', led: '#ff2d6f' },
    camAngle: 30, pid: 'responsive', propwash: 'high',
    rates: { ...defaultRates(), roll: { center: 200, max: 900, expo: 0.5 }, pitch: { center: 200, max: 900, expo: 0.5 }, yaw: { center: 200, max: 650, expo: 0.3 } },
  },
  {
    id: 'cinelifter', name: 'X8 Cinelifter', mode: 'simple',
    parts: { frame: 'x8c5', motor: '2306-1750', prop: '5143', battery: '6s2200', hdcam: 'full' },
    colors: { tpu: '#ffffff', prop: '#1c1c1c', led: '#ffffff' },
    camAngle: 10, pid: 'smooth', propwash: 'low',
    rates: { ...defaultRates(), roll: { center: 120, max: 420, expo: 0.35 }, pitch: { center: 120, max: 420, expo: 0.35 }, yaw: { center: 110, max: 300, expo: 0.2 } },
  },
  {
    id: 'longrange', name: 'Long Range 7"', mode: 'simple',
    parts: { frame: 'lr7', motor: '2806-1300', prop: '7035', battery: '6s2200', hdcam: 'mini' },
    colors: { tpu: '#ffb000', prop: '#3d6bff', led: '#ffb000' },
    camAngle: 20, pid: 'smooth', propwash: 'low',
    rates: { ...defaultRates(), roll: { center: 150, max: 560, expo: 0.4 }, pitch: { center: 150, max: 560, expo: 0.4 }, yaw: { center: 140, max: 400, expo: 0.25 } },
  },
  {
    id: 'heavylift', name: 'Heavy Lifter 10"', mode: 'simple',
    parts: { frame: 'hl10', motor: '3115-640', prop: '1050', battery: '6s6000li', hdcam: 'full' },
    colors: { tpu: '#21d4fd', prop: '#ffffff', led: '#21d4fd' },
    camAngle: 12, pid: 'floaty', propwash: 'low',
    rates: { ...defaultRates(), roll: { center: 100, max: 360, expo: 0.3 }, pitch: { center: 100, max: 360, expo: 0.3 }, yaw: { center: 90, max: 240, expo: 0.2 } },
  },
];

const byId = (list, id) => list.find((x) => x.id === id) || list[0];
export const getFrame = (id) => byId(FRAMES, id);
export const getMotor = (id) => byId(MOTORS, id);
export const getProp = (id) => byId(PROPS, id);
export const getBattery = (id) => byId(BATTERIES, id);
export const getHdcam = (id) => byId(HDCAMS, id);

export function compatibleProps(frameId) {
  const f = getFrame(frameId);
  return PROPS.filter((p) => p.size <= f.size + 0.15 && p.size >= f.size - 1.6);
}

// Motor stator sizes and cell counts that suit a frame, from its prop size
export function fitsFrame(frameId, motorId, batteryId) {
  const f = getFrame(frameId), m = getMotor(motorId), b = getBattery(batteryId);
  const st = f.size < 2 ? [0, 10] : f.size < 4 ? [10, 16] : f.size < 8 ? [20, 30] : [29, 40];
  const cells = f.size < 2 ? [1, 2] : f.size < 4 ? [2, 4] : [4, 6];
  return { motor: m.stator >= st[0] && m.stator <= st[1], battery: b.cells >= cells[0] && b.cells <= cells[1] };
}
export const motorCount = (frameId) => (getFrame(frameId).coax ? 8 : 4);

export function simpleWeight(cfg) {
  const p = cfg.parts;
  const f = getFrame(p.frame), n = motorCount(p.frame);
  return Math.round(
    f.weight + n * getMotor(p.motor).weight + n * getProp(p.prop).weight +
    getBattery(p.battery).weight + getHdcam(p.hdcam).weight + (f.elec ?? ELECTRONICS_WEIGHT),
  );
}

// Advanced parameters from the simplified build
export function advFromSimple(cfg) {
  const f = getFrame(cfg.parts.frame), m = getMotor(cfg.parts.motor), pr = getProp(cfg.parts.prop), b = getBattery(cfg.parts.battery);
  return {
    camAngle: cfg.camAngle,
    propSize: pr.size, propPitch: pr.pitch, blades: pr.blades,
    motorKV: m.kv, motorEff: m.eff, cells: b.cells,
    weight: simpleWeight(cfg), minThrottle: 4,
    respLow: 1, respMid: 1, respHigh: 1,
    pid: cfg.pid, propwash: cfg.propwash,
    gravity: 9.81, instantPower: 0.6, airFriction: 1, airGrip: 1, dynThrust: 1,
    duct: f.duct, coax: !!f.coax, aero: f.aero * (cfg.parts.hdcam === 'full' ? 0.9 : 1), wheelbase: f.wheelbase,
  };
}

export function getAdv(cfg) {
  return cfg.mode === 'advanced' && cfg.adv ? cfg.adv : advFromSimple(cfg);
}

export const ADV_LIMITS = {
  camAngle: [0, 60, 0, 55], // min, max, realistic min, realistic max
  propSize: [1, 11, 1.2, 10.5],
  motorKV: [600, 26000, 800, 24000],
  cells: [1, 8, 3, 6],
  propPitch: [1.5, 6, 2, 5.2],
  weight: [15, 2000, 20, 1600],
  minThrottle: [0, 10, 2, 7],
  respLow: [0.4, 1.6, 0.8, 1.2], respMid: [0.4, 1.6, 0.8, 1.2], respHigh: [0.4, 1.6, 0.8, 1.2],
  gravity: [3, 20, 9.7, 9.9],
  instantPower: [0, 1, 0.3, 0.8],
  airFriction: [0.2, 2.5, 0.85, 1.2],
  airGrip: [0.2, 2.5, 0.85, 1.2],
  dynThrust: [0, 1.6, 0.85, 1.15],
  motorEff: [0.4, 0.95, 0.55, 0.85],
};

// Physics parameters consumed by QuadSim
export function physicsFromAdv(a, damage = 'realistic') {
  const D = a.propSize * 0.0254, P = a.propPitch * 0.0254;
  const rpmMax = a.motorKV * a.cells * 3.8 * a.motorEff;
  const n = rpmMax / 60;
  const bladeF = a.blades === 2 ? 0.8 : a.blades >= 4 ? 1.12 : 1;
  const Ct = (0.07 + 0.12 * (a.propPitch / a.propSize)) * bladeF;
  const ductF = a.duct ? 1.15 : 1;
  // a coaxial pair gives ~1.6× one prop (the lower prop works in the upper one's wash)
  const thrustMotor = Ct * 1.225 * n * n * Math.pow(D, 4) * ductF * (a.coax ? 1.6 : 1);
  const scale = a.propSize / 5;
  const mass = a.weight / 1000;
  const cdz = (0.0086 * Math.pow(scale, 1.5) / a.aero) * a.airFriction * (a.duct ? 1.4 : 1);
  const armLen = a.wheelbase / 2;
  const pid = PID_BEHAVIORS.find((p) => p.id === a.pid) || PID_BEHAVIORS[1];
  const pw = PROPWASH.find((p) => p.id === a.propwash) || PROPWASH[1];
  return {
    mass, g: a.gravity,
    thrust4: thrustMotor * 4,
    thrustMotor,
    pitchSpeed: n * P * 1.05,
    tauMotor: 0.03 * Math.pow(scale, 1.4) * Math.pow(a.blades / 3, 0.3),
    tauRate: pid.tau * Math.pow(scale, 0.6),
    alphaMax: (3 * thrustMotor) / (mass * armLen),
    cd: { x: cdz * 1.15 * a.airGrip, y: cdz * 2.7, z: cdz },
    minThr: a.minThrottle / 100,
    resp: [a.respLow, a.respMid, a.respHigh],
    instant: a.instantPower,
    dynLoss: a.dynThrust,
    propwash: pw.amp * (a.duct ? 0.7 : 1),
    radius: armLen + D * 0.25,
    propD: D,
    camAngle: (a.camAngle * Math.PI) / 180,
    crashSpeed: damage === 'none' ? Infinity : damage === 'hard' ? 7 : 12,
  };
}

export function stats(a) {
  const ph = physicsFromAdv(a);
  const mg = ph.mass * ph.g;
  let top = 0;
  for (let v = 0.5; v < 120; v += 0.5) {
    let th = 0.5, Dr = 0;
    for (let k = 0; k < 6; k++) {
      Dr = 0.5 * 1.225 * v * v * (ph.cd.z * Math.cos(th) ** 2 + ph.cd.y * Math.sin(th) ** 2);
      th = Math.atan2(Dr, mg);
    }
    const T = Math.hypot(Dr, mg);
    const vAx = v * Math.sin(th);
    const avail = ph.thrust4 * (1 - ph.dynLoss * Math.min(1, vAx / (ph.pitchSpeed + 0.5)));
    if (avail >= T) top = v; else break;
  }
  return {
    topSpeed: Math.round(top * 3.6),
    thrustKg: ph.thrust4 / 9.81,
    weight: Math.round(a.weight),
    twr: ph.thrust4 / mg,
    aero: 1.0 / (ph.cd.z / 0.0086) * (a.airFriction),
  };
}

export function clonePreset(i) {
  return JSON.parse(JSON.stringify(PRESETS[i]));
}
