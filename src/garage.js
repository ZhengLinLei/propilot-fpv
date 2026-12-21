// Workbench scene to inspect a drone up close (also the menu background) + thumbnail rendering.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Tex, CTex } from './core/textures.js';
import { buildDroneModel } from './drone/model.js';
import { PROPS } from './drone/catalog.js';
import { mulberry32 } from './core/noise.js';

export class Garage {
  constructor(renderer) {
    this.renderer = renderer;
    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color(0x07090b);
    const pmrem = new THREE.PMREMGenerator(renderer.r);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.35;
    scene.fog = new THREE.Fog(0x07090b, 1.6, 4.5);

    const cam = (this.camera = new THREE.PerspectiveCamera(32, Math.max(1, innerWidth) / Math.max(1, innerHeight), 0.01, 50));
    cam.position.set(0.55, 0.35, 0.62);
    const controls = (this.controls = new OrbitControls(cam, renderer.canvas));
    controls.target.set(0, 0.04, 0);
    controls.enableDamping = true;
    controls.minDistance = 0.22; controls.maxDistance = 1.6;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.enablePan = false;
    controls.autoRotateSpeed = 0.6;

    // table + cutting mat
    const wood = Tex.planks();
    const table = new THREE.Mesh(new THREE.BoxGeometry(4, 0.05, 2.6), new THREE.MeshStandardMaterial({ map: wood.map, normalMap: wood.normalMap, color: 0x5a4636, roughness: 0.7 }));
    table.material.map.repeat?.set(1, 1);
    table.position.y = -0.027; table.receiveShadow = true; scene.add(table);
    const matT = Tex.cuttingMat().map.clone(); matT.needsUpdate = true;
    matT.repeat.set(1, 1);
    const mat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.003, 0.6), new THREE.MeshStandardMaterial({ map: matT, roughness: 0.75 }));
    mat.position.y = 0.0015; mat.receiveShadow = true; scene.add(mat);

    // scattered spare props
    const rng = mulberry32(3);
    const cols = ['#ff5a1f', '#21d4fd', '#c6ff3d', '#b44cff', '#ffb000', '#ff2d6f'];
    const tmpCfgProp = PROPS[1];
    void tmpCfgProp;
    this.spares = new THREE.Group();
    for (let i = 0; i < 18; i++) {
      const a = rng() * Math.PI * 2, r = 0.5 + rng() * 0.9;
      const g = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.006, 3), new THREE.MeshStandardMaterial({ color: cols[i % cols.length] }));
      g.position.set(Math.cos(a) * r, 0.003, Math.sin(a) * r * 0.7);
      this.spares.add(g);
    }
    scene.add(this.spares);

    // lights
    const key = new THREE.SpotLight(0xfff3e6, 18, 4, 0.6, 0.6, 1.2);
    key.position.set(0.8, 1.4, 0.6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0002;
    key.shadow.camera.near = 0.3; key.shadow.camera.far = 4;
    scene.add(key, key.target);
    const rim = new THREE.PointLight(0x21d4fd, 2.5, 3); rim.position.set(-0.8, 0.4, -0.6); scene.add(rim);
    const warm = new THREE.PointLight(0xff7a2a, 2.0, 3); warm.position.set(0.9, 0.25, -0.7); scene.add(warm);
    scene.add(new THREE.HemisphereLight(0x8899aa, 0x222018, 0.4));

    this.model = null;
    this.t = 0;
    this.spin = 0;
  }

  async loadSpareProps(cfgs) {
    // real prop models from the drone builder, scattered on the table
    this.scene.remove(this.spares);
    this.spares = new THREE.Group();
    const rng = mulberry32(9);
    for (let i = 0; i < 9; i++) {
      const cfg = cfgs[i % cfgs.length];
      const m = buildDroneModel({ ...cfg, colors: { ...cfg.colors, prop: ['#ff5a1f', '#21d4fd', '#c6ff3d', '#b44cff', '#ffb000', '#ff2d6f'][i % 6] } });
      const prop = m.group.children.find((c) => c.isMesh && c.geometry.type === 'BufferGeometry' && c.material.transparent && !c.material.map);
      if (!prop) continue;
      const p = prop.clone();
      p.material = prop.material.clone();
      p.material.opacity = 1;
      const a = rng() * Math.PI * 2, r = 0.42 + rng() * 0.7;
      p.position.set(Math.cos(a) * r, 0.004, Math.sin(a) * r * 0.75);
      p.rotation.set(0, rng() * 6, 0);
      p.castShadow = true;
      this.spares.add(p);
    }
    this.scene.add(this.spares);
  }

  setDrone(cfg) {
    if (this.model) { this.scene.remove(this.model.group); this.model.dispose(); }
    const m = (this.model = buildDroneModel(cfg));
    m.group.position.y = -m.bottom + 0.003;
    this.scene.add(m.group);
    const s = Math.max(m.size.x, m.size.z);
    this.controls.minDistance = s * 1.1;
    this.controls.maxDistance = s * 6;
    this.fitDist = s * 2.6;
  }

  frame(dist) {
    const d = dist ?? this.fitDist ?? 0.6;
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    this.camera.position.copy(this.controls.target).addScaledVector(dir, d);
  }

  update(dt, { auto = false, spinProps = false } = {}) {
    this.t += dt;
    this.controls.autoRotate = auto;
    this.controls.update(dt);
    this.camera.aspect = Math.max(1, innerWidth) / Math.max(1, innerHeight);
    this.camera.updateProjectionMatrix();
    if (this.model) this.model.update(spinProps ? 0.06 : 0, dt, spinProps);
  }

  render() { this.renderer.render(this.scene, this.camera); }

  // Rendered at a fixed w×h, so it does not depend on the window: in a hidden tab the window
  // can be 0×0, which used to crash drawImage and leave the game stuck on "Preparing hangar…".
  thumbnail(cfg, w = 480, h = 300) {
    this.setDrone(cfg);
    const r = this.renderer.r;
    const cam = new THREE.PerspectiveCamera(30, w / h, 0.01, 20);
    const s = Math.max(this.model.size.x, this.model.size.z);
    // same framing as before on a 16:10 thumbnail
    cam.position.set(s * 1.35, s * 0.85, s * 1.55);
    cam.lookAt(0, 0.02, 0);
    const pr = r.getPixelRatio(), size = r.getSize(new THREE.Vector2());
    r.setPixelRatio(1);
    r.setSize(w, h, false);
    r.setRenderTarget(null);
    r.render(this.scene, cam);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(this.renderer.canvas, 0, 0, w, h, 0, 0, w, h);
    r.setPixelRatio(pr);
    r.setSize(size.x, size.y, false);
    return c.toDataURL('image/jpeg', 0.85);
  }
}

void CTex;
