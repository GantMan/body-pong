/**
 * AI opponent for one-player mode.
 *
 * A classic vertical paddle that tracks the ball's y with a capped speed, a
 * short reaction delay, and a small random aim error so it is beatable. It only
 * actively chases while the ball is heading toward it; otherwise it eases back
 * to center. Exposes itself as a MovingSegment so the same collision code that
 * handles bodies handles the AI paddle.
 *
 * Randomness and the clock are injected, keeping behavior deterministic in
 * tests (convergence, speed cap, etc.).
 */
import { CONFIG, type Side } from "../config";
import type { MovingSegment } from "./collision";

export interface AiConfig {
  side: Side;
  maxSpeed: number;
  reactionDelay: number;
  errorBand: number;
  paddleHalfHeight: number;
  paddleX: number;
}

export function defaultAiConfig(side: Side): AiConfig {
  const c = CONFIG.ai;
  return {
    side,
    maxSpeed: c.maxSpeed,
    reactionDelay: c.reactionDelay,
    errorBand: c.errorBand,
    paddleHalfHeight: c.paddleHalfHeight,
    paddleX: side === "right" ? c.paddleX : 1 - c.paddleX,
  };
}

export class AiPaddle {
  /** Center y of the paddle (court units). */
  y = 0.5;
  private prevY = 0.5;
  private targetY = 0.5;
  private sinceRefresh = 0;
  private lastVel = 0;

  constructor(
    private readonly cfg: AiConfig,
    private readonly rng: () => number = Math.random,
  ) {}

  /**
   * Advance the paddle one frame.
   * @param ballY   current ball y
   * @param ballVx  ball horizontal velocity (sign tells us if it's incoming)
   * @param dt      seconds elapsed
   */
  update(ballY: number, ballVx: number, dt: number): void {
    if (dt <= 0) return;
    this.prevY = this.y;

    const incoming =
      this.cfg.side === "right" ? ballVx > 0 : ballVx < 0;

    // Refresh the aim target only every reactionDelay seconds (latency), and
    // bake in a fresh random error each time so the AI misjudges slightly.
    this.sinceRefresh += dt;
    if (this.sinceRefresh >= this.cfg.reactionDelay) {
      this.sinceRefresh = 0;
      const error = (this.rng() * 2 - 1) * this.cfg.errorBand;
      this.targetY = incoming ? ballY + error : 0.5;
    }

    // Move toward target, capped by maxSpeed.
    const maxStep = this.cfg.maxSpeed * dt;
    const delta = this.targetY - this.y;
    const step = Math.max(-maxStep, Math.min(maxStep, delta));
    this.y += step;

    // Keep the paddle fully on-court.
    const h = this.cfg.paddleHalfHeight;
    this.y = Math.max(h, Math.min(1 - h, this.y));

    this.lastVel = (this.y - this.prevY) / dt;
  }

  /** The paddle as a vertical moving segment for collision. */
  toSegment(): MovingSegment {
    const x = this.cfg.paddleX;
    const h = this.cfg.paddleHalfHeight;
    return {
      a: { x, y: this.y - h },
      b: { x, y: this.y + h },
      vel: { x: 0, y: this.lastVel },
    };
  }

  reset(): void {
    this.y = 0.5;
    this.prevY = 0.5;
    this.targetY = 0.5;
    this.sinceRefresh = 0;
    this.lastVel = 0;
  }
}
