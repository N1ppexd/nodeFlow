import { mountView, type GraphView } from '../canvas/view';
import { FlowEditor } from './editor';
import { FlowRenderer } from './renderer';

/** Mounts a flowchart on a canvas (no framework needed). The canvas must be sized with CSS. */
export function mountFlowchart(canvas: HTMLCanvasElement): GraphView<FlowEditor> {
  const editor = new FlowEditor();
  return mountView(canvas, editor, new FlowRenderer(canvas, editor.viewport));
}
