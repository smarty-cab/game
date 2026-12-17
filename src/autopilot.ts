import { MathUtils, Vector3 } from "three";
import type { TrackInstance } from "./content/track-contract";
import type { TrackSample } from "./track";
import type { DriveInput } from "./vehicle";
import type { GarageVehicle } from "./vehicle";
import { ridgeName } from "./arizona-routes";

const clamp = MathUtils.clamp;
export class Autopilot {
  private run = -1;
  private mountain = true;
  private path: TrackSample[] = [];
  private speeds: number[] = [];
  private index = 0;
  private target = new Vector3();
  private segment = new Vector3();
  private delta = new Vector3();

  private plan(
    track: TrackInstance,
    run: number,
    p: Vector3,
    recovery = false,
  ) {
    this.run = run;
    const nearest = track.nearestSample(p);
    const ridge = track.routes?.find((r) => r.name === ridgeName);
    const starting =
      !recovery &&
      ridge &&
      nearest.index < ridge.entry - 1 &&
      !nearest.sample.route;
    const route = starting
      ? this.mountain
        ? ridge
        : undefined
      : track.routes?.find((r) => r.name === nearest.sample.route);
    if (starting) this.mountain = !this.mountain;
    const main = track.samples;
    this.path = route
      ? [
          ...main.slice(0, route.entry - 1),
          ...route.samples,
          ...main.slice(route.exit + 2),
        ]
      : main;
    const path = this.path,
      n = path.length;
    this.index = path.indexOf(nearest.sample);
    if (this.index < 0) this.index = route!.entry - 2;
    // Limit lateral acceleration and propagate braking speeds back from each bend.
    const a = new Vector3(),
      b = new Vector3();
    this.speeds = path.map(({ position: q }, i) => {
      a.subVectors(q, path[(i + n - 1) % n].position);
      b.subVectors(path[(i + 1) % n].position, q);
      const curvature = (a.angleTo(b) * 2) / (a.length() + b.length());
      return clamp(Math.sqrt(3.1 / Math.max(0.001, curvature)), 5.6, 22);
    });
    for (let j = 2 * n - 1; j >= 0; j--) {
      const i = j % n,
        next = (i + 1) % n;
      const length = path[i].position.distanceTo(path[next].position);
      this.speeds[i] = Math.min(
        this.speeds[i],
        Math.sqrt(this.speeds[next] ** 2 + 5 * length),
      );
    }
  }
  input(
    track: TrackInstance,
    car: Pick<GarageVehicle, "position" | "forward" | "speedKph">,
    run: number,
    override: number,
  ): DriveInput {
    const p = car.position(),
      f = car.forward();
    if (run !== this.run) this.plan(track, run, p);
    const path = this.path,
      n = path.length;
    let best = Infinity,
      fraction = 0;
    const origin = this.index;
    for (let j = -3; j <= 5; j++) {
      const i = (origin + n + j) % n,
        q = path[i].position;
      const d = this.segment.subVectors(path[(i + 1) % n].position, q);
      const t = clamp(this.delta.subVectors(p, q).dot(d) / d.lengthSq(), 0, 1);
      const dist = this.delta.addScaledVector(d, -t).lengthSq();
      if (dist < best) {
        best = dist;
        this.index = i;
        fraction = t;
      }
    }
    // If the player steered onto another branch, reacquire that road.
    if (best > 49) {
      this.plan(track, run, p, true);
      return { steer: override, brake: 0.25, throttle: 0 };
    }
    const speed = car.speedKph();
    let remaining = 3 + Math.max(0, speed) * 0.08,
      i = this.index;
    let limit = this.speeds[i];
    this.target.lerpVectors(
      path[i].position,
      path[(i + 1) % n].position,
      fraction,
    );
    while (remaining > 0) {
      i = (i + 1) % n;
      limit = Math.min(limit, this.speeds[i]);
      const next = path[i].position,
        length = this.target.distanceTo(next);
      if (length > remaining) {
        this.target.lerp(next, remaining / length);
        break;
      }
      this.target.copy(next);
      remaining -= length;
    }
    const d = this.target.sub(p);
    const angle = Math.atan2(f.z * d.x - f.x * d.z, f.x * d.x + f.z * d.z);
    const steer = clamp(angle * 2.7, -1, 1);
    const desired = Math.abs(angle) > 0.48 ? 18 : limit * 3.6;
    const turbo =
      desired > 63 && speed < desired && Math.abs(angle) < 0.08 && !override;
    return {
      steer: override || steer,
      turbo,
      throttle: clamp((desired - speed) / 4, 0, 1),
      brake: clamp((speed - desired - 1) / 12, 0, 0.7),
    };
  }
}
