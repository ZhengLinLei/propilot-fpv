// Procedural, detailed 3D quad model: carbon frame, motors, twisted props, battery, camera, TPU, LEDs, ducts.
// Frame styles: x (default), deadcat (front arms swept out of the camera view), toothpick, whoop (moulded frame
// with ducts, battery underneath) and coax frames with a second, inverted motor under each arm.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Tex, CTex, labelTexture } from '../core/textures.js';
import { getFrame, getMotor, getProp, getBattery, getHdcam, getAdv } from './catalog.js';

const propGeoCache = new Map();
const cachedGeos = new Set();

function bladeGeometry(R, pitchM, hubR, dir) {
  const segs = 16;
  const pos = [];
  const idx = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const r = hubR + (R - hubR) * t;
    const chord = R * (0.13 + 0.13 * Math.sin(Math.PI * Math.min(1, t * 1.2 + 0.1))) * (1 - 0.6 * t * t * t);
    const tw = Math.atan(pitchM / (2 * Math.PI * r));
    const th = 0.0018 * (1 - t * 0.7);
    const sweep = t * t * R * 0.08;
    const cl = chord * 0.35, ct = chord * 0.65;
    // leading edge on -z side, raised for positive rotation about +y
    const pts = [
      [r, Math.sin(tw) * cl, -Math.cos(tw) * cl + sweep],
      [r, th, sweep],
      [r, -Math.sin(tw) * ct, Math.cos(tw) * ct + sweep],
      [r, -th * 0.3, sweep],
    ];
    for (const p of pts) pos.push(p[0], p[1], p[2] * dir);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 4, b = (i + 1) * 4;
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      idx.push(a + k, b + k, b + k2, a + k, b + k2, a + k2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function propGeometry(prop, dir) {
  const key = prop.id + ':' + dir;
  if (propGeoCache.has(key)) return propGeoCache.get(key);
  const R = (prop.size * 0.0254) / 2;
  const P = prop.pitch * 0.0254;
  const hubR = Math.min(0.0065, R * 0.2);
  const parts = [];
  for (let b = 0; b < prop.blades; b++) {
    const g = bladeGeometry(R, P, hubR * 0.8, dir);
    g.rotateY((b / prop.blades) * Math.PI * 2);
    parts.push(g);
  }
  const hub = new THREE.CylinderGeometry(hubR, hubR, Math.min(0.007, R * 0.25), 16);
  hub.deleteAttribute('uv');
  parts.push(hub);
  const merged = mergeGeometries(parts, false);
  propGeoCache.set(key, merged);
  cachedGeos.add(merged);
  return merged;
}

function roundedRect(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function plateGeo(shape, thick) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelThickness: 0.0005, bevelSize: 0.0005, bevelSegments: 1, curveSegments: 10 });
  g.rotateX(-Math.PI / 2);
  // scale UVs (extrude uses raw coordinates in meters)
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 6);
  return g;
}

function armShape(L, w0, w1, mr, type) {
  const s = new THREE.Shape();
  s.moveTo(0, -w0 / 2);
  s.lineTo(L, -w1 / 2);
  s.absarc(L, 0, mr, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(0, w0 / 2);
  s.lineTo(0, -w0 / 2);
  if (type !== 'cinewhoop') {
    const hole = new THREE.Path();
    const a = L * 0.3, b = L * 0.68, hw = Math.min(w0, w1) * 0.18;
    hole.moveTo(a, -hw); hole.lineTo(b, -hw * 0.8); hole.lineTo(b, hw * 0.8); hole.lineTo(a, hw); hole.lineTo(a, -hw);
    s.holes.push(hole);
  }
  return s;
}

function batteryLabel(b) {
  return labelTexture('bat-' + b.id, 512, 256, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, '#111'); grd.addColorStop(1, '#2a2a2a');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c6ff3d'; g.fillRect(0, h * 0.72, w, h * 0.1);
    g.fillStyle = '#fff'; g.font = 'bold 64px system-ui, sans-serif';
    g.fillText('VOLTEX', 28, 92);
    g.font = '600 40px system-ui, sans-serif'; g.fillStyle = '#ddd';
    g.fillText(`${b.cells}S  ${b.mah}mAh  120C`, 28, 150);
    g.font = '24px system-ui'; g.fillStyle = '#999';
    g.fillText('LiPo  ' + (b.cells * 3.7).toFixed(1) + 'V', 28, 236);
  });
}

function mat(color, rough = 0.5, metal = 0) { return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }); }

// Builds the model. Returns { group, update(motor, dt, armed), dispose, fpvParts }
export function buildDroneModel(cfg) {
  const frame = getFrame(cfg.parts.frame), motor = getMotor(cfg.parts.motor), prop = getProp(cfg.parts.prop);
  const bat = getBattery(cfg.parts.battery), hdcam = getHdcam(cfg.parts.hdcam);
  const adv = getAdv(cfg);
  const propSize = cfg.mode === 'advanced' ? adv.propSize : prop.size;
  const propDef = { ...prop, size: propSize, pitch: cfg.mode === 'advanced' ? adv.propPitch : prop.pitch, blades: cfg.mode === 'advanced' ? adv.blades : prop.blades };
  propDef.id = `${propDef.size}-${propDef.pitch}-${propDef.blades}`;
  const camAngle = (adv.camAngle * Math.PI) / 180;

  const group = new THREE.Group();
  const fpvHide = []; // parts hidden in FPV view
  const materials = [];
  const track = (m) => (materials.push(m), m);

  const carbonT = Tex.carbon();
  const carbon = track(new THREE.MeshPhysicalMaterial({ color: 0x2a2a2a, map: carbonT.map, normalMap: carbonT.normalMap, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.38, metalness: 0.15, clearcoat: 0.8, clearcoatRoughness: 0.2 }));
  const tpu = track(mat(cfg.colors.tpu, 0.62));
  const alu = track(mat(motor.color, 0.28, 0.9));
  const steel = track(mat(0xb8bcc2, 0.25, 1));
  const black = track(mat(0x111111, 0.45));
  const stator = track(mat(0x5a3a22, 0.4, 0.8));
  const pcb = track(mat(0x0a3a20, 0.4, 0.2));
  const gold = track(mat(0xd4a64a, 0.3, 1));
  const glass = track(new THREE.MeshPhysicalMaterial({ color: 0x0a0a12, roughness: 0.02, metalness: 0.2, clearcoat: 1 }));
  const propMat = track(new THREE.MeshPhysicalMaterial({ color: cfg.colors.prop, roughness: 0.28, transparent: true, opacity: 0.9, side: THREE.DoubleSide, clearcoat: 0.6 }));
  const discMat = track(new THREE.MeshBasicMaterial({ color: cfg.colors.prop, map: CTex.propBlur(), transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  const ledCol = new THREE.Color(cfg.colors.led).multiplyScalar(4);
  const led = track(new THREE.MeshBasicMaterial({ color: ledCol }));

  const style = frame.style || 'x';
  const whoop = style === 'whoop';
  const k = frame.k ?? 1; // scale of the camera, stack, standoffs and small parts
  const body = frame.plastic ? tpu : carbon;
  const half = frame.wheelbase / 2;
  const ang = Math.atan2(1, frame.stretch);
  const mx = half * Math.sin(ang), mz = half * Math.cos(ang);
  // deadcat: front motors swept out and back so the props stay out of the camera view
  const fx = style === 'deadcat' ? 1.45 : 1, fz = style === 'deadcat' ? 0.62 : 1;
  const motorPos = [
    { x: mx * fx, z: -mz * fz, dir: -1 }, { x: -mx * fx, z: -mz * fz, dir: 1 },
    { x: mx, z: mz, dir: 1 }, { x: -mx, z: mz, dir: -1 },
  ];
  const T = frame.thick;
  const [pw, pl] = frame.plate;
  const sh = (frame.type === 'cinewhoop' ? 0.024 : 0.028) * k; // standoff height

  // bottom plate + arms
  const bottom = new THREE.Mesh(plateGeo(roundedRect(pw, pl, 0.008 * Math.min(1, k * 1.2)), T * 0.6), body);
  bottom.castShadow = true; group.add(bottom);
  const motorR = (motor.stator / 1000) * 0.68;
  for (const m of motorPos) {
    const L = Math.hypot(m.x, m.z);
    const w0 = (frame.type === 'cinewhoop' ? 0.03 : 0.024) * k, w1 = (frame.type === 'race' || style === 'toothpick' ? 0.014 : 0.017) * k;
    const g = plateGeo(armShape(L, w0, w1, motorR + 0.003 * k, whoop ? 'cinewhoop' : frame.type), T);
    const arm = new THREE.Mesh(g, body);
    arm.rotation.y = Math.atan2(-m.z / L, m.x / L);
    arm.castShadow = true;
    group.add(arm);
    // LED strip under arm
    const ls = new THREE.Mesh(new THREE.BoxGeometry(L * 0.35, 0.002, 0.006 * k), led);
    ls.position.set(m.x * 0.6, -0.0012, m.z * 0.6);
    ls.rotation.y = arm.rotation.y;
    group.add(ls);
  }

  // standoffs + top plate (a whoop has a moulded canopy instead)
  if (whoop) {
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), track(mat(cfg.colors.tpu, 0.35)));
    canopy.scale.set(pw * 0.55, sh * 1.25, pl * 0.6);
    canopy.position.set(0, T, 0.002);
    canopy.material.transparent = true; canopy.material.opacity = 0.55;
    group.add(canopy);
    fpvHide.push(canopy);
  } else {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.0026 * k, 0.0026 * k, sh, 8), track(mat(cfg.colors.tpu === '#1c1c1c' ? 0x888888 : motor.color, 0.3, 0.85)));
      s.position.set(sx * (pw / 2 - 0.005 * k), T + sh / 2, sz * (pl / 2 - 0.006 * k));
      group.add(s);
    }
    const top = new THREE.Mesh(plateGeo(roundedRect(pw * 0.92, pl * 0.95, 0.007 * k), 0.002 * Math.min(1, k * 1.3)), carbon);
    top.position.y = T + sh; top.castShadow = true; group.add(top);
  }

  // FC/ESC stack
  const esc = new THREE.Mesh(new THREE.BoxGeometry(0.03 * k, 0.004 * k, 0.03 * k), pcb);
  esc.position.set(0, T + 0.006 * k, 0); group.add(esc);
  const fc = new THREE.Mesh(new THREE.BoxGeometry(0.028 * k, 0.003 * k, 0.028 * k), pcb);
  fc.position.set(0, T + 0.016 * k, 0); group.add(fc);
  for (let i = 0; i < 6; i++) {
    const chip = new THREE.Mesh(new THREE.BoxGeometry(0.006 * k, 0.0015 * k, 0.006 * k), black);
    chip.position.set(((i % 3) - 1) * 0.008 * k, T + 0.0186 * k, (i < 3 ? -1 : 1) * 0.006 * k);
    group.add(chip);
  }
  if (!whoop) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.004 * k, 0.004 * k, 0.016 * k, 12), black);
    cap.rotation.z = Math.PI / 2; cap.position.set(0, T + 0.006 * k, pl / 2 + 0.006 * k); group.add(cap);
  }

  // FPV camera in TPU cage
  const camGroup = new THREE.Group();
  camGroup.position.set(0, T + sh * 0.5, -pl / 2 + 0.008 * k);
  camGroup.rotation.x = camAngle;
  camGroup.scale.setScalar(k);
  const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.019, 0.017), black);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.0068, 0.0075, 0.012, 20), black);
  lens.rotation.x = Math.PI / 2; lens.position.z = -0.013;
  const lensGlass = new THREE.Mesh(new THREE.SphereGeometry(0.0062, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass);
  lensGlass.rotation.x = -Math.PI / 2; lensGlass.position.z = -0.019;
  camGroup.add(camBody, lens, lensGlass);
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.024, 0.024), tpu);
    side.position.x = sx * 0.0115;
    camGroup.add(side);
  }
  group.add(camGroup);
  fpvHide.push(camGroup);

  // battery on top
  const [bw, bh, bl] = bat.dims;
  const lbl = batteryLabel(bat);
  const batMatTop = track(new THREE.MeshStandardMaterial({ map: lbl, roughness: 0.6 }));
  const batMatSide = track(new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.55 }));
  const battery = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bl), [batMatSide, batMatSide, batMatTop, batMatSide, batMatSide, batMatSide]);
  battery.geometry.attributes.uv.needsUpdate = true;
  // a whoop carries its 1S cell in a holder under the frame
  const batY = whoop ? -bh / 2 - 0.0015 : T + sh + 0.002 + bh / 2;
  battery.position.set(0, batY, whoop ? 0.004 : 0.006);
  battery.castShadow = true;
  group.add(battery);
  const strapMat = track(mat(0x1a1a1a, 0.8));
  for (const sz of whoop ? [] : [-0.3, 0.3]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.003, bh + 0.003, 0.012), strapMat);
    strap.position.set(0, batY, 0.006 + sz * bl);
    group.add(strap);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.014 * k, 0.003 * k, 0.014 * k), track(mat(0xcc2222, 0.5)));
    buckle.position.set(0, batY + bh / 2 + 0.002, 0.006 + sz * bl);
    group.add(buckle);
  }
  // lead + XT60
  if (!whoop) {
    const leadCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, batY, 0.006 + bl / 2), new THREE.Vector3(0, batY + 0.004 * k, 0.006 + bl / 2 + 0.02 * k), new THREE.Vector3(0, T + sh + 0.008 * k, pl / 2 + 0.025 * k),
    ]);
    const xt = new THREE.Mesh(new THREE.BoxGeometry(0.016 * k, 0.008 * k, 0.016 * k), track(mat(0xf2c200, 0.45)));
    xt.position.copy(leadCurve.getPoint(1)); group.add(xt);
    for (const [dx, c] of [[-0.003, 0xcc1111], [0.003, 0x111111]]) {
      const tube = new THREE.Mesh(new THREE.TubeGeometry(leadCurve, 12, 0.0025 * k, 6), track(mat(c, 0.5)));
      tube.position.x = dx * k; group.add(tube);
    }
  }

  // VTX antenna (rear)
  const antMount = new THREE.Mesh(new THREE.BoxGeometry(0.012 * k, 0.014 * k, 0.01 * k), tpu);
  antMount.position.set(0, T + sh + 0.004 * k, pl / 2 - 0.002 * k); group.add(antMount);
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.0012 * k, 0.0012 * k, 0.05 * k, 6), black);
  ant.position.set(0, T + sh + 0.03 * k, pl / 2 + 0.008 * k); ant.rotation.x = 0.5; group.add(ant);
  const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.0045 * k, 12, 8), tpu);
  antTip.position.set(0, T + sh + 0.052 * k, pl / 2 + 0.02 * k); group.add(antTip);

  // HD action cam
  if (hdcam.id !== 'none') {
    const s = hdcam.id === 'full' ? 1 : 0.75;
    const hd = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.05 * s, 0.036 * s, 0.028 * s), track(mat(0x202225, 0.5)));
    const hdLens = new THREE.Mesh(new THREE.CylinderGeometry(0.009 * s, 0.01 * s, 0.008, 24), black);
    hdLens.rotation.x = Math.PI / 2; hdLens.position.set(0.01 * s, 0.004 * s, -0.016 * s);
    const hdGlass = new THREE.Mesh(new THREE.CircleGeometry(0.007 * s, 24), glass);
    hdGlass.position.set(0.01 * s, 0.004 * s, -0.0205 * s); hdGlass.rotation.y = Math.PI;
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.008, 0.03), tpu);
    mount.position.y = -0.036 * s / 2 - 0.004;
    hd.add(body, hdLens, hdGlass, mount);
    hd.position.set(0, batY + bh / 2 + 0.008 + 0.018 * s, -bl / 2 + 0.01);
    hd.rotation.x = camAngle * 0.8;
    hd.traverse((o) => (o.castShadow = true));
    group.add(hd);
    fpvHide.push(hd);
  }

  // motors + props
  const props = [];
  const discs = [];
  const mh = (motor.h / 1000) + 0.008 * Math.min(1, k * 1.5);
  const propGeoCW = propGeometry(propDef, 1);
  const propGeoCCW = propGeometry(propDef, -1);
  const propR = (propDef.size * 0.0254) / 2;
  const discGeo = new THREE.CircleGeometry(propR, 48); discGeo.rotateX(-Math.PI / 2);
  // One motor with its prop. A coax frame mounts a second one upside down under the arm (side = -1),
  // spinning the other way.
  const shaftR = Math.min(0.0025, motorR * 0.25), nutR = Math.min(0.004, motorR * 0.45);
  const addMotor = (m, side) => {
    const y = (h) => (side > 0 ? T + h : -h);
    const dir = m.dir * side;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(motorR * 0.95, motorR, 0.003, 24), alu);
    base.position.set(m.x, y(0.0015), m.z);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(motorR * 0.86, motorR * 0.86, mh * 0.5, 24), stator);
    st.position.set(m.x, y(mh * 0.35), m.z);
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(motorR, motorR, mh * 0.7, 24, 1, true), alu);
    bell.position.set(m.x, y(mh * 0.55), m.z);
    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(motorR * 0.85, motorR, 0.0025, 24), alu);
    capTop.position.set(m.x, y(mh * 0.9 + 0.0012), m.z);
    if (side < 0) capTop.rotation.x = Math.PI;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(motorR * 0.55, Math.min(0.0012, motorR * 0.15), 6, 24), black);
    ring.rotation.x = Math.PI / 2; ring.position.set(m.x, y(mh * 0.9 + 0.0026), m.z);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(shaftR, shaftR, 0.012 * Math.min(1, k * 1.4), 8), steel);
    shaft.position.set(m.x, y(mh + 0.004), m.z);
    for (const o of [base, st, bell, capTop, ring, shaft]) { o.castShadow = true; group.add(o); }

    const pm = new THREE.Mesh(dir > 0 ? propGeoCW : propGeoCCW, propMat);
    pm.position.set(m.x, y(mh + 0.004), m.z);
    pm.rotation.y = Math.random() * Math.PI * 2;
    if (side < 0) pm.rotation.z = Math.PI; // inverted: blades pull upward from below
    pm.castShadow = true;
    pm.userData.dir = dir;
    group.add(pm);
    props.push(pm);
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(nutR, nutR, 0.006 * Math.min(1, k * 1.4), 6), gold);
    nut.position.set(m.x, y(mh + 0.009 * Math.min(1, k * 1.4)), m.z); group.add(nut);

    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.set(m.x, y(mh + 0.004), m.z);
    disc.renderOrder = 2;
    group.add(disc);
    discs.push(disc);
  };
  for (const m of motorPos) {
    addMotor(m, 1);
    if (frame.coax) addMotor(m, -1);

    if (frame.duct) {
      const ductMat = frame.plastic ? tpu : track(mat(0x18191b, 0.55));
      const ds = Math.min(1, propR / 0.044); // duct height and wall follow the prop size
      const R = propR + 0.004 * ds, H = 0.034 * ds, W = Math.max(0.0035, 0.008 * ds);
      const prof = [
        new THREE.Vector2(R + W * 0.75, -H * 0.35), new THREE.Vector2(R, -H * 0.3), new THREE.Vector2(R, H * 0.45),
        new THREE.Vector2(R + W * 0.38, H * 0.62), new THREE.Vector2(R + W, H * 0.62), new THREE.Vector2(R + W * 0.75, -H * 0.35),
      ];
      const duct = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), ductMat);
      duct.position.set(m.x, T + mh * 0.6, m.z);
      duct.castShadow = true;
      group.add(duct);
      fpvHide.push(duct);
    }
  }

  group.traverse((o) => { if (o.isMesh && !discs.includes(o) && o.material !== led) o.castShadow = true; });

  let spin = 0;
  function update(motorLevel, dt, armed) {
    const rpm = armed ? Math.max(0.0, motorLevel) : 0;
    const blur = THREE.MathUtils.smoothstep(rpm, 0.05, 0.2);
    // visual spin capped to avoid aliasing
    spin += Math.min(rpm * 400, 22) * dt;
    for (const p of props) {
      p.rotation.y = spin * p.userData.dir;
      p.visible = !fpvMode && blur < 0.98;
    }
    propMat.opacity = 0.9 * (1 - blur * 0.85);
    discMat.opacity = blur * (0.32 + 0.3 * rpm);
  }

  let fpvMode = false;
  function setFpv(fpv) { fpvMode = fpv; for (const o of fpvHide) o.visible = !fpv; for (const d of discs) d.visible = !fpv; }

  function dispose() {
    group.traverse((o) => { if (o.isMesh && o.geometry && !cachedGeos.has(o.geometry)) o.geometry.dispose(); });
    for (const m of materials) m.dispose();
  }

  const box = new THREE.Box3().setFromObject(group);
  return { group, update, setFpv, dispose, bottom: box.min.y, size: box.getSize(new THREE.Vector3()), propR, frontZ: -pl / 2, camY: 0.03 * k };
}
