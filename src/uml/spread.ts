import type { GraphLink, GraphNode } from '../core/types.js';
import { SIDE_MARGIN, compactRoute, type Point } from '../routed/route.js';
import type { SpreadInput } from '../routed/router.js';

type Axis = 'x' | 'y';
type SizeOf = (n: GraphNode) => { w: number; h: number };

/** Preferred distance between links meeting the same side of a node: room for a multiplicity between them. */
const PORT_GAP = 32;
/** Preferred distance between links running side by side. */
const LANE_GAP = 12;
/** Room kept between a lane and the nodes above and below it, so end markers and their texts fit. */
const LANE_MARGIN = 20;
/** Side length kept free at the corner where a node's own loop goes. */
const LOOP_ROOM = 24;

interface Route { link: GraphLink; base: Point[]; points: Point[]; obstacles: GraphNode[] }

/** Where links meet one side of a node: usually one link, several when they share their end. */
interface Port {
  ends: { route: Route; source: boolean }[];
  /** Position along the side, and how far it may move. */
  at: number;
  lo: number;
  hi: number;
}

/** A bend-to-bend stretch of a link (or of several that share it) that can move sideways. */
interface Lane {
  parts: { route: Route; index: number }[];
  at: number;
  lo: number;
  hi: number;
  from: number;
  to: number;
}

const other = (axis: Axis): Axis => (axis === 'x' ? 'y' : 'x');
const clamp = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));

/**
 * Moves routes that would run on top of each other apart: links meeting the same side of a node are spaced along it, links
 * between two nodes that face each other become straight, and stretches that would overlap run side by side, ordered to
 * cross as little as possible. A route that would no longer clear the nodes around it keeps its original course.
 */
export function spreadRoutes({ routes: input, looped, sizeOf, share, sideShare }: SpreadInput): Map<GraphLink, Point[]> {
  const routes: Route[] = input.map(({ link, points, obstacles }) => {
    const base = points.map(p => ({ x: p.x, y: p.y }));
    return { link, base, points: withBend(base, link, sizeOf), obstacles };
  });
  const sides = findPorts(routes, looped, sizeOf, share, sideShare);
  for (const side of sides) spacePorts(side.ports, side.axis);
  straighten(routes, sides, sizeOf);
  for (const side of sides) untanglePorts(side.ports);
  for (const axis of ['y', 'x', 'y', 'x'] as const) spaceLanes(findLanes(routes, axis, sizeOf, share), axis);
  for (const side of sides) absorbJogs(side.ports, side.axis, sizeOf);
  // Without its jogs a route may turn out to join two nodes that face each other
  for (const r of routes) r.points = withBend(compactRoute(r.points), r.link, sizeOf);
  straighten(routes, sides, sizeOf);
  return new Map(routes.map(r => {
    const points = compactRoute(r.points);
    return [r.link, blockedBy(points, r, sizeOf) > blockedBy(r.base, r, sizeOf) ? r.base : points];
  }));
}

/** A copy of the route; a straight one gets a bend halfway, so both of its ends can move. */
function withBend(points: Point[], link: GraphLink, sizeOf: SizeOf): Point[] {
  const copy = points.map(p => ({ ...p }));
  if (copy.length > 2) return copy;
  const [a, b] = copy;
  const axis: Axis = a.x === b.x ? 'x' : 'y', main = other(axis), extent = axis === 'x' ? 'h' : 'w';
  const ahead = Math.sign(b[main] - a[main]);
  const middle = (a[main] + ahead * sizeOf(link.s)[extent] / 2 + b[main] - ahead * sizeOf(link.t)[extent] / 2) / 2;
  return [a, { ...a, [main]: middle }, { ...b, [main]: middle }, b];
}

/** The axis along the side that a route's end meets: `x` for the top and bottom. */
const endAxis = (points: Point[], source: boolean): Axis => {
  const [end, near] = source ? points : [points[points.length - 1], points[points.length - 2]];
  return end.x === near.x ? 'x' : 'y';
};

/** Moves the first or last stretch of a route sideways. */
function moveEnd({ points }: Route, source: boolean, axis: Axis, at: number): void {
  const [end, near] = source ? points : [points[points.length - 1], points[points.length - 2]];
  end[axis] = at;
  near[axis] = at;
}

/** Narrows [lo, hi] around `at` so a line along the other axis, from `from` to `to`, stays clear of the nodes. */
function clear(nodes: GraphNode[], skip: GraphNode[], axis: Axis, at: number, from: number, to: number, lo: number, hi: number, margin: number, sizeOf: SizeOf): [number, number] {
  const main = other(axis);
  for (const n of nodes) {
    if (skip.includes(n)) continue;
    const { w, h } = sizeOf(n), size = { x: w / 2, y: h / 2 };
    if (n[main] + size[main] <= Math.min(from, to) || n[main] - size[main] >= Math.max(from, to)) continue;
    if (n[axis] > at) hi = Math.min(hi, n[axis] - size[axis] - margin);
    else lo = Math.max(lo, n[axis] + size[axis] + margin);
  }
  return [lo, hi];
}

/** Collects where links meet each side of each node, in the order they lead away. */
function findPorts(routes: Route[], looped: Set<GraphNode>, sizeOf: SizeOf, share: SpreadInput['share'], sideShare: (n: GraphNode) => number): { ports: Port[]; axis: Axis }[] {
  const sides = new Map<GraphNode, Map<string, { ports: Port[]; axis: Axis; shared: Map<string, Port> }>>();
  routes.forEach(route => {
    for (const source of [true, false]) {
      const { points, link } = route;
      const node = source ? link.s : link.t;
      const [end, near] = source ? points : [points[points.length - 1], points[points.length - 2]];
      const axis = endAxis(points, source), main = other(axis);
      const after = near[main] > end[main];
      const { w, h } = sizeOf(node), size = { x: w / 2, y: h / 2 };
      const reach = Math.max(0, size[axis] - SIDE_MARGIN) * sideShare(node);
      let lo = node[axis] - reach, hi = node[axis] + reach;
      if (looped.has(node) && axis === 'x' && !after) hi = Math.max(node.x, hi - LOOP_ROOM);
      if (looped.has(node) && axis === 'y' && after) lo = Math.min(node.y, lo + LOOP_ROOM);
      [lo, hi] = clear(route.obstacles, [link.s, link.t], axis, node[axis], end[main] + (after ? 1 : -1) * size[main], near[main], lo, hi, SIDE_MARGIN, sizeOf);

      let bySide = sides.get(node);
      if (!bySide) sides.set(node, bySide = new Map());
      const key = `${axis}${after}`;
      let side = bySide.get(key);
      if (!side) bySide.set(key, side = { ports: [], axis, shared: new Map() });
      const text = source ? null : share(link);
      const joined = text === null ? undefined : side.shared.get(text);
      if (joined) {
        joined.ends.push({ route, source });
        joined.lo = Math.max(joined.lo, lo); joined.hi = Math.min(joined.hi, hi);
        continue;
      }
      const port: Port = { ends: [{ route, source }], at: node[axis], lo: Math.min(lo, node[axis]), hi: Math.max(hi, node[axis]) };
      side.ports.push(port);
      if (text !== null) side.shared.set(text, port);
    }
  });
  const all = [...sides.values()].flatMap(bySide => [...bySide.values()]);
  for (const { ports, axis } of all) {
    // Links leave in the order of where they turn to, then of the node they lead to
    const lead = (port: Port, pick: (route: Route, source: boolean) => number) =>
      port.ends.reduce((sum, e) => sum + pick(e.route, e.source), 0) / port.ends.length;
    const turn = (port: Port) => lead(port, ({ points }, source) => points[source ? Math.min(2, points.length - 1) : Math.max(0, points.length - 3)][axis]);
    const far = (port: Port) => lead(port, ({ link }, source) => (source ? link.t : link.s)[axis]);
    const order = new Map(ports.map((p, i) => [p, [turn(p), far(p), i]]));
    ports.sort((a, b) => {
      const p = order.get(a)!, q = order.get(b)!;
      return p[0] - q[0] || p[1] - q[1] || p[2] - q[2];
    });
  }
  return all;
}

/** Spaces ports along their side, centred on it as far as their limits allow. */
function spacePorts(ports: Port[], axis: Axis): void {
  const lo = Math.max(...ports.map(p => p.lo)), hi = Math.min(...ports.map(p => p.hi));
  const gap = ports.length > 1 ? Math.min(PORT_GAP, Math.max(0, hi - lo) / (ports.length - 1)) : 0;
  const length = gap * (ports.length - 1);
  const start = clamp(ports[0].at - length / 2, lo, hi - length);
  ports.forEach((port, i) => movePort(port, axis, start + i * gap));
}

function movePort(port: Port, axis: Axis, at: number): void {
  port.at = at;
  for (const { route, source } of port.ends) moveEnd(route, source, axis, at);
}

/** Two nodes that face each other are joined by a straight line where neither side is too crowded for it. */
function straighten(routes: Route[], sides: { ports: Port[]; axis: Axis }[], sizeOf: SizeOf): void {
  const portOf = new Map<string, { port: Port; ports: Port[] }>();
  const id = (route: Route, source: boolean) => `${routes.indexOf(route)}${source}`;
  for (const { ports } of sides) for (const port of ports) for (const e of port.ends) portOf.set(id(e.route, e.source), { port, ports });
  for (const route of routes) {
    const { points, link } = route;
    const axis = endAxis(points, true);
    if (points.length !== 4 || endAxis(points, false) !== axis) continue;
    const from = portOf.get(id(route, true))!, to = portOf.get(id(route, false))!;
    const main = other(axis);
    let lo = Math.max(from.port.lo, to.port.lo), hi = Math.min(from.port.hi, to.port.hi);
    [lo, hi] = clear(route.obstacles, [link.s, link.t], axis, (lo + hi) / 2, points[0][main], points[3][main], lo, hi, SIDE_MARGIN, sizeOf);
    if (lo > hi) continue;
    const fits = (at: number) => [from, to].every(({ port, ports }) => {
      const i = ports.indexOf(port);
      // Stays between its neighbours; a shared end is where the others expect it
      return (port.ends.length === 1 || port.at === at)
        && (i === 0 || at - ports[i - 1].at >= PORT_GAP / 2) && (i === ports.length - 1 || ports[i + 1].at - at >= PORT_GAP / 2);
    });
    const narrow = sizeOf(link.s)[axis === 'x' ? 'w' : 'h'] < sizeOf(link.t)[axis === 'x' ? 'w' : 'h'] ? from.port.at : to.port.at;
    const at = [narrow, from.port.at, to.port.at, (from.port.at + to.port.at) / 2, clamp(narrow, lo, hi)].find(v => v >= lo && v <= hi && fits(v));
    if (at === undefined) continue;
    movePort(from.port, axis, at);
    movePort(to.port, axis, at);
  }
}

/** Moves a port in line with where its link goes on, when that saves the bends in between. */
function absorbJogs(ports: Port[], axis: Axis, sizeOf: SizeOf): void {
  const main = other(axis);
  ports.forEach((port, i) => {
    if (port.ends.length > 1) return;
    const { route, source } = port.ends[0], { points, link } = route;
    if (points.length < 5) return;
    const [end, near, next, beyond] = source ? points : [...points].reverse();
    const at = next[axis];
    if (near[main] !== next[main] || beyond[axis] !== at || at < port.lo || at > port.hi) return;
    if ((i && at - ports[i - 1].at < PORT_GAP / 2) || (i < ports.length - 1 && ports[i + 1].at - at < PORT_GAP / 2)) return;
    const [lo, hi] = clear(route.obstacles, [link.s, link.t], axis, port.at, end[main], next[main], port.lo, port.hi, SIDE_MARGIN, sizeOf);
    if (at >= lo && at <= hi) movePort(port, axis, at);
  });
}

/** Swaps neighbouring ports while that removes crossings between their links. */
function untanglePorts(ports: Port[]): void {
  untangle(ports, (a, b) => {
    const [p, q] = [a.at, b.at];
    const axis = endAxis(a.ends[0].route.points, a.ends[0].source);
    movePort(a, axis, q); movePort(b, axis, p);
    return q >= a.lo && q <= a.hi && p >= b.lo && p <= b.hi;
  }, port => port.ends.map(e => e.route));
}

/** Bubble-sorts items by swapping neighbours whose links then conflict less. `swap` exchanges two items' places and says whether that is allowed. */
function untangle<T>(items: T[], swap: (a: T, b: T) => boolean, routesOf: (item: T) => Route[]): void {
  const cost = (a: T, b: T) => routesOf(a).reduce((sum, r) => sum + routesOf(b).reduce((s, q) => s + (r === q ? 0 : conflicts(r.points, q.points)), 0), 0);
  for (let pass = 0; pass < items.length; pass++) {
    let swapped = false;
    for (let i = 1; i < items.length; i++) {
      const [a, b] = [items[i - 1], items[i]];
      const before = cost(a, b);
      if (!before) continue;
      if (swap(a, b) && cost(a, b) < before) {
        [items[i - 1], items[i]] = [b, a];
        swapped = true;
      } else swap(a, b);
    }
    if (!swapped) return;
  }
}

/** How badly two routes interfere: one for each crossing, more where one runs along the other. */
function conflicts(p: Point[], q: Point[]): number {
  let count = 0;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], vertical = a.x === b.x;
    if (vertical && a.y === b.y) continue;
    for (let j = 1; j < q.length; j++) {
      const c = q[j - 1], d = q[j], along = c.x === d.x;
      if (along && c.y === d.y) continue;
      if (vertical === along) {
        const axis: Axis = vertical ? 'x' : 'y', main = other(axis);
        if (Math.abs(a[axis] - c[axis]) < 1 && Math.min(Math.max(a[main], b[main]), Math.max(c[main], d[main])) - Math.max(Math.min(a[main], b[main]), Math.min(c[main], d[main])) > 1) count += 3;
      } else {
        const [v0, v1, h0, h1] = vertical ? [a, b, c, d] : [c, d, a, b];
        if ((v0.x - h0.x) * (v0.x - h1.x) < 0 && (h0.y - v0.y) * (h0.y - v1.y) < 0) count++;
      }
    }
  }
  return count;
}

/** The movable stretches between bends that lie across `axis`, with the room each has to move along it. */
function findLanes(routes: Route[], axis: Axis, sizeOf: SizeOf, share: SpreadInput['share']): Lane[] {
  const main = other(axis);
  const lanes: Lane[] = [];
  const shared = new Map<string, Lane>();
  const nodeIds = new Map<GraphNode, number>();
  for (const route of routes) {
    const { points, link } = route;
    for (let i = 1; i < points.length - 2; i++) {
      const a = points[i], b = points[i + 1];
      if (a[axis] !== b[axis] || a[main] === b[main]) continue;
      const at = a[axis];
      let [lo, hi] = clear(route.obstacles, [], axis, at, a[main], b[main], -Infinity, Infinity, LANE_MARGIN, sizeOf);
      // Don't move past the stretches before and after, which may move too
      for (const beyond of [i > 1 ? points[i - 1] : null, i < points.length - 3 ? points[i + 2] : null]) {
        if (!beyond || beyond[axis] === at) continue;
        const middle = (beyond[axis] + at) / 2;
        if (middle < at) lo = Math.max(lo, middle); else hi = Math.min(hi, middle);
      }
      const lane: Lane = { parts: [{ route, index: i }], at, lo, hi, from: Math.min(a[main], b[main]), to: Math.max(a[main], b[main]) };
      const text = i === points.length - 3 ? share(link) : null;
      if (text !== null) {
        if (!nodeIds.has(link.t)) nodeIds.set(link.t, nodeIds.size);
        const key = `${nodeIds.get(link.t)}|${points[points.length - 1][axis] > at}|${text}`;
        const joined = shared.get(key);
        if (joined && Math.max(joined.lo, lo) <= Math.min(joined.hi, hi)) {
          joined.parts.push(...lane.parts);
          joined.lo = Math.max(joined.lo, lo); joined.hi = Math.min(joined.hi, hi);
          joined.from = Math.min(joined.from, lane.from); joined.to = Math.max(joined.to, lane.to);
          continue;
        }
        if (!joined) shared.set(key, lane);
      }
      lanes.push(lane);
    }
  }
  return lanes;
}

function moveLane(lane: Lane, axis: Axis, at: number): void {
  lane.at = at;
  for (const { route, index } of lane.parts) route.points[index][axis] = route.points[index + 1][axis] = at;
}

/** Puts each lane in the middle of a narrow passage, then spaces the ones that would overlap. */
function spaceLanes(lanes: Lane[], axis: Axis): void {
  for (const lane of lanes) {
    const { lo, hi } = lane;
    moveLane(lane, axis, hi - lo <= 240 ? (lo + hi) / 2 : clamp(lane.at, lo, hi));
  }
  const near = (a: Lane, b: Lane) => Math.abs(a.at - b.at) < LANE_GAP && Math.min(a.to, b.to) - Math.max(a.from, b.from) > -6;
  const left = new Set(lanes);
  for (const first of lanes) {
    if (!left.delete(first)) continue;
    const cluster = [first];
    for (let i = 0; i < cluster.length; i++) {
      for (const lane of left) if (near(cluster[i], lane)) { cluster.push(lane); left.delete(lane); }
    }
    if (cluster.length < 2) continue;
    cluster.sort((a, b) => a.at - b.at);
    const lo = Math.max(...cluster.map(l => l.lo)), hi = Math.min(...cluster.map(l => l.hi));
    const count = cluster.length - 1;
    const gap = Math.min(LANE_GAP, Math.max(4, (hi - lo) / count));
    const middle = cluster.reduce((sum, l) => sum + l.at, 0) / cluster.length;
    const start = clamp(middle - gap * count / 2, lo, hi - gap * count);
    cluster.forEach((lane, i) => moveLane(lane, axis, start + i * gap));
    untangle(cluster, (a, b) => {
      const [p, q] = [a.at, b.at];
      moveLane(a, axis, q); moveLane(b, axis, p);
      return true;
    }, lane => lane.parts.map(p => p.route));
  }
}

/** How many of its obstacles a route passes through, not counting the nodes it joins. */
function blockedBy(points: Point[], { link, obstacles }: Route, sizeOf: SizeOf): number {
  return obstacles.filter(n => {
    if (n === link.s || n === link.t) return false;
    const { w, h } = sizeOf(n);
    return points.some((b, i) => {
      if (!i) return false;
      const a = points[i - 1];
      return Math.max(a.x, b.x) > n.x - w / 2 && Math.min(a.x, b.x) < n.x + w / 2 && Math.max(a.y, b.y) > n.y - h / 2 && Math.min(a.y, b.y) < n.y + h / 2;
    });
  }).length;
}
