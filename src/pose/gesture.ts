/**
 * Start gesture: both wrists raised above the shoulders, held for N seconds.
 *
 * Remember the coordinate convention: y increases downward (0 = top), so a
 * raised wrist has a SMALLER y than the shoulder. Detection is pure; the hold
 * timer accumulates elapsed time while the gesture is held and resets the
 * moment it breaks. Both are unit-tested.
 */
import { CONFIG, type Pose } from "../config";
import { getKeypoint, isConfident } from "./poseUtils";

/**
 * True when both wrists are confidently above their shoulders by at least
 * `raiseMargin`. A missing/low-confidence wrist or shoulder counts as not
 * raised (we never start on uncertain data).
 */
export function armsRaised(
  pose: Pose | null,
  margin: number = CONFIG.gesture.raiseMargin,
): boolean {
  if (!pose) return false;
  const ls = getKeypoint(pose, "left_shoulder");
  const rs = getKeypoint(pose, "right_shoulder");
  const lw = getKeypoint(pose, "left_wrist");
  const rw = getKeypoint(pose, "right_wrist");
  if (![ls, rs, lw, rw].every((k) => isConfident(k))) return false;
  const leftUp = lw!.y < ls!.y - margin;
  const rightUp = rw!.y < rs!.y - margin;
  return leftUp && rightUp;
}

/**
 * Accumulates time while a boolean condition holds; reports progress toward a
 * target duration and whether it has completed. Resetting on a broken hold is
 * what makes the "hold for 3 seconds" rule feel right.
 */
export class HoldTimer {
  private elapsed = 0;
  private done = false;

  constructor(
    private readonly targetSeconds: number = CONFIG.gesture.holdSeconds,
  ) {}

  /**
   * Advance by `dt` seconds given whether the condition is currently held.
   * Returns true on the frame the hold first completes.
   */
  update(held: boolean, dt: number): boolean {
    if (!held) {
      this.elapsed = 0;
      this.done = false;
      return false;
    }
    const wasDone = this.done;
    this.elapsed = Math.min(this.elapsed + Math.max(0, dt), this.targetSeconds);
    this.done = this.elapsed >= this.targetSeconds;
    return this.done && !wasDone;
  }

  /** Progress 0..1 toward the target hold. */
  get progress(): number {
    return this.targetSeconds === 0 ? 1 : this.elapsed / this.targetSeconds;
  }

  /** Whole seconds remaining (for a 3..2..1 readout). */
  get secondsRemaining(): number {
    return Math.max(0, Math.ceil(this.targetSeconds - this.elapsed));
  }

  get isComplete(): boolean {
    return this.done;
  }

  reset(): void {
    this.elapsed = 0;
    this.done = false;
  }
}
