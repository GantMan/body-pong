import { describe, it, expect } from "vitest";
import { AiPaddle, defaultAiConfig } from "./ai";

describe("defaultAiConfig", () => {
  it("places the paddle on the correct side", () => {
    expect(defaultAiConfig("right").paddleX).toBeGreaterThan(0.5);
    expect(defaultAiConfig("left").paddleX).toBeLessThan(0.5);
  });
});

describe("AiPaddle", () => {
  // Zero error + instant reaction makes convergence deterministic.
  const cfg = (overrides = {}) => ({
    ...defaultAiConfig("right"),
    reactionDelay: 0,
    errorBand: 0,
    ...overrides,
  });

  it("converges toward an incoming ball's y", () => {
    const ai = new AiPaddle(cfg(), () => 0.5);
    for (let i = 0; i < 200; i++) {
      ai.update(0.8, /* incoming */ 0.5, 1 / 60);
    }
    expect(ai.y).toBeCloseTo(0.8, 2);
  });

  it("never moves faster than maxSpeed", () => {
    const ai = new AiPaddle(cfg({ maxSpeed: 0.5 }), () => 0.5);
    const before = ai.y;
    ai.update(1, 0.5, 0.1); // wants to jump far
    expect(Math.abs(ai.y - before)).toBeLessThanOrEqual(0.5 * 0.1 + 1e-9);
  });

  it("eases back toward center when the ball is outgoing", () => {
    const ai = new AiPaddle(cfg(), () => 0.5);
    ai.y = 0.1;
    for (let i = 0; i < 200; i++) {
      ai.update(0.9, /* outgoing */ -0.5, 1 / 60);
    }
    expect(ai.y).toBeCloseTo(0.5, 2);
  });

  it("stays on court", () => {
    const ai = new AiPaddle(cfg(), () => 0.5);
    for (let i = 0; i < 200; i++) ai.update(2, 0.5, 1 / 60); // target off-court
    expect(ai.y).toBeLessThanOrEqual(1 - defaultAiConfig("right").paddleHalfHeight + 1e-9);
  });

  it("applies the error band from the rng", () => {
    // rng=1 -> +errorBand offset on the target.
    const ai = new AiPaddle(cfg({ errorBand: 0.2 }), () => 1);
    for (let i = 0; i < 300; i++) ai.update(0.5, 0.5, 1 / 60);
    expect(ai.y).toBeGreaterThan(0.5); // biased above target
  });

  it("exposes a vertical moving segment with motion velocity", () => {
    const ai = new AiPaddle(cfg(), () => 0.5);
    ai.update(0.9, 0.5, 0.1); // moves downward
    const seg = ai.toSegment();
    expect(seg.a.x).toBeCloseTo(seg.b.x, 9); // vertical
    expect(seg.vel.y).toBeGreaterThan(0);
  });
});
