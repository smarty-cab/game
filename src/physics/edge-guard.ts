import RAPIER from "@dimforge/rapier3d";
import * as THREE from "three";
import type { VehicleSpec } from "../config";

export const rimGroups = 0x0002ffff;
export const roadGroups = 0x0001ffff;
export const guardGroups = 0x00040003;

const axle = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(0, 0, 1),
  Math.PI / 2,
);
const up = new THREE.Vector3(0, 1, 0);

// Massless bump stops at full compression. Normal driving remains on the
// suspension rays, while a landing or wall strike hits the tyre silhouette.
export class WheelGuards {
  private readonly wheels: RAPIER.Collider[] = [];
  private readonly rotation = new THREE.Quaternion();
  private readonly origin = new THREE.Vector3();
  private readonly down = new THREE.Vector3();
  private lastSteer = 0;
  constructor(
    private readonly world: RAPIER.World,
    private readonly body: RAPIER.RigidBody,
    spec: VehicleSpec,
  ) {
    const buggy = spec.model === "buggy";
    // A low skid catches the vertical wedge edge below the wheel hubs.
    world.createCollider(
      RAPIER.ColliderDesc.roundCuboid(
        spec.trackWidthM / 2 + (buggy ? 0.075 : 0),
        0.025,
        spec.wheelbaseM / 2 + spec.wheelRadiusM - 0.06,
        0.075,
      )
        .setTranslation(0, -0.175, 0)
        .setDensity(0)
        .setCollisionGroups(0x00040002)
        .setFriction(0.1)
        .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min),
      body,
    );
    const halfWidth = buggy ? 0.12 : 0.046,
      round = buggy ? 0.038 : 0.04;
    for (const end of [1, -1])
      for (const side of [-1, 1]) {
        const desc = RAPIER.ColliderDesc.roundCylinder(
          halfWidth - round,
          spec.wheelRadiusM + 0.005 - round,
          round,
        )
          .setRotation(axle)
          .setTranslation(
            (side * spec.trackWidthM) / 2,
            0.055,
            (end * spec.wheelbaseM) / 2,
          )
          .setDensity(0)
          .setCollisionGroups(guardGroups)
          .setFriction(0.1)
          .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
          .setRestitution(0);
        this.wheels.push(world.createCollider(desc, body));
      }
    // Protect the upper roll cage / seat back when the vehicle lands inverted.
    const cap = buggy
      ? RAPIER.ColliderDesc.roundCuboid(
          0.47,
          0.045,
          0.29,
          0.055,
        ).setTranslation(0, 1.32, -0.4)
      : RAPIER.ColliderDesc.roundCuboid(0.45, 0.2, 0.045, 0.06).setTranslation(
          0,
          1.06,
          -0.47,
        );
    world.createCollider(cap.setDensity(0).setFriction(0.5), body);
  }
  steer(angle: number) {
    if (Math.abs(angle - this.lastSteer) < 0.0001) return;
    this.lastSteer = angle;
    this.rotation.setFromAxisAngle(up, angle).multiply(axle);
    for (let i = 0; i < 2; i++)
      this.wheels[i].setRotationWrtParent(this.rotation);
  }
  // Sweep from the compressed stop to the interpolated axle, including the
  // outside tread on banked roads and steps which a centre ray misses.
  support(root: THREE.Group, wheel: THREE.Group, index: number) {
    const travel = 0.055 - wheel.position.y;
    if (travel <= 0) return;
    this.origin.copy(wheel.position);
    this.origin.y = 0.055;
    this.origin.applyQuaternion(root.quaternion).add(root.position);
    this.down.set(0, -1, 0).applyQuaternion(root.quaternion);
    this.rotation
      .copy(root.quaternion)
      .multiply(wheel.quaternion)
      .multiply(axle);
    const hit = this.world.castShape(
      this.origin,
      this.rotation,
      this.down,
      this.wheels[index].shape,
      0,
      travel,
      false,
      undefined,
      undefined,
      undefined,
      this.body,
    );
    if (hit) wheel.position.y = 0.055 - hit.time_of_impact;
  }
}
