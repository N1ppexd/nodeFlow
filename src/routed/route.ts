import type { GraphLink, GraphNode } from '../core/types.js';

export interface Point { x: number; y: number }
interface Rect { l: number; t: number; r: number; b: number }

const PAD = 14;
/** How far from a corner a link may meet a side. */
export const SIDE_MARGIN = 8;
const BEND_COST = 20;
/** What it costs to meet a node on a side that isn't along the diagram's flow. */
const SIDE_COST = 50;

/** Removes repeated and redundant collinear points without changing the route. */
export function compactRoute(points: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && last.x === p.x && last.y === p.y) continue;
    while (out.length >= 2) {
      const a = out[out.length - 2], b = out[out.length - 1];
      if ((a.x === b.x && b.x === p.x && (b.y - a.y) * (p.y - b.y) >= 0)
        || (a.y === b.y && b.y === p.y && (b.x - a.x) * (p.x - b.x) >= 0)) out.pop();
      else break;
    }
    out.push({ x: p.x, y: p.y });
  }
  return out.length > 1 ? out : [points[0], points[points.length - 1]];
}

function blocked(a: Point, b: Point, boxes: Rect[]): boolean {
  return boxes.some(r => {
    if (a.x === b.x) return a.x > r.l && a.x < r.r && Math.max(a.y, b.y) > r.t && Math.min(a.y, b.y) < r.b;
    return a.y > r.t && a.y < r.b && Math.max(a.x, b.x) > r.l && Math.min(a.x, b.x) < r.r;
  });
}

interface QueueItem { key: number; cost: number; priority: number }

/** Min-heap used by the orthogonal visibility-grid search. */
class Queue {
  private items: QueueItem[] = [];
  push(item: QueueItem): void {
    const a = this.items;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      if (a[parent].priority <= item.priority) break;
      a[i] = a[parent]; i = parent;
    }
    a[i] = item;
  }
  pop(): QueueItem | undefined {
    const a = this.items, first = a[0], last = a.pop();
    if (!a.length || !last) return first;
    let i = 0;
    while (i * 2 + 1 < a.length) {
      let child = i * 2 + 1;
      if (child + 1 < a.length && a[child + 1].priority < a[child].priority) child++;
      if (a[child].priority >= last.priority) break;
      a[i] = a[child]; i = child;
    }
    a[i] = last;
    return first;
  }
}

/**
 * Orthogonal route between node centres, avoiding padded node boxes where possible. `flow` gives the axis along which it should
 * preferably leave or reach a node ('y' = through its top or bottom).
 */
export function routeLink(l: GraphLink, nodes: GraphNode[], sizeOf: (n: GraphNode) => { w: number; h: number }, pad = PAD, flow?: (n: GraphNode, source: boolean) => 'x' | 'y' | undefined): Point[] {
  const [sourceFlow, targetFlow] = [flow?.(l.s, true), flow?.(l.t, false)];
  const sideCost = (dir: number, axis: 'x' | 'y' | undefined) => (axis && dir !== (axis === 'y' ? 1 : 0) ? SIDE_COST : 0);
  const boxes = nodes.map(n => {
    const { w, h } = sizeOf(n);
    return { l: n.x - w / 2 - pad, r: n.x + w / 2 + pad, t: n.y - h / 2 - pad, b: n.y + h / 2 + pad };
  });
  const source = boxes[nodes.indexOf(l.s)], target = boxes[nodes.indexOf(l.t)];
  const ports = (n: GraphNode, r: Rect): Point[] => [
    { x: r.l, y: n.y }, { x: r.r, y: n.y }, { x: n.x, y: r.t }, { x: n.x, y: r.b },
  ];
  const starts = ports(l.s, source), ends = ports(l.t, target);
  const xs = [...new Set([l.s.x, l.t.x, ...boxes.flatMap(r => [r.l, r.r])])].sort((a, b) => a - b);
  const ys = [...new Set([l.s.y, l.t.y, ...boxes.flatMap(r => [r.t, r.b])])].sort((a, b) => a - b);
  const pointKey = (x: number, y: number) => y * xs.length + x;
  const stateKey = (point: number, dir: number) => point * 2 + dir;
  const index = (p: Point) => pointKey(xs.indexOf(p.x), ys.indexOf(p.y));
  const remaining = (p: Point) => Math.abs(p.x - l.t.x) + Math.abs(p.y - l.t.y);
  const queue = new Queue(), distances = new Map<number, number>(), previous = new Map<number, number>();
  const goals = new Map(ends.map(p => [index(p), p]));
  for (const p of starts) {
    if (boxes.some(r => p.x > r.l && p.x < r.r && p.y > r.t && p.y < r.b)) continue;
    const dir = p.x === l.s.x ? 1 : 0, key = stateKey(index(p), dir);
    const cost = Math.abs(p.x - l.s.x) + Math.abs(p.y - l.s.y) + sideCost(dir, sourceFlow);
    distances.set(key, cost); queue.push({ key, cost, priority: cost + remaining(p) });
  }
  let bestKey: number | undefined, bestCost = Infinity;
  for (let item = queue.pop(); item; item = queue.pop()) {
    if (item.cost !== distances.get(item.key)) continue;
    if (item.priority >= bestCost) break;
    const point = Math.floor(item.key / 2), dir = item.key % 2;
    const xi = point % xs.length, yi = Math.floor(point / xs.length);
    const p = { x: xs[xi], y: ys[yi] };
    const goal = goals.get(point);
    if (goal) {
      const endDir = goal.x === l.t.x ? 1 : 0;
      const cost = item.cost + Math.abs(goal.x - l.t.x) + Math.abs(goal.y - l.t.y) + (dir === endDir ? 0 : BEND_COST) + sideCost(endDir, targetFlow);
      if (cost < bestCost) { bestCost = cost; bestKey = item.key; }
    }
    for (const [nx, ny, nextDir] of [[xi - 1, yi, 0], [xi + 1, yi, 0], [xi, yi - 1, 1], [xi, yi + 1, 1]]) {
      if (nx < 0 || nx >= xs.length || ny < 0 || ny >= ys.length) continue;
      const next = { x: xs[nx], y: ys[ny] };
      if (blocked(p, next, boxes)) continue;
      const cost = item.cost + Math.abs(next.x - p.x) + Math.abs(next.y - p.y) + (dir === nextDir ? 0 : BEND_COST);
      const key = stateKey(pointKey(nx, ny), nextDir);
      if (cost >= (distances.get(key) ?? Infinity)) continue;
      distances.set(key, cost); previous.set(key, item.key); queue.push({ key, cost, priority: cost + remaining(next) });
    }
  }
  if (bestKey === undefined) {
    return compactRoute([l.s, { x: l.s.x, y: l.t.y }, l.t]);
  }
  const path: Point[] = [];
  for (let key: number | undefined = bestKey; key !== undefined; key = previous.get(key)) {
    const point = Math.floor(key / 2);
    path.push({ x: xs[point % xs.length], y: ys[Math.floor(point / xs.length)] });
  }
  return compactRoute([l.s, ...path.reverse(), l.t]);
}

/** Keeps an attachment point on a side of length `size` centred at `middle`, clear of its corners. */
export function alongSide(middle: number, size: number, at: number): number {
  const reach = Math.max(0, size / 2 - SIDE_MARGIN);
  return Math.max(middle - reach, Math.min(middle + reach, at));
}

/**
 * Reconnects saved bends to their nodes, including after node coordinates are rounded in JSON: to the node centres,
 * or with `sizeOf` to wherever along a side they were attached. A route starts and ends on its nodes' centre lines.
 */
export function manualRoute(l: GraphLink, sizeOf?: (n: GraphNode) => { w: number; h: number }): Point[] {
  const bends = l.waypoints!.map(p => ({ ...p }));
  const align = (from: number, step: number, node: GraphNode): Point => {
    const point = bends[from];
    const size = sizeOf?.(node);
    // A bend straight above, below or beside the node's box shows which way the route leaves it
    const beyondX = size ? Math.abs(point.x - node.x) > size.w / 2 : false, beyondY = size ? Math.abs(point.y - node.y) > size.h / 2 : false;
    const axis = beyondX !== beyondY ? (beyondY ? 'x' : 'y') : Math.abs(point.x - node.x) < Math.abs(point.y - node.y) ? 'x' : 'y';
    const old = point[axis];
    const at = size ? alongSide(node[axis], axis === 'x' ? size.w : size.h, old) : node[axis];
    for (let i = from; i >= 0 && i < bends.length && bends[i][axis] === old; i += step) bends[i][axis] = at;
    return axis === 'x' ? { x: at, y: node.y } : { x: node.x, y: at };
  };
  const start = align(0, 1, l.s), end = align(bends.length - 1, -1, l.t);
  return [start, ...bends, end];
}

/** A link from a node to itself: out of its right side near the top corner and back in through the top; further ones go around the first. */
export function loopRoute(l: GraphLink, links: GraphLink[], sizeOf: (n: GraphNode) => { w: number; h: number }): Point[] {
  const { w, h } = sizeOf(l.s), { x, y } = l.s;
  const index = links.filter(o => o.s === l.s && o.t === l.s).indexOf(l);
  const inset = 10 + index * 8, out = 26 + index * 16;
  const right = x + w / 2, top = y - h / 2;
  const px = Math.max(x, right - inset), py = Math.min(y, top + inset);
  return [{ x, y: py }, { x: right + out, y: py }, { x: right + out, y: top - out }, { x: px, y: top - out }, { x: px, y }];
}

/** Reconnects one end of a route while keeping the remaining bends in place. */
export function reconnectRoute(points: Point[], source: boolean, node: Point, direction: Point, clearance: number): Point[] {
  const path = (source ? points : [...points].reverse()).map(p => ({ x: p.x, y: p.y }));
  const anchor = { x: node.x + direction.x * clearance, y: node.y + direction.y * clearance };
  const nextIndex = Math.min(2, path.length - 1);
  const next = path[nextIndex];
  const ahead = direction.x ? (next.x - anchor.x) * direction.x : (next.y - anchor.y) * direction.y;
  const offset = direction.x ? next.y - anchor.y : next.x - anchor.x;
  let connector: Point[];
  if (ahead >= 0) {
    connector = [direction.x ? { x: next.x, y: anchor.y } : { x: anchor.x, y: next.y }];
  } else {
    // Turn away from the node before doubling back towards a bend behind the chosen side.
    const detour = offset || 20;
    connector = direction.x
      ? [{ x: anchor.x, y: anchor.y + detour }, { x: next.x, y: anchor.y + detour }]
      : [{ x: anchor.x + detour, y: anchor.y }, { x: anchor.x + detour, y: next.y }];
  }
  const result = compactRoute([node, anchor, ...connector, ...path.slice(nextIndex)]);
  if (result.length < 4) {
    const a = result[0], b = result[1];
    result.splice(1, 0, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  if (result.length < 4) {
    const a = result[result.length - 2], b = result[result.length - 1];
    result.splice(result.length - 1, 0, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  return source ? result : result.reverse();
}
