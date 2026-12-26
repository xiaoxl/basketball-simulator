import { Vec2 } from '../types/basketball';

export function add(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function sub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function scale(v: Vec2, s: number): Vec2 {
  return { x: v.x * s, y: v.y * s };
}

export function len(v: Vec2): number {
  return hypot(v.x, v.y);
}

export function dist(a: Vec2, b: Vec2): number {
  return hypot(a.x - b.x, a.y - b.y);
}

export function normalize(v: Vec2): Vec2 {
  const l = hypot(v.x, v.y);
  if (l < 1e-6) return { x: 0, y: 0 };
  return { x: v.x / l, y: v.y / l };
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpVec(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export function dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.y * b.y;
}

/**
 * Shortest distance from point P to line segment AB.
 */
export function pointToSegmentDist(p: Vec2, a: Vec2, b: Vec2): number {
  const ab = sub(b, a);
  const abLenSq = ab.x * ab.x + ab.y * ab.y;
  if (abLenSq < 1e-8) return dist(p, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / abLenSq));
  const proj = { x: a.x + ab.x * t, y: a.y + ab.y * t };
  return dist(p, proj);
}

/**
 * Simplifies and gently smooths a hand-drawn route so movement is fluid.
 */
export function smoothRoute(raw: Vec2[], minSpacing = 0.35): Vec2[] {
  if (raw.length <= 2) return raw;
  const filtered: Vec2[] = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    if (dist(filtered[filtered.length - 1], raw[i]) >= minSpacing) {
      filtered.push(raw[i]);
    }
  }
  const last = raw[raw.length - 1];
  if (dist(filtered[filtered.length - 1], last) > 0.1) {
    filtered.push(last);
  }
  if (filtered.length <= 2) return filtered;

  // One pass of Chaikin corner-cutting for smooth curves
  const smoothed: Vec2[] = [filtered[0]];
  for (let i = 0; i < filtered.length - 1; i++) {
    const p0 = filtered[i];
    const p1 = filtered[i + 1];
    if (i > 0) {
      smoothed.push(lerpVec(p0, p1, 0.25));
    }
    if (i < filtered.length - 2) {
      smoothed.push(lerpVec(p0, p1, 0.75));
    }
  }
  smoothed.push(filtered[filtered.length - 1]);
  return smoothed;
}

/**
 * Same result in every browser, unlike Math.hypot, whose last digit varies. Two phones have to
 * play out a shared possession identically.
 */
export function hypot(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}

/** Small seeded random generator (mulberry32) for repeatable simulations. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
