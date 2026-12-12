import { expect, test } from "bun:test";
import { compression } from "./edge-guard";

test("padding ignores resting pressure, compresses more on impact and bottoms out", () => {
  expect(compression(0.3)).toBe(0);
  expect(compression(3)).toBeGreaterThan(0);
  expect(compression(12)).toBeGreaterThan(compression(3));
  expect(compression(25)).toBe(0.095);
  expect(compression(50)).toBe(compression(25));
});
