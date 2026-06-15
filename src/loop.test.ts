import { describe, it, expect } from "vitest";
import { FpsMeter, FrameGate, GameLoop } from "./loop";

describe("FpsMeter", () => {
  it("reports 0 before two samples", () => {
    const m = new FpsMeter();
    expect(m.fps).toBe(0);
    m.sample(0);
    expect(m.fps).toBe(0);
  });

  it("computes ~60fps for 16.67ms frames", () => {
    const m = new FpsMeter(1); // no smoothing: instantaneous
    m.sample(0);
    const fps = m.sample(1000 / 60);
    expect(fps).toBeCloseTo(60, 0);
  });

  it("smooths toward steady state across frames", () => {
    const m = new FpsMeter(0.2);
    let t = 0;
    for (let i = 0; i < 100; i++) {
      t += 1000 / 30; // 30fps stream
      m.sample(t);
    }
    expect(m.fps).toBeGreaterThan(29);
    expect(m.fps).toBeLessThan(31);
  });

  it("ignores zero/negative deltas without NaN", () => {
    const m = new FpsMeter(1);
    m.sample(100);
    const fps = m.sample(100); // same timestamp
    expect(Number.isNaN(fps)).toBe(false);
  });
});

describe("FrameGate", () => {
  it("fires on frame 0 and every Nth frame", () => {
    const gate = new FrameGate(5);
    const results = Array.from({ length: 11 }, () => gate.tick());
    expect(results).toEqual([
      true,
      false,
      false,
      false,
      false,
      true,
      false,
      false,
      false,
      false,
      true,
    ]);
  });

  it("fires every frame when N is 1", () => {
    const gate = new FrameGate(1);
    expect([gate.tick(), gate.tick(), gate.tick()]).toEqual([true, true, true]);
  });
});

describe("GameLoop", () => {
  it("delivers delta time in seconds and tracks fps", () => {
    const deltas: number[] = [];
    // Holder object avoids closure-narrowing of a captured `let`.
    const ctrl: { pending: ((nowMs: number) => void) | null } = {
      pending: null,
    };
    const schedule = (cb: (nowMs: number) => void) => {
      ctrl.pending = cb;
      return 1;
    };
    const loop = new GameLoop((dt) => deltas.push(dt), schedule, () => {});

    loop.start();
    // First frame: delta 0.
    ctrl.pending?.(0);
    // Second frame: 100ms later -> 0.1s.
    ctrl.pending?.(100);
    // Third frame: another 100ms.
    ctrl.pending?.(200);

    expect(deltas[0]).toBe(0);
    expect(deltas[1]).toBeCloseTo(0.1, 5);
    expect(deltas[2]).toBeCloseTo(0.1, 5);
    expect(loop.fpsMeter.fps).toBeGreaterThan(0);
  });

  it("stops delivering frames after stop()", () => {
    const ctrl: { pending: ((nowMs: number) => void) | null } = {
      pending: null,
    };
    let calls = 0;
    const loop = new GameLoop(
      () => calls++,
      (cb) => {
        ctrl.pending = cb;
        return 1;
      },
      () => {},
    );
    loop.start();
    ctrl.pending?.(0);
    expect(calls).toBe(1);
    loop.stop();
    ctrl.pending?.(16);
    expect(calls).toBe(1);
    expect(loop.isRunning).toBe(false);
  });
});
