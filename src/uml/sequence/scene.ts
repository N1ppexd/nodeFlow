import { linkLabel, type DrawCommand } from '../../canvas/scene.js';
import { measureText } from '../../core/text.js';
import type { GraphNode } from '../../core/types.js';
import { drawNode, umlNodeColor } from '../scene.js';
import type { SequenceEditor } from './editor.js';
import { BAR, FRAGMENT_HEADER, fragmentGuard, LABEL_SIZE } from './layout.js';

/** What messages are drawn on: the boxes of fragments, lifelines and the bars of busy participants, then the labels of the fragments. */
export function sequenceBackground(out: DrawCommand[], editor: SequenceEditor): void {
  const { layout, theme, selected } = editor;
  const border = (n: GraphNode) => (n === selected ? { stroke: theme.highlight, lineWidth: 2 } : { stroke: theme.containerBorder, lineWidth: 1.2 });
  for (const [n, { l, r, t, b }] of layout.fragments) {
    if (n.kind === 'else') out.push({ type: 'poly', role: 'divider', node: n.id, ...border(n), dash: [6, 4], points: [{ x: l, y: t }, { x: r, y: t }] });
    else out.push({ type: 'rect', role: 'container', node: n.id, x: l, y: t, w: r - l, h: b - t, radius: 2, fill: theme.container, ...border(n) });
  }
  for (const n of layout.participants) {
    out.push({ type: 'poly', role: 'lifeline', node: n.id, ...border(n), dash: [5, 5], points: [{ x: n.x, y: 0 }, { x: n.x, y: layout.bottom }] });
  }
  for (const { node, top, bottom, depth } of layout.activations) {
    out.push({ type: 'rect', role: 'activation', node: node.id, x: node.x + (depth - 1) * BAR, y: top, w: BAR * 2, h: bottom - top, radius: 1,
      fill: theme.compartment, stroke: umlNodeColor(node, theme), lineWidth: 1.2 });
  }
  for (const [n, { l, t }] of layout.fragments) {
    const width = (value: string) => measureText(value, LABEL_SIZE);
    const text = (value: string, left: number, color: string) => out.push({ type: 'text', role: 'label', node: n.id, fill: color,
      x: left + width(value) / 2, y: t + FRAGMENT_HEADER / 2, text: value, size: LABEL_SIZE, baseline: 'middle' });
    const branch = n.kind === 'else', guard = fragmentGuard(n) || (branch ? '[else]' : '');
    const tab = branch ? 0 : width(n.kind!) + 20;
    if (guard) {
      // On a patch of background, since lifelines may run behind it
      out.push({ type: 'rect', role: 'label', node: n.id, fill: theme.background, x: l + tab + 4, y: t + 4, w: width(guard) + 8, h: FRAGMENT_HEADER - 7, radius: 4 });
      text(guard, l + tab + 8, theme.linkText);
    }
    if (branch) continue;
    out.push({ type: 'poly', role: 'container', node: n.id, closed: true, fill: theme.compartment, ...border(n), points: [
      { x: l, y: t }, { x: l + tab, y: t }, { x: l + tab, y: t + FRAGMENT_HEADER - 8 }, { x: l + tab - 8, y: t + FRAGMENT_HEADER }, { x: l, y: t + FRAGMENT_HEADER },
    ] });
    text(n.kind!, l + 8, theme.compartmentText);
  }
}

/** The texts of the messages above their lines (beside a loop), then the heads of the participants. */
export function sequenceForeground(out: DrawCommand[], editor: SequenceEditor, focus: GraphNode | null, near: Set<GraphNode>): void {
  const { graph, layout, selected, theme } = editor;
  graph.links.forEach((l, index) => {
    const line = layout.messages.get(l);
    if (!l.label || !line) return;
    const [a, b] = line;
    const at = l.s === l.t ? { x: b.x + 9 + measureText(l.label, LABEL_SIZE) / 2, y: (a.y + line[2].y) / 2 } : { x: (a.x + b.x) / 2, y: a.y - 11 };
    linkLabel(out, editor, index, l.label, at, 1);
  });
  for (const n of layout.participants) {
    const tag = { node: n.id, alpha: focus && !near.has(n) ? .25 : 1 };
    const box = editor.head.box(n);
    drawNode(out, n, box, tag, theme);
    if (n === selected) {
      out.push({ type: 'rect', role: 'node-ring', ...tag, stroke: theme.highlight, lineWidth: 2, x: n.x - box.w / 2, y: n.y - box.h / 2, w: box.w, h: box.h, radius: 2 });
    }
    if (n.data && Object.keys(n.data).length) {
      out.push({ type: 'circle', role: 'data-dot', ...tag, fill: box.form === 'actor' ? theme.outsideLabel : theme.nodeText, x: n.x + box.w / 2 - 7, y: n.y - box.h / 2 + 7, r: 3 });
    }
  }
}

