import { describe, it, expect } from "vitest";
import type { Keypoint, KeypointName, Pose } from "../config";
import type { Ball } from "./ball";
import {
  buildPlayerSegments,
  resolveCollision,
  type MovingSegment,
} from "./collision";

function kp(name: KeypointName, x: number, y: number, score = 0.9): Keypoint {
  return { name, x, y, score };
}

function ballAt(x: number, y: number, vx: number, vy: number): Ball {
  return { pos: { x, y }, vel: { x: vx, y: vy }, spin: 0, radius: 0.02 };
}

describe("buildPlayerSegments", () => {
  it("builds segments only from confident keypoint pairs", () => {
    const pose: Pose = {
      score: 0.9,
      keypoints: [
        kp("left_shoulder", 0.4, 0.4),
        kp("right_shoulder", 0.6, 0.4),
        kp("left_elbow", 0.35, 0.5, 0.1), // low confidence -> drops its segments
      ],
    };
    const segs = buildPlayerSegments(pose);
    // Only shoulder-shoulder qualifies.
    expect(segs).toHaveLength(1);
    expect(segs[0].vel).toEqual({ x: 0, y: 0 });
  });

  it("estimates limb velocity from the previous pose", () => {
    const prev: Pose = {
      score: 0.9,
      keypoints: [kp("left_shoulder", 0.4, 0.4), kp("right_shoulder", 0.6, 0.4)],
    };
    const cur: Pose = {
      score: 0.9,
      keypoints: [kp("left_shoulder", 0.5, 0.4), kp("right_shoulder", 0.7, 0.4)],
    };
    const segs = buildPlayerSegments(cur, prev, 0.1);
    // Each endpoint moved +0.1 in x over 0.1s -> vx = 1.0.
    expect(segs[0].vel.x).toBeCloseTo(1, 5);
    expect(segs[0].vel.y).toBeCloseTo(0, 5);
  });
});

describe("resolveCollision", () => {
  it("reports no hit when far away", () => {
    const ball = ballAt(0.5, 0.5, -0.5, 0);
    const seg: MovingSegment = {
      a: { x: 0.1, y: 0.1 },
      b: { x: 0.1, y: 0.9 },
      vel: { x: 0, y: 0 },
    };
    expect(resolveCollision(ball, [seg]).hit).toBe(false);
  });

  it("reflects a left-moving ball off a vertical segment", () => {
    // Vertical wall at x=0.1; ball just right of it moving left.
    const ball = ballAt(0.115, 0.5, -0.5, 0);
    const seg: MovingSegment = {
      a: { x: 0.1, y: 0.2 },
      b: { x: 0.1, y: 0.8 },
      vel: { x: 0, y: 0 },
    };
    const res = resolveCollision(ball, [seg]);
    expect(res.hit).toBe(true);
    expect(ball.vel.x).toBeGreaterThan(0); // now moving right
  });

  it("does not reverse a ball already moving away", () => {
    const ball = ballAt(0.115, 0.5, 0.5, 0); // moving right, away from wall
    const seg: MovingSegment = {
      a: { x: 0.1, y: 0.2 },
      b: { x: 0.1, y: 0.8 },
      vel: { x: 0, y: 0 },
    };
    resolveCollision(ball, [seg]);
    expect(ball.vel.x).toBeGreaterThan(0); // stays moving right
  });

  it("imparts spin from a limb moving tangentially", () => {
    // Wall vertical; limb sliding in +y. Normal points +x (toward ball).
    const ball = ballAt(0.115, 0.5, -0.5, 0);
    const seg: MovingSegment = {
      a: { x: 0.1, y: 0.2 },
      b: { x: 0.1, y: 0.8 },
      vel: { x: 0, y: 1 }, // limb sweeping downward
    };
    const res = resolveCollision(ball, [seg]);
    expect(res.hit).toBe(true);
    expect(ball.spin).not.toBe(0);
  });

  it("pushes the ball out of penetration", () => {
    const ball = ballAt(0.105, 0.5, -0.5, 0); // penetrating the wall
    const seg: MovingSegment = {
      a: { x: 0.1, y: 0.2 },
      b: { x: 0.1, y: 0.8 },
      vel: { x: 0, y: 0 },
    };
    resolveCollision(ball, [seg]);
    expect(ball.pos.x).toBeGreaterThan(0.1 + ball.radius);
  });

  it("guarantees a minimum outward speed", () => {
    const ball = ballAt(0.115, 0.5, -0.01, 0); // barely moving
    const seg: MovingSegment = {
      a: { x: 0.1, y: 0.2 },
      b: { x: 0.1, y: 0.8 },
      vel: { x: 0, y: 0 },
    };
    resolveCollision(ball, [seg]);
    expect(ball.vel.x).toBeGreaterThanOrEqual(0.34);
  });
});
