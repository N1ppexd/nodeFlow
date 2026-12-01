import type { Graph } from '../core/graph';
import type { GraphNode } from '../core/types';

const GAP_X = 70;
const GAP_Y = 90;

/** Node `kind` that marks the root `treeLayout` starts from. */
export const ROOT_KIND = 'root';

/**
 * Lays the graph out as a top-down tree (a forest when it has several components).
 * Roots are nodes marked with kind `root`, then nodes without incoming directed links, then the best-connected node of each component;
 * links that don't belong to the spanning tree are simply drawn across.
 */
export function treeLayout(
  graph: Graph, skip: (n: GraphNode) => boolean = () => false, width: (n: GraphNode) => number = () => 0,
): void {
  const nodes = graph.nodes;
  const adj = new Map<GraphNode, GraphNode[]>();
  const incoming = new Set<GraphNode>();
  for (const n of nodes) adj.set(n, []);
  for (const l of graph.links) {
    adj.get(l.s)!.push(l.t);
    if (l.directed) incoming.add(l.t); else adj.get(l.t)!.push(l.s);
  }

  const seen = new Set<GraphNode>();
  const placeTree = (root: GraphNode, offset: number): number => {
    let next = offset;
    const walk = (n: GraphNode, depth: number): number => {
      seen.add(n);
      const kids = adj.get(n)!.filter(k => !seen.has(k));
      for (const k of kids) seen.add(k);
      const xs = kids.map(k => walk(k, depth + 1));
      let x: number;
      if (xs.length) x = (xs[0] + xs[xs.length - 1]) / 2;
      else { const slot = width(n) + GAP_X; x = next + slot / 2; next += slot; }
      if (!skip(n)) { n.x = x; n.y = depth * GAP_Y; n.vx = n.vy = 0; }
      return x;
    };
    walk(root, 0);
    return next;
  };

  const degree = (n: GraphNode) => adj.get(n)!.length;
  const isRoot = (n: GraphNode) => n.kind === ROOT_KIND;
  const order = [...nodes].sort((a, b) =>
    Number(isRoot(b)) - Number(isRoot(a)) || Number(incoming.has(a)) - Number(incoming.has(b)) || degree(b) - degree(a));
  let offset = 0;
  for (const root of order) {
    if (seen.has(root)) continue;
    offset = placeTree(root, offset) + GAP_X;
  }
}
