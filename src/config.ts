/**
 * Central tunables and shared types for Body Pong.
 * Keeping gameplay constants in one place makes balancing easy and lets
 * tests import the exact same numbers the game runs with.
 */

/** A normalized 2D point. Game logic works in a virtual 0..1 space so it is
 * resolution-independent; the renderer scales to the actual canvas size. */
export interface Vec2 {
  x: number;
  y: number;
}

/** Which side of the court a player defends. */
export type Side = "left" | "right";

/** Game modes. */
export type Mode = "one-player" | "two-player";

/** High-level game phases (state machine). */
export type Phase =
  | "MENU"
  | "POSITIONING"
  | "COUNTDOWN"
  | "PLAYING"
  | "SCORED"
  | "GAMEOVER";

/** Keypoint names we rely on (subset of MoveNet's 17). */
export type KeypointName =
  | "nose"
  | "left_eye"
  | "right_eye"
  | "left_ear"
  | "right_ear"
  | "left_shoulder"
  | "right_shoulder"
  | "left_elbow"
  | "right_elbow"
  | "left_wrist"
  | "right_wrist"
  | "left_hip"
  | "right_hip"
  | "left_knee"
  | "right_knee"
  | "left_ankle"
  | "right_ankle";

/** A single detected keypoint in normalized (0..1) coordinates. */
export interface Keypoint {
  name: KeypointName;
  x: number;
  y: number;
  /** Detector confidence 0..1. */
  score: number;
}

/** A detected person: keypoints keyed by name for fast lookup. */
export interface Pose {
  keypoints: Keypoint[];
  /** Mean keypoint score, used to rank/filter detections. */
  score: number;
}

export const CONFIG = {
  /** Minimum keypoint confidence to treat a joint as usable. */
  minKeypointScore: 0.3,

  /** Ball. All values in normalized court units (0..1). */
  ball: {
    radius: 0.022,
    /** Initial horizontal speed in court-units per second. */
    startSpeed: 0.45,
    /** Speed added on every successful body hit. */
    speedRampPerHit: 0.035,
    /** Hard ceiling so the ball stays catchable. */
    maxSpeed: 1.4,
    /** Sideways acceleration applied per unit of spin (Magnus-like). */
    spinCurve: 0.9,
    /** Spin decays toward zero so curves are transient. */
    spinDecayPerSecond: 0.6,
    /** Fraction of a limb's tangential velocity converted into spin. */
    spinFromLimb: 0.5,
  },

  /** Collision. */
  collision: {
    /** Extra padding added to segment thickness for forgiving hits. */
    segmentPadding: 0.012,
    /** Minimum outward speed after a bounce, so the ball never stalls. */
    minBounceSpeed: 0.35,
  },

  /** Gesture detection. */
  gesture: {
    /** Seconds both wrists must stay raised to trigger the start. */
    holdSeconds: 3,
    /** Wrist must be at least this far (court units) above the shoulder. */
    raiseMargin: 0.03,
  },

  /** AI opponent (one-player mode). */
  ai: {
    /** Max paddle travel in court-units per second. */
    maxSpeed: 0.9,
    /** Seconds of latency before the AI reacts to the ball's position. */
    reactionDelay: 0.18,
    /** Random aim error band (court units) so the AI is beatable. */
    errorBand: 0.06,
    /** Vertical half-height of the AI paddle. */
    paddleHalfHeight: 0.11,
    /** Horizontal position of the AI paddle (right side by default). */
    paddleX: 0.97,
  },

  /** Scoring. */
  rules: {
    /** Points needed to win. */
    pointsToWin: 7,
  },

  /** Performance. */
  perf: {
    /** Frame rate below which segmentation effects auto-disable. */
    fpsFloor: 24,
    /** Run segmentation at most once every N rendered frames. */
    segmentEveryNFrames: 5,
  },

  /** Retro palette. */
  colors: {
    bg: "#05010f",
    neonCyan: "#33fff5",
    neonPink: "#ff2e88",
    neonYellow: "#ffe14d",
    leftPlayer: "#33fff5",
    rightPlayer: "#ff2e88",
    ball: "#ffe14d",
    centerLine: "#5b6cff",
  },
} as const;
