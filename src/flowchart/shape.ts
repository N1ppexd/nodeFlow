import type { NodeShape } from '../canvas/editor';
import type { GraphNode } from '../core/types';

export const FLOW_FONT = '13px system-ui, sans-serif';

export type FlowShape = 'process' | 'terminator' | 'decision' | 'io';

/** Node kinds the flowchart knows how to draw. Any other kind is drawn as a plain process box. */
export const FLOW_KINDS: Record<string, { shape: FlowShape; color: string }> = {
  start: { shape: 'terminator', color: '#7be08c' },
  end: { shape: 'terminator', color: '#ff7a7a' },
  decision: { shape: 'decision', color: '#ffd166' },
  io: { shape: 'io', color: '#c792ea' },
};

const BOX_HEIGHT = 30;
const BOX_MIN_WIDTH = 60;
const DECISION_HEIGHT = 56;
const DECISION_MIN_WIDTH = 96;
export const IO_SKEW = 10;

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

/** Boxes (and diamonds for decisions) sized to fit the node's title. */
export const flowShape: NodeShape = {
  size(n) {
    const tw = textWidth(n.label);
    switch (shapeOf(n)) {
      case 'decision': return { w: Math.max(DECISION_MIN_WIDTH, tw * 1.5 + 36), h: DECISION_HEIGHT };
      case 'io': return { w: Math.max(BOX_MIN_WIDTH, tw + 24 + IO_SKEW * 2), h: BOX_HEIGHT };
      default: return { w: Math.max(BOX_MIN_WIDTH, tw + 24), h: BOX_HEIGHT };
    }
  },
  hit(n, x, y) {
    const { w, h } = flowShape.size(n);
    const dx = Math.abs(x - n.x), dy = Math.abs(y - n.y);
    if (shapeOf(n) === 'decision') return dx / (w / 2 + 2) + dy / (h / 2 + 2) <= 1;
    return dx <= w / 2 + 2 && dy <= h / 2 + 2;
  },
  boundary(n, tx, ty) {
    const dx = tx - n.x, dy = ty - n.y;
    if (dx === 0 && dy === 0) return { x: n.x, y: n.y };
    const { w, h } = flowShape.size(n);
    const scale = shapeOf(n) === 'decision'
      ? 1 / (Math.abs(dx) / (w / 2) + Math.abs(dy) / (h / 2))
      : Math.min(w / 2 / Math.abs(dx || 1e-9), h / 2 / Math.abs(dy || 1e-9));
    return { x: n.x + dx * scale, y: n.y + dy * scale };
  },
};
