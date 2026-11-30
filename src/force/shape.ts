import type { GraphNode } from '../core/types';
import type { NodeShape } from '../canvas/editor';

/** Circle radius (grows with the number of links). */
export const nodeRadius = (n: GraphNode): number => 5 + Math.sqrt(n.deg) * 2.5;

export const circleShape: NodeShape = {
  size(n) {
    const d = nodeRadius(n) * 2;
    return { w: d, h: d };
  },
  hit: (n, x, y) => Math.hypot(n.x - x, n.y - y) <= nodeRadius(n) + 2,
  boundary(n, tx, ty) {
    const dx = tx - n.x, dy = ty - n.y;
    if (dx === 0 && dy === 0) return { x: n.x, y: n.y };
    const scale = nodeRadius(n) / Math.hypot(dx, dy);
    return { x: n.x + dx * scale, y: n.y + dy * scale };
  },
};
