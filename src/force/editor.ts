import { Editor } from '../canvas/editor';
import type { GraphNode } from '../core/types';
import { circleShape } from './shape';
import { Simulation, type Forces } from './simulation';

/** Editor for physics-laid-out graphs: nodes repel, links pull, and layout settles by itself. */
export class ForceEditor extends Editor {
  readonly shape = circleShape;
  readonly sim = new Simulation(this.graph);

  setForces(forces: Partial<Forces>): void {
    Object.assign(this.sim.forces, forces);
    this.sim.reheat(.5);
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
