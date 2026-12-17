import { expect, test } from "bun:test";
import * as T from "three";
import { bakeRoadLight, sunsetDirection } from "./arizona-light";

test("low quality bakes an instanced rock shadow only where it blocks the sun", () => {
  const rocks = new T.InstancedMesh(new T.BoxGeometry(4,4,4), new T.MeshBasicMaterial(), 1);
  rocks.name = "sandstone";
  rocks.setMatrixAt(0, new T.Matrix4().makeTranslation(sunsetDirection.clone().multiplyScalar(20)));
  const road = new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(12,0,0)]);
  bakeRoadLight(new T.Group().add(rocks))(road);
  const colors = road.getAttribute("color");
  expect(colors.getX(0)).toBeLessThan(1);
  expect(colors.getX(1)).toBe(1);
});
