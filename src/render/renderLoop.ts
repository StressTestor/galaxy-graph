export type RenderMode = "static" | "living";

/**
 * 3-mode render driver (v1: static + living; playback reserved for v1.1).
 * - static: render on demand only; the loop parks itself when idle (idle ~0).
 * - living: continuous ~30fps while the leaf is focused + visible.
 * Any input calls requestRender(), which re-arms the loop if parked.
 */
export class RenderLoop {
  private raf = 0;
  private running = false;
  private needsRender = true;
  private mode: RenderMode = "static";
  private focused = true;
  private visible = true;

  private startClock = performance.now();
  private lastFrame = this.startClock;
  private lastRender = 0;
  private lastBusy = this.startClock;
  private readonly throttleMs = 33; // ~30fps for living mode
  private readonly idleGraceMs = 1200; // cover the orbit damping tail

  constructor(
    private onFrame: (dt: number, elapsedSec: number) => boolean,
    private onRender: () => void
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastFrame = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  stop(): void {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  requestRender(): void {
    this.needsRender = true;
    this.lastBusy = performance.now();
    if (!this.running) this.start();
  }

  setMode(m: RenderMode): void {
    this.mode = m;
    this.requestRender();
  }

  setFocused(f: boolean): void {
    this.focused = f;
    if (f) this.requestRender();
  }

  setVisible(v: boolean): void {
    this.visible = v;
    if (v) this.requestRender();
    else this.stop();
  }

  private loop = (): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);

    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    const elapsed = (now - this.startClock) / 1000;

    const changed = this.onFrame(dt, elapsed);
    if (changed) this.lastBusy = now;

    const living = this.mode === "living" && this.focused && this.visible;
    let doRender = this.needsRender || changed;
    if (living && now - this.lastRender >= this.throttleMs) doRender = true;

    if (doRender) {
      this.onRender();
      this.needsRender = false;
      this.lastRender = now;
      this.lastBusy = now;
    }

    // park the loop when fully idle (static mode only) to keep idle CPU ~0
    if (!living && !this.needsRender && now - this.lastBusy > this.idleGraceMs) {
      this.stop();
    }
  };
}
