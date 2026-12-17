# HinddY Garage MVP

Standalone desktop/tablet-browser proving grounds for Quadro and BuggY. This directory is
an implementation laboratory, not a new AlexY OS guidebook route or content
kind.

## Included

- Four procedural proving grounds: Calibration Yard, Gravel Loop,
  Bonneville Salt Flats (BuggY only) and Arizona Road Trip (BuggY only).
- Three.js/WebGL rendering and a recognisable procedural Quadro model: an open
  navy tube frame, orange bench, front box lamp and spoked wheels.
- Rapier 3D/WASM rigid-body and ray-cast wheel physics.
- Fixed 60 Hz physics step, checkpoints, lap counting, wrong-way notice,
  boundary recovery and manual reset.
- Versioned world and vehicle parameters under `src/specs/`.
- Keyboard and multitouch controls with an accessible, responsive HTML HUD.

## Run

```powershell
bun install
bun run dev
```

To inspect the production bundle instead of the Vite dev server:

```powershell
bun run build
bun run preview
```

Open the local URL printed by Vite. For a portable copy, run
`node scripts/standalone.mjs` and open `.artifacts/HinddY.html` in a recent
browser with import map support. It includes the scripts, WASM and world data.

Open **Garage** with the top-left button or **H**. **Drive** lists the tracks,
vehicles and direct starts at Salt, Material and shadcn. **Settings** includes
audio, cruise control, joystick visibility, input help and frame rate.
Press **Esc** or **H**, click outside, or start driving to close the panel.
The joystick defaults to on for coarse pointers. Desktop players can enable
it in Settings.

### Controls

- `W` / `ArrowUp`: hold for manual throttle; tap to start when Cruise is selected
- `S` / `ArrowDown`: brake/reverse in Manual; stop and cancel Cruise
- `A` / `D` or arrow keys: steer
- `R`: return to the last safe checkpoint
- `Shift + W` (or `Shift + ArrowUp`): manual BuggY turbo; Shift alone boosts an already running Cruise
- Mouse wheel: move the follow camera closer or farther away
- Right mouse drag: orbit 360° around the moving vehicle
- `F` / **Centre view**: centre the drone behind the vehicle
- Analog ball stick on the right: tilt up for gas, diagonally for gas and steering,
  sideways to steer while coasting, down to brake and then reverse while held
- Separate **NITRO** button on the left: hold with forward throttle on BuggY,
  or during active Cruise (the same engine boost as keyboard Shift)
- Tablet: drag the scene with one finger to orbit; pinch with two to zoom
- **Reset**: return to the last safe checkpoint without a keyboard

## Verify

```powershell
bun run verify
```

The current numbers are tuning hypotheses, not measured vehicle claims. A Lab
pack should later record the config digest, browser/device, FPS, frame spikes,
lap time, boundary resets and rollover rate before promotion.

## Runtime boundaries

Render meshes and physics colliders are generated separately. The track spline
defines centerline intent; the compiler expands it into road, shoulder,
barriers, checkpoint gates and Rapier colliders. AI-generated geometry must not
become an authoritative collider source.

## Vehicle garage (MVP refinement)

Choose **Quadro** or **BuggY** in the garage panel. Switching vehicle starts a new
session on the current proving ground. The URL option `?vehicle=buggy` selects
BuggY initially. Both cars keep the same keyboard, touch and drone controls.

Quadro keeps the navy open frame, orange bench, central lantern, exposed engine
and thin crossed spokes. BuggY has a silver roll cage, orange bonnet, radiator
grille, twin lamps, navy bucket seat and thicker orange spokes. Small chamfers,
smooth tyre/tube normals and distinct rubber, upholstery and metal roughness
provide depth without textures, external model downloads or new dependencies.

BuggY's independent tuning lives in `src/specs/vehicle.buggy.m0.json`: 340 kg,
1.65 m wheelbase, 1.48 m track, 58 km/h target, stronger drive/braking, longer
suspension travel and its own mass distribution/inertia. Quadro retains its
260 kg / 40 km/h target. These are gameplay tuning targets, not certified
performance claims; drag and track conditions affect achievable speeds.

Rigid model parts are baked by material; the four animated wheels share geometry.
Measured model budgets (excluding the shadow pass): Quadro 13,152 triangles /
18 mesh draws; BuggY 15,240 triangles / 21 mesh draws. Tests enforce finite
geometry, tyre radius, shared wheel buffers and an 18k triangle / 24 draw ceiling.

## Maintenance notes from this refinement

- Corrected Rapier speed conversion from m/s to km/h and wheel axle direction.
  Braking precedes a change of direction; propulsion tapers near target speed.
- Vehicle shadows now use a 32 m region following the car, keeping the existing
  1024px shadow map. Model parts cast/receive shadows; the low-cost mode still
  disables the shadow pass.
- Road, shoulders and barriers use continuous sampled ribbons instead of
  overlapping boxes. Width/bank interpolation follows the spline parameter.
  Render and static triangle colliders derive from the same authoritative
  cross-sections; collision remains complete before visual streaming.
- Switching clears keyboard and touch input. Disposal includes templates that
  have not yet been streamed.
- Development snapshots expose vehicle ID, draw calls, triangles and resident
  geometries through `window.__hinddy.snapshot()`.

Before a production promotion, profile frame-time percentiles on target integrated
GPUs, verify repeated switches/context recovery, and run longer rollover,
barrier-impact and bank-transition tests. Current suspension visuals do not
articulate the axle links, chassis collision is a simplified box, and wheel
physics remains ray-cast. The renderer interpolates fixed-step poses.

WebGL 2 is the primary renderer. With unavailable or software GL, a CPU
rasterizer uses the same scene, camera and vehicle geometry with simpler
lighting, projected shadows and a 590k pixel cap. Use `?renderer=cpu` to
test it. `?renderer=webgl` allows software GL if the context exists.

Graphics and network pacing are independent. Four or fewer logical cores or
at most 4 GB of reported device memory select reduced graphics. Use
`?quality=low` to force this mode or `?quality=high` for fixed high quality.
The WebGL 2 drawing buffer is capped at 1 MP in low mode and 2.4 MP otherwise.
Auto and low modes reduce resolution after slow two-second sampling windows
(below 29 fps) and recover after three consecutive windows above 52 fps.
The minimum linear scale is 60%. The HTML HUD and 60 Hz simulation remain
independent of this scale. Test sustained frame times on real hardware.
Vite still reports the existing large Three.js chunk; hashed engine assets and
the separate Rapier WASM should receive compression and immutable caching at
deployment. No extra rendering or physics libraries were added.

## P03 — dry Bonneville Salt Flats

Select P03 or open `?track=bonneville`. Quadro is disabled here and BuggY is
selected even if the URL requests Quadro; the other three grounds keep both cars.

The open salt field uses one flat static collider, a generated tileable 512px
salt texture with mipmaps, instanced course cones/flags, a gradient sky and two
mountain silhouettes 28–39 km away. The visual ground spans 120 km; the playable
square is 24 km across (12 km from the origin in each direction). Distant scenery
has no collision. This is a stylised proving ground inspired by Bonneville, not
a geographically accurate map. Leaving the marked loop does not trigger recovery;
leaving the playable square returns the car to its last safe checkpoint.

In Manual, BuggY turbo works on all four grounds while holding Shift with forward throttle.
Its tuning is in the BuggY spec: up to 1.65x engine force and a 90 km/h target,
with a 0.25-second response time. Releasing either key, braking, resetting or
switching disables boost. The HUD indicates when turbo is active.

A visible exhaust outlet emits a fixed pool of at most 64 soft particles; turbo
adds a small flickering flame without a dynamic light or postprocessing pass.
Particles live in world space, are cleared on reset, and all effect resources
are disposed when switching vehicles/grounds.

The BuggY engine and turbo use Web Audio synthesis, without audio downloads.
Default volume is 35%, with a volume slider and mute button. Audio starts after
a user gesture and suspends when the window loses focus or the tab is hidden.
Master gain and a compressor keep output restrained; actual loudness depends on
the user's system volume. No new packages were added.

Verification includes unit tests for track eligibility and turbo force/speed
limits, plus browser checks with real Shift/W events, throttle-only comparison,
mute/unmute, wheel contact and repeated track switches. The browser snapshots
also expose boost, active exhaust particles, audio state/volume and texture count.

## Drone camera and Bonneville morning

One drone camera follows the vehicle on every ground. There is no camera mode
switch. Right mouse drag or touch drag orbits around the car while continuing to
follow its translation. The horizon stays level and heading changes are smoothed.
After two seconds without an orbit gesture, a moving car's view smoothly returns
behind it; at rest the chosen angle stays. Wheel/pinch adjusts distance within
4–20 m on the original grounds, and 4–1200 m in Bonneville for viewing the UI
layouts from above. F or **Centre view** restores the normal following distance.

Bonneville uses an early-morning palette: muted off-white salt, warm sunlight,
cool ambient fill and long blue-grey shadows. The shared solar direction sets
both the sky's sun and the directional light to an elevation of 18 degrees.
The effect uses the existing sky shader and shadow map, without bloom, additional
lights or downloaded assets. Other proving grounds retain their lighting.

## Optional Bonneville cruise

Manual remains the default. On P03, select **Driving → Cruise** and choose
20–55 km/h (default 40). Selecting the mode does not start the car: tap W/ArrowUp
or click **Start cruise**. The car holds that speed without holding the throttle.
A/D still steer. Hold Shift for temporary turbo; releasing Shift smoothly lowers
the target back to the selected cruising speed, with gentle overspeed braking.

S/ArrowDown stops and cancels cruise, and holds the brakes after key release.
It does not engage reverse in Cruise. Start again with a fresh W press or Start.
Reset, mode/ground/vehicle changes, window blur and hidden tabs cancel cruise too.
Holding W through cancellation or receiving key-repeat events cannot restart it.
Other grounds expose only Manual; manual Shift alone never requests throttle
or turbo, and braking takes priority over simultaneous throttle.

Physical controls override development input. The old hidden `autodrive=1`
query behaviour has been removed; automatic driving is now an explicit mode.
Development snapshots include drive mode, cruise state/selected speed and the
resolved drive input for regression checks. Engine audio/exhaust respond to
actual drive load, including partial-throttle cruise.

## Unified input and tablet verification

The analog stick uses native Pointer Events and captures one thumb; nitro uses
independent pointers on the left. Throttle, steering, nitro and camera gestures
can be combined. Pointer cancellation, reset, switching, blur and hidden tabs
clear held input. Keyboard controls remain available; Space/Enter holds nitro
when its button is focused. Tablet controls have
at least 44px targets, respect safe areas, and use a 1.25 pixel-ratio cap to limit
rendering cost. No new dependencies were added.

A startup issue was reproduced at https://hinddy.vercel.app: with the volume
slider focused, holding W left Quadro at 0 km/h; removing focus allowed it to
accelerate. The input handler now accepts WASD/Shift from range/select controls
while preserving their native arrow-key editing and actual text entry. Closing
the garage returns focus to the canvas. The updated Vercel deployment
was checked again: Quadro now accelerates with the volume slider focused.

Validation of the previous button pad: 17 unit tests, TypeScript and production build passed. Browser checks
on the local production build covered all seven eligible car/ground combinations:
keyboard launch with the volume slider focused, braking, reset and pad launch.
Touch emulation covered all four grounds, independent finger release, concurrent
throttle/steering/turbo, orbit while driving, pinch and touch cancellation, with
no JavaScript errors. Landscape (1024×768) and portrait (768×1024) layouts were
checked. These are Chromium touch-emulation results, not a physical iPad/Safari
performance certification.

## Analog ball stick

The right-hand stick has circular travel, a 12% neutral zone on each axis and a
progressive response. Vertical displacement requests proportional gas or brake;
horizontal displacement requests proportional steering. Diagonal input combines
both. Pure sideways input leaves propulsion off and preserves momentum, with
normal drag gradually reducing speed. In Manual, holding down brakes forward
travel before engaging reverse; in optional Cruise it cancels cruise and holds
the brakes, as before. The separate left-hand NITRO button uses BuggY's existing
boost tuning and cannot accelerate a stationary car without forward throttle.

The shaded CSS ball rolls up to 90 degrees per axis and uses a damped spring for
visual return. Releasing the stick clears physical input immediately; visual
spring overshoot never requests acceleration or reverse. No extra WebGL context,
physics bodies, textures or packages are needed for the control itself.

BuggY's wheel and Quadro's tiller are separate animated model parts, driven by
the same smoothed steering angle as the front wheels. Steering authority still
reduces with speed. Triangle counts are unchanged; each model adds one mesh draw.

Verification: 20 unit tests and the production build pass. The optional
`scripts/joystick-smoke.cjs` uses an existing Playwright installation (set
`PLAYWRIGHT_MODULE_PATH`) against `GAME_URL` (default local dev on port 5173).
Set `PRODUCTION_URL` to also check a production preview. The browser run covered
proportional and diagonal input, coasting turns, brake-to-reverse, two-hand nitro,
simultaneous camera orbit, touch cancellation, spring return and steering model
animation across all seven eligible car/ground combinations. All four grounds
also passed touch launch in the local production build, with no JavaScript
errors. Tablet landscape and portrait layouts were inspected in touch emulation.

## Composite IT Garage: three streamed worlds

Bonneville now contains a clear 1 km salt corridor (`x = -500..500`) along the
existing salt field, a Material-inspired dashboard to the west and a shadcn-style
landing page to the east. The original course, morning, ground texture and distant
mountains remain. The initial spawn moved into the central corridor, facing +Z.
The 24 km playable square and 120 km visual ground remain unchanged.

Salt rendering uses a 288 m detail patch with UVs limited to 0–32, recentered in
whole 9 m texture periods so the pattern stays anchored to the ground. An untextured
four-quad ring fills the horizon without overlapping the patch. Detail fades to
the same average salt colour before their shared edge. This replaces the former
120 km textured triangles, whose large interpolated UVs caused visible precision
jitter on desktop. It adds one draw call and eight triangles, reuses the existing
512 px texture, and does not change the physics floor or add per-frame allocations.
`scripts/salt-precision-smoke.cjs` isolates this regression from shadows/physics:
whole-period translations through ±9 km must preserve the image, and recentering
must not shift the nearby pattern. Its default baseline is revision `841d843`.

Open `?track=bonneville`, `?track=bonneville&zone=material` or
`?track=bonneville&zone=shadcn`. The side links and Bonneville zone buttons start a new drive facing the
RUN BUILD or SALT EXIT ramp. Hold W to climb onto the button; wheel/pinch can pull the drone back to 1200 m,
and dragging up reaches a top-down angle. Centre view/F restores the chase camera.
There is no React, Material UI or shadcn runtime dependency: these are procedural
3D interpretations of the design languages.

### Ownership and loading

The permanent shell owns HTML/input, the renderer, camera, car, audio and one
Rapier world. `BonnevilleRuntime` owns the shared salt floor/collider, sky and
mountains. Crossing a UI-world boundary does not recreate any of these, replace
the car, reset velocity or interrupt input.

`WorldStreamer` owns only the active neighbourhood. The three content bundles are
versioned JSON assets in `src/worlds/bundles/`, emitted separately with hashed URLs.
They are fetched as data, not imported as per-world JavaScript modules, so released
descriptors are eligible for garbage collection. The small common streamer module
is lazy-loaded only for Bonneville and intentionally stays in the JS module cache.
At central spawn only the salt packet is fetched; side content loads on approach
or when the camera zooms out to overview scale.

`policy.ts` enforces at most three resident/pending worlds, prioritising the active
region and nearby candidates. Distance hysteresis keeps an old world while it is
still nearby, then unloads it. `setNeighbourhood()` accepts a bounded manifest of
up to 64 local entries without replacing physics. The selector is tested against
1000 candidates. A production service for paging a global catalogue and origin
rebasing for travel beyond the current 24 km square are future extensions; this
MVP does not claim to have loaded or benchmarked 1000 full worlds.

Each UI world builds at most two components per frame, stopping after a 2 ms
budget check, then prepares shader programs before activation and fades in.
The budget is checked between components, so a single constructor or GPU upload
can still exceed it. If a packet is late while the car is inside a future object,
activation waits until the site is clear. The common salt remains drivable.
Failed requests retry after a cooldown; obsolete requests are aborted. A disposed
streamer ignores late fetch/compile completions.

Unloading removes owned Rapier colliders, instance buffers, geometries, the glyph
atlas/Canvas, local shader material, theme subscriptions and descriptor references.
The four shared themed materials stay with the shell. Browser HTTP cache is kept
for return visits; GC and GPU-driver reclamation happen on their own schedules,
and Rapier can reuse freed WASM allocations without shrinking its linear memory.
`vercel.json` configures immutable caching for hashed `/assets/` files, following
[Vercel's static-header configuration](https://vercel.com/docs/project-configuration/vercel-json).
Keep unhashed, mutable files outside that directory. These headers take effect
on deployment; local Vite preview does not apply Vercel configuration.

### Shared design system

Edit `src/design/tokens.css` for `--surface`, `--accent`, `--border`, `--text`,
`--radius`, `--roughness` and `--metalness`. `ThemeBridge` reads computed CSS,
updates shared Three materials and uniform references in the render frame, and
refreshes rounded geometry/collision when radius changes. Hex and browser-supported
CSS colours, including modern colour functions, resolve to the same sRGB colour.
The active region selects a preset; HTML and all currently loaded 3D UI materials
use that common palette. There is no player-facing theme switch.

`UIWorld` is the shared factory for Button, Card, Panel, Terminal and Portal.
Mass elements use InstancedMesh batches by material role and a shared unit profile
within each batch. Labels use one 512px atlas per world. Each instance supports
idle/hover/pressed/selected/disabled state; light emission uses the shared accent
without extra point lights. Hover works by mouse raycast or car proximity; a click,
tap or drive onto an enabled control selects it and animates pressing. Disabled
controls remain physical surfaces and cannot be activated. Portals are drive-through
archways/exit markers, not teleporters or network routes.

Rounded convex colliders derive from the same unit profile as rendering; ramps
have matching convex geometry. Panels, buttons and ramps stay fixed on impact.
Pressing a control changes its visual state without moving the driving surface.
Overview camera near-plane distance scales with zoom to prevent coplanar-surface flicker at large distances.

Each vehicle has four rounded tyre stops, a low skid for ramp edges and a
rollover guard. The front stops follow steering. Shape sweeps limit visible
suspension travel against the surface between physics steps.

### Verification

`bun run verify` includes 42 tests, JSON budgets/schema, a 1000-candidate residency
cap, shared geometry and the existing driving regressions. Optional browser scripts
use an existing Playwright installation via `PLAYWRIGHT_MODULE_PATH`:

- `scripts/surface-audit.cjs` samples road ribbons, UI panels and ramp faces,
  then tests drops, inverted landings and turning tyres against barriers.
  Start Vite and run `CHROMIUM_PATH=/usr/bin/chromium node scripts/surface-audit.cjs`.
  The development-only scanner reports coordinates and fails above 8 mm.
- `scripts/edge-smoke.cjs` checks both inclines, side impacts and slow and fast rim collisions
  in development. Set `CHROMIUM_PATH` to test software rendering in Chromium.
- `scripts/worlds-smoke.cjs`: theme changes in the next frame, shader/material colour
  equality, a real boundary crossing without replacing the car, ramp driving,
  press/release, repeated unloads, GPU counters and JS heap after forced GC.
- `scripts/worlds-delayed.cjs`: delayed packets cannot trap the car or install into
  a disposed physics world after a track switch.
- `scripts/worlds-production.cjs`: the three entry URLs, separate packet fetches,
  no production debug API and keyboard launch with a focused volume slider.

Observed across three return cycles: each side returns to 24 geometries and five
textures; the tyre and rollover guards add six colliders to the previous counts of 44 for Material and 31 for shadcn.
JS heap is measured separately from WASM/GPU memory; small warm-cache/JIT growth
is allowed rather than treating a heap sample as an exact memory-leak proof.
The 3G-like test uses 400 ms latency, 50 kB/s download and 4x CPU slowdown.
These are desktop Chromium emulation results, not a physical Android certification.


## Modular runtime (September 2026)

See [ARCHITECTURE.md](./ARCHITECTURE.md) for extension points, ownership, configuration and regression commands. The four grounds, both vehicles and the three world packets are preserved. No second project or new gameplay mode is included.

## P04 — Arizona Road Trip

Use `?track=arizona` or choose Arizona in Garage. BuggY can drive
the loop from Desert Highway through Red Rock Valley and Canyon Pass.
The river, bridge and roadside station are scenery beyond the barriers.

Two optional drives branch off the opening straight before gate 2.
Take the first right for Sandstone Ridge (1.57 km, 56 m climb), or the next
left for River Bend (410 m). Both rejoin Desert Highway before the gate.
Reset follows the last safe stretch, including the bypass roads.

With the Vite development server running and Playwright available, run
`node scripts/arizona-smoke.cjs` to drive both vehicles along both branches
through gate 2. The surface audit also covers both routes.

Arizona supports Manual, Cruise and Autopilot in Garage → Settings → Mode.
Tap W or the start button to engage, steer to override temporarily, and
brake to stop. Starts before the first fork alternate between Sandstone Ridge
and the highway in the current game session. Resuming on a branch follows it.
Run `node scripts/autopilot-smoke.cjs` against the dev server for both laps.
