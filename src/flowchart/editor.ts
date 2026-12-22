import type { KeyModifiers } from '../canvas/editor.js';
import type { DrawCommand } from '../canvas/scene.js';
import type { GraphData, GraphLink, GraphNode, NodeId } from '../core/types.js';
import { RoutedEditor } from '../routed/editor.js';
import { FlowRunner, type RunState } from './run.js';
import { flowNodeColor, flowNodes, runPathLink } from './scene.js';
import { createFlowShape } from './shape.js';
import { validateFlowchart, type FlowIssue } from './validate.js';

/** Kinds that `cycleKind` steps through (undefined = plain process box). */
const KIND_CYCLE: (string | undefined)[] = [undefined, 'start', 'end', 'decision', 'io'];

/** Editor for flowcharts: shaped boxes, labelled and routed links, snapping, auto-layout, validation and runs. */
export class FlowEditor extends RoutedEditor {
  readonly shape = createFlowShape();
  /** Nodes highlighted by the last `validate()`; cleared by the next edit (not by moving nodes or links). */
  flagged = new Set<NodeId>();

  /** Active run, or null. Any edit or reload ends it; moving nodes or links doesn't. */
  runner: FlowRunner | null = null;
  /** State of the active run as of its last move (null when no run is active); what the run highlighting shows. */
  get runState(): RunState | null { return this.lastRun; }
  private lastRun: RunState | null = null;
  private runListeners = new Set<(state: RunState) => void>();

  /**
   * Links that don't say otherwise get arrows (`directed: false` keeps a link plain).
   * A graph with any unpositioned node is arranged automatically.
   */
  override loadGraph(data: GraphData): void {
    super.loadGraph({ nodes: data.nodes, links: data.links.map(l => ({ ...l, directed: l.directed ?? true })) });
  }

  protected override loaded(data: GraphData): void {
    this.flagged.clear();
    this.runStop();
    super.loaded(data);
  }

  /** Sets how wide nodes grow before their titles wrap. Doesn't move nodes; routes follow the new sizes. */
  setMaxWidth(width: number): void {
    this.shape.maxWidth = width;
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

  protected override sceneAfterLink(out: DrawCommand[], l: GraphLink, index: number): void {
    runPathLink(out, this, this.lastRun, l, index);
  }

  protected override colorOf(n: GraphNode): string { return flowNodeColor(n, this.theme); }

  protected override sceneNodes(out: DrawCommand[], focus: GraphNode | null, near: Set<GraphNode>): void {
    flowNodes(out, this, focus, near, this.lastRun, this.flagged);
  }

  override keyDown(key: string, mods: KeyModifiers = {}): boolean {
    if (!mods.ctrl && (key === 'k' || key === 'K')) { this.cycleKind(); return true; }
    return super.keyDown(key, mods);
  }
}
