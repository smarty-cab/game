// Camera-space coordinates use positive depth. Screen-space attributes are
// divided by depth before interpolation, including the UI atlas coordinates.
export class Vertex {
  x = 0;
  y = 0;
  z = 0;
  u = 0;
  v = 0;
  light = 1;
  project(f: number, w: number, h: number) {
    const q = 1 / this.z;
    this.x = w / 2 + this.x * f * q;
    this.y = h / 2 - this.y * f * q;
    this.z = q;
    this.u *= q;
    this.v *= q;
    return this;
  }
  copy(a: Vertex) {
    this.x = a.x;
    this.y = a.y;
    this.z = a.z;
    this.u = a.u;
    this.v = a.v;
    this.light = a.light;
    return this;
  }
  intersect(a: Vertex, b: Vertex, z: number) {
    const t = (z - a.z) / (b.z - a.z);
    this.x = a.x + t * (b.x - a.x);
    this.y = a.y + t * (b.y - a.y);
    this.z = z;
    this.u = a.u + t * (b.u - a.u);
    this.v = a.v + t * (b.v - a.v);
    this.light = a.light + t * (b.light - a.light);
    return this;
  }
}

export function rgb(r: number, g: number, b: number) {
  return (
    0xff000000 |
    Math.min(255, r) |
    (Math.min(255, g) << 8) |
    (Math.min(255, b) << 16)
  );
}
export type Pixels = {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray;
};
export class Raster {
  depth: Float32Array;
  pixels: Uint32Array;
  color = 0;
  texture: Pixels | null = null;
  mask = false;
  opacity = 1;
  double = false;
  shadow = false;
  horizon: number | null = null;
  private clipped = [new Vertex(), new Vertex(), new Vertex(), new Vertex()];
  constructor(
    readonly width: number,
    readonly height: number,
    buffer: ArrayBufferLike,
  ) {
    this.depth = new Float32Array(width * height);
    this.pixels = new Uint32Array(buffer);
  }
  clip(vertices: Vertex[], near: number, focal: number) {
    let n = 0,
      prev = vertices[2];
    for (const current of vertices) {
      if (prev.z >= near !== current.z >= near)
        this.clipped[n++].intersect(prev, current, near);
      if (current.z >= near) this.clipped[n++].copy(current);
      prev = current;
    }
    for (let i = 0; i < n; i++)
      this.clipped[i].project(focal, this.width, this.height);
    for (let i = 2; i < n; i++)
      this.triangle(this.clipped[0], this.clipped[i - 1], this.clipped[i]);
  }
  triangle(a: Vertex, b: Vertex, c: Vertex) {
    const w = this.width,
      h = this.height;
    const det = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if ((!this.double && det >= 0) || Math.abs(det) < 0.01) return;
    if (a.y > b.y) {
      const t = a;
      a = b;
      b = t;
    }
    if (b.y > c.y) {
      const t = b;
      b = c;
      c = t;
    }
    if (a.y > b.y) {
      const t = a;
      a = b;
      b = t;
    }
    const y0 = Math.max(0, Math.ceil(a.y - 0.5)),
      y1 = Math.min(h, Math.ceil(c.y - 0.5));
    if (y0 >= y1 || Math.max(a.x, b.x, c.x) < 0 || Math.min(a.x, b.x, c.x) > w)
      return;
    const dy = c.y - a.y,
      dx = (c.x - a.x) / dy;
    const dz = (c.z - a.z) / dy,
      du = (c.u - a.u) / dy,
      dv = (c.v - a.v) / dy;
    const span = b.x - a.x - (b.y - a.y) * dx;
    const zx = (b.z - a.z - (b.y - a.y) * dz) / span;
    const ux = (b.u - a.u - (b.y - a.y) * du) / span;
    const vx = (b.v - a.v - (b.y - a.y) * dv) / span;
    const tex = this.texture;
    const light = (a.light + b.light + c.light) / 3;
    const r = (this.color & 255) * light,
      g = ((this.color >> 8) & 255) * light,
      bl = ((this.color >> 16) & 255) * light;
    const flat = rgb(r, g, bl);
    for (let y = y0; y < y1; y++) {
      const left = y + 0.5 < b.y ? a : b,
        right = y + 0.5 < b.y ? b : c;
      const t = y + 0.5 - a.y,
        xA = a.x + t * dx,
        xB =
          left.x +
          ((right.x - left.x) * (y + 0.5 - left.y)) / (right.y - left.y);
      const start = Math.max(0, Math.ceil(Math.min(xA, xB) - 0.5)),
        end = Math.min(w, Math.ceil(Math.max(xA, xB) - 0.5));
      if (start >= end) continue;
      // Distant salt haze increases toward the horizon, once per scanline.
      let shade = flat;
      if (this.horizon !== null) {
        const haze = 0.83 * Math.exp((-Math.max(0, this.horizon - y) * 28) / h);
        shade = rgb(
          r + (225 - r) * haze,
          g + (211 - g) * haze,
          bl + (201 - bl) * haze,
        );
      }
      const offset = start + 0.5 - xA;
      let q = a.z + t * dz + offset * zx,
        u = a.u + t * du + offset * ux,
        v = a.v + t * dv + offset * vx;
      for (
        let x = start, i = y * w + x;
        x < end;
        x++, i++, q += zx, u += ux, v += vx
      ) {
        if (q <= this.depth[i] || (this.shadow && q <= this.depth[i] * 1.00001))
          continue;
        let color = shade,
          alpha = this.opacity;
        if (tex) {
          const tx = u / q,
            ty = v / q;
          const idx =
            4 *
            ((((ty - Math.floor(ty)) * tex.height) | 0) * tex.width +
              (((tx - Math.floor(tx)) * tex.width) | 0));
          if (this.mask) alpha *= tex.data[idx + 3] / 255;
          else
            color = rgb(
              (r * tex.data[idx]) / 255,
              (g * tex.data[idx + 1]) / 255,
              (bl * tex.data[idx + 2]) / 255,
            );
        }
        if (alpha < 1) {
          const dst = this.pixels[i],
            inv = 1 - alpha;
          color = rgb(
            (color & 255) * alpha + (dst & 255) * inv,
            ((color >> 8) & 255) * alpha + ((dst >> 8) & 255) * inv,
            ((color >> 16) & 255) * alpha + ((dst >> 16) & 255) * inv,
          );
        }
        if (alpha >= 1 || this.shadow) this.depth[i] = q;
        this.pixels[i] = color;
      }
    }
  }
}
