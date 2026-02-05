/** Math utilities: vectors, interpolation, Bezier curves */

export interface Vector2D {
  x: number;
  y: number;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function distance(a: Vector2D, b: Vector2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
}

export function manhattanDistance(a: Vector2D, b: Vector2D): number {
  return Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
}

export function normalize(v: Vector2D): Vector2D {
  const len = Math.sqrt(v.x * v.x + v.y * v.y);
  if (len === 0) return { x: 0, y: 0 };
  return { x: v.x / len, y: v.y / len };
}

export function add(a: Vector2D, b: Vector2D): Vector2D {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function subtract(a: Vector2D, b: Vector2D): Vector2D {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scale(v: Vector2D, s: number): Vector2D {
  return { x: v.x * s, y: v.y * s };
}

export function angle(from: Vector2D, to: Vector2D): number {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

/** Quadratic Bezier curve point at t */
export function quadraticBezier(p0: Vector2D, p1: Vector2D, p2: Vector2D, t: number): Vector2D {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

/** Cubic Bezier curve point at t */
export function cubicBezier(
  p0: Vector2D, p1: Vector2D, p2: Vector2D, p3: Vector2D, t: number
): Vector2D {
  const u = 1 - t;
  const u2 = u * u;
  const u3 = u2 * u;
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: u3 * p0.x + 3 * u2 * t * p1.x + 3 * u * t2 * p2.x + t3 * p3.x,
    y: u3 * p0.y + 3 * u2 * t * p1.y + 3 * u * t2 * p2.y + t3 * p3.y,
  };
}

/** Cubic Bezier tangent (derivative) at t - useful for heading calculation */
export function cubicBezierTangent(
  p0: Vector2D, p1: Vector2D, p2: Vector2D, p3: Vector2D, t: number
): Vector2D {
  const u = 1 - t;
  const u2 = u * u;
  const t2 = t * t;
  return {
    x: 3 * u2 * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t2 * (p3.x - p2.x),
    y: 3 * u2 * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t2 * (p3.y - p2.y),
  };
}

/** Smooth step interpolation (ease in/out) */
export function smoothStep(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Smooth step with clamping */
export function smoothStepClamped(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return smoothStep(t);
}

/** Get equidistant points along a cubic Bezier */
export function sampleBezierCurve(
  p0: Vector2D, p1: Vector2D, p2: Vector2D, p3: Vector2D,
  numSamples: number
): Vector2D[] {
  const points: Vector2D[] = [];
  for (let i = 0; i <= numSamples; i++) {
    points.push(cubicBezier(p0, p1, p2, p3, i / numSamples));
  }
  return points;
}
