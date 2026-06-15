import { describe, it, expect, vi } from "vitest";
import type { Keypoint, KeypointName, Pose } from "../config";
import type { Ball } from "../game/ball";
import {
  drawBall,
  drawCenterLine,
  drawScores,
  drawSkeleton,
  drawVideoFrame,
  type Ctx2D,
} from "./renderer";

/** A mock 2D context: every method is a spy, properties are settable. */
function mockCtx() {
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    drawImage: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    fill: vi.fn(),
    arc: vi.fn(),
    fillText: vi.fn(),
    setLineDash: vi.fn(),
    clearRect: vi.fn(),
    setTransform: vi.fn(),
    // assignable style props
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 0,
    lineCap: "",
    shadowBlur: 0,
    shadowColor: "",
    font: "",
    textAlign: "",
    textBaseline: "",
  };
  return ctx;
}

function kp(name: KeypointName, x: number, y: number, score = 0.9): Keypoint {
  return { name, x, y, score };
}

describe("drawVideoFrame", () => {
  it("draws without flipping when not mirrored", () => {
    const ctx = mockCtx();
    drawVideoFrame(ctx as unknown as Ctx2D, {} as CanvasImageSource, 640, 480, false);
    expect(ctx.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 640, 480);
    expect(ctx.scale).not.toHaveBeenCalled();
  });

  it("flips horizontally when mirrored", () => {
    const ctx = mockCtx();
    drawVideoFrame(ctx as unknown as Ctx2D, {} as CanvasImageSource, 640, 480, true);
    expect(ctx.translate).toHaveBeenCalledWith(640, 0);
    expect(ctx.scale).toHaveBeenCalledWith(-1, 1);
  });
});

describe("drawCenterLine", () => {
  it("draws a dashed vertical line down the middle", () => {
    const ctx = mockCtx();
    drawCenterLine(ctx as unknown as Ctx2D, 800, 600);
    expect(ctx.setLineDash).toHaveBeenCalled();
    expect(ctx.moveTo).toHaveBeenCalledWith(400, 0);
    expect(ctx.lineTo).toHaveBeenCalledWith(400, 600);
  });
});

describe("drawSkeleton", () => {
  const pose: Pose = {
    score: 0.9,
    keypoints: [
      kp("left_shoulder", 0.4, 0.4),
      kp("right_shoulder", 0.6, 0.4),
      kp("left_elbow", 0.3, 0.5, 0.1), // low confidence -> skipped
    ],
  };

  it("draws bones only between confident joints (scaled to canvas)", () => {
    const ctx = mockCtx();
    drawSkeleton(ctx as unknown as Ctx2D, pose, "#fff", 1000, 1000);
    // shoulder-shoulder bone: (0.4,0.4)->(0.6,0.4) scaled by 1000.
    expect(ctx.moveTo).toHaveBeenCalledWith(400, 400);
    expect(ctx.lineTo).toHaveBeenCalledWith(600, 400);
  });

  it("draws joint dots for confident keypoints only", () => {
    const ctx = mockCtx();
    drawSkeleton(ctx as unknown as Ctx2D, pose, "#fff", 1000, 1000);
    // Two confident joints -> two arc() dot calls.
    expect(ctx.arc).toHaveBeenCalledTimes(2);
  });
});

describe("drawBall", () => {
  it("draws an arc at the scaled ball position", () => {
    const ctx = mockCtx();
    const ball: Ball = {
      pos: { x: 0.5, y: 0.5 },
      vel: { x: 0, y: 0 },
      spin: 0,
      radius: 0.02,
    };
    drawBall(ctx as unknown as Ctx2D, ball, 1000, 800);
    expect(ctx.arc).toHaveBeenCalledWith(500, 400, 20, 0, Math.PI * 2);
    expect(ctx.fill).toHaveBeenCalled();
  });
});

describe("drawScores", () => {
  it("renders both scores", () => {
    const ctx = mockCtx();
    drawScores(ctx as unknown as Ctx2D, 3, 5, 1000, 800);
    expect(ctx.fillText).toHaveBeenCalledWith("3", expect.any(Number), expect.any(Number));
    expect(ctx.fillText).toHaveBeenCalledWith("5", expect.any(Number), expect.any(Number));
  });
});
