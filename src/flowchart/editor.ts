import { Editor } from '../canvas/editor';
import type { GraphData, GraphNode, NodeId } from '../core/types';
import { layeredLayout, type FlowDirection } from './layout';
import { flowShape } from './shape';
import { validateFlowchart, type FlowIssue } from './validate';

/** Kinds that `cycleKind` steps through (undefined = plain process box). */
const KIND_CYCLE: (string | undefined)[] = [undefined, 'start', 'end', 'decision', 'io'];

/** Editor for flowcharts: no physics, shaped boxes, labelled links, snapping, auto-layout and validation. */
export class FlowEditor extends Editor {
  readonly shape = flowShape;
  /** Dragged nodes snap to this grid size in world units; 0 turns snapping off. */
  grid = 10;
  /** Nodes highlighted by the last `validate()`; cleared by the next edit. */
  flagged = new Set<NodeId>();

  constructor() {
    super();
    this.defaultDirected = true;
  }

  /** A graph with any unpositioned node is arranged automatically. */
  override loadGraph(data: GraphData): void {
    super.loadGraph(data);
    this.flagged.clear();
    if (data.nodes.some(n => n.x == null || n.y == null)) this.arrange('TB');
  }

  /** Arranges all nodes in layers following link direction (source -> target). */
  autoLayout(direction: FlowDirection = 'TB'): void {
    this.arrange(direction);
    this.emitChange();
  }

  private arrange(direction: FlowDirection): void {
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
    this.flagged.clear();
  }

  protected override emitChange(): void {
    this.flagged.clear();
    super.emitChange();
  }

  override dragTo(node: GraphNode, x: number, y: number): void {
    const g = this.grid;
    super.dragTo(node, g ? Math.round(x / g) * g : x, g ? Math.round(y / g) * g : y);
  }

  protected override nodeDoubleClick(node: GraphNode): void {
    this.select(node);
    this.renameSelected();
  }

  override doubleClick(sx: number, sy: number): void {
    if (this.readOnly) return;
    const edge = this.pickNode(sx, sy) ? null : this.pickEdge(sx, sy);
    if (edge) {
      this.select(null, edge);
      this.labelSelectedEdge();
    } else super.doubleClick(sx, sy);
  }

  override keyDown(key: string): boolean {
    if (key === 'k' || key === 'K') { this.cycleKind(); return true; }
    if (key === 'l' || key === 'L') { this.labelSelectedEdge(); return true; }
    return super.keyDown(key);
  }
}
