import type { Graph } from '../core/graph.js';
import type { GraphNode } from '../core/types.js';

export interface Forces {
  /** Strength of node-to-node repulsion. */
  repel: number;
  /** Rest length of links. */
  linkDistance: number;
  /** Spring stiffness of links. */
  linkStrength: number;
  /** Pull towards the origin. */
  centerStrength: number;
}

export const DEFAULT_FORCES: Forces = {
  repel: 900,
  linkDistance: 90,
  linkStrength: 0.03,
  centerStrength: 0.008,
};

/** Force simulation: pairwise repulsion, link springs, centering pull, damped integration. */
export class Simulation {
  alpha = 1; // "heat"; cools toward a floor
  forces: Forces = { ...DEFAULT_FORCES };
  /** When false the layout is frozen and nodes only move when dragged. */
  enabled = true;

  constructor(private graph: Graph) {}

  reheat(a = 1): void {
    if (this.enabled) this.alpha = Math.max(this.alpha, a);
  }

  tick(dragged: GraphNode | null = null): void {
    if (!this.enabled) return;
    const { nodes, links } = this.graph;
    const a = this.alpha;
    const { repel, linkDistance, linkStrength, centerStrength } = this.forces;

    // O(n^2) repulsion; fine up to a couple of thousand nodes
    for (let i = 0; i < nodes.length; i++) {
      const p = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const q = nodes[j];
        let dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy;
        if (d2 < 1) { dx = Math.random() - .5; dy = Math.random() - .5; d2 = 1; }
        const d = Math.sqrt(d2), f = repel / d2 * a;
        const fx = dx / d * f, fy = dy / d * f;
        p.vx -= fx; p.vy -= fy; q.vx += fx; q.vy += fy;
      }
    }

    for (const l of links) {
      const dx = l.t.x - l.s.x, dy = l.t.y - l.s.y, d = Math.hypot(dx, dy) || 1;
      const f = (d - linkDistance) * linkStrength * 10 * a / d;
      l.s.vx += dx * f; l.s.vy += dy * f; l.t.vx -= dx * f; l.t.vy -= dy * f;
    }

    for (const n of nodes) {
      n.vx -= n.x * centerStrength * a; n.vy -= n.y * centerStrength * a;
      if (n.pinned || n === dragged) { n.vx = n.vy = 0; continue; }
      n.vx *= .6; n.vy *= .6;
      n.x += n.vx; n.y += n.vy;
    }

    this.alpha = Math.max(a * .995, dragged ? .3 : 0.02);
  }
}
