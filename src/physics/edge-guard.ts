import RAPIER from "@dimforge/rapier3d";
import type { VehicleSpec } from "../config";

// Only the raised UI rims interact with the tyre envelope. The suspension
// still owns floor and ramp contacts, including at the top of a ramp.
export const rimGroups = 0x0002ffff;
export const roadGroups = 0x0001ffff;
const impacts = new WeakMap<RAPIER.Collider, number>();

export function consumeImpact(rim: RAPIER.Collider) {
  const speed = impacts.get(rim) ?? 0;
  if (speed) impacts.delete(rim);
  return speed;
}

export function compression(speed: number) {
  // Dense padding has little travel. Ignore sustained engine push at rest.
  return Math.min(0.095, Math.max(0, speed - 0.6) * 0.006);
}

export class EdgeGuard {
  private readonly guard: RAPIER.Collider;
  constructor(
    private readonly world: RAPIER.World,
    body: RAPIER.RigidBody,
    private readonly spec: VehicleSpec,
  ) {
    const round = 0.075;
    const desc = RAPIER.ColliderDesc.roundCuboid(
      spec.trackWidthM / 2 + 0.15 - round,
      0.1 - round,
      spec.wheelbaseM / 2 + spec.wheelRadiusM + 0.015 - round,
      round,
    )
      .setTranslation(0, -0.175, 0)
      .setDensity(0)
      .setCollisionGroups(0x00040002)
      .setFriction(0.12)
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
      .setRestitution(0.12)
      .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max);
    this.guard = world.createCollider(desc, body);
  }

  // Read only actual contact pairs from the previous fixed step. A glancing
  // strike transfers less normal impulse than a head-on hit at the same speed.
  collect() {
    this.world.contactPairsWith(this.guard, this.contact);
  }
  private readonly contact = (rim: RAPIER.Collider) => {
    let impulse = 0;
    this.world.contactPair(this.guard, rim, (manifold) => {
      if (Math.abs(manifold.normal().y) > 0.65) return;
      for (let i = 0; i < manifold.numContacts(); i++)
        impulse += manifold.contactImpulse(i);
    });
    const speed = impulse / this.spec.massKg;
    if (speed > (impacts.get(rim) ?? 0)) impacts.set(rim, speed);
  };
}
