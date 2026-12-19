# Copilot Instructions: Low-Poly JCB Excavator Simulator

## Project overview
A browser-based, low-poly JCB excavator simulator. The player drives the machine, swings the cab, operates boom/arm/bucket, digs soil from the ground, and dumps it into the orange zone to complete a 30 m³ mission.

## Stack and structure
- Vanilla JavaScript ES modules. No framework, no bundler, no build step.
- Three.js `0.160.0` is loaded from unpkg through the import map in [index.html](/D:/Personal/workplace/webJCBsimulator/index.html). Import it as `import * as THREE from 'three';` in [main.js](/D:/Personal/workplace/webJCBsimulator/main.js).
- `index.html` holds the HUD, help panel, start overlay, and inline CSS.
- `main.js` holds all game logic, grouped in this order: tunables, renderer/scene, deformable terrain, environment, excavator, state, input, HUD, simulation helpers, update loop.
- Do not add dependencies, package managers, or build tooling unless the task explicitly requires it. For new Three.js addons, use the existing CDN import map and add a matching entry if needed.

## Coding standards
- Use `const` by default and `let` only when reassigned. Never use `var`.
- Use 2-space indentation, single quotes in JS, semicolons, and arrow functions for callbacks.
- Name functions and variables in camelCase. Name tunable constants in UPPER_SNAKE_CASE and keep them in the `// ---------- Tunables ----------` block at the top of `main.js`.
- Put units in the constant name or comment, using metres (`m`), metres per second (`m/s`), radians (`rad`), and cubic metres (`m³`). Example: `DRIVE_SPEED = 3.5; // m/s`.
- Use the existing `clamp` alias (`THREE.MathUtils.clamp`) rather than writing new clamp helpers.
- Use the deterministic `rand()` generator for anything procedural. Do not use `Math.random()`, so the world stays identical on every load.
- Keep mutable game data in the `state` object and per-frame scratch values in pre-allocated objects (such as `tmpColor`, `tipW`, `camDesired`). Do not allocate new `THREE.Vector3`, `THREE.Color`, or geometry objects inside `update()` or other per-frame code.

## Low-poly visual style
- All meshes use `flatShading: true` materials. Keep geometry low-poly (for example `CylinderGeometry(..., 5 or 8)`, `DodecahedronGeometry(1, 0)`).
- Reuse shared materials and geometries (`mYellow`, `mDark`, `trunkGeo`, etc.) instead of creating new ones per mesh. Add new shared materials at the top of their section.
- Build machine and prop parts with the `addBox(parent, w, h, d, mat, x, y, z)` helper, and set `castShadow`/`receiveShadow` on meshes that need them.
- Keep the palette consistent: JCB yellow `0xffc20e`, dark grey `0x2b2e33`, rubber `0x161616`, steel `0x8a939c`, dump-zone orange `0xff7a1a`, grass `0x4f8a3a`, soil `0x7a4f2a`.

## Machine and rig conventions
- The machine is a `THREE.Group` with `rotation.order = 'YXZ'`. Local `+Z` is the front of the machine.
- The rig chain is `upper` (swings on Y, velocity-ramped with `state.swingVel`) → `boomPivot` → `armPivot` → `tiltPivot` (rotates on Z) → `bucketPivot` → `tipObj`. Positive `rotation.x` pitches a part downwards. The cab meshes live in the `cab` group under `upper`; `updateCab()` moves it on spring-damper mounts (vertical, roll, pitch, yaw). Inputs are chassis motion, swing and drive accelerations, steering (sideways acceleration and turn acceleration from A/D), attachment joint accelerations from `updateJointAccel()`, and digging jolts (`state.digging`), plus engine shake. The cab view camera is attached to `cab`. Numbered part tags (N) use invisible anchor `Object3D`s, created as children of each labelled part and projected to HTML tags by `updatePartLabels()`. The exhaust stack (part 6) lives in the `exhaustStack` group under `upper`; it sways with engine vibration and load. `updateExhaust()` spawns puffs from a pooled set (`smokePuffs`, size `SMOKE_MAX`) at the stack outlet anchor, scaled by engine activity, drifting with wind and machine motion, and fading over `SMOKE_LIFE`. Tracks: `updateTracks()` runs each frame with per-side belt speed (lagged by `TRACK_RESPONSE`, stored in `state.track`). It moves the grouser cleats around the loop (`trackPoint()`) and spins the idler, sprocket and rollers, all from the same distance.
- Joint angles are stored in `state.boom`, `state.arm`, `state.bucket`, `state.tilt` and must stay within `LIMITS`. Clamp every change to those limits.
- The operator is `state.operator` (`'seated'`, `'exiting'`, `'onfoot'`, `'boarding'`), toggled by `O` through `toggleOperator()`. Machine inputs go through `k()`, which returns 0 unless seated. `engineLevel` eases to 0 after exit and drives shake, exhaust load and audio. Digging needs `engineLevel > 0.5`. The person model (`state.person`) walks on foot with A/D turn and W/S move, and is blocked by `personBlocked()`.
- Get the digging point from `tipObj` (world position into a pre-allocated vector) rather than recalculating the kinematics by hand.
- Hydraulic cylinders are added to `scene` with `addHydraulic(anchorA, anchorB)`, where anchors are rig-local `Object3D`s. `updateHydraulics()` must run right after `machine.updateMatrixWorld(true)` each frame so the cylinders stay attached to the joints.

## Terrain and simulation
- Terrain is a height grid (`H`, with the untouched copy in `baseH`) mirrored into a `PlaneGeometry`. Modify `H` only through `dig()`, `depositSoil()`, or `settleSoil()`, which conserve volume. Soil spilled from the bucket (`emitSoil()`, opened with H past `SPILL_OPEN`, or X) becomes pooled falling particles (`updateSoil()`, `soilMesh`) that deposit onto the ground on landing. `settleSoil()` moves soil off slopes steeper than `REPOSE` around each landing or digging point.
- After changing `H`, set `terrainDirty = true`. Only call `syncTerrain()` when the terrain is dirty, not unconditionally every frame.
- Use `forEachCellNear` for brush-style edits and `terrainH(x, z)` for sampling the height at a point.
- Keep volume bookkeeping consistent: `state.load` must stay ≤ `MAX_LOAD`, and material removed from the ground must equal material added to the bucket (and the reverse when soil lands).
- Obstacle collision uses the `obstacles` array with `blockedAt(x, z)`. Register new solid props there.
- Trees are obstacles with `g` (group) and `s` (scale). Felling must go through `fellTree()`, which removes the tree from `obstacles` before it starts falling. Falling trees are simulated in `updateFallingTrees()` and then split into logs and a crown by `breakTree()`. Debris is simulated in `updateDebris()` and is not an obstacle.
- Bushes are decoration only. Do not add them to `obstacles`, so the machine drives through them.

## HUD, controls, and UI text
- HUD element IDs (`hudStatus`, `hudSpeed`, `hudBucket`, `hudDelivered`, `msg`, `start`) are looked up in `main.js`. Keep the IDs in `index.html` and `main.js` in sync when renaming either side.
- When you add or change a control, update **all three**: the `keydown`/`keyup` handling in `main.js`, the `#help` panel in `index.html`, and the start overlay hint text if it lists the keys.
- Use `flash(text)` for transient in-game messages. Do not use `alert()` or `console.log` for player-facing messages.
- Keep CSS in the `<style>` block in `index.html` and reuse the `.panel` class for overlays.

## Comments
- Only comment code that needs clarification (for example non-obvious kinematics, units, or the reason behind a magic number). Do not add comments that restate the code.
- Keep inline comments short and on the same line as the value they explain, matching the existing style in `main.js`.

## Performance
- Target 60 fps on a mid-range laptop. Avoid per-frame allocations, avoid recomputing terrain normals or colours more often than needed, and keep the terrain resolution (`SEG`) and shadow map size (`2048`) unless the task asks for a change.
- Do not add post-processing passes without a clear reason.

## Validation
- There is no test suite, linter, or build configured. Validate changes by running the game in a browser:
  1. Serve the folder over HTTP (for example `python -m http.server 8000` from the repo root). Opening `index.html` via `file://` may block the ES module import.
  2. Open `http://localhost:8000` and check the browser console for errors.
  3. Exercise the changed controls, the HUD values, digging, dumping, and mission completion as relevant.
- If you add a test or lint setup, keep it minimal and document the command here.

## Shell and tooling
- Some PowerShell commands are blocked by the ESET firewall. If a command is blocked, use a different method to achieve the same result (for example, the built-in file, search, and edit tools instead of shell commands, or an alternative command or script).

## Documentation
- Keep changes surgical. Do not reformat unrelated code.
- If you change controls, gameplay tunables, or the file structure, update this file and the `#help` panel in `index.html` in the same change.
