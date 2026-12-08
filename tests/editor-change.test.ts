import { FlowEditor } from '../src/flowchart/editor';
import { ForceEditor } from '../src/graph/editor';
import type { Editor } from '../src/canvas/editor';
import type { GraphData } from '../src/core/types';

Object.defineProperty(globalThis, 'document', {
  value: { createElement: () => ({ getContext: () => ({ measureText: () => ({ width: 30 }) }) }) },
});

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

/** Records every change and selection event the editor emits. */
function record(editor: Editor) {
  const log = { changes: [] as { kind: string; data: GraphData }[], selections: 0 };
  editor.on('change', ({ data, kind }) => log.changes.push({ data, kind }));
  editor.on('selection', () => { log.selections++; });
  return {
    log,
    reset() { log.changes = []; log.selections = 0; },
    kinds: () => log.changes.map(c => c.kind).join(','),
  };
}

const node = (editor: Editor, id: string) => editor.graph.nodes.find(n => n.id === id)!;

/** Presses a mouse on a node, as the browser adapter would; `to` moves the pointer in world coordinates. */
function grab(editor: Editor, id: string) {
  const v = editor.viewport;
  const input = (x: number, y: number) => ({ id: 1, ...v.toScreen(x, y), type: 'mouse' as const, time: 0 });
  const start = node(editor, id);
  let last = { x: start.x, y: start.y };
  editor.pointerDown(input(last.x, last.y));
  return {
    to(x: number, y: number) { last = { x, y }; editor.pointerMove(input(x, y)); return this; },
    up() { editor.pointerUp(input(last.x, last.y)); },
  };
}

function flowchart(): FlowEditor {
  const editor = new FlowEditor();
  editor.loadGraph({
    nodes: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 300, y: 200 }],
    links: [{ source: 'a', target: 'b', waypoints: [
      { x: 100, y: 0 }, { x: 100, y: 100 },
      { x: 300, y: 100 }, { x: 300, y: 180 },
    ] }],
  });
  return editor;
}

// A flowchart drag commits once, at the end, as a layout change
{
  const editor = flowchart();
  const r = record(editor);
  const drag = grab(editor, 'a');
  for (let i = 1; i <= 10; i++) drag.to(i * 10, i * 10);
  assert(r.log.changes.length === 0, `Drag emitted ${r.log.changes.length} changes before it ended`);
  drag.up();
  assert(r.kinds() === 'layout', `Drag end emitted "${r.kinds()}", expected one layout change`);
  assert(r.log.changes[0].data.nodes.find(n => n.id === 'a')?.x === 100, 'Layout change did not carry the new position');
}

// Pressing a node without moving it commits nothing
{
  const editor = flowchart();
  const r = record(editor);
  grab(editor, 'a').to(0, 0).up();
  assert(r.log.changes.length === 0, 'A drag that did not move anything emitted a change');
}

// Moving nodes and auto-layout keep the run and the validation flags; edits clear them
{
  const editor = flowchart();
  editor.runStart();
  editor.flagged.add('a');
  grab(editor, 'a').to(50, 50).up();
  assert(editor.runner !== null, 'Dragging a node stopped the run');
  assert(editor.flagged.has('a'), 'Dragging a node cleared the validation flags');

  const r = record(editor);
  editor.autoLayout();
  assert(r.kinds() === 'layout', `autoLayout emitted "${r.kinds()}", expected one layout change`);
  assert(editor.runner !== null && editor.flagged.has('a'), 'autoLayout cleared the run or the flags');

  r.reset();
  editor.updateNode('a', { label: 'Start here' });
  assert(r.kinds() === 'edit', `updateNode emitted "${r.kinds()}", expected one edit`);
  assert(editor.runner === null, 'An edit did not stop the run');
  assert(editor.flagged.size === 0, 'An edit did not clear the validation flags');
}

// Route edits on a selected link are layout changes
{
  const editor = flowchart();
  const link = editor.graph.links[0];
  editor.select(null, link);
  const r = record(editor);
  editor.resetSelectedRoute();
  assert(r.kinds() === 'layout', `resetSelectedRoute emitted "${r.kinds()}", expected one layout change`);
}

// Read-only still reports drags, because the data changed
{
  const editor = flowchart();
  editor.readOnly = true;
  const r = record(editor);
  grab(editor, 'b').to(400, 400).up();
  assert(r.kinds() === 'layout', `Read-only drag emitted "${r.kinds()}", expected one layout change`);
}

function nodeGraph(requireRoot = false): ForceEditor {
  const editor = new ForceEditor();
  editor.setPhysics(false);
  editor.loadGraph({
    nodes: [{ id: 'a', kind: 'root', x: 0, y: 0 }, { id: 'b', x: 100, y: 0 }, { id: 'c', x: 0, y: 100 }],
    links: [{ source: 'a', target: 'b' }, { source: 'a', target: 'c' }],
  });
  editor.setRequireRoot(requireRoot);
  return editor;
}

// Moving the root is one action: one edit, at most one selection event
{
  const editor = nodeGraph();
  editor.select(node(editor, 'a'));
  const r = record(editor);
  editor.setRoot('b');
  assert(r.kinds() === 'edit', `setRoot emitted "${r.kinds()}", expected one edit`);
  assert(r.log.selections <= 1, `setRoot emitted ${r.log.selections} selection events`);
  const roots = r.log.changes[0].data.nodes.filter(n => n.kind === 'root').map(n => n.id);
  assert(roots.join() === 'b', `Committed data has roots "${roots.join()}", expected "b"`);
}

// Deleting the required root promotes another node before the change is reported
{
  const editor = nodeGraph(true);
  editor.select(node(editor, 'a'));
  const r = record(editor);
  editor.deleteSelected();
  assert(r.kinds() === 'edit', `Deleting the root emitted "${r.kinds()}", expected one edit`);
  assert(r.log.changes[0].data.nodes.some(n => n.kind === 'root'), 'Committed data has no root');
}

// Arranging, pinning and dragging are layout changes
{
  const editor = nodeGraph();
  const r = record(editor);
  editor.arrange('tree');
  editor.togglePin(node(editor, 'b'));
  grab(editor, 'c').to(200, 200).to(220, 220).up();
  assert(r.kinds() === 'layout,layout,layout', `Arrange, pin and drag emitted "${r.kinds()}"`);
}

// Adding and deleting are edits
{
  const editor = nodeGraph();
  const r = record(editor);
  editor.addNode({ x: 10, y: 10 });
  editor.selectAll();
  r.reset();
  editor.deleteSelected();
  assert(r.kinds() === 'edit', `Deleting several nodes emitted "${r.kinds()}", expected one edit`);
  assert(r.log.selections === 1, `Deleting several nodes emitted ${r.log.selections} selection events`);
}

console.log('editor change tests passed');
