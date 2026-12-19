import * as THREE from 'three';

// ---------- Tunables ----------
const WORLD = 160;          // terrain size in metres
const SEG = 100;            // terrain cells per side
const CELL = WORLD / SEG;
const N1 = SEG + 1;
const MAX_LOAD = 2.5;       // bucket capacity (m³)
const DIG_LOWER = 0.8;      // max lowering speed of ground under the tip (m/s)
const DIG_RADIUS = 1.1;
const DUMP_RATE = 1.8;      // m³/s
const DUMP_RADIUS = 1.6;
const DRIVE_SPEED = 3.5;    // m/s
const TURN_RATE = 0.9;      // rad/s at full track differential
const SWING_RATE = 0.6;
const BOOM_RATE = 0.7;
const ARM_RATE = 0.9;
const BUCKET_RATE = 1.2;
const LIMITS = { boom: [-0.9, 0.7], arm: [-2.2, 1.9], bucket: [-2.2, 1.0] };
const MACHINE_RADIUS = 2.6;
const ZONE = { x: 30, z: -25, size: 9 };
const TARGET_VOLUME = 30;

const clamp = THREE.MathUtils.clamp;

// Deterministic random so the world is the same on every load
let seed = 1337;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------- Renderer / scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa7d8f5);
scene.fog = new THREE.Fog(0xa7d8f5, 90, 230);

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 500);

scene.add(new THREE.HemisphereLight(0xdfefff, 0x5a6b3a, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(60, 90, 30);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 300 });
sun.shadow.bias = -0.0005;
scene.add(sun);

const surroundGround = new THREE.Mesh(
  new THREE.PlaneGeometry(900, 900),
  new THREE.MeshStandardMaterial({ color: 0x3f6b30, roughness: 1 })
);
surroundGround.rotation.x = -Math.PI / 2;
surroundGround.position.y = -0.3;
surroundGround.receiveShadow = true;
scene.add(surroundGround);

// ---------- Deformable terrain ----------
const baseH = new Float32Array(N1 * N1);
const H = new Float32Array(N1 * N1);

function baseHeight(x, z) {
  const flatMask = THREE.MathUtils.smoothstep(Math.hypot(x, z), 14, 40);
  const zoneDist = Math.max(Math.abs(x - ZONE.x) - ZONE.size / 2, Math.abs(z - ZONE.z) - ZONE.size / 2);
  const zoneMask = THREE.MathUtils.smoothstep(zoneDist, 0, 6);
  const hills = 2.2 * Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.05) + 1.4 * Math.sin(z * 0.09 - x * 0.03);
  return hills * flatMask * zoneMask;
}

for (let r = 0; r < N1; r++) {
  for (let c = 0; c < N1; c++) {
    const i = r * N1 + c;
    baseH[i] = H[i] = baseHeight(-WORLD / 2 + c * CELL, -WORLD / 2 + r * CELL);
  }
}

const terrainGeo = new THREE.PlaneGeometry(WORLD, WORLD, SEG, SEG);
terrainGeo.rotateX(-Math.PI / 2);
const posAttr = terrainGeo.attributes.position;
const colAttr = new THREE.BufferAttribute(new Float32Array(posAttr.count * 3), 3);
terrainGeo.setAttribute('color', colAttr);

// Maps each geometry vertex to its height-grid index
const vIndex = new Uint32Array(posAttr.count);
const grassTint = new Float32Array(N1 * N1);
for (let i = 0; i < posAttr.count; i++) {
  const c = Math.round((posAttr.getX(i) + WORLD / 2) / CELL);
  const r = Math.round((posAttr.getZ(i) + WORLD / 2) / CELL);
  vIndex[i] = r * N1 + c;
}
for (let i = 0; i < grassTint.length; i++) grassTint[i] = 0.85 + 0.3 * rand();

const GRASS = new THREE.Color(0x4f8a3a);
const SOIL = new THREE.Color(0x7a4f2a);
const tmpColor = new THREE.Color();

function syncTerrain() {
  for (let i = 0; i < posAttr.count; i++) {
    const g = vIndex[i];
    const h = H[g];
    posAttr.setY(i, h);
    const t = clamp(Math.abs(h - baseH[g]) / 0.8, 0, 1);
    tmpColor.copy(GRASS).multiplyScalar(grassTint[g]).lerp(SOIL, t);
    colAttr.setXYZ(i, tmpColor.r, tmpColor.g, tmpColor.b);
  }
  posAttr.needsUpdate = true;
  colAttr.needsUpdate = true;
  terrainGeo.computeVertexNormals();
}

const terrainMesh = new THREE.Mesh(
  terrainGeo,
  new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 })
);
terrainMesh.receiveShadow = true;
scene.add(terrainMesh);
syncTerrain();
let terrainDirty = false;

function terrainH(x, z) {
  const fx = (x + WORLD / 2) / CELL;
  const fz = (z + WORLD / 2) / CELL;
  if (fx < 0 || fz < 0 || fx >= SEG || fz >= SEG) return 0;
  const c = Math.floor(fx), r = Math.floor(fz);
  const tx = fx - c, tz = fz - r;
  const i = r * N1 + c;
  return (H[i] * (1 - tx) + H[i + 1] * tx) * (1 - tz) + (H[i + N1] * (1 - tx) + H[i + N1 + 1] * tx) * tz;
}

// Calls fn(gridIndex, weight) for every height cell within radius R of (x, z)
function forEachCellNear(x, z, R, fn) {
  const cc = Math.round((x + WORLD / 2) / CELL);
  const cr = Math.round((z + WORLD / 2) / CELL);
  const k = Math.ceil(R / CELL);
  for (let r = cr - k; r <= cr + k; r++) {
    for (let c = cc - k; c <= cc + k; c++) {
      if (r < 0 || c < 0 || r > SEG || c > SEG) continue;
      const d = Math.hypot(-WORLD / 2 + c * CELL - x, -WORLD / 2 + r * CELL - z);
      if (d < R) fn(r * N1 + c, 1 - d / R);
    }
  }
}

function inZone(x, z, margin = 0) {
  return Math.abs(x - ZONE.x) < ZONE.size / 2 + margin && Math.abs(z - ZONE.z) < ZONE.size / 2 + margin;
}

// ---------- Environment ----------
const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, flatShading: true });
const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f7d32, flatShading: true });
const rockMat = new THREE.MeshStandardMaterial({ color: 0x8d939b, flatShading: true });
const trunkGeo = new THREE.CylinderGeometry(0.22, 0.3, 1.6, 5);
const leafGeo = new THREE.ConeGeometry(1.2, 3.0, 6);
const rockGeo = new THREE.DodecahedronGeometry(1, 0);

const obstacles = [];

function addTree(x, z, s) {
  const g = new THREE.Group();
  g.position.set(x, terrainH(x, z), z);
  g.scale.setScalar(s);
  const trunk = new THREE.Mesh(trunkGeo, trunkMat);
  trunk.position.y = 0.8;
  const leaves = new THREE.Mesh(leafGeo, leafMat);
  leaves.position.y = 2.9;
  trunk.castShadow = leaves.castShadow = true;
  g.add(trunk, leaves);
  scene.add(g);
  obstacles.push({ x, z, r: 1.0 * s });
}

function addRock(x, z, s) {
  const m = new THREE.Mesh(rockGeo, rockMat);
  m.scale.set(s * 1.1, s * 0.7, s);
  m.position.set(x, terrainH(x, z) + 0.2 * s, z);
  m.rotation.y = rand() * Math.PI * 2;
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
  obstacles.push({ x, z, r: s });
}

function randomFreeSpot(minClear) {
  for (let tries = 0; tries < 200; tries++) {
    const x = (rand() * 2 - 1) * (WORLD / 2 - 6);
    const z = (rand() * 2 - 1) * (WORLD / 2 - 6);
    if (Math.hypot(x, z) < 18 || inZone(x, z, 6)) continue;
    if (obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + minClear)) continue;
    return { x, z };
  }
  return null;
}

for (let n = 0; n < 90; n++) {
  const p = randomFreeSpot(2.5);
  if (p) addTree(p.x, p.z, 0.8 + rand() * 0.6);
}
for (let n = 0; n < 45; n++) {
  const p = randomFreeSpot(1.0);
  if (p) addRock(p.x, p.z, 0.6 + rand() * 1.4);
}

// Dump zone marker
const zoneMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(ZONE.size, ZONE.size),
  new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 1, flatShading: true })
);
zoneMesh.rotation.x = -Math.PI / 2;
zoneMesh.position.set(ZONE.x, 0.05, ZONE.z);
zoneMesh.receiveShadow = true;
scene.add(zoneMesh);
const poleMat = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true });
const poleGeo = new THREE.CylinderGeometry(0.12, 0.12, 2.5, 5);
for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
  const pole = new THREE.Mesh(poleGeo, poleMat);
  pole.position.set(ZONE.x + dx * ZONE.size / 2, 1.25, ZONE.z + dz * ZONE.size / 2);
  pole.castShadow = true;
  scene.add(pole);
}

// ---------- Excavator ----------
const mYellow = new THREE.MeshStandardMaterial({ color: 0xffc20e, roughness: 0.5, flatShading: true });
const mDark = new THREE.MeshStandardMaterial({ color: 0x2b2e33, roughness: 0.7, flatShading: true });
const mRubber = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.9, flatShading: true });
const mSteel = new THREE.MeshStandardMaterial({ color: 0x8a939c, roughness: 0.4, metalness: 0.5, flatShading: true });
const mGlass = new THREE.MeshStandardMaterial({ color: 0x9ad8ff, transparent: true, opacity: 0.5, roughness: 0.1, metalness: 0.2 });
const mDirt = new THREE.MeshStandardMaterial({ color: 0x7a4f2a, roughness: 1, flatShading: true });

function addBox(parent, w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

const mLight = new THREE.MeshBasicMaterial({ color: 0xfff2b3 });
const mTail = new THREE.MeshBasicMaterial({ color: 0xff2a1a });
const mBeacon = new THREE.MeshBasicMaterial({ color: 0xff9a00 });
const pinGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.8, 6).rotateZ(Math.PI / 2);
const toothGeo = new THREE.ConeGeometry(0.07, 0.25, 4);
const exhaustGeo = new THREE.CylinderGeometry(0.07, 0.07, 1.1, 6);
const beaconGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.15, 6);

function addPart(parent, geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

const machine = new THREE.Group();
machine.rotation.order = 'YXZ'; // yaw (heading) applied last, then pitch and roll
scene.add(machine);

// Undercarriage and tracks (local +Z is the machine's front)
addBox(machine, 2.0, 0.35, 3.8, mDark, 0, 0.55, 0);
const idlerGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.3, 10).rotateZ(Math.PI / 2);
const sprocketGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.32, 8).rotateZ(Math.PI / 2);
const rollerGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.08, 8).rotateZ(Math.PI / 2);
const slewGeo = new THREE.CylinderGeometry(1.05, 1.05, 0.14, 12);
addPart(machine, slewGeo, mDark, 0, 0.78, 0);                    // slew ring
for (const s of [-1, 1]) {
  addBox(machine, 0.7, 0.75, 4.6, mRubber, s * 1.15, 0.375, 0);  // track
  addBox(machine, 0.95, 0.1, 4.0, mDark, s * 1.17, 0.82, 0);     // track fender
  addPart(machine, idlerGeo, mSteel, s * 1.15, 0.38, 2.3);       // front idler
  addPart(machine, sprocketGeo, mDark, s * 1.15, 0.38, -2.3);    // rear sprocket
  for (const z of [-1.5, -0.5, 0.5, 1.5]) {
    addPart(machine, rollerGeo, mDark, s * 1.55, 0.4, z);        // side rollers
  }
}

// Upper body (swings around Y)
const upper = new THREE.Group();
upper.position.set(0, 0.85, 0);
machine.add(upper);
addBox(upper, 2.2, 0.9, 2.6, mYellow, 0, 0.45, -0.3);            // house
addBox(upper, 2.3, 0.9, 0.9, mDark, 0, 0.5, -1.85);              // counterweight
addBox(upper, 1.4, 1.3, 1.4, mYellow, -0.5, 1.55, 0.2);          // cab
addBox(upper, 1.5, 0.12, 1.5, mDark, -0.5, 2.25, 0.2);           // cab roof
addBox(upper, 1.2, 0.8, 0.05, mGlass, -0.5, 1.6, 0.91);          // front window
addBox(upper, 0.05, 0.8, 1.1, mGlass, -1.22, 1.6, 0.2);          // side window
addBox(upper, 1.1, 0.8, 1.6, mYellow, 0.5, 1.3, -0.6);           // engine hood
addBox(upper, 0.8, 0.6, 0.6, mDark, 0, 0.6, 0.7);                // boom mount
for (const z of [-1.2, -1.0, -0.8]) addBox(upper, 0.9, 0.04, 0.08, mDark, 0.5, 1.73, z); // hood louvres
addBox(upper, 0.04, 0.6, 1.0, mDark, 1.08, 1.3, -0.6);           // side grille
addPart(upper, exhaustGeo, mDark, 0.85, 2.25, -1.3);             // exhaust stack
addBox(upper, 0.12, 0.45, 1.4, mDark, 1.16, 0.42, -0.5);         // fuel tank
for (const [px, pz] of [[-1.15, 0.85], [0.15, 0.85], [-1.15, -0.45], [0.15, -0.45]]) {
  addBox(upper, 0.1, 1.3, 0.1, mDark, px, 1.55, pz);             // cab pillars
}
addBox(upper, 0.22, 0.12, 0.06, mLight, -0.95, 2.05, 0.95);      // headlights
addBox(upper, 0.22, 0.12, 0.06, mLight, -0.05, 2.05, 0.95);
addPart(upper, beaconGeo, mBeacon, -0.5, 2.4, 0.2);              // roof beacon
addBox(upper, 0.06, 0.35, 0.2, mDark, -1.28, 1.9, 0.6);          // mirror
addBox(upper, 0.25, 0.12, 0.04, mTail, -0.7, 0.6, -2.33);        // tail lights
addBox(upper, 0.25, 0.12, 0.04, mTail, 0.7, 0.6, -2.33);

// Boom -> arm -> bucket chain. Positive rotation.x pitches the part downwards.
const boomPivot = new THREE.Group();
boomPivot.position.set(0, 0.6, 1.0);
upper.add(boomPivot);
addBox(boomPivot, 0.45, 0.5, 3.6, mYellow, 0, 0, 1.8);
addBox(boomPivot, 0.03, 0.42, 3.2, mDark, -0.24, 0, 1.9);        // side plates
addBox(boomPivot, 0.03, 0.42, 3.2, mDark, 0.24, 0, 1.9);
addPart(boomPivot, pinGeo, mSteel, 0, 0, 0);                      // boom pin

const armPivot = new THREE.Group();
armPivot.position.set(0, 0, 3.6);
boomPivot.add(armPivot);
addBox(armPivot, 0.35, 0.4, 3.0, mYellow, 0, 0, 1.5);
addBox(armPivot, 0.04, 0.3, 2.4, mDark, -0.19, 0, 1.6);          // wear plates
addBox(armPivot, 0.04, 0.3, 2.4, mDark, 0.19, 0, 1.6);
addPart(armPivot, pinGeo, mSteel, 0, 0, 0);                       // arm pin

const bucketPivot = new THREE.Group();
bucketPivot.position.set(0, 0, 3.0);
armPivot.add(bucketPivot);
// Scoop profile: back wall rises behind the pivot, floor slopes down to the lip at the front
const BUCKET_FLOOR_TILT = 0.19;
addBox(bucketPivot, 1.0, 0.75, 0.08, mDark, 0, -0.15, -0.25).rotation.x = -0.15;   // back wall
const floor = addBox(bucketPivot, 1.0, 0.08, 1.17, mDark, 0, -0.61, 0.375);       // floor
floor.rotation.x = BUCKET_FLOOR_TILT;
for (const s of [-1, 1]) {                                                         // side walls
  addBox(bucketPivot, 0.08, 0.6, 1.2, mDark, s * 0.46, -0.3, 0.4).rotation.x = BUCKET_FLOOR_TILT;
}
addBox(bucketPivot, 1.0, 0.1, 0.1, mSteel, 0, -0.74, 0.96);                        // cutting lip
for (const x of [-0.36, -0.18, 0, 0.18, 0.36]) {                                   // teeth on the lip
  addPart(bucketPivot, toothGeo, mSteel, x, -0.8, 1.08).rotation.x = Math.PI / 2 + 0.35;
}
addBox(bucketPivot, 0.04, 0.3, 0.6, mDark, -0.3, 0.1, -0.3);                       // cylinder link plates
addBox(bucketPivot, 0.04, 0.3, 0.6, mDark, 0.3, 0.1, -0.3);
addPart(bucketPivot, pinGeo, mSteel, 0, 0, 0);                                     // bucket pin
const loadMesh = addBox(bucketPivot, 0.9, 0.5, 0.9, mDirt, 0, -0.42, 0.45);
loadMesh.visible = false;

const tipObj = new THREE.Object3D();
tipObj.position.set(0, -0.86, 1.3);
bucketPivot.add(tipObj);

// Hydraulic cylinders: barrel plus chrome rod, stretched between two anchors on the rig each frame
const cylBodyGeo = new THREE.CylinderGeometry(0.07, 0.07, 1, 6);
const cylRodGeo = new THREE.CylinderGeometry(0.04, 0.04, 1, 6);
const hydraulics = [];
const UP = new THREE.Vector3(0, 1, 0);
const hA = new THREE.Vector3(), hB = new THREE.Vector3(), hDir = new THREE.Vector3();
const hQuat = new THREE.Quaternion();

function anchor(parent, x, y, z) {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}

function addHydraulic(a, b) {
  const body = new THREE.Mesh(cylBodyGeo, mDark);
  const rod = new THREE.Mesh(cylRodGeo, mSteel);
  body.castShadow = rod.castShadow = true;
  scene.add(body, rod);
  hydraulics.push({ a, b, body, rod });
}

// Barrel covers the first 60% of the length, the rod the remaining 40%
function updateHydraulics() {
  for (const { a, b, body, rod } of hydraulics) {
    a.getWorldPosition(hA);
    b.getWorldPosition(hB);
    hDir.subVectors(hB, hA);
    const len = hDir.length();
    hDir.divideScalar(len);
    hQuat.setFromUnitVectors(UP, hDir);
    body.quaternion.copy(hQuat);
    rod.quaternion.copy(hQuat);
    body.position.copy(hA).addScaledVector(hDir, len * 0.3);
    body.scale.set(1, len * 0.6, 1);
    rod.position.copy(hA).addScaledVector(hDir, len * 0.8);
    rod.scale.set(1, len * 0.4, 1);
  }
}

for (const s of [-1, 1]) {
  addHydraulic(anchor(upper, s * 0.55, 1.1, 1.3), anchor(boomPivot, s * 0.32, 0.05, 1.5));       // boom
  addHydraulic(anchor(boomPivot, s * 0.32, -0.15, 1.4), anchor(armPivot, s * 0.3, -0.15, 0.3));  // arm
  addHydraulic(anchor(armPivot, s * 0.3, 0.1, 1.6), anchor(bucketPivot, s * 0.3, 0.1, -0.5));    // bucket
}

// ---------- State ----------
const state = {
  px: 0, pz: 0, heading: 0,
  boom: -0.2, arm: 0.6, bucket: 0.0,
  load: 0, delivered: 0,
};
boomPivot.rotation.x = state.boom;
armPivot.rotation.x = state.arm;
bucketPivot.rotation.x = state.bucket;

const keys = {};
const camCtl = { off: Math.PI, dist: 12, height: 4, cabView: false, dragging: false };
let speedNow = 0;
let statusText = 'Idle';

// ---------- Input ----------
let audioCtx = null, engineOsc = null, engineGain = null;
function startAudio() {
  if (audioCtx) return;
  audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  engineOsc = audioCtx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 35;
  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 400;
  engineGain = audioCtx.createGain();
  engineGain.gain.value = 0.03;
  engineOsc.connect(filter).connect(engineGain).connect(audioCtx.destination);
  engineOsc.start();
}

window.addEventListener('keydown', e => {
  keys[e.code] = true;
  startAudio();
  if (e.code === 'KeyC') camCtl.cabView = !camCtl.cabView;
  if (e.code === 'Space') e.preventDefault();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

const canvas = renderer.domElement;
canvas.addEventListener('pointerdown', () => { camCtl.dragging = true; });
window.addEventListener('pointerup', () => { camCtl.dragging = false; });
window.addEventListener('pointermove', e => {
  if (!camCtl.dragging) return;
  camCtl.off -= e.movementX * 0.006;
  camCtl.height = clamp(camCtl.height - e.movementY * 0.05, 1.5, 15);
});
canvas.addEventListener('wheel', e => {
  camCtl.dist = clamp(camCtl.dist + e.deltaY * 0.01, 5, 35);
  e.preventDefault();
}, { passive: false });

document.getElementById('start').addEventListener('click', e => {
  e.currentTarget.style.display = 'none';
  startAudio();
});

// ---------- HUD ----------
const el = id => document.getElementById(id);
const hud = {
  status: el('hudStatus'), speed: el('hudSpeed'), bucket: el('hudBucket'), delivered: el('hudDelivered'), msg: el('msg'),
};
let msgTimer = 0;
function flash(text) {
  hud.msg.textContent = text;
  hud.msg.style.opacity = 1;
  msgTimer = 2.5;
}

// ---------- Simulation helpers ----------
function blockedAt(x, z) {
  return obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + MACHINE_RADIUS);
}

function dig(tip, dt) {
  const room = MAX_LOAD - state.load;
  const cells = [];
  let total = 0;
  forEachCellNear(tip.x, tip.z, DIG_RADIUS, (g, w) => {
    const dh = Math.min(H[g] - tip.y, DIG_LOWER * dt * w);
    if (dh > 0) { cells.push(g, dh); total += dh; }
  });
  if (total <= 0) return;
  const volume = total * CELL * CELL;
  const scale = Math.min(1, room / volume);
  for (let k = 0; k < cells.length; k += 2) H[cells[k]] -= cells[k + 1] * scale;
  state.load += volume * scale;
  terrainDirty = true;
  statusText = 'Digging';
}

function dump(tip, dt) {
  const amount = Math.min(state.load, DUMP_RATE * dt);
  const cells = [];
  let wsum = 0;
  forEachCellNear(tip.x, tip.z, DUMP_RADIUS, (g, w) => { cells.push(g, w); wsum += w; });
  if (wsum <= 0) return;
  const k = amount / (wsum * CELL * CELL);
  for (let i = 0; i < cells.length; i += 2) H[cells[i]] += cells[i + 1] * k;
  state.load -= amount;
  if (inZone(tip.x, tip.z)) {
    state.delivered += amount;
    if (state.delivered >= TARGET_VOLUME && !state.complete) {
      state.complete = true;
      flash('Mission complete! 30 m³ delivered.');
    }
  }
  terrainDirty = true;
  statusText = 'Dumping';
}

// ---------- Update ----------
const tipW = new THREE.Vector3();
const camDesired = new THREE.Vector3();
const camLook = new THREE.Vector3();
const localV = new THREE.Vector3();
let firstFrame = true;

function update(dt) {
  const k = c => (keys[c] ? 1 : 0);
  statusText = 'Idle';

  // Tracks: forward/back on both sides, steering by differential
  const fwd = k('KeyW') - k('KeyS');
  const turn = k('KeyA') - k('KeyD');
  const L = clamp(fwd - turn, -1, 1);
  const R = clamp(fwd + turn, -1, 1);
  const speed = (L + R) / 2 * DRIVE_SPEED;
  state.heading += (R - L) * 0.5 * TURN_RATE * dt;
  const dirX = Math.sin(state.heading), dirZ = Math.cos(state.heading);
  const nx = clamp(state.px + dirX * speed * dt, -WORLD / 2 + 8, WORLD / 2 - 8);
  const nz = clamp(state.pz + dirZ * speed * dt, -WORLD / 2 + 8, WORLD / 2 - 8);
  if (!blockedAt(nx, nz)) { state.px = nx; state.pz = nz; }
  speedNow = speed;
  if (fwd || turn) statusText = 'Driving';

  // Upper body swing
  upper.rotation.y += (k('KeyE') - k('KeyQ')) * SWING_RATE * dt;

  // Boom / arm / bucket
  state.boom = clamp(state.boom + (k('KeyF') - k('KeyR')) * BOOM_RATE * dt, ...LIMITS.boom);
  state.arm = clamp(state.arm + (k('KeyG') - k('KeyT')) * ARM_RATE * dt, ...LIMITS.arm);
  state.bucket = clamp(state.bucket + (k('KeyY') - k('KeyH')) * BUCKET_RATE * dt, ...LIMITS.bucket);
  boomPivot.rotation.x = state.boom;
  armPivot.rotation.x = state.arm;
  bucketPivot.rotation.x = state.bucket;

  // Place chassis on the terrain and align it to the slope
  const h = state.heading;
  const frontH = terrainH(state.px + dirX * 2.1, state.pz + dirZ * 2.1);
  const backH = terrainH(state.px - dirX * 2.1, state.pz - dirZ * 2.1);
  const leftH = terrainH(state.px + Math.cos(h) * 1.3, state.pz - Math.sin(h) * 1.3);
  const rightH = terrainH(state.px - Math.cos(h) * 1.3, state.pz + Math.sin(h) * 1.3);
  const pitch = -Math.atan2(frontH - backH, 4.2);
  const roll = Math.atan2(leftH - rightH, 2.6);
  machine.position.set(state.px, (frontH + backH + leftH + rightH) / 4, state.pz);
  machine.rotation.set(pitch, h, roll);
  machine.updateMatrixWorld(true);
  updateHydraulics();

  // Digging / dumping at the bucket tip
  tipObj.getWorldPosition(tipW);
  if (k('KeyX') && state.load > 0) {
    dump(tipW, dt);
  } else if (tipW.y < terrainH(tipW.x, tipW.z) - 0.05 && state.load < MAX_LOAD) {
    dig(tipW, dt);
  }
  if (terrainDirty) {
    syncTerrain();
    terrainDirty = false;
  }
  loadMesh.visible = state.load > 0.01;
  loadMesh.scale.y = Math.max(0.05, state.load / MAX_LOAD);

  // Engine sound follows activity
  if (audioCtx) {
    const activity = clamp((Math.abs(fwd) + Math.abs(turn) + Math.abs(k('KeyQ') - k('KeyE')) + Math.abs(k('KeyR') - k('KeyF')) + Math.abs(k('KeyT') - k('KeyG')) + Math.abs(k('KeyY') - k('KeyH'))) / 2, 0, 1);
    engineOsc.frequency.setTargetAtTime(35 + 30 * activity, audioCtx.currentTime, 0.1);
    engineGain.gain.setTargetAtTime(0.03 + 0.03 * activity, audioCtx.currentTime, 0.1);
  }

  // Camera
  upper.updateMatrixWorld(true);
  const follow = 1 - Math.exp(-6 * dt);
  if (camCtl.cabView) {
    camDesired.copy(upper.localToWorld(localV.set(-0.5, 1.9, 0.5)));
    camLook.copy(upper.localToWorld(localV.set(-0.5, 1.5, 12)));
    camera.position.copy(camDesired);
  } else {
    const target = new THREE.Vector3(state.px, machine.position.y + 2.2, state.pz);
    const a = state.heading + camCtl.off;
    camDesired.set(target.x + Math.sin(a) * camCtl.dist, target.y + camCtl.height, target.z + Math.cos(a) * camCtl.dist);
    if (firstFrame) camera.position.copy(camDesired);
    else camera.position.lerp(camDesired, follow);
    camLook.copy(target);
  }
  camera.lookAt(camLook);
  firstFrame = false;

  // HUD
  hud.status.textContent = statusText;
  hud.speed.textContent = `${Math.abs(speedNow).toFixed(1)} m/s`;
  hud.bucket.textContent = `${state.load.toFixed(2)} / ${MAX_LOAD} m³`;
  hud.delivered.textContent = `${state.delivered.toFixed(1)} / ${TARGET_VOLUME} m³`;
  if (msgTimer > 0) {
    msgTimer -= dt;
    if (msgTimer <= 0) hud.msg.style.opacity = 0;
  }
}

// ---------- Loop ----------
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

frame();
