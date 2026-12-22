import type { DrawCommand, SceneRole } from '../src/canvas/scene';
import { DARK_THEME, LIGHT_THEME } from '../src/canvas/theme';
import { graphToText, parseText } from '../src/core/format';
import { setTextMeasurer } from '../src/core/text';
import type { GraphLink, GraphNode } from '../src/core/types';
import { SequenceEditor } from '../src/uml/sequence/editor';

setTextMeasurer((text, size) => text.length * size * .55);

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function load(text: string): SequenceEditor {
  const editor = new SequenceEditor();
  editor.viewport.width = 1000; editor.viewport.height = 800;
  editor.loadGraph(parseText(text));
  // Tests point at world positions
  Object.assign(editor.viewport, { k: 1, x: 0, y: 0 });
  return editor;
}
const find = (e: SequenceEditor, role: SceneRole, match: Partial<DrawCommand> = {}) =>
  e.scene().commands.filter(c => c.role === role && Object.entries(match).every(([k, v]) => (c as unknown as Record<string, unknown>)[k] === v));
const node = (e: SequenceEditor, id: string): GraphNode => e.graph.nodes.find(n => n.id === id)!;
const message = (e: SequenceEditor, label: string): GraphLink => e.graph.links.find(l => l.label === label)!;
const line = (e: SequenceEditor, label: string) => e.layout.messages.get(message(e, label))!;
const order = (e: SequenceEditor) => e.graph.links.map(l => (l.parent ? `${l.label}(${l.parent.id})` : l.label)).join(' ');
const people = (e: SequenceEditor) => e.layout.participants.map(n => n.id).join('');
const mouse = (x: number, y: number) => ({ id: 1, x, y, type: 'mouse' as const, time: 0 });
function drag(e: SequenceEditor, from: { x: number; y: number }, to: { x: number; y: number }, mods = {}): void {
  e.pointerDown(mouse(from.x, from.y), mods);
  for (let i = 1; i <= 10; i++) e.pointerMove(mouse(from.x + (to.x - from.x) * i / 10, from.y + (to.y - from.y) * i / 10));
  e.pointerUp(mouse(to.x, to.y));
}
const middle = (e: SequenceEditor, label: string) => { const [a, b] = line(e, label); return { x: (a.x + b.x) / 2, y: a.y }; };

// Participants stand in the order of the nodes and messages run down in the order of the links, whatever positions the data has
{
  const e = new SequenceEditor();
  e.loadGraph({
    nodes: [{ id: 'B', x: 900, y: 40 }, { id: 'A', x: -5, y: 3 }, { id: 'C' }],
    links: [{ source: 'A', target: 'C', label: 'one' }, { source: 'C', target: 'B', label: 'two' }],
  });
  assert(node(e, 'B').x < node(e, 'A').x && node(e, 'A').x < node(e, 'C').x, 'Participants from left to right');
  assert(line(e, 'one')[0].y < line(e, 'two')[0].y && line(e, 'one')[0].y > 0, 'Messages from top to bottom, below the heads');
  assert(line(e, 'one').every(p => p.y === line(e, 'one')[0].y), 'Messages are level');
}

// There is room for the texts: between neighbours, over several participants, and beside a message to oneself
{
  const long = 'a rather long message text that needs a lot of room', width = long.length * 12 * .55;
  const e = load(`A\nB\nC\nD\nA -> B | ${long}\nB -> C | short\nC -> C | ${long}\nA -> D | ${long} ${long}`);
  assert(node(e, 'B').x - node(e, 'A').x > width, 'Between neighbours');
  assert(node(e, 'D').x - node(e, 'C').x > width, 'Beside a message to oneself');
  assert(node(e, 'D').x - node(e, 'A').x > width * 2, 'Over several participants');
  const rects = find(e, 'link-label').flatMap(c => (c.type === 'rect' ? [c] : []));
  rects.forEach((a, i) => rects.slice(i + 1).forEach(b => assert(a.y + a.h <= b.y || b.y + b.h <= a.y || a.x + a.w <= b.x || b.x + b.w <= a.x, 'Texts overlap')));
}

// Calls, replies and asynchronous messages have their own arrows
{
  const e = load('A -> B | call\nB -> A :: reply | answer\nA -> B :: async | event');
  const look = (i: number) => { const a = find(e, 'arrow', { link: i })[0]; return `${a.type === 'poly' && a.closed ? 'filled' : 'open'}${find(e, 'link', { link: i })[0].dash ? ' dashed' : ''}`; };
  assert(look(0) === 'filled' && look(1) === 'open dashed' && look(2) === 'open', `${look(0)} / ${look(1)} / ${look(2)}`);
}

// A participant is busy from a call until its reply; nested calls nest; asynchronous messages don't make anyone busy
{
  const e = load('A -> B | call\nB -> C | inner\nC -> B :: reply | done\nB -> B | think\nB -> A :: reply | answer\nA -> C :: async | event');
  const bars = e.layout.activations.map(a => `${a.node.id}:${a.top}-${a.bottom}`).sort().join(' ');
  const y = (l: string) => line(e, l)[0].y;
  assert(bars === `B:${y('call')}-${y('answer')} C:${y('inner')}-${y('done')}`, `Activations: ${bars}`);
  assert(Math.abs(line(e, 'inner')[0].x - node(e, 'B').x) === 5 && line(e, 'call')[0].x === node(e, 'A').x, 'Messages start at the bar, or at the lifeline without one');
}

// Fragments surround their messages, nested ones inside, and each branch can answer the call from before it
{
  const text = 'A\nB\nPick :: alt\nPick: in stock\nNone :: else\nNone: sold out\nAgain :: loop\nA -> B | ask\nPick {\n  B -> B | look\n  Again {\n    B -> B | count\n  }\n  B -> A :: reply | yes\n  None {\n    B -> A :: reply | no\n  }\n}\nA -> B :: async | bye';
  const e = load(text);
  const f = (id: string) => e.layout.fragments.get(node(e, id))!, y = (l: string) => line(e, l)[0].y;
  assert(f('Pick').t < y('look') && f('Pick').b > y('no') && f('Pick').b < y('bye') && f('Pick').t > y('ask'), 'The fragment holds its messages and no others');
  assert(f('Again').l > f('Pick').l && f('Again').r < f('Pick').r && f('Again').b < y('yes'), 'The loop is nested');
  assert(f('None').t > y('yes') && f('None').t < y('no') && f('None').l === f('Pick').l, 'The branch begins after the first one');
  assert(e.layout.activations.length === 1 && e.layout.activations[0].bottom === y('no'), 'Both branches reply to the same call');
  const labels = find(e, 'label').flatMap(c => (c.type === 'text' ? [c.text] : []));
  assert(['alt', '[in stock]', 'loop', '[sold out]'].every(t => labels.includes(t)) && !labels.includes('[Again]'), `Fragment labels: ${labels.join()}`);
  assert(graphToText(e.graph.toData(), e.textOptions).includes('Pick {\n  B -> B | look\n  Again {\n    B -> B | count\n  }\n  B -> A :: reply | yes\n  None {\n    B -> A :: reply | no\n  }\n}'), 'Blocks in the text format');
  const again = load(graphToText(e.graph.toData(), e.textOptions));
  assert(JSON.stringify(again.graph.toData()) === JSON.stringify(e.graph.toData()), 'Text round trip');
}

// The order of the participants survives the text format, although messages mention them in another order
{
  const e = load('C\nB\nA\nA -> B | x');
  assert(people(load(graphToText(e.graph.toData(), e.textOptions))) === 'CBA', 'With nodeOrder');
  assert(graphToText({ nodes: [{ id: 'B' }, { id: 'A' }], links: [{ source: 'A', target: 'B' }] }) === 'A - B', 'Without it, plain nodes get no line of their own');
}

// Dragging a participant changes its place: a layout change that undo reverts
{
  const e = load('A\nB\nC\nA -> B | x\nB -> C | y');
  const kinds: string[] = [];
  e.on('change', c => kinds.push(c.kind));
  drag(e, node(e, 'A'), { x: node(e, 'C').x + 10, y: 300 });
  assert(people(e) === 'BCA' && kinds.join() === 'layout', `Moved to the end: ${people(e)} ${kinds.join()}`);
  assert(node(e, 'A').y < 0, 'Heads stay in their row');
  e.undo();
  assert(people(e) === 'ABC' && node(e, 'A').x < node(e, 'B').x, 'Undo');
  drag(e, node(e, 'A'), { x: node(e, 'A').x + 12, y: -20 });
  assert(kinds.length === 2 && people(e) === 'ABC', 'A drag that changes nothing reports nothing');
}

// Dragging a message changes its place, in and out of fragments, one place at a time
{
  const e = load('A\nB\nL :: loop\nA -> B | 1\nL {\n  A -> B | 2\n  A -> B | 3\n}\nA -> B | 4');
  const kinds: string[] = [];
  e.on('change', c => kinds.push(c.kind));
  const to = (label: string, y: number) => { e.select(null); drag(e, middle(e, label), { x: middle(e, label).x, y }); };
  to('1', line(e, '2')[0].y - 30);
  assert(order(e) === '1(L) 2(L) 3(L) 4' && kinds.join() === 'edit', `Into the loop: ${order(e)} ${kinds.join()}`);
  to('1', line(e, '3')[0].y);
  assert(order(e) === '2(L) 3(L) 1(L) 4', `Down inside it: ${order(e)}`);
  to('1', line(e, '4')[0].y + 40);
  assert(order(e) === '2(L) 3(L) 4 1', `Out of it to the end: ${order(e)}`);
  to('4', 0);
  assert(order(e) === '4 2(L) 3(L) 1', `Past the loop to the top: ${order(e)}`);
  for (let i = 0; i < 4; i++) e.undo();
  assert(order(e) === '1 2(L) 3(L) 4', `Undo: ${order(e)}`);
  e.readOnly = true;
  to('4', 0);
  assert(order(e) === '1 2(L) 3(L) 4', 'Read-only');
}

// Fragments are drawn around the selected message; else splits them; an emptied one disappears
{
  const e = load('A -> B | 1\nA -> B | 2\nA -> B | 3');
  e.select(null, message(e, '1'));
  e.addFragment('alt', 'fine');
  const alt = message(e, '1').parent!;
  message(e, '2').parent = alt; message(e, '3').parent = alt; e.updateNode('A', { label: 'A' }); // as if dragged in
  e.select(null, message(e, '2'));
  e.addFragment('else', 'not fine');
  const other = message(e, '2').parent!;
  assert(alt.kind === 'alt' && alt.label === 'fine' && other.kind === 'else' && other.parent === alt && message(e, '3').parent === other && message(e, '1').parent === alt, 'Else takes the messages from the selected one on');
  e.select(null, message(e, '3'));
  e.addFragment('else');
  assert(message(e, '3').parent!.parent === alt && message(e, '3').parent !== other, 'A second else is another branch, not nested');
  e.select(null, message(e, '1')); e.deleteSelected();
  e.select(null, message(e, '2')); e.deleteSelected();
  assert(!e.graph.nodes.includes(other) && e.graph.nodes.includes(alt), 'A branch without messages is dropped');
  e.undo();
  assert(e.graph.nodes.some(n => n.label === 'not fine') && !!message(e, '2'), 'Undo brings both back');
  e.select(null, message(e, '3'));
  e.addFragment('nonsense');
  assert(e.graph.nodes.filter(n => n.kind).length === 3, 'Unknown fragments are refused');
}

// Deleting a fragment keeps its messages, one level up; deleting a participant removes its messages
{
  const e = load('A\nB\nC\nO :: opt\nL :: loop\nO {\n  L {\n    A -> B | 1\n  }\n  B -> C | 2\n}');
  e.select(node(e, 'L')); e.deleteSelected();
  assert(order(e) === '1(O) 2(O)', order(e));
  e.select(node(e, 'C')); e.deleteSelected();
  assert(order(e) === '1(O)', order(e));
}

// Drawing a link adds a message where it is drawn: at that height, inside the fragment there, also to oneself
{
  const e = load('A\nB\nL :: loop\nA -> B | 1\nL {\n  A -> B | 2\n  A -> B | 3\n}');
  const between = (line(e, '2')[0].y + line(e, '3')[0].y) / 2;
  drag(e, { x: node(e, 'B').x, y: between }, { x: node(e, 'A').x, y: between }, { link: true });
  const added = e.graph.links[2];
  assert(e.graph.links.length === 4 && added.s.id === 'B' && added.t.id === 'A' && added.parent?.id === 'L', 'Between the two, in the loop');
  const y = e.layout.bottom - 10;
  drag(e, { x: node(e, 'A').x, y }, { x: node(e, 'A').x + 6, y: y - 6 }, { link: true });
  assert(e.graph.links.length === 5 && e.graph.links[4].s === e.graph.links[4].t && !e.graph.links[4].parent, 'To oneself, at the end');
  assert(line(e, '1').length === 2 && e.layout.messages.get(e.graph.links[4])!.length === 4, 'A message to oneself loops');
}

// Participants are added where the pointer is, kinds cycle, and a fragment's condition is asked for as such
{
  const e = load('A\nB\nA -> B | 1');
  e.addNode({ x: (node(e, 'A').x + node(e, 'B').x) / 2, y: 0 });
  assert(e.graph.nodes[1].label === 'New' && e.graph.links.length === 1, 'Between the two, without a message');
  e.select(node(e, 'A')); e.keyDown('k');
  assert(node(e, 'A').kind === 'actor', 'Actor');
  e.select(null, e.graph.links[0]); e.keyDown('k'); e.keyDown('f');
  const alt = e.graph.links[0].parent!;
  assert(e.graph.links[0].kind === 'async' && alt.kind === 'alt', 'K changes the message, F puts it in a fragment');
  let asked = 'nothing';
  e.promptText = (_, current) => { asked = current; return 'in stock'; };
  e.select(alt); e.keyDown('k'); e.keyDown('F2');
  assert(asked === '' && alt.label === 'in stock' && alt.kind === 'opt', `Condition: asked with "${asked}"`);
}

// Clicking a lifeline selects its participant; what is inside a fragment stays reachable
{
  const e = load('A\nB\nL :: loop\nL {\n  A -> B | 1\n}');
  const f = e.layout.fragments.get(node(e, 'L'))!;
  assert(e.pickNode(node(e, 'A').x + 3, line(e, '1')[0].y + 12)?.id === 'A', 'Lifeline');
  assert(e.pickNode(f.l + 10, f.t + 8)?.id === 'L' && e.pickNode(f.l, f.b - 20)?.id === 'L', 'Label and border');
  assert(e.pickNode(middle(e, '1').x, line(e, '1')[0].y + 8) === null && e.pickEdge(middle(e, '1').x, line(e, '1')[0].y)?.label === '1', 'Message inside');
}

// Notes hang below their participant's head, and the messages start below them
{
  const e = load('A -> B | 1\nA ~ First\\nsecond\\nthird');
  const note = find(e, 'note')[0];
  assert(note.type === 'rect' && note.y > 0 && Math.abs(note.x + note.w / 2 - node(e, 'A').x) < 1e-6 && line(e, '1')[0].y > note.y + note.h, 'Note between head and first message');
}

// Fitting the view shows the lifelines to their end; both themes draw without invalid numbers
{
  const e = load(Array.from({ length: 30 }, (_, i) => `A -> B | m${i}`).join('\n'));
  e.fitView();
  const end = e.viewport.toScreen(0, e.layout.bottom);
  assert(end.y <= 800 && end.y > 700, `The diagram should fit: ${end.y}`);
  const dark = JSON.stringify(e.scene());
  assert(!/NaN|Infinity/.test(dark) && e.nodeColor('A') === DARK_THEME.palette[0], 'Dark');
  e.theme = LIGHT_THEME;
  assert(JSON.stringify(e.scene()) !== dark && e.nodeColor('A') === LIGHT_THEME.palette[0], 'Light');
  assert(new SequenceEditor().scene().commands.length === 0, 'An empty diagram draws nothing');
}

console.log('sequence tests passed');
