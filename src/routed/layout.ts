import type { Graph } from '../core/graph.js';
import type { GraphLink, GraphNode } from '../core/types.js';

/** Flow direction for auto-layout: top to bottom, or left to right. */
export type FlowDirection = 'TB' | 'LR';

export interface LayoutOptions {
  /** TB: flow runs top to bottom, LR: left to right. Default TB. */
  direction?: FlowDirection;
  /** Space between layers. */
  layerGap?: number;
  /** Space between nodes within a layer. */
  nodeGap?: number;
  /** Links that run against the flow, e.g. from a subclass up to its superclass: their target comes first. Default: none. */
  reversed?: (l: GraphLink) => boolean;
  /** Lines nodes up with the ones they are linked to, instead of centring every layer. Default false. */
  align?: boolean;
}

/**
 * Layered (flowchart-style) layout. Link direction is source -> target.
 * Cycles are broken by ignoring back edges; layers use the longest path from the start nodes;
 * order within layers is improved with barycenter sweeps. Positions are centred on the origin.
 */
export function layeredLayout(
  graph: Pick<Graph, 'nodes' | 'links'>,
  sizeOf: (n: GraphNode) => { w: number; h: number },
  opts: LayoutOptions = {},
): void {
  const { direction = 'TB', layerGap = 70, nodeGap = 40, reversed, align = false } = opts;
  const nodes = graph.nodes;
  if (!nodes.length) return;

  const out = new Map<GraphNode, GraphNode[]>(nodes.map(n => [n, []]));
  const hasIncoming = new Set<GraphNode>();
  for (const l of graph.links) {
    if (l.s === l.t) continue;
    const [from, to] = reversed?.(l) ? [l.t, l.s] : [l.s, l.t];
    out.get(from)!.push(to); hasIncoming.add(to);
  }

  // Keep only edges that don't close a cycle
  const dag = new Map<GraphNode, GraphNode[]>(nodes.map(n => [n, []]));
  const state = new Map<GraphNode, 1 | 2>(); // 1 = on DFS stack, 2 = finished
  const visit = (u: GraphNode) => {
    state.set(u, 1);
    for (const v of out.get(u)!) {
      const s = state.get(v);
      if (s === 1) continue;
      dag.get(u)!.push(v);
      if (!s) visit(v);
    }
    state.set(u, 2);
  };
  nodes.filter(n => !hasIncoming.has(n)).forEach(n => { if (!state.has(n)) visit(n); });
  nodes.forEach(n => { if (!state.has(n)) visit(n); });

  // Longest-path layering (Kahn's algorithm)
  const indeg = new Map<GraphNode, number>(nodes.map(n => [n, 0]));
  dag.forEach(vs => vs.forEach(v => indeg.set(v, indeg.get(v)! + 1)));
  const layerOf = new Map<GraphNode, number>(nodes.map(n => [n, 0]));
  const queue = nodes.filter(n => indeg.get(n) === 0);
  for (let i = 0; i < queue.length; i++) {
    const u = queue[i];
    for (const v of dag.get(u)!) {
      layerOf.set(v, Math.max(layerOf.get(v)!, layerOf.get(u)! + 1));
      indeg.set(v, indeg.get(v)! - 1);
      if (indeg.get(v) === 0) queue.push(v);
    }
  }
  const layers: GraphNode[][] = [];
  nodes.forEach(n => (layers[layerOf.get(n)!] ??= []).push(n));

  // Reduce crossings: order each layer by the average position of its neighbours in the adjacent layer
  const preds = new Map<GraphNode, GraphNode[]>(nodes.map(n => [n, []]));
  dag.forEach((vs, u) => vs.forEach(v => preds.get(v)!.push(u)));
  const index = new Map<GraphNode, number>();
  const reindex = () => layers.forEach(layer => layer.forEach((n, i) => index.set(n, i)));
  const sweep = (layer: GraphNode[], neighbours: Map<GraphNode, GraphNode[]>) => {
    const key = (n: GraphNode) => {
      const ns = neighbours.get(n)!;
      return ns.length ? ns.reduce((sum, m) => sum + index.get(m)!, 0) / ns.length : index.get(n)!;
    };
    const keys = new Map(layer.map(n => [n, key(n)]));
    layer.sort((a, b) => keys.get(a)! - keys.get(b)!);
    reindex();
  };
  reindex();
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 1; i < layers.length; i++) sweep(layers[i], preds);
    for (let i = layers.length - 2; i >= 0; i--) sweep(layers[i], dag);
  }

  // Coordinates: "main" runs along the flow, "cross" runs across it
  const tb = direction === 'TB';
  const mainSize = (n: GraphNode) => (tb ? sizeOf(n).h : sizeOf(n).w);
  const crossSize = (n: GraphNode) => (tb ? sizeOf(n).w : sizeOf(n).h);
  const layerMain = layers.map(layer => Math.max(...layer.map(mainSize)));
  const totalMain = layerMain.reduce((a, b) => a + b, 0) + layerGap * (layers.length - 1);

  let mainOffset = -totalMain / 2;
  layers.forEach((layer, li) => {
    const main = mainOffset + layerMain[li] / 2;
    const totalCross = layer.reduce((a, n) => a + crossSize(n), 0) + nodeGap * (layer.length - 1);
    let cross = -totalCross / 2;
    for (const n of layer) {
      const c = cross + crossSize(n) / 2;
      n.x = tb ? c : main;
      n.y = tb ? main : c;
      n.vx = n.vy = 0;
      cross += crossSize(n) + nodeGap;
    }
    mainOffset += layerMain[li] + layerGap;
  });
  if (align) {
    const axis = tb ? 'x' : 'y';
    const at = new Map(nodes.map(n => [n, n[axis]])), size = new Map(nodes.map(n => [n, crossSize(n)]));
    alignLayers(layers, at, preds, dag, (a, b) => (size.get(a)! + size.get(b)!) / 2 + nodeGap, n => size.get(n)!);
    at.forEach((c, n) => { n[axis] = c; });
  }
}

/** Moves the nodes of each layer towards the ones they are linked to, keeping their order and spacing; the result is centred on 0. */
function alignLayers(
  layers: GraphNode[][], at: Map<GraphNode, number>, preds: Map<GraphNode, GraphNode[]>, succs: Map<GraphNode, GraphNode[]>,
  spacing: (a: GraphNode, b: GraphNode) => number, size: (n: GraphNode) => number,
): void {
  const settle = (layer: GraphNode[], neighbours: (n: GraphNode) => GraphNode[]) => {
    const wanted = layer.map(n => {
      const ns = neighbours(n);
      // A node without neighbours on this side stays, but gives way to the others
      return ns.length ? { at: ns.reduce((sum, m) => sum + at.get(m)!, 0) / ns.length, weight: ns.length } : { at: at.get(n)!, weight: .1 };
    });
    fitInOrder(wanted, layer.map((n, i) => (i ? spacing(layer[i - 1], n) : 0))).forEach((c, i) => at.set(layer[i], c));
  };
  for (let pass = 0; pass < 6; pass++) {
    for (const layer of layers) settle(layer, n => preds.get(n)!);
    for (const layer of [...layers].reverse()) settle(layer, n => succs.get(n)!);
  }
  for (const layer of layers) settle(layer, n => [...preds.get(n)!, ...succs.get(n)!]);
  const all = layers.flat();
  const middle = (Math.min(...all.map(n => at.get(n)! - size(n) / 2)) + Math.max(...all.map(n => at.get(n)! + size(n) / 2))) / 2;
  all.forEach(n => at.set(n, at.get(n)! - middle));
}

/** The positions closest to the wanted ones (by weighted least squares) that keep the order and leave at least `gaps[i]` before item i. */
function fitInOrder(wanted: { at: number; weight: number }[], gaps: number[]): number[] {
  // Without the gaps this is isotonic regression: neighbours that would overlap are pooled and share their mean
  let offset = 0;
  const offsets = gaps.map(g => (offset += g));
  const pools: { mean: number; weight: number; count: number }[] = [];
  wanted.forEach(({ at, weight }, i) => {
    let pool = { mean: at - offsets[i], weight, count: 1 };
    while (pools.length && pools[pools.length - 1].mean > pool.mean) {
      const last = pools.pop()!, total = last.weight + pool.weight;
      pool = { mean: (last.mean * last.weight + pool.mean * pool.weight) / total, weight: total, count: last.count + pool.count };
    }
    pools.push(pool);
  });
  return pools.flatMap(p => Array<number>(p.count).fill(p.mean)).map((v, i) => v + offsets[i]);
}
