/**
 * Wraps TensorFlow.js pose-detection (MoveNet MultiPose Lightning) behind a
 * small interface. The model + estimate calls are the only browser/GPU-bound
 * parts; the pixel->normalized conversion and filtering are pure functions so
 * they can be tested without loading a model.
 */
import type { Keypoint, KeypointName, Pose } from "../config";
import { CONFIG } from "../config";

/** Raw keypoint shape returned by @tensorflow-models/pose-detection. */
export interface RawKeypoint {
  x: number;
  y: number;
  score?: number;
  name?: string;
}
export interface RawPose {
  keypoints: RawKeypoint[];
  score?: number;
}

/** The subset of the model API we depend on; injectable for tests. */
export interface PoseEstimator {
  estimatePoses(
    input: HTMLVideoElement | HTMLCanvasElement,
    config?: { flipHorizontal?: boolean },
  ): Promise<RawPose[]>;
}

const VALID_NAMES: ReadonlySet<string> = new Set<KeypointName>([
  "nose",
  "left_eye",
  "right_eye",
  "left_ear",
  "right_ear",
  "left_shoulder",
  "right_shoulder",
  "left_elbow",
  "right_elbow",
  "left_wrist",
  "right_wrist",
  "left_hip",
  "right_hip",
  "left_knee",
  "right_knee",
  "left_ankle",
  "right_ankle",
]);

/**
 * Convert a raw model pose (pixel coordinates) into our normalized Pose.
 * - Divides by frame width/height to get 0..1 coordinates.
 * - Mirrors x when requested (selfie view).
 * - Drops keypoints lacking a recognized name.
 * - Computes a mean score across named keypoints.
 * Pure + tested.
 */
export function normalizePose(
  raw: RawPose,
  frameWidth: number,
  frameHeight: number,
  mirrored: boolean,
): Pose {
  const keypoints: Keypoint[] = [];
  let scoreSum = 0;
  for (const kp of raw.keypoints) {
    if (!kp.name || !VALID_NAMES.has(kp.name)) continue;
    const nx = frameWidth > 0 ? kp.x / frameWidth : 0;
    const ny = frameHeight > 0 ? kp.y / frameHeight : 0;
    const score = kp.score ?? 0;
    keypoints.push({
      name: kp.name as KeypointName,
      x: mirrored ? 1 - nx : nx,
      y: ny,
      score,
    });
    scoreSum += score;
  }
  const meanScore =
    typeof raw.score === "number"
      ? raw.score
      : keypoints.length > 0
        ? scoreSum / keypoints.length
        : 0;
  return { keypoints, score: meanScore };
}

/** Convert + filter a batch of raw poses, discarding very weak detections. */
export function normalizePoses(
  rawPoses: RawPose[],
  frameWidth: number,
  frameHeight: number,
  mirrored: boolean,
  minPoseScore = CONFIG.minKeypointScore,
): Pose[] {
  return rawPoses
    .map((p) => normalizePose(p, frameWidth, frameHeight, mirrored))
    .filter((p) => p.keypoints.length > 0 && p.score >= minPoseScore);
}

/**
 * Stateful detector: owns the model estimator and converts each frame's output
 * to normalized poses. The estimator is injected so unit tests use a fake and
 * production wires the real MoveNet detector (see createMoveNetEstimator).
 */
export class PoseDetector {
  constructor(private readonly estimator: PoseEstimator) {}

  async detect(
    input: HTMLVideoElement | HTMLCanvasElement,
    frameWidth: number,
    frameHeight: number,
    mirrored: boolean,
  ): Promise<Pose[]> {
    // We mirror in normalizePose, so the model itself runs unflipped.
    const raw = await this.estimator.estimatePoses(input, {
      flipHorizontal: false,
    });
    return normalizePoses(raw, frameWidth, frameHeight, mirrored);
  }
}

/**
 * Build the real MoveNet MultiPose estimator. Dynamically imports the heavy
 * TF.js packages so test files never pull them in. Browser-only.
 */
export async function createMoveNetEstimator(): Promise<PoseEstimator> {
  const tf = await import("@tensorflow/tfjs-core");
  await import("@tensorflow/tfjs-backend-webgl");
  const poseDetection = await import("@tensorflow-models/pose-detection");

  await tf.setBackend("webgl");
  await tf.ready();

  const detector = await poseDetection.createDetector(
    poseDetection.SupportedModels.MoveNet,
    {
      modelType: poseDetection.movenet.modelType.MULTIPOSE_LIGHTNING,
      enableTracking: true,
      trackerType: poseDetection.TrackerType.BoundingBox,
    },
  );
  return detector as unknown as PoseEstimator;
}
