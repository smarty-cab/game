import * as THREE from "three";
import { sunsetDirection } from "../arizona-light";
import { Raster, Vertex, rgb, type Pixels } from "./raster";
import { BONNEVILLE_SUN_DIRECTION } from "../bonneville-light";
import type { DrivingSession } from "../experiences/driving-session";

// Reuse texture pixels across frames. The label atlas is populated progressively.
const hazeColor = new THREE.Color(0xffb18b);
const textures = new WeakMap<
  THREE.Texture,
  { version: number; pixels: Pixels }
>();
function read(texture: THREE.Texture): Pixels {
  const cached = textures.get(texture);
  if (cached && cached.version === texture.version) return cached.pixels;
  const image = texture.image as HTMLCanvasElement;
  const pixels =
    texture instanceof THREE.DataTexture
      ? (texture.image as Pixels)
      : image.getContext("2d")!.getImageData(0, 0, image.width, image.height);
  textures.set(texture, { version: texture.version, pixels });
  return pixels;
}

// DroneCamera never rolls, so each scanline intersects the salt at a common depth.
function landscape(
  r: Raster,
  camera: THREE.PerspectiveCamera,
  f: number,
  salt?: Pixels,
  desert = false,
) {
  const m = camera.matrixWorld.elements,
    pos = camera.position;
  const w = r.width,
    h = r.height;
  const sun = desert ? sunsetDirection : BONNEVILLE_SUN_DIRECTION;
  const sx = sun.x * m[0] + sun.z * m[2],
    sy = sun.x * m[4] + sun.y * m[5] + sun.z * m[6],
    sz = -sun.x * m[8] - sun.y * m[9] - sun.z * m[10];
  for (let y = 0; y < h; y++) {
    const row = y * w,
      v = (h * 0.5 - y - 0.5) / f,
      dy = v * m[5] - m[9];
    const distance = (salt ? -pos.y : -pos.y - 1) / dy;
    const floor = dy < 0 && distance > 0;
    r.depth.fill(floor ? 1 / distance : 0, row, row + w);
    if (desert) {
      const t = Math.min(1, Math.abs(dy) * 2);
      if (floor)
        r.pixels.fill(
          rgb(208 - 29 * t, 133 - 32 * t, 85 - 22 * t),
          row,
          row + w,
        );
      else
        for (let x = 0; x < w; x++) {
          const u = (x + 0.5 - w / 2) / f;
          const d = Math.max(
            0,
            (sx * u + sy * v + sz) / Math.sqrt(1 + u * u + v * v),
          );
          const l = d * d * d * d,
            glow = l * l * l * l,
            h = glow * glow * glow * glow,
            hot = h * h * h * h;
          r.pixels[row + x] =
            d > 0.99962
              ? rgb(255, 249, 212)
              : rgb(
                  255 - 192 * t + 125 * glow,
                  171 - 95 * t + 49 * glow + 70 * hot,
                  123 + 12 * t + 28 * glow + 21 * hot,
                );
        }
    } else if (!salt) {
      const glow = Math.exp(-Math.abs(dy) * (floor ? 8 : 5));
      r.pixels.fill(
        rgb(12 + 60 * glow, 22 + 70 * glow, 42 + 92 * glow),
        row,
        row + w,
      );
    } else if (!floor) {
      const t = Math.min(1, Math.sqrt(Math.max(0, dy) * 1.6));
      for (let x = 0; x < w; x++) {
        const u = (x + 0.5 - w / 2) / f;
        const d = Math.max(
          0,
          (sx * u + sy * v + sz) / Math.sqrt(1 + u * u + v * v),
        );
        const l = d * d * d * d,
          glow = l * l,
          g4 = glow * glow * glow * glow,
          hot = g4 * g4 * g4;
        r.pixels[row + x] =
          d > 0.999975
            ? 0xfffaffff
            : rgb(
                224 - 149 * t + 45 * glow + 90 * hot,
                222 - 80 * t + 10 * glow + 65 * hot,
                214 - 12 * t + 32 * hot,
              );
      }
    } else {
      const fade = Math.min(1, 13 / distance);
      if (fade < 0.09) {
        r.pixels.fill(rgb(235, 222, 204), row, row + w);
        continue;
      }
      const step = ((distance / f) * salt.width) / 9;
      let u =
        ((pos.x + distance * (v * m[4] - m[8])) * salt.width) / 9 +
        (0.5 - w / 2) * m[0] * step;
      let z =
        ((pos.z + distance * (v * m[6] - m[10])) * salt.width) / 9 +
        (0.5 - w / 2) * m[2] * step;
      const du = m[0] * step,
        dz = m[2] * step;
      for (let x = 0; x < w; x++, u += du, z += dz) {
        const idx = (Math.floor(u) & 511) + ((Math.floor(z) & 511) << 9);
        const tone = (salt.data[idx * 4] - 244) * fade;
        r.pixels[row + x] = rgb(235 + tone, 222 + tone, 204 + tone + 11 * fade);
      }
    }
  }
}

export function softwareView(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw Error("No 3D drawing surface available");
  let image: ImageData, r: Raster;
  const normalMatrix = new THREE.Matrix3(),
    model = new THREE.Matrix4(),
    mv = new THREE.Matrix4();
  const base = new THREE.Color(),
    light = new THREE.Vector3(),
    normal = new THREE.Vector3();
  const bounds = new THREE.Sphere(),
    frustum = new THREE.Frustum(),
    vp = new THREE.Matrix4();
  const verts: Vertex[] = [],
    projected: Vertex[] = [];
  const transparent: THREE.Mesh[] = [];
  const shadow = new THREE.Matrix4();
  return (
    session: DrivingSession,
    camera: THREE.PerspectiveCamera,
    scene: THREE.Scene,
  ) => {
    const w = canvas.width,
      h = canvas.height;
    if (!image || image.width !== w || image.height !== h) {
      image = ctx.createImageData(w, h);
      r = new Raster(w, h, image.data.buffer);
    }
    const f = (camera.projectionMatrix.elements[5] * h) / 2;
    camera.updateMatrixWorld();
    scene.updateMatrixWorld();
    frustum.setFromProjectionMatrix(
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    const ground = session.track.group.getObjectByName("dry-salt") as
      | THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>
      | undefined;
    landscape(
      r,
      camera,
      f,
      ground?.material.map ? read(ground.material.map) : undefined,
      session.track.spec.id === "arizona",
    );
    light.copy(BONNEVILLE_SUN_DIRECTION);
    if (session.track.spec.id === "arizona") light.copy(sunsetDirection);
    else if (!ground) light.set(-24, 38, -18).normalize();
    const car = session.vehicle.visual;
    // Project the shadow onto the current support plane, including banked turns.
    const controller = session.vehicle.controller;
    let groundY = 0,
      contacts = 0,
      nx = 0,
      nz = 0;
    for (let i = 0; i < 4; i++) {
      if (!controller.wheelIsInContact(i)) continue;
      const p = controller.wheelContactPoint(i),
        n = controller.wheelContactNormal(i);
      if (!p || !n || n.y < 0.65) continue;
      nx += n.x / n.y;
      nz += n.z / n.y;
      groundY +=
        p.y +
        ((p.x - car.position.x) * n.x + (p.z - car.position.z) * n.z) / n.y;
      contacts++;
    }
    if (contacts) {
      groundY /= contacts;
      nx /= contacts;
      nz /= contacts;
    }
    groundY += nx * car.position.x + nz * car.position.z + 0.015;
    const dot = Math.max(0.15, light.x * nx + light.y + light.z * nz);
    const lx = light.x / dot,
      ly = light.y / dot,
      lz = light.z / dot;
    shadow.set(
      1 - lx * nx,
      -lx,
      -lx * nz,
      lx * groundY,
      -ly * nx,
      1 - ly,
      -ly * nz,
      ly * groundY,
      -lz * nx,
      -lz,
      1 - lz * nz,
      lz * groundY,
      0,
      0,
      0,
      1,
    );

    function draw(mesh: THREE.Mesh, cast = false) {
      const geometry = mesh.geometry,
        material = mesh.material;
      if (Array.isArray(material)) return;
      const labels =
        material instanceof THREE.ShaderMaterial && material.uniforms.uAtlas;
      if (
        !labels &&
        !(
          material instanceof THREE.MeshBasicMaterial ||
          material instanceof THREE.MeshStandardMaterial
        )
      )
        return;
      const {
        position,
        normal: normals,
        uv,
        color,
        atlasCell,
        labelAccent,
        uiState,
      } = geometry.attributes;
      const indices = geometry.index?.array;
      const count = indices?.length ?? position.count;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      const instanced = mesh instanceof THREE.InstancedMesh;
      const sandstone = mesh.name === "sandstone";
      const mountains = mesh.name === "distant-mountains";
      r.horizon = mountains
        ? h / 2 -
          (f * camera.matrixWorld.elements[9]) / camera.matrixWorld.elements[5]
        : null;
      const atlas = labels ? read(labels.value) : null;
      const mat = material as THREE.MeshStandardMaterial;
      r.texture = cast ? null : (atlas ?? (mat.map ? read(mat.map) : null));
      r.shadow = cast;
      r.mask =
        !!labels || mesh.name === "tire-contact" || mesh.name === "wheel-dust";
      r.double = cast || material.side === THREE.DoubleSide;
      r.opacity = cast ? 0.42 : material.opacity;

      for (
        let instance = 0;
        instance < (instanced ? mesh.count : 1);
        instance++
      ) {
        if (mesh.name === "wheel-dust")
          r.opacity = material.opacity * color.getW(instance);
        if (instanced) {
          mesh.getMatrixAt(instance, model);
          model.premultiply(mesh.matrixWorld);
        } else model.copy(mesh.matrixWorld);
        if (cast) model.premultiply(shadow);
        bounds.copy(geometry.boundingSphere!).applyMatrix4(model);
        if (!frustum.intersectsSphere(bounds)) continue;
        mv.multiplyMatrices(camera.matrixWorldInverse, model);
        const e = mv.elements;
        normalMatrix.getNormalMatrix(model);
        if (cast) base.setHex(0x172b46);
        else if (labels) {
          const uniforms = (material as THREE.ShaderMaterial).uniforms;
          base.copy(
            labelAccent.getX(instance)
              ? uniforms.uSurface.value
              : uniforms.uText.value,
          );
        } else {
          base.copy(mat.color);
          if (mat.emissive) base.add(mat.emissive);
          if (uiState) {
            const state = uiState.getX(instance);
            if (state === 4) base.multiplyScalar(0.4);
            else if (state > 0) base.multiplyScalar(1.3);
          }
        }
        if (session.track.spec.id === "arizona" && !cast) {
          const haze = THREE.MathUtils.smoothstep(
            camera.position.distanceTo(bounds.center) - bounds.radius,
            65,
            650,
          );
          // In the CPU fallback, distant strata are subpixel. Tint silhouettes
          // directly so the haze fades them into the sky without sampling noise.
          if (sandstone) {
            r.texture = haze > 0.15 ? null : read(mat.map!);
            if (!r.texture) base.setHex(0xbf6844);
          }
          base.lerp(hazeColor, haze * 0.85);
        }
        base.convertLinearToSRGB();
        r.color = rgb(base.r * 255, base.g * 255, base.b * 255);
        const lit =
          normals &&
          !cast &&
          mat instanceof THREE.MeshStandardMaterial &&
          mat.emissive.r < 0.5;
        while (verts.length < position.count) {
          verts.push(new Vertex());
          projected.push(new Vertex());
        }
        for (let i = 0; i < position.count; i++) {
          const x = position.getX(i),
            y = position.getY(i),
            z = position.getZ(i),
            v = verts[i];
          v.x = e[0] * x + e[4] * y + e[8] * z + e[12];
          v.y = e[1] * x + e[5] * y + e[9] * z + e[13];
          v.z = -(e[2] * x + e[6] * y + e[10] * z + e[14]);
          v.light = 1;
          if (lit) {
            normal
              .fromBufferAttribute(normals, i)
              .applyNormalMatrix(normalMatrix);
            const sun = Math.max(0, normal.dot(light));
            v.light =
              0.62 +
              0.18 * normal.y +
              0.58 * sun +
              mat.metalness * 0.35 * normal.y;
          }
          if (color && mat.vertexColors && session.track.spec.id === "arizona")
            v.light *= Math.sqrt(color.getY(i));
          if (r.texture && uv) {
            v.u = uv.getX(i);
            v.v = 1 - uv.getY(i);
            if (atlasCell) {
              v.u = v.u * 0.5 + atlasCell.getX(instance);
              v.v = v.v / 16 + 1 - atlasCell.getY(instance) - 1 / 16;
            }
          }
          if (v.z >= camera.near) projected[i].copy(v).project(f, w, h);
        }
        for (let j = 0; j < count; j += 3) {
          const a = indices ? indices[j] : j,
            b = indices ? indices[j + 1] : j + 1,
            c = indices ? indices[j + 2] : j + 2;
          const za = verts[a].z,
            zb = verts[b].z,
            zc = verts[c].z;
          if (Math.max(za, zb, zc) < camera.near) continue;
          if (mountains) {
            const peak = a | 1;
            r.color = rgb(
              255 * Math.sqrt(color.getX(peak)) + 22,
              255 * Math.sqrt(color.getY(peak)) + 16,
              255 * Math.sqrt(color.getZ(peak)) + 13,
            );
          }
          if (Math.min(za, zb, zc) < camera.near)
            r.clip([verts[a], verts[b], verts[c]], camera.near, f);
          else r.triangle(projected[a], projected[b], projected[c]);
        }
      }
    }

    transparent.length = 0;
    for (const root of scene.children) {
      if (root === car) continue;
      root.traverseVisible((mesh) => {
        if (
          !(mesh instanceof THREE.Mesh) ||
          mesh === ground ||
          mesh.name === "dry-salt-horizon" ||
          mesh.name === "bonneville-sky" ||
          mesh.name === "twilight-sky" ||
          mesh.name === "desert-floor" ||
          mesh.name === "city-floor"
        )
          return;
        if (mesh.material.transparent) transparent.push(mesh);
        else draw(mesh);
      });
    }
    if (contacts || ground)
      car.traverseVisible((mesh) => {
        if (mesh instanceof THREE.Mesh) draw(mesh, true);
      });
    car.traverseVisible((mesh) => {
      if (mesh instanceof THREE.Mesh) draw(mesh);
    });
    for (const mesh of transparent) draw(mesh);
    ctx.putImageData(image, 0, 0);
  };
}
