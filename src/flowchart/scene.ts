import type { Point } from '../canvas/editor.js';
import { HANDLE } from '../canvas/gesture.js';
import { THEME, linkPath, type DrawCommand } from '../canvas/scene.js';
import type { GraphLink, GraphNode, NodeId } from '../core/types.js';
import type { FlowEditor } from './editor.js';
import type { RunState } from './run.js';
import { FLOW_FONT_SIZE, FLOW_KINDS, FLOW_LINE_HEIGHT, IO_SKEW, flowCornerRadius, shapeOf } from './shape.js';

const FLAGGED = '#ff4d4d';
const VISITED = '#7be08c';
const CURRENT = '#ffd166';

/** Highlights the link when the run walked along it. */
export function runPathLink(out: DrawCommand[], editor: FlowEditor, run: RunState | null, l: GraphLink, index: number): void {
  const path = run?.path;
  if (!path?.some((id, i) => i && ((path[i - 1] === l.s.id && id === l.t.id) || (!l.directed && path[i - 1] === l.t.id && id === l.s.id)))) return;
  out.push({ type: 'poly', role: 'run-path', link: index, stroke: VISITED, lineWidth: 3, points: linkPath(editor, l) });
}

/** Flowchart nodes: shape and colour by kind, then rings for selection, validation flags and the run, the title and a dot for nodes with data. */
export function flowNodes(
  out: DrawCommand[], editor: FlowEditor, focus: GraphNode | null, near: Set<GraphNode>, run: RunState | null, flagged: Set<NodeId>,
): void {
  const { graph, selected, shape } = editor;
  const visited = new Set(run?.path);
  for (const n of graph.nodes) {
    const { w, h } = shape.size(n);
    const tag = { node: n.id, alpha: focus && !near.has(n) ? .25 : 1 };
    const outline = flowOutline(n, w, h);
    out.push({ ...outline, role: 'node', ...tag, fill: FLOW_KINDS[n.kind ?? '']?.color ?? THEME.palette[n.group % THEME.palette.length] });
    if (n === selected) out.push({ ...outline, role: 'node-ring', ...tag, stroke: THEME.highlight, lineWidth: 2 });
    if (flagged.has(n.id)) out.push({ ...outline, role: 'node-ring', ...tag, stroke: FLAGGED, lineWidth: 3, dash: [6, 4] });
    if (run && visited.has(n.id)) {
      const current = n.id === run.node?.id;
      out.push({ ...outline, role: 'node-ring', ...tag, stroke: current ? CURRENT : VISITED, lineWidth: current ? 4 : 2 });
    }
    const lines = shape.lines(n);
    const top = n.y - (lines.length - 1) * FLOW_LINE_HEIGHT / 2;
    lines.forEach((text, i) => out.push({ type: 'text', role: 'label', ...tag, fill: THEME.background,
      x: n.x, y: top + i * FLOW_LINE_HEIGHT + 1, text, size: FLOW_FONT_SIZE, baseline: 'middle' }));
    if (n.data && Object.keys(n.data).length) {
      // Marks nodes that carry extra data
      out.push({ type: 'circle', role: 'data-dot', ...tag, fill: THEME.background, x: n.x + w / 2 - 7, y: n.y - h / 2 + 7, r: 3 });
    }
  }
}

/** The selected link's two endpoint handles, at the positions gestures grab them. */
export function linkHandles(out: DrawCommand[], index: number, handles: Point[], k: number): void {
  for (const p of handles) {
    out.push({ type: 'circle', role: 'handle', link: index, fill: '#fff', stroke: THEME.selected, lineWidth: 2 / k, x: p.x, y: p.y, r: HANDLE.radius / k });
  }
}

function flowOutline(n: GraphNode, w: number, h: number):
  { type: 'poly'; points: Point[]; closed: true } | { type: 'rect'; x: number; y: number; w: number; h: number; radius: number } {
  const l = n.x - w / 2, r = n.x + w / 2, t = n.y - h / 2, b = n.y + h / 2;
  switch (shapeOf(n)) {
    case 'decision':
      return { type: 'poly', closed: true, points: [{ x: n.x, y: t }, { x: r, y: n.y }, { x: n.x, y: b }, { x: l, y: n.y }] };
    case 'io':
      return { type: 'poly', closed: true, points: [{ x: l + IO_SKEW, y: t }, { x: r, y: t }, { x: r - IO_SKEW, y: b }, { x: l, y: b }] };
    case 'terminator':
      return { type: 'rect', x: l, y: t, w, h, radius: flowCornerRadius(h, 'terminator') };
    default:
      return { type: 'rect', x: l, y: t, w, h, radius: flowCornerRadius(h, 'process') };
  }
}
