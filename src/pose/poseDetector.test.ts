import { describe, it, expect, vi } from "vitest";
import {
  PoseDetector,
  normalizePose,
  normalizePoses,
  type PoseEstimator,
  type RawPose,
} from "./poseDetector";

const rawPose: RawPose = {
  score: 0.8,
  keypoints: [
    { x: 320, y: 180, score: 0.9, name: "nose" },
    { x: 640, y: 360, score: 0.7, name: "left_shoulder" },
    { x: 100, y: 100, score: 0.5, name: "bogus_joint" }, // dropped
  ],
};

describe("normalizePose", () => {
  it("converts pixels to 0..1 coordinates", () => {
    const p = normalizePose(rawPose, 1280, 720, false);
    const nose = p.keypoints.find((k) => k.name === "nose")!;
    expect(nose.x).toBeCloseTo(0.25, 5);
    expect(nose.y).toBeCloseTo(0.25, 5);
  });

  it("drops unrecognized keypoint names", () => {
    const p = normalizePose(rawPose, 1280, 720, false);
    expect(p.keypoints.map((k) => k.name)).toEqual(["nose", "left_shoulder"]);
  });

  it("mirrors x when mirrored=true", () => {
    const p = normalizePose(rawPose, 1280, 720, true);
    const nose = p.keypoints.find((k) => k.name === "nose")!;
    expect(nose.x).toBeCloseTo(0.75, 5); // 1 - 0.25
    expect(nose.y).toBeCloseTo(0.25, 5); // y unchanged
  });

  it("uses provided pose score when present", () => {
    const p = normalizePose(rawPose, 1280, 720, false);
    expect(p.score).toBeCloseTo(0.8, 5);
  });

  it("averages keypoint scores when pose score missing", () => {
    const noScore: RawPose = {
      keypoints: [
        { x: 0, y: 0, score: 0.6, name: "nose" },
        { x: 0, y: 0, score: 0.4, name: "left_wrist" },
      ],
    };
    const p = normalizePose(noScore, 100, 100, false);
    expect(p.score).toBeCloseTo(0.5, 5);
  });

  it("guards against zero frame dimensions", () => {
    const p = normalizePose(rawPose, 0, 0, false);
    expect(p.keypoints.every((k) => k.x === 0 && k.y === 0)).toBe(true);
  });
});

describe("normalizePoses", () => {
  it("filters out poses below the score floor", () => {
    const weak: RawPose = {
      score: 0.05,
      keypoints: [{ x: 1, y: 1, score: 0.05, name: "nose" }],
    };
    const result = normalizePoses([rawPose, weak], 1280, 720, false, 0.3);
    expect(result).toHaveLength(1);
    expect(result[0].score).toBeCloseTo(0.8, 5);
  });

  it("filters out poses with no recognized keypoints", () => {
    const garbage: RawPose = {
      score: 0.9,
      keypoints: [{ x: 1, y: 1, score: 0.9, name: "nope" }],
    };
    expect(normalizePoses([garbage], 100, 100, false)).toHaveLength(0);
  });
});

describe("PoseDetector", () => {
  it("runs the estimator unflipped and returns normalized poses", async () => {
    const estimatePoses = vi.fn(async () => [rawPose]);
    const estimator: PoseEstimator = { estimatePoses };
    const detector = new PoseDetector(estimator);

    const input = {} as HTMLVideoElement;
    const poses = await detector.detect(input, 1280, 720, true);

    expect(estimatePoses).toHaveBeenCalledWith(input, {
      flipHorizontal: false,
    });
    expect(poses).toHaveLength(1);
    const nose = poses[0].keypoints.find((k) => k.name === "nose")!;
    expect(nose.x).toBeCloseTo(0.75, 5); // mirrored
  });
});
