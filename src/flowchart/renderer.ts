import type { Editor } from '../canvas/editor';
import { Renderer } from '../canvas/renderer';
import type { GraphLink, GraphNode } from '../core/types';
import type { FlowEditor } from './editor';
import { FLOW_FONT, FLOW_KINDS, IO_SKEW, flowShape, shapeOf } from './shape';

const COLORS = ['#5ab0ff', '#ff7a7a', '#7be08c', '#ffd166', '#c792ea', '#ff9e64'];
const LABEL_FONT = '12px system-ui, sans-serif';

export class FlowRenderer extends Renderer {
  protected override screenSizedArrows = false;

  protected override drawLink(editor: Editor, l: GraphLink, focus: GraphNode | null): void {
    super.drawLink(editor, l, focus);
    const path = (editor as FlowEditor).runner?.state.path;
    if (path && path.some((id, i) => i && ((path[i - 1] === l.s.id && id === l.t.id) || (!l.directed && path[i - 1] === l.t.id && id === l.s.id)))) {
      const a = editor.shape.boundary(l.s, l.t.x, l.t.y), b = editor.shape.boundary(l.t, l.s.x, l.s.y);
      this.ctx.strokeStyle = '#7be08c';
      this.ctx.lineWidth = 3;
      this.ctx.beginPath(); this.ctx.moveTo(a.x, a.y); this.ctx.lineTo(b.x, b.y); this.ctx.stroke();
    }
    if (!l.label) return;
    const { ctx } = this;
    const a = editor.shape.boundary(l.s, l.t.x, l.t.y);
    const b = editor.shape.boundary(l.t, l.s.x, l.s.y);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    ctx.font = LABEL_FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const w = ctx.measureText(l.label).width + 10;
    ctx.fillStyle = '#14161c';
    ctx.beginPath(); ctx.roundRect(mx - w / 2, my - 9, w, 18, 4); ctx.fill();
    ctx.fillStyle = l === editor.selectedEdge ? '#ff9a9a' : '#cfd3e0';
    ctx.fillText(l.label, mx, my + 1);
    ctx.textBaseline = 'alphabetic';
  }

  protected drawNodes(editor: Editor, focus: GraphNode | null, near: Set<GraphNode>): void {
    const { ctx } = this;
    const { graph, selected } = editor;
    const flagged = (editor as FlowEditor).flagged;
    const run = (editor as FlowEditor).runner?.state;
    const visited = new Set(run?.path);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const n of graph.nodes) {
      const { w, h } = flowShape.size(n);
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
      ctx.fillText(n.label, n.x, n.y + 1);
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
        ctx.roundRect(l, t, w, h, h / 2);
        break;
      default:
        ctx.roundRect(l, t, w, h, 6);
    }
  }
}
