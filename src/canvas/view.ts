import type { Editor } from './editor';
import { bindInteraction } from './interaction';
import type { Renderer } from './renderer';

export interface GraphView<E extends Editor = Editor> {
  editor: E;
  destroy(): void;
}

/** Wires an editor and renderer to a canvas: input handling, resizing and the frame loop. */
export function mountView<E extends Editor>(
  canvas: HTMLCanvasElement,
  editor: E,
  renderer: Renderer,
  onFrame?: () => void,
): GraphView<E> {
  const unbind = bindInteraction(canvas, editor);
  const observer = new ResizeObserver(() => renderer.resize());
  observer.observe(canvas);

  let raf = 0;
  const frame = () => {
    editor.tick(performance.now());
    onFrame?.();
    renderer.draw(editor);
    raf = requestAnimationFrame(frame);
  };
  frame();

  return {
    editor,
    destroy() {
      cancelAnimationFrame(raf);
      observer.disconnect();
      unbind();
    },
  };
}
