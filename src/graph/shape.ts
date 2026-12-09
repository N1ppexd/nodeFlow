import type { GraphNode } from '../core/types.js';
import type { NodeShape } from '../canvas/editor.js';
import { measureText } from '../core/text.js';
import { wrapText } from '../core/wrap.js';

/** Silhouette of a node: a circle (sized by link count), a box, or a box with rounded corners. Boxes grow to fit the title, wrapping long titles onto several lines. */
export type NodeShapeKind = 'circle' | 'box' | 'rounded';
/** `filled`: solid colour with the title inside. `outline`: hollow ring with nothing in the middle (the title goes inside only if it fits). */
export type NodeStyle = 'filled' | 'outline';

export interface NodeLook {
  shape: NodeShapeKind;
  style: NodeStyle;
  /** One CSS colour for every node; omitted = coloured by group. */
  color?: string;
  /** Multiplier for the circle radius (which grows with link count). Default 1. Boxes ignore it. */
  radiusScale?: number;
  /** Widest a box grows before its title wraps onto another line (world units). Default 160. Circles ignore it. */
  maxWidth?: number;
  /** Draw node titles. Default true. */
  labels?: boolean;
}

export const DEFAULT_LOOK: NodeLook = { shape: 'circle', style: 'filled', radiusScale: 1, maxWidth: 160, labels: true };

export const LABEL_FONT_SIZE = 11;
export const LABEL_LINE_HEIGHT = 14;
const BOX_VERTICAL_PADDING = 10;
const BOX_MIN_WIDTH = 32;
const BOX_PADDING = 16;
const ROUNDED_RADIUS = 12;

/** Circle radius (grows with the number of links), times `scale`. */
export const nodeRadius = (n: GraphNode, scale = 1): number => (5 + Math.sqrt(n.deg) * 2.5) * scale;

/** Width of a title in world units at the label font size. */
export const textWidth = (label: string): number => measureText(label, LABEL_FONT_SIZE);

const linesCache = new Map<string, string[]>();

/** Title split into lines for a box of at most `maxWidth`: wraps at spaces and breaks words that are too long on their own. */
export function wrapLabel(label: string, maxWidth = DEFAULT_LOOK.maxWidth!): string[] {
  const key = `${maxWidth}|${label}`;
  let lines = linesCache.get(key);
  if (lines) return lines;
  lines = wrapText(label, Math.max(1, maxWidth - BOX_PADDING), textWidth);
  if (linesCache.size > 2000) linesCache.clear();
  linesCache.set(key, lines);
  return lines;
}

/** Whether a circle node is big enough to hold its own title. */
export const labelFitsCircle = (n: GraphNode, scale = 1): boolean => textWidth(n.label) <= nodeRadius(n, scale) * 2 * .85;

function makeCircleShape(scale: number): NodeShape {
  return {
    size(n) {
      const d = nodeRadius(n, scale) * 2;
      return { w: d, h: d };
    },
    hit: (n, x, y) => Math.hypot(n.x - x, n.y - y) <= nodeRadius(n, scale) + 2,
    boundary(n, tx, ty) {
      const dx = tx - n.x, dy = ty - n.y;
      if (dx === 0 && dy === 0) return { x: n.x, y: n.y };
      const k = nodeRadius(n, scale) / Math.hypot(dx, dy);
      return { x: n.x + dx * k, y: n.y + dy * k };
    },
  };
}

const circleShapes = new Map<number, NodeShape>();

function makeBoxShape(maxWidth: number): NodeShape {
  const shape: NodeShape = {
    size(n) {
      const lines = wrapLabel(n.label, maxWidth);
      return {
        w: Math.max(BOX_MIN_WIDTH, Math.max(...lines.map(l => textWidth(l))) + BOX_PADDING),
        h: lines.length * LABEL_LINE_HEIGHT + BOX_VERTICAL_PADDING,
      };
    },
    hit(n, x, y) {
      const { w, h } = shape.size(n);
      return Math.abs(x - n.x) <= w / 2 + 2 && Math.abs(y - n.y) <= h / 2 + 2;
    },
    boundary(n, tx, ty) {
      const dx = tx - n.x, dy = ty - n.y;
      if (dx === 0 && dy === 0) return { x: n.x, y: n.y };
      const { w, h } = shape.size(n);
      const scale = Math.min(w / 2 / Math.abs(dx || 1e-9), h / 2 / Math.abs(dy || 1e-9));
      return { x: n.x + dx * scale, y: n.y + dy * scale };
    },
  };
  return shape;
}

const boxShapes = new Map<number, NodeShape>();

export function shapeFor(kind: NodeShapeKind, radiusScale = 1, maxWidth = DEFAULT_LOOK.maxWidth!): NodeShape {
  if (kind !== 'circle') {
    let b = boxShapes.get(maxWidth);
    if (!b) boxShapes.set(maxWidth, b = makeBoxShape(maxWidth));
    return b;
  }
  let s = circleShapes.get(radiusScale);
  if (!s) circleShapes.set(radiusScale, s = makeCircleShape(radiusScale));
  return s;
}

/** The node's silhouette, grown by `pad`, as scene geometry. */
export function nodeOutline(n: GraphNode, look: NodeLook, pad = 0):
  { type: 'circle'; x: number; y: number; r: number } | { type: 'rect'; x: number; y: number; w: number; h: number; radius: number } {
  if (look.shape === 'circle') return { type: 'circle', x: n.x, y: n.y, r: nodeRadius(n, look.radiusScale) + pad };
  const { w, h } = shapeFor(look.shape, look.radiusScale, look.maxWidth).size(n);
  const r = look.shape === 'rounded' ? Math.min(h / 2, ROUNDED_RADIUS) : 0;
  return { type: 'rect', x: n.x - w / 2 - pad, y: n.y - h / 2 - pad, w: w + pad * 2, h: h + pad * 2, radius: r + pad };
}
