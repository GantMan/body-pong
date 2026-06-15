/**
 * Scoring rules: who scores when the ball leaves the court, and serve setup.
 * Pure functions over the ball position so they are trivially testable and
 * shared by both game modes.
 */
import type { Side } from "../config";
import { createBall, type Ball } from "./ball";

/**
 * Determine whether the ball has left the court past a side edge, and who
 * scored. The ball exits left -> the RIGHT player scores, and vice versa.
 * Returns null while the ball is still in play.
 */
export function checkScore(ball: Ball): Side | null {
  if (ball.pos.x + ball.radius < 0) return "right";
  if (ball.pos.x - ball.radius > 1) return "left";
  return null;
}

/**
 * Build the serve for the next point. `direction` is +1 (toward right) or -1
 * (toward left); typically set toward the player who was just scored on.
 */
export function serve(direction: 1 | -1): Ball {
  return createBall(direction);
}
