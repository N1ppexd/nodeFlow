import { FlowEditor } from '../src/flowchart/editor';
import { ForceEditor } from '../src/graph/editor';
import type { Editor, GestureOverrides } from '../src/canvas/editor';
import { noteBox } from '../src/canvas/note';
import type { DrawCommand, SceneRole } from '../src/canvas/scene';
import { LIGHT_THEME } from '../src/canvas/theme';
import { graphToText, parseText } from '../src/core/format';
import { setTextMeasurer } from '../src/core/text';
import { ROOT_KIND, type GraphData, type NoteData } from '../src/core/types';

setTextMeasurer(text => text.length * 6);

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

const node = (editor: Editor, id: string) => editor.graph.nodes.find(n => n.id === id)!;
const box = (editor: Editor, id: string, index = 0) => noteBox(node(editor, id).notes[index], editor.shape);
const notes = (editor: Editor, id: string) => JSON.stringify(editor.graph.toData().nodes.find(n => n.id === id)!.notes ?? null);
const find = (editor: Editor, role: SceneRole) => editor.scene().commands.filter(c => c.role === role);

let time = 0;
/** Mouse input at world positions. */
function mouse(editor: Editor) {
  const at = (x: number, y: number) => ({ id: 1, ...editor.viewport.toScreen(x, y), type: 'mouse' as const, time });
  return {
    tap(x: number, y: number, mods?: GestureOverrides) { editor.pointerDown(at(x, y), mods); editor.pointerUp(at(x, y)); },
    drag(x: number, y: number, dx: number, dy: number, mods?: GestureOverrides) {
      time += 1000;
      editor.pointerDown(at(x, y), mods);
      for (let i = 1; i <= 4; i++) editor.pointerMove(at(x + dx * i / 4, y + dy * i / 4));
      editor.pointerUp(at(x + dx, y + dy));
    },
  };
}

function record(editor: Editor) {
  const changes: string[] = [];
  editor.on('change', ({ kind }) => changes.push(kind));
  return changes;
}

const PAIR: GraphData = {
  nodes: [{ id: 'a', x: 0, y: 0, notes: [{ text: 'Placed', dx: 0, dy: -80 }, { text: 'Beside' }] }, { id: 'b', x: 400, y: 0 }],
  links: [{ source: 'a', target: 'b' }],
};

function nodeGraph(data = PAIR): ForceEditor {
  const editor = new ForceEditor();
  editor.setPhysics(false);
  editor.loadGraph(data);
  return editor;
}

function flowchart(data = PAIR): FlowEditor {
  const editor = new FlowEditor();
  editor.loadGraph(data);
  return editor;
}

const overlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;

// Notes keep their offset however their node moves: dragged, carried with a subtree, or moved by physics
for (const editor of [nodeGraph(), flowchart()]) {
  const before = box(editor, 'a');
  mouse(editor).drag(0, 0, 50, 70);
  const after = box(editor, 'a');
  assert(node(editor, 'a').x === 50 && after.x === before.x + 50 && after.y === before.y + 70, 'A note did not follow its dragged node');
}
{
  const editor = nodeGraph({
    nodes: [{ id: 'r', kind: ROOT_KIND, x: 0, y: 0, pinned: false }, { id: 'c', x: 0, y: 200, pinned: false, notes: [{ text: 'n', dx: 60, dy: 0 }] }],
    links: [{ source: 'r', target: 'c' }],
  });
  editor.dragSubtree = true;
  mouse(editor).drag(0, 0, 30, 0);
  assert(box(editor, 'c').x === 90, 'A note did not follow its node when an ancestor was dragged');
  editor.setPhysics(true);
  for (let i = 0; i < 20; i++) editor.sim.tick();
  const n = node(editor, 'c');
  assert(n.x !== 30 && box(editor, 'c').x === n.x + 60, 'A note did not follow its node when physics moved it');
}

// Without an offset a note sits beside its node, whatever size the node is drawn; several stack without overlapping
{
  const editor = nodeGraph({ nodes: [{ id: 'a', label: 'A much longer title', x: 0, y: 0, notes: [{ text: 'One' }, { text: 'Two\nlines' }, { text: 'Three' }] }], links: [] });
  const gap = () => box(editor, 'a').x - box(editor, 'a').w / 2 - editor.shape.size(node(editor, 'a')).w / 2;
  const circleGap = gap(), circleX = box(editor, 'a').x;
  editor.look = { ...editor.look, shape: 'rounded' };
  assert(gap() === circleGap && box(editor, 'a').x > circleX, 'An automatic note did not move out when its node got wider');
  const cards = [0, 1, 2].map(i => box(editor, 'a', i));
  assert(cards[0].y === 0 && !overlap(cards[0], cards[1]) && !overlap(cards[1], cards[2]), 'Automatic notes overlap');
  assert(cards.every(c => c.x - c.w / 2 === cards[0].x - cards[0].w / 2), 'Automatic notes do not line up on the left');
  assert(notes(editor, 'a') === '[{"text":"One"},{"text":"Two\\nlines"},{"text":"Three"}]', 'An automatic position was written to the data');
  const third = box(editor, 'a', 2);
  mouse(editor).drag(cards[1].x, cards[1].y, 0, 300);
  assert(box(editor, 'a', 2).y === third.y, 'Moving one note shifted another');
}

// Dragging a note changes only its offset, once, as a layout change; it stays under the pointer where it was grabbed
{
  const editor = nodeGraph(), changes = record(editor);
  const { x, y, w } = box(editor, 'a');
  mouse(editor).drag(x + w / 2 - 2, y, 100, -20);
  assert(box(editor, 'a').x === x + 100 && box(editor, 'a').y === y - 20, 'The note jumped to the pointer or did not move');
  assert(node(editor, 'a').x === 0 && node(editor, 'a').y === 0, 'Dragging a note moved its node');
  assert(changes.join() === 'layout', `Dragging a note reported "${changes}"`);
  assert(notes(editor, 'a').startsWith('[{"text":"Placed","dx":100,"dy":-100}'), `The new offset is not in the data: ${notes(editor, 'a')}`);
  assert(editor.getSelection().note?.dx === 100, 'The selection does not report the new offset');
  editor.undo();
  assert(box(editor, 'a').x === x && box(editor, 'a').y === y, 'Undo did not move the note back');
  assert(editor.getSelection().note?.index === 0, 'Undo lost the selected note');
}

// Selecting: a note excludes nodes and links; links and box selection ignore notes
{
  const editor = nodeGraph(), { x, y } = box(editor, 'a');
  mouse(editor).tap(x, y);
  let s = editor.getSelection();
  assert(s.note?.node === 'a' && s.note.index === 0 && s.note.text === 'Placed' && !s.node && !s.link && !s.nodes.length, 'Tapping a note did not select just the note');
  mouse(editor).tap(400, 0);
  s = editor.getSelection();
  assert(!s.note && s.node?.id === 'b', 'Selecting a node kept the note selected');
  mouse(editor).tap(x, y);
  editor.keyDown('Escape');
  assert(!editor.getSelection().note, 'Escape kept the note selected');
  mouse(editor).drag(400, 0, x - 400, y, { link: true });
  assert(editor.graph.links.length === 1, 'A link was drawn to a note');
  mouse(editor).drag(x, y, -300, 300, { select: true });
  assert(box(editor, 'a').x === x, 'Box-selecting from a note dragged it');
}

// Editing: text, offset and removal; each is one undo step
for (const editor of [nodeGraph(), flowchart()]) {
  const changes = record(editor);
  editor.addNote('b', { text: 'New', dx: 10, dy: 60 });
  assert(editor.getSelection().note?.node === 'b', 'A new note is not selected');
  editor.editSelectedNote('Changed');
  editor.updateNote('b', 0, { dx: null, dy: null });
  assert(notes(editor, 'b') === '[{"text":"Changed"}]', `Editing left ${notes(editor, 'b')}`);
  editor.deleteSelected();
  assert(notes(editor, 'b') === 'null' && !editor.getSelection().note && editor.graph.nodes.length === 2, 'Delete did not remove just the note');
  assert(changes.join() === 'edit,edit,layout,edit', `Editing reported "${changes}"`);
  editor.undo();
  assert(notes(editor, 'b') === '[{"text":"Changed"}]', 'Undo did not bring the note back');
  editor.undo(); editor.undo(); editor.undo();
  assert(!editor.canUndo && JSON.stringify(editor.graph.toData().nodes[0].notes) === JSON.stringify(PAIR.nodes[0].notes), 'Undo did not restore the loaded notes');

  editor.updateNote('a', 5, { text: 'x' });
  editor.removeNote('nobody', 0);
  editor.readOnly = true;
  editor.addNote('a'); editor.updateNote('a', 0, { text: 'x' }); editor.removeNote('a', 0);
  assert(notes(editor, 'a') === JSON.stringify(PAIR.nodes[0].notes), 'Notes changed through a missing index or while read-only');
}

// Removing an earlier note reports the selected note's new index; deleting a node takes its notes along
{
  const editor = nodeGraph();
  editor.select(null, null, node(editor, 'a').notes[1]);
  let index = -1;
  editor.on('selection', s => { index = s.note?.index ?? -1; });
  editor.removeNote('a', 0);
  assert(index === 0 && editor.getSelection().note?.text === 'Beside', 'The selected note has a stale index');
  editor.select(node(editor, 'a'));
  editor.deleteSelected();
  assert(find(editor, 'note').length === 0 && find(editor, 'note-tether').length === 0, 'Notes of a deleted node are still drawn');
  editor.undo();
  assert(notes(editor, 'a') === '[{"text":"Beside"}]', 'Undo of the deletion lost the notes');
}

// Asking for text: a prompt (line breaks as \n, empty removes) unless something listens to noteedit
for (const editor of [nodeGraph(), flowchart()]) {
  let asked = '', answer: string | null = 'one\\ntwo';
  editor.promptText = (_, current) => { asked = current; return answer; };
  editor.select(node(editor, 'b'));
  editor.keyDown('n');
  assert(asked === 'New note' && notes(editor, 'b') === '[{"text":"one\\ntwo"}]', `N left ${notes(editor, 'b')}`);
  answer = null;
  editor.keyDown('F2');
  assert(asked === 'one\\ntwo' && notes(editor, 'b') === '[{"text":"one\\ntwo"}]', 'Cancelling the prompt changed the note');
  answer = '';
  const b = box(editor, 'b');
  time += 1000;
  mouse(editor).tap(b.x, b.y); mouse(editor).tap(b.x, b.y);
  assert(notes(editor, 'b') === 'null' && editor.graph.nodes.length === 2, 'Double-clicking a note did not edit it');

  asked = '';
  const edits: string[] = [];
  editor.viewport.k = 2;
  editor.on('noteedit', ({ note, rect }) => edits.push(`${note.node}/${note.index}:${rect.width / box(editor, 'a').w}`));
  editor.select(null, null, node(editor, 'a').notes[0]);
  editor.editSelectedNote();
  assert(asked === '' && edits.join() === 'a/0:2', `noteedit reported "${edits}"`);
}

// A note lying over a flowchart link is what a double-click edits, not the link
{
  const editor = flowchart({ ...PAIR, nodes: [{ id: 'a', x: 0, y: 0, notes: [{ text: 'Over', dx: 200, dy: 0 }] }, { id: 'b', x: 400, y: 0 }] });
  editor.promptText = () => 'Typed';
  time += 1000;
  mouse(editor).tap(200, 0); mouse(editor).tap(200, 0);
  assert(!editor.graph.links[0].label && node(editor, 'a').notes[0].text === 'Typed', 'Double-clicking a note labelled the link below it');
}

// Right-clicking a note reports the note, not the node or link below it
{
  const editor = nodeGraph(), { x, y } = box(editor, 'a');
  let menu = '';
  editor.on('contextmenu', info => { menu = `${info.note?.node}/${info.note?.index} ${info.node} ${info.link}`; });
  const s = editor.viewport.toScreen(x, y);
  editor.contextMenu(s.x, s.y);
  assert(menu === 'a/0 null null' && editor.selectedNote === node(editor, 'a').notes[0], `The menu reported "${menu}"`);
}

// Drawing: above the nodes, joined to the node, dimmed with it, in the theme's colours, text lined up on the left
{
  const editor = nodeGraph({ ...PAIR, nodes: [...PAIR.nodes.slice(0, 1), { id: 'b', x: 400, y: 0, notes: [{ text: 'long line\nx', dx: 0, dy: 60 }, { text: 'On top', dx: 0, dy: 0 }] }, { id: 'c', x: 0, y: 400, notes: [{ text: 'far' }] }] });
  const commands = editor.scene().commands, at = (role: SceneRole) => commands.map((c, i) => (c.role === role ? i : -1)).filter(i => i >= 0);
  assert(Math.max(...at('note-tether')) < Math.min(...at('node')) && Math.min(...at('note')) > Math.max(...at('node')), 'Notes are not drawn above the nodes and their lines below');
  assert(!find(editor, 'note-tether').some(c => c.node === 'b' && c.note === 1), 'A note on top of its node has a line to it');
  const lines = find(editor, 'note-text').filter(c => c.node === 'b' && c.note === 0) as (DrawCommand & { type: 'text' })[];
  assert(lines.length === 2 && lines[0].x - 9 * 6 / 2 === lines[1].x - 6 / 2, 'Lines of a note do not start at the same x');
  editor.select(node(editor, 'a'));
  const alpha = (id: string) => find(editor, 'note').find(c => c.node === id)!.alpha;
  assert(alpha('a') === 1 && alpha('b') === 1 && alpha('c') === .25, 'Notes are not dimmed with their nodes');
  editor.theme = LIGHT_THEME;
  editor.select(null, null, node(editor, 'a').notes[0]);
  const cards = find(editor, 'note');
  assert(cards.every(c => c.fill === LIGHT_THEME.note) && cards[0].stroke === LIGHT_THEME.highlight && cards[1].stroke === LIGHT_THEME.noteBorder, 'Notes ignore the theme or the selection');
}

// Fitting the view includes notes
{
  const editor = nodeGraph({ nodes: [{ id: 'a', x: 0, y: 0, notes: [{ text: 'Far away', dx: 900, dy: 0 }] }], links: [] });
  editor.viewport.width = 800; editor.viewport.height = 600;
  editor.fitView();
  const { x, w } = box(editor, 'a');
  assert(editor.viewport.toScreen(x + w / 2, 0).x <= 800, 'A note is outside the fitted view');
}

// Layouts leave room for notes on either side, and don't change where nothing has notes
{
  const tree = (kids: number, note?: (id: string) => NoteData[] | undefined): GraphData => {
    const nodes: GraphData['nodes'] = [{ id: 'r', kind: ROOT_KIND }], links: GraphData['links'] = [];
    for (let i = 0; i < kids; i++) {
      nodes.push({ id: `k${i}` }); links.push({ source: 'r', target: `k${i}` });
      for (let j = 0; j < (i % 3) + 1; j++) { nodes.push({ id: `k${i}${j}` }); links.push({ source: `k${i}`, target: `k${i}${j}` }); }
    }
    return { nodes: nodes.map(n => ({ ...n, notes: note?.(String(n.id)) })), links };
  };
  const long = 'A fairly long note that wraps over a handful of lines because it says quite a lot about the node';
  const placements: Record<string, (id: string) => NoteData[] | undefined> = {
    'beside every node': () => [{ text: long }],
    'left of every node': () => [{ text: long, dx: -130, dy: 0 }],
    'left of inner nodes': id => (id.length < 3 ? [{ text: long, dx: -130, dy: 0 }] : undefined),
    'two on inner nodes': id => (id.length < 3 ? [{ text: long }, { text: 'Second' }] : undefined),
    'below one leaf': id => (id === 'k00' ? [{ text: long, dx: 0, dy: 90 }] : undefined),
  };
  const checkClear = (editor: Editor, name: string) => {
    const boxes = editor.graph.nodes.flatMap(n => [
      { name: String(n.id), x: n.x, y: n.y, ...editor.shape.size(n) },
      ...n.notes.map((note, i) => ({ name: `${n.id}~${i}`, ...noteBox(note, editor.shape) })),
    ]);
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => assert(!overlap(a, b), `${name}: ${a.name} overlaps ${b.name}`)));
  };
  for (const [name, note] of Object.entries(placements)) {
    for (const kids of [2, 5]) {
      for (const layout of ['tree', 'radial'] as const) {
        const editor = nodeGraph(tree(kids, note));
        editor.look = { ...editor.look, shape: 'rounded' };
        editor.arrange(layout);
        checkClear(editor, `${layout} of ${kids}, notes ${name}`);
      }
      for (const direction of ['TB', 'LR'] as const) {
        const editor = flowchart(tree(kids, note));
        editor.autoLayout(direction);
        checkClear(editor, `flowchart ${direction} of ${kids}, notes ${name}`);
      }
    }
  }
  const plain = nodeGraph(tree(2));
  plain.arrange('tree');
  assert([...new Set(plain.graph.nodes.map(n => n.y))].join() === '0,90,180', 'The tree layout changed for a graph without notes');
}

// Data: invalid notes are rejected without touching the graph; a half offset counts as none
{
  const editor = nodeGraph();
  for (const bad of ['text', [{ dx: 1 }], [null]]) {
    let message = '';
    try { editor.graph.setData({ nodes: [{ id: 'z', notes: bad as unknown as NoteData[] }], links: [] }); } catch (e) { message = (e as Error).message; }
    assert(message.includes('Node notes must be'), `Notes ${JSON.stringify(bad)} were accepted`);
  }
  assert(editor.graph.nodes.length === 2, 'Rejected notes replaced the graph');
  editor.loadGraph({ nodes: [{ id: 'z', notes: [{ text: 'half', dx: 5 }] }], links: [] });
  assert(notes(editor, 'z') === '[{"text":"half"}]', 'A note with only dx got an offset');
}

// Text format: what is written reads back the same, also when the text looks like other syntax
{
  const texts = ['Simple', 'Two\nlines\n', 'C:\\new \\n', 'Costs #3 -> maybe | [5]', 'a = {"x": 1}', 'at @ 3,4', 'mail me @', 'x ~ y', ''];
  const data: GraphData = { nodes: [{ id: 'A', label: 'A', notes: texts.flatMap(text => [{ text }, { text, dx: -12, dy: 40 }]) }, { id: 'B', label: 'B' }], links: [] };
  const back = parseText(graphToText(data));
  assert(JSON.stringify(back) === JSON.stringify(data), `Notes changed in a round trip:\n${graphToText(data)}\n${JSON.stringify(back.nodes)}`);

  const hand = parseText('A -> B\nmy-node ~ Hello   # not a comment\nmy-node ~ Up @ 0,-60\n# A ~ commented out');
  assert(JSON.stringify(hand.nodes[2]) === '{"id":"my-node","label":"my-node","notes":[{"text":"Hello   # not a comment"},{"text":"Up","dx":0,"dy":-60}]}', JSON.stringify(hand.nodes));
  assert(hand.nodes.length === 3 && !hand.nodes[0].notes, 'A commented-out note was read');

  const other = parseText('A: about ~ 5\nA -> B | ~ 10\nA = {"a ~ b": 1}\na~b -> A');
  assert(other.nodes.every(n => !n.notes) && other.nodes[0].label === 'about ~ 5' && other.links[0].label === '~ 10' && other.nodes[2].id === 'a~b',
    'A tilde in a title, label, data or id was read as a note');
}

console.log('note tests passed');
