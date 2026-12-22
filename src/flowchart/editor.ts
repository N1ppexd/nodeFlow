import { Editor, type KeyModifiers, type Point } from '../canvas/editor.js';
import { sizeWithNotes } from '../canvas/note.js';
import type { DrawCommand } from '../canvas/scene.js';
import { flowNodeColor, flowNodes, linkHandles, runPathLink } from './scene.js';
import type { GraphData, GraphLink, GraphNode, NodeId } from '../core/types.js';
import { layeredLayout, type FlowDirection } from './layout.js';
import { FlowRouter } from './router.js';
import { FlowRunner, type RunState } from './run.js';
import { createFlowShape } from './shape.js';
import { validateFlowchart, type FlowIssue } from './validate.js';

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
  /** State of the active run as of its last move (null when no run is active); what the run highlighting shows. */
  get runState(): RunState | null { return this.lastRun; }
  private lastRun: RunState | null = null;
  protected override readonly screenSizedScene = false;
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
  }

  protected override loaded(data: GraphData): void {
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
    layeredLayout(this.graph, n => sizeWithNotes(n, this.shape), { direction });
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
    this.lastRun = this.runner ? state : null;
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

  protected override dragStart(node: GraphNode, alone = false): void {
    super.dragStart(node, alone);
    // Reconnect from the drag-start route, not from bends produced by earlier pointer moves.
    this.router.beginNodeDrag(node);
  }

  protected override dragEnd(node: GraphNode): void {
    this.router.endNodeDrag();
    super.dragEnd(node);
  }

  protected override dragTo(node: GraphNode, x: number, y: number): void {
    const g = this.grid;
    const nx = g ? Math.round(x / g) * g : x, ny = g ? Math.round(y / g) * g : y;
    if (node.x === nx && node.y === ny) return;
    super.dragTo(node, nx, ny);
    this.router.moveNode(node);
  }

  /** Hit test for the selected link's attachment handles. */
  protected override linkHandleDragStart(x: number, y: number, tolerance: number): boolean {
    const link = this.selectedEdge;
    if (!link) return false;
    for (const source of [true, false]) {
      const handle = this.router.endpointHandle(link, source);
      if (Math.hypot(x - handle.x, y - handle.y) <= tolerance) {
        this.router.beginEndpointDrag(link, source);
        return true;
      }
    }
    return false;
  }

  /** Begins moving the nearest eligible orthogonal segment of a link. */
  protected override linkDragStart(link: GraphLink, x: number, y: number): boolean {
    return this.router.beginSegmentDrag(link, x, y);
  }

  /** Moves the active segment perpendicularly and stores the resulting bends as waypoints. */
  protected override linkDragTo(x: number, y: number): void {
    this.router.moveLinkDrag(x, y);
  }

  /** Finishes a link drag and commits a layout change only if its route changed. */
  protected override linkDragEnd(): void {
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

  protected override sceneLinkText(l: GraphLink): string {
    return l.label ?? '';
  }

  protected override sceneAfterLink(out: DrawCommand[], l: GraphLink, index: number): void {
    runPathLink(out, this, this.lastRun, l, index);
  }

  protected override colorOf(n: GraphNode): string { return flowNodeColor(n, this.theme); }

  protected override sceneNodes(out: DrawCommand[], focus: GraphNode | null, near: Set<GraphNode>): void {
    flowNodes(out, this, focus, near, this.lastRun, this.flagged);
  }

  /** The selected link's endpoint handles, where gestures grab them; hidden while read-only. */
  protected override sceneOverlay(out: DrawCommand[]): void {
    const link = this.selectedEdge;
    if (!link || this.readOnly) return;
    const handles = [this.router.endpointHandle(link, true), this.router.endpointHandle(link, false)];
    linkHandles(out, this, this.graph.links.indexOf(link), handles);
  }

  protected override nodeDoubleClick(node: GraphNode): void {
    this.select(node);
    this.renameSelected();
  }

  protected override doubleClick(sx: number, sy: number): void {
    if (this.readOnly) return;
    const edge = this.pickNote(sx, sy) || this.pickNode(sx, sy) ? null : this.pickEdge(sx, sy);
    if (edge) {
      this.select(null, edge);
      this.labelSelectedEdge();
    } else super.doubleClick(sx, sy);
  }

  override keyDown(key: string, mods: KeyModifiers = {}): boolean {
    if (mods.ctrl) return super.keyDown(key, mods);
    if (key === 'u' || key === 'U') { this.resetSelectedRoute(); return true; }
    if (key === 'k' || key === 'K') { this.cycleKind(); return true; }
    if (key === 'l' || key === 'L') { this.labelSelectedEdge(); return true; }
    return super.keyDown(key, mods);
  }
}
