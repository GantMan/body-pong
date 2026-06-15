/** Tiny pure 2D vector helpers used by physics + collision. */
import type { Vec2 } from "../config";

export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, y: a.y * s });
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;
export const length = (a: Vec2): number => Math.hypot(a.x, a.y);

export function normalize(a: Vec2): Vec2 {
  const len = length(a);
  return len === 0 ? { x: 0, y: 0 } : { x: a.x / len, y: a.y / len };
}

/** Left-hand perpendicular (rotate 90deg). */
export const perp = (a: Vec2): Vec2 => ({ x: -a.y, y: a.x });

/**
 * Closest point on segment AB to point P, plus the parametric t (0..1).
 * Foundation of circle-vs-segment collision.
 */
export function closestPointOnSegment(
  p: Vec2,
  a: Vec2,
  b: Vec2,
): { point: Vec2; t: number } {
  const ab = sub(b, a);
  const lenSq = dot(ab, ab);
  if (lenSq === 0) return { point: { ...a }, t: 0 };
  let t = dot(sub(p, a), ab) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return { point: add(a, scale(ab, t)), t };
}
