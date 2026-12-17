import { expect, test } from "bun:test";
import { DriveControls } from "./drive-controls";

test("Autopilot shares cruise cancellation and allows temporary steering", () => {
  const controls = new DriveControls();
  controls.setAvailable(true, true);
  controls.setMode("autopilot");
  controls.keyDown("KeyW");
  controls.keyUp("KeyW");
  controls.keyDown("KeyA");
  expect(controls.input().steer).toBe(1);
  controls.keyUp("KeyA");
  expect(controls.active).toBe(true);
  controls.keyDown("KeyS");
  controls.keyUp("KeyS");
  expect(controls.input().holdBrake).toBe(true);
  controls.setStick(0, -1);
  expect(controls.run).toBe(2);
  controls.setStick(0, 1);
  expect(controls.active).toBe(false);
  controls.setAvailable(true, false);
  expect(controls.mode).toBe("manual");
  controls.setMode("autopilot");
  expect(controls.mode).toBe("manual");
});
