/**
 * Frame loop + FPS meter.
 *
 * The loop is intentionally decoupled from heavy ML work: the render callback
 * fires every animation frame, while pose detection / segmentation are gated by
 * cadence helpers so they never block the frame budget. See main.ts for wiring.
 */

/** Rolling FPS meter using an exponential moving average. */
export class FpsMeter {
  private ema = 0;
  private lastMs: number | null = null;
  /** Smoothing factor: higher reacts faster, lower is steadier. */
  constructor(private readonly smoothing = 0.1) {}

  /** Feed a frame timestamp (ms). Returns the current smoothed FPS. */
  sample(nowMs: number): number {
    if (this.lastMs !== null) {
      const deltaMs = nowMs - this.lastMs;
      if (deltaMs > 0) {
        const instantaneous = 1000 / deltaMs;
        this.ema =
          this.ema === 0
            ? instantaneous
            : this.ema + this.smoothing * (instantaneous - this.ema);
      }
    }
    this.lastMs = nowMs;
    return this.ema;
  }

  /** Current smoothed FPS (0 until at least two samples seen). */
  get fps(): number {
    return this.ema;
  }

  reset(): void {
    this.ema = 0;
    this.lastMs = null;
  }
}

/**
 * Returns true on roughly every Nth call, used to throttle expensive work
 * (segmentation) without tying it to wall-clock time. Deterministic and easy
 * to unit test.
 */
export class FrameGate {
  private counter = 0;
  constructor(private readonly everyN: number) {}

  /** Advance one frame; true when this frame should run the gated work. */
  tick(): boolean {
    const fire = this.counter % this.everyN === 0;
    this.counter += 1;
    return fire;
  }

  reset(): void {
    this.counter = 0;
  }
}

export type FrameCallback = (deltaSeconds: number, nowMs: number) => void;

/** Provider for the current time in ms. Injectable for tests. */
export type Clock = () => number;

/** Schedules the next frame. Injectable for tests. */
export type FrameScheduler = (cb: (nowMs: number) => void) => number;

/**
 * Drives a render callback once per animation frame, supplying delta time in
 * seconds. Time source and scheduler are injectable so the loop is testable
 * without a real browser.
 */
export class GameLoop {
  private running = false;
  private lastMs: number | null = null;
  private rafId = 0;
  readonly fpsMeter = new FpsMeter();

  constructor(
    private readonly onFrame: FrameCallback,
    private readonly schedule: FrameScheduler = (cb) =>
      requestAnimationFrame(cb),
    private readonly cancel: (id: number) => void = (id) =>
      cancelAnimationFrame(id),
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastMs = null;
    const step = (nowMs: number) => {
      if (!this.running) return;
      const deltaSeconds =
        this.lastMs === null ? 0 : (nowMs - this.lastMs) / 1000;
      this.lastMs = nowMs;
      this.fpsMeter.sample(nowMs);
      this.onFrame(deltaSeconds, nowMs);
      this.rafId = this.schedule(step);
    };
    this.rafId = this.schedule(step);
  }

  stop(): void {
    this.running = false;
    this.cancel(this.rafId);
    this.fpsMeter.reset();
  }

  get isRunning(): boolean {
    return this.running;
  }
}
