import type { Editor } from './editor';

/** Binds mouse and keyboard handling to the canvas. Returns a function that removes the listeners. */
export function bindInteraction(canvas: HTMLCanvasElement, editor: Editor): () => void {
  const v = editor.viewport;
  let panning: { x: number; y: number } | null = null;
  // Pointer position when a node was pressed; cleared once the pointer travels far enough to count as a drag
  let press: { x: number; y: number } | null = null;

  const pos = (e: MouseEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const pick = (p: { x: number; y: number }) => editor.pickNode(p.x, p.y);

  canvas.tabIndex = 0; // keyboard shortcuts only apply while the canvas has focus
  canvas.style.outline = 'none';

  const onMouseDown = (e: MouseEvent) => {
    canvas.focus();
    const p = pos(e);
    const n = pick(p);
    if (n && e.shiftKey && !editor.readOnly) {
      editor.linking = n;
      editor.select(n);
    } else if (n) {
      editor.drag = n;
      editor.select(n);
      editor.dragStart(n);
      press = p;
    } else {
      const edge = editor.pickEdge(p.x, p.y);
      editor.select(null, edge);
      if (!edge) panning = { x: p.x - v.x, y: p.y - v.y };
    }
    canvas.style.cursor = 'grabbing';
  };

  const onMouseMove = (e: MouseEvent) => {
    const p = pos(e);
    const w = v.toWorld(p.x, p.y);
    editor.mouse = w;
    if (press && Math.hypot(p.x - press.x, p.y - press.y) > 4) press = null;
    if (editor.drag) editor.dragTo(editor.drag, w.x, w.y);
    else if (panning) { v.x = p.x - panning.x; v.y = p.y - panning.y; }
    else {
      editor.hover = pick(p);
      canvas.style.cursor = editor.hover ? 'pointer' : 'grab';
    }
  };

  const onMouseUp = (e: MouseEvent) => {
    if (editor.linking) {
      const t = pick(pos(e));
      if (t && t !== editor.linking) editor.addLink(editor.linking, t);
      editor.linking = null;
    }
    if (press && editor.drag) editor.clickNode(editor.drag, press.x, press.y);
    press = null;
    editor.drag = null;
    panning = null;
    canvas.style.cursor = 'grab';
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const p = pos(e);
    v.zoomAt(p.x, p.y, Math.exp(-e.deltaY * .001));
  };

  const onDoubleClick = (e: MouseEvent) => {
    const p = pos(e);
    editor.doubleClick(p.x, p.y);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (editor.keyDown(e.key)) e.preventDefault();
  };

  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('dblclick', onDoubleClick);
  canvas.addEventListener('keydown', onKeyDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);

  return () => {
    canvas.removeEventListener('mousedown', onMouseDown);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('dblclick', onDoubleClick);
    canvas.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
  };
}
