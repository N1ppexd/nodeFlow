import { mountView, type GraphView } from '../canvas/view.js';
import { ForceEditor } from './editor.js';

/** Mounts a physics-driven graph on a canvas (no framework needed). The canvas must be sized with CSS. */
export function mountNodeGraph(canvas: HTMLCanvasElement): GraphView<ForceEditor> {
  const editor = new ForceEditor();
  return mountView(canvas, editor, () => editor.sim.tick(editor.drag));
}
