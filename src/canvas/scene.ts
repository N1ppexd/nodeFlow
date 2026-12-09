import type { GraphLink, GraphNode, NodeId } from '../core/types.js';
import { measureText } from '../core/text.js';
import type { Editor, Point } from './editor.js';

/** What a draw command shows, so tests and other painters can find things without knowing the geometry. */
export type SceneRole =
  | 'link' | 'arrow' | 'link-label' | 'run-path' | 'rubber-band'
  | 'node' | 'node-ring' | 'label' | 'weight' | 'data-dot'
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

/** Colours shared by both flavours. */
export const THEME = {
  background: '#14161c',
  selected: '#ff4d4d',
  selectedText: '#ff9a9a',
  highlight: '#fff',
  linkText: '#cfd3e0',
  link: '#ffffff40',
  linkDirected: '#ffffff80',
  linkDimmed: '#ffffff15',
  linking: '#7be08c',
  group: '#5ab0ff',
  marqueeFill: '#5ab0ff22',
  weight: '#ffd166',
  palette: ['#5ab0ff', '#ff7a7a', '#7be08c', '#ffd166', '#c792ea', '#ff9e64'],
};

/** What each flavour adds to the shared scene. */
export interface SceneParts {
  /** Text sizes and arrowheads stay the same size on screen (true) or scale with the zoom (false). */
  screenSized: boolean;
  linkText(l: GraphLink): string;
  /** Drawn right after a link (e.g. run highlighting). */
  afterLink?(out: DrawCommand[], l: GraphLink, index: number): void;
  nodes(out: DrawCommand[], focus: GraphNode | null, near: Set<GraphNode>): void;
  /** Drawn on top of everything (e.g. link handles). */
  overlay?(out: DrawCommand[]): void;
}

/** Builds the frame: links, the link being drawn, the flavour's nodes, then selection outlines, the selection box and the flavour's overlay. */
export function buildScene(editor: Editor, parts: SceneParts): Scene {
  const out: DrawCommand[] = [];
  const { graph, selected, hover, linking, mouse } = editor;
  const k = editor.viewport.k;
  const focus = hover || selected;
  const near = focus ? graph.neighborsOf(focus) : new Set<GraphNode>();

  graph.links.forEach((l, i) => {
    linkCommands(out, editor, parts, l, i, focus);
    parts.afterLink?.(out, l, i);
  });
  if (linking) {
    out.push({ type: 'poly', points: [{ x: linking.x, y: linking.y }, { x: mouse.x, y: mouse.y }], role: 'rubber-band',
      stroke: THEME.linking, lineWidth: 2 / k, dash: [6 / k, 4 / k], node: linking.id });
  }
  parts.nodes(out, focus, near);

  for (const n of editor.group) {
    const { w, h } = editor.shape.size(n);
    out.push({ type: 'rect', role: 'group', node: n.id, stroke: THEME.group, lineWidth: 2 / k,
      x: n.x - w / 2 - 4 / k, y: n.y - h / 2 - 4 / k, w: w + 8 / k, h: h + 8 / k, radius: 8 / k });
  }
  const m = editor.marquee;
  if (m) {
    out.push({ type: 'rect', role: 'marquee', fill: THEME.marqueeFill, stroke: THEME.group, lineWidth: 2 / k, dash: [5 / k, 4 / k],
      x: m.x0, y: m.y0, w: m.x1 - m.x0, h: m.y1 - m.y0 });
  }
  parts.overlay?.(out);
  return { commands: out };
}

/** Link outline from the source's border to the target's border, following any bend points. */
export function linkPath(editor: Editor, l: GraphLink): Point[] {
  const pts = editor.linkPoints(l);
  const from = editor.shape.boundary(l.s, pts[1].x, pts[1].y);
  const tip = editor.shape.boundary(l.t, pts[pts.length - 2].x, pts[pts.length - 2].y);
  return [from, ...pts.slice(1, -1), tip];
}

function linkCommands(out: DrawCommand[], editor: Editor, parts: SceneParts, l: GraphLink, index: number, focus: GraphNode | null): void {
  const k = editor.viewport.k;
  const selected = l === editor.selectedEdge;
  const highlighted = focus && (l.s === focus || l.t === focus);
  const { color, width = 1, dashed } = editor.linkStyle;
  const dimmed = !!focus && !highlighted && !selected;
  const stroke = selected ? THEME.selected : highlighted ? THEME.highlight
    : color ? color : focus ? THEME.linkDimmed : l.directed ? THEME.linkDirected : THEME.link;
  const style: DrawStyle = {
    stroke, alpha: color && dimmed ? .12 : 1,
    lineWidth: (selected ? Math.max(3, width + 2) : width) / k,
    dash: dashed ? [6 * width / k, 4 * width / k] : undefined,
  };
  const pts = linkPath(editor, l);
  if (l.directed) {
    // The line stops at the arrow base; the tip touches the target node's border
    const tip = pts[pts.length - 1], prev = pts[pts.length - 2];
    const dx = tip.x - prev.x, dy = tip.y - prev.y, len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const size = Math.min(len, ((selected ? 14 : 10) + (width - 1) * 3) / (parts.screenSized ? k : 1));
    const base = { x: tip.x - ux * size, y: tip.y - uy * size };
    out.push({ type: 'poly', role: 'link', link: index, ...style, points: [...pts.slice(0, -1), base] });
    out.push({ type: 'poly', role: 'arrow', link: index, fill: stroke, alpha: style.alpha, closed: true, points: [
      { x: tip.x, y: tip.y },
      { x: base.x - uy * size * .4, y: base.y + ux * size * .4 },
      { x: base.x + uy * size * .4, y: base.y - ux * size * .4 },
    ] });
  } else {
    out.push({ type: 'poly', role: 'link', link: index, ...style, points: pts });
  }

  const text = parts.linkText(l);
  if (!text) return;
  const mid = pathMidpoint(pts), s = parts.screenSized ? 1 / k : 1;
  const w = measureText(text, 12) * s + 10 * s;
  out.push({ type: 'rect', role: 'link-label', link: index, fill: THEME.background, x: mid.x - w / 2, y: mid.y - 9 * s, w, h: 18 * s, radius: 4 * s });
  out.push({ type: 'text', role: 'link-label', link: index, fill: selected ? THEME.selectedText : THEME.linkText,
    x: mid.x, y: mid.y + s, text, size: 12 * s, baseline: 'middle' });
}

/** Small caption with a node's weight, centred at (x, y). */
export function nodeWeight(out: DrawCommand[], n: GraphNode, x: number, y: number, size: number, alpha: number): void {
  if (n.weight === undefined) return;
  out.push({ type: 'text', role: 'weight', node: n.id, fill: THEME.weight, alpha, x, y, text: String(n.weight), size, baseline: 'middle' });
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
