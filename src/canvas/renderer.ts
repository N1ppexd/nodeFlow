import type { GraphLink, GraphNode } from '../core/types';
import type { Viewport } from '../core/viewport';
import type { Editor } from './editor';

/** Shared canvas drawing: sets up the transform, draws links (with arrowheads); subclasses draw the nodes. */
export abstract class Renderer {
  protected ctx: CanvasRenderingContext2D;
  protected dpr = window.devicePixelRatio || 1;
  /** Arrowheads keep a constant size on screen (true) or scale with the zoom (false). */
  protected screenSizedArrows = true;

  constructor(protected canvas: HTMLCanvasElement, protected viewport: Viewport) {
    this.ctx = canvas.getContext('2d')!;
    this.resize();
  }

  /** Matches the canvas backing store to its CSS size. */
  resize(): void {
    const v = this.viewport;
    const first = v.width === 0;
    v.width = this.canvas.clientWidth;
    v.height = this.canvas.clientHeight;
    this.canvas.width = v.width * this.dpr;
    this.canvas.height = v.height * this.dpr;
    if (first && v.width > 0) v.centerOrigin();
  }

  draw(editor: Editor): void {
    const { ctx, dpr, viewport: v } = this;
    const { graph, selected, hover, linking, mouse } = editor;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, v.width, v.height);
    ctx.setTransform(dpr * v.k, 0, 0, dpr * v.k, dpr * v.x, dpr * v.y);

    const focus = hover || selected;
    const near = focus ? graph.neighborsOf(focus) : new Set<GraphNode>();

    for (const l of graph.links) this.drawLink(editor, l, focus);

    if (linking) {
      ctx.strokeStyle = '#7be08c';
      ctx.setLineDash([6 / v.k, 4 / v.k]);
      ctx.lineWidth = 2 / v.k;
      ctx.beginPath(); ctx.moveTo(linking.x, linking.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
      ctx.setLineDash([]);
    }

    this.drawNodes(editor, focus, near);
    this.drawSelectionOverlay(editor);
    ctx.globalAlpha = 1;
  }

  /** Outlines the nodes of a multi-selection and draws the selection rectangle being dragged. */
  protected drawSelectionOverlay(editor: Editor): void {
    const { ctx, viewport: v } = this;
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#5ab0ff';
    ctx.lineWidth = 2 / v.k;
    for (const n of editor.group) {
      const { w, h } = editor.shape.size(n);
      ctx.beginPath(); ctx.roundRect(n.x - w / 2 - 4 / v.k, n.y - h / 2 - 4 / v.k, w + 8 / v.k, h + 8 / v.k, 8 / v.k); ctx.stroke();
    }
    const m = editor.marquee;
    if (m) {
      ctx.setLineDash([5 / v.k, 4 / v.k]);
      ctx.fillStyle = '#5ab0ff22';
      ctx.beginPath(); ctx.rect(m.x0, m.y0, m.x1 - m.x0, m.y1 - m.y0); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  protected abstract drawNodes(editor: Editor, focus: GraphNode | null, near: Set<GraphNode>): void;

  /** Text drawn at the middle of a link. Subclasses add more (e.g. the label). */
  protected linkText(l: GraphLink): string {
    return l.weight === undefined ? '' : String(l.weight);
  }

  /** Link outline from the source's border to the target's border, following any bend points. */
  protected linkPath(editor: Editor, l: GraphLink): { x: number; y: number }[] {
    const pts = editor.linkPoints(l);
    const from = editor.shape.boundary(l.s, pts[1].x, pts[1].y);
    const tip = editor.shape.boundary(l.t, pts[pts.length - 2].x, pts[pts.length - 2].y);
    return [from, ...pts.slice(1, -1), tip];
  }

  protected strokePath(pts: { x: number; y: number }[]): void {
    const { ctx } = this;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  }

  protected drawLink(editor: Editor, l: GraphLink, focus: GraphNode | null): void {
    const { ctx, viewport: v } = this;
    const selected = l === editor.selectedEdge;
    const highlighted = focus && (l.s === focus || l.t === focus);
    const { color, width = 1, dashed } = editor.linkStyle;
    const dimmed = !!focus && !highlighted && !selected;
    ctx.strokeStyle = selected ? '#ff4d4d' : highlighted ? '#fff'
      : color ? color : focus ? '#ffffff15' : l.directed ? '#ffffff80' : '#ffffff40';
    ctx.globalAlpha = color && dimmed ? .12 : 1;
    ctx.lineWidth = (selected ? Math.max(3, width + 2) : width) / v.k;
    ctx.setLineDash(dashed ? [6 * width / v.k, 4 * width / v.k] : []);
    const pts = this.linkPath(editor, l);
    if (l.directed) {
      // The line stops at the arrow base; the tip touches the target node's border
      const tip = pts[pts.length - 1], prev = pts[pts.length - 2];
      const dx = tip.x - prev.x, dy = tip.y - prev.y, len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      const size = Math.min(len, ((selected ? 14 : 10) + (width - 1) * 3) / (this.screenSizedArrows ? v.k : 1));
      const baseX = tip.x - ux * size, baseY = tip.y - uy * size;
      this.strokePath([...pts.slice(0, -1), { x: baseX, y: baseY }]);
      ctx.setLineDash([]);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath();
      ctx.moveTo(tip.x, tip.y);
      ctx.lineTo(baseX - uy * size * .4, baseY + ux * size * .4);
      ctx.lineTo(baseX + uy * size * .4, baseY - ux * size * .4);
      ctx.closePath(); ctx.fill();
    } else this.strokePath(pts);
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    const text = this.linkText(l);
    if (!text) return;
    const mid = pathMidpoint(pts), s = this.screenSizedArrows ? 1 / v.k : 1;
    ctx.font = `${12 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 10 * s;
    ctx.fillStyle = '#14161c';
    ctx.beginPath(); ctx.roundRect(mid.x - w / 2, mid.y - 9 * s, w, 18 * s, 4 * s); ctx.fill();
    ctx.fillStyle = selected ? '#ff9a9a' : '#cfd3e0';
    ctx.fillText(text, mid.x, mid.y + s);
    ctx.textBaseline = 'alphabetic';
  }

  /** Small caption with a node's weight, centred at (x, y). */
  protected drawNodeWeight(n: GraphNode, x: number, y: number): void {
    if (n.weight === undefined) return;
    const { ctx } = this, s = this.screenSizedArrows ? 1 / this.viewport.k : 1;
    ctx.font = `${11 * s}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(String(n.weight), x, y);
    ctx.textBaseline = 'alphabetic';
  }
}

/** Point halfway along the polyline's length. */
function pathMidpoint(pts: { x: number; y: number }[]): { x: number; y: number } {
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