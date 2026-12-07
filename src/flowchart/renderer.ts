import type { Editor } from '../canvas/editor';
import { Renderer } from '../canvas/renderer';
import type { GraphLink, GraphNode } from '../core/types';
import type { FlowEditor } from './editor';
import { FLOW_FONT, FLOW_KINDS, FLOW_LINE_HEIGHT, IO_SKEW, flowCornerRadius, shapeOf } from './shape';

const COLORS = ['#5ab0ff', '#ff7a7a', '#7be08c', '#ffd166', '#c792ea', '#ff9e64'];

export class FlowRenderer extends Renderer {
  protected override screenSizedArrows = false;

  protected override drawSelectionOverlay(editor: Editor): void {
    super.drawSelectionOverlay(editor);
    const link = editor.selectedEdge;
    if (!link || editor.readOnly) return;
    const points = editor.linkPoints(link);
    const handles = [
      editor.shape.boundary(link.s, points[1].x, points[1].y),
      editor.shape.boundary(link.t, points[points.length - 2].x, points[points.length - 2].y),
    ];
    const { ctx, viewport } = this;
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#ff4d4d';
    ctx.lineWidth = 2 / viewport.k;
    for (const p of handles) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5 / viewport.k, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  protected override linkText(l: GraphLink): string {
    return l.label ?? '';
  }

  protected override drawLink(editor: Editor, l: GraphLink, focus: GraphNode | null): void {
    super.drawLink(editor, l, focus);
    const path = (editor as FlowEditor).runner?.state.path;
    if (path && path.some((id, i) => i && ((path[i - 1] === l.s.id && id === l.t.id) || (!l.directed && path[i - 1] === l.t.id && id === l.s.id)))) {
      this.ctx.strokeStyle = '#7be08c';
      this.ctx.lineWidth = 3;
      this.strokePath(this.linkPath(editor, l));
    }
  }
  protected drawNodes(editor: Editor, focus: GraphNode | null, near: Set<GraphNode>): void {
    const { ctx } = this;
    const { graph, selected } = editor;
    const flagged = (editor as FlowEditor).flagged;
    const shape = (editor as FlowEditor).shape;
    const run = (editor as FlowEditor).runner?.state;
    const visited = new Set(run?.path);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const n of graph.nodes) {
      const { w, h } = shape.size(n);
      ctx.globalAlpha = focus && !near.has(n) ? .25 : 1;
      ctx.fillStyle = FLOW_KINDS[n.kind ?? '']?.color ?? COLORS[n.group % COLORS.length];
      this.tracePath(n, w, h);
      ctx.fill();
      if (n === selected) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
      if (flagged?.has(n.id)) { ctx.strokeStyle = '#ff4d4d'; ctx.lineWidth = 3; ctx.setLineDash([6, 4]); ctx.stroke(); ctx.setLineDash([]); }
      if (run && visited.has(n.id)) {
        const current = n.id === run.node?.id;
        ctx.strokeStyle = current ? '#ffd166' : '#7be08c';
        ctx.lineWidth = current ? 4 : 2;
        ctx.stroke();
      }
      ctx.font = FLOW_FONT;
      ctx.fillStyle = '#14161c';
      const lines = shape.lines(n);
      const top = n.y - (lines.length - 1) * FLOW_LINE_HEIGHT / 2;
      lines.forEach((line, i) => ctx.fillText(line, n.x, top + i * FLOW_LINE_HEIGHT + 1));
      if (n.data && Object.keys(n.data).length) {
        // Marks nodes that carry extra data
        ctx.fillStyle = '#14161c';
        ctx.beginPath(); ctx.arc(n.x + w / 2 - 7, n.y - h / 2 + 7, 3, 0, 7); ctx.fill();
      }
    }
    ctx.textBaseline = 'alphabetic';
  }

  private tracePath(n: GraphNode, w: number, h: number): void {
    const { ctx } = this;
    const l = n.x - w / 2, r = n.x + w / 2, t = n.y - h / 2, b = n.y + h / 2;
    ctx.beginPath();
    switch (shapeOf(n)) {
      case 'decision':
        ctx.moveTo(n.x, t); ctx.lineTo(r, n.y); ctx.lineTo(n.x, b); ctx.lineTo(l, n.y); ctx.closePath();
        break;
      case 'io':
        ctx.moveTo(l + IO_SKEW, t); ctx.lineTo(r, t); ctx.lineTo(r - IO_SKEW, b); ctx.lineTo(l, b); ctx.closePath();
        break;
      case 'terminator':
        ctx.roundRect(l, t, w, h, flowCornerRadius(h, 'terminator'));
        break;
      default:
        ctx.roundRect(l, t, w, h, flowCornerRadius(h, 'process'));
    }
  }
}
