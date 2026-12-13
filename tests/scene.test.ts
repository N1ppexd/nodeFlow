import { FlowEditor } from '../src/flowchart/editor';
import { ForceEditor } from '../src/graph/editor';
import { HANDLE } from '../src/canvas/gesture';
import type { Editor } from '../src/canvas/editor';
import type { DrawCommand, SceneRole } from '../src/canvas/scene';
import { setTextMeasurer } from '../src/core/text';
import { DARK_THEME, LIGHT_THEME, resolveTheme } from '../src/canvas/theme';

setTextMeasurer(() => 30);

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

const find = (editor: Editor, role: SceneRole, match: Partial<DrawCommand> = {}) =>
  editor.scene().commands.filter(c => c.role === role && Object.entries(match).every(([k, v]) => (c as unknown as Record<string, unknown>)[k] === v));
const mouse = (x: number, y: number) => ({ id: 1, x, y, type: 'mouse' as const, time: 0 });

function flowchart(): FlowEditor {
  const editor = new FlowEditor();
  editor.loadGraph({
    nodes: [{ id: 'A', kind: 'start', x: 0, y: 0 }, { id: 'B', x: 0, y: 120 }, { id: 'C', kind: 'end', x: 0, y: 240 }],
    links: [{ source: 'A', target: 'B', label: 'Go' }, { source: 'B', target: 'C' }],
  });
  return editor;
}

// A run highlights the links it walked and the nodes it visited; the current node gets the thicker ring
{
  const editor = flowchart();
  editor.runStart();
  editor.runStep();
  assert(find(editor, 'run-path').map(c => c.link).join() === '0', 'Run highlighting should cover only the walked link A -> B');
  const rings = (id: string) => find(editor, 'node-ring', { node: id });
  assert(rings('A').some(c => c.stroke === '#7be08c' && c.lineWidth === 2), 'Visited node A has no visited ring');
  assert(rings('B').some(c => c.stroke === '#ffd166' && c.lineWidth === 4), 'Current node B has no current ring');
  assert(rings('C').length === 0, 'Unvisited node C has a ring');
  editor.runStop();
  assert(find(editor, 'run-path').length === 0 && find(editor, 'node-ring').length === 0, 'Stopping the run left highlights');
}

// Building a scene reads the run state once per run move, not once per link
{
  const editor = flowchart();
  editor.runStart();
  let reads = 0;
  const runner = editor.runner!;
  const proto = Object.getPrototypeOf(runner);
  const getter = Object.getOwnPropertyDescriptor(proto, 'state')!.get!;
  Object.defineProperty(runner, 'state', { get() { reads++; return getter.call(this); } });
  editor.scene(); editor.scene();
  assert(reads === 0, `Drawing read FlowRunner.state ${reads} times`);
}

// Validation flags draw a dashed ring on the flagged nodes only
{
  const editor = flowchart();
  editor.flagged.add('B');
  const flagged = find(editor, 'node-ring').filter(c => c.dash);
  assert(flagged.length === 1 && flagged[0].node === 'B' && flagged[0].stroke === '#ff4d4d', 'Flagged node B has no dashed ring');
}

// Handles are drawn where gestures grab them, at the shared size, and hidden while read-only
{
  const editor = flowchart();
  editor.select(null, editor.graph.links[1]);
  const handles = find(editor, 'handle');
  assert(handles.length === 2, `Expected 2 handles, got ${handles.length}`);
  for (const h of handles) {
    assert(h.type === 'circle' && h.r === HANDLE.radius / editor.viewport.k && h.link === 1, 'Handle has the wrong size or link');
  }
  const target = handles[1];
  if (target.type !== 'circle') throw new Error('unreachable');
  const before = { x: editor.graph.nodes[2].x, y: editor.graph.nodes[2].y };
  const s = editor.viewport.toScreen(target.x, target.y);
  editor.pointerDown(mouse(s.x, s.y)); editor.pointerMove(mouse(s.x + 80, s.y)); editor.pointerUp(mouse(s.x + 80, s.y));
  assert(editor.graph.nodes[2].x === before.x && editor.graph.nodes[2].y === before.y, 'Pressing the drawn handle dragged the node instead');
  assert(!!editor.graph.links[1].waypoints, 'Pressing the drawn handle did not drag the attachment');
  editor.readOnly = true;
  assert(find(editor, 'handle').length === 0, 'Handles are drawn while read-only');
}

// Link text: flowcharts show the label, node graphs the weight
{
  const flow = flowchart();
  assert(find(flow, 'link-label', { type: 'text' }).map(c => c.type === 'text' && c.text).join() === 'Go', 'Flowchart link label missing');
  const graph = new ForceEditor();
  graph.loadGraph({ nodes: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 100, y: 0 }], links: [{ source: 'a', target: 'b', weight: 5, label: 'ignored' }] });
  assert(find(graph, 'link-label', { type: 'text' }).map(c => c.type === 'text' && c.text).join() === '5', 'Node graph link weight missing');
}

function nodeGraph(): ForceEditor {
  const editor = new ForceEditor();
  editor.setPhysics(false);
  editor.loadGraph({
    nodes: [{ id: 'r', kind: 'root', x: 0, y: 0, weight: 2 }, { id: 'a', x: 100, y: 0, pinned: false }, { id: 'p', x: 0, y: 100, pinned: true }, { id: 'far', x: 300, y: 300, pinned: false }],
    links: [{ source: 'r', target: 'a', directed: true }, { source: 'r', target: 'p' }],
  });
  return editor;
}

// Node graph look: filled or outline, pinned ring, dashed root ring, weight caption
{
  const editor = nodeGraph();
  assert(find(editor, 'node').every(c => c.fill && !c.stroke), 'Filled nodes should only fill');
  editor.look = { ...editor.look, style: 'outline' };
  assert(find(editor, 'node').every(c => c.stroke && !c.fill), 'Outline nodes should only stroke');
  assert(find(editor, 'node-ring', { node: 'p' }).some(c => c.stroke === '#fff'), 'Pinned node has no ring');
  assert(find(editor, 'node-ring', { node: 'a' }).length === 0, 'Unpinned, unselected node has a ring');
  assert(find(editor, 'node-ring', { node: 'r' }).some(c => !!c.dash), 'Root has no dashed ring');
  assert(find(editor, 'weight', { node: 'r' }).length === 1, 'Node weight caption missing');
  assert(find(editor, 'arrow', { link: 0 }).length === 1 && find(editor, 'arrow', { link: 1 }).length === 0, 'Arrowheads should match link direction');
}

// Selecting a node dims everything that isn't next to it
{
  const editor = nodeGraph();
  editor.select(editor.graph.nodes[0]);
  const alpha = (id: string) => find(editor, 'node', { node: id })[0].alpha;
  assert(alpha('r') === 1 && alpha('a') === 1 && alpha('p') === 1, 'The selected node and its neighbours are dimmed');
  assert(alpha('far') === .25, 'An unrelated node is not dimmed');
}

// Gesture feedback: selection outlines, the selection box and the link being drawn
{
  const editor = nodeGraph();
  editor.selectAll();
  assert(find(editor, 'group').length === 4, 'Select all should outline every node');
  editor.select(null);
  editor.setTool('select');
  editor.pointerDown(mouse(-200, -200)); editor.pointerMove(mouse(-150, -120));
  const box = find(editor, 'marquee');
  assert(box.length === 1 && box[0].type === 'rect' && box[0].w === 50 && box[0].h === 80, 'Selection box not drawn at the pointer');
  editor.pointerUp(mouse(-150, -120));
  assert(find(editor, 'marquee').length === 0, 'Selection box stayed after release');
  editor.setTool('link');
  editor.pointerDown(mouse(0, 0)); editor.pointerMove(mouse(40, 60));
  const band = find(editor, 'rubber-band');
  assert(band.length === 1 && band[0].type === 'poly' && band[0].points[1].x === 40, 'The link being drawn is missing');
  editor.pointerUp(mouse(40, 60));
}

// Themes: dark by default, the light theme or a custom one recolours both flavours
{
  assert(resolveTheme(undefined) === DARK_THEME && resolveTheme('light') === LIGHT_THEME, 'Theme names resolve wrongly');
  const flow = flowchart();
  assert(find(flow, 'node', { node: 'A' })[0].fill === DARK_THEME.kinds.start, 'Start node should use the dark kind colour');
  flow.theme = LIGHT_THEME;
  assert(find(flow, 'node', { node: 'A' })[0].fill === LIGHT_THEME.kinds.start, 'Start node should follow the light theme');
  assert(find(flow, 'label', { node: 'A' }).every(c => c.fill === LIGHT_THEME.nodeText), 'Flowchart titles should use nodeText');
  const graph = nodeGraph();
  graph.theme = { ...LIGHT_THEME, palette: ['#123456'] };
  assert(find(graph, 'node').every(c => c.fill === '#123456'), 'A custom palette should colour every node');
}

// nodeColor reports the colour the scene draws, by each component's own rule
{
  const flow = flowchart();
  const fill = (e: Editor, id: string) => find(e, 'node', { node: id })[0].fill;
  assert(flow.nodeColor('A') === DARK_THEME.kinds.start && flow.nodeColor('A') === fill(flow, 'A'), 'Flowchart kind colour differs from the scene');
  assert(flow.nodeColor('B') === fill(flow, 'B'), 'Flowchart palette colour differs from the scene');
  flow.theme = LIGHT_THEME;
  assert(flow.nodeColor('A') === LIGHT_THEME.kinds.start, 'nodeColor should follow a theme change');
  assert(flow.nodeColor('missing') === null, 'An unknown id should give null');

  // A kind named like an Object.prototype member is just an unknown kind: palette colour, a string
  const odd = new FlowEditor();
  odd.loadGraph({ nodes: ['constructor', 'toString', '__proto__'].map((kind, i) => ({ id: kind, kind, group: i, x: i * 200, y: 0 })), links: [] });
  for (const [i, id] of ['constructor', 'toString', '__proto__'].entries()) {
    const color = odd.nodeColor(id);
    assert(color === DARK_THEME.palette[i % DARK_THEME.palette.length] && color === fill(odd, id), `Kind "${id}" should take the palette colour, got ${String(color)}`);
  }

  // The node graph ignores kinds, so a "start" node there still takes the palette colour
  const graph = new ForceEditor();
  graph.setPhysics(false);
  graph.loadGraph({ nodes: [{ id: 's', kind: 'start', group: 2, x: 0, y: 0 }], links: [] });
  assert(graph.nodeColor('s') === DARK_THEME.palette[2] && graph.nodeColor('s') === fill(graph, 's'), 'Node graph colour differs from the scene');
  graph.look = { ...graph.look, color: '#abcdef', style: 'outline' };
  assert(graph.nodeColor('s') === '#abcdef' && find(graph, 'node', { node: 's' })[0].stroke === '#abcdef', 'nodeColor should follow the nodeColor look');
}

console.log('scene tests passed');
