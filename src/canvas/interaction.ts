import type { Editor } from './editor';
import type { GraphLink } from '../core/types';

/** Binds mouse and keyboard handling to the canvas. Returns a function that removes the listeners. */
export function bindInteraction(canvas: HTMLCanvasElement, editor: Editor): () => void {
  const v = editor.viewport;
  let panning: { x: number; y: number } | null = null;
  // World position where a Ctrl+drag selection rectangle started
  let boxFrom: { x: number; y: number } | null = null;
  // Pointer position when a node was pressed; cleared once the pointer travels far enough to count as a drag
  let press: { x: number; y: number } | null = null;
  let edgePress: { link: GraphLink; screen: { x: number; y: number }; world: { x: number; y: number }; dragging: boolean } | null = null;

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
    if (e.button === 2) return; // right-clicks are reported through the contextmenu event
    if (e.ctrlKey || e.metaKey) {
      if (n) editor.toggleSelected(n);
      else {
        boxFrom = v.toWorld(p.x, p.y);
        editor.marquee = { x0: boxFrom.x, y0: boxFrom.y, x1: boxFrom.x, y1: boxFrom.y };
      }
      return;
    }
    if (!e.shiftKey && editor.selectedEdge && editor.linkHandleDragStart(p.x, p.y)) {
      edgePress = { link: editor.selectedEdge, screen: p, world: v.toWorld(p.x, p.y), dragging: true };
      canvas.style.cursor = 'grabbing';
      return;
    }
    if (n && e.shiftKey && !editor.readOnly) {
      editor.linking = n;
      editor.select(n);
    } else if (n) {
      editor.drag = n;
      editor.select(n);
      editor.dragStart(n, e.altKey);
      press = p;
    } else {
      const edge = editor.pickEdge(p.x, p.y);
      editor.select(null, edge);
      if (!edge) panning = { x: p.x - v.x, y: p.y - v.y };
      else if (!editor.readOnly) edgePress = { link: edge, screen: p, world: v.toWorld(p.x, p.y), dragging: false };
    }
    canvas.style.cursor = 'grabbing';
  };

  const onMouseMove = (e: MouseEvent) => {
    const p = pos(e);
    const w = v.toWorld(p.x, p.y);
    editor.mouse = w;
    if (press && Math.hypot(p.x - press.x, p.y - press.y) > 4) press = null;
    if (edgePress && !edgePress.dragging && Math.hypot(p.x - edgePress.screen.x, p.y - edgePress.screen.y) > 4) {
      edgePress.dragging = editor.linkDragStart(edgePress.link, edgePress.world.x, edgePress.world.y);
    }
    if (boxFrom) editor.marquee = { x0: boxFrom.x, y0: boxFrom.y, x1: w.x, y1: w.y };
    else if (editor.drag) editor.dragTo(editor.drag, w.x, w.y);
    else if (edgePress?.dragging) editor.linkDragTo(w.x, w.y);
    else if (panning) { v.x = p.x - panning.x; v.y = p.y - panning.y; }
    else {
      editor.hover = pick(p);
      canvas.style.cursor = editor.hover ? 'pointer' : 'grab';
    }
  };

  const onMouseUp = (e: MouseEvent) => {
    if (boxFrom && editor.marquee) {
      const m = editor.marquee;
      editor.selectInRect({ x: m.x0, y: m.y0 }, { x: m.x1, y: m.y1 });
      editor.marquee = null;
      boxFrom = null;
    }
    if (editor.linking) {
      const t = pick(pos(e));
      if (t) editor.addLink(editor.linking, t);
      editor.linking = null;
    }
    if (press && editor.drag) editor.clickNode(editor.drag, press.x, press.y);
    press = null;
    if (edgePress?.dragging) editor.linkDragEnd();
    edgePress = null;
    if (editor.drag) editor.dragEnd(editor.drag);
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
    editor.ctrlKey = e.ctrlKey || e.metaKey;
    // Other Ctrl/Cmd shortcuts belong to the browser; only select-all is ours
    if (editor.ctrlKey && e.key.toLowerCase() !== 'a') return;
    if (editor.keyDown(e.key)) e.preventDefault();
  };

  const onContextMenu = (e: MouseEvent) => {
    const p = pos(e);
    if (editor.contextMenu(p.x, p.y)) e.preventDefault();
  };

  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('dblclick', onDoubleClick);
  canvas.addEventListener('keydown', onKeyDown);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);

  return () => {
    canvas.removeEventListener('mousedown', onMouseDown);
    canvas.removeEventListener('contextmenu', onContextMenu);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('dblclick', onDoubleClick);
    canvas.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
  };
}
