import type { Point } from '../canvas/editor.js';

/** Height of a label's patch of background. */
export const LABEL_HEIGHT = 18;

export interface Rect { x: number; y: number; w: number; h: number }

/** Where along a link its label may go, the middle first. */
const PLACES = [.5, .4, .6, .3, .7, .2, .8];

const overlap = (a: Rect, b: Rect) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;

/** Whether the stretch from `a` to `b` passes through the rectangle. */
function passes(r: Rect, a: Point, b: Point): boolean {
  let from = 0, to = 1;
  for (const [axis, half] of [['x', r.w / 2], ['y', r.h / 2]] as const) {
    const d = b[axis] - a[axis], lo = r[axis] - half - a[axis], hi = r[axis] + half - a[axis];
    if (Math.abs(d) < 1e-9) { if (lo > 0 || hi < 0) return false; continue; }
    from = Math.max(from, Math.min(lo / d, hi / d));
    to = Math.min(to, Math.max(lo / d, hi / d));
  }
  return from < to;
}

const crosses = (r: Rect, path: Point[]) => path.some((p, i) => i > 0 && passes(r, path[i - 1], p));

/** The point a share `f` of the way along a path, and whether the path runs up or down there. */
function pointAt(path: Point[], f: number): Point & { upright: boolean } {
  const lengths = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.y - path[i].y));
  let left = lengths.reduce((a, b) => a + b, 0) * f;
  let i = 0;
  while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++];
  const a = path[i], b = path[i + 1], t = lengths[i] ? left / lengths[i] : 0;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, upright: Math.abs(b.y - a.y) > Math.abs(b.x - a.x) };
}

/**
 * Finds a place for the label of each link: in the middle of its line where possible, otherwise further along or beside it,
 * so that labels cover neither each other nor nodes, and as few other lines as possible. `widths[i]` is null for links without a label.
 */
export function placeLabels(paths: Point[][], widths: (number | null)[], taken: Rect[]): (Point | null)[] {
  const placed: Rect[] = [];
  return paths.map((path, index) => {
    const w = widths[index];
    if (w === null) return null;
    let best: { rect: Rect; cost: number } | null = null;
    for (const f of PLACES) {
      const at = pointAt(path, f);
      const aside = at.upright ? { x: w / 2 + 5, y: 0 } : { x: 0, y: LABEL_HEIGHT / 2 + 3 };
      for (const side of [0, 1, -1]) {
        const rect = { x: at.x + aside.x * side, y: at.y + aside.y * side, w, h: LABEL_HEIGHT };
        let cost = Math.abs(f - .5) * 30 + (side ? 8 : 0);
        if (best && cost >= best.cost) continue;
        cost += 1000 * placed.filter(p => overlap(p, rect)).length + 500 * taken.filter(p => overlap(p, rect)).length;
        if (best && cost >= best.cost) continue;
        paths.forEach((other, i) => { if (i !== index && crosses(rect, other)) cost += 60; });
        if (!best || cost < best.cost) best = { rect, cost };
      }
    }
    placed.push(best!.rect);
    return { x: best!.rect.x, y: best!.rect.y };
  });
}
