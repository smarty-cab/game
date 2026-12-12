const { chromium } = require(
  process.env.PLAYWRIGHT_MODULE_PATH || "playwright",
);
const assert = require("node:assert/strict");
const base = process.env.GAME_URL || "http://127.0.0.1:5173";

(async () => {
  const browser = await chromium.launch(
    process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH, args: ["--disable-webgl"] }
      : { channel: "msedge" },
  );
  try {
    const page = await browser.newPage({
      viewport: { width: 720, height: 480 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    for (const [zone, x, edge, id] of [
      ["material", -784, 135, "deploy"],
      ["shadcn", 737, 160, "portal"],
    ]) {
      await page.goto(base + "/?track=bonneville&zone=" + zone);
      await page.waitForFunction(
        (zone) =>
          window.__hinddy
            ?.snapshot()
            ?.worlds?.worlds.some((w) => w.id === zone && w.enabled),
        zone,
      );
      // The centre approach must stay open.
      await page.keyboard.down("w");
      await page.waitForFunction(
        (z) => window.__hinddy.snapshot().position.z < z,
        edge - 6,
        { timeout: 12000 },
      );
      await page.keyboard.up("w");
      const height = await page.evaluate(
        () => window.__hinddy.snapshot().position.y,
      );
      console.log(zone, "ramp", height);
      assert(height > (zone === "material" ? 1.2 : 0.52));
      let previousCompression = 0;
      for (const distance of [3, 20]) {
        const result = await page.evaluate(
          async ({ x, edge, id, distance }) => {
            const game = window.__hinddy;
            game.teleport(x, edge + distance, 0.4, Math.PI);
            game.setInput({ throttle: 0, brake: 0, steer: 0 });
            await new Promise((resolve) => setTimeout(resolve, 750));
            game.setInput({ throttle: 1, brake: 0, steer: 0, turbo: false });
            let clearance = Infinity,
              compression = 0,
              speed = 0;
            const start = performance.now();
            while (performance.now() - start < 4000) {
              await new Promise(requestAnimationFrame);
              const s = game.snapshot();
              clearance = Math.min(clearance, s.position.z - edge);
              speed = Math.max(speed, s.speedKph);
              const state = s.worlds.worlds
                .flatMap((w) => w.states ?? [])
                .find((e) => e.id === id);
              compression = Math.max(compression, state?.depression ?? 0);
            }
            game.setInput({ throttle: 0, brake: 0, steer: 0 });
            return { clearance, compression, speed };
          },
          { x, edge, id, distance },
        );
        console.log(zone, distance, result);
        assert(result.clearance > 1.16 && result.clearance < 1.26);
        assert(
          result.compression > previousCompression &&
            result.compression <= 0.095,
        );
        previousCompression = result.compression;
      }
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
})();
