/**
 * Canvas renderer.
 *
 * Everything the game shows is composited here in normalized (0..1) space then
 * scaled to the canvas. Draw helpers are exported as small functions so tests
 * can drive them with a mocked 2D context and assert the right calls happen
 * (drawImage for the video, arc for the ball, etc.).
 *
 * Mirror handling: keypoints/ball are already in mirrored coordinates (see
 * normalizePose), so only the raw video pixels are flipped when mirroring.
 */
import { CONFIG, type KeypointName, type Pose } from "../config";
import { getKeypoint, isConfident } from "../pose/poseUtils";
import type { Ball } from "../game/ball";
import { drawForegroundBright } from "../segmentation/segmenter";

/** Bones drawn for the skeleton (superset of collidable segments). */
const BONES: [KeypointName, KeypointName][] = [
  ["left_shoulder", "right_shoulder"],
  ["left_shoulder", "left_elbow"],
  ["left_elbow", "left_wrist"],
  ["right_shoulder", "right_elbow"],
  ["right_elbow", "right_wrist"],
  ["left_shoulder", "left_hip"],
  ["right_shoulder", "right_hip"],
  ["left_hip", "right_hip"],
  ["left_hip", "left_knee"],
  ["left_knee", "left_ankle"],
  ["right_hip", "right_knee"],
  ["right_knee", "right_ankle"],
];

/** A minimal 2D context surface — lets tests pass a mock. */
export type Ctx2D = CanvasRenderingContext2D;

/** Draw the camera frame, flipping horizontally when mirrored. */
export function drawVideoFrame(
  ctx: Ctx2D,
  source: CanvasImageSource,
  w: number,
  h: number,
  mirrored: boolean,
): void {
  ctx.save();
  if (mirrored) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, 0, 0, w, h);
  ctx.restore();
}

/** Dim the whole frame by `amount` (0..1) to make overlays pop. */
export function drawDim(ctx: Ctx2D, w: number, h: number, amount: number): void {
  if (amount <= 0) return;
  ctx.save();
  ctx.fillStyle = `rgba(5, 1, 15, ${Math.min(1, amount)})`;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Dashed neon center line dividing the two halves of the court. */
export function drawCenterLine(ctx: Ctx2D, w: number, h: number): void {
  ctx.save();
  ctx.strokeStyle = CONFIG.colors.centerLine;
  ctx.lineWidth = Math.max(2, w * 0.004);
  ctx.setLineDash([h * 0.03, h * 0.025]);
  ctx.shadowBlur = 16;
  ctx.shadowColor = CONFIG.colors.centerLine;
  ctx.beginPath();
  ctx.moveTo(w / 2, 0);
  ctx.lineTo(w / 2, h);
  ctx.stroke();
  ctx.restore();
}

/** Draw one player's glowing skeleton in their side color. */
export function drawSkeleton(
  ctx: Ctx2D,
  pose: Pose,
  color: string,
  w: number,
  h: number,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(3, w * 0.008);
  ctx.lineCap = "round";
  ctx.shadowBlur = 18;
  ctx.shadowColor = color;

  for (const [n1, n2] of BONES) {
    const a = getKeypoint(pose, n1);
    const b = getKeypoint(pose, n2);
    if (!isConfident(a) || !isConfident(b)) continue;
    ctx.beginPath();
    ctx.moveTo(a.x * w, a.y * h);
    ctx.lineTo(b.x * w, b.y * h);
    ctx.stroke();
  }

  // Joints as dots.
  const r = Math.max(3, w * 0.006);
  for (const kp of pose.keypoints) {
    if (!isConfident(kp)) continue;
    ctx.beginPath();
    ctx.arc(kp.x * w, kp.y * h, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Draw the AI paddle as a glowing capsule. */
export function drawPaddle(
  ctx: Ctx2D,
  x: number,
  y: number,
  halfHeight: number,
  color: string,
  w: number,
  h: number,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(8, w * 0.018);
  ctx.shadowBlur = 20;
  ctx.shadowColor = color;
  ctx.beginPath();
  ctx.moveTo(x * w, (y - halfHeight) * h);
  ctx.lineTo(x * w, (y + halfHeight) * h);
  ctx.stroke();
  ctx.restore();
}

/** Draw the ball with a bright neon glow. */
export function drawBall(ctx: Ctx2D, ball: Ball, w: number, h: number): void {
  ctx.save();
  ctx.fillStyle = CONFIG.colors.ball;
  ctx.shadowBlur = 28;
  ctx.shadowColor = CONFIG.colors.ball;
  ctx.beginPath();
  // Scale radius by width so the ball stays round-ish on wide canvases.
  ctx.arc(ball.pos.x * w, ball.pos.y * h, ball.radius * w, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Draw the two scores top-center, color-coded by side. */
export function drawScores(
  ctx: Ctx2D,
  left: number,
  right: number,
  w: number,
  h: number,
): void {
  ctx.save();
  ctx.font = `${Math.round(h * 0.12)}px "Press Start 2P", monospace`;
  ctx.textBaseline = "top";
  ctx.shadowBlur = 14;

  ctx.fillStyle = CONFIG.colors.leftPlayer;
  ctx.shadowColor = CONFIG.colors.leftPlayer;
  ctx.textAlign = "right";
  ctx.fillText(String(left), w * 0.42, h * 0.04);

  ctx.fillStyle = CONFIG.colors.rightPlayer;
  ctx.shadowColor = CONFIG.colors.rightPlayer;
  ctx.textAlign = "left";
  ctx.fillText(String(right), w * 0.58, h * 0.04);
  ctx.restore();
}

/** Data the renderer needs for one frame. */
export interface Scene {
  source: CanvasImageSource | null;
  mirrored: boolean;
  dim: number;
  leftPose: Pose | null;
  rightPose: Pose | null;
  ball: Ball | null;
  aiPaddle: { x: number; y: number; halfHeight: number; side: "left" | "right" } | null;
  scoreLeft: number;
  scoreRight: number;
  /** When true, draw the dividing line + scores (gameplay chrome). */
  showCourt: boolean;
  /** Optional segmentation mask: when present, people stay bright under dim. */
  mask?: HTMLCanvasElement | null;
}

/**
 * Owns the canvas + 2D context, keeps the backing store sized to the display,
 * and composites a Scene each frame.
 */
export class Renderer {
  readonly ctx: Ctx2D;
  width = 0;
  height = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas context unavailable");
    this.ctx = ctx;
    this.resize();
  }

  /** Match the backing store to the element's displayed size (DPR-aware). */
  resize(): void {
    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, Math.round(rect.width));
    this.height = Math.max(1, Math.round(rect.height));
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  render(scene: Scene): void {
    const { ctx, width: w, height: h } = this;
    ctx.clearRect(0, 0, w, h);

    if (scene.source) {
      drawVideoFrame(ctx, scene.source, w, h, scene.mirrored);
    } else {
      ctx.save();
      ctx.fillStyle = CONFIG.colors.bg;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    drawDim(ctx, w, h, scene.dim);

    // Keep segmented people bright on top of the dim (no-op without a mask).
    if (scene.source && scene.mask) {
      drawForegroundBright(
        ctx,
        scene.source,
        scene.mask,
        scene.dim,
        w,
        h,
        scene.mirrored,
      );
    }

    if (scene.showCourt) drawCenterLine(ctx, w, h);

    if (scene.leftPose)
      drawSkeleton(ctx, scene.leftPose, CONFIG.colors.leftPlayer, w, h);
    if (scene.rightPose)
      drawSkeleton(ctx, scene.rightPose, CONFIG.colors.rightPlayer, w, h);

    if (scene.aiPaddle) {
      const color =
        scene.aiPaddle.side === "left"
          ? CONFIG.colors.leftPlayer
          : CONFIG.colors.rightPlayer;
      drawPaddle(
        ctx,
        scene.aiPaddle.x,
        scene.aiPaddle.y,
        scene.aiPaddle.halfHeight,
        color,
        w,
        h,
      );
    }

    if (scene.ball) drawBall(ctx, scene.ball, w, h);
    if (scene.showCourt)
      drawScores(ctx, scene.scoreLeft, scene.scoreRight, w, h);
  }
}
