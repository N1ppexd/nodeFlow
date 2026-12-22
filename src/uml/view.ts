import { mountView, type GraphView } from '../canvas/view.js';
import { UmlEditor } from './editor.js';
import type { UmlGraphType } from './notation.js';
import { SequenceEditor } from './sequence/editor.js';

/** Mounts a UML class, use case, state or activity diagram on a canvas (no framework needed). The canvas must be sized with CSS. */
export function mountUml(canvas: HTMLCanvasElement, type: UmlGraphType, maxWidth?: number): GraphView<UmlEditor> {
  const editor = new UmlEditor(type);
  if (maxWidth !== undefined) editor.setMaxWidth(maxWidth);
  return mountView(canvas, editor);
}

/** Mounts a UML sequence diagram on a canvas. */
export function mountSequence(canvas: HTMLCanvasElement, maxWidth?: number): GraphView<SequenceEditor> {
  const editor = new SequenceEditor();
  if (maxWidth !== undefined) editor.setMaxWidth(maxWidth);
  return mountView(canvas, editor);
}
