import type { Point } from '../canvas/editor.js';
import { linkLabel, linkPath, type DrawCommand, type DrawShape } from '../canvas/scene.js';
import type { Theme } from '../canvas/theme.js';
import { measureText } from '../core/text.js';
import type { GraphLink, GraphNode } from '../core/types.js';
import type { UmlEditor } from './editor.js';
import { LABEL_HEIGHT, placeLabels, type Rect } from './labels.js';
import { linkNotation, nodeNotation } from './notation.js';
import { CONTAINER_TITLE, containerHeader, containerMemberY, FIGURE_HEIGHT, KEYWORD_SIZE, MEMBER_PADDING, MEMBER_SIZE, TITLE_SIZE, type UmlBox } from './shape.js';

const END_LABEL_SIZE = 11;
const RADIUS = { class: 4, box: 2, rounded: 14, container: 8 };

/** A UML node's colour: the theme's colour for its kind, otherwise the palette by group. */
export const umlNodeColor = (n: GraphNode, theme: Theme): string =>
  (n.kind !== undefined && Object.prototype.hasOwnProperty.call(theme.umlKinds, n.kind) ? theme.umlKinds[n.kind] : undefined)
  ?? theme.palette[n.group % theme.palette.length];

/** Containers, below the links and nodes that are drawn on them. */
export function umlContainers(out: DrawCommand[], editor: UmlEditor): void {
  const { containers, theme, selected } = editor;
  const target = editor.dropTarget;
  for (const n of containers.all) {
    const { w, h } = containers.sizeOf(n)!;
    const l = n.x - w / 2, t = n.y - h / 2;
    const { form, keyword } = nodeNotation(editor.notation, n);
    const outline = n === target ? theme.linking : n === selected ? theme.highlight : theme.containerBorder;
    const width = n === selected || n === target ? 2 : 1.2;
    out.push({ type: 'rect', role: 'container', node: n.id, x: l, y: t, w, h, radius: form === 'lane' ? 0 : RADIUS.container, fill: theme.container, stroke: outline, lineWidth: width });
    const text = keyword ? `«${keyword}» ${n.label}` : n.label;
    out.push({ type: 'text', role: 'label', node: n.id, fill: theme.outsideLabel, x: n.x, y: t + CONTAINER_TITLE / 2 + 1, text, size: TITLE_SIZE, baseline: 'middle' });
    for (const y of n.members.length ? [CONTAINER_TITLE, containerHeader(n)] : [CONTAINER_TITLE]) {
      out.push({ type: 'poly', role: 'divider', node: n.id, stroke: theme.containerBorder, lineWidth: 1, points: [{ x: l, y: t + y }, { x: l + w, y: t + y }] });
    }
    n.members.forEach((text, i) => out.push({ type: 'text', role: 'member', node: n.id, fill: theme.compartmentText,
      x: l + MEMBER_PADDING + measureText(text, MEMBER_SIZE) / 2, y: t + containerMemberY(i), text, size: MEMBER_SIZE, baseline: 'middle' }));
  }
}

/** The texts of links: the kind's keyword and the label halfway along, and the end texts beside the nodes they belong to. */
export function umlLinkTexts(out: DrawCommand[], editor: UmlEditor): void {
  const { links, nodes } = editor.graph;
  const texts = links.map(l => linkText(editor, l));
  if (!texts.some(Boolean) && !links.some(l => l.sourceLabel || l.targetLabel)) return;
  const paths = links.map(l => linkPath(editor, l));
  const ends = links.flatMap((l, index) => [endLabel(index, l.sourceLabel, paths[index], true), endLabel(index, l.targetLabel, paths[index], false)])
    .filter(end => end !== null);
  for (const { index, text, x, y } of ends) {
    const selected = links[index] === editor.selectedEdge;
    out.push({ type: 'text', role: 'link-end-label', link: index, fill: selected ? editor.theme.selectedText : editor.theme.linkText, x, y, text, size: END_LABEL_SIZE, baseline: 'middle' });
  }
  const boxes = nodes.filter(n => !editor.containers.has(n)).map(n => ({ x: n.x, y: n.y, ...editor.shape.size(n) }));
  const places = placeLabels(paths, texts.map(text => (text ? measureText(text, 12) + 10 : null)), [...boxes, ...ends]);
  places.forEach((at, index) => { if (at) linkLabel(out, editor, index, texts[index], at, 1); });
}

export function linkText(editor: UmlEditor, l: GraphLink): string {
  const { keyword } = linkNotation(editor.notation, l);
  return [keyword && `«${keyword}»`, l.label].filter(Boolean).join(' ');
}

/** Where the text at one end of a link goes: to the right of the line where it runs up or down, above it where it runs sideways. */
function endLabel(index: number, text: string | undefined, path: Point[], source: boolean): Rect & { index: number; text: string } | null {
  if (!text) return null;
  const [end, near] = source ? path : [path[path.length - 1], path[path.length - 2]];
  const w = measureText(text, END_LABEL_SIZE), dx = near.x - end.x, dy = near.y - end.y;
  const at = Math.abs(dy) >= Math.abs(dx)
    ? { x: end.x + 9 + w / 2, y: end.y + Math.sign(dy) * 11 }
    : { x: end.x + Math.sign(dx) * (7 + w / 2), y: end.y - 12 };
  return { index, text, ...at, w, h: LABEL_HEIGHT - 4 };
}

/** Every node that isn't a container, in its form, with a ring when selected. */
export function umlNodes(out: DrawCommand[], editor: UmlEditor, focus: GraphNode | null, near: Set<GraphNode>): void {
  const { graph, containers, selected, shape, theme } = editor;
  for (const n of graph.nodes) {
    if (containers.has(n)) continue;
    const box = shape.box(n);
    const tag = { node: n.id, alpha: focus && !near.has(n) ? .25 : 1 };
    drawNode(out, n, box, tag, theme);
    if (n === selected) out.push({ ...outline(n, box), role: 'node-ring', ...tag, stroke: theme.highlight, lineWidth: 2 });
    if (n.data && Object.keys(n.data).length && box.title.length) {
      // Marks nodes that carry extra data
      out.push({ type: 'circle', role: 'data-dot', ...tag, fill: box.form === 'actor' ? theme.outsideLabel : theme.nodeText, x: n.x + box.w / 2 - 7, y: n.y - box.h / 2 + 7, r: 3 });
    }
  }
}

/** A node's outline in its form, with its texts. */
export function drawNode(out: DrawCommand[], n: GraphNode, box: UmlBox, tag: { node: GraphNode['id']; alpha: number }, theme: Theme): void {
  const { form, w, h, compartments } = box;
  const color = umlNodeColor(n, theme), mark = theme.outsideLabel;
  const node = { role: 'node' as const, ...tag };
  const disc = (r: number, style: { fill?: string; stroke?: string; lineWidth?: number }) => out.push({ type: 'circle', ...node, x: n.x, y: n.y, r, ...style });
  switch (form) {
    case 'start': disc(w / 2, { fill: mark }); break;
    case 'end': disc(w / 2, { fill: theme.background, stroke: mark, lineWidth: 1.6 }); disc(w / 2 - 5, { fill: mark }); break;
    case 'stop': {
      disc(w / 2, { fill: theme.background, stroke: mark, lineWidth: 1.6 });
      const d = w / 2 * Math.SQRT1_2;
      for (const s of [1, -1]) out.push({ type: 'poly', ...node, stroke: mark, lineWidth: 1.6, points: [{ x: n.x - d, y: n.y - d * s }, { x: n.x + d, y: n.y + d * s }] });
      break;
    }
    case 'history': disc(w / 2, { fill: theme.background, stroke: mark, lineWidth: 1.6 }); break;
    case 'bar': out.push({ type: 'rect', ...node, x: n.x - w / 2, y: n.y - h / 2, w, h, radius: 2, fill: mark }); break;
    case 'actor': drawFigure(out, n, box, node, color); break;
    default: out.push({ ...outline(n, box), ...node, fill: color });
  }
  if (compartments.length) {
    // The lists cover the filled outline below the title, leaving its colour as a border
    const top = n.y + compartments[0].top, border = 1.5;
    out.push({ type: 'rect', ...node, x: n.x - w / 2 + border, y: top, w: w - border * 2, h: n.y + h / 2 - border - top, radius: Math.max(0, cornerRadius(form) - border), fill: theme.compartment });
    // Rounded lower corners only: square off the upper ones
    if (cornerRadius(form) > border) out.push({ type: 'rect', ...node, x: n.x - w / 2 + border, y: top, w: w - border * 2, h: Math.min(cornerRadius(form), (h - 1) / 2), fill: theme.compartment });
  }
  const text = form === 'actor' || form === 'history' ? mark : theme.nodeText;
  if (box.keyword) out.push({ type: 'text', role: 'label', ...tag, fill: text, x: n.x, y: n.y + box.keyword.y, text: box.keyword.text, size: KEYWORD_SIZE, baseline: 'middle' });
  for (const line of box.title) out.push({ type: 'text', role: 'label', ...tag, fill: text, x: n.x, y: n.y + line.y, text: line.text, size: TITLE_SIZE, baseline: 'middle' });
  const left = n.x - w / 2 + MEMBER_PADDING;
  compartments.forEach((c, i) => {
    if (i) out.push({ type: 'poly', role: 'divider', ...tag, stroke: color, lineWidth: 1, points: [{ x: n.x - w / 2, y: n.y + c.top }, { x: n.x + w / 2, y: n.y + c.top }] });
    for (const row of c.rows) {
      // Scene text is centred on x, so each row is centred on its own middle to line up on the left
      out.push({ type: 'text', role: 'member', ...tag, fill: theme.compartmentText, x: left + row.indent + measureText(row.text, MEMBER_SIZE) / 2, y: n.y + row.y, text: row.text, size: MEMBER_SIZE, baseline: 'middle' });
    }
  });
}

const cornerRadius = (form: UmlBox['form']): number => (form in RADIUS ? RADIUS[form as keyof typeof RADIUS] : 2);

/** A node's silhouette. */
function outline(n: Point, { form, w, h }: UmlBox): DrawShape {
  const a = w / 2, b = h / 2;
  if (form === 'start' || form === 'end' || form === 'stop' || form === 'history') return { type: 'circle', x: n.x, y: n.y, r: a };
  if (form === 'diamond' || form === 'merge') {
    return { type: 'poly', closed: true, points: [{ x: n.x, y: n.y - b }, { x: n.x + a, y: n.y }, { x: n.x, y: n.y + b }, { x: n.x - a, y: n.y }] };
  }
  if (form === 'ellipse') {
    // Scenes have no ellipses: 48 sides look round at any useful size
    return { type: 'poly', closed: true, points: Array.from({ length: 48 }, (_, i) => {
      const t = i / 24 * Math.PI;
      return { x: n.x + Math.cos(t) * a, y: n.y + Math.sin(t) * b };
    }) };
  }
  return { type: 'rect', x: n.x - a, y: n.y - b, w: a * 2, h: b * 2, radius: cornerRadius(form) };
}

/** An actor: a stick figure above its name. */
function drawFigure(out: DrawCommand[], n: GraphNode, { h }: UmlBox, node: { role: 'node'; node: GraphNode['id']; alpha: number }, color: string): void {
  const top = n.y - h / 2, line = { type: 'poly' as const, ...node, stroke: color, lineWidth: 2 };
  const at = (x: number, y: number) => ({ x: n.x + x, y: top + y });
  out.push({ type: 'circle', ...node, x: n.x, y: top + 8, r: 7, stroke: color, lineWidth: 2 });
  out.push({ ...line, points: [at(0, 15), at(0, 30)] }, { ...line, points: [at(-12, 20), at(12, 20)] },
    { ...line, points: [at(-10, FIGURE_HEIGHT - 1), at(0, 30), at(10, FIGURE_HEIGHT - 1)] });
}

