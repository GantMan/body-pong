/**
 * Assigns detected poses to court sides.
 *
 * Two-player: the leftmost-centroid pose defends the left, the rightmost the
 * right. One-player: the single pose is assigned to its chosen side. Pure and
 * fully unit-tested so the gameplay layer can trust the mapping.
 */
import type { Pose, Side } from "../config";
import { centroidX } from "./poseUtils";

export interface SideAssignment {
  left: Pose | null;
  right: Pose | null;
}

/**
 * Pick the two strongest poses and place them by horizontal position. Extra
 * detections (>2) are ignored, ranked by mean score then proximity to a side.
 */
export function assignTwoPlayers(poses: Pose[]): SideAssignment {
  if (poses.length === 0) return { left: null, right: null };
  if (poses.length === 1) {
    const only = poses[0];
    return centroidX(only) < 0.5
      ? { left: only, right: null }
      : { left: null, right: only };
  }

  // Keep the two highest-confidence poses, then order them left/right.
  const top = [...poses].sort((a, b) => b.score - a.score).slice(0, 2);
  const [a, b] = top;
  return centroidX(a) <= centroidX(b)
    ? { left: a, right: b }
    : { left: b, right: a };
}

/**
 * One-player: assign the best pose to the player's chosen side, leaving the
 * opposite side for the AI.
 */
export function assignOnePlayer(
  poses: Pose[],
  playerSide: Side,
): SideAssignment {
  if (poses.length === 0) return { left: null, right: null };
  const best = [...poses].sort((a, b) => b.score - a.score)[0];
  return playerSide === "left"
    ? { left: best, right: null }
    : { left: null, right: best };
}

/**
 * For the positioning screen: report how many distinct people are detected on
 * each side, so the UI can guide players to spread out.
 */
export function countBySide(poses: Pose[]): { left: number; right: number } {
  let left = 0;
  let right = 0;
  for (const p of poses) {
    if (centroidX(p) < 0.5) left += 1;
    else right += 1;
  }
  return { left, right };
}
