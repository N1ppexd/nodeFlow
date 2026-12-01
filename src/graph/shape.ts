import type { GraphNode } from '../core/types';
import type { NodeShape } from '../canvas/editor';

/** Silhouette of a node: a circle (sized by link count), a box, or a box with rounded corners. Boxes grow to fit the title. */
export type NodeShapeKind = 'circle' | 'box' | 'rounded';
/** `filled`: solid colour with the title inside. `outline`: hollow ring with nothing in the middle (the title goes inside only if it fits). */
export type NodeStyle = 'filled' | 'outline';

export interface NodeLook {
  shape: NodeShapeKind;
  style: NodeStyle;
  /** One CSS colour for every node; omitted = coloured by group. */
  color?: string;
}

export const DEFAULT_LOOK: NodeLook = { shape: 'circle', style: 'filled' };

export const LABEL_FONT_SIZE = 11;
const BOX_HEIGHT = 24;
const BOX_MIN_WIDTH = 32;
const BOX_PADDING = 16;

/** Circle radius (grows with the number of links). */
export const nodeRadius = (n: GraphNode): number => 5 + Math.sqrt(n.deg) * 2.5;

let measurer: CanvasRenderingContext2D | null = null;
const widthCache = new Map<string, number>();

/** Width of a title in world units at the label font size. */
export function textWidth(label: string): number {
  let w = widthCache.get(label);
  if (w === undefined) {
    measurer ??= document.createElement('canvas').getContext('2d')!;
    measurer.font = `${LABEL_FONT_SIZE}px system-ui`;
    w = measurer.measureText(label).width;
    if (widthCache.size > 2000) widthCache.clear();
    widthCache.set(label, w);
  }
  return w;
}

/** Whether a circle node is big enough to hold its own title. */
export const labelFitsCircle = (n: GraphNode): boolean => textWidth(n.label) <= nodeRadius(n) * 2 * .85;

const circleShape: NodeShape = {
  size(n) {
    const d = nodeRadius(n) * 2;
    return { w: d, h: d };
  },
  hit: (n, x, y) => Math.hypot(n.x - x, n.y - y) <= nodeRadius(n) + 2,
  boundary(n, tx, ty) {
    const dx = tx - n.x, dy = ty - n.y;
    if (dx === 0 && dy === 0) return { x: n.x, y: n.y };
    const scale = nodeRadius(n) / Math.hypot(dx, dy);
    return { x: n.x + dx * scale, y: n.y + dy * scale };
  },
};

const boxShape: NodeShape = {
  size: n => ({ w: Math.max(BOX_MIN_WIDTH, textWidth(n.label) + BOX_PADDING), h: BOX_HEIGHT }),
  hit(n, x, y) {
    const { w, h } = boxShape.size(n);
    return Math.abs(x - n.x) <= w / 2 + 2 && Math.abs(y - n.y) <= h / 2 + 2;
  },
  boundary(n, tx, ty) {
    const dx = tx - n.x, dy = ty - n.y;
    if (dx === 0 && dy === 0) return { x: n.x, y: n.y };
    const { w, h } = boxShape.size(n);
    const scale = Math.min(w / 2 / Math.abs(dx || 1e-9), h / 2 / Math.abs(dy || 1e-9));
    return { x: n.x + dx * scale, y: n.y + dy * scale };
  },
};

export const shapeFor = (kind: NodeShapeKind): NodeShape => (kind === 'circle' ? circleShape : boxShape);

/** Traces the node's silhouette (grown by `pad`) as the current path. */
export function traceNode(ctx: CanvasRenderingContext2D, n: GraphNode, kind: NodeShapeKind, pad = 0): void {
  if (kind === 'circle') {
    ctx.arc(n.x, n.y, nodeRadius(n) + pad, 0, 7);
    return;
  }
  const { w, h } = boxShape.size(n);
  const r = kind === 'rounded' ? h / 2 : 0;
  ctx.roundRect(n.x - w / 2 - pad, n.y - h / 2 - pad, w + pad * 2, h + pad * 2, r + pad);
}
