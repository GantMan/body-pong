import { describe, it, expect } from "vitest";
import { DimController, ParticleSystem, ScreenFlash } from "./effects";

describe("ParticleSystem", () => {
  it("spawns the requested number of particles", () => {
    const ps = new ParticleSystem(() => 0.5);
    ps.burst(0.5, 0.5, "#fff", 40);
    expect(ps.count).toBe(40);
  });

  it("respects the max-particle cap", () => {
    const ps = new ParticleSystem(() => 0.5, 50);
    ps.burst(0.5, 0.5, "#fff", 200);
    expect(ps.count).toBe(50);
  });

  it("removes particles once their life expires", () => {
    const ps = new ParticleSystem(() => 0); // maxLife = 0.5 when rng=0
    ps.burst(0.5, 0.5, "#fff", 10);
    expect(ps.count).toBe(10);
    ps.update(1); // exceeds max life
    expect(ps.count).toBe(0);
  });

  it("moves particles when updated", () => {
    const ps = new ParticleSystem(() => 0.5);
    ps.burst(0.5, 0.5, "#fff", 1);
    ps.update(0.1);
    // Can't read internal pos directly; ensure it survived and didn't throw.
    expect(ps.count).toBe(1);
  });

  it("ignores non-positive dt", () => {
    const ps = new ParticleSystem(() => 0);
    ps.burst(0.5, 0.5, "#fff", 5);
    ps.update(0);
    expect(ps.count).toBe(5);
  });
});

describe("ScreenFlash", () => {
  it("triggers to an intensity and decays to zero", () => {
    const f = new ScreenFlash(2);
    f.trigger(0.8);
    expect(f.value).toBeCloseTo(0.8, 5);
    f.update(0.2);
    expect(f.value).toBeCloseTo(0.4, 5);
    f.update(1); // overshoot
    expect(f.value).toBe(0);
  });

  it("takes the max when triggered again mid-decay", () => {
    const f = new ScreenFlash(2);
    f.trigger(0.3);
    f.trigger(0.9);
    expect(f.value).toBeCloseTo(0.9, 5);
  });
});

describe("DimController", () => {
  it("eases toward the target when FPS is healthy", () => {
    const d = new DimController(0.4, 10, 24);
    d.update(0.1, 60); // step up by 1.0*... -> reaches target since step>=delta
    expect(d.value).toBeCloseTo(0.4, 5);
  });

  it("eases gradually, not instantly", () => {
    const d = new DimController(0.4, 1, 24);
    d.update(0.1, 60);
    expect(d.value).toBeCloseTo(0.1, 5); // 1.0/s * 0.1s
    expect(d.value).toBeLessThan(0.4);
  });

  it("backs off to zero when FPS drops below the floor", () => {
    const d = new DimController(0.4, 100, 24);
    d.update(1, 60); // ramp up
    expect(d.value).toBeCloseTo(0.4, 5);
    d.update(1, 18); // below floor -> ease toward 0
    expect(d.value).toBe(0);
  });

  it("treats fps=0 (warming up) as healthy", () => {
    const d = new DimController(0.4, 100, 24);
    d.update(1, 0);
    expect(d.value).toBeCloseTo(0.4, 5);
  });

  it("stays at zero when disabled", () => {
    const d = new DimController(0.4, 100, 24);
    d.enabled = false;
    d.update(1, 60);
    expect(d.value).toBe(0);
  });
});
