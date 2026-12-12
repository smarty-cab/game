import { expect, test } from "bun:test";
import { pixelBudget, ResolutionScale, selectQuality } from "./quality";

test("high DPI respects the buffer budget without upscaling small screens", () => {
  for (const low of [true, false]) {
    const ratio = pixelBudget(3840, 2160, 2, low);
    expect(3840 * 2160 * ratio ** 2).toBeCloseTo(low ? 1e6 : 2.4e6);
  }
  expect(pixelBudget(800, 600, 1, true)).toBe(1);
});

test("limited cores or memory select low graphics, explicit high wins", () => {
  for (const device of [{ cores: 4, touch: true }, { cores: 8, memoryGB: 4, touch: false }]) {
    expect(selectQuality(device).lowRender).toBe(true);
    expect(selectQuality(device, "high").lowRender).toBe(false);
  }
});

test("resolution tolerates spikes, drops under load and recovers gradually", () => {
  const scale = new ResolutionScale();
  const run = (fps: number, seconds: number) => {
    for (let i = 0; i < fps * seconds; i++) scale.sample(1 / fps);
  };
  scale.sample(0.1);
  run(60, 2);
  expect(scale.value).toBe(1);
  run(20, 10);
  expect(scale.value).toBe(0.6);
  run(30, 5);
  expect(scale.value).toBe(0.6);
  run(60, 4);
  expect(scale.value).toBe(0.6);
  run(60, 22);
  expect(scale.value).toBe(1);
});
