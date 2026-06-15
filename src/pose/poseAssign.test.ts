import { describe, it, expect } from "vitest";
import type { Keypoint, Pose } from "../config";
import {
  assignOnePlayer,
  assignTwoPlayers,
  countBySide,
} from "./poseAssign";

/** Build a single-keypoint pose centered at x (nose) for assignment tests. */
function poseAt(x: number, score = 0.9): Pose {
  const kp: Keypoint = { name: "nose", x, y: 0.5, score };
  return { keypoints: [kp], score };
}

describe("assignTwoPlayers", () => {
  it("returns empty when no poses", () => {
    expect(assignTwoPlayers([])).toEqual({ left: null, right: null });
  });

  it("places a lone left-side pose on the left", () => {
    const p = poseAt(0.25);
    expect(assignTwoPlayers([p])).toEqual({ left: p, right: null });
  });

  it("places a lone right-side pose on the right", () => {
    const p = poseAt(0.75);
    expect(assignTwoPlayers([p])).toEqual({ left: null, right: p });
  });

  it("orders two poses left/right by centroid", () => {
    const a = poseAt(0.7);
    const b = poseAt(0.2);
    const res = assignTwoPlayers([a, b]);
    expect(res.left).toBe(b);
    expect(res.right).toBe(a);
  });

  it("keeps the two strongest when more than two detected", () => {
    const strongLeft = poseAt(0.2, 0.95);
    const strongRight = poseAt(0.8, 0.9);
    const weakMiddle = poseAt(0.5, 0.4);
    const res = assignTwoPlayers([weakMiddle, strongRight, strongLeft]);
    expect(res.left).toBe(strongLeft);
    expect(res.right).toBe(strongRight);
  });
});

describe("assignOnePlayer", () => {
  it("assigns best pose to chosen left side", () => {
    const best = poseAt(0.6, 0.9);
    const weak = poseAt(0.1, 0.3);
    const res = assignOnePlayer([weak, best], "left");
    expect(res.left).toBe(best);
    expect(res.right).toBeNull();
  });

  it("assigns best pose to chosen right side", () => {
    const best = poseAt(0.4, 0.9);
    const res = assignOnePlayer([best], "right");
    expect(res.right).toBe(best);
    expect(res.left).toBeNull();
  });
});

describe("countBySide", () => {
  it("counts poses on each half", () => {
    const res = countBySide([poseAt(0.1), poseAt(0.3), poseAt(0.9)]);
    expect(res).toEqual({ left: 2, right: 1 });
  });
});
