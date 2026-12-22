import type { GraphLink, GraphNode, NodeId } from '../core/types.js';
import { measureText } from '../core/text.js';
import type { Editor, Point } from './editor.js';
import { noteCards, noteTethers } from './note.js';

/** What a draw command shows, so tests and other painters can find things without knowing the geometry. */
export type SceneRole =
  | 'link' | 'arrow' | 'link-label' | 'link-end-label' | 'run-path' | 'rubber-band'
  | 'node' | 'node-ring' | 'label' | 'member' | 'divider' | 'container' | 'weight' | 'data-dot'
  | 'lifeline' | 'activation'
  | 'note' | 'note-text' | 'note-tether'
  | 'group' | 'marquee' | 'handle';

export interface DrawStyle {
  /** CSS colour; fills the shape (or colours the text). */
  fill?: string;
  /** CSS colour; outlines the shape. Painted after the fill. */
  stroke?: string;
  /** World units. */
  lineWidth?: number;
  /** Dash pattern in world units. */
  dash?: number[];
  /** Opacity, 0–1. Default 1. */
  alpha?: number;
}

export interface DrawTag {
  role: SceneRole;
  /** The node this command belongs to. */
  node?: NodeId;
  /** Index of the link (in the graph's link order) this command belongs to. */
  link?: number;
  /** Index of the note (among the notes of `node`) this command belongs to. */
  note?: number;
}

/** One thing to draw, in world coordinates. The painter applies the view's pan and zoom. */
export type DrawCommand = DrawTag & DrawStyle & (
  | { type: 'rect'; x: number; y: number; w: number; h: number; radius?: number }
  | { type: 'circle'; x: number; y: number; r: number }
  | { type: 'poly'; points: Point[]; closed?: boolean }
  | { type: 'text'; x: number; y: number; text: string; size: number; baseline: 'middle' | 'alphabetic' }
);

/** Everything to draw for one frame, back to front. Text is centred on its x. */
export interface Scene {
  commands: DrawCommand[];
}

/** Shape geometry without style or tag, e.g. a node's silhouette. */
export type DrawShape = DrawCommand extends infer C ? C extends DrawCommand ? Omit<C, keyof DrawTag | keyof DrawStyle> : never : never;

/** What is drawn where a link meets a node. The triangle and the plain diamond are hollow. */
export type LinkEnd = 'arrow' | 'open-arrow' | 'triangle' | 'diamond' | 'filled-diamond';

/** How one link is drawn, on top of the editor's link style. */
export interface LinkLook {
  source?: LinkEnd;
  target?: LinkEnd;
  dashed?: boolean;
  /** Its colour when nothing else sets one. Default: the theme's colour for directed or undirected links. */
  color?: string;
}

/** What each flavour adds to the shared scene. */
export interface SceneParts {
  /** Text sizes and arrowheads stay the same size on screen (true) or scale with the zoom (false). */
  screenSized: boolean;
  linkText(l: GraphLink): string;
  linkLook(l: GraphLink): LinkLook;
  /** The node whose surroundings stand out while everything else is dimmed: the hovered or selected one. */
  focus(): GraphNode | null;
  /** Drawn below everything else. */
  under?(out: DrawCommand[]): void;
  /** Drawn right after a link (e.g. run highlighting). */
  afterLink?(out: DrawCommand[], l: GraphLink, index: number): void;
  nodes(out: DrawCommand[], focus: GraphNode | null, near: Set<GraphNode>): void;
  /** Drawn on top of everything (e.g. link handles). */
  overlay?(out: DrawCommand[]): void;
}

/** Builds the frame: what the flavour puts below, links, the link being drawn, the flavour's nodes, notes, then selection outlines, the selection box and the flavour's overlay. */
export function buildScene(editor: Editor, parts: SceneParts): Scene {
  const out: DrawCommand[] = [];
  const { graph, linking, mouse } = editor;
  const k = editor.viewport.k;
  const theme = editor.theme;
  const focus = parts.focus();
  const near = focus ? graph.neighborsOf(focus) : new Set<GraphNode>();
  const noteAlpha = (n: GraphNode) => (focus && !near.has(n) ? .25 : 1);

  parts.under?.(out);
  graph.links.forEach((l, i) => {
    linkCommands(out, editor, parts, l, i, focus);
    parts.afterLink?.(out, l, i);
  });
  if (linking) {
    out.push({ type: 'poly', points: [{ x: linking.x, y: linking.y }, { x: mouse.x, y: mouse.y }], role: 'rubber-band',
      stroke: theme.linking, lineWidth: 2 / k, dash: [6 / k, 4 / k], node: linking.id });
  }
  noteTethers(out, editor, noteAlpha);
  parts.nodes(out, focus, near);
  noteCards(out, editor, noteAlpha);

  for (const n of editor.group) {
    const { w, h } = editor.shape.size(n);
    out.push({ type: 'rect', role: 'group', node: n.id, stroke: theme.group, lineWidth: 2 / k,
      x: n.x - w / 2 - 4 / k, y: n.y - h / 2 - 4 / k, w: w + 8 / k, h: h + 8 / k, radius: 8 / k });
  }
  const m = editor.marquee;
  if (m) {
    out.push({ type: 'rect', role: 'marquee', fill: theme.marqueeFill, stroke: theme.group, lineWidth: 2 / k, dash: [5 / k, 4 / k],
      x: m.x0, y: m.y0, w: m.x1 - m.x0, h: m.y1 - m.y0 });
  }
  parts.overlay?.(out);
  return { commands: out };
}

/** Link outline from the source's border to the target's border, following any bend points. */
export function linkPath(editor: Editor, l: GraphLink): Point[] {
  const pts = editor.linkPoints(l);
  const from = editor.shape.boundary(l.s, pts[1].x, pts[1].y, pts[0]);
  const tip = editor.shape.boundary(l.t, pts[pts.length - 2].x, pts[pts.length - 2].y, pts[pts.length - 1]);
  return [from, ...pts.slice(1, -1), tip];
}

function linkCommands(out: DrawCommand[], editor: Editor, parts: SceneParts, l: GraphLink, index: number, focus: GraphNode | null): void {
  const k = editor.viewport.k;
  const theme = editor.theme;
  const selected = l === editor.selectedEdge;
  const highlighted = focus && (l.s === focus || l.t === focus);
  const look = parts.linkLook(l);
  const { color, width = 1 } = editor.linkStyle;
  const dashed = editor.linkStyle.dashed || look.dashed;
  const dimmed = !!focus && !highlighted && !selected;
  const stroke = selected ? theme.selected : highlighted ? theme.highlight
    : color ? color : focus ? theme.linkDimmed : look.color ?? (l.directed ? theme.linkDirected : theme.link);
  const style: DrawStyle = {
    stroke, alpha: color && dimmed ? .12 : 1,
    lineWidth: (selected ? Math.max(3, width + 2) : width) / k,
    dash: dashed ? [6 * width / k, 4 * width / k] : undefined,
  };
  const pts = linkPath(editor, l);
  const size = ((selected ? 14 : 10) + (width - 1) * 3) / (parts.screenSized ? k : 1);
  // The line stops where its end markers begin; their tips touch the nodes' borders
  const ends: DrawCommand[] = [];
  const line = [...pts];
  for (const [end, tip, prev] of [[look.source, 0, 1], [look.target, pts.length - 1, pts.length - 2]] as const) {
    if (end) line[tip] = linkEnd(ends, end, pts[tip], pts[prev], size, { role: 'arrow', link: index }, style, theme.background);
  }
  out.push({ type: 'poly', role: 'link', link: index, ...style, points: line }, ...ends);

  const text = parts.linkText(l);
  if (text) linkLabel(out, editor, index, text, pathMidpoint(pts), parts.screenSized ? 1 / k : 1);
}

/** Length and half width of each end marker, relative to a plain arrowhead's length. */
const END_SIZE: Record<LinkEnd, [number, number]> = {
  arrow: [1, .4], 'open-arrow': [1.1, .5], triangle: [1.4, .75], diamond: [1.9, .55], 'filled-diamond': [1.9, .55],
};

/** Draws an end marker with its tip at `tip`, on a line coming from `prev`. Returns where the line should stop. */
function linkEnd(out: DrawCommand[], end: LinkEnd, tip: Point, prev: Point, unit: number, tag: DrawTag, line: DrawStyle, background: string): Point {
  const dx = tip.x - prev.x, dy = tip.y - prev.y, len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const size = Math.min(len, END_SIZE[end][0] * unit), half = size * END_SIZE[end][1] / END_SIZE[end][0];
  const along = (d: number, side = 0) => ({ x: tip.x - ux * d - uy * side, y: tip.y - uy * d + ux * side });
  const base = { x: tip.x - ux * size, y: tip.y - uy * size };
  const { stroke, alpha, lineWidth } = line;
  if (end === 'arrow') {
    out.push({ type: 'poly', ...tag, fill: stroke, alpha, closed: true, points: [
      { x: tip.x, y: tip.y },
      { x: base.x - uy * size * .4, y: base.y + ux * size * .4 },
      { x: base.x + uy * size * .4, y: base.y - ux * size * .4 },
    ] });
    return base;
  }
  if (end === 'open-arrow') {
    out.push({ type: 'poly', ...tag, stroke, alpha, lineWidth, points: [along(size, half), { x: tip.x, y: tip.y }, along(size, -half)] });
    return tip;
  }
  const points = end === 'triangle'
    ? [{ x: tip.x, y: tip.y }, along(size, half), along(size, -half)]
    : [{ x: tip.x, y: tip.y }, along(size / 2, half), base, along(size / 2, -half)];
  out.push({ type: 'poly', ...tag, fill: end === 'filled-diamond' ? stroke : background, stroke, alpha, lineWidth, closed: true, points });
  return base;
}

/** Text on a link, centred at `at` on a patch of background; `s` scales it. */
export function linkLabel(out: DrawCommand[], editor: Editor, index: number, text: string, at: Point, s: number): void {
  const { theme } = editor;
  const selected = editor.graph.links[index] === editor.selectedEdge;
  const w = measureText(text, 12) * s + 10 * s;
  out.push({ type: 'rect', role: 'link-label', link: index, fill: theme.background, x: at.x - w / 2, y: at.y - 9 * s, w, h: 18 * s, radius: 4 * s });
  out.push({ type: 'text', role: 'link-label', link: index, fill: selected ? theme.selectedText : theme.linkText,
    x: at.x, y: at.y + s, text, size: 12 * s, baseline: 'middle' });
}

/** Small caption with a node's weight, centred at (x, y). */
export function nodeWeight(out: DrawCommand[], editor: Editor, n: GraphNode, x: number, y: number, size: number, alpha: number): void {
  if (n.weight === undefined) return;
  out.push({ type: 'text', role: 'weight', node: n.id, fill: editor.theme.weight, alpha, x, y, text: String(n.weight), size, baseline: 'middle' });
}

/** Point halfway along the polyline's length. */
function pathMidpoint(pts: Point[]): Point {
  const lens = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
  let left = lens.reduce((a, b) => a + b, 0) / 2;
  for (let i = 0; i < lens.length; i++) {
    if (left <= lens[i] || i === lens.length - 1) {
      const f = lens[i] ? left / lens[i] : 0;
      return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * f, y: pts[i].y + (pts[i + 1].y - pts[i].y) * f };
    }
    left -= lens[i];
  }
  return pts[0];
}
