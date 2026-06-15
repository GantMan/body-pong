import { describe, it, expect } from "vitest";
import { createBall, type Ball } from "./ball";
import { checkScore, serve } from "./rules";

function ballAt(x: number): Ball {
  return { pos: { x, y: 0.5 }, vel: { x: 0, y: 0 }, spin: 0, radius: 0.02 };
}

describe("checkScore", () => {
  it("returns null while in play", () => {
    expect(checkScore(ballAt(0.5))).toBeNull();
    expect(checkScore(ballAt(0.01))).toBeNull(); // edge but not past
  });

  it("awards right when ball exits the left edge", () => {
    expect(checkScore(ballAt(-0.05))).toBe("right");
  });

  it("awards left when ball exits the right edge", () => {
    expect(checkScore(ballAt(1.05))).toBe("left");
  });

  it("uses the radius so the whole ball must clear the edge", () => {
    const b = ballAt(0); // center on edge, body still on court
    expect(checkScore(b)).toBeNull();
  });
});

describe("serve", () => {
  it("creates a centered ball in the requested direction", () => {
    const right = serve(1);
    expect(right.pos).toEqual({ x: 0.5, y: 0.5 });
    expect(right.vel.x).toBeGreaterThan(0);
    expect(serve(-1).vel.x).toBeLessThan(0);
  });

  it("matches createBall output", () => {
    expect(serve(1)).toEqual(createBall(1));
  });
});
