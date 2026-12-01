import type { GraphLink, GraphNode } from '../core/types';

interface Point { x: number; y: number }
interface Rect { l: number; t: number; r: number; b: number }

/** Clearance kept between a detoured link and the node it passes. */
const PAD = 14;
const MAX_DEPTH = 6;

/** True when the segment passes through the rectangle's interior (touching the border doesn't count). */
function crosses(a: Point, b: Point, k: Rect): boolean {
  const eps = .5;
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dy = b.y - a.y;
  const clip = (p: number, q: number) => {
    if (p === 0) return q > 0;
    const t = q / p;
    if (p < 0) { if (t > t1) return false; t0 = Math.max(t0, t); } else { if (t < t0) return false; t1 = Math.min(t1, t); }
    return true;
  };
  return clip(-dx, a.x - (k.l + eps)) && clip(dx, k.r - eps - a.x) && clip(-dy, a.y - (k.t + eps)) && clip(dy, k.b - eps - a.y) && t0 < t1;
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Bend points (excluding the end points) that take a straight link from `a` to `b` around any node in its way.
 * The first blocking node is bypassed via one or two corners of its padded box, whichever is shortest,
 * then both halves are routed again in case they hit other nodes.
 */
function detour(a: Point, b: Point, boxes: Rect[], depth: number): Point[] {
  if (depth > MAX_DEPTH) return [];
  const hit = boxes.find(k => crosses(a, b, k));
  if (!hit) return [];
  const { l, t, r, b: bottom } = hit;
  const others = boxes.filter(k => k !== hit);
  const corners: Point[] = [{ x: l, y: t }, { x: r, y: t }, { x: r, y: bottom }, { x: l, y: bottom }];
  const candidates: Point[][] = [];
  for (let i = 0; i < 4; i++) {
    candidates.push([corners[i]], [corners[i], corners[(i + 1) % 4]]);
  }
  const crossings = (pts: Point[]) =>
    pts.slice(1).reduce((n, p, i) => n + others.filter(k => crosses(pts[i], p, k)).length, 0);
  let best: Point[] | null = null, bestScore = Infinity;
  for (const via of candidates) {
    const pts = [a, ...via, b];
    if (pts.slice(1).some((p, i) => crosses(pts[i], p, hit))) continue;
    const len = pts.slice(1).reduce((sum, p, i) => sum + dist(pts[i], p), 0);
    // Bends that run into other nodes only win when every option does
    const score = len + crossings(pts) * 1e6;
    if (score < bestScore) { best = via; bestScore = score; }
  }
  if (!best) return [];
  const pts = [a, ...best, b];
  const out: Point[] = [];
  for (let i = 1; i < pts.length; i++) {
    out.push(...detour(pts[i - 1], pts[i], boxes.filter(k => k !== hit), depth + 1));
    if (i < pts.length - 1) out.push(pts[i]);
  }
  return out;
}

/**
 * Link geometry centre to centre. Links that would run through other nodes (typically those skipping layers)
 * bend around them; every other link stays a straight line.
 */
export function routeLink(
  l: GraphLink,
  nodes: GraphNode[],
  sizeOf: (n: GraphNode) => { w: number; h: number },
): Point[] {
  const boxes: Rect[] = [];
  for (const n of nodes) {
    if (n === l.s || n === l.t) continue;
    const { w, h } = sizeOf(n);
    boxes.push({ l: n.x - w / 2 - PAD, t: n.y - h / 2 - PAD, r: n.x + w / 2 + PAD, b: n.y + h / 2 + PAD });
  }
  return [l.s, ...detour(l.s, l.t, boxes, 0), l.t];
}
