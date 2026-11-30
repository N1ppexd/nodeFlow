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
    ctx.globalAlpha = 1;
  }

  protected abstract drawNodes(editor: Editor, focus: GraphNode | null, near: Set<GraphNode>): void;

  protected drawLink(editor: Editor, l: GraphLink, focus: GraphNode | null): void {
    const { ctx, viewport: v } = this;
    const selected = l === editor.selectedEdge;
    const highlighted = focus && (l.s === focus || l.t === focus);
    ctx.strokeStyle = selected ? '#ff4d4d' : highlighted ? '#fff' : focus ? '#ffffff15' : l.directed ? '#ffffff80' : '#ffffff40';
    ctx.lineWidth = (selected ? 3 : 1) / v.k;
    const from = editor.shape.boundary(l.s, l.t.x, l.t.y);
    const tip = editor.shape.boundary(l.t, l.s.x, l.s.y);
    if (!l.directed) {
      ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(tip.x, tip.y); ctx.stroke();
      return;
    }
    // The line stops at the arrow base; the tip touches the target node's border
    const dx = tip.x - from.x, dy = tip.y - from.y, len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    const size = Math.min(len, (selected ? 14 : 10) / (this.screenSizedArrows ? v.k : 1));
    const baseX = tip.x - ux * size, baseY = tip.y - uy * size;
    ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(baseX, baseY); ctx.stroke();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(baseX - uy * size * .4, baseY + ux * size * .4);
    ctx.lineTo(baseX + uy * size * .4, baseY - ux * size * .4);
    ctx.closePath(); ctx.fill();
  }
}
