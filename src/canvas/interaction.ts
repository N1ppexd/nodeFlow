import type { Editor, PointerInput } from './editor.js';

/**
 * Browser input adapter: forwards DOM pointer events to the editor's gesture recognition and keeps the cursor in step.
 * Keyboard modifiers become per-gesture overrides: Shift draws a link, Ctrl/Cmd selects, Alt moves a node alone.
 * Returns a function that removes the listeners.
 */
export function bindInteraction(canvas: HTMLCanvasElement, editor: Editor): () => void {
  // Touch input arrives as a stream the editor recognises gestures from; the browser must not pan or zoom the page instead
  canvas.style.touchAction = 'none';
  canvas.tabIndex = 0; // keyboard shortcuts only apply while the canvas has focus
  canvas.style.outline = 'none';
  let lastType: PointerInput['type'] = 'mouse';

  const input = (e: PointerEvent): PointerInput => {
    const r = canvas.getBoundingClientRect();
    lastType = e.pointerType === 'touch' ? 'touch' : 'mouse';
    return { id: e.pointerId, x: e.clientX - r.left, y: e.clientY - r.top, type: lastType, time: e.timeStamp };
  };
  const cursor = () => { canvas.style.cursor = editor.cursor; };

  const onPointerDown = (e: PointerEvent) => {
    canvas.focus();
    if (e.pointerType === 'mouse' && e.button !== 0) return; // right-clicks are reported through the contextmenu event
    canvas.setPointerCapture(e.pointerId);
    editor.pointerDown(input(e), { link: e.shiftKey, select: e.ctrlKey || e.metaKey, alone: e.altKey });
    cursor();
  };
  const onPointerMove = (e: PointerEvent) => { editor.pointerMove(input(e)); cursor(); };
  const onPointerUp = (e: PointerEvent) => { editor.pointerUp(input(e)); cursor(); };
  const onPointerCancel = (e: PointerEvent) => { editor.pointerCancel(e.pointerId); cursor(); };
  const onBlur = () => { editor.pointerCancel(); cursor(); };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    editor.viewport.zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * .001));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const ctrl = e.ctrlKey || e.metaKey;
    // Other Ctrl/Cmd shortcuts belong to the browser; only select-all, undo and redo are ours
    if (ctrl && !['a', 'z', 'y'].includes(e.key.toLowerCase())) return;
    if (editor.keyDown(e.key, { ctrl, shift: e.shiftKey })) e.preventDefault();
  };

  const onContextMenu = (e: MouseEvent) => {
    // A touch long press is recognised by the editor itself; only the browser's own menu needs suppressing
    if (lastType === 'touch') { e.preventDefault(); return; }
    const r = canvas.getBoundingClientRect();
    if (editor.contextMenu(e.clientX - r.left, e.clientY - r.top)) e.preventDefault();
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('keydown', onKeyDown);
  window.addEventListener('blur', onBlur);

  return () => {
    editor.pointerCancel();
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerCancel);
    canvas.removeEventListener('contextmenu', onContextMenu);
    canvas.removeEventListener('wheel', onWheel);
    canvas.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('blur', onBlur);
  };
}
