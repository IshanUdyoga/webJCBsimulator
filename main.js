import * as THREE from 'three';

// ---------- Tunables ----------
const WORLD = 160;          // terrain size in metres
const SEG = 100;            // terrain cells per side
const CELL = WORLD / SEG;
const N1 = SEG + 1;
const MAX_LOAD = 2.5;       // bucket capacity (m³)
const DIG_LOWER = 0.8;      // max lowering speed of ground under the tip (m/s)
const DIG_RADIUS = 1.1;
const DUMP_RATE = 1.8;      // m³/s, X empties the bucket
const DRIVE_SPEED = 3.5;    // m/s
const TURN_RATE = 0.9;      // rad/s at full track differential
const SWING_RATE = 0.6;     // max swing speed (rad/s)
const SWING_ACCEL = 0.5;    // swing speed-up (rad/s²)
const SWING_BRAKE = 0.9;    // swing slow-down when released (rad/s²)
const BOOM_RATE = 0.7;
const ARM_RATE = 0.9;
const BUCKET_RATE = 1.2;
const TILT_RATE = 0.8;      // rad/s
const LIMITS = { boom: [-0.9, 0.7], arm: [-2.2, 1.9], bucket: [-2.2, 1.0], tilt: [-0.7, 0.7] };
const MACHINE_RADIUS = 2.6;
const ZONE = { x: 30, z: -25, size: 9 };
const TARGET_VOLUME = 30;
const CAB_HZ = 1.6;         // cab mount natural frequency
const CAB_DAMPING = 0.3;    // cab mount damping ratio
const CAB_STROKE = 0.06;    // max cab travel on its mounts (m)
const CAB_ANGLE_MAX = 0.06; // max cab lean (rad)
const CAB_ROLL_LEAN = 0.05; // cab lean per unit swing acceleration (rad per rad/s²)
const CAB_PITCH_LEAN = 0.002; // cab nod per unit drive acceleration (rad per m/s²)
const CAB_TURN_LEAN = 0.03;  // cab lean per unit sideways acceleration when steering (rad per m/s²)
const CAB_YAW_LEAN = 0.003;  // cab twist per unit steering acceleration (rad per rad/s²)
const ENGINE_HZ = 13;       // engine vibration frequency
const ENGINE_SHAKE = 0.015; // max cab engine shake (m)
const ATTACH_PITCH_LEAN = 0.004; // cab nod per unit boom/arm acceleration (rad per rad/s²)
const EXHAUST_SWAY = 0.02;      // exhaust stack sway from engine vibration (rad)
const SMOKE_MAX = 48;           // exhaust smoke puffs in the pool
const SMOKE_RATE = 10;          // puffs per second at full engine load
const SMOKE_LIFE = 3;           // seconds a smoke puff lives
const TRACK_RESPONSE = 3;       // track belt spin-up and braking response (1/s)
const ATTACH_ROLL_LEAN = 0.003;  // cab roll per unit tilt acceleration (rad per rad/s²)
const BUCKET_KICK = 0.1;    // cab bounce per unit bucket acceleration (m/s² per rad/s²)
const DIG_SHAKE = 0.012;    // cab jolt while the bucket digs into the ground (m)
const SPILL_OPEN = -1.0;    // bucket angle (negative = open, H) where the cup opens enough for soil to spill (rad)
const SPILL_FULL = 0.8;     // further opening (rad) for the full spill rate
const SPILL_RATE = 2.0;     // soil spill rate from a fully open bucket (m³/s)
const SOIL_PARTICLE = 0.02; // soil volume carried by each falling particle (m³)
const SOIL_MAX = 400;       // falling soil particles in the pool
const SOIL_SIZE = 0.12;     // falling soil particle size (m)
const SOIL_SPREAD = 0.8;    // radius over which a landing particle spreads its soil (m)
const REPOSE = 0.7;         // steepest stable slope, rise over run (about 35°)
const RELAX_CELLS = 3;      // cells settled around each landing or digging point
const RELAX_STEP = 0.35;    // share of an unstable slope moved per settling pass
const WALK_SPEED = 1.5;     // operator walking speed on foot (m/s)
const RUN_SPEED = 3.2;      // operator speed on foot while holding Shift (m/s)
const WALK_TURN = 2.5;      // operator turn rate on foot (rad/s)
const PERSON_RADIUS = 0.4;  // operator collision radius (m)
const EXIT_TIME = 1.4;      // seconds the operator takes to climb out of the cab
const EXIT_OFFSET = 3.2;    // ground spot the operator steps onto, from the machine centre (m)
const BOARD_RANGE = 3.5;    // how close the operator must be to the cab door to climb back in (m)
const ENGINE_SPINDOWN = 1.5; // engine wind-down and start-up response (1/s)
const TRUCK_MAX = 8;          // dump truck top speed (m/s)
const TRUCK_REVERSE = 3;      // dump truck reverse speed (m/s)
const TRUCK_ACCEL = 3;        // throttle response (m/s²)
const TRUCK_BRAKE = 6;        // braking (m/s²)
const TRUCK_COAST = 1.5;      // slow-down when the throttle is released (m/s²)
const TRUCK_WHEELBASE = 4.5;  // front to rear axle distance (m)
const TRUCK_STEER_MAX = 0.5;  // max front wheel angle (rad)
const TRUCK_STEER_RATE = 2.5; // steering response (rad/s)
const TRUCK_RADIUS = 3.2;     // truck collision radius (m)
const TRUCK_CAPACITY = 8;     // bed capacity (m³)
const TRUCK_TIP_MAX = 0.75;   // max bed tip angle (rad)
const TRUCK_TIP_RATE = 0.5;   // bed tipping speed (rad/s)
const TRUCK_POUR_TIP = 0.2;   // bed angle at which the load starts to slide out (rad)
const TRUCK_POUR_RATE = 4;    // pour rate from a fully tipped bed (m³/s)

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
  obstacles.push({ x, z, r: 1.0 * s, s, g });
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

// Decorative low-poly bushes: not added to obstacles, so the machine drives through them
const bushGeo = new THREE.IcosahedronGeometry(0.6, 0);
const bushMats = [0x3f8f3a, 0x4f9d3f, 0x2e7332].map(c => new THREE.MeshStandardMaterial({ color: c, flatShading: true }));
for (let n = 0; n < 120; n++) {
  const p = randomFreeSpot(0.5);
  if (!p) continue;
  const b = new THREE.Mesh(bushGeo, bushMats[Math.floor(rand() * bushMats.length)]);
  const s = 0.7 + rand() * 0.8;
  b.scale.set(s, s * 0.7, s);
  b.position.set(p.x, terrainH(p.x, p.z) + 0.3 * s, p.z);
  b.rotation.y = rand() * Math.PI * 2;
  b.castShadow = b.receiveShadow = true;
  scene.add(b);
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
const mBucket = new THREE.MeshStandardMaterial({ color: 0x4b4f56, roughness: 0.6, flatShading: true });

// Black "JCB" lettering on yellow for side decals
function logoTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ffc20e';
  g.fillRect(0, 0, 128, 64);
  g.fillStyle = '#111';
  g.font = 'bold 44px Arial';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('JCB', 64, 34);
  return new THREE.CanvasTexture(c);
}
const logoMat = new THREE.MeshBasicMaterial({ map: logoTexture() });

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
const exhaustGeo = new THREE.CylinderGeometry(0.07, 0.07, 1.4, 6);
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

// Track loop: top run moves toward the front (+Z) when the belt drives forward
const TRACK_HALF = 2.35, TRACK_C_Y = 0.4, TRACK_R = 0.36;
const TRACK_TOP = TRACK_C_Y + TRACK_R, TRACK_BOTTOM = TRACK_C_Y - TRACK_R;
const TRACK_STRAIGHT = 2 * TRACK_HALF, TRACK_ARC = Math.PI * TRACK_R;
const TRACK_LEN = 2 * TRACK_STRAIGHT + 2 * TRACK_ARC;
const CLEATS = 20;
const cleatGeo = new THREE.BoxGeometry(0.75, 0.06, 0.14);
const wheelSpin = [];  // {mesh, r, side}: idlers, sprockets and rollers that turn with the belt
const cleats = [];     // {mesh, side, u}: grousers that travel around the loop
for (const s of [-1, 1]) {
  addBox(machine, 0.75, 0.7, 4.8, mRubber, s * 1.2, 0.35, 0);    // track belt
  addBox(machine, 0.95, 0.08, 4.3, mYellow, s * 1.2, 0.9, 0);    // track fender
  addBox(machine, 0.12, 0.3, 4.4, mDark, s * 1.6, 0.5, 0);       // track frame
  for (let i = 0; i < CLEATS; i++) {
    cleats.push({ mesh: addPart(machine, cleatGeo, mDark, s * 1.2, TRACK_TOP, 0), side: s, u: i * TRACK_LEN / CLEATS });
  }
  wheelSpin.push({ mesh: addPart(machine, idlerGeo, mSteel, s * 1.2, TRACK_C_Y, TRACK_HALF), r: TRACK_R, side: s });    // front idler
  wheelSpin.push({ mesh: addPart(machine, sprocketGeo, mDark, s * 1.2, TRACK_C_Y, -TRACK_HALF), r: 0.3, side: s });     // rear sprocket
  wheelSpin.push({ mesh: addPart(machine, rollerGeo, mDark, s * 1.2, 0.2, 0), r: 0.2, side: s });                       // track roller
}

// Position and tangent angle (rotation.x) of a point at distance u around the track loop
const trackPose = { y: 0, z: 0, a: 0 };
function trackPoint(u) {
  if (u < TRACK_STRAIGHT) {
    trackPose.z = -TRACK_HALF + u; trackPose.y = TRACK_TOP; trackPose.a = 0;
    return;
  }
  u -= TRACK_STRAIGHT;
  if (u < TRACK_ARC) {
    const phi = Math.PI / 2 - u / TRACK_R;
    trackPose.z = TRACK_HALF + TRACK_R * Math.cos(phi);
    trackPose.y = TRACK_C_Y + TRACK_R * Math.sin(phi);
    trackPose.a = Math.PI / 2 - phi;
    return;
  }
  u -= TRACK_ARC;
  if (u < TRACK_STRAIGHT) {
    trackPose.z = TRACK_HALF - u; trackPose.y = TRACK_BOTTOM; trackPose.a = Math.PI;
    return;
  }
  u -= TRACK_STRAIGHT;
  const phi = -Math.PI / 2 - u / TRACK_R;
  trackPose.z = -TRACK_HALF + TRACK_R * Math.cos(phi);
  trackPose.y = TRACK_C_Y + TRACK_R * Math.sin(phi);
  trackPose.a = Math.PI / 2 - phi;
}

// cmdL / cmdR: commanded belt speed per side (m/s)
function updateTracks(dt, cmdL, cmdR) {
  const tr = state.track;
  const k = 1 - Math.exp(-TRACK_RESPONSE * dt);
  tr.vL += (cmdL - tr.vL) * k;
  tr.vR += (cmdR - tr.vR) * k;
  tr.dL += tr.vL * dt;
  tr.dR += tr.vR * dt;
  for (const w of wheelSpin) w.mesh.rotation.x = (w.side < 0 ? tr.dL : tr.dR) / w.r;
  for (const c of cleats) {
    const dist = c.side < 0 ? tr.dL : tr.dR;
    trackPoint((((c.u + dist) % TRACK_LEN) + TRACK_LEN) % TRACK_LEN);
    c.mesh.position.set(c.side * 1.2, trackPose.y, trackPose.z);
    c.mesh.rotation.x = trackPose.a;
  }
}

// Upper body (swings around Y)
const upper = new THREE.Group();
upper.position.set(0, 0.85, 0);
machine.add(upper);
// Slewing house: deck plate, left engine bay with railings, right-side cab, rear counterweight
addBox(upper, 2.0, 0.5, 2.8, mYellow, 0, 0.5, -0.4);             // deck plate
addBox(upper, 2.2, 1.0, 0.9, mDark, 0, 0.75, -1.95);             // counterweight
addBox(upper, 1.1, 0.9, 2.0, mYellow, -0.45, 1.0, -0.8);         // engine bay
for (const z of [-1.2, -1.0, -0.8]) addBox(upper, 0.9, 0.04, 0.08, mDark, -0.45, 1.47, z); // hood louvres
addBox(upper, 0.04, 0.6, 1.0, mDark, -1.01, 1.0, -0.8);          // engine side grille
const exhaustStack = new THREE.Group();
exhaustStack.position.set(-0.85, 2.0, -1.3);
upper.add(exhaustStack);
addPart(exhaustStack, exhaustGeo, mDark, 0, 0, 0);               // exhaust stack, sways with the engine
const exhaustTop = partAnchor(exhaustStack, 0, 0.72, 0);         // smoke source at the stack outlet
for (const [x, z] of [[-1.0, -1.8], [0.1, -1.8], [-1.0, 0.2], [0.1, 0.2]]) {
  addBox(upper, 0.05, 0.4, 0.05, mDark, x, 1.65, z);             // railing posts
}
addBox(upper, 1.15, 0.05, 0.05, mDark, -0.45, 1.85, -1.8);       // railings
addBox(upper, 1.15, 0.05, 0.05, mDark, -0.45, 1.85, 0.2);
addBox(upper, 0.05, 0.05, 2.0, mDark, -1.0, 1.85, -0.8);
addBox(upper, 0.05, 0.05, 2.0, mDark, 0.1, 1.85, -0.8);

// Cab group: body, glass and lights move on the cab mounts (vibration, lean)
const cab = new THREE.Group();
upper.add(cab);
addBox(cab, 1.2, 1.4, 1.4, mYellow, 0.55, 1.5, 0.3);             // cab body
addBox(cab, 1.35, 0.1, 1.55, mDark, 0.55, 2.25, 0.3);            // cab roof
addBox(cab, 1.0, 0.9, 0.04, mGlass, 0.55, 1.65, 1.02);           // front windscreen
addBox(cab, 0.04, 0.9, 1.1, mGlass, 1.17, 1.65, 0.3);            // right side window
addBox(cab, 1.0, 0.8, 0.04, mGlass, 0.55, 1.6, -0.42);           // rear window
for (const [x, z] of [[0.0, 1.0], [1.1, 1.0], [0.0, -0.4], [1.1, -0.4]]) {
  addBox(cab, 0.08, 1.4, 0.08, mDark, x, 1.5, z);                // cab pillars
}
addBox(cab, 0.2, 0.12, 0.06, mLight, 0.2, 1.95, 1.05);           // headlights
addBox(cab, 0.2, 0.12, 0.06, mLight, 0.9, 1.95, 1.05);
addPart(cab, beaconGeo, mBeacon, 0.55, 2.36, 0.3);               // roof beacon
addBox(cab, 0.06, 0.35, 0.2, mDark, 1.25, 1.9, 0.9);             // mirror
addBox(upper, 0.8, 0.5, 0.5, mDark, -0.2, 0.5, 1.25);            // boom mount
addBox(upper, 0.25, 0.12, 0.04, mTail, -0.6, 0.6, -2.42);        // tail lights
addBox(upper, 0.25, 0.12, 0.04, mTail, 0.6, 0.6, -2.42);

// JCB decals: black lettering on yellow, on both counterweight sides
for (const s of [-1, 1]) {
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.4), logoMat);
  decal.position.set(s * 1.111, 0.75, -1.95);
  decal.rotation.y = s * Math.PI / 2;
  upper.add(decal);
}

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

const tiltPivot = new THREE.Group();
tiltPivot.position.set(0, 0, 3.0);
armPivot.add(tiltPivot);
const bucketPivot = new THREE.Group();
tiltPivot.add(bucketPivot);
addPart(tiltPivot, new THREE.CylinderGeometry(0.28, 0.28, 0.3, 6).rotateX(Math.PI / 2), mDark, 0, 0, 0);  // tilt rotator housing, axis along the arm
// Backhoe bucket, side profile (x = forward along the arm, y = up). Like a real JCB backhoe bucket the big rounded
// back faces AWAY from the machine (forward, +z) and the cutting edge + teeth point back toward the cab (-z),
// so the cavity opens towards the machine and curling (Y) pulls the teeth in and up. The profile is extruded across
// the bucket width, then closed off with flat side plates.
const bucketProfile = new THREE.Shape([
  new THREE.Vector2(0.0, 0.05),     // heel top (outer)
  new THREE.Vector2(0.22, -0.02),   // rounded back, shoulder
  new THREE.Vector2(0.36, -0.2),    // rounded back, upper
  new THREE.Vector2(0.4, -0.4),     // rounded back, middle
  new THREE.Vector2(0.34, -0.6),    // rounded back, lower
  new THREE.Vector2(0.2, -0.76),    // rear floor corner
  new THREE.Vector2(-0.1, -0.88),   // floor underside
  new THREE.Vector2(-0.5, -0.92),   // floor underside, towards the cab
  new THREE.Vector2(-0.85, -0.95),  // cutting edge tip
  new THREE.Vector2(-0.72, -0.8),   // lip underside
  new THREE.Vector2(-0.66, -0.62),  // lip top, opening edge
  new THREE.Vector2(-0.42, -0.74),  // inner floor, front
  new THREE.Vector2(-0.1, -0.7),    // inner floor
  new THREE.Vector2(0.12, -0.58),   // inner floor, rear
  new THREE.Vector2(0.2, -0.35),    // inner back wall
  new THREE.Vector2(0.14, -0.1),    // inner back wall, upper
  new THREE.Vector2(0.04, 0.0),     // inner heel
]);
const bucketGeo = new THREE.ExtrudeGeometry(bucketProfile, { depth: 1.0, bevelEnabled: false })
  .translate(0, 0, -0.5)
  .rotateY(-Math.PI / 2);
addPart(bucketPivot, bucketGeo, mBucket, 0, 0, 0);
// Flat side plates closing the cup, with mounting ears up at the pivot / link pin
const plateShape = new THREE.Shape([
  new THREE.Vector2(0.0, 0.05),
  new THREE.Vector2(0.22, -0.02),
  new THREE.Vector2(0.36, -0.2),
  new THREE.Vector2(0.4, -0.4),
  new THREE.Vector2(0.34, -0.6),
  new THREE.Vector2(0.2, -0.76),
  new THREE.Vector2(-0.1, -0.88),
  new THREE.Vector2(-0.5, -0.92),
  new THREE.Vector2(-0.85, -0.95),  // cutting edge tip
  new THREE.Vector2(-0.6, -0.15),   // mouth line, up to the ear
  new THREE.Vector2(-0.55, 0.18),   // link ear
  new THREE.Vector2(-0.1, 0.18),
]);
const plateGeo = new THREE.ExtrudeGeometry(plateShape, { depth: 0.05, bevelEnabled: false })
  .translate(0, 0, -0.025)
  .rotateY(-Math.PI / 2);
for (const sx of [-0.5, 0.5]) addPart(bucketPivot, plateGeo, mBucket, sx, 0, 0);
for (const x of [-0.4, -0.2, 0, 0.2, 0.4]) {                                       // teeth on the cutting edge, pointing at the cab
  addPart(bucketPivot, toothGeo, mSteel, x, -0.88, -0.76).rotation.x = -(Math.PI / 2 + 0.35);
}
addBox(bucketPivot, 0.04, 0.3, 0.5, mDark, -0.3, 0.1, -0.5);                       // cylinder link plates
addBox(bucketPivot, 0.04, 0.3, 0.5, mDark, 0.3, 0.1, -0.5);
addPart(bucketPivot, pinGeo, mSteel, 0, 0, 0);                                     // bucket pin
const loadMesh = addBox(bucketPivot, 0.9, 0.3, 0.6, mDirt, 0, -0.5, -0.2);      // soil sits inside the cup
loadMesh.visible = false;

const tipObj = new THREE.Object3D();
tipObj.position.set(0, -0.95, -0.9);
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
  addHydraulic(anchor(armPivot, s * 0.3, 0.1, 2.3), anchor(tiltPivot, s * 0.28, 0.18, 0));       // tilt rotator
}

// ---------- State ----------
const state = {
  px: 0, pz: 0, heading: 0,
  boom: -0.2, arm: 0.6, bucket: -0.3, tilt: 0,
  load: 0, delivered: 0,
  swingVel: 0, time: 0,
  // Track belt speed (m/s, lags drive commands) and travelled distance for each side (left, right)
  track: { vL: 0, vR: 0, dL: 0, dR: 0 },
  cab: { y: 0, vy: 0, roll: 0, vRoll: 0, pitch: 0, vPitch: 0, yaw: 0, vYaw: 0 },
  // Filtered chassis motion that drives the cab
  base: { y: 0, vy: 0, ay: 0, speed: 0, ax: 0, turnRate: 0, turnAcc: 0, lat: 0 },
  // Attachment joints: position, velocity and smoothed acceleration, used for cab reaction forces
  joints: {
    boom: { pos: -0.2, vel: 0, acc: 0 }, arm: { pos: 0.6, vel: 0, acc: 0 },
    bucket: { pos: -0.3, vel: 0, acc: 0 }, tilt: { pos: 0, vel: 0, acc: 0 },
  },
  digging: false,
  // Operator: seated → exiting → onfoot (engine off) → boarding → seated (engine on)
  operator: 'seated', vehicle: 'excavator', transT: 0, transDur: EXIT_TIME, engineOn: true, engineLevel: 1,
  vehicle: 'excavator', // which vehicle the operator is in or last left: 'excavator' | 'truck'
  person: { x: 0, y: 0, z: 0, heading: 0, walk: 0, amp: 0, fromX: 0, fromY: 0, fromZ: 0, toX: 0, toZ: 0 },
};
boomPivot.rotation.x = state.boom;
armPivot.rotation.x = state.arm;
tiltPivot.rotation.z = state.tilt;
bucketPivot.rotation.x = state.bucket;

// ---------- Operator on foot ----------
const mSkin = new THREE.MeshStandardMaterial({ color: 0xe0b08a, roughness: 0.8, flatShading: true });
const mShirt = new THREE.MeshStandardMaterial({ color: 0x2f6fb0, roughness: 0.8, flatShading: true });
const headGeo = new THREE.DodecahedronGeometry(0.17, 0);
const person = new THREE.Group();
scene.add(person);
addPart(person, headGeo, mSkin, 0, 1.72, 0);
addBox(person, 0.5, 0.7, 0.3, mShirt, 0, 1.25, 0);     // torso
addBox(person, 0.42, 0.1, 0.42, mYellow, 0, 1.92, 0);  // hard hat
// Legs and arms hang from hip and shoulder pivots so they can swing while walking
function limb(x, y, len, w, mat) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, 0);
  person.add(pivot);
  addBox(pivot, w, len, w + 0.04, mat, 0, -len / 2, 0);
  return pivot;
}
const personLegs = [limb(-0.13, 0.9, 0.88, 0.2, mDark), limb(0.13, 0.9, 0.88, 0.2, mDark)];
const personArms = [limb(-0.36, 1.5, 0.6, 0.16, mShirt), limb(0.36, 1.5, 0.6, 0.16, mShirt)];
person.visible = false;
const DOOR_LOCAL = new THREE.Vector3(1.2, 0.8, 0.3); // cab door floor, in cab space

// Part numbers: invisible anchors on each part, projected to screen each frame (toggle with N)
function partAnchor(parent, x, y, z) {
  const o = new THREE.Object3D();
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
const PART_NAMES = [
  'Left track', 'Right track', 'Slew ring', 'Counterweight', 'Engine bay', 'Exhaust stack',
  'Operator cab', 'Boom', 'Arm', 'Tilt rotator', 'Bucket', 'Bucket teeth',
];
const partTags = [
  partAnchor(machine, -1.2, 0.9, 0),
  partAnchor(machine, 1.2, 0.9, 0),
  partAnchor(machine, 0.9, 0.85, 0.6),
  partAnchor(upper, 0, 1.6, -1.95),
  partAnchor(upper, -0.45, 1.6, -0.8),
  partAnchor(upper, -0.85, 2.3, -1.3),
  partAnchor(cab, 0.55, 2.6, 0.3),
  partAnchor(boomPivot, 0, 0.5, 1.8),
  partAnchor(armPivot, 0, 0.5, 1.5),
  partAnchor(tiltPivot, 0, 0.5, 0),
  partAnchor(bucketPivot, 0, 0.45, -0.2),
  partAnchor(bucketPivot, 0, -0.8, -0.85),
].map((obj, i) => {
  const tag = document.createElement('div');
  tag.className = 'tag';
  tag.textContent = String(i + 1);
  return { obj, tag };
});
const tagLayer = document.createElement('div');
tagLayer.id = 'partTags';
const legend = document.createElement('div');
legend.id = 'partLegend';
legend.className = 'panel';
PART_NAMES.forEach((name, i) => {
  const row = document.createElement('div');
  const num = document.createElement('b');
  num.textContent = `${i + 1} `;
  row.append(num, name);
  legend.appendChild(row);
  tagLayer.appendChild(partTags[i].tag);
});
document.body.append(tagLayer, legend);
const labelCtl = { on: false };
const labelW = new THREE.Vector3(), labelS = new THREE.Vector3();
function setPartLabels(on) {
  labelCtl.on = on;
  tagLayer.style.display = legend.style.display = on ? 'block' : 'none';
}
function updatePartLabels() {
  if (!labelCtl.on) return;
  camera.updateMatrixWorld();
  for (const p of partTags) {
    // Camera looks down -Z, so a point in front of the camera has negative view-space z
    p.obj.getWorldPosition(labelW);
    if (labelW.applyMatrix4(camera.matrixWorldInverse).z > 0) {
      p.tag.style.display = 'none';
      continue;
    }
    p.obj.getWorldPosition(labelS).project(camera);
    p.tag.style.display = 'block';
    p.tag.style.transform = `translate(${(labelS.x + 1) * 0.5 * window.innerWidth}px, ${(1 - labelS.y) * 0.5 * window.innerHeight}px)`;
  }
}

// ---------- Exhaust smoke ----------
const SMOKE_GEO = new THREE.IcosahedronGeometry(0.35, 1);
const WIND_X = 0.6, WIND_Z = 0.2;
const smokePuffs = [];
for (let i = 0; i < SMOKE_MAX; i++) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x9a9a9a, transparent: true, opacity: 0, depthWrite: false });
  const mesh = new THREE.Mesh(SMOKE_GEO, mat);
  mesh.visible = false;
  scene.add(mesh);
  smokePuffs.push({ mesh, mat, age: 0, base: 1, vx: 0, vy: 0, vz: 0, active: false });
}
let smokeNext = 0, smokeAcc = 0, smokeSeed = 4242;
const smokeRand = () => (smokeSeed = (smokeSeed * 16807) % 2147483647) / 2147483647;
const exhaustSrc = new THREE.Vector3();

// load: 0–1 engine intensity; mvx/mvz: machine world velocity
function updateExhaust(dt, load, mvx, mvz) {
  const sway = EXHAUST_SWAY * (0.4 + load) * (0.7 + 0.3 * Math.sin(state.time * 0.9));
  exhaustStack.rotation.x = sway * Math.sin(2 * Math.PI * ENGINE_HZ * state.time);
  exhaustStack.rotation.z = 0.5 * sway * Math.sin(2 * Math.PI * ENGINE_HZ * 0.87 * state.time + 1.3) - 0.5 * state.base.lat * 0.1;

  smokeAcc += SMOKE_RATE * load * dt;
  exhaustTop.getWorldPosition(exhaustSrc);
  while (smokeAcc >= 1) {
    smokeAcc -= 1;
    const p = smokePuffs[smokeNext];
    smokeNext = (smokeNext + 1) % SMOKE_MAX;
    p.active = true;
    p.age = 0;
    p.base = 0.6 + 0.3 * smokeRand();
    p.mesh.position.set(exhaustSrc.x, exhaustSrc.y, exhaustSrc.z);
    p.vx = mvx * 0.5 + WIND_X * (0.7 + 0.6 * smokeRand());
    p.vy = 1.0 + 0.3 * smokeRand();
    p.vz = mvz * 0.5 + WIND_Z * (0.7 + 0.6 * smokeRand());
    p.mesh.visible = true;
  }

  const shade = 0.45 + 0.4 * (1 - load);
  for (const p of smokePuffs) {
    if (!p.active) continue;
    p.age += dt;
    if (p.age >= SMOKE_LIFE) {
      p.active = false;
      p.mesh.visible = false;
      continue;
    }
    const m = p.mesh;
    m.position.x += p.vx * dt;
    m.position.y += p.vy * dt;
    m.position.z += p.vz * dt;
    const fade = p.age / SMOKE_LIFE;
    m.scale.setScalar(p.base * (1 + 1.2 * fade));
    p.mat.opacity = 0.5 * (1 - fade) * Math.min(1, p.age * 4);
    p.mat.color.setRGB(shade, shade, shade);
  }
}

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
  if (e.code === 'KeyN') setPartLabels(!labelCtl.on);
  if (e.code === 'KeyO') toggleOperator();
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
  if (Math.hypot(truck.px - x, truck.pz - z) < TRUCK_RADIUS + MACHINE_RADIUS) return true;
  return obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + MACHINE_RADIUS);
}

function personBlocked(x, z) {
  if (Math.hypot(state.px - x, state.pz - z) < MACHINE_RADIUS + PERSON_RADIUS) return true;
  if (Math.hypot(truck.px - x, truck.pz - z) < TRUCK_RADIUS + PERSON_RADIUS) return true;
  return obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + PERSON_RADIUS);
}

// Cab door of each vehicle (world position), where the operator climbs in and out
function vehicleDoor(v) {
  return v === 'truck' ? truckRoot.localToWorld(TRUCK_DOOR.clone()) : cab.localToWorld(DOOR_LOCAL.clone());
}

// Ground spot the operator steps onto when leaving a vehicle
function vehicleExit(v, door) {
  if (v === 'truck') {
    const p = truckRoot.localToWorld(TRUCK_EXIT.clone());
    return { x: p.x, z: p.z };
  }
  const dx = door.x - state.px, dz = door.z - state.pz;
  const len = Math.hypot(dx, dz) || 1;
  return { x: state.px + dx / len * EXIT_OFFSET, z: state.pz + dz / len * EXIT_OFFSET };
}

// O: climb out of a stopped vehicle, or walk back to the nearest cab and climb in
function toggleOperator() {
  const P = state.person;
  if (state.operator === 'seated') {
    if (Math.abs(speedNow) > 0.05 || Math.abs(state.swingVel) > 0.02) {
      flash('Stop the vehicle before getting out');
      return;
    }
    const door = vehicleDoor(state.vehicle);
    const exit = vehicleExit(state.vehicle, door);
    P.fromX = door.x; P.fromY = door.y; P.fromZ = door.z;
    P.toX = exit.x; P.toZ = exit.z;
    P.x = P.fromX; P.y = P.fromY; P.z = P.fromZ;
    P.heading = Math.atan2(P.toX - P.fromX, P.toZ - P.fromZ);
    state.transT = 0;
    state.transDur = EXIT_TIME;
    state.operator = 'exiting';
  } else if (state.operator === 'onfoot') {
    let best = null;
    for (const v of ['excavator', 'truck']) {
      const door = vehicleDoor(v);
      const dist = Math.hypot(door.x - P.x, door.z - P.z);
      if (!best || dist < best.dist) best = { v, door, dist };
    }
    if (best.dist > BOARD_RANGE) {
      flash('Walk back to a vehicle to board');
      return;
    }
    const { door, dist } = best;
    state.vehicle = best.v;
    P.fromX = P.x; P.fromY = P.y; P.fromZ = P.z;
    P.toX = door.x; P.toZ = door.z;
    P.heading = Math.atan2(door.x - P.x, door.z - P.z);
    state.transT = 0;
    state.transDur = Math.max(0.6, dist / WALK_SPEED);
    state.engineOn = true;
    state.operator = 'boarding';
  }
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
  queueRelax(tip.x, tip.z);
  statusText = 'Digging';
}

// ---------- Soil: spill from the bucket, falling particles, slope settling ----------
const soilMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(SOIL_SIZE, SOIL_SIZE, SOIL_SIZE), mDirt, SOIL_MAX);
soilMesh.castShadow = true;
soilMesh.frustumCulled = false;
soilMesh.count = 0;
scene.add(soilMesh);
const sPos = new Float32Array(SOIL_MAX * 3);
const sVel = new Float32Array(SOIL_MAX * 3);
let sCount = 0, soilAcc = 0, soilSeed = 9001;
const soilRand = () => (soilSeed = (soilSeed * 16807) % 2147483647) / 2147483647;
const soilDummy = new THREE.Object3D();
const relaxQ = new Float32Array(256);
let relaxN = 0;

function queueRelax(x, z) {
  if (relaxN < relaxQ.length) { relaxQ[relaxN++] = x; relaxQ[relaxN++] = z; }
}

// Launches soil particles from the bucket tip, taking their volume out of the load
function emitSoil(vessel, tip, dirX, dirZ, rate, dt) {
  soilAcc += rate * dt;
  while (soilAcc >= SOIL_PARTICLE && vessel.load >= SOIL_PARTICLE && sCount < SOIL_MAX) {
    soilAcc -= SOIL_PARTICLE;
    vessel.load -= SOIL_PARTICLE;
    const o = sCount * 3;
    sPos[o] = tip.x + (soilRand() - 0.5) * 0.4;
    sPos[o + 1] = tip.y;
    sPos[o + 2] = tip.z + (soilRand() - 0.5) * 0.4;
    sVel[o] = dirX * 0.6 + (soilRand() - 0.5) * 0.6;
    sVel[o + 1] = 0.3 + 0.3 * soilRand();
    sVel[o + 2] = dirZ * 0.6 + (soilRand() - 0.5) * 0.6;
    sCount++;
  }
  soilAcc = Math.min(soilAcc, SOIL_PARTICLE);
}

// Adds a landed particle's volume to the heightfield, weighted around the landing point
function depositSoil(x, z, vol) {
  let wsum = 0;
  forEachCellNear(x, z, SOIL_SPREAD, (g, w) => { wsum += w; });
  if (wsum > 0) {
    const k = vol / (wsum * CELL * CELL);
    forEachCellNear(x, z, SOIL_SPREAD, (g, w) => { H[g] += w * k; });
  }
  queueRelax(x, z);
  terrainDirty = true;
  if (inZone(x, z)) {
    state.delivered += vol;
    if (state.delivered >= TARGET_VOLUME && !state.complete) {
      state.complete = true;
      flash('Mission complete! 30 m³ delivered.');
    }
  }
}

function settlePair(a, b, limit) {
  const d = H[a] - H[b];
  const excess = Math.abs(d) - limit;
  if (excess <= 0) return;
  const move = excess * 0.5 * RELAX_STEP;
  if (d > 0) { H[a] -= move; H[b] += move; } else { H[a] += move; H[b] -= move; }
}

// Moves soil off slopes steeper than the repose angle, so heaps and dig walls slump
function settleSoil() {
  if (relaxN === 0) return;
  const limit = REPOSE * CELL;
  for (let q = 0; q < relaxN; q += 2) {
    const cc = Math.round((relaxQ[q] + WORLD / 2) / CELL);
    const cr = Math.round((relaxQ[q + 1] + WORLD / 2) / CELL);
    for (let r = Math.max(0, cr - RELAX_CELLS); r <= Math.min(SEG, cr + RELAX_CELLS); r++) {
      for (let c = Math.max(0, cc - RELAX_CELLS); c <= Math.min(SEG, cc + RELAX_CELLS); c++) {
        const i = r * N1 + c;
        if (c < SEG) settlePair(i, i + 1, limit);
        if (r < SEG) settlePair(i, i + N1, limit);
      }
    }
  }
  relaxN = 0;
  terrainDirty = true;
}

// Advances falling soil under gravity and deposits each particle when it reaches the ground
function updateSoil(dt) {
  for (let i = 0; i < sCount;) {
    const o = i * 3;
    sVel[o + 1] -= GRAVITY * dt;
    sPos[o] += sVel[o] * dt;
    sPos[o + 1] += sVel[o + 1] * dt;
    sPos[o + 2] += sVel[o + 2] * dt;
    const caught = catchInBed(sPos[o], sPos[o + 1], sPos[o + 2]);
    if (caught || sPos[o + 1] <= terrainH(sPos[o], sPos[o + 2]) + SOIL_SIZE / 2) {
      if (!caught) depositSoil(sPos[o], sPos[o + 2], SOIL_PARTICLE);
      sCount--;
      const l = sCount * 3;
      for (let j = 0; j < 3; j++) { sPos[o + j] = sPos[l + j]; sVel[o + j] = sVel[l + j]; }
    } else {
      i++;
    }
  }
  soilMesh.count = sCount;
  for (let i = 0; i < sCount; i++) {
    const o = i * 3;
    soilDummy.position.set(sPos[o], sPos[o + 1], sPos[o + 2]);
    soilDummy.updateMatrix();
    soilMesh.setMatrixAt(i, soilDummy.matrix);
  }
  soilMesh.instanceMatrix.needsUpdate = true;
}

// ---------- Tree felling and debris ----------
const GRAVITY = 9.8;
const TREE_HEIGHT = 4.4;      // base to crown tip, in unscaled tree units
const DEBRIS_LIFE = 25;       // seconds before fallen pieces are removed
const logGeo = new THREE.CylinderGeometry(0.22, 0.26, 1, 5);
const fallingTrees = [];
const debris = [];
const fallAxis = new THREE.Vector3();
const spinQ = new THREE.Quaternion();
const probeP = new THREE.Vector3(), probeV = new THREE.Vector3();
const treeProbes = [boomPivot, armPivot, tiltPivot, bucketPivot, tipObj];
const cabProbes = [new THREE.Vector3(0.55, 1.8, 1.1), new THREE.Vector3(0, 1.8, -2.0)];  // cab front, counterweight

// Starts a standing tree falling away from the point (fromX, fromZ)
function fellTree(o, fromX, fromZ) {
  obstacles.splice(obstacles.indexOf(o), 1);
  const dx = o.x - fromX, dz = o.z - fromZ;
  const len = Math.hypot(dx, dz);
  const dirX = len > 1e-3 ? dx / len : 0, dirZ = len > 1e-3 ? dz / len : 1;
  fallingTrees.push({ o, dirX, dirZ, theta: 0.05, omega: 1 + rand() * 0.4 });
  flash('Tree felled!');
}

// Returns the standing tree whose trunk or crown contains point p
function treeContaining(p) {
  for (const o of obstacles) {
    if (!o.g) continue;
    const h = (p.y - o.g.position.y) / o.s;
    if (h < 0 || h > TREE_HEIGHT) continue;
    const d = Math.hypot(p.x - o.x, p.z - o.z) / o.s;
    const radius = h < 1.4 ? 0.35 : 1.2 * (1 - (h - 1.4) / 3);
    if (d < radius + 0.1) return o;
  }
  return null;
}

function checkToolHits() {
  for (const obj of treeProbes) {
    obj.getWorldPosition(probeP);
    const o = treeContaining(probeP);
    if (o) return fellTree(o, probeP.x, probeP.z);
  }
  for (const v of cabProbes) {
    probeP.copy(upper.localToWorld(probeV.copy(v)));
    const o = treeContaining(probeP);
    if (o) return fellTree(o, probeP.x, probeP.z);
  }
}

// Each falling tree is a uniform rod pivoting at its base: alpha = 3g/(2L) * sin(theta)
function updateFallingTrees(dt) {
  for (let i = fallingTrees.length - 1; i >= 0; i--) {
    const f = fallingTrees[i];
    f.omega += (1.5 * GRAVITY / (TREE_HEIGHT * f.o.s)) * Math.sin(f.theta) * dt;
    f.theta += f.omega * dt;
    if (f.theta >= Math.PI / 2) {
      breakTree(f);
      fallingTrees.splice(i, 1);
    } else {
      fallAxis.set(f.dirZ, 0, -f.dirX);
      f.o.g.quaternion.setFromAxisAngle(fallAxis, f.theta);
    }
  }
}

// On ground impact the trunk snaps into two logs and the crown separates
function breakTree(f) {
  const { o, dirX, dirZ } = f;
  const s = o.s;
  const fallDir = new THREE.Vector3(dirX, 0, dirZ);
  const rot = new THREE.Quaternion().setFromUnitVectors(UP, fallDir);
  const launch = (speed, lift) => new THREE.Vector3(dirX * speed, lift, dirZ * speed);
  scene.remove(o.g);

  for (const dist of [0.4, 1.2]) {
    const log = new THREE.Mesh(logGeo, trunkMat);
    log.scale.set(s * 0.9, 0.8 * s, s * 0.9);
    log.quaternion.copy(rot);
    log.castShadow = true;
    const pos = new THREE.Vector3(o.x, o.g.position.y + 0.25 * s, o.z).addScaledVector(fallDir, dist * s);
    spawnDebris(log, pos, launch(0.6 + rand() * 0.6, 1 + rand()), 0.25 * s);
  }

  const crown = new THREE.Mesh(leafGeo, leafMat);
  crown.scale.setScalar(s);
  crown.quaternion.copy(rot);
  crown.castShadow = true;
  const crownPos = new THREE.Vector3(o.x, o.g.position.y + 0.6 * s, o.z).addScaledVector(fallDir, 2.9 * s);
  spawnDebris(crown, crownPos, launch(1.5, 2), 0.6 * s);
}

function spawnDebris(mesh, pos, vel, rad) {
  mesh.position.copy(pos);
  scene.add(mesh);
  const w = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(4);
  debris.push({ mesh, v: vel, w, rad, age: 0 });
}

function updateDebris(dt) {
  const friction = Math.exp(-3 * dt);
  for (let i = debris.length - 1; i >= 0; i--) {
    const d = debris[i];
    const p = d.mesh.position;
    d.age += dt;
    if (d.age > DEBRIS_LIFE) {
      scene.remove(d.mesh);
      debris.splice(i, 1);
      continue;
    }
    d.v.y -= GRAVITY * dt;
    p.addScaledVector(d.v, dt);
    const ground = terrainH(p.x, p.z) + d.rad;
    if (p.y < ground) {
      p.y = ground;
      d.v.y = -d.v.y * 0.35;
      if (d.v.y < 0.3) d.v.y = 0;
      d.v.x *= friction;
      d.v.z *= friction;
      d.w.multiplyScalar(friction);
    }
    const wl = d.w.length();
    if (wl > 1e-3) {
      spinQ.setFromAxisAngle(probeP.copy(d.w).divideScalar(wl), wl * dt);
      d.mesh.quaternion.premultiply(spinQ);
    }
  }
}

// ---------- Update ----------
const tipW = new THREE.Vector3();
const camDesired = new THREE.Vector3();
const camLook = new THREE.Vector3();
const localV = new THREE.Vector3();
let firstFrame = true;

// Smoothed acceleration of each attachment joint, computed from its angle
function updateJointAccel(dt) {
  const f = 1 - Math.exp(-15 * dt);
  const angles = { boom: state.boom, arm: state.arm, bucket: state.bucket, tilt: state.tilt };
  for (const key in angles) {
    const j = state.joints[key];
    const vel = (angles[key] - j.pos) / Math.max(dt, 1e-4);
    const acc = (vel - j.vel) / Math.max(dt, 1e-4);
    j.pos = angles[key];
    j.vel = vel;
    j.acc += (clamp(acc, -40, 40) - j.acc) * f;
  }
}

// Cab on spring-damper mounts: chassis shocks, swing and drive accelerations, attachment reaction and digging jolts move it
function updateCab(dt, swingAcc, longAcc, baseAy, moving, latAcc, turnAcc) {
  const c = state.cab, J = state.joints;
  const w = 2 * Math.PI * CAB_HZ;
  const w2 = w * w, damp = 2 * CAB_DAMPING * w;

  c.vy += (-w2 * c.y - damp * c.vy - baseAy - J.bucket.acc * BUCKET_KICK) * dt;
  c.y += c.vy * dt;
  if (Math.abs(c.y) > CAB_STROKE) {
    c.y = clamp(c.y, -CAB_STROKE, CAB_STROKE);
    c.vy = 0;
  }

  const rollTarget = clamp(swingAcc * CAB_ROLL_LEAN + latAcc * CAB_TURN_LEAN + J.tilt.acc * ATTACH_ROLL_LEAN, -CAB_ANGLE_MAX, CAB_ANGLE_MAX);
  c.vRoll += (w2 * (rollTarget - c.roll) - damp * c.vRoll) * dt;
  c.roll += c.vRoll * dt;

  const yawTarget = clamp(turnAcc * CAB_YAW_LEAN, -CAB_ANGLE_MAX, CAB_ANGLE_MAX);
  c.vYaw += (w2 * (yawTarget - c.yaw) - damp * c.vYaw) * dt;
  c.yaw += c.vYaw * dt;

  const pitchTarget = clamp(-longAcc * CAB_PITCH_LEAN + (J.boom.acc + J.arm.acc) * ATTACH_PITCH_LEAN, -CAB_ANGLE_MAX, CAB_ANGLE_MAX);
  c.vPitch += (w2 * (pitchTarget - c.pitch) - damp * c.vPitch) * dt;
  c.pitch += c.vPitch * dt;

  // Engine vibration, slightly stronger while working
  const shake = Math.sin(2 * Math.PI * ENGINE_HZ * state.time) * ENGINE_SHAKE * (0.7 + 0.3 * moving) * state.engineLevel;
  // Bucket pushing into the ground jolts the cab with uneven, irregular pulses
  const dig = state.digging ? DIG_SHAKE * (Math.sin(state.time * 37) + 0.6 * Math.sin(state.time * 53 + 1)) : 0;
  cab.position.y = c.y + shake + dig;
  cab.rotation.set(c.pitch + shake * 0.15 + dig * 0.2, c.yaw, c.roll + shake * 0.1);
}

function update(dt) {
  // Machine controls only respond while the operator is seated
  const seated = state.operator === 'seated';
  const inExc = seated && state.vehicle === 'excavator';
  const inTruck = seated && state.vehicle === 'truck';
  const k = c => (inExc && keys[c] ? 1 : 0);
  statusText = 'Idle';
  state.time += dt;

  // Tracks: forward/back on both sides, steering by differential
  const fwd = k('KeyW') - k('KeyS');
  const turn = k('KeyA') - k('KeyD');
  const L = clamp(fwd - turn, -1, 1);
  const R = clamp(fwd + turn, -1, 1);
  updateTracks(dt, L * DRIVE_SPEED, R * DRIVE_SPEED);
  const speed = (L + R) / 2 * DRIVE_SPEED;
  const turnRate = (R - L) * 0.5 * TURN_RATE;
  state.heading += turnRate * dt;
  const dirX = Math.sin(state.heading), dirZ = Math.cos(state.heading);
  const nx = clamp(state.px + dirX * speed * dt, -WORLD / 2 + 8, WORLD / 2 - 8);
  const nz = clamp(state.pz + dirZ * speed * dt, -WORLD / 2 + 8, WORLD / 2 - 8);
  if (!blockedAt(nx, nz)) {
    state.px = nx; state.pz = nz;
  } else {
    const tree = obstacles.find(o => o.g && Math.hypot(o.x - nx, o.z - nz) < o.r + MACHINE_RADIUS);
    if (tree) fellTree(tree, state.px, state.pz);
  }
  speedNow = speed;
  if (fwd || turn) statusText = 'Driving';
  const pour = updateTruck(dt, inTruck);
  if (inTruck) {
    speedNow = truck.speed;
    statusText = truck.tip > 0.05 ? 'Bed raised' : Math.abs(truck.speed) > 0.1 ? 'Driving truck' : 'Truck idle';
  }

  // Upper body swing: ramps up to SWING_RATE and brakes to a stop when released
  const swingKey = k('KeyE') - k('KeyQ');
  const swingTarget = swingKey * SWING_RATE;
  const swingLimit = (swingKey ? SWING_ACCEL : SWING_BRAKE) * dt;
  const prevSwing = state.swingVel;
  state.swingVel += clamp(swingTarget - state.swingVel, -swingLimit, swingLimit);
  upper.rotation.y += state.swingVel * dt;
  const swingAcc = (state.swingVel - prevSwing) / Math.max(dt, 1e-4);

  // Boom / arm / bucket
  state.boom = clamp(state.boom + (k('KeyF') - k('KeyR')) * BOOM_RATE * dt, ...LIMITS.boom);
  state.arm = clamp(state.arm + (k('KeyG') - k('KeyT')) * ARM_RATE * dt, ...LIMITS.arm);
  state.bucket = clamp(state.bucket + (k('KeyY') - k('KeyH')) * BUCKET_RATE * dt, ...LIMITS.bucket);
  state.tilt = clamp(state.tilt + (k('KeyJ') - k('KeyU')) * TILT_RATE * dt, ...LIMITS.tilt);
  boomPivot.rotation.x = state.boom;
  armPivot.rotation.x = state.arm;
  tiltPivot.rotation.z = state.tilt;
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

  // Chassis vertical and longitudinal motion (filtered) drives the cab
  const invDt = 1 / Math.max(dt, 1e-4);
  if (firstFrame) state.base.y = machine.position.y;
  const baseVy = (machine.position.y - state.base.y) * invDt;
  const baseAyRaw = (baseVy - state.base.vy) * invDt;
  state.base.y = machine.position.y;
  state.base.vy = baseVy;
  state.base.ay += (clamp(baseAyRaw, -60, 60) - state.base.ay) * (1 - Math.exp(-12 * dt));
  const axRaw = (speed - state.base.speed) * invDt;
  state.base.speed = speed;
  state.base.ax += (clamp(axRaw, -15, 15) - state.base.ax) * (1 - Math.exp(-8 * dt));
  const moving = clamp(Math.abs(speed) / DRIVE_SPEED + Math.abs(state.swingVel) / SWING_RATE, 0, 1);
  // Steering: sideways acceleration (speed × turn rate) leans the cab, and turn changes twist it
  state.base.lat += (speed * turnRate - state.base.lat) * (1 - Math.exp(-8 * dt));
  const turnAccRaw = (turnRate - state.base.turnRate) * invDt;
  state.base.turnRate = turnRate;
  state.base.turnAcc += (clamp(turnAccRaw, -10, 10) - state.base.turnAcc) * (1 - Math.exp(-12 * dt));
  updateJointAccel(dt);
  updateCab(dt, swingAcc, state.base.ax, state.base.ay, moving, state.base.lat, state.base.turnAcc);

  // Digging at the bucket tip, or soil spilling out of an opened bucket (X empties it at once)
  tipObj.getWorldPosition(tipW);
  state.digging = false;
  const openness = clamp((SPILL_OPEN - state.bucket) / SPILL_FULL, 0, 1);
  const spillRate = k('KeyX') ? DUMP_RATE : SPILL_RATE * openness;
  if (spillRate > 0 && state.load > 0) {
    emitSoil(state, tipW, dirX, dirZ, spillRate, dt);
    statusText = k('KeyX') ? 'Dumping' : 'Spilling';
  } else if (inExc && state.engineLevel > 0.5 && tipW.y < terrainH(tipW.x, tipW.z) - 0.05 && state.load < MAX_LOAD) {
    state.digging = true;
    dig(tipW, dt);
  }
  if (pour > 0 && truck.load > 0) {
    // The bed's rear opening, spilling backwards as the bed tips
    truck.bed.localToWorld(pourW.set(0, 0.3, -0.3));
    emitSoil(truck, pourW, -Math.sin(truck.heading), -Math.cos(truck.heading), pour, dt);
    statusText = 'Tipping';
  }
  checkToolHits();
  updateFallingTrees(dt);
  updateDebris(dt);
  updateSoil(dt);
  settleSoil();
  if (terrainDirty) {
    syncTerrain();
    terrainDirty = false;
  }
  loadMesh.visible = state.load > 0.01;
  loadMesh.scale.y = Math.max(0.05, state.load / MAX_LOAD);

  // Engine sound and exhaust follow activity
  const activity = clamp((Math.abs(fwd) + Math.abs(turn) + Math.abs(k('KeyQ') - k('KeyE')) + Math.abs(k('KeyR') - k('KeyF')) + Math.abs(k('KeyT') - k('KeyG')) + Math.abs(k('KeyY') - k('KeyH')) + Math.abs(k('KeyJ') - k('KeyU'))) / 2, 0, 1);
  // Exhaust belongs to the excavator; the truck's engine sound follows its speed
  const excLevel = state.vehicle === 'excavator' ? state.engineLevel : 0;
  updateExhaust(dt, (0.15 + 0.85 * activity) * excLevel, dirX * speed, dirZ * speed);
  const engAct = inTruck ? clamp(0.3 + Math.abs(truck.speed) / TRUCK_MAX, 0, 1) : activity;
  if (audioCtx) {
    engineOsc.frequency.setTargetAtTime(12 + (23 + 30 * engAct) * state.engineLevel, audioCtx.currentTime, 0.1);
    engineGain.gain.setTargetAtTime((0.03 + 0.03 * engAct) * state.engineLevel, audioCtx.currentTime, 0.1);
  }

  // Operator: climbing out and back in, walking on foot, and engine wind-down
  upper.updateMatrixWorld(true);
  const P = state.person;
  const doorW = vehicleDoor(state.vehicle);
  state.engineLevel += ((state.engineOn ? 1 : 0) - state.engineLevel) * (1 - Math.exp(-ENGINE_SPINDOWN * dt));
  let walking = 0, walkRate = 0;
  if (state.operator === 'exiting' || state.operator === 'boarding') {
    state.transT = Math.min(1, state.transT + dt / state.transDur);
    const t = state.transT;
    P.x = P.fromX + (P.toX - P.fromX) * t;
    P.z = P.fromZ + (P.toZ - P.fromZ) * t;
    const gy = terrainH(P.x, P.z);
    // Exiting drops from the door to the ground; boarding climbs from the ground back up to the door
    P.y = state.operator === 'exiting' ? gy + (doorW.y - gy) * (1 - t) * (1 - t) : gy + (doorW.y - gy) * t * t;
    walking = 1;
    walkRate = Math.hypot(P.toX - P.fromX, P.toZ - P.fromZ) / state.transDur / WALK_SPEED;
    if (state.transT >= 1) {
      if (state.operator === 'exiting') {
        state.operator = 'onfoot';
        state.engineOn = false;
        walking = 0;
      } else if (state.engineLevel > 0.95) {
        state.operator = 'seated';
      }
    }
  } else if (state.operator === 'onfoot') {
    P.heading += ((keys.KeyA ? 1 : 0) - (keys.KeyD ? 1 : 0)) * WALK_TURN * dt;
    const fwdIn = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0);
    const run = keys.ShiftLeft || keys.ShiftRight ? RUN_SPEED : WALK_SPEED;
    const step = fwdIn * run * dt;
    const sx = Math.sin(P.heading), sz = Math.cos(P.heading);
    // Each axis is tested separately so the operator slides along walls
    const ax = clamp(P.x + sx * step, -WORLD / 2 + 4, WORLD / 2 - 4);
    const az = clamp(P.z + sz * step, -WORLD / 2 + 4, WORLD / 2 - 4);
    if (!personBlocked(ax, P.z)) P.x = ax;
    if (!personBlocked(P.x, az)) P.z = az;
    P.y = terrainH(P.x, P.z);
    walking = fwdIn ? 1 : 0;
    walkRate = fwdIn * run / WALK_SPEED;
  }
  if (state.operator !== 'seated') {
    person.visible = true;
    person.position.set(P.x, P.y, P.z);
    person.rotation.y = P.heading;
    P.amp += (walking - P.amp) * (1 - Math.exp(-10 * dt));
    P.walk += dt * 7 * Math.max(walkRate, 0.6 * walking);
    const swing = Math.sin(P.walk) * P.amp;
    personLegs[0].rotation.x = 0.5 * swing;
    personLegs[1].rotation.x = -0.5 * swing;
    personArms[0].rotation.x = -0.4 * swing;
    personArms[1].rotation.x = 0.4 * swing;
    statusText = state.operator === 'onfoot' ? 'On foot, engine off' : state.operator === 'exiting' ? 'Getting out' : 'Getting in';
  } else {
    person.visible = false;
  }

  // Camera
  const follow = 1 - Math.exp(-6 * dt);
  const onTruck = state.vehicle === 'truck';
  if (camCtl.cabView && inExc) {
    camDesired.copy(cab.localToWorld(localV.set(0.55, 1.9, 0.5)));
    camLook.copy(cab.localToWorld(localV.set(0.55, 1.5, 12)));
    camera.position.copy(camDesired);
  } else if (camCtl.cabView && inTruck) {
    camDesired.copy(truckRoot.localToWorld(localV.set(0, 2.3, 1.8)));
    camLook.copy(truckRoot.localToWorld(localV.set(0, 2.0, 12)));
    camera.position.copy(camDesired);
  } else {
    const onFoot = state.operator !== 'seated';
    const tx = onFoot ? P.x : onTruck ? truck.px : state.px;
    const ty = onFoot ? P.y + 1.3 : (onTruck ? truckRoot.position.y : machine.position.y) + 2.2;
    const tz = onFoot ? P.z : onTruck ? truck.pz : state.pz;
    const a = (onTruck ? truck.heading : state.heading) + camCtl.off;
    camDesired.set(tx + Math.sin(a) * camCtl.dist, ty + camCtl.height, tz + Math.cos(a) * camCtl.dist);
    if (firstFrame) camera.position.copy(camDesired);
    else camera.position.lerp(camDesired, follow);
    camLook.set(tx, ty, tz);
  }
  camera.lookAt(camLook);
  firstFrame = false;
  updatePartLabels();

  // HUD
  hud.status.textContent = statusText;
  hud.speed.textContent = `${Math.abs(speedNow).toFixed(1)} m/s`;
  hud.bucket.textContent = onTruck
    ? `${truck.load.toFixed(2)} / ${TRUCK_CAPACITY} m³`
    : `${state.load.toFixed(2)} / ${MAX_LOAD} m³`;
  hud.delivered.textContent = `${state.delivered.toFixed(1)} / ${TARGET_VOLUME} m³`;
  if (msgTimer > 0) {
    msgTimer -= dt;
    if (msgTimer <= 0) hud.msg.style.opacity = 0;
  }
}

// ---------- Dump truck ----------
const TRUCK_DOOR = new THREE.Vector3(-1.15, 1.25, 2.4); // cab door, in truck space
const TRUCK_EXIT = new THREE.Vector3(-3.0, 0, 2.4);     // ground spot the operator steps onto
const truckRoot = new THREE.Group();
truckRoot.rotation.order = 'YXZ'; // heading applied last, like the excavator
scene.add(truckRoot);
const truck = { px: 0, pz: 0, heading: 0, speed: 0, steer: 0, tip: 0, load: 0, bed: null };
const pourW = new THREE.Vector3();
const bedP = new THREE.Vector3();

// Chassis and cab (truck space: front is +Z)
addBox(truckRoot, 1.9, 0.5, 5.9, mDark, 0, 0.9, -0.35);
addBox(truckRoot, 2.2, 1.5, 1.4, mYellow, 0, 1.9, 2.4);
addBox(truckRoot, 1.9, 0.85, 0.05, mGlass, 0, 2.0, 3.13);
for (const s of [-1, 1]) addBox(truckRoot, 0.05, 0.6, 0.9, mGlass, s * 1.12, 2.1, 2.4);
addBox(truckRoot, 1.5, 0.4, 0.06, mRubber, 0, 1.2, 3.12);
for (const s of [-1, 1]) {
  addBox(truckRoot, 0.3, 0.2, 0.06, mLight, s * 0.75, 1.55, 3.13);
  addBox(truckRoot, 0.25, 0.2, 0.06, mTail, s * 0.85, 1.1, -3.33);
}
addPart(truckRoot, beaconGeo, mBeacon, 0, 2.75, 2.4);

// Tipping bed: hinged at its rear edge, lifted at the front by two hoist rams
const truckBed = new THREE.Group();
truckBed.position.set(0, 1.15, -2.9);
truckRoot.add(truckBed);
addBox(truckBed, 2.0, 0.1, 4.2, mDark, 0, 0.05, 2.1);
for (const s of [-1, 1]) addBox(truckBed, 0.1, 0.9, 4.2, mYellow, s * 1.0, 0.55, 2.1);
addBox(truckBed, 2.0, 0.9, 0.1, mYellow, 0, 0.55, 4.15);
const truckLoad = addBox(truckBed, 1.9, 1, 4.0, mDirt, 0, 0.1, 2.1);
truckLoad.visible = false;
truck.bed = truckBed;
for (const s of [-1, 1]) addHydraulic(anchor(truckRoot, s * 0.6, 0.9, 0.6), anchor(truckBed, s * 0.6, -0.05, 3.2));

// Wheels: each sits in a steer group (front only) and a spin group (rolls with the truck)
const truckWheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.4, 12).rotateZ(Math.PI / 2);
const truckHubGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.44, 6).rotateZ(Math.PI / 2);
const truckSpins = [];
const truckSteers = [];
function addTruckWheel(x, z, steers) {
  const steer = new THREE.Group();
  steer.position.set(x, 0.55, z);
  truckRoot.add(steer);
  const spin = new THREE.Group();
  steer.add(spin);
  addPart(spin, truckWheelGeo, mRubber, 0, 0, 0);
  addPart(spin, truckHubGeo, mSteel, 0, 0, 0);
  truckSpins.push(spin);
  if (steers) truckSteers.push(steer);
}
for (const x of [-1.15, 1.15]) {
  addTruckWheel(x, 2.4, true);
  addTruckWheel(x, -1.5, false);
  addTruckWheel(x, -2.7, false);
}

// Spawn at the first candidate spot clear of trees and rocks (obstacles are fixed, so this is deterministic)
const TRUCK_SPAWNS = [[-22, 20], [-28, -8], [12, -34], [-12, 40], [36, 14], [-40, -30]];
{
  const spot = TRUCK_SPAWNS.find(([x, z]) => !inZone(x, z, 6)
    && !obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + TRUCK_RADIUS + 1)) || TRUCK_SPAWNS[0];
  truck.px = spot[0];
  truck.pz = spot[1];
}

function truckBlockedAt(x, z) {
  if (Math.hypot(state.px - x, state.pz - z) < TRUCK_RADIUS + MACHINE_RADIUS) return true;
  return obstacles.some(o => Math.hypot(o.x - x, o.z - z) < o.r + TRUCK_RADIUS);
}

// Bed catch: a falling particle inside the open bed is added to the load instead of landing on the ground
function catchInBed(x, y, z) {
  if (truck.tip > 0.05 || truck.load + SOIL_PARTICLE > TRUCK_CAPACITY) return false;
  bedP.set(x, y, z);
  truckRoot.worldToLocal(bedP);
  if (Math.abs(bedP.x) > 0.95 || bedP.z < -2.9 || bedP.z > 1.3 || bedP.y < 1.25 || bedP.y > 2.3) return false;
  truck.load += SOIL_PARTICLE;
  return true;
}

// Drives and steers the truck when the operator is in it, tips the bed, and places the truck on the terrain.
// Returns the pour rate (m³/s) from the tipped bed.
function updateTruck(dt, inTruck) {
  const on = c => (inTruck && keys[c] ? 1 : 0);
  const stopped = Math.abs(truck.speed) < 0.1;
  // The bed must be lowered before driving
  const throttle = truck.tip < 0.05 ? on('KeyW') - on('KeyS') : 0;
  const target = throttle > 0 ? TRUCK_MAX : throttle < 0 ? -TRUCK_REVERSE : 0;
  const rate = throttle === 0 ? TRUCK_COAST
    : (truck.speed !== 0 && Math.sign(target) !== Math.sign(truck.speed) ? TRUCK_BRAKE : TRUCK_ACCEL);
  truck.speed += clamp(target - truck.speed, -rate * dt, rate * dt);

  const steerTarget = (on('KeyA') - on('KeyD')) * TRUCK_STEER_MAX;
  truck.steer += clamp(steerTarget - truck.steer, -TRUCK_STEER_RATE * dt, TRUCK_STEER_RATE * dt);
  truck.heading += truck.speed * Math.tan(truck.steer) / TRUCK_WHEELBASE * dt;

  if (inTruck && stopped) {
    truck.tip = clamp(truck.tip + (on('KeyR') - on('KeyF')) * TRUCK_TIP_RATE * dt, 0, TRUCK_TIP_MAX);
  }

  truckBed.rotation.x = -truck.tip;
  const dirX = Math.sin(truck.heading), dirZ = Math.cos(truck.heading);
  const nx = clamp(truck.px + dirX * truck.speed * dt, -WORLD / 2 + 8, WORLD / 2 - 8);
  const nz = clamp(truck.pz + dirZ * truck.speed * dt, -WORLD / 2 + 8, WORLD / 2 - 8);
  if (truckBlockedAt(nx, nz)) {
    truck.speed *= 0.2;
  } else {
    truck.px = nx;
    truck.pz = nz;
  }

  const frontH = terrainH(truck.px + dirX * 2.6, truck.pz + dirZ * 2.6);
  const backH = terrainH(truck.px - dirX * 2.6, truck.pz - dirZ * 2.6);
  const leftH = terrainH(truck.px + dirZ * 1.2, truck.pz - dirX * 1.2);
  const rightH = terrainH(truck.px - dirZ * 1.2, truck.pz + dirX * 1.2);
  truckRoot.position.set(truck.px, (frontH + backH + leftH + rightH) / 4, truck.pz);
  truckRoot.rotation.set(-Math.atan2(frontH - backH, 5.2), truck.heading, Math.atan2(leftH - rightH, 2.4));
  truckRoot.updateMatrixWorld(true);

  for (const s of truckSpins) s.rotation.x += truck.speed * dt / 0.55;
  for (const s of truckSteers) s.rotation.y = truck.steer;

  truckLoad.visible = truck.load > 0.01;
  const h = Math.max(0.05, 0.9 * truck.load / TRUCK_CAPACITY);
  truckLoad.scale.y = h;
  truckLoad.position.y = 0.1 + h / 2;

  if (truck.tip <= TRUCK_POUR_TIP) return 0;
  return TRUCK_POUR_RATE * (truck.tip - TRUCK_POUR_TIP) / (TRUCK_TIP_MAX - TRUCK_POUR_TIP);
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