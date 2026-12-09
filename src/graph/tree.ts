import type { Graph } from '../core/graph.js';
import type { GraphNode } from '../core/types.js';

const GAP_X = 70;
const GAP_Y = 90;

/** Node `kind` that marks the root `treeLayout` starts from. */
export const ROOT_KIND = 'root';

/** Spanning forest used by the tree layout: the roots in layout order and each node's children. */
function spanningForest(graph: Graph): { roots: GraphNode[]; children: Map<GraphNode, GraphNode[]> } {
  const nodes = graph.nodes;
  const adj = new Map<GraphNode, GraphNode[]>();
  const incoming = new Set<GraphNode>();
  for (const n of nodes) adj.set(n, []);
  for (const l of graph.links) {
    adj.get(l.s)!.push(l.t);
    if (l.directed) incoming.add(l.t); else adj.get(l.t)!.push(l.s);
  }

  const degree = (n: GraphNode) => adj.get(n)!.length;
  const isRoot = (n: GraphNode) => n.kind === ROOT_KIND;
  const order = [...nodes].sort((a, b) =>
    Number(isRoot(b)) - Number(isRoot(a)) || Number(incoming.has(a)) - Number(incoming.has(b)) || degree(b) - degree(a));

  const seen = new Set<GraphNode>();
  const children = new Map<GraphNode, GraphNode[]>();
  const walk = (n: GraphNode) => {
    seen.add(n);
    const kids = adj.get(n)!.filter(k => !seen.has(k));
    for (const k of kids) seen.add(k);
    children.set(n, kids);
    kids.forEach(walk);
  };
  const roots: GraphNode[] = [];
  for (const root of order) {
    if (seen.has(root)) continue;
    roots.push(root);
    walk(root);
  }
  return { roots, children };
}

/** Root children up to which `arrange('auto')` draws a tree; more children are spread radially. */
const AUTO_TREE_MAX_CHILDREN = 2;

/**
 * The layout `arrange('auto')` uses: 'force' without a `root` node, 'tree' when the root has at most two children
 * in the spanning forest (a directed link into the root doesn't make a child), otherwise 'radial'.
 */
export function autoLayout(graph: Graph): 'force' | 'tree' | 'radial' {
  const { roots, children } = spanningForest(graph);
  const root = roots.find(n => n.kind === ROOT_KIND);
  if (!root) return 'force';
  return children.get(root)!.length <= AUTO_TREE_MAX_CHILDREN ? 'tree' : 'radial';
}

/** Everything below `node` in the tree that `treeLayout` would draw (not including `node`). */
export function treeDescendants(graph: Graph, node: GraphNode): GraphNode[] {
  const { children } = spanningForest(graph);
  const out: GraphNode[] = [];
  const collect = (n: GraphNode) => {
    for (const k of children.get(n) ?? []) { out.push(k); collect(k); }
  };
  collect(node);
  return out;
}

/**
 * Lays the graph out as a top-down tree (a forest when it has several components).
 * Roots are nodes marked with kind `root`, then nodes without incoming directed links, then the best-connected node of each component;
 * links that don't belong to the spanning tree are simply drawn across.
 */
export function treeLayout(
  graph: Graph, skip: (n: GraphNode) => boolean = () => false, width: (n: GraphNode) => number = () => 0,
): void {
  const { roots, children } = spanningForest(graph);

  const placeTree = (root: GraphNode, offset: number): number => {
    let next = offset;
    const walk = (n: GraphNode, depth: number): number => {
      const kids = children.get(n)!;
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

  let offset = 0;
  for (const root of roots) offset = placeTree(root, offset) + GAP_X;
}

const RADIAL_STEP = 140;

/**
 * Lays the graph out radially: each root sits in the middle of its own area, its children are spread evenly around it,
 * and deeper nodes fan out inside their parent's sector, away from the root. Uses the same spanning forest as `treeLayout`.
 */
export function radialLayout(
  graph: Graph, skip: (n: GraphNode) => boolean = () => false, width: (n: GraphNode) => number = () => 0,
): void {
  const { roots, children } = spanningForest(graph);
  const leaves = new Map<GraphNode, number>();
  const countLeaves = (n: GraphNode): number => {
    const kids = children.get(n)!;
    const c = kids.length ? kids.reduce((sum, k) => sum + countLeaves(k), 0) : 1;
    leaves.set(n, c);
    return c;
  };

  let offset = 0;
  for (const root of roots) {
    countLeaves(root);
    const angle = new Map<GraphNode, number>();
    const levels: GraphNode[][] = [];
    const place = (n: GraphNode, depth: number, from: number, to: number, even: boolean) => {
      (levels[depth] ??= []).push(n);
      angle.set(n, (from + to) / 2);
      const kids = children.get(n)!;
      const total = kids.reduce((sum, k) => sum + (even ? 1 : leaves.get(k)!), 0);
      let a = from;
      for (const k of kids) {
        const span = (to - from) * (even ? 1 : leaves.get(k)!) / total;
        place(k, depth + 1, a, a + span, false);
        a += span;
      }
    };
    place(root, 0, -Math.PI / 2, 3 * Math.PI / 2, true);

    // Each ring is pushed out until neighbouring nodes at that depth no longer overlap.
    const radius: number[] = [0];
    for (let d = 1; d < levels.length; d++) {
      let r = radius[d - 1] + RADIAL_STEP;
      const ring = [...levels[d]].sort((a, b) => angle.get(a)! - angle.get(b)!);
      ring.forEach((n, i) => {
        const next = ring[(i + 1) % ring.length];
        if (next === n) return;
        let gap = angle.get(next)! - angle.get(n)!;
        if (gap <= 0) gap += 2 * Math.PI;
        r = Math.max(r, (width(n) / 2 + width(next) / 2 + GAP_X / 2) / gap);
      });
      radius[d] = r;
    }

    const extent = radius[radius.length - 1] + (width(root) + GAP_X) / 2;
    const cx = offset + extent;
    levels.forEach((ring, d) => {
      for (const n of ring) {
        if (skip(n)) continue;
        n.x = cx + Math.cos(angle.get(n)!) * radius[d];
        n.y = Math.sin(angle.get(n)!) * radius[d];
        n.vx = n.vy = 0;
      }
    });
    offset = cx + extent + GAP_X;
  }
}
