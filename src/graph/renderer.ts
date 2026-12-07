import type { GraphNode } from '../core/types';
import { Renderer } from '../canvas/renderer';
import type { Editor } from '../canvas/editor';
import type { ForceEditor } from './editor';
import { LABEL_FONT_SIZE, LABEL_LINE_HEIGHT, labelFitsCircle, traceNode, wrapLabel } from './shape';
import { ROOT_KIND } from './tree';

const COLORS = ['#5ab0ff', '#ff7a7a', '#7be08c', '#ffd166', '#c792ea', '#ff9e64'];

export class ForceRenderer extends Renderer {
  protected drawNodes(editor: Editor, focus: GraphNode | null, near: Set<GraphNode>): void {
    const { ctx, viewport: v } = this;
    const { graph, selected } = editor;
    const { look } = editor as ForceEditor;
    const filled = look.style === 'filled';
    const rs = look.radiusScale ?? 1, showLabels = look.labels ?? true;
    ctx.textAlign = 'center';
    for (const n of graph.nodes) {
      ctx.globalAlpha = focus && !near.has(n) ? .25 : 1;
      const color = look.color ?? COLORS[n.group % COLORS.length];
      ctx.beginPath(); traceNode(ctx, n, look);
      if (filled) { ctx.fillStyle = color; ctx.fill(); }
      else { ctx.strokeStyle = color; ctx.lineWidth = 2 / v.k; ctx.stroke(); }
      if (n.pinned || n === selected) {
        ctx.beginPath(); traceNode(ctx, n, look, filled ? 0 : 3 / v.k);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 / v.k; ctx.stroke();
      }
      if (n.kind === ROOT_KIND) {
        ctx.save();
        ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2 / v.k; ctx.setLineDash([4 / v.k, 3 / v.k]);
        ctx.beginPath(); traceNode(ctx, n, look, 4 / v.k); ctx.stroke();
        ctx.restore();
      }

      const inside = look.shape !== 'circle' || labelFitsCircle(n, rs);
      const { h } = editor.shape.size(n);
      if (!showLabels) {
        // titles hidden
      } else if (inside) {
        ctx.font = `${LABEL_FONT_SIZE}px system-ui`;
        ctx.textBaseline = 'middle';
        ctx.fillStyle = filled ? '#14161c' : color;
        const lines = look.shape === 'circle' ? [n.label] : wrapLabel(n.label, look.maxWidth);
        const top = n.y - (lines.length - 1) * LABEL_LINE_HEIGHT / 2;
        lines.forEach((line, i) => ctx.fillText(line, n.x, top + i * LABEL_LINE_HEIGHT + .5));
        ctx.textBaseline = 'alphabetic';
      } else if (v.k > .6 || near.has(n)) {
        ctx.font = `${11 / v.k}px system-ui`;
        ctx.fillStyle = '#ddd';
        ctx.fillText(n.label, n.x, n.y - h / 2 - 3 / v.k);
      }
      this.drawNodeWeight(n, n.x, n.y + h / 2 + 9 / v.k);
    }
  }
}
