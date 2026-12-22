import type { NodeShape, Point } from '../canvas/editor.js';
import type { Graph } from '../core/graph.js';
import type { GraphLink, GraphNode } from '../core/types.js';
import { alongSide, compactRoute, loopRoute, manualRoute, reconnectRoute, routeLink } from './route.js';

/** Everything needed to move routes apart (see `RouteOptions.spread`). */
export interface SpreadInput {
  /** Every automatic route with the nodes it has to go around (its own two included). */
  routes: { link: GraphLink; points: Point[]; obstacles: GraphNode[] }[];
  /** Nodes with a link to themselves, which takes up their top right corner. */
  looped: Set<GraphNode>;
  sizeOf(n: GraphNode): { w: number; h: number };
  share(l: GraphLink): string | null;
  sideShare(n: GraphNode): number;
}

export interface RouteOptions {
  /** Room links keep to the nodes they pass, in world units. Default 14. */
  pad?: number;
  /** The nodes a link has to go around, its own two included. Default: every node. */
  obstacles?(l: GraphLink, nodes: GraphNode[]): GraphNode[];
  /** The axis links prefer to meet a node along ('y' = at its top and bottom), usually the way the diagram flows; `source` = where they leave it. Default: no preference. */
  flow?(n: GraphNode, source: boolean): 'x' | 'y' | undefined;
  /** How much of a node's sides links may use with `spread`, from 0 (only the middle) to 1 (up to the corners, the default). */
  sideShare?(n: GraphNode): number;
  /** Moves routes that would run on top of each other apart. With it, links meet a node anywhere along its sides instead of only in the middle. */
  spread?(input: SpreadInput): Map<GraphLink, Point[]>;
  /** Links with the same text that end at the same node still join there, as generalizations do. Default: `null`, every link on its own. */
  share?(l: GraphLink): string | null;
}

type LinkDrag = {
  kind: 'segment';
  link: GraphLink;
  points: Point[];
  original: Point[] | undefined;
  segment: number;
  horizontal: boolean;
  first: boolean;
  last: boolean;
  start: Point;
} | {
  kind: 'endpoint';
  link: GraphLink;
  points: Point[];
  original: Point[] | undefined;
  source: boolean;
};

type NodeRoute = { link: GraphLink; points: Point[]; original: Point[] };

/** Owns route calculation, caching, and waypoint editing for diagrams with routed links. */
export class LinkRouter {
  private routeCache = new WeakMap<GraphLink, { key: string; points: Point[] }>();
  private spreadCache: { key: string; routes: Map<GraphLink, Point[]> } | null = null;
  private linkDrag: LinkDrag | null = null;
  /** The nodes being dragged with their starting positions, and the manual routes that end at them. */
  private nodeDrag: { origins: Map<GraphNode, Point>; routes: NodeRoute[] } | null = null;

  constructor(private readonly graph: Graph, private readonly shape: NodeShape, private readonly options: RouteOptions = {}) {}

  private readonly sizeOf = (node: GraphNode) => this.shape.size(node);

  /** Whether the link's route can be adjusted by hand; loops always follow their node. */
  adjustable(link: GraphLink): boolean { return link.s !== link.t; }

  points(link: GraphLink): Point[] {
    if (link.s === link.t) return loopRoute(link, this.graph.links, this.sizeOf);
    if (link.waypoints) return manualRoute(link, this.options.spread && this.sizeOf);
    const geometry = JSON.stringify(this.graph.nodes.map(node => [node.x, node.y, this.shape.size(node)]));
    return this.spread(link, geometry) ?? this.direct(link, geometry);
  }

  /** The link's own best route, as if it were alone. */
  private direct(link: GraphLink, geometry: string): Point[] {
    const { pad, obstacles, flow } = this.options;
    const key = `${flow?.(link.s, true) ?? ''}${flow?.(link.t, false) ?? ''}${JSON.stringify([link.s.id, link.t.id])}${geometry}`;
    const cached = this.routeCache.get(link);
    if (cached?.key === key) return cached.points;
    const points = routeLink(link, obstacles?.(link, this.graph.nodes) ?? this.graph.nodes, this.sizeOf, pad, flow);
    this.routeCache.set(link, { key, points });
    return points;
  }

  /** The link's route, moved apart from the others where they would overlap. It depends on all of them, so they are worked out and kept together. */
  private spread(link: GraphLink, geometry: string): Point[] | null {
    const { flow, spread, share = () => null, sideShare = () => 1 } = this.options;
    if (!spread) return null;
    const { nodes, links } = this.graph;
    const index = new Map(nodes.map((n, i) => [n, i]));
    const key = `${geometry}${nodes.map(n => `${flow?.(n, true) ?? ''}${flow?.(n, false) ?? ''}`).join()}${links.map(l => `${index.get(l.s)},${index.get(l.t)},${l.waypoints ? 1 : 0},${share(l)}`).join(';')}`;
    // After a reload or undo the same diagram consists of new links
    if (this.spreadCache?.key !== key || !this.spreadCache.routes.has(link)) {
      const automatic = links.filter(l => !l.waypoints && l.s !== l.t);
      this.spreadCache = { key, routes: spread({
        routes: automatic.map(link => ({ link, points: this.direct(link, geometry), obstacles: this.options.obstacles?.(link, nodes) ?? nodes })),
        looped: new Set(links.filter(l => l.s === l.t).map(l => l.s)), sizeOf: this.sizeOf, share, sideShare,
      }) };
    }
    return this.spreadCache.routes.get(link)!;
  }

  endpointHandle(link: GraphLink, source: boolean): Point {
    const points = this.points(link);
    const node = source ? link.s : link.t;
    const [end, near] = source ? points : [points[points.length - 1], points[points.length - 2]];
    return this.shape.boundary(node, near.x, near.y, end);
  }

  beginEndpointDrag(link: GraphLink, source: boolean): void {
    this.linkDrag = {
      kind: 'endpoint',
      link,
      points: this.points(link).map(point => ({ ...point })),
      source,
      original: link.waypoints?.map(point => ({ ...point })),
    };
  }

  beginSegmentDrag(link: GraphLink, x: number, y: number): boolean {
    if (!this.adjustable(link)) return false;
    const points = this.points(link).map(point => ({ ...point }));
    let segment = -1, distance = Infinity;
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1], dx = b.x - a.x, dy = b.y - a.y;
      const length2 = dx * dx + dy * dy;
      if (!length2) continue;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / length2));
      const d = Math.hypot(a.x + t * dx - x, a.y + t * dy - y);
      if (d < distance) { distance = d; segment = i; }
    }

    if (segment < 0) return false;

    const first = segment === 0, last = segment === points.length - 2;
    const a = points[segment], b = points[segment + 1];
    const horizontal = a.y === b.y;
    const length = Math.abs(horizontal ? b.x - a.x : b.y - a.y);
    if (!length || (!horizontal && a.x !== b.x)) return false;

    const sourceSize = this.shape.size(link.s), targetSize = this.shape.size(link.t);
    const sourceClearance = (horizontal ? sourceSize.w : sourceSize.h) / 2 + 3;
    const targetClearance = (horizontal ? targetSize.w : targetSize.h) / 2 + 3;
    if ((first ? sourceClearance : 0) + (last ? targetClearance : 0) >= length) return false;

    const unit = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
    if (first) {
      points.splice(1, 0, { x: a.x + unit.x * sourceClearance, y: a.y + unit.y * sourceClearance });
      segment++;
    }
    if (last) points.splice(segment + 1, 0, { x: b.x - unit.x * targetClearance, y: b.y - unit.y * targetClearance });

    this.linkDrag = {
      kind: 'segment',
      link,
      points,
      original: link.waypoints?.map(point => ({ ...point })),
      segment,
      horizontal,
      first,
      last,
      start: { x, y },
    };
    return true;
  }

  moveLinkDrag(x: number, y: number): void {
    const drag = this.linkDrag;
    if (!drag) return;

    if (drag.kind === 'endpoint') {
      const { link, points, source } = drag;
      const node = source ? link.s : link.t;
      const size = this.shape.size(node);
      const dx = (x - node.x) / size.w, dy = (y - node.y) / size.h;
      if (dx === 0 && dy === 0) return;
      const direction = Math.abs(dx) >= Math.abs(dy)
        ? { x: Math.sign(dx), y: 0 }
        : { x: 0, y: Math.sign(dy) };
      const [end, near] = source ? points : [points[points.length - 1], points[points.length - 2]];
      const oldDirection = near.x === end.x
        ? { x: 0, y: Math.sign(near.y - end.y) }
        : { x: Math.sign(near.x - end.x), y: 0 };
      // Where links may meet a side off its middle, the end follows the pointer along the side
      const anchor = !this.options.spread ? node : direction.x
        ? { x: node.x, y: alongSide(node.y, size.h, y) }
        : { x: alongSide(node.x, size.w, x), y: node.y };
      if (direction.x === oldDirection.x && direction.y === oldDirection.y && anchor === node) {
        link.waypoints = drag.original;
        return;
      }
      const clearance = (direction.x ? size.w : size.h) / 2 + 3;
      link.waypoints = reconnectRoute(points, source, anchor, direction, clearance).slice(1, -1);
      return;
    }

    const { points, segment, horizontal, first, last, start, link } = drag;
    const delta = horizontal ? y - start.y : x - start.x;
    if (delta === 0) { link.waypoints = drag.original; return; }

    const a = points[segment], b = points[segment + 1];
    const move = (point: Point) => ({
      x: point.x + (horizontal ? 0 : delta),
      y: point.y + (horizontal ? delta : 0),
    });
    // Where the route doubles back on itself (overlapping nodes), the neighbour is parallel and needs a corner to stay connected.
    // Next to a node that isn't necessary: the route's ends are aligned with their nodes whenever it is read.
    const cross = horizontal ? 'y' : 'x';
    const before = segment > 1 && !first && points[segment - 1][cross] === a[cross];
    const after = segment + 3 < points.length && !last && points[segment + 2][cross] === b[cross];
    const path = compactRoute([
      ...points.slice(0, segment + (first ? 1 : 0)),
      ...(before ? [a] : []), move(a), move(b),
      ...(last || after ? [b] : []),
      ...points.slice(segment + 2),
    ]);
    if (path.length >= 4) link.waypoints = path.slice(1, -1);
  }

  endLinkDrag(): boolean {
    const drag = this.linkDrag;
    if (!drag) return false;
    this.linkDrag = null;
    return JSON.stringify(drag.link.waypoints) !== JSON.stringify(drag.original);
  }

  /** Starts following nodes that are dragged together, keeping the manual routes that end at them connected. */
  beginNodeDrag(nodes: Iterable<GraphNode>): void {
    const origins = new Map([...nodes].map(n => [n, { x: n.x, y: n.y }]));
    this.nodeDrag = {
      origins,
      routes: this.graph.links.flatMap(link => (link.waypoints && this.adjustable(link) && (origins.has(link.s) || origins.has(link.t)) ? [{
        link,
        points: this.points(link).map(point => ({ ...point })),
        original: link.waypoints.map(point => ({ ...point })),
      }] : [])),
    };
  }

  /** The dragged nodes moved: reconnects their manual routes from how they were when the drag began. */
  moveNodes(): void {
    if (!this.nodeDrag) return;
    const { origins, routes } = this.nodeDrag;
    const moved = (node: GraphNode) => {
      const from = origins.get(node);
      return from ? { x: node.x - from.x, y: node.y - from.y } : null;
    };
    for (const { link, points, original } of routes) {
      const s = moved(link.s), t = moved(link.t);
      const by = (s ?? t)!;
      if (by.x === 0 && by.y === 0) { link.waypoints = original; continue; }
      if (s && t) { link.waypoints = original.map(p => ({ x: p.x + by.x, y: p.y + by.y })); continue; }
      const source = !!s, node = source ? link.s : link.t;
      const [end, near] = source ? points : [points[points.length - 1], points[points.length - 2]];
      const direction = end.x === near.x
        ? { x: 0, y: Math.sign(near.y - end.y) || 1 }
        : { x: Math.sign(near.x - end.x), y: 0 };
      const size = this.shape.size(node);
      const clearance = (direction.x ? size.w : size.h) / 2 + 3;
      link.waypoints = reconnectRoute(points, source, { x: end.x + by.x, y: end.y + by.y }, direction, clearance).slice(1, -1);
    }
  }

  endNodeDrag(): void {
    this.nodeDrag = null;
  }

  reset(link: GraphLink): boolean {
    this.routeCache.delete(link);
    if (!link.waypoints) return false;
    link.waypoints = undefined;
    return true;
  }
}
