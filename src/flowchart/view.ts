import { mountView, type GraphView } from '../canvas/view.js';
import { FlowEditor } from './editor.js';

/** Mounts a flowchart on a canvas (no framework needed). The canvas must be sized with CSS. */
export function mountFlowchart(canvas: HTMLCanvasElement, maxWidth?: number): GraphView<FlowEditor> {
  const editor = new FlowEditor();
  if (maxWidth !== undefined) editor.setMaxWidth(maxWidth);
  return mountView(canvas, editor);
}
