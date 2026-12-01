import type { GraphNode } from '../core/types';
import { Renderer } from '../canvas/renderer';
import type { Editor } from '../canvas/editor';
import { nodeRadius } from './shape';
import { ROOT_KIND } from './tree';

const COLORS = ['#5ab0ff', '#ff7a7a', '#7be08c', '#ffd166', '#c792ea', '#ff9e64'];

export class ForceRenderer extends Renderer {
  protected drawNodes(editor: Editor, focus: GraphNode | null, near: Set<GraphNode>): void {
    const { ctx, viewport: v } = this;
    const { graph, selected } = editor;
    ctx.textAlign = 'center';
    for (const n of graph.nodes) {
      ctx.globalAlpha = focus && !near.has(n) ? .25 : 1;
      ctx.fillStyle = COLORS[n.group % COLORS.length];
      ctx.beginPath(); ctx.arc(n.x, n.y, nodeRadius(n), 0, 7); ctx.fill();
      if (n.pinned || n === selected) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 / v.k; ctx.stroke(); }
      if (n.kind === ROOT_KIND) {
        ctx.save();
        ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2 / v.k; ctx.setLineDash([4 / v.k, 3 / v.k]);
        ctx.beginPath(); ctx.arc(n.x, n.y, nodeRadius(n) + 4 / v.k, 0, 7); ctx.stroke();
        ctx.restore();
      }
      if (v.k > .6 || near.has(n)) {
        ctx.font = `${11 / v.k}px system-ui`;
        ctx.fillStyle = '#ddd';
        ctx.fillText(n.label, n.x, n.y - nodeRadius(n) - 3 / v.k);
      }
      this.drawNodeWeight(n, n.x, n.y + nodeRadius(n) + 9 / v.k);
    }
  }
}
