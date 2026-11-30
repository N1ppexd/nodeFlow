import { mountView, type GraphView } from '../canvas/view';
import { ForceEditor } from './editor';
import { ForceRenderer } from './renderer';

/** Mounts a physics-driven graph on a canvas (no framework needed). The canvas must be sized with CSS. */
export function mountForceGraph(canvas: HTMLCanvasElement): GraphView<ForceEditor> {
  const editor = new ForceEditor();
  return mountView(canvas, editor, new ForceRenderer(canvas, editor.viewport), () => editor.sim.tick(editor.drag));
}
