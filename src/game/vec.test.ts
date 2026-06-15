import { describe, it, expect } from "vitest";
import * as V from "./vec";

describe("vector helpers", () => {
  it("adds, subtracts, scales", () => {
    expect(V.add({ x: 1, y: 2 }, { x: 3, y: 4 })).toEqual({ x: 4, y: 6 });
    expect(V.sub({ x: 3, y: 4 }, { x: 1, y: 2 })).toEqual({ x: 2, y: 2 });
    expect(V.scale({ x: 2, y: 3 }, 2)).toEqual({ x: 4, y: 6 });
  });

  it("computes dot and length", () => {
    expect(V.dot({ x: 1, y: 0 }, { x: 0, y: 1 })).toBe(0);
    expect(V.length({ x: 3, y: 4 })).toBe(5);
  });

  it("normalizes, and returns zero for zero vector", () => {
    expect(V.normalize({ x: 0, y: 5 })).toEqual({ x: 0, y: 1 });
    expect(V.normalize({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
  });

  it("perp rotates 90 degrees", () => {
    expect(V.perp({ x: 1, y: 2 })).toEqual({ x: -2, y: 1 });
    // Orthogonal to the original.
    expect(V.dot({ x: 1, y: 2 }, V.perp({ x: 1, y: 2 }))).toBe(0);
  });
});

describe("closestPointOnSegment", () => {
  it("clamps before the start", () => {
    const r = V.closestPointOnSegment(
      { x: -1, y: 0 },
      { x: 0, y: 0 },
      { x: 2, y: 0 },
    );
    expect(r.point).toEqual({ x: 0, y: 0 });
    expect(r.t).toBe(0);
  });

  it("clamps after the end", () => {
    const r = V.closestPointOnSegment(
      { x: 5, y: 1 },
      { x: 0, y: 0 },
      { x: 2, y: 0 },
    );
    expect(r.point).toEqual({ x: 2, y: 0 });
    expect(r.t).toBe(1);
  });

  it("projects onto the middle", () => {
    const r = V.closestPointOnSegment(
      { x: 1, y: 3 },
      { x: 0, y: 0 },
      { x: 2, y: 0 },
    );
    expect(r.point).toEqual({ x: 1, y: 0 });
    expect(r.t).toBeCloseTo(0.5, 5);
  });

  it("handles degenerate (zero-length) segment", () => {
    const r = V.closestPointOnSegment(
      { x: 1, y: 1 },
      { x: 4, y: 4 },
      { x: 4, y: 4 },
    );
    expect(r.point).toEqual({ x: 4, y: 4 });
  });
});
