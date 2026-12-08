import { Editor, type Point } from '../canvas/editor';
import type { GraphData, GraphLink, GraphNode, NodeId } from '../core/types';
import { layeredLayout, type FlowDirection } from './layout';
import { FlowRouter } from './router';
import { FlowRunner, type RunState } from './run';
import { createFlowShape } from './shape';
import { validateFlowchart, type FlowIssue } from './validate';

/** Kinds that `cycleKind` steps through (undefined = plain process box). */
const KIND_CYCLE: (string | undefined)[] = [undefined, 'start', 'end', 'decision', 'io'];

/** Editor for flowcharts: no physics, shaped boxes, labelled links, snapping, auto-layout and validation. */
export class FlowEditor extends Editor {
  readonly shape = createFlowShape();
  override readonly supportsWeights = false;
  /** Dragged nodes snap to this grid size in world units; 0 turns snapping off. */
  grid = 10;
  /** Nodes highlighted by the last `validate()`; cleared by the next edit (not by moving nodes or links). */
  flagged = new Set<NodeId>();

  /** Active run, or null. Any edit or reload ends it; moving nodes or links doesn't. */
  runner: FlowRunner | null = null;
  private runListeners = new Set<(state: RunState) => void>();
  private readonly router: FlowRouter;

  constructor() {
    super();
    this.router = new FlowRouter(this.graph, this.shape);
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

  /** Sets how wide nodes grow before their titles wrap. Doesn't move nodes; routes follow the new sizes. */
  setMaxWidth(width: number): void {
    this.shape.maxWidth = width;
  }

  /** Arranges all nodes in layers following link direction (source -> target). */
  autoLayout(direction: FlowDirection = 'TB'): void {
    this.arrange(direction);
    this.commit('layout');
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

  protected override afterEdit(): void {
    // Validation and run highlights describe the previous graph structure.
    this.flagged.clear();
    this.runStop();
  }

  /** Automatic links follow orthogonal routes around nodes; manually adjusted links keep their bends. */
  override linkPoints(l: GraphLink): Point[] {
    return this.router.points(l);
  }

  override dragStart(node: GraphNode, alone = false): void {
    super.dragStart(node, alone);
    // Reconnect from the drag-start route, not from bends produced by earlier pointer moves.
    this.router.beginNodeDrag(node);
  }

  override dragEnd(node?: GraphNode): void {
    this.router.endNodeDrag();
    super.dragEnd(node);
  }

  override dragTo(node: GraphNode, x: number, y: number): void {
    const g = this.grid;
    const nx = g ? Math.round(x / g) * g : x, ny = g ? Math.round(y / g) * g : y;
    if (node.x === nx && node.y === ny) return;
    super.dragTo(node, nx, ny);
    this.router.moveNode(node);
  }

  /** Screen-space hit test for the selected link's attachment handles. */
  override linkHandleDragStart(sx: number, sy: number): boolean {
    const link = this.selectedEdge;
    if (this.readOnly || !link) return false;
    for (const source of [true, false]) {
      const node = source ? link.s : link.t;
      const handle = this.router.endpointHandle(link, source);
      const screen = { x: handle.x * this.viewport.k + this.viewport.x, y: handle.y * this.viewport.k + this.viewport.y };
      if (Math.hypot(sx - screen.x, sy - screen.y) <= 9) {
        this.router.beginEndpointDrag(link, source);
        return true;
      }
    }
    return false;
  }

  /** Begins moving the nearest eligible orthogonal segment of a link. */
  override linkDragStart(link: GraphLink, x: number, y: number): boolean {
    if (this.readOnly) return false;
    return this.router.beginSegmentDrag(link, x, y);
  }

  /** Moves the active segment perpendicularly and stores the resulting bends as waypoints. */
  override linkDragTo(x: number, y: number): void {
    this.router.moveLinkDrag(x, y);
  }

  /** Finishes a link drag and commits a layout change only if its route changed. */
  override linkDragEnd(): void {
    if (this.router.endLinkDrag()) {
      this.emitSelection();
      this.commit('layout');
    }
  }

  /** Recalculates the selected link using automatic routing. */
  resetSelectedRoute(): void {
    const link = this.selectedEdge;
    if (this.readOnly || !link) return;
    if (!this.router.reset(link)) return;
    this.emitSelection();
    this.commit('layout');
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
