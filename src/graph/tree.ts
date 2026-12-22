import type { Graph } from '../core/graph.js';
import { ROOT_KIND, type GraphNode } from '../core/types.js';
import type { Reach } from '../canvas/note.js';

const GAP_X = 70;
const GAP_Y = 90;
/** Least space between a note and other nodes and notes. */
const NOTE_GAP = 16;

/** What the tree layouts need to know about nodes. */
export interface TreeLayoutOptions {
  /** Nodes that stay where they are. */
  skip?: (n: GraphNode) => boolean;
  /** A node's own width, without its notes. */
  width?: (n: GraphNode) => number;
  /** How far a node and its notes reach from the node's centre. */
  reach?: (n: GraphNode) => Reach;
}

const NO_REACH: Reach = { left: 0, right: 0, top: 0, bottom: 0 };

export { ROOT_KIND };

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
export function treeLayout(graph: Graph, { skip = () => false, reach = () => NO_REACH }: Omit<TreeLayoutOptions, 'width'> = {}): void {
  const { roots, children } = spanningForest(graph);
  const rowY = treeRows(roots, children, reach);

  const placeTree = (root: GraphNode, offset: number): number => {
    let next = offset;
    const shift = (n: GraphNode, by: number) => {
      if (!skip(n)) n.x += by;
      for (const k of children.get(n)!) shift(k, by);
    };
    const walk = (n: GraphNode, depth: number): number => {
      const kids = children.get(n)!, start = next;
      const xs = kids.map(k => walk(k, depth + 1));
      const { left, right } = reach(n);
      let x: number;
      if (xs.length) {
        x = (xs[0] + xs[xs.length - 1]) / 2;
        if (n.notes.length) {
          // A parent sits over its children, but its notes may hang out past them on either side
          const by = Math.max(0, start + GAP_X / 2 + left - x);
          if (by) { for (const k of kids) shift(k, by); x += by; next += by; }
          next = Math.max(next, x + right + GAP_X / 2);
        }
      } else { x = next + GAP_X / 2 + left; next = x + right + GAP_X / 2; }
      if (!skip(n)) { n.x = x; n.y = rowY[depth]; n.vx = n.vy = 0; }
      return x;
    };
    walk(root, 0);
    return next;
  };

  let offset = 0;
  for (const root of roots) offset = placeTree(root, offset) + GAP_X;
}

/** Height of each row of the tree: evenly spaced, with more room below or above rows whose notes need it. */
function treeRows(roots: GraphNode[], children: Map<GraphNode, GraphNode[]>, reach: (n: GraphNode) => Reach): number[] {
  const rows: number[] = [];
  let row = roots, above: GraphNode[] = [];
  while (row.length) {
    const noted = [...above, ...row].some(n => n.notes.length);
    const needed = noted ? Math.max(...above.map(n => reach(n).bottom), 0) + Math.max(...row.map(n => reach(n).top)) + NOTE_GAP : 0;
    rows.push(rows.length ? rows[rows.length - 1] + Math.max(GAP_Y, needed) : 0);
    above = row;
    row = row.flatMap(n => children.get(n)!);
  }
  return rows;
}

const RADIAL_STEP = 140;

/** A node on its ring, relative to the root, with the room it needs. */
interface Placed { x: number; y: number; reach: Reach; noted: boolean }

/** Whether two nodes come too close because of a note on either of them. */
const notesClash = (a: Placed, b: Placed): boolean => (a.noted || b.noted)
  && a.x + a.reach.right + NOTE_GAP > b.x - b.reach.left && b.x + b.reach.right + NOTE_GAP > a.x - a.reach.left
  && a.y + a.reach.bottom + NOTE_GAP > b.y - b.reach.top && b.y + b.reach.bottom + NOTE_GAP > a.y - a.reach.top;

/**
 * Lays the graph out radially: each root sits in the middle of its own area, its children are spread evenly around it,
 * and deeper nodes fan out inside their parent's sector, away from the root. Uses the same spanning forest as `treeLayout`.
 */
export function radialLayout(graph: Graph, { skip = () => false, width = () => 0, reach = () => NO_REACH }: TreeLayoutOptions = {}): void {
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

    const on = (n: GraphNode, r: number): Placed =>
      ({ x: Math.cos(angle.get(n)!) * r, y: Math.sin(angle.get(n)!) * r, reach: reach(n), noted: n.notes.length > 0 });

    // Each ring is pushed out until neighbouring nodes at that depth no longer overlap, and their notes don't either.
    const radius: number[] = [0];
    const placed = [on(root, 0)];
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
      let here = ring.map(n => on(n, r));
      while (here.some((a, i) => placed.some(b => notesClash(a, b)) || here.some((b, j) => j > i && notesClash(a, b)))) {
        r = Math.max(r + 10, r * 1.03);
        here = ring.map(n => on(n, r));
      }
      placed.push(...here);
      radius[d] = r;
    }

    const extent = Math.max(radius[radius.length - 1] + (width(root) + GAP_X) / 2,
      ...placed.filter(p => p.noted).map(p => Math.max(p.x + p.reach.right, p.reach.left - p.x) + GAP_X / 2));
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
