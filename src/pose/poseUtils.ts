/**
 * Pure helpers for working with poses: keypoint lookup, centroid, confidence.
 * Shared by assignment, gesture detection, collision, and rendering.
 */
import { CONFIG, type Keypoint, type KeypointName, type Pose } from "../config";

/** Find a keypoint by name, or undefined if absent. */
export function getKeypoint(
  pose: Pose,
  name: KeypointName,
): Keypoint | undefined {
  return pose.keypoints.find((k) => k.name === name);
}

/** A keypoint is usable only if present and above the confidence floor. */
export function isConfident(
  kp: Keypoint | undefined,
  minScore = CONFIG.minKeypointScore,
): kp is Keypoint {
  return !!kp && kp.score >= minScore;
}

/**
 * Horizontal centroid of a pose using only confident keypoints. Falls back to
 * the mean of all keypoints if none clear the threshold. Used to decide which
 * half of the court a player occupies.
 */
export function centroidX(pose: Pose): number {
  const confident = pose.keypoints.filter((k) => isConfident(k));
  const pts = confident.length > 0 ? confident : pose.keypoints;
  if (pts.length === 0) return 0.5;
  return pts.reduce((sum, k) => sum + k.x, 0) / pts.length;
}

/** Vertical centroid, used for AI targeting fallbacks and overlays. */
export function centroidY(pose: Pose): number {
  const confident = pose.keypoints.filter((k) => isConfident(k));
  const pts = confident.length > 0 ? confident : pose.keypoints;
  if (pts.length === 0) return 0.5;
  return pts.reduce((sum, k) => sum + k.y, 0) / pts.length;
}
