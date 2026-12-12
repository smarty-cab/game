import { test, expect } from "bun:test";
import { Raster, Vertex, rgb } from "./raster";

function pixel(x: number, y: number, z: number) {
  return Object.assign(new Vertex(), { x, y, z });
}
function target() {
  const raster = new Raster(8, 8, new ArrayBuffer(8 * 8 * 4));
  raster.double = true;
  return raster;
}

test("nearest surface wins independently of submission order", () => {
  for (const layers of [
    [1, 2],
    [2, 1],
  ]) {
    const r = target();
    for (const z of layers) {
      r.color = rgb(20 * z, 0, 0);
      r.triangle(pixel(0, 0, z), pixel(0, 8, z), pixel(8, 0, z));
    }
    expect(r.pixels[9] & 255).toBe(40);
    expect(r.pixels[63]).toBe(0);
  }
});
test("near plane clips a crossing face without projecting behind-camera points", () => {
  const r = target();
  r.color = rgb(0, 255, 0);
  r.clip([pixel(-1, -1, 2), pixel(1, -1, 2), pixel(0, 1, -1)], 0.5, 4);
  expect(r.depth.some((q) => q > 0)).toBe(true);
  expect(r.depth.every((q) => q >= 0 && q <= 2)).toBe(true);
  r.depth.fill(0);
  r.clip([pixel(-1, -1, -1), pixel(1, -1, -1), pixel(0, 1, -1)], 0.5, 4);
  expect(r.depth.some((q) => q > 0)).toBe(false);
});
test("overlapping chassis parts cast a single shadow on the road", () => {
  const r = target();
  r.pixels.fill(rgb(200, 200, 200));
  r.shadow = true;
  r.opacity = 0.5;
  for (let i = 0; i < 5; i++)
    r.triangle(pixel(0, 0, 0.31), pixel(0, 8, 0.35), pixel(8, 0, 0.4));
  expect(r.pixels[9] & 255).toBe(100);
});
test("camera dolly magnifies nearby detail while preserving the horizon", () => {
  expect(pixel(1, 0, 4).project(4, 8, 8).x).toBe(5);
  expect(pixel(1, 0, 2).project(4, 8, 8).x).toBe(6);
  expect(pixel(1, 0, 2).project(4, 8, 8).y).toBe(4);
});
