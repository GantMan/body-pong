/**
 * Visual effects: score particle bursts, screen flash, and the background-dim
 * controller.
 *
 * The simulation (particle motion/lifetime, flash decay, dim easing + auto
 * disable on low FPS) is pure and unit-tested. Actual canvas drawing is thin
 * and lives alongside, taking a mocked context in tests.
 *
 * Per the perf budget: particles/flash only appear on scoring, where dropped
 * frames are acceptable; the dim controller actively backs OFF when FPS dips so
 * gameplay never starves.
 */
import { CONFIG } from "../config";
import type { Ctx2D } from "./renderer";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

/**
 * Pool of short-lived particles in normalized space. Randomness is injected for
 * deterministic tests; a hard cap protects the frame budget.
 */
export class ParticleSystem {
  private particles: Particle[] = [];

  constructor(
    private readonly rng: () => number = Math.random,
    private readonly maxParticles = 300,
  ) {}

  get count(): number {
    return this.particles.length;
  }

  /** Emit a radial burst at (x,y) in normalized coords. */
  burst(x: number, y: number, color: string, count = 50): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const angle = this.rng() * Math.PI * 2;
      const speed = 0.15 + this.rng() * 0.55;
      const maxLife = 0.5 + this.rng() * 0.8;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: maxLife,
        maxLife,
        color,
        size: 2 + this.rng() * 4,
      });
    }
  }

  /** Advance the simulation; gravity pulls particles down slightly. */
  update(dt: number): void {
    if (dt <= 0) return;
    const gravity = 0.25;
    for (const p of this.particles) {
      p.vy += gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  /** Draw all particles, fading by remaining life. */
  draw(ctx: Ctx2D, w: number, h: number): void {
    ctx.save();
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.shadowBlur = 12;
      ctx.shadowColor = p.color;
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  clear(): void {
    this.particles = [];
  }
}

/** A quick white-ish flash on scoring that fades out. */
export class ScreenFlash {
  private alpha = 0;
  constructor(private readonly decayPerSecond = 2.2) {}

  trigger(intensity = 0.7): void {
    this.alpha = Math.max(this.alpha, intensity);
  }

  update(dt: number): void {
    if (dt <= 0) return;
    this.alpha = Math.max(0, this.alpha - this.decayPerSecond * dt);
  }

  get value(): number {
    return this.alpha;
  }

  draw(ctx: Ctx2D, w: number, h: number, color = "#ffffff"): void {
    if (this.alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

/**
 * Controls the background dim amount. Eases toward a target, and auto-disables
 * (eases to 0) whenever measured FPS drops below the floor, so the expensive
 * segmentation/dim effect never costs us playable frame rate.
 */
export class DimController {
  private current = 0;

  constructor(
    private readonly targetDim = 0.35,
    private readonly easePerSecond = 1.5,
    private readonly fpsFloor = CONFIG.perf.fpsFloor,
  ) {}

  /** Whether the effect is allowed to be on. */
  enabled = true;

  /**
   * Update the eased dim value.
   * @param fps current measured FPS (0 = unknown, treated as fine while warming)
   */
  update(dt: number, fps: number): number {
    if (dt <= 0) return this.current;
    const healthy = fps === 0 || fps >= this.fpsFloor;
    const target = this.enabled && healthy ? this.targetDim : 0;
    const delta = target - this.current;
    const step = this.easePerSecond * dt;
    if (Math.abs(delta) <= step) this.current = target;
    else this.current += Math.sign(delta) * step;
    return this.current;
  }

  get value(): number {
    return this.current;
  }

  reset(): void {
    this.current = 0;
  }
}
