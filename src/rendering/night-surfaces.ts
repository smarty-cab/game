import * as THREE from "three";

function noiseGenerator() {
  let seed = 173;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A tile spans the full road and wraps longitudinally, including at the finish.
export function roadTexture(gravel: boolean, reduced: boolean) {
  const size = reduced ? 256 : 512;
  const pixels = new Uint8ClampedArray(size * size * 4);
  const noise = noiseGenerator();
  for (let y = 0; y < size; y++) {
    const phase = 2 * Math.PI * y / size;
    const drift = 0.012 * Math.sin(phase) + 0.005 * Math.cos(phase * 2);
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const edge = Math.min(u, 1 - u);
      const rut = Math.abs(Math.abs(u - 0.5 - drift) - 0.1);
      const wear = Math.max(0, 1 - rut / 0.038);
      const grain = (noise() - 0.5) * (gravel ? 175 : 100);
      const streak = 9 * Math.sin(160 * u + Math.sin(phase));
      const paint = !gravel && Math.abs(edge - 0.04) < 0.006;
      const value = paint ? 248 + grain * 0.25 : 147 + grain + streak - wear * 50;
      const i = (y * size + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = value;
      pixels[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(new Uint8Array(pixels.buffer), size, size);
  map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = reduced ? 1 : 4;
  map.needsUpdate = true;
  return map;
}

export function skylineMaterial() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#101d34";
  ctx.fillRect(0, 0, 128, 256);
  const noise = noiseGenerator();
  for (let y = 10; y < 250; y += 12) {
    for (let x = 5; x < 128; x += 16) {
      const light = noise();
      ctx.fillStyle = light < 0.68 ? "#192a42" : light < 0.9 ? "#79ace3" : "#ffd299";
      ctx.fillRect(x, y, 10, 5);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map, toneMapped: false });
}

export function twilightSky() {
  const geometry = new THREE.SphereGeometry(480, 32, 64);
  const position = geometry.getAttribute("position");
  const colors = [];
  const horizon = new THREE.Color(0x59688b);
  const zenith = new THREE.Color(0x08112c);
  const ground = new THREE.Color(0x101e32);
  for (let i = 0; i < position.count; i++) {
    const h = position.getY(i) / 480;
    const color = horizon.clone().lerp(h < 0 ? ground : zenith,
      1 - Math.exp(-Math.abs(h) * (h < 0 ? 35 : 7)));
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false,
  }));
}
