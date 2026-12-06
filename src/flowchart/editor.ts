import { Editor, type Point } from '../canvas/editor';
import type { GraphData, GraphLink, GraphNode, NodeId } from '../core/types';
import { layeredLayout, type FlowDirection } from './layout';
import { compactRoute, manualRoute, reconnectRoute, routeLink } from './route';
import { FlowRunner, type RunState } from './run';
import { flowShape } from './shape';
import { validateFlowchart, type FlowIssue } from './validate';

/** Kinds that `cycleKind` steps through (undefined = plain process box). */
const KIND_CYCLE: (string | undefined)[] = [undefined, 'start', 'end', 'decision', 'io'];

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

/** Editor for flowcharts: no physics, shaped boxes, labelled links, snapping, auto-layout and validation. */
export class FlowEditor extends Editor {
  readonly shape = flowShape;
  override readonly supportsWeights = false;
  /** Dragged nodes snap to this grid size in world units; 0 turns snapping off. */
  grid = 10;
  /** Nodes highlighted by the last `validate()`; cleared by the next edit. */
  flagged = new Set<NodeId>();

  /** Active run, or null. Any edit or reload ends it. */
  runner: FlowRunner | null = null;
  private runListeners = new Set<(state: RunState) => void>();
  // Reuse automatic routes while every node's position and shape remain unchanged.
  private routeCache = new WeakMap<GraphLink, { key: string; points: Point[] }>();
  private linkDrag: LinkDrag | null = null;
  private nodeDragRoutes: { node: GraphNode; routes: NodeRoute[] } | null = null;

  constructor() {
    super();
    this.defaultDirected = true;
  }

  /**
   * Links that don't say otherwise get arrows (`directed: false` keeps a link plain).
   * A graph with any unpositioned node is arranged automatically.
   */
  override loadGraph(data: GraphData): void {
    super.loadGraph({
      nodes: data.nodes.map(({ weight, ...n }) => n),
      links: data.links.map(({ weight, ...l }) => ({ ...l, directed: l.directed ?? true })),
    });
    this.flagged.clear();
    this.runStop();
    if (data.nodes.some(n => n.x == null || n.y == null)) this.arrange('TB');
  }

  /** Arranges all nodes in layers following link direction (source -> target). */
  autoLayout(direction: FlowDirection = 'TB'): void {
    this.arrange(direction);
    this.emitChange();
  }

  private arrange(direction: FlowDirection): void {
    // Manual bends belong to the old node positions, so let layout recalculate all routes.
    this.graph.links.forEach(l => { l.waypoints = undefined; });
    layeredLayout(this.graph, n => this.shape.size(n), { direction });
    this.fitView();
  }

  /** Steps the selected node through: process, start, end, decision, io. */
  cycleKind(): void {
    const n = this.selected;
    if (!n) return;
    const i = KIND_CYCLE.indexOf(n.kind);
    this.updateNode(n.id, { kind: KIND_CYCLE[(i + 1) % KIND_CYCLE.length] ?? null });
  }

  /** Checks the chart and highlights the nodes with problems until the next edit. */
  validate(): FlowIssue[] {
    const issues = validateFlowchart(this.graph.toData());
    this.flagged = new Set(issues.flatMap(i => (i.nodeId === undefined ? [] : [i.nodeId])));
    return issues;
  }

  clearIssues(): void {
    // Validation flags persist until explicitly cleared or the graph changes.
    this.flagged.clear();
  }

  /** Subscribes to run progress (start, step, stop). Returns an unsubscribe function. */
  onRun(fn: (state: RunState) => void): () => void {
    this.runListeners.add(fn);
    return () => { this.runListeners.delete(fn); };
  }

  /** Starts a run at the start node, restarting any run in progress. */
  runStart(): RunState {
    this.runner = new FlowRunner(this.graph.toData());
    return this.runNotify(this.runner.start());
  }

  /** Advances the run one node, starting it if needed. At a fork, `choice` (target id or link label) picks the branch. */
  runStep(choice?: NodeId | string): RunState {
    if (!this.runner) return this.runStart();
    return this.runNotify(this.runner.step(choice));
  }

  /** Ends the run and clears the highlighting. */
  runStop(): RunState {
    if (!this.runner) return { status: 'idle', node: null, choices: [], path: [] };
    this.runner = null;
    return this.runNotify({ status: 'idle', node: null, choices: [], path: [] });
  }

  private runNotify(state: RunState): RunState {
    this.runListeners.forEach(fn => fn(state));
    return state;
  }

  protected override emitChange(): void {
    // Validation and run highlights describe the previous graph state.
    this.flagged.clear();
    this.runStop();
    super.emitChange();
  }

  /** Automatic links follow orthogonal routes around nodes; manually adjusted links keep their bends. */
  override linkPoints(l: GraphLink): Point[] {
    if (l.waypoints) return manualRoute(l);
    const key = JSON.stringify([l.s.id, l.t.id, this.graph.nodes.map(n => [n.x, n.y, this.shape.size(n)])]);
    const cached = this.routeCache.get(l);
    if (cached?.key === key) return cached.points;
    const points = routeLink(l, this.graph.nodes, n => this.shape.size(n));
    this.routeCache.set(l, { key, points });
    return points;
  }

  private manualRoutesForNode(node: GraphNode): NodeRoute[] {
    return this.graph.links.flatMap(link => {
      if ((link.s !== node && link.t !== node) || !link.waypoints) return [];
      return [{
        link, points: this.linkPoints(link).map(p => ({ x: p.x, y: p.y })),
        original: link.waypoints.map(p => ({ ...p })),
      }];
    });
  }

  override dragStart(node: GraphNode): void {
    // Reconnect from the drag-start route, not from bends produced by earlier pointer moves.
    this.nodeDragRoutes = { node, routes: this.manualRoutesForNode(node) };
  }

  override dragEnd(): void {
    this.nodeDragRoutes = null;
  }

  override dragTo(node: GraphNode, x: number, y: number): void {

    const g = this.grid;
    const nx = g ? Math.round(x / g) * g : x, ny = g ? Math.round(y / g) * g : y;

    if (node.x === nx && node.y === ny) return;
    const routes = this.nodeDragRoutes?.node === node
      ? this.nodeDragRoutes.routes
      : this.manualRoutesForNode(node);
    super.dragTo(node, nx, ny);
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
    if (routes.length) this.emitChange();
  }

  /** Screen-space hit test for the selected link's attachment handles. */
  override linkHandleDragStart(sx: number, sy: number): boolean {
    const link = this.selectedEdge;
    if (this.readOnly || !link) return false;
    const points = this.linkPoints(link).map(p => ({ x: p.x, y: p.y }));
    for (const source of [true, false]) {
      const node = source ? link.s : link.t;
      const near = source ? points[1] : points[points.length - 2];
      const handle = this.shape.boundary(node, near.x, near.y);
      const screen = { x: handle.x * this.viewport.k + this.viewport.x, y: handle.y * this.viewport.k + this.viewport.y };
      if (Math.hypot(sx - screen.x, sy - screen.y) <= 9) {
        this.linkDrag = { kind: 'endpoint', link, points, source, original: link.waypoints?.map(p => ({ ...p })) };
        return true;
      }
    }
    return false;
  }

  /** Begins moving the nearest eligible orthogonal segment of a link. */
  override linkDragStart(link: GraphLink, x: number, y: number): boolean {

    if (this.readOnly) return false;

    const points = this.linkPoints(link).map(p => ({ x: p.x, y: p.y }));
    let segment = -1, distance = Infinity;
    // Find the closest segment, even when the pointer is not exactly on its centerline.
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

    // Reject segments too short to move without pushing their endpoints into a node.
    if ((first ? sourceClearance : 0) + (last ? targetClearance : 0) >= length) return false;

    const unit = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
    if (first) {
      points.splice(1, 0, { x: a.x + unit.x * sourceClearance, y: a.y + unit.y * sourceClearance });
      segment++;
    }

    if (last) points.splice(segment + 1, 0, { x: b.x - unit.x * targetClearance, y: b.y - unit.y * targetClearance });

    this.linkDrag = {
      kind: 'segment',
      link, points, original: link.waypoints?.map(p => ({ ...p })),
      segment, horizontal, first, last, start: { x, y },
    };

    return true;
  }

  /** Moves the active segment perpendicularly and stores the resulting bends as waypoints. */
  override linkDragTo(x: number, y: number): void {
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
    const move = (p: Point) => ({ x: p.x + (horizontal ? 0 : delta), y: p.y + (horizontal ? delta : 0) });
    // Keep node-side clearance anchors fixed; replace the moved corners so adjacent legs resize.
    const path = compactRoute([
      ...points.slice(0, segment + (first ? 1 : 0)),
      move(a), move(b),
      ...(last ? [b] : []),
      ...points.slice(segment + 2),
    ]);

    if (path.length >= 4) link.waypoints = path.slice(1, -1);
  }

  /** Finishes a link drag and emits updates only if its route changed. */
  override linkDragEnd(): void {

    const drag = this.linkDrag;

    if (!drag) return;

    const { link } = drag;
    this.linkDrag = null;

    if (JSON.stringify(link.waypoints) !== JSON.stringify(drag.original)) {
      this.emit('selection', this.getSelection());
      this.emitChange();
    }
  }

  /** Recalculates the selected link using automatic routing. */
  resetSelectedRoute(): void {
    const link = this.selectedEdge;
    if (this.readOnly || !link) return;
    this.routeCache.delete(link);
    if (!link.waypoints) return;
    link.waypoints = undefined;
    this.emit('selection', this.getSelection());
    this.emitChange();
  }

  protected override nodeDoubleClick(node: GraphNode): void {
    this.select(node);
    this.renameSelected();
  }

  override doubleClick(sx: number, sy: number): void {

    if (this.readOnly) return;

    const edge : GraphLink | null = this.pickNode(sx, sy) ? null : this.pickEdge(sx, sy);

    if (edge) {
      this.select(null, edge);
      this.labelSelectedEdge();
    } else super.doubleClick(sx, sy);
  }

  override keyDown(key: string): boolean {
    if (key === 'u' || key === 'U') { this.resetSelectedRoute(); return true; }
    if (key === 'k' || key === 'K') { this.cycleKind(); return true; }
    if (key === 'l' || key === 'L') { this.labelSelectedEdge(); return true; }
    return super.keyDown(key);
  }
}
