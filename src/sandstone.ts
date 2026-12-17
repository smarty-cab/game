import * as T from "three";
import type { TrackSample } from "./track";

// Tileable baked bedding, cracks and grain. No noise loops in the shaders.
export function sandstone(detail: boolean) {
  const n = detail ? 512 : 256;
  const data = new Uint8ClampedArray(n * n * 4);
  let seed = 663;
  const random = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const field = Float32Array.from({ length: 256 * 256 }, () => random() - 0.5);
  function noise(x: number, y: number, periodX: number, periodY: number) {
    const a = Math.floor(x),
      b = Math.floor(y);
    const p = (u: number, v: number) =>
      field[(u & (periodX - 1)) + ((v & (periodY - 1)) << 8)];
    return T.MathUtils.lerp(
      T.MathUtils.lerp(p(a, b), p(a + 1, b), x - a),
      T.MathUtils.lerp(p(a, b + 1), p(a + 1, b + 1), x - a),
      y - b,
    );
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const u = i / n,
        v = j / n;
      const t =
        v +
        0.06 * noise(4 * u, 4 * v, 4, 4) +
        0.012 * noise(16 * u, 8 * v, 16, 8) +
        0.002 * noise(64 * u, 32 * v, 64, 32);
      const band = noise(u * 2, t * 16, 2, 16),
        fine = noise(u * 8, t * 128, 8, 128);
      const seam = Math.abs(
        noise(16 * u + 0.23 * noise(8 * u, 32 * v, 8, 32), v * 4, 16, 4),
      );
      const sand = Math.max(0, band) * 80;
      const light =
        42 * band +
        26 * fine +
        21 * noise(64 * u, 4 * v, 64, 4) +
        18 * noise(128 * u, 16 * v, 128, 16) +
        18 * (random() - 0.5) -
        Math.max(0, 1 - 42 * seam) * 38 -
        25 * Math.pow(0.5 + 0.5 * Math.cos(50.26548 * t), 14);
      const k = (j * n + i) * 4;
      data[k] = 196 + light;
      data[k + 1] = 92 + light * 0.81 + sand;
      data[k + 2] = 53 + light * 0.56 + sand * 0.76;
      data[k + 3] = 255;
    }
  const map = new T.DataTexture(new Uint8Array(data.buffer), n, n);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return new T.MeshStandardMaterial({
    map,
    roughness: 1,
    flatShading: true,
  });
}

// Irregular ledges and recessed vertical joints continue between rock layers.
export function butte(variant: number, distant = false) {
  const rings = distant
    ? [
        [0, 1],
        [0.32, 0.66],
        [0.85, 0.54],
        [1, 0.39],
        [1, 0],
      ]
    : [
        [0, 1],
        [0.19, 0.8],
        [0.28, 0.74],
        [0.31, 0.66],
        [0.57, 0.63],
        [0.59, 0.56],
        [0.64, 0.59],
        [0.88, 0.54],
        [0.91, 0.46],
        [0.98, 0.44],
        [1, 0.36],
        [1, 0],
      ];
  const n = distant ? 9 : 16;
  const points: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < rings.length; i++) {
    const [v, r] = rings[i];
    for (let j = 0; j <= n; j++) {
      const a = (j * Math.PI * 2) / n;
      const cut =
        0.84 +
        0.082 * Math.cos(a * 5 + variant) +
        0.065 * Math.sin(7 * a) +
        0.04 * Math.cos(3 * a + v * 5);
      const x = Math.sin(a) * cut * r,
        z = Math.cos(a) * cut * r;
      const y =
        v +
        (!r
          ? 0
          : 0.04 * Math.sin(3 * a + variant) * v + 0.017 * Math.sin(a * 4 + v));
      points.push(x, y, z);
      uv.push((j / n) * 3, v * 1.8 + variant * 0.31 + 0.07 * Math.sin(a));
      if (i && j) {
        const b = i * (n + 1) + j;
        indices.push(b - n - 2, b - n - 1, b, b - n - 2, b, b - 1);
      }
    }
  }
  return rockMesh(points, uv, indices);
}

function rockMesh(points: number[], uv: number[], indices: number[]) {
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// Near road cuts follow one verge, leaving the other side open to the valley.
export function roadCuts(
  group: T.Group,
  path: TrackSample[],
  side: number,
  material: T.Material,
) {
  const layers = [
    [0, -4],
    [0.05, -0.3],
    [0.13, 0.95],
    [0.38, 1.3],
    [0.41, 2.3],
    [0.67, 2.6],
    [0.72, 3.5],
    [0.95, 3.85],
    [1, 6.5],
    [0.91, 9],
    [0.5, 11],
    [0, 12],
  ];
  for (let start = 13; start < path.length - 26; start += 42) {
    const points: number[] = [],
      uv: number[] = [],
      indices: number[] = [];
    const end = Math.min(path.length - 13, start + 32);
    for (let i = start; i <= end; i++) {
      const { position: p, right, width } = path[i];
      const t = i - start;
      const relief = 17 + 5 * Math.sin(i * 0.14) + 2 * Math.sin(i * 1.84);
      const height = relief * Math.min(1, t / 5, (end - i) / 5);
      const cut = 1.4 * Math.sin(0.74 * i) + 0.55 * Math.cos(i * 3.1);
      layers.forEach(([h, offset], j) => {
        const dist =
          width / 2 + 4.2 + offset + cut + 0.26 * Math.sin(i * 1.95 + j);
        const y = h === 0 || i === start || i === end ? -p.y - 3 : h * height;
        points.push(
          p.x + side * right.x * dist,
          p.y + y,
          p.z + side * right.z * dist,
        );
        uv.push(i * 0.15, (p.y + y) * 0.064);
        if (j && t) {
          const b = t * layers.length + j,
            a = b - layers.length;
          if (side > 0) indices.push(a - 1, b - 1, b, a - 1, b, a);
          else indices.push(a - 1, b, b - 1, a - 1, a, b);
        }
      });
    }
    const cut = new T.Mesh(rockMesh(points, uv, indices), material);
    cut.name = "sandstone";
    group.add(cut);
    side *= -1;
  }
}

// Run the outer faces down to the valley floor, with strata at world heights.
export function embankment(
  path: TrackSample[],
  side: number,
  material: T.Material,
) {
  const points: number[] = [],
    uv: number[] = [],
    indices: number[] = [];
  path.forEach(({ position: p, right, width }, i) => {
    for (const bottom of [false, true]) {
      const dist = width / 2 + (bottom ? 5 + p.y * 0.38 : 1.29);
      const y = bottom ? -2 : p.y - 0.05;
      points.push(p.x + side * right.x * dist, y, p.z + side * right.z * dist);
      uv.push(i * 0.12, y * 0.055);
    }
    if (i) {
      const b = 2 * i;
      if (side > 0) indices.push(b - 2, b, b - 1, b - 1, b, b + 1);
      else indices.push(b - 2, b - 1, b, b - 1, b + 1, b);
    }
  });
  const mesh = new T.Mesh(rockMesh(points, uv, indices), material);
  mesh.name = "sandstone";
  return mesh;
}
