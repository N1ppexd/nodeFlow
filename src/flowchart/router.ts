import type { NodeShape, Point } from '../canvas/editor.js';
import type { Graph } from '../core/graph.js';
import type { GraphLink, GraphNode } from '../core/types.js';
import { compactRoute, manualRoute, reconnectRoute, routeLink } from './route.js';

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

/** Owns FlowChart route calculation, caching, and waypoint editing. */
export class FlowRouter {
  private routeCache = new WeakMap<GraphLink, { key: string; points: Point[] }>();
  private linkDrag: LinkDrag | null = null;
  private nodeDragRoutes: { node: GraphNode; routes: NodeRoute[] } | null = null;

  constructor(private readonly graph: Graph, private readonly shape: NodeShape) {}

  points(link: GraphLink): Point[] {
    if (link.waypoints) return manualRoute(link);
    const key = JSON.stringify([
      link.s.id,
      link.t.id,
      this.graph.nodes.map(node => [node.x, node.y, this.shape.size(node)]),
    ]);
    const cached = this.routeCache.get(link);
    if (cached?.key === key) return cached.points;
    const points = routeLink(link, this.graph.nodes, node => this.shape.size(node));
    this.routeCache.set(link, { key, points });
    return points;
  }

  endpointHandle(link: GraphLink, source: boolean): Point {
    const points = this.points(link);
    const node = source ? link.s : link.t;
    const near = source ? points[1] : points[points.length - 2];
    return this.shape.boundary(node, near.x, near.y);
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
      const near = source ? points[1] : points[points.length - 2];
      const oldDirection = near.x === node.x
        ? { x: 0, y: Math.sign(near.y - node.y) }
        : { x: Math.sign(near.x - node.x), y: 0 };
      if (direction.x === oldDirection.x && direction.y === oldDirection.y) {
        link.waypoints = drag.original;
        return;
      }
      const clearance = (direction.x ? size.w : size.h) / 2 + 3;
      link.waypoints = reconnectRoute(points, source, node, direction, clearance).slice(1, -1);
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
    const path = compactRoute([
      ...points.slice(0, segment + (first ? 1 : 0)),
      move(a), move(b),
      ...(last ? [b] : []),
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

  beginNodeDrag(node: GraphNode): void {
    this.nodeDragRoutes = { node, routes: this.manualRoutesForNode(node) };
  }

  moveNode(node: GraphNode): boolean {
    const routes = this.nodeDragRoutes?.node === node
      ? this.nodeDragRoutes.routes
      : this.manualRoutesForNode(node);
    for (const { link, points, original } of routes) {
      const source = link.s === node;
      const end = source ? points[0] : points[points.length - 1];
      if (node.x === end.x && node.y === end.y) {
        link.waypoints = original;
        continue;
      }
      const near = source ? points[1] : points[points.length - 2];
      const direction = end.x === near.x
        ? { x: 0, y: Math.sign(near.y - end.y) || 1 }
        : { x: Math.sign(near.x - end.x), y: 0 };
      const size = this.shape.size(node);
      const clearance = (direction.x ? size.w : size.h) / 2 + 3;
      link.waypoints = reconnectRoute(points, source, node, direction, clearance).slice(1, -1);
    }
    return routes.length > 0;
  }

  endNodeDrag(): void {
    this.nodeDragRoutes = null;
  }

  reset(link: GraphLink): boolean {
    this.routeCache.delete(link);
    if (!link.waypoints) return false;
    link.waypoints = undefined;
    return true;
  }

  private manualRoutesForNode(node: GraphNode): NodeRoute[] {
    return this.graph.links.flatMap(link => {
      if ((link.s !== node && link.t !== node) || !link.waypoints) return [];
      return [{
        link,
        points: this.points(link).map(point => ({ ...point })),
        original: link.waypoints.map(point => ({ ...point })),
      }];
    });
  }
}
