import { describe, it, expect } from "vitest";
import { CONFIG } from "../config";
import {
  clampSpeed,
  createBall,
  rampSpeed,
  speed,
  stepBall,
  type Ball,
} from "./ball";

describe("createBall", () => {
  it("serves from center toward the given direction", () => {
    const right = createBall(1);
    expect(right.pos).toEqual({ x: 0.5, y: 0.5 });
    expect(right.vel.x).toBeGreaterThan(0);
    const left = createBall(-1);
    expect(left.vel.x).toBeLessThan(0);
  });
});

describe("stepBall integration", () => {
  it("moves the ball by velocity * dt", () => {
    const ball: Ball = {
      pos: { x: 0.5, y: 0.5 },
      vel: { x: 0.2, y: 0 },
      spin: 0,
      radius: 0.02,
    };
    stepBall(ball, 0.5);
    expect(ball.pos.x).toBeCloseTo(0.6, 5);
  });

  it("does nothing for non-positive dt", () => {
    const ball = createBall(1);
    const before = { ...ball.pos };
    stepBall(ball, 0);
    expect(ball.pos).toEqual(before);
  });

  it("bounces off the top wall", () => {
    const ball: Ball = {
      pos: { x: 0.5, y: 0.03 },
      vel: { x: 0, y: -0.5 },
      spin: 0,
      radius: 0.05,
    };
    stepBall(ball, 0.1);
    expect(ball.vel.y).toBeGreaterThan(0); // reversed downward
    expect(ball.pos.y).toBeGreaterThanOrEqual(ball.radius);
  });

  it("bounces off the bottom wall", () => {
    const ball: Ball = {
      pos: { x: 0.5, y: 0.97 },
      vel: { x: 0, y: 0.5 },
      spin: 0,
      radius: 0.05,
    };
    stepBall(ball, 0.1);
    expect(ball.vel.y).toBeLessThan(0);
    expect(ball.pos.y).toBeLessThanOrEqual(1 - ball.radius);
  });

  it("spin curves the path sideways and decays", () => {
    const ball: Ball = {
      pos: { x: 0.5, y: 0.5 },
      vel: { x: 0.5, y: 0 },
      spin: 1,
      radius: 0.02,
    };
    stepBall(ball, 0.1);
    // Moving +x, perp is +y, so positive spin pushes vy positive.
    expect(ball.vel.y).toBeGreaterThan(0);
    expect(Math.abs(ball.spin)).toBeLessThan(1); // decayed
  });
});

describe("speed control", () => {
  it("clamps speed to the max", () => {
    const ball: Ball = {
      pos: { x: 0.5, y: 0.5 },
      vel: { x: 99, y: 0 },
      spin: 0,
      radius: 0.02,
    };
    clampSpeed(ball);
    expect(speed(ball)).toBeCloseTo(CONFIG.ball.maxSpeed, 5);
  });

  it("ramps speed up but not past the ceiling", () => {
    const ball = createBall(1);
    const before = speed(ball);
    rampSpeed(ball);
    expect(speed(ball)).toBeCloseTo(before + CONFIG.ball.speedRampPerHit, 5);

    ball.vel = { x: CONFIG.ball.maxSpeed, y: 0 };
    rampSpeed(ball);
    expect(speed(ball)).toBeCloseTo(CONFIG.ball.maxSpeed, 5);
  });

  it("ramp preserves direction", () => {
    const ball = createBall(-1);
    rampSpeed(ball);
    expect(ball.vel.x).toBeLessThan(0);
  });
});
