/**
 * Ball-vs-body collision.
 *
 * A player's body is modeled as line segments between confident keypoints
 * (arms, shoulders, torso). The ball is a circle. On contact we:
 *  - reflect the ball off the segment normal,
 *  - add a share of the limb's velocity (so a moving arm hits harder),
 *  - convert the limb's tangential motion into spin (curve the return).
 *
 * Everything here is pure and deterministic given its inputs, so reflection
 * angles and spin signs are unit-tested without a camera.
 */
import { CONFIG, type Pose, type Vec2, type KeypointName } from "../config";
import { getKeypoint, isConfident } from "../pose/poseUtils";
import type { Ball } from "./ball";
import * as V from "./vec";

/** A body segment plus the velocity of the limb forming it. */
export interface MovingSegment {
  a: Vec2;
  b: Vec2;
  /** Mean velocity of the two endpoints, court-units/sec. */
  vel: Vec2;
}

/** Pairs of keypoints that form collidable body segments. */
const SEGMENT_PAIRS: [KeypointName, KeypointName][] = [
  ["left_shoulder", "right_shoulder"],
  ["left_shoulder", "left_elbow"],
  ["left_elbow", "left_wrist"],
  ["right_shoulder", "right_elbow"],
  ["right_elbow", "right_wrist"],
  ["left_shoulder", "left_hip"],
  ["right_shoulder", "right_hip"],
  ["left_hip", "right_hip"],
];

/**
 * Build moving segments for a player. When `prevPose` and `dt` are supplied,
 * endpoint velocities are estimated from the previous frame; otherwise velocity
 * is zero (a static body still bounces the ball, just without added power/spin).
 */
export function buildPlayerSegments(
  pose: Pose,
  prevPose?: Pose | null,
  dt = 0,
): MovingSegment[] {
  const segments: MovingSegment[] = [];
  for (const [n1, n2] of SEGMENT_PAIRS) {
    const a = getKeypoint(pose, n1);
    const b = getKeypoint(pose, n2);
    if (!isConfident(a) || !isConfident(b)) continue;

    const va = endpointVelocity(n1, pose, prevPose, dt);
    const vb = endpointVelocity(n2, pose, prevPose, dt);
    segments.push({
      a: { x: a.x, y: a.y },
      b: { x: b.x, y: b.y },
      vel: { x: (va.x + vb.x) / 2, y: (va.y + vb.y) / 2 },
    });
  }
  return segments;
}

function endpointVelocity(
  name: KeypointName,
  pose: Pose,
  prevPose: Pose | null | undefined,
  dt: number,
): Vec2 {
  if (!prevPose || dt <= 0) return { x: 0, y: 0 };
  const cur = getKeypoint(pose, name);
  const prev = getKeypoint(prevPose, name);
  if (!isConfident(cur) || !isConfident(prev)) return { x: 0, y: 0 };
  return { x: (cur.x - prev.x) / dt, y: (cur.y - prev.y) / dt };
}

export interface CollisionResult {
  hit: boolean;
  /** Outward normal of the segment that was struck (for FX). */
  normal?: Vec2;
}

/**
 * Test the ball against all segments and resolve the deepest contact. Mutates
 * the ball (velocity, position, spin) on a hit. Returns whether a hit occurred
 * so the caller can ramp speed / count the rally.
 */
export function resolveCollision(
  ball: Ball,
  segments: MovingSegment[],
): CollisionResult {
  const reach = ball.radius + CONFIG.collision.segmentPadding;

  let best: { seg: MovingSegment; point: Vec2; dist: number } | null = null;
  for (const seg of segments) {
    const { point } = V.closestPointOnSegment(ball.pos, seg.a, seg.b);
    const dist = V.length(V.sub(ball.pos, point));
    if (dist <= reach && (best === null || dist < best.dist)) {
      best = { seg, point, dist };
    }
  }
  if (!best) return { hit: false };

  // Collision normal: from contact point toward the ball center.
  let normal = V.normalize(V.sub(ball.pos, best.point));
  if (normal.x === 0 && normal.y === 0) {
    // Ball center lies exactly on the segment; use the segment perpendicular.
    normal = V.normalize(V.perp(V.sub(best.seg.b, best.seg.a)));
    if (normal.x === 0 && normal.y === 0) normal = { x: 1, y: 0 };
  }

  // Only reflect if moving into the segment.
  const vDotN = V.dot(ball.vel, normal);
  if (vDotN < 0) {
    ball.vel = V.sub(ball.vel, V.scale(normal, 2 * vDotN));
  }

  // Add a share of the limb's velocity along the normal (a swing adds power).
  const limbAlongNormal = Math.max(0, V.dot(best.seg.vel, normal));
  ball.vel = V.add(ball.vel, V.scale(normal, limbAlongNormal * 0.5));

  // Spin from the limb's tangential motion.
  const tangent = V.perp(normal);
  const limbAlongTangent = V.dot(best.seg.vel, tangent);
  ball.spin = limbAlongTangent * CONFIG.ball.spinFromLimb;

  // Enforce a minimum outward speed so the ball never stalls on the body.
  const outward = V.dot(ball.vel, normal);
  if (outward < CONFIG.collision.minBounceSpeed) {
    ball.vel = V.add(
      ball.vel,
      V.scale(normal, CONFIG.collision.minBounceSpeed - outward),
    );
  }

  // Push the ball out of penetration.
  ball.pos = V.add(best.point, V.scale(normal, reach));

  return { hit: true, normal };
}
