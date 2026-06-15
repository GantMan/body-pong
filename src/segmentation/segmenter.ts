/**
 * Background-dim via body segmentation (browser/GPU only).
 *
 * Heavy TF.js packages are dynamically imported so tests never load them. The
 * runner is throttled by a FrameGate and caches the last foreground mask, so
 * segmentation runs at most once every N frames while the dim composite is
 * drawn every frame from the cached mask. The cadence + dim-amount decisions
 * (the testable parts) live in loop.ts (FrameGate) and effects.ts
 * (DimController); this module is the thin browser glue.
 */
import { FrameGate } from "../loop";
import { CONFIG } from "../config";

export interface ForegroundSegmenter {
  /** Returns a mask canvas where the person is opaque, background transparent. */
  maskFor(
    input: HTMLVideoElement | HTMLCanvasElement,
  ): Promise<HTMLCanvasElement | null>;
  dispose?(): void;
}

/**
 * Create a MediaPipe SelfieSegmentation-backed segmenter. Produces a mask
 * canvas (person opaque). Returns null per-frame if segmentation fails so
 * callers can fall back to a uniform dim.
 */
export async function createSelfieSegmenter(): Promise<ForegroundSegmenter> {
  await import("@tensorflow/tfjs-backend-webgl");
  const bodySegmentation = await import("@tensorflow-models/body-segmentation");

  const segmenter = await bodySegmentation.createSegmenter(
    bodySegmentation.SupportedModels.MediaPipeSelfieSegmentation,
    { runtime: "tfjs", modelType: "general" },
  );

  const maskCanvas = document.createElement("canvas");

  return {
    async maskFor(input) {
      try {
        const people = await segmenter.segmentPeople(input, {
          flipHorizontal: false,
        });
        if (!people.length) return null;
        const mask = await people[0].mask.toImageData();
        maskCanvas.width = mask.width;
        maskCanvas.height = mask.height;
        const mctx = maskCanvas.getContext("2d");
        if (!mctx) return null;
        mctx.putImageData(mask, 0, 0);
        return maskCanvas;
      } catch {
        return null;
      }
    },
    dispose() {
      segmenter.dispose?.();
    },
  };
}

/**
 * Drives a segmenter on a throttled cadence and caches the latest mask. Call
 * `maybeUpdate` every frame; it only runs the model every N frames.
 */
export class SegmentationRunner {
  private gate: FrameGate;
  private lastMask: HTMLCanvasElement | null = null;
  private busy = false;

  constructor(
    private readonly segmenter: ForegroundSegmenter,
    everyNFrames: number = CONFIG.perf.segmentEveryNFrames,
  ) {
    this.gate = new FrameGate(everyNFrames);
  }

  /** Returns the cached mask; refreshes it (async) on gated frames. */
  maybeUpdate(
    input: HTMLVideoElement | HTMLCanvasElement,
  ): HTMLCanvasElement | null {
    if (this.gate.tick() && !this.busy) {
      this.busy = true;
      void this.segmenter
        .maskFor(input)
        .then((mask) => {
          if (mask) this.lastMask = mask;
        })
        .finally(() => {
          this.busy = false;
        });
    }
    return this.lastMask;
  }

  get mask(): HTMLCanvasElement | null {
    return this.lastMask;
  }
}

/**
 * Composite a dimmed background while keeping segmented people bright. The whole
 * frame is dimmed, then the foreground (via mask) is redrawn from the source at
 * full brightness on top. Browser-only.
 */
// Reused scratch canvas so the per-frame composite allocates nothing.
let scratch: HTMLCanvasElement | null = null;

export function drawForegroundBright(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  mask: HTMLCanvasElement | null,
  dim: number,
  w: number,
  h: number,
  mirrored: boolean,
): void {
  if (dim <= 0 || !mask) return;

  // Build the bright foreground on a reused offscreen canvas: source clipped
  // to the person mask.
  const fg = (scratch ??= document.createElement("canvas"));
  fg.width = w;
  fg.height = h;
  const fctx = fg.getContext("2d");
  if (!fctx) return;

  fctx.clearRect(0, 0, w, h);
  fctx.globalCompositeOperation = "source-over";
  fctx.drawImage(mask, 0, 0, w, h);
  fctx.globalCompositeOperation = "source-in";
  fctx.drawImage(source, 0, 0, w, h);

  ctx.save();
  if (mirrored) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(fg, 0, 0, w, h);
  ctx.restore();
}
