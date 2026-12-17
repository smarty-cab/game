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
      );
      const { updateProgress } = await import("/src/experiences/progress.ts");
      const world = new R.World({ x: 0, y: -9.81, z: 0 });
      const track = new TrackRuntime(TRACKS.arizona, world, new T.Scene(), {
        chunkSamples: 48,
        initialChunks: 5,
        streamIntervalMs: 100,
        showProps: false,
        castShadows: false,
      });
      world.step();
      if (track.routes.length !== 2) throw Error("Missing Arizona route");
      const { Autopilot } = await import("/src/autopilot.ts");
      const pilot = new Autopilot(),
        results = [];
      for (const run of [1, 2]) {
        const v = new VehiclePhysics(
          world,
          { sample: () => ({ grip: 1 }) },
          track.spawn,
          VEHICLES.buggy,
        );
        const session = {
          vehicle: v,
          track,
          definition: {},
          outsideSeconds: 0,
          wrongWaySeconds: 0,
          expectedCheckpoint: 1,
          lastSafeSample: track.spawn,
          lap: 0,
        };
        let high = 0,
          top = 0,
          nitro = false,
          brake = false,
          error = "",
          offset = 0;
        const events = {
          reset() {
            error = "reset";
          },
          notice(m) {
            if (m.includes("Wrong")) error = m;
          },
        };
        for (let step = 0; step < 30000 && !session.lap && !error; step++) {
          const input = pilot.input(track, v, run, 0);
          v.update(input, 1 / 60);
          world.step();
          updateProgress(session, 1 / 60, events);
          const q = v.position();
          high = Math.max(high, q.y);
          top = Math.max(top, v.speedKph());
          nitro ||= input.turbo;
          brake ||= input.brake > 0;
          const i = pilot.index;
          const line = new T.Line3(
            pilot.path[i].position,
            pilot.path[(i + 1) % pilot.path.length].position,
          );
          const foot = line.closestPointToPoint(q, true, new T.Vector3());
          const deviation = Math.hypot(q.x - foot.x, q.z - foot.z);
          offset = Math.max(offset, deviation);
        }
        results.push({
          high,
          top,
          nitro,
          brake,
          error,
          offset,
          lap: session.lap,
          pos: v.position().toArray(),
        });
        v.dispose();
      }
      world.free();
      return results;
    });
    console.table(result);
    if (
      result.some(
        (r, i) =>
          r.offset > 0.8 ||
          !r.lap ||
          !r.nitro ||
          !r.brake ||
          r.high > 40 !== (i === 0),
      )
    )
      process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
