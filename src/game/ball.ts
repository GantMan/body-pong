/**
 * Ball physics in normalized court space (0..1 on both axes).
 *
 * Responsibilities:
 *  - integrate position from velocity each frame
 *  - apply spin as a Magnus-like sideways curve that decays over time
 *  - bounce off the top/bottom walls
 *  - clamp speed to a sane ceiling
 *
 * Scoring (ball crossing left/right edges) lives in rules.ts; the ball itself
 * only knows the court box. All functions are pure-ish (mutate the passed Ball)
 * and deterministic for testing.
 */
import { CONFIG, type Vec2 } from "../config";
import * as V from "./vec";

export interface Ball {
  pos: Vec2;
  vel: Vec2;
  /** Signed spin; positive curves one way, negative the other. */
  spin: number;
  radius: number;
}

/** Create a ball at center, serving toward `direction` (-1 left, +1 right). */
export function createBall(
  direction: 1 | -1,
  speed: number = CONFIG.ball.startSpeed,
): Ball {
  return {
    pos: { x: 0.5, y: 0.5 },
    vel: { x: direction * speed, y: 0 },
    spin: 0,
    radius: CONFIG.ball.radius,
  };
}

/** Current scalar speed of the ball. */
export function speed(ball: Ball): number {
  return V.length(ball.vel);
}

/** Clamp the ball's speed to the configured maximum, preserving direction. */
export function clampSpeed(ball: Ball, max: number = CONFIG.ball.maxSpeed): void {
  const s = V.length(ball.vel);
  if (s > max) {
    ball.vel = V.scale(V.normalize(ball.vel), max);
  }
}

/** Increase speed by one ramp step (called on every successful body hit). */
export function rampSpeed(
  ball: Ball,
  step: number = CONFIG.ball.speedRampPerHit,
): void {
  const dir = V.normalize(ball.vel);
  const s = Math.min(V.length(ball.vel) + step, CONFIG.ball.maxSpeed);
  ball.vel = V.scale(dir, s);
}

/**
 * Advance the ball by `dt` seconds. Returns the post-step ball (also mutated).
 * Handles spin curve, integration, wall bounces, and speed clamp.
 */
export function stepBall(ball: Ball, dt: number): Ball {
  if (dt <= 0) return ball;

  // Spin curves the path: accelerate perpendicular to current velocity.
  if (ball.spin !== 0 && V.length(ball.vel) > 0) {
    const dir = V.normalize(ball.vel);
    const sideways = V.perp(dir);
    ball.vel = V.add(
      ball.vel,
      V.scale(sideways, ball.spin * CONFIG.ball.spinCurve * dt),
    );
    // Decay spin toward zero so curves are transient.
    const decay = CONFIG.ball.spinDecayPerSecond * dt;
    if (Math.abs(ball.spin) <= decay) ball.spin = 0;
    else ball.spin -= Math.sign(ball.spin) * decay;
  }

  // Integrate position.
  ball.pos = V.add(ball.pos, V.scale(ball.vel, dt));

  // Bounce off top/bottom walls, keeping the ball inside the court.
  const r = ball.radius;
  if (ball.pos.y - r < 0) {
    ball.pos.y = r;
    ball.vel.y = Math.abs(ball.vel.y);
  } else if (ball.pos.y + r > 1) {
    ball.pos.y = 1 - r;
    ball.vel.y = -Math.abs(ball.vel.y);
  }

  clampSpeed(ball);
  return ball;
}
