import type { Editor } from '../src/canvas/editor';
import { linkPath, type DrawCommand, type SceneRole } from '../src/canvas/scene';
import { DARK_THEME, LIGHT_THEME } from '../src/canvas/theme';
import { graphToText, parseText } from '../src/core/format';
import { setTextMeasurer } from '../src/core/text';
import type { GraphNode } from '../src/core/types';
import { UmlEditor } from '../src/uml/editor';
import { NOTATIONS, UML_KINDS, type UmlGraphType } from '../src/uml/notation';

setTextMeasurer((text, size) => text.length * size * .55);

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

const find = (editor: Editor, role: SceneRole, match: Partial<DrawCommand> = {}) =>
  editor.scene().commands.filter(c => c.role === role && Object.entries(match).every(([k, v]) => (c as unknown as Record<string, unknown>)[k] === v));
const texts = (editor: Editor, role: SceneRole, match: Partial<DrawCommand> = {}) => find(editor, role, match).flatMap(c => (c.type === 'text' ? [c.text] : []));

function load(type: UmlGraphType, text: string): UmlEditor {
  const editor = new UmlEditor(type);
  editor.viewport.width = 1000; editor.viewport.height = 800;
  editor.loadGraph(parseText(text));
  // Tests point at world positions
  Object.assign(editor.viewport, { k: 1, x: 0, y: 0 });
  return editor;
}
const node = (e: UmlEditor, id: string): GraphNode => e.graph.nodes.find(n => n.id === id)!;
const box = (e: UmlEditor, id: string) => {
  const n = node(e, id), { w, h } = e.shape.size(n);
  return { l: n.x - w / 2, r: n.x + w / 2, t: n.y - h / 2, b: n.y + h / 2, w, h };
};
const mouse = (x: number, y: number) => ({ id: 1, x, y, type: 'mouse' as const, time: 0 });
function drag(e: UmlEditor, at: { x: number; y: number }, by: { x: number; y: number }, mods = {}): void {
  const from = { x: at.x, y: at.y }; // `at` may be the node that moves
  e.pointerDown(mouse(from.x, from.y), mods);
  // The first move only passes the tap slop; what matters is where the pointer ends up
  for (let i = 1; i <= 4; i++) e.pointerMove(mouse(from.x + by.x * i / 4, from.y + by.y * i / 4));
  e.pointerUp(mouse(from.x + by.x, from.y + by.y));
}
const commits = (e: Editor) => { const kinds: string[] = []; e.on('change', c => kinds.push(c.kind)); return kinds; };

// A class lists attributes and operations in separate compartments, below its keyword and name
{
  const e = load('class', 'Animal :: abstract\nAnimal | #name: string\nAnimal | +speak(): void\nAnimal | -age: int\nOrder | +id: int\nBare');
  assert(texts(e, 'label', { node: 'Animal' }).join() === '«abstract»,Animal', 'Keyword and name');
  assert(texts(e, 'member', { node: 'Animal' }).join() === '#name: string,-age: int,+speak(): void', 'Attributes come before operations');
  assert(find(e, 'divider', { node: 'Animal' }).length === 1, 'A line separates attributes and operations');
  assert(find(e, 'divider', { node: 'Order' }).length === 0 && texts(e, 'member', { node: 'Bare' }).length === 0, 'Empty compartments are left out');
  assert(node(e, 'Animal').members.join() === '#name: string,+speak(): void,-age: int', 'Drawing must not reorder the data');
}

// Relationships have their own ends and lines
{
  const e = load('class', `A -> B :: inheritance\nC -> D :: realization\nE - F :: composition\nG - H :: aggregation\nI -> J :: dependency\nK -> L\nM - N\nO -> P :: uses`);
  const look = (i: number) => {
    const ends = find(e, 'arrow', { link: i }), line = find(e, 'link', { link: i })[0];
    return `${ends.map(c => (c.type === 'poly' ? `${c.points.length}${c.closed ? c.fill === DARK_THEME.background ? 'hollow' : 'filled' : 'open'}` : '')).join('+')}${line.dash ? ' dashed' : ''}`;
  };
  assert(look(0) === '3hollow', `Inheritance: ${look(0)}`);
  assert(look(1) === '3hollow dashed', `Realization: ${look(1)}`);
  assert(look(2) === '4filled', `Composition: ${look(2)}`);
  assert(look(3) === '4hollow', `Aggregation: ${look(3)}`);
  assert(look(4) === '3open dashed', `Dependency: ${look(4)}`);
  assert(look(5) === '3open' && look(6) === '', `Associations: ${look(5)} / ${look(6)}`);
  assert(look(7) === '3open' && texts(e, 'link-label', { link: 7 }).join() === '«uses»', 'An unknown kind is an association with a keyword');
  // The diamond is at the whole, the triangle at the superclass, and superclasses go on top
  const diamond = find(e, 'arrow', { link: 2 })[0];
  assert(diamond.type === 'poly' && Math.abs(diamond.points[0].y - box(e, 'E').b) < 1e-6, 'The diamond should touch the source');
  assert(node(e, 'B').y < node(e, 'A').y && node(e, 'D').y < node(e, 'C').y && node(e, 'E').y < node(e, 'F').y, 'Superclass above subclass, whole above part');
}

// Subclasses join at one point of their superclass; other links to it keep their distance
{
  const e = load('class', 'B -> A :: inheritance\nC -> A :: inheritance\nD -> A\nE -> A');
  const tip = (i: number) => { const p = linkPath(e, e.graph.links[i]); return p[p.length - 1]; };
  assert(tip(0).x === tip(1).x && tip(0).y === tip(1).y, 'Generalizations should share their end');
  assert(Math.abs(tip(2).x - tip(3).x) > 10, 'Associations should be spaced along the side');
}

// Several links between the same classes, and one from a class to itself, stay apart
{
  const e = load('class', 'A -> B | first\nA -> B | second\nB -> A | back\nA -> A :: "parent" "child"');
  assert(e.graph.links.length === 4, 'Parallel links and self-links are allowed');
  const paths = e.graph.links.slice(0, 3).map(l => linkPath(e, l).map(p => Math.round(p.x)).join());
  assert(new Set(paths).size === 3, `Parallel links overlap: ${paths.join(' / ')}`);
  const loop = linkPath(e, e.graph.links[3]), a = box(e, 'A');
  assert(Math.abs(loop[0].x - a.r) < 1e-6 && Math.abs(loop[loop.length - 1].y - a.t) < 1e-6, 'A loop goes from the right side to the top');
  assert(texts(e, 'link-end-label', { link: 3 }).join() === 'parent,child', 'End texts are drawn');
}

// Routes stay horizontal and vertical, end on their nodes and keep clear of the others
{
  let seed = 3;
  const random = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
  for (let run = 0; run < 60; run++) {
    const e = new UmlEditor('class'), n = 3 + random(10);
    e.loadGraph({
      nodes: Array.from({ length: n }, (_, id) => ({ id, label: `Class${id}`, members: Array.from({ length: random(5) }, (_, i) => `+field${i}: string`) })),
      links: Array.from({ length: n + random(n) }, () => ({ source: random(n), target: random(n), kind: [undefined, 'inheritance', 'composition'][random(3)] })),
    });
    for (const l of e.graph.links) {
      const p = linkPath(e, l);
      assert(p.every((q, i) => !i || Math.abs(q.x - p[i - 1].x) < 1e-6 || Math.abs(q.y - p[i - 1].y) < 1e-6), `Run ${run}: a link runs diagonally`);
      for (const [at, end] of [[p[0], l.s], [p[p.length - 1], l.t]] as const) {
        const { w, h } = e.shape.size(end), dx = Math.abs(at.x - end.x) - w / 2, dy = Math.abs(at.y - end.y) - h / 2;
        assert(Math.max(dx, dy) < 1e-6 && Math.max(dx, dy) > -1e-6, `Run ${run}: a link doesn't end on its node's border`);
      }
      const hit = e.graph.nodes.find(o => o !== l.s && o !== l.t && p.some((q, i) => {
        const { w, h } = e.shape.size(o);
        return i && Math.max(q.x, p[i - 1].x) > o.x - w / 2 && Math.min(q.x, p[i - 1].x) < o.x + w / 2
          && Math.max(q.y, p[i - 1].y) > o.y - h / 2 && Math.min(q.y, p[i - 1].y) < o.y + h / 2;
      }));
      assert(!hit, `Run ${run}: a link runs through ${String(hit?.id)}`);
    }
  }
}

// Loading the same diagram again, and undoing back to it, draws it the same: routes belong to the new link objects too
{
  const text = 'A -> B\nA -> C\nA -> D\nC -> B :: inheritance\nD -> B :: inheritance';
  const e = load('class', text), routes = () => JSON.stringify(e.graph.links.map(l => linkPath(e, l))), before = routes();
  e.loadGraph(parseText(text));
  assert(routes() === before, 'Loading the same diagram again changes its routes');
  Object.assign(e.viewport, { k: 1, x: 0, y: 0 });
  drag(e, node(e, 'A'), { x: 130, y: -50 });
  assert(routes() !== before, 'Dragging a node should move its links');
  e.undo();
  assert(routes() === before, 'Undo should restore the routes');
}

// Labels don't cover each other or the nodes
{
  const e = load('state', 'A -> B | confirm the choice\nB -> A | ask for more\nA -> B | give up\nB -> C | done\nC -> A | start all over again');
  const rects = find(e, 'link-label').flatMap(c => (c.type === 'rect' ? [c] : []));
  assert(rects.length === 5, 'Every label is drawn');
  rects.forEach((a, i) => rects.slice(i + 1).forEach(b =>
    assert(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, 'Two labels overlap')));
}

// A container fits what is in it: title, notes, loops and nested containers included
{
  const e = load('state', 'Outer { Inner, A }\nInner { B, C }\nB -> C\nB -> B | again\nA ~ A note beside it\nOuter | entry / log\nStart -> Outer');
  const contains = (outer: string, inner: string) => { const o = box(e, outer), i = box(e, inner); return o.l < i.l && o.r > i.r && o.t < i.t && o.b > i.b; };
  assert(contains('Outer', 'Inner') && contains('Outer', 'A') && contains('Inner', 'B') && contains('Inner', 'C'), 'Containers should surround their contents');
  const note = find(e, 'note', { node: 'A' })[0], loop = linkPath(e, e.graph.links[1]);
  assert(note.type === 'rect' && note.x + note.w < box(e, 'Outer').r, 'The note should be inside');
  assert(loop.every(p => p.x < box(e, 'Inner').r && p.y > box(e, 'Inner').t), 'The loop should be inside');
  assert(texts(e, 'member', { node: 'Outer' }).join() === 'entry / log', "A composite state shows its own actions");
  const order = e.scene().commands.map(c => c.role);
  assert(order.lastIndexOf('container') < order.indexOf('link') && order.indexOf('link') < order.indexOf('node'), 'Containers lie below links and nodes');
}

// Dragging a container moves everything in it, as one undoable layout change
{
  const e = load('class', 'Shop :: package\nShop { Order, Line }\nOrder - Line :: composition\nOther');
  const kinds = commits(e), before = JSON.stringify(e.graph.toData());
  const at = (id: string) => ({ x: node(e, id).x, y: node(e, id).y });
  const [order, line, other, shop] = [at('Order'), at('Line'), at('Other'), box(e, 'Shop')];
  drag(e, { x: node(e, 'Shop').x, y: shop.t + 10 }, { x: 100, y: 40 });
  assert(at('Order').x - order.x === 100 && at('Line').y - line.y === 40 && at('Other').x === other.x, 'Contents should move by the same amount');
  assert(Math.abs(box(e, 'Shop').l - shop.l - 100) < 1e-6 && kinds.join() === 'layout', `The container follows, committed once: ${kinds.join()}`);
  e.undo();
  assert(JSON.stringify(e.graph.toData()) === before, 'Undo should put everything back');
  assert(Math.abs(box(e, 'Shop').w - shop.w) < 1, 'The container should fit again after undo');
}

// Dropping a node in a container puts it inside; dropping it outside takes it out; Alt stretches the container instead
{
  const e = load('usecase', 'Shop :: system\nShop { Buy, Browse }\nPay');
  const kinds = commits(e);
  const to = (id: string, x: number, y: number, mods = {}) => { const n = node(e, id); drag(e, n, { x: x - n.x, y: y - n.y }, mods); };
  to('Pay', node(e, 'Buy').x + 20, (node(e, 'Buy').y + node(e, 'Browse').y) / 2);
  assert(node(e, 'Pay').parent?.id === 'Shop' && kinds.join() === 'edit', `Dropping inside should join the container: ${kinds.join()}`);
  to('Pay', box(e, 'Shop').r + 300, node(e, 'Buy').y);
  assert(node(e, 'Pay').parent === null, 'Dropping outside should leave it');
  const right = box(e, 'Shop').r;
  to('Buy', right + 100, node(e, 'Buy').y, { alone: true });
  assert(node(e, 'Buy').parent?.id === 'Shop' && box(e, 'Shop').r > right + 100, 'With Alt the container stretches');
  e.readOnly = true;
  to('Browse', box(e, 'Shop').r + 300, 0);
  assert(node(e, 'Browse').parent?.id === 'Shop', 'Read-only diagrams keep their containers');
}

// The inside of a container is empty space: it can be panned and added to. Its title and border select it
{
  const e = load('class', 'Shop :: package\nShop { A, B }\nA -> B');
  const shop = box(e, 'Shop');
  assert(e.pickNode(shop.l + 15, shop.b - 30) === null, 'The inside should not be the container');
  assert(e.pickNode(node(e, 'Shop').x, shop.t + 12)?.id === 'Shop' && e.pickNode(shop.l + 1, node(e, 'Shop').y)?.id === 'Shop', 'Title and border should be');
  assert(e.pickNode(node(e, 'A').x, node(e, 'A').y)?.id === 'A', 'Nodes lie above their container');
  e.addNode({ x: node(e, 'A').x, y: shop.b - 20 });
  assert(e.graph.nodes[3].parent?.id === 'Shop', 'A node added inside belongs to the container');
  e.selectInRect({ x: shop.l + 5, y: shop.t + 5 }, { x: shop.r - 5, y: shop.b + 200 });
  assert(!e.selectedNodes().some(n => n.id === 'Shop') && e.selectedNodes().length === 3, 'A box inside a container selects only what is in it');
}

// Deleting a container keeps what was in it, one level up
{
  const e = load('state', 'Outer { Inner }\nInner { A, B }\nA -> B');
  e.select(node(e, 'Inner'));
  e.deleteSelected();
  assert(node(e, 'A').parent?.id === 'Outer' && e.graph.links.length === 1, 'Contents should move up');
  e.undo();
  assert(node(e, 'A').parent?.id === 'Inner' && node(e, 'Inner').parent?.id === 'Outer', 'Undo should restore the nesting');
  e.updateNode('Outer', { parent: 'A' });
  assert(node(e, 'Outer').parent === null, 'A node cannot go inside itself');
}

// Links cross the containers their ends are in, and go around the others
{
  const e = load('class', 'P :: package\nP { X, Y }\nX -> Y\nA -> P\nP -> B\nA -> B | around');
  const p = box(e, 'P'), path = linkPath(e, e.graph.links[3]);
  assert(!path.some((q, i) => i && Math.max(q.x, path[i - 1].x) > p.l && Math.min(q.x, path[i - 1].x) < p.r
    && Math.max(q.y, path[i - 1].y) > p.t && Math.min(q.y, path[i - 1].y) < p.b), 'A -> B should go around the package');
}

// Swimlanes stand side by side, equally tall, and hold their nodes; the flow runs down across them
{
  const e = load('activity', 'L1 :: lane\nL2 :: lane\nL3 :: lane\nL1 { A, D }\nL2 { B }\nL3 { C, E }\nA -> B -> C -> D\nB -> E');
  const [a, b, c] = ['L1', 'L2', 'L3'].map(id => box(e, id));
  assert(Math.abs(a.r - b.l) < 1e-6 && Math.abs(b.r - c.l) < 1e-6, 'Lanes should share their borders');
  assert(a.t === b.t && b.t === c.t && a.b === b.b && b.b === c.b, 'Lanes should be equally tall');
  for (const n of e.graph.nodes) if (n.parent) { const lane = box(e, String(n.parent.id)); assert(n.x > lane.l && n.x < lane.r, `${n.id} should be in its lane`); }
  assert(node(e, 'A').y < node(e, 'B').y && node(e, 'B').y < node(e, 'C').y && node(e, 'C').y < node(e, 'D').y, 'Later actions go further down');
  drag(e, node(e, 'E'), { x: node(e, 'B').x - node(e, 'E').x, y: 0 });
  assert(node(e, 'E').parent?.id === 'L2', 'Dropping a node in another lane moves it there');
}

// Members can be added, edited in place and removed; each is one undo step
{
  const e = load('class', 'A | +x: int\nA | +f(): void');
  const kinds = commits(e);
  e.select(node(e, 'A'));
  e.addMember(' +y: int ');
  assert(node(e, 'A').members.join('|') === '+x: int|+f(): void|+y: int', 'Added at the end, trimmed');
  // Double-clicking a row edits that member, although operations are drawn after attributes
  const row = find(e, 'member', { node: 'A' }).find(c => c.type === 'text' && c.text === '+y: int')!;
  assert(row.type === 'text', 'Member row');
  let asked = '';
  e.promptText = (_, current) => { asked = current; return '+z: int'; };
  if (row.type === 'text') for (let i = 0; i < 2; i++) { e.pointerDown(mouse(row.x, row.y)); e.pointerUp(mouse(row.x, row.y)); }
  assert(asked === '+y: int' && node(e, 'A').members[2] === '+z: int', `Double-click should edit the member: ${asked}`);
  e.editMember('A', 0, '');
  assert(node(e, 'A').members.join('|') === '+f(): void|+z: int' && kinds.join() === 'edit,edit,edit', 'An empty text removes the line');
  e.undo(); e.undo(); e.undo();
  assert(node(e, 'A').members.join('|') === '+x: int|+f(): void', 'Undo');
  e.readOnly = true;
  e.select(node(e, 'A')); e.addMember('+no'); e.editMember('A', 0, '+no');
  assert(node(e, 'A').members.length === 2, 'Read-only');
}

// Kinds cycle through the diagram's own, for nodes and links
for (const type of Object.keys(NOTATIONS) as UmlGraphType[]) {
  const e = load(type, 'A -> B');
  e.select(node(e, 'A'));
  const seen = UML_KINDS[type].nodes.map(() => { e.keyDown('k'); return node(e, 'A').kind; });
  e.keyDown('k');
  assert(seen.join() === UML_KINDS[type].nodes.join() && node(e, 'A').kind === undefined, `${type} node kinds: ${seen.join()}`);
  e.select(null, e.graph.links[0]);
  const links = UML_KINDS[type].links.map(() => { e.keyDown('k'); return e.graph.links[0].kind; });
  assert(links.join() === UML_KINDS[type].links.join(), `${type} link kinds: ${links.join()}`);
}

// Link properties: one commit per change, reversed together with the link, restored by undo
{
  const e = load('class', 'A -> B');
  const kinds = commits(e);
  e.select(null, e.graph.links[0]);
  e.updateSelectedEdge({ kind: 'composition', sourceLabel: '1', targetLabel: '0..*', label: 'has', directed: false });
  const l = e.getSelection().link!;
  assert(l.kind === 'composition' && l.sourceLabel === '1' && l.targetLabel === '0..*' && l.label === 'has' && !l.directed && kinds.join() === 'edit', 'All set in one commit');
  e.reverseSelectedEdge();
  const r = e.getSelection().link!;
  assert(r.source === 'B' && r.sourceLabel === '0..*' && r.targetLabel === '1' && !r.directed, 'End texts stay with their nodes, and a diamond needs no arrow');
  e.updateSelectedEdge({ kind: null, label: '' });
  assert(!('kind' in e.getSelection().link!) && !('label' in e.getSelection().link!), 'null and empty clear');
  e.undo(); e.undo(); e.undo();
  assert(JSON.stringify(e.graph.toData().links) === '[{"source":"A","target":"B","directed":true}]', 'Undo restores the plain link');
}

// Routes adjusted by hand attach anywhere along a side, survive saving, and follow the node and container they belong to
{
  const e = load('class', 'P :: package\nP { A, B }\nA -> B\nA | +wide: SomeRatherLongTypeName');
  const l = e.graph.links[0];
  e.select(null, l);
  const [start, end] = linkPath(e, l);
  drag(e, start, { x: 50, y: -3 });
  assert(!!l.waypoints && linkPath(e, l)[0].x > start.x + 20, 'The end should slide along the side');
  const offset = linkPath(e, l)[0].x - node(e, 'A').x, saved = JSON.parse(JSON.stringify(e.graph.toData()));
  const again = new UmlEditor('class');
  again.loadGraph(saved);
  assert(Math.abs(linkPath(again, again.graph.links[0])[0].x - again.graph.nodes.find(n => n.id === 'A')!.x - offset) < 1.5, 'The attachment is kept in JSON');
  const shape = () => linkPath(e, l).map(p => `${Math.round(p.x - node(e, 'P').x)},${Math.round(p.y - node(e, 'P').y)}`).join(' ');
  const relative = shape();
  drag(e, { x: node(e, 'P').x, y: box(e, 'P').t + 10 }, { x: 70, y: -40 });
  assert(shape() === relative, 'Moving the container moves the route with it');
  e.select(null, l); e.keyDown('u');
  assert(!l.waypoints && Math.abs(linkPath(e, l)[0].x - node(e, 'A').x) < 40 && end !== undefined, 'U restores the automatic route');
}

// Every type of diagram draws in both themes, and node colours follow the kind
for (const [type, text] of [['class', 'A :: interface\nA -> B'], ['usecase', 'A :: actor\nA - B'], ['state', 'A :: choice\nA -> B\nS :: start\nE :: end\nH :: history\nS -> A -> E'], ['activity', 'A :: decision\nA -> B\nF :: fork\nX :: flowend\nM :: merge\nF -> X\nF -> M']] as const) {
  const e = load(type, text);
  assert(e.nodeColor('A') === DARK_THEME.umlKinds[node(e, 'A').kind!] && e.nodeColor('B') === DARK_THEME.palette[0], `${type} colours`);
  const dark = JSON.stringify(e.scene());
  e.theme = LIGHT_THEME;
  assert(e.nodeColor('A') === LIGHT_THEME.umlKinds[node(e, 'A').kind!] && JSON.stringify(e.scene()) !== dark, `${type} light theme`);
  assert(!/NaN|null/.test(JSON.stringify(e.scene().commands.map(c => ({ ...c, stroke: 0, fill: 0 })))), `${type} scene has invalid numbers`);
}

// What a diagram consists of survives JSON and the text format
{
  const text = 'Shop: Web shop\nShop :: package\nOrder | -id: int\nOrder | #secret = "a | b"\nOrder ~ A note\nShop { Order, Line }\nOrder - Line :: composition "1" "1..*" | has\nLine -> Money :: dependency';
  const e = load('class', text);
  const again = load('class', graphToText({ ...e.graph.toData(), nodes: e.graph.toData().nodes.map(n => ({ ...n, pinned: false })) }));
  const strip = (editor: UmlEditor) => JSON.stringify(editor.graph.toData(), (k, v) => (['x', 'y', 'pinned'].includes(k) ? undefined : v));
  assert(strip(e) === strip(again), `Text round trip: ${strip(e)} / ${strip(again)}`);
  const json = new UmlEditor('class');
  json.loadGraph(JSON.parse(JSON.stringify(e.graph.toData())));
  assert(strip(json) === strip(e) && Math.abs(node(json, 'Order').x - node(e, 'Order').x) <= .5, 'JSON round trip');
}

console.log('uml tests passed');
