import { expect, test } from "bun:test";
import { guardGroups, rimGroups, roadGroups } from "./edge-guard";

test("wheel guard collides with raised surfaces and protects landings on the salt floor", () => {
  const interacts = (group: number) =>
    !!((guardGroups >>> 16) & group) && !!((group >>> 16) & guardGroups);
  expect(interacts(rimGroups)).toBe(true);
  expect(interacts(roadGroups)).toBe(true);
});
