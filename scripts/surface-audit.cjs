const { chromium } = require(
  process.env.PLAYWRIGHT_MODULE_PATH || "playwright",
);
(async () => {
  const browser = await chromium.launch(
    process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH, args: ["--disable-webgl"] }
      : {},
  );
  try {
    const page = await browser.newPage();
    await page.goto(process.env.GAME_URL || "http://127.0.0.1:5173");
    await page.waitForFunction(() => window.__hinddy?.snapshot());
    const result = await page.evaluate(async () => {
      const mods = performance.getEntriesByType("resource").map((e) => e.name);
      const { default: R } = await import(
          mods.find((n) => n.includes("/rapier.js?"))
        ),
        T = await import(mods.find((n) => n.includes("/three.js?")));
      const { TrackRuntime } = await import("/src/track.ts"),
        { TRACKS, VEHICLES } = await import("/src/config.ts");
      const { VehiclePhysics } = await import(
          "/src/physics/vehicle-physics.ts"
        ),
        { VehicleVisual } = await import("/src/rendering/vehicle-visual.ts");
      const { UIWorld } = await import("/src/design/primitives.ts"),
        { ThemeBridge } = await import("/src/design/theme.ts");
      const report = {
        samples: 0,
        drops: 0,
        inverted: 0,
        worstMm: 0,
        failures: [],
      };
      function check(name, p, depth) {
        report.samples++;
        report.worstMm = Math.max(report.worstMm, Math.round(depth * 1000));
        if (depth > 0.008)
          report.failures.push({
            name,
            x: p.x,
            z: p.z,
            mm: Math.round(depth * 1000),
          });
      }
      for (const id of ["yard", "gravel", "arizona", "material", "shadcn"]) {
        const world = new R.World({ x: 0, y: -9.81, z: 0 }),
          scene = new T.Scene();
        const sites = [];
        const probe = (name, p) => {
          // A ray exactly on a shared triangle edge can miss both faces in f32.
          let depth = 0.5;
          for (const delta of [0, 0.002, -0.002]) {
            const hit = world.castRay(
              new R.Ray(
                { x: p.x + delta, y: p.y + 0.15, z: p.z + delta },
                { x: 0, y: -1, z: 0 },
              ),
              0.5,
              true,
            );
            if (hit) depth = Math.min(depth, hit.timeOfImpact - 0.15);
            if (depth <= 0.001) break;
          }
          check(id + "/" + name, p, depth);
        };
        if (TRACKS[id]) {
          const track = new TrackRuntime(TRACKS[id], world, scene, {
            chunkSamples: 8,
            initialChunks: 1,
            streamIntervalMs: 100,
            showProps: false,
            castShadows: false,
          });
          world.step();
          for (const path of [
            track.samples,
            ...track.routes.map((r) => r.samples),
          ])
            path.forEach((s, i) => {
              for (const side of [-1, 0, 1])
                probe(
                  (s.route ?? "main") + "/" + i,
                  s.position
                    .clone()
                    .add(
                      new T.Vector3(side * s.width * 0.4, 0, 0).applyQuaternion(
                        s.rotation,
                      ),
                    ),
                );
              if (i % 16 === 0) sites.push(s);
            });
        } else {
          const theme = new ThemeBridge();
          theme.setTheme(id);
          const bundle = await (
            await fetch("/src/worlds/bundles/" + id + ".json")
          ).json();
          const ui = new UIWorld(bundle, world, theme, false);
          while (!ui.buildStep()) {}
          ui.activate();
          world.step();
          for (const e of bundle.elements) {
            probe(e.id, new T.Vector3(e.x, e.h + 0.035, e.z));
            if (!e.ramp) continue;
            const d = Math.max(7, e.h * 9),
              w = Math.min(12, e.w * 0.55);
            for (const t of [0.02, 0.25, 0.5, 0.75, 0.98])
              for (const side of [-0.48, 0, 0.48]) {
                const position = new T.Vector3(
                  e.x + side * w,
                  (e.h + 0.04) * (1 - t),
                  e.z + e.d / 2 - 0.12 + t * d,
                );
                probe(e.id + "/ramp", position);
                if (t === 0.5 && !side) {
                  // Nested dashboard controls can overlap the lower ramp. Drop from open air.
                  const top = world.castRay(
                    new R.Ray(
                      { x: position.x, y: 12, z: position.z },
                      { x: 0, y: -1, z: 0 },
                    ),
                    15,
                    true,
                  );
                  if (top) position.y = 12 - top.timeOfImpact;
                  sites.push({ position, rotation: new T.Quaternion() });
                }
              }
          }
          theme.dispose();
        }
        for (const car of TRACKS[id] ? ["quadro", "buggy"] : ["buggy"]) {
          const spec = VEHICLES[car],
            v = new VehiclePhysics(
              world,
              { sample: () => ({ grip: 0.86 }) },
              sites[0],
              spec,
            ),
            visual = new VehicleVisual(spec, v, scene);
          const probeWheels = () => {
            for (const wheel of visual.wheels) {
              const q = wheel.getWorldQuaternion(new T.Quaternion());
              const center = wheel.getWorldPosition(new T.Vector3());
              for (const side of [-1, 0, 1]) {
                const p = center
                  .clone()
                  .add(
                    new T.Vector3(
                      side * (car === "buggy" ? 0.09 : 0.025),
                      0,
                      0,
                    ).applyQuaternion(q),
                  );
                const radius = spec.wheelRadiusM - (side ? 0.01 : 0);
                for (let j = 0; j < 8; j++) {
                  const dir = new T.Vector3(
                    0,
                    -Math.cos((j * Math.PI) / 4),
                    Math.sin((j * Math.PI) / 4),
                  ).applyQuaternion(q);
                  const hit = world.castRay(
                    new R.Ray(p, dir),
                    radius,
                    true,
                    undefined,
                    undefined,
                    undefined,
                    v.body,
                  );
                  check(id + "/" + car, p, hit ? radius - hit.timeOfImpact : 0);
                }
              }
            }
          };
          for (const site of sites) {
            v.reset(site);
            v.body.setLinvel({ x: 0, y: -5, z: 0 }, true);
            visual.snap();
            report.drops++;
            for (let i = 0; i < 38; i++) {
              visual.capture();
              v.update(
                { throttle: 0, brake: 0, steer: i < 19 ? 1 : -1, turbo: false },
                1 / 60,
              );
              world.step();
              visual.sync();
              probeWheels();
            }
          }
          if (TRACKS[id]) {
            const site = sites[0];
            const inverted = site.rotation
              .clone()
              .multiply(
                new T.Quaternion().setFromAxisAngle(
                  new T.Vector3(0, 0, 1),
                  Math.PI,
                ),
              );
            v.reset({
              ...site,
              position: site.position.clone().add(new T.Vector3(0, 2, 0)),
              rotation: inverted,
            });
            report.inverted++;
            for (let i = 0; i < 65; i++) {
              v.update(
                { throttle: 0, brake: 0, steer: 0, turbo: false },
                1 / 60,
              );
              world.step();
              const p = v.position(),
                q = v.body.rotation();
              const dir = new T.Vector3(0, 1, 0).applyQuaternion(q);
              p.add(
                new T.Vector3(
                  0,
                  0,
                  car === "buggy" ? -0.4 : -0.47,
                ).applyQuaternion(q),
              );
              const height = car === "buggy" ? 1.413 : 1.315;
              const hit = world.castRay(
                new R.Ray(p, dir),
                height,
                true,
                undefined,
                undefined,
                undefined,
                v.body,
              );
              check(
                id + "/" + car + "/roof",
                p,
                hit ? height - hit.timeOfImpact : 0,
              );
            }

            v.reset(site);
            visual.snap();
            for (let i = 0; i < 130; i++) {
              visual.capture();
              v.update(
                { throttle: 0, brake: 0, steer: i < 85 ? 1 : -1, turbo: false },
                1 / 60,
              );
              if (i === 50)
                v.body.setLinvel(
                  new T.Vector3(14, 0, 0).applyQuaternion(site.rotation),
                  true,
                );
              world.step();
              visual.sync();
              probeWheels();
            }
          }
          visual.dispose();
          v.dispose();
        }
        world.free();
      }
      return report;
    });
    console.log({
      ...result,
      failures: result.failures.sort((a, b) => b.mm - a.mm).slice(0, 4),
      types: [...new Set(result.failures.map((f) => f.name))],
      count: result.failures.length,
    });
    if (result.failures.length) process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
