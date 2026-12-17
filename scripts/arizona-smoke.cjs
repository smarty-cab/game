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
      // Visual rock faces have no colliders. Check the full car clearance
      // separately, including both verges of each playable lane.
      track.group.updateMatrixWorld(true);
      const rocks = track.group.children.filter((m) => m.name === "sandstone");
      if (!rocks.length) throw Error("Missing sandstone meshes");
      const ray = new T.Raycaster(undefined, new T.Vector3(0, -1, 0), 0, 3.95);
      for (const road of [
        track.samples,
        ...track.routes.map((r) => r.samples),
      ]) {
        for (const s of road) {
          for (const side of [-0.5, 0, 0.5]) {
            ray.ray.origin
              .copy(s.position)
              .addScaledVector(s.right, side * s.width);
            ray.ray.origin.y += 4;
            if (ray.intersectObjects(rocks, false).length)
              throw Error("Rock in lane at " + s.position.toArray());
          }
        }
      }
      const results = [];
      for (const route of track.routes) {
        const path = [
          ...track.samples.slice(2, route.entry - 1),
          ...route.samples,
          ...track.samples.slice(
            route.exit + 2,
            track.checkpoints[1].sampleIndex + 5,
          ),
        ];
        for (const car of ["buggy", "quadro"]) {
          const v = new VehiclePhysics(
            world,
            { sample: () => ({ grip: 1 }) },
            track.spawn,
            VEHICLES[car],
          );
          const session = {
            vehicle: v,
            track,
            definition: {},
            outsideSeconds: 0,
            wrongWaySeconds: 0,
            expectedCheckpoint: 1,
            lastSafeSample: track.spawn,
          };
          const events = {
            reset() {
              throw Error("unexpected reset");
            },
            notice(message) {
              throw Error(message);
            },
          };
          let index = 0,
            high = 0,
            reached = false;
          for (let step = 0; step < 24000; step++) {
            const p = v.position(),
              f = v.forward();
            const stop = Math.min(path.length, index + 10);
            for (let i = index + 1; i < stop; i++)
              if (
                path[i].position.distanceToSquared(p) <
                path[index].position.distanceToSquared(p)
              )
                index = i;
            high = Math.max(p.y, high);
            if (index >= path.length - 2) break;
            let aim = index + 1;
            while (
              aim < path.length - 1 &&
              path[aim].position.distanceTo(p) < 7
            )
              aim++;
            const d = path[aim].position.clone().sub(p);
            const angle = Math.atan2(
              f.z * d.x - f.x * d.z,
              f.x * d.x + f.z * d.z,
            );
            const speed = v.speedKph();
            v.update(
              {
                steer: T.MathUtils.clamp(angle * 2.6, -1, 1),
                throttle: speed < 24 ? 1 : 0,
                brake: speed > 27 ? 0.2 : 0,
                turbo: false,
              },
              1 / 60,
            );
            world.step();
            updateProgress(session, 1 / 60, events);
            if (session.lastSafeSample.route === route.name) reached = true;
          }
          results.push({
            car,
            route: route.name,
            index,
            total: path.length,
            high,
            reached,
            gate: session.expectedCheckpoint,
            position: v.position().toArray(),
          });
          v.dispose();
        }
      }
      world.free();
      return results;
    });
    console.table(result);
    if (result.some((r) => r.index < r.total - 2 || !r.reached || r.gate !== 2))
      process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
