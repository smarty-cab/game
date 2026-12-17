import * as T from "three";

export const sunsetOffset = [-18, 19, 100] as const;
export const sunsetDirection = new T.Vector3(...sunsetOffset).normalize();

// Low quality has no shadow pass. Test sunlight at each ribbon edge once,
// keeping the baked light in vertex colours as new road cells stream in.
export function bakeRoadLight(group: T.Group) {
  const rocks: T.Mesh[] = [];
  for (const mesh of group.children) {
    if (!(mesh instanceof T.Mesh) || mesh.name !== "sandstone") continue;
    if (mesh instanceof T.InstancedMesh) {
      for (let i = 0; i < mesh.count; i++) {
        const proxy = new T.Mesh(mesh.geometry, mesh.material);
        mesh.getMatrixAt(i, proxy.matrixWorld);
        rocks.push(proxy);
      }
    } else rocks.push(mesh);
  }
  const ray = new T.Raycaster(undefined, sunsetDirection, 0.15, 240);
  const hits: T.Intersection[] = [];
  return (geometry: T.BufferGeometry) => {
    const positions = geometry.getAttribute("position");
    const colors = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      ray.ray.origin.fromBufferAttribute(positions, i);
      hits.length = 0;
      for (const rock of rocks) {
        rock.raycast(ray, hits);
        if (hits.length) break;
      }
      const k = i * 3;
      colors[k] = hits.length ? 0.47 : 1;
      colors[k + 1] = hits.length ? 0.54 : 1;
      colors[k + 2] = hits.length ? 0.72 : 1;
    }
    geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
  };
}
