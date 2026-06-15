import { describe, it, expect } from "vitest";
import type { Keypoint, KeypointName, Pose } from "../config";
import { armsRaised, HoldTimer } from "./gesture";

function kp(name: KeypointName, y: number, score = 0.9): Keypoint {
  return { name, x: 0.5, y, score };
}

function pose(parts: Keypoint[]): Pose {
  return { keypoints: parts, score: 0.9 };
}

describe("armsRaised", () => {
  it("is false for null pose", () => {
    expect(armsRaised(null)).toBe(false);
  });

  it("is true when both wrists are above shoulders", () => {
    const p = pose([
      kp("left_shoulder", 0.5),
      kp("right_shoulder", 0.5),
      kp("left_wrist", 0.2),
      kp("right_wrist", 0.2),
    ]);
    expect(armsRaised(p)).toBe(true);
  });

  it("is false when only one wrist is raised", () => {
    const p = pose([
      kp("left_shoulder", 0.5),
      kp("right_shoulder", 0.5),
      kp("left_wrist", 0.2),
      kp("right_wrist", 0.7), // down
    ]);
    expect(armsRaised(p)).toBe(false);
  });

  it("respects the raise margin", () => {
    const p = pose([
      kp("left_shoulder", 0.5),
      kp("right_shoulder", 0.5),
      kp("left_wrist", 0.49), // barely above, within margin
      kp("right_wrist", 0.49),
    ]);
    expect(armsRaised(p, 0.05)).toBe(false);
  });

  it("is false when a keypoint is low-confidence", () => {
    const p = pose([
      kp("left_shoulder", 0.5),
      kp("right_shoulder", 0.5),
      kp("left_wrist", 0.2, 0.05), // not confident
      kp("right_wrist", 0.2),
    ]);
    expect(armsRaised(p)).toBe(false);
  });
});

describe("HoldTimer", () => {
  it("accumulates time and completes once at the target", () => {
    const t = new HoldTimer(3);
    expect(t.update(true, 1)).toBe(false);
    expect(t.update(true, 1)).toBe(false);
    expect(t.progress).toBeCloseTo(2 / 3, 5);
    expect(t.update(true, 1)).toBe(true); // fires exactly once
    expect(t.update(true, 1)).toBe(false); // already done
    expect(t.isComplete).toBe(true);
  });

  it("resets when the hold breaks", () => {
    const t = new HoldTimer(3);
    t.update(true, 2);
    t.update(false, 1); // broke
    expect(t.progress).toBe(0);
    expect(t.isComplete).toBe(false);
  });

  it("reports whole seconds remaining for a countdown readout", () => {
    const t = new HoldTimer(3);
    expect(t.secondsRemaining).toBe(3);
    t.update(true, 1.2);
    expect(t.secondsRemaining).toBe(2); // ceil(1.8)
  });

  it("clamps progress to 1 and ignores negative dt", () => {
    const t = new HoldTimer(3);
    t.update(true, 10);
    expect(t.progress).toBe(1);
    const t2 = new HoldTimer(3);
    t2.update(true, -5);
    expect(t2.progress).toBe(0);
  });
});
