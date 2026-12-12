import type { TrackRenderOptions } from "../track";
export type DeviceHints = {
  touch: boolean;
  cores: number;
  memoryGB?: number;
  saveData?: boolean;
  effectiveType?: string;
};
/** Network pacing and graphics quality are independently overridable; physics frequency never changes. */
export function selectQuality(
  device: DeviceHints,
  renderOverride: string | null = null,
  networkOverride: string | null = null,
  smoke = false,
) {
  const lowNetwork =
    smoke ||
    networkOverride === "low" ||
    (networkOverride !== "normal" &&
      (device.saveData ||
        ["slow-2g", "2g", "3g"].includes(device.effectiveType ?? "")));
  const lowRender =
    smoke ||
    renderOverride === "low" ||
    (renderOverride !== "high" &&
      (device.cores <= 4 || (device.memoryGB ?? 8) <= 4));
  const options: TrackRenderOptions = {
    chunkSamples: lowNetwork ? 10 : 8,
    initialChunks: 1,
    streamIntervalMs: lowNetwork ? 150 : 90,
    showProps: !lowRender,
    castShadows: !lowRender,
  };
  return {
    lowNetwork: !!lowNetwork,
    lowRender,
    pixelRatioLimit: device.touch ? 1.25 : 1.5,
    options,
  };
}
export function browserQuality(params: URLSearchParams) {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  const touch =
    navigator.maxTouchPoints > 0 && matchMedia("(pointer: coarse)").matches;
  return {
    touch,
    ...selectQuality(
      {
        touch,
        cores: navigator.hardwareConcurrency ?? 8,
        memoryGB: nav.deviceMemory,
        ...nav.connection,
      },
      params.get("quality"),
      params.get("network"),
      import.meta.env.DEV && params.get("smoke") === "1",
    ),
  };
}

// Limit the drawing buffer independently of the HTML layout and simulation.
export function pixelBudget(width: number, height: number, dpr: number, low: boolean) {
  return Math.min(dpr, Math.sqrt((low ? 1_000_000 : 2_400_000) / Math.max(1, width * height)));
}

export class ResolutionScale {
  private elapsed = 0;
  private frames = 0;
  private fastWindows = 0;
  private level = 0;
  get value() {
    return [1, 0.85, 0.72, 0.6][this.level];
  }
  // Recover more slowly than we downscale to avoid oscillation near 30 fps.
  sample(dt: number) {
    if (dt <= 0) return false;
    this.elapsed += dt;
    this.frames++;
    if (this.elapsed < 2) return false;
    const fps = this.frames / this.elapsed;
    this.elapsed = this.frames = 0;
    this.fastWindows = fps > 52 ? this.fastWindows + 1 : 0;
    const previous = this.level;
    if (fps < 29) this.level = Math.min(3, this.level + 1);
    if (this.fastWindows >= 3) {
      this.level = Math.max(0, this.level - 1);
      this.fastWindows = 0;
    }
    return previous !== this.level;
  }
}
