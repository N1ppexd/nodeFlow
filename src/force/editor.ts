import { Editor } from '../canvas/editor';
import type { GraphNode, NodeId } from '../core/types';
import { circleShape } from './shape';
import { Simulation, type Forces } from './simulation';
import { treeLayout, ROOT_KIND } from './tree';

export type ArrangeLayout = 'force' | 'circle' | 'tree';

/** Editor for physics-laid-out graphs: nodes repel, links pull, and layout settles by itself. */
export class ForceEditor extends Editor {
  readonly shape = circleShape;
  readonly sim = new Simulation(this.graph);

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

  /** Arranges nodes once, even while physics is off: 'force' settles the simulation, 'circle' spreads them on a ring. Pinned nodes stay put. */
  arrange(layout: ArrangeLayout = 'force'): void {
    const nodes = this.graph.nodes.filter(n => !n.pinned);
    if (layout === 'tree') {
      treeLayout(this.graph, n => !!n.pinned);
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
    this.emitChange();
  }

  /** Marks a node as the tree root used by `arrange('tree')` (only one at a time); pass `null`, or the current root, to clear it. */
  setRoot(id: NodeId | null): void {
    for (const n of this.graph.nodes) {
      if (n.kind === ROOT_KIND && n.id !== id) this.updateNode(n.id, { kind: null });
    }
    const node = id === null ? undefined : this.graph.nodes.find(n => n.id === id);
    if (node) this.updateNode(node.id, { kind: node.kind === ROOT_KIND ? null : ROOT_KIND });
  }

  togglePin(node: GraphNode): void {
    node.pinned = !node.pinned;
    this.emitChange();
  }

  protected override relayout(strength: number): void {
    this.sim.reheat(strength);
  }

  override dragStart(_node: GraphNode): void {
    this.sim.reheat(.3);
  }

  protected override nodeDoubleClick(node: GraphNode): void {
    this.togglePin(node);
  }
}
