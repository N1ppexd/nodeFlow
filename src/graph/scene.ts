import type { GraphNode } from '../core/types.js';
import { THEME, nodeWeight, type DrawCommand } from '../canvas/scene.js';
import type { ForceEditor } from './editor.js';
import { LABEL_FONT_SIZE, LABEL_LINE_HEIGHT, labelFitsCircle, nodeOutline, wrapLabel } from './shape.js';
import { ROOT_KIND } from './tree.js';

const PIN_RING = THEME.highlight;
const ROOT_RING = '#ffd166';
const OUTSIDE_LABEL = '#ddd';

/** Node graph nodes: silhouette by `look`, pinned/selected ring, dashed root ring, title inside or above, weight below. */
export function forceNodes(out: DrawCommand[], editor: ForceEditor, focus: GraphNode | null, near: Set<GraphNode>): void {
  const k = editor.viewport.k;
  const { graph, selected, look } = editor;
  const filled = look.style === 'filled';
  const rs = look.radiusScale ?? 1, showLabels = look.labels ?? true;
  for (const n of graph.nodes) {
    const alpha = focus && !near.has(n) ? .25 : 1;
    const color = look.color ?? THEME.palette[n.group % THEME.palette.length];
    const tag = { node: n.id, alpha };
    out.push({ ...nodeOutline(n, look), role: 'node', ...tag, ...(filled ? { fill: color } : { stroke: color, lineWidth: 2 / k }) });
    if (n.pinned || n === selected) {
      out.push({ ...nodeOutline(n, look, filled ? 0 : 3 / k), role: 'node-ring', ...tag, stroke: PIN_RING, lineWidth: 2 / k });
    }
    if (n.kind === ROOT_KIND) {
      out.push({ ...nodeOutline(n, look, 4 / k), role: 'node-ring', ...tag, stroke: ROOT_RING, lineWidth: 2 / k, dash: [4 / k, 3 / k] });
    }

    const { h } = editor.shape.size(n);
    if (showLabels) {
      if (look.shape !== 'circle' || labelFitsCircle(n, rs)) {
        const lines = look.shape === 'circle' ? [n.label] : wrapLabel(n.label, look.maxWidth);
        const top = n.y - (lines.length - 1) * LABEL_LINE_HEIGHT / 2;
        lines.forEach((text, i) => out.push({ type: 'text', role: 'label', ...tag, fill: filled ? THEME.background : color,
          x: n.x, y: top + i * LABEL_LINE_HEIGHT + .5, text, size: LABEL_FONT_SIZE, baseline: 'middle' }));
      } else if (k > .6 || near.has(n)) {
        out.push({ type: 'text', role: 'label', ...tag, fill: OUTSIDE_LABEL,
          x: n.x, y: n.y - h / 2 - 3 / k, text: n.label, size: 11 / k, baseline: 'alphabetic' });
      }
    }
    nodeWeight(out, n, n.x, n.y + h / 2 + 9 / k, 11 / k, alpha);
  }
}
