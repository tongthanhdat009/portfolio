// Limit the drawing buffer independently of CSS size, camera framing and HUD text.
const RESOLUTIONS = [
  { pixels: 2560 * 1440, maxDpr: 2 },
  { pixels: 1280 * 720, maxDpr: 1 },
  { pixels: 960 * 540, maxDpr: 0.75 },
];

export class WorkstationRenderBudget {
  readonly lightweight: boolean;
  private level: number;
  private sampleMs = 0;
  private frames = 0;

  constructor(logicalCores: number) {
    this.lightweight = logicalCores > 0 && logicalCores <= 4;
    this.level = this.lightweight ? 1 : 0;
  }

  pixelRatio(width: number, height: number, deviceRatio: number) {
    const { pixels, maxDpr } = RESOLUTIONS[this.level];
    return Math.min(
      deviceRatio,
      width < 768 ? 1.5 : maxDpr,
      maxDpr,
      Math.sqrt(pixels / (width * height))
    );
  }

  // Only sample continuous, uncapped animation. A pause or intentional idle
  // frame gap says nothing about how fast the device can draw the scene.
  shouldReduceResolution(elapsedMs: number, active: boolean) {
    if (this.level === RESOLUTIONS.length - 1) return false;
    if (!active || elapsedMs <= 0 || elapsedMs > 500) {
      this.frames = 0;
      this.sampleMs = 0;
      return false;
    }

    this.frames++;
    this.sampleMs += elapsedMs;
    if (this.sampleMs < 1000) return false;

    const slow = this.sampleMs / this.frames > 1000 / 30;
    this.frames = 0;
    this.sampleMs = 0;
    if (slow) this.level++;
    return slow;
  }
}
