import { ForceEditor } from '../src/graph/editor';
import { FlowEditor } from '../src/flowchart/editor';
import type { Editor, GestureOverrides, PointerInput, PointerType } from '../src/canvas/editor';
import type { GraphData } from '../src/core/types';

Object.defineProperty(globalThis, 'document', {
  value: { createElement: () => ({ getContext: () => ({ measureText: () => ({ width: 30 }) }) }) },
});

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

/** Drives an editor through its pointer interface with a controllable clock, the way an input adapter would. */
function driver(editor: Editor, type: PointerType = 'mouse') {
  let time = 1000;
  const p = (id: number, x: number, y: number): PointerInput => ({ id, x, y, type, time });
  const log = { clicks: [] as string[], menus: [] as (string | null)[], changes: [] as string[] };
  editor.on('nodeclick', ({ node }) => log.clicks.push(String(node.id)));
  editor.on('contextmenu', ({ node }) => log.menus.push(node ? String(node.id) : null));
  editor.on('change', ({ kind }) => log.changes.push(kind));
  return {
    log,
    wait(ms: number) { time += ms; editor.tick(time); },
    down(x: number, y: number, mods?: GestureOverrides, id = 1) { editor.pointerDown(p(id, x, y), mods); },
    move(x: number, y: number, id = 1) { editor.pointerMove(p(id, x, y)); },
    up(x: number, y: number, id = 1) { editor.pointerUp(p(id, x, y)); },
    tap(x: number, y: number, mods?: GestureOverrides) { this.down(x, y, mods); this.up(x, y); },
    drag(from: { x: number; y: number }, to: { x: number; y: number }, mods?: GestureOverrides) {
      this.down(from.x, from.y, mods);
      for (let i = 1; i <= 5; i++) this.move(from.x + (to.x - from.x) * i / 5, from.y + (to.y - from.y) * i / 5);
      this.up(to.x, to.y);
    },
  };
}

function nodeGraph(data?: GraphData): ForceEditor {
  const editor = new ForceEditor();
  editor.setPhysics(false);
  editor.loadGraph(data ?? { nodes: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 200, y: 0 }, { id: 'c', x: 0, y: 200 }], links: [] });
  return editor;
}

const node = (editor: Editor, id: string) => editor.graph.nodes.find(n => n.id === id)!;
const screen = (editor: Editor, id: string) => editor.viewport.toScreen(node(editor, id).x, node(editor, id).y);
const selected = (editor: Editor) => editor.getSelection().nodes.map(n => n.id).sort().join();

// Mouse: a press that stays within 4px is a click; past that it is a drag that commits once
{
  const editor = nodeGraph();
  const d = driver(editor);
  const a = screen(editor, 'a');
  d.down(a.x, a.y); d.move(a.x + 3, a.y); d.up(a.x + 3, a.y);
  assert(d.log.clicks.join() === 'a', `Expected one click on a, got "${d.log.clicks.join()}"`);
  assert(node(editor, 'a').x === 0 && d.log.changes.length === 0, 'A click moved the node');
  d.drag(a, { x: a.x + 40, y: a.y + 30 });
  assert(d.log.clicks.length === 1, 'A drag also reported a click');
  assert(node(editor, 'a').x === 40 && node(editor, 'a').y === 30, 'Drag did not move the node to the pointer');
  assert(d.log.changes.join() === 'layout', `Drag committed "${d.log.changes.join()}", expected one layout change`);
}

// Touch has a larger slop: 8px is still a tap
{
  const editor = nodeGraph();
  const d = driver(editor, 'touch');
  const a = screen(editor, 'a');
  d.down(a.x, a.y); d.move(a.x + 8, a.y); d.up(a.x + 8, a.y);
  assert(d.log.clicks.join() === 'a', 'An 8px touch movement was not a tap');
  assert(node(editor, 'a').x === 0, 'An 8px touch movement moved the node');
}

// Touch long press opens the context menu and swallows the tap; a mouse never long-presses
{
  const editor = nodeGraph();
  const d = driver(editor, 'touch');
  const a = screen(editor, 'a');
  d.down(a.x, a.y);
  d.wait(400);
  assert(d.log.menus.length === 0, 'Context menu opened before the long-press delay');
  d.wait(150);
  assert(d.log.menus.join() === 'a', `Long press reported menus "${d.log.menus.join()}", expected one for a`);
  d.move(a.x + 50, a.y);
  d.up(a.x + 50, a.y);
  assert(d.log.clicks.length === 0 && node(editor, 'a').x === 0, 'After a long press the gesture still clicked or dragged');

  const mouse = driver(nodeGraph());
  mouse.down(0, 0); mouse.wait(1000); mouse.up(0, 0);
  assert(mouse.log.menus.length === 0, 'A held mouse button opened the context menu');
}

// Double tap on empty space adds a node; two taps too far apart in time do not
{
  const editor = nodeGraph();
  const d = driver(editor, 'touch');
  d.tap(100, 100); d.wait(200); d.tap(105, 102);
  assert(editor.graph.nodes.length === 4, 'Double tap on empty space did not add a node');
  d.wait(1000);
  d.tap(100, 300); d.wait(400); d.tap(100, 300);
  assert(editor.graph.nodes.length === 4, 'Two slow taps counted as a double tap');
}

// Link tool, or the link override, draws a link from the pressed node to the one released on
{
  const editor = nodeGraph();
  const d = driver(editor);
  editor.setTool('link');
  d.drag(screen(editor, 'a'), screen(editor, 'b'));
  assert(editor.graph.links.length === 1 && editor.linking === null, 'Link tool did not create a link');
  assert(node(editor, 'a').x === 0, 'Link tool moved the node');
  editor.setTool('move');
  d.drag(screen(editor, 'b'), screen(editor, 'c'), { link: true });
  assert(editor.graph.links.length === 2, 'Link override did not create a link');
  assert(d.log.changes.join() === 'edit,edit', `Links committed "${d.log.changes.join()}"`);
}

// Select tool: dragging empty space box-selects, tapping toggles, dragging a node still moves it
{
  const editor = nodeGraph();
  const d = driver(editor);
  editor.setTool('select');
  d.drag({ x: -60, y: -60 }, { x: 260, y: 60 });
  assert(selected(editor) === 'a,b', `Box selected "${selected(editor)}", expected a,b`);
  assert(editor.marquee === null, 'Selection box stayed after the gesture');
  d.tap(screen(editor, 'c').x, screen(editor, 'c').y);
  assert(selected(editor) === 'a,b,c', `Tap did not add c: "${selected(editor)}"`);
  d.tap(screen(editor, 'a').x, screen(editor, 'a').y);
  assert(selected(editor) === 'b,c', `Tap did not remove a: "${selected(editor)}"`);
  assert(d.log.clicks.length === 0, 'Toggling a node reported nodeclick');
  d.drag(screen(editor, 'c'), { x: 50, y: 250 });
  assert(node(editor, 'c').x === 50, 'Select tool did not move a dragged node');

  editor.setTool('move');
  d.tap(-60, -60);
  d.drag({ x: -60, y: -60 }, { x: 260, y: 60 }, { select: true });
  assert(selected(editor) === 'a,b', `Select override box selected "${selected(editor)}"`);
}

// Read-only: no links, but nodes still move and the move is reported
{
  const editor = nodeGraph();
  editor.readOnly = true;
  const d = driver(editor);
  d.drag(screen(editor, 'a'), { x: 100, y: 100 }, { link: true });
  assert(editor.graph.links.length === 0, 'Read-only created a link');
  assert(node(editor, 'a').x === 100, 'Read-only did not drag the node');
  assert(d.log.changes.join() === 'layout', `Read-only drag committed "${d.log.changes.join()}"`);
}

// Alt override moves only the grabbed node, even with dragSubtree on
{
  const editor = nodeGraph({ nodes: [{ id: 'r', kind: 'root', x: 0, y: 0 }, { id: 'k', x: 0, y: 100, pinned: false }], links: [{ source: 'r', target: 'k' }] });
  editor.dragSubtree = true;
  const d = driver(editor);
  d.drag(screen(editor, 'r'), { x: 50, y: 0 });
  assert(node(editor, 'k').x === 50, 'Subtree drag left the child behind');
  d.drag(screen(editor, 'r'), { x: 100, y: 0 }, { alone: true });
  assert(node(editor, 'k').x === 50 && node(editor, 'r').x === 100, 'Alone override carried the child');
}

// Two fingers pinch-zoom around their midpoint
{
  const editor = nodeGraph();
  const d = driver(editor, 'touch');
  d.down(100, 100, undefined, 1);
  d.down(200, 100, undefined, 2);
  const anchor = editor.viewport.toWorld(150, 100);
  d.move(300, 100, 2);
  const k = editor.viewport.k;
  const under = editor.viewport.toWorld(200, 100);
  assert(Math.abs(k - 2) < 1e-9, `Pinch to twice the distance zoomed to ${k}`);
  assert(Math.abs(under.x - anchor.x) < 1e-9 && Math.abs(under.y - anchor.y) < 1e-9, 'Pinch did not keep the midpoint anchored');
  d.up(300, 100, 2);
  d.move(150, 150, 1);
  assert(editor.viewport.k === k, 'Lifting one finger after a pinch kept changing the view');
  d.up(150, 150, 1);
}

// A second finger ends a node drag normally; the first finger no longer moves the node
{
  const editor = nodeGraph();
  const d = driver(editor, 'touch');
  const a = screen(editor, 'a');
  d.down(a.x, a.y); d.move(a.x + 30, a.y);
  d.down(300, 300, undefined, 2);
  assert(d.log.changes.join() === 'layout' && editor.drag === null, 'Second finger did not end the drag with a commit');
  d.move(a.x + 80, a.y);
  assert(node(editor, 'a').x === 30, 'The first finger kept dragging after the pinch started');
}

// Cancelling mid-drag ends it normally
{
  const editor = nodeGraph();
  const d = driver(editor);
  const a = screen(editor, 'a');
  d.down(a.x, a.y); d.move(a.x + 30, a.y);
  editor.pointerCancel();
  assert(editor.drag === null && d.log.changes.join() === 'layout', 'Cancel did not end and commit the drag');
  assert(node(editor, 'a').x === 30, 'Cancel moved the node back');
}

// Cursor follows the gesture: pointer over a node, grabbing while dragging or panning, grab otherwise
{
  const editor = nodeGraph();
  const d = driver(editor);
  d.move(500, 500);
  assert(editor.cursor === 'grab', `Idle cursor was ${editor.cursor}`);
  const a = screen(editor, 'a');
  d.move(a.x, a.y);
  assert(editor.cursor === 'pointer' && editor.hover === node(editor, 'a'), 'Hovering a node did not show the pointer cursor');
  d.down(a.x, a.y); d.move(a.x + 20, a.y);
  assert(editor.cursor === 'grabbing', `Dragging cursor was ${editor.cursor}`);
  d.up(a.x + 20, a.y);
  d.down(500, 500);
  assert(editor.cursor === 'grabbing', `Panning cursor was ${editor.cursor}`);
  d.move(520, 510);
  assert(editor.viewport.x === 20 && editor.viewport.y === 10, 'Dragging empty space did not pan');
  d.up(520, 510);
}

// Flowchart: read-only blocks route edits; a segment drag commits one layout change
{
  const make = () => {
    const editor = new FlowEditor();
    editor.loadGraph({ nodes: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 300, y: 200 }], links: [{ source: 'a', target: 'b' }] });
    return editor;
  };
  const segmentPoint = (editor: FlowEditor) => {
    const pts = editor.linkPoints(editor.graph.links[0]);
    const i = pts.findIndex((p, j) => j > 0 && (p.x === pts[j - 1].x) && Math.abs(p.y - pts[j - 1].y) > 60);
    return editor.viewport.toScreen(pts[i].x, (pts[i].y + pts[i - 1].y) / 2);
  };
  const readOnly = make();
  readOnly.readOnly = true;
  const before = JSON.stringify(readOnly.linkPoints(readOnly.graph.links[0]));
  const s = segmentPoint(readOnly);
  driver(readOnly).drag(s, { x: s.x + 40, y: s.y });
  assert(JSON.stringify(readOnly.linkPoints(readOnly.graph.links[0])) === before, 'Read-only segment drag changed the route');

  const editor = make();
  const d = driver(editor);
  const p = segmentPoint(editor);
  d.drag(p, { x: p.x + 40, y: p.y });
  assert(!!editor.graph.links[0].waypoints, 'Segment drag did not store a manual route');
  assert(d.log.changes.join() === 'layout', `Segment drag committed "${d.log.changes.join()}"`);
}

console.log('gesture tests passed');
