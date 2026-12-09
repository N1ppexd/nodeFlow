import type { Graph } from '../core/graph.js';
import type { GraphNode } from '../core/types.js';

/** Flow direction for auto-layout: top to bottom, or left to right. */
export type FlowDirection = 'TB' | 'LR';

export interface LayoutOptions {
  /** TB: flow runs top to bottom, LR: left to right. Default TB. */
  direction?: FlowDirection;
  /** Space between layers. */
  layerGap?: number;
  /** Space between nodes within a layer. */
  nodeGap?: number;
}

/**
 * Layered (flowchart-style) layout. Link direction is source -> target.
 * Cycles are broken by ignoring back edges; layers use the longest path from the start nodes;
 * order within layers is improved with barycenter sweeps. Positions are centred on the origin.
 */
export function layeredLayout(
  graph: Graph,
  sizeOf: (n: GraphNode) => { w: number; h: number },
  opts: LayoutOptions = {},
): void {
  const { direction = 'TB', layerGap = 70, nodeGap = 40 } = opts;
  const nodes = graph.nodes;
  if (!nodes.length) return;

  const out = new Map<GraphNode, GraphNode[]>(nodes.map(n => [n, []]));
  const hasIncoming = new Set<GraphNode>();
  for (const l of graph.links) { out.get(l.s)!.push(l.t); hasIncoming.add(l.t); }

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
}
