import { FlowEditor } from '../src/flowchart/editor';
import { ForceEditor } from '../src/graph/editor';
import type { Editor } from '../src/canvas/editor';
import type { GraphData } from '../src/core/types';
import { ROOT_KIND } from '../src/core/types';
import { setTextMeasurer } from '../src/core/text';

setTextMeasurer(() => 30);

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

const node = (editor: Editor, id: string) => editor.graph.nodes.find(n => n.id === id)!;
const ids = (editor: Editor) => editor.graph.nodes.map(n => n.id).join(',');
const json = (editor: Editor) => JSON.stringify(editor.graph.toData());

function record(editor: Editor) {
  const changes: string[] = [];
  editor.on('change', ({ kind }) => changes.push(kind));
  return changes;
}

/** Drags a node with the mouse to a world position (the test viewport maps world to view 1:1). */
function drag(editor: Editor, id: string, x: number, y: number) {
  const n = node(editor, id), p = (px: number, py: number) => ({ id: 1, ...editor.viewport.toScreen(px, py), type: 'mouse' as const, time: 0 });
  editor.pointerDown(p(n.x, n.y));
  editor.pointerMove(p(x, y));
  editor.pointerUp(p(x, y));
}

const CHART: GraphData = {
  nodes: [{ id: 'a', label: 'A', x: 0, y: 0 }, { id: 'b', label: 'B', x: 300, y: 200 }],
  links: [{ source: 'a', target: 'b' }],
};

function flowchart(): FlowEditor {
  const editor = new FlowEditor();
  editor.loadGraph(CHART);
  return editor;
}

// Undo walks back through edits and layout changes one commit at a time; redo walks forward again
{
  const editor = flowchart();
  const start = json(editor);
  assert(!editor.canUndo && !editor.canRedo, 'A freshly loaded graph has history');
  editor.updateNode('a', { label: 'Renamed' });
  const renamed = json(editor);
  drag(editor, 'b', 400, 300);
  const moved = json(editor);
  editor.addNode({ x: 50, y: 50 });

  const changes = record(editor);
  assert(editor.undo(), 'Undo of the added node did nothing');
  assert(json(editor) === moved, 'Undo did not remove the added node');
  assert(editor.undo(), 'Undo of the drag did nothing');
  assert(json(editor) === renamed && node(editor, 'b').x === 300, 'Undo did not move the dragged node back');
  assert(editor.undo(), 'Undo of the rename did nothing');
  assert(json(editor) === start, 'Undo did not restore the loaded graph');
  assert(!editor.undo() && !editor.canUndo, 'Undo went past the loaded graph');
  assert(changes.join(',') === 'edit,layout,edit', `Undo reported "${changes}", expected the kinds it reverted`);

  assert(editor.redo() && editor.redo(), 'Redo did nothing');
  assert(json(editor) === moved, 'Two redos did not bring back the rename and the drag');
  editor.updateNode('a', { label: 'Other' });
  assert(!editor.canRedo && !editor.redo(), 'A new commit kept the redo steps');
}

// Undo leaves the view alone and keeps the selection by id
{
  const editor = flowchart();
  editor.viewport.x = 123; editor.viewport.k = 2;
  editor.updateNode('a', { label: 'Renamed' });
  editor.select(node(editor, 'a'));
  let selected = '';
  editor.on('selection', s => { selected = s.node?.label ?? 'none'; });
  editor.undo();
  assert(editor.viewport.x === 123 && editor.viewport.k === 2, 'Undo moved the view');
  assert(editor.selected === node(editor, 'a'), 'Undo lost the selected node');
  assert(selected === 'A', `Undo reported the selection as "${selected}", expected the restored label`);

  editor.select(null, editor.graph.links[0]);
  editor.toggleDirected();
  editor.undo();
  assert(editor.selectedEdge === editor.graph.links[0], 'Undo lost the selected link');
  assert(editor.graph.links[0].directed === true, 'Undo did not restore the arrow');
}

// A batch is one undo step; loading clears the history; read-only blocks undo
{
  const editor = flowchart();
  editor.batch(() => {
    editor.updateNode('a', { label: 'X' });
    editor.updateNode('b', { label: 'Y' });
  });
  editor.undo();
  assert(node(editor, 'a').label === 'A' && node(editor, 'b').label === 'B', 'Undo did not revert the whole batch');
  assert(!editor.canUndo, 'A batch left more than one undo step');

  editor.updateNode('a', { label: 'X' });
  editor.readOnly = true;
  assert(!editor.canUndo && !editor.undo() && node(editor, 'a').label === 'X', 'Undo worked while read-only');
  editor.readOnly = false;

  editor.loadGraph(CHART);
  assert(!editor.canUndo && !editor.canRedo, 'loadGraph kept the history');
  editor.updateNode('a', { label: 'X' });
  editor.clearHistory();
  assert(!editor.canUndo, 'clearHistory kept the history');
}

// Undo of an edit ends the flowchart run and clears validation flags, like any edit
{
  const editor = flowchart();
  editor.updateNode('a', { kind: 'start' });
  editor.runStart();
  editor.flagged.add('b');
  editor.undo();
  assert(editor.runner === null && !editor.flagged.size, 'Undo of an edit kept the run or the flags');
}

// Keys: Ctrl+Z undoes, Ctrl+Shift+Z and Ctrl+Y redo; Z alone does nothing
{
  const editor = flowchart();
  editor.updateNode('a', { label: 'X' });
  assert(!editor.keyDown('z'), 'Z without Ctrl was handled');
  assert(editor.keyDown('z', { ctrl: true }) && node(editor, 'a').label === 'A', 'Ctrl+Z did not undo');
  assert(editor.keyDown('Z', { ctrl: true, shift: true }) && node(editor, 'a').label === 'X', 'Ctrl+Shift+Z did not redo');
  editor.keyDown('z', { ctrl: true });
  assert(editor.keyDown('y', { ctrl: true }) && node(editor, 'a').label === 'X', 'Ctrl+Y did not redo');
  assert(!editor.keyDown('d', { ctrl: true }), 'Ctrl+D was taken by the editor');
}

// The history keeps at most historyLimit steps
{
  const editor = flowchart();
  editor.historyLimit = 3;
  for (let i = 0; i < 5; i++) editor.updateNode('a', { label: `L${i}` });
  let steps = 0;
  while (editor.undo()) steps++;
  assert(steps === 3 && node(editor, 'a').label === 'L1', `Undid ${steps} steps to "${node(editor, 'a').label}"`);
}

// With physics running, undo restores structure but nodes the physics moves stay where they are
{
  const editor = new ForceEditor();
  editor.loadGraph({ nodes: [{ id: 'a' }, { id: 'b' }], links: [{ source: 'a', target: 'b' }] });
  editor.addNode({ x: 0, y: 0 });
  node(editor, 'a').x = 777; // physics moved it
  editor.undo();
  assert(ids(editor) === 'a,b', `Undo left nodes ${ids(editor)}`);
  assert(node(editor, 'a').x === 777, 'Undo moved a node the physics had placed');

  editor.setPhysics(false);
  drag(editor, 'a', 10, 20);
  editor.undo();
  assert(node(editor, 'a').x === 777, 'Undo of a drag with physics off did not move the node back');
}

// Mind map: deleting the root and undoing brings the same root back
{
  const editor = new ForceEditor();
  editor.setRequireRoot(true);
  editor.loadGraph({ nodes: [{ id: 'r', kind: ROOT_KIND, x: 0, y: 0 }, { id: 'c', x: 50, y: 0 }], links: [{ source: 'r', target: 'c' }] });
  assert(!editor.canUndo, 'Loading a mind map left history');
  editor.select(node(editor, 'r'));
  editor.deleteSelected();
  assert(node(editor, 'c').kind === ROOT_KIND, 'The remaining node was not promoted to root');
  editor.undo();
  assert(ids(editor) === 'r,c' && node(editor, 'r').kind === ROOT_KIND && !node(editor, 'c').kind, 'Undo did not restore the original root');
}

console.log('history tests passed');
