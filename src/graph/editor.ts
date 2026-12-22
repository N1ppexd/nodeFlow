import { Editor } from '../canvas/editor.js';
import { reachOf } from '../canvas/note.js';
import type { DrawCommand } from '../canvas/scene.js';
import { forceNodeColor, forceNodes } from './scene.js';
import type { GraphData, GraphNode, NodeId } from '../core/types.js';
import { DEFAULT_LOOK, shapeFor, type NodeLook } from './shape.js';
import { Simulation, type Forces } from './simulation.js';
import { autoLayout, radialLayout, treeDescendants, treeLayout, ROOT_KIND } from './tree.js';

/** 'auto' picks 'tree', 'radial' or 'force' from the graph's shape (see `arrange`). */
export type ArrangeLayout = 'force' | 'circle' | 'tree' | 'radial' | 'auto';

/** Editor for physics-laid-out graphs: nodes repel, links pull, and layout settles by itself. */
export class ForceEditor extends Editor {
  /** How nodes are drawn (silhouette and fill style); the renderer reads it every frame. */
  look: NodeLook = { ...DEFAULT_LOOK };

  get shape() { return shapeFor(this.look.shape, this.look.radiusScale, this.look.maxWidth); }
  readonly sim = new Simulation(this.graph);

  constructor(...args: ConstructorParameters<typeof Editor>) {
    super(...args);
    this.graph.multi = true;
  }

  setForces(forces: Partial<Forces>): void {
    Object.assign(this.sim.forces, forces);
    this.sim.reheat(.5);
  }

  /** Turns the physics on or off. Off freezes nodes in place (dragging still works), handy for drawing networks by hand. */
  setPhysics(on: boolean): void {
    if (this.sim.enabled === on) return;
    this.sim.enabled = on;
    if (on) this.sim.reheat(.5);
    else for (const n of this.graph.nodes) n.vx = n.vy = 0;
  }

  /**
   * Arranges nodes once, even while physics is off: 'force' settles the simulation, 'circle' spreads them on a ring,
   * 'tree' and 'radial' lay out the tree from the root. 'auto' uses 'tree' when the root has at most two children,
   * 'radial' when it has more and 'force' when there is no root. Pinned nodes stay put; the view is fitted afterwards.
   */
  arrange(requested: ArrangeLayout = 'force'): void {
    const layout = requested === 'auto' ? autoLayout(this.graph) : requested;
    const nodes = this.graph.nodes.filter(n => !n.pinned);
    const tree = { skip: (n: GraphNode) => n.pinned, width: (n: GraphNode) => this.shape.size(n).w, reach: (n: GraphNode) => reachOf(n, this.shape) };
    if (layout === 'tree') {
      treeLayout(this.graph, tree);
    } else if (layout === 'radial') {
      radialLayout(this.graph, tree);
    } else if (layout === 'circle') {
      const r = Math.max(90, nodes.length * 26 / (2 * Math.PI));
      nodes.forEach((n, i) => {
        const a = (i / nodes.length) * 2 * Math.PI - Math.PI / 2;
        n.x = Math.cos(a) * r; n.y = Math.sin(a) * r; n.vx = n.vy = 0;
      });
    } else {
      const was = this.sim.enabled;
      this.sim.enabled = true;
      this.sim.alpha = 1;
      for (let i = 0; i < 400; i++) this.sim.tick();
      this.sim.enabled = was;
      if (!was) for (const n of this.graph.nodes) n.vx = n.vy = 0;
    }
    this.fitView();
    this.commit('layout');
  }

  /** Marks a node as the tree root used by `arrange('tree')` (only one at a time); pass `null`, or the current root, to clear it. With `requireRoot` the root can only be moved, never cleared. */
  setRoot(id: NodeId | null): void {
    const target = id === null ? undefined : this.graph.nodes.find(n => n.id === id);
    if (this.requireRoot && (!target || target.kind === ROOT_KIND)) return;
    this.batch(() => {
      for (const n of this.graph.nodes) {
        if (n.kind === ROOT_KIND && n.id !== id) this.updateNode(n.id, { kind: null });
      }
      if (target) this.updateNode(target.id, { kind: target.kind === ROOT_KIND ? null : ROOT_KIND });
    });
  }

  /** Keeps a root in the graph at all times: when it is deleted another node is promoted, and an empty graph gets a new root node. */
  setRequireRoot(on: boolean): void {
    if (this.requireRoot === on) return;
    this.requireRoot = on;
    if (on && this.ensureRoot()) this.commit('edit');
  }

  private requireRoot = false;

  /** Returns true when it had to change the graph. */
  private ensureRoot(): boolean {
    const { nodes } = this.graph;
    if (nodes.some(n => n.kind === ROOT_KIND)) return false;
    const empty = !nodes.length;
    const node = nodes[0] ?? this.graph.addNode({ x: 0, y: 0 });
    if (empty) node.label = 'Root';
    node.kind = ROOT_KIND;
    return true;
  }

  protected override loaded(): void {
    if (this.requireRoot) this.ensureRoot();
  }

  /** While physics runs, nodes it moves keep their current place: the history restores only pinned nodes' positions. */
  protected override restoreData(data: GraphData): void {
    if (!this.sim.enabled) return super.restoreData(data);
    const now = new Map(this.graph.nodes.map(n => [n.id, n]));
    super.restoreData({
      ...data,
      nodes: data.nodes.map(d => {
        const n = now.get(d.id);
        return n && !d.pinned ? { ...d, x: n.x, y: n.y } : d;
      }),
    });
  }

  protected override afterEdit(): void {
    if (this.requireRoot) this.ensureRoot();
  }

  togglePin(node: GraphNode): void {
    node.pinned = !node.pinned;
    this.commit('layout');
  }

  protected override colorOf(n: GraphNode): string { return forceNodeColor(n, this.look, this.theme); }

  protected override sceneNodes(out: DrawCommand[], focus: GraphNode | null, near: Set<GraphNode>): void {
    forceNodes(out, this, focus, near);
  }

  protected override relayout(strength: number): void {
    this.sim.reheat(strength);
  }

  /** Moving a node carries everything below it in the tree (see `treeLayout`); holding Alt while grabbing moves only that node. Pinned nodes stay put. */
  dragSubtree = false;

  private carried: GraphNode[] = [];

  protected override dragStart(node: GraphNode, alone = false): void {
    super.dragStart(node, alone);
    this.carried = this.dragSubtree && !alone ? treeDescendants(this.graph, node).filter(n => !n.pinned) : [];
    this.sim.reheat(.3);
  }

  protected override dragTo(node: GraphNode, x: number, y: number): void {
    const dx = x - node.x, dy = y - node.y;
    super.dragTo(node, x, y);
    for (const n of this.carried) { n.x += dx; n.y += dy; }
  }

  protected override dragEnd(node: GraphNode): void {
    this.carried = [];
    super.dragEnd(node);
  }

  protected override nodeDoubleClick(node: GraphNode): void {
    this.togglePin(node);
  }
}
