import { mountView, type GraphView } from '../canvas/view';
import { FlowEditor } from './editor';

/** Mounts a flowchart on a canvas (no framework needed). The canvas must be sized with CSS. */
export function mountFlowchart(canvas: HTMLCanvasElement, maxWidth?: number): GraphView<FlowEditor> {
  const editor = new FlowEditor();
  if (maxWidth !== undefined) editor.setMaxWidth(maxWidth);
  return mountView(canvas, editor);
}
