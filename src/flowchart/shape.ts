import type { NodeShape } from '../canvas/editor';
import type { GraphNode } from '../core/types';
import { wrapText } from '../core/wrap';

export const FLOW_FONT = '13px system-ui, sans-serif';

export type FlowShape = 'process' | 'terminator' | 'decision' | 'io';

/** Node kinds the flowchart knows how to draw. Any other kind is drawn as a plain process box. */
export const FLOW_KINDS: Record<string, { shape: FlowShape; color: string }> = {
  start: { shape: 'terminator', color: '#7be08c' },
  end: { shape: 'terminator', color: '#ff7a7a' },
  decision: { shape: 'decision', color: '#ffd166' },
  io: { shape: 'io', color: '#c792ea' },
};

const LINE_HEIGHT = 16;
const BOX_VERTICAL_PADDING = 14;
const BOX_MIN_WIDTH = 60;
const DECISION_MIN_HEIGHT = 56;
const DECISION_MIN_WIDTH = 96;
const TERMINATOR_MAX_RADIUS = 15;
export const IO_SKEW = 10;
export const FLOW_LINE_HEIGHT = LINE_HEIGHT;
export const DEFAULT_MAX_WIDTH = 200;
export const flowCornerRadius = (h: number, shape: FlowShape): number =>
  shape === 'terminator' ? Math.min(h / 2, TERMINATOR_MAX_RADIUS) : 6;

let measurer: CanvasRenderingContext2D | null = null;
const widthCache = new Map<string, number>();

function textWidth(label: string): number {
  let w = widthCache.get(label);
  if (w === undefined) {
    measurer ??= document.createElement('canvas').getContext('2d')!;
    measurer.font = FLOW_FONT;
    w = measurer.measureText(label).width;
    if (widthCache.size > 2000) widthCache.clear();
    widthCache.set(label, w);
  }
  return w;
}

export const shapeOf = (n: GraphNode): FlowShape => FLOW_KINDS[n.kind ?? '']?.shape ?? 'process';

export interface FlowNodeShape extends NodeShape {
  /** Widest a node grows (world units) before its title wraps onto another line. */
  maxWidth: number;
  /** The node's title split into the lines it is drawn with. */
  lines(n: GraphNode): string[];
}

interface Measured { lines: string[]; w: number; h: number }

/** Boxes (and diamonds for decisions) sized to fit the node's title, wrapping long titles instead of growing wider than `maxWidth`. */
export function createFlowShape(maxWidth = DEFAULT_MAX_WIDTH): FlowNodeShape {
  const cache = new Map<string, Measured>();

  const fit = (n: GraphNode): Measured => {
    const kind = shapeOf(n);
    const widest = (lines: string[]) => Math.max(...lines.map(textWidth));
    if (kind === 'decision') {
      // A diamond only offers the middle of its width to a block of text, so taller text needs a wider diamond.
      let limit = Math.max(20, (shape.maxWidth - 36) / 1.5);
      for (;;) {
        const lines = wrapText(n.label, limit, textWidth);
        const block = lines.length * LINE_HEIGHT;
        const h = Math.max(DECISION_MIN_HEIGHT, block * 2 + 24);
        const w = Math.max(DECISION_MIN_WIDTH, widest(lines) * Math.max(1.5, 1 / (1 - block / h)) + 36);
        if (w <= shape.maxWidth || limit <= 20) return { lines, w, h };
        limit = Math.max(20, limit * .9);
      }
    }
    const pad = 24 + (kind === 'io' ? IO_SKEW * 2 : 0);
    const lines = wrapText(n.label, Math.max(1, shape.maxWidth - pad), textWidth);
    return { lines, w: Math.max(BOX_MIN_WIDTH, widest(lines) + pad), h: lines.length * LINE_HEIGHT + BOX_VERTICAL_PADDING };
  };

  const measure = (n: GraphNode): Measured => {
    const key = `${shapeOf(n)}|${shape.maxWidth}|${n.label}`;
    let m = cache.get(key);
    if (!m) {
      if (cache.size > 2000) cache.clear();
      cache.set(key, m = fit(n));
    }
    return m;
  };

  const shape: FlowNodeShape = {
    maxWidth,
    lines: n => measure(n).lines,
    size(n) {
      const { w, h } = measure(n);
      return { w, h };
    },
    hit(n, x, y) {
      const { w, h } = shape.size(n);
      const dx = Math.abs(x - n.x), dy = Math.abs(y - n.y);
      if (shapeOf(n) === 'decision') return dx / (w / 2 + 2) + dy / (h / 2 + 2) <= 1;
      return dx <= w / 2 + 2 && dy <= h / 2 + 2;
    },
    boundary(n, tx, ty) {
      const dx = tx - n.x, dy = ty - n.y;
      if (dx === 0 && dy === 0) return { x: n.x, y: n.y };
      const { w, h } = shape.size(n);
      const scale = shapeOf(n) === 'decision'
        ? 1 / (Math.abs(dx) / (w / 2) + Math.abs(dy) / (h / 2))
        : Math.min(w / 2 / Math.abs(dx || 1e-9), h / 2 / Math.abs(dy || 1e-9));
      return { x: n.x + dx * scale, y: n.y + dy * scale };
    },
  };
  return shape;
}
