import type { Editor } from './editor.js';
import { bindInteraction } from './interaction.js';
import { CanvasPainter } from './paint.js';

export interface GraphView<E extends Editor = Editor> {
  editor: E;
  destroy(): void;
}

/** Wires an editor to a browser canvas: input handling, resizing and the frame loop (tick, then paint the editor's scene). */
export function mountView<E extends Editor>(canvas: HTMLCanvasElement, editor: E, onFrame?: () => void): GraphView<E> {
  const unbind = bindInteraction(canvas, editor);
  const painter = new CanvasPainter(canvas, editor.viewport);
  const observer = new ResizeObserver(() => painter.resize());
  observer.observe(canvas);

  let raf = 0;
  const frame = () => {
    editor.tick(performance.now());
    onFrame?.();
    painter.paint(editor.scene());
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
