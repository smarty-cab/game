import { sunsetDirection } from "./arizona-light";
import { sandstone, butte, roadCuts, embankment } from "./sandstone";
import { ridgeName, type Spur } from "./arizona-routes";
import * as T from "three";
import type { TrackSample } from "./track";

export function buildArizona(
  group: T.Group,
  samples: TrackSample[],
  detail: boolean,
  routes: Spur[],
  shadows: boolean,
) {
  let seed = 71;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const floor = new T.Mesh(
    new T.PlaneGeometry(3000, 3000),
    new T.MeshStandardMaterial({ color: 0xcb8855 }),
  );
  floor.receiveShadow = shadows;
  floor.name = "desert-floor";
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(200, -1, 400);
  group.add(floor);
  const sky = new T.Mesh(
    new T.SphereGeometry(1150, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { sun: { value: sunsetDirection } },
      vertexShader:
        "varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);}",
      fragmentShader: `uniform vec3 sun; varying vec3 dir; void main(){
 vec3 d=normalize(dir);
 float t=smoothstep(0.,.52,d.y);
 vec3 c=mix(vec3(1.,.415,.19),vec3(.40,.22,.37),smoothstep(.0,.21,d.y));
 c=mix(c,vec3(.045,.08,.22),t);
 float s=max(0.,dot(d,sun));
 c+=vec3(.77,.29,.065)*pow(s,14.)+vec3(1.,.55,.14)*pow(s,270.);
 gl_FragColor=vec4(mix(c,vec3(1.,.95,.68),smoothstep(.99956,.99967,s)),1.);
 #include <colorspace_fragment>
 }`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = 10;
  group.add(sky);
  // Reuse a small set of meshes for every formation, cactus and distant landmark.
  const batches = new Map<
    number,
    { geometry: T.BufferGeometry; poses: T.Matrix4[] }
  >();

  const rock = sandstone(detail);
  const shapes = [butte(0), butte(1), butte(2), butte(0, true)];
  const corridor = [...samples, ...routes.flatMap((r) => r.samples)];
  for (const route of routes) {
    if (route.name === ridgeName) roadCuts(group, route.samples, 1, rock);
    for (const side of [-1, 1])
      group.add(embankment(route.samples, side, rock));
  }
  roadCuts(
    group,
    samples.filter(
      (s) => sectionName(s.position.x, s.position.z) === "Canyon Pass",
    ),
    -1,
    rock,
  );
  const shrub = new T.IcosahedronGeometry(1, 0);
  const stem = new T.CylinderGeometry(0.82, 1, 1, 6);
  const cube = new T.BoxGeometry();
  function place(
    g: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle = 0,
    tilt = 0,
  ) {
    let batch = batches.get(color);
    if (!batch) {
      batch = { geometry: g, poses: [] };
      batches.set(color, batch);
    }
    batch.poses.push(
      new T.Matrix4().compose(
        new T.Vector3(x, y, z),
        new T.Quaternion().setFromEuler(new T.Euler(0, angle, tilt)),
        new T.Vector3(w, h, d),
      ),
    );
  }
  function mesa(x: number, z: number, r: number, h: number) {
    const a = rand() * 3,
      stretch = 0.48 + rand() * 0.52;
    const variant = r >= 66 ? 3 : Math.floor(rand() * 3);
    place(shapes[variant], variant, x, -2, z, r, h, r * stretch, a);
  }
  for (let i = 0; i < 36; i++) {
    const a = (i * Math.PI) / 18;
    mesa(
      200 + Math.sin(a) * 720,
      400 + Math.cos(a) * 860,
      66 + rand() * 94,
      65 + rand() * 145,
    );
  }
  const clear = (x: number, z: number, r: number) =>
    !(Math.abs(x - 151) < r + 17 && Math.abs(z - 394) < 198 + r) &&
    corridor.every(
      (s) => (x - s.position.x) ** 2 + (z - s.position.z) ** 2 > (r + 8) ** 2,
    );
  for (let i = 0; i < samples.length; i += 3) {
    const s = samples[i],
      p = s.position;
    const canyon = sectionName(p.x, p.z) === "Canyon Pass";
    const valley = p.z > 610;
    for (const side of [-1, 1]) {
      const offset = (distance: number) =>
        p.clone().addScaledVector(s.right, side * distance);
      if (rand() < (canyon ? 0.91 : valley ? 0.54 : 0.14)) {
        const r = canyon ? 12 + rand() * 18 : 19 + rand() * 39;
        const { x, z } = offset(
          r + (canyon ? 9 : valley ? 16 : 45) + rand() * (canyon ? 4 : 52),
        );
        if (clear(x, z, r))
          mesa(x, z, r, p.y + 18 + rand() * (canyon ? 40 : 83));
      }
      if (!detail && rand() < 0.45) continue;
      const { x, z } = offset(9 + rand() * 16);
      if (!clear(x, z, 0)) continue;
      const h = 2 + rand() * 4;
      if (rand() < 0.49) {
        place(stem, 0x486342, x, h / 2 - 1, z, 0.27, h, 0.27);
        for (const sign of [-1, 1]) {
          const arm = h * (0.38 + rand() * 0.25) - 1;
          place(
            stem,
            0x486342,
            x + sign * 0.4,
            arm,
            z,
            0.17,
            0.92,
            0.17,
            0,
            sign * 1.24,
          );
          place(stem, 0x486342, x + sign * 0.8, arm + 0.56, z, 0.17, 1.1, 0.17);
        }
      } else {
        place(shrub, 0x777843, x, -0.65, z, 1.4, 1.05, 1.1, rand() * 5);
        place(shrub, 0x777843, x + 0.83, -0.7, z + 0.45, 0.95, 0.77, 1);
      }
    }
  }
  for (const route of routes) {
    for (let i = 15; i < route.samples.length - 15; i += 5) {
      const s = route.samples[i];
      const r = 12 + rand() * 24;
      const p = s.position
        .clone()
        .addScaledVector(s.right, (rand() < 0.5 ? -1 : 1) * (r + 9));
      if (clear(p.x, p.z, r)) mesa(p.x, p.z, r, p.y + 12 + rand() * 34);
    }
  }
  // Scenic silhouettes, outside the driving corridor.
  place(cube, 0x476f7a, 151, -0.85, 394, 30, 0.15, 395);
  place(cube, 0x693d32, 151, 7, 390, 166, 2, 9);
  for (let i = -3; i <= 3; i++)
    place(cube, 0x693d32, 151 + i * 22, 3, 390, 2, 9, 6);
  place(cube, 0xe2b782, -46, 2, 335, 19, 6, 9);
  place(cube, 0xb22e23, -34, 5, 335, 12, 1, 20);
  for (const z of [328, 342]) place(cube, 0x693d32, -31, 2, z, 0.5, 6, 0.5);
  for (const [color, { geometry, poses }] of batches) {
    const mesh = new T.InstancedMesh(
      geometry,
      color < shapes.length
        ? rock
        : new T.MeshStandardMaterial({ color, flatShading: true }),
      poses.length,
    );
    if (mesh.material === rock) mesh.name = "sandstone";
    poses.forEach((m, i) => mesh.setMatrixAt(i, m));
    group.add(mesh);
  }
  if (shadows)
    for (const mesh of group.children) {
      if (mesh.name === "sandstone")
        mesh.castShadow = mesh.receiveShadow = true;
    }
}

export function sectionName(x: number, z: number) {
  if (z > 720 || (x < 235 && z > 610)) return "Red Rock Valley";
  return x > 235 && z > 130 ? "Canyon Pass" : "Desert Highway";
}
