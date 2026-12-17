import * as T from "three";
import type { TrackSample } from "./track";

export const ridgeName = "Sandstone Ridge";
export const riverName = "River Bend";
export type Spur = {
  name: string;
  side: number;
  entry: number;
  exit: number;
  samples: TrackSample[];
};
const up = new T.Vector3(0, 1, 0);
const halfGap = 2;

export function arizonaRoutes(main: TrackSample[]): Spur[] {
  function branch(
    name: string,
    side: number,
    from: number,
    to: number,
    nodes: number[][],
  ): Spur {
    const closest = (z: number) => main.findIndex((s) => s.position.z >= z);
    const entry = closest(from),
      exit = closest(to);
    const start = main[entry].position.z,
      end = main[exit].position.z;
    const points = [[19, 0, start + 19], ...nodes, [19, 0, end - 19]].map(
      ([x, y, z]) => new T.Vector3(side * x, y, z),
    );
    const curve = new T.CatmullRomCurve3(points, false, "centripetal");
    curve.arcLengthDivisions = 900;
    const count = Math.ceil(curve.getLength() / 3);
    const samples: TrackSample[] = [];
    const width = name === ridgeName ? 7.2 : 8;
    function sample(
      position: T.Vector3,
      tangent: T.Vector3,
      right: T.Vector3,
      w: number,
    ): TrackSample {
      return {
        position,
        tangent,
        right,
        width: w,
        route: name,
        rotation: new T.Quaternion().setFromRotationMatrix(
          new T.Matrix4().makeBasis(
            right,
            tangent.clone().cross(right),
            tangent,
          ),
        ),
      };
    }
    for (let i = 0; i <= count; i++) {
      const p = curve.getPointAt(i / count),
        t = curve.getTangentAt(i / count).normalize();
      samples.push(sample(p, t, up.clone().cross(t).normalize(), width));
    }
    // Fan the last few cross sections out to the exact open highway edge.
    // The same vertices feed the tyre collider, paint and visible pavement.
    for (const entering of [true, false]) {
      const index = entering ? entry : exit;
      const first = main[index - halfGap],
        last = main[index + halfGap];
      const mouth = first.position.clone().lerp(last.position, 0.5);
      mouth.x = side * (main[index].width / 2 + 0.001);
      const lateral = new T.Vector3(
        0,
        0,
        side * (entering ? -1 : 1),
      ).multiplyScalar(last.position.z - first.position.z);
      const inner = entering ? samples[0] : samples[samples.length - 1];
      const fan: TrackSample[] = [];
      for (let j = 0; j < 7; j++) {
        const a = j / 7;
        const across = lateral
          .clone()
          .lerp(inner.right.clone().multiplyScalar(width), a);
        const w = across.length(),
          right = across.normalize();
        const p = mouth.clone().lerp(inner.position, a);
        fan.push(sample(p, right.clone().cross(up), right, w));
      }
      if (entering) samples.unshift(...fan);
      else samples.push(...fan.reverse());
    }
    return { name, side, entry, exit, samples };
  }
  return [
    branch(ridgeName, -1, 90, 595, [
      [48, 1, 147],
      [99, 6, 168],
      [171, 13, 164],
      [235, 20, 131],
      [285, 24, 150],
      [292, 27, 203],
      [222, 34, 231],
      [144, 41, 249],
      [120, 44, 284],
      [149, 47, 320],
      [240, 52, 312],
      [306, 56, 333],
      [325, 56, 380],
      [279, 53, 419],
      [193, 47, 408],
      [146, 43, 440],
      [181, 39, 482],
      [252, 34, 496],
      [269, 30, 541],
      [214, 24, 583],
      [133, 16, 547],
      [81, 9, 521],
      [44, 2, 541],
    ]),
    branch(riverName, 1, 202, 511, [
      [46, 1, 249],
      [87, 5, 269],
      [108, 9, 310],
      [96, 11, 341],
      [60, 9, 370],
      [42, 7, 398],
      [60, 4, 441],
      [40, 1, 470],
    ]),
  ];
}

export function opening(routes: Spur[], side: number, index: number) {
  return routes.some(
    (r) =>
      r.side === side &&
      [r.entry, r.exit].some(
        (i) => index >= i - halfGap && index < i + halfGap,
      ),
  );
}

export function routeSigns(
  group: T.Group,
  main: TrackSample[],
  routes: Spur[],
) {
  const post = new T.BoxGeometry(0.13, 4.5, 0.13),
    steel = new T.MeshStandardMaterial({ color: 0x695648 });
  function sign(
    x: number,
    y: number,
    z: number,
    text: string,
    side: number,
    angle: number,
  ) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 144;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#15443e";
    ctx.fillRect(0, 0, 512, 144);
    ctx.strokeStyle = "#fff9da";
    ctx.lineWidth = 6;
    ctx.strokeRect(7, 7, 498, 130);
    ctx.fillStyle = "#fff9da";
    ctx.font = "bold 44px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(text, side < 0 ? 208 : 304, 90, 355);
    ctx.translate(side < 0 ? 444 : 68, 72);
    ctx.scale(-side, 1);
    ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(-32, 32);
    ctx.lineTo(29, -29);
    ctx.moveTo(-22, -29);
    ctx.lineTo(29, -29);
    ctx.lineTo(29, 22);
    ctx.stroke();
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    const board = new T.Mesh(
      new T.PlaneGeometry(5, 1.4),
      new T.MeshBasicMaterial({ map }),
    );
    board.rotation.y = angle;
    board.position.set(x, y + 2.5, z);
    const pole = new T.Mesh(post, steel);
    pole.position.set(x, y + 0.1, z);
    group.add(board, pole);
  }
  for (const r of routes) {
    sign(
      r.side * 8.5,
      0,
      main[r.entry].position.z - 22,
      r.name,
      r.side,
      Math.PI,
    );
    const p = r.samples[r.samples.length - 12];
    const loc = p.position.clone().addScaledVector(p.right, r.side * 6.15);
    sign(
      loc.x,
      loc.y,
      loc.z,
      "Highway",
      r.side,
      Math.atan2(-p.tangent.x, -p.tangent.z),
    );
  }
}
