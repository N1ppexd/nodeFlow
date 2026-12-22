import { graphToText, parseText } from '../src/core/format';
import { graphToMermaid, parseMermaid } from '../src/core/mermaid';
import { setTextMeasurer } from '../src/core/text';
import type { GraphData } from '../src/core/types';
import { FlowEditor } from '../src/flowchart/editor';
import { ForceEditor } from '../src/graph/editor';
import { UmlEditor } from '../src/uml/editor';

setTextMeasurer((text, size) => text.length * size * .55);

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function flowchart(data: GraphData): FlowEditor {
  const editor = new FlowEditor();
  editor.loadGraph(data);
  return editor;
}
const arrows = (e: { graph: FlowEditor['graph'] }) => e.graph.links.map(l => (l.directed ? '->' : '-')).join(' ');
const drawn = (e: FlowEditor) => e.scene().commands.filter(c => c.role === 'arrow').length;

// An arrow turned off in a flowchart stays off after saving and loading, as JSON and as text
{
  const e = flowchart(parseText('A -> B\nB -> C | Yes'));
  e.select(null, e.graph.links[0]);
  e.toggleDirected();
  assert(arrows(e) === '- ->' && drawn(e) === 1, 'D should turn the arrow off');
  const saved = JSON.parse(JSON.stringify(e.graph.toData())) as GraphData;
  assert(arrows(flowchart(saved)) === '- ->', `JSON brings the arrow back: ${JSON.stringify(saved.links)}`);
  assert(arrows(flowchart(parseText(graphToText(saved)))) === '- ->', `Text brings the arrow back: ${graphToText(saved)}`);
  assert(arrows(flowchart(parseMermaid(graphToMermaid(saved)))) === '- ->', 'Mermaid brings the arrow back');
  // What callbacks get says it too, so a host that saves from onChange or edits the selection keeps it
  assert(e.getSelection().link?.directed === false, 'The selected link should say it has no arrow');
  let reported: GraphData | null = null;
  e.on('change', c => { reported = c.data; });
  e.labelSelectedEdge('maybe');
  assert(arrows(flowchart(reported!)) === '- ->', 'The graph reported by a change brings the arrow back');
}

// Undo and redo switch the arrow like any other edit
{
  const e = flowchart(parseText('A -> B'));
  e.select(null, e.graph.links[0]);
  e.toggleDirected();
  e.undo();
  assert(arrows(e) === '->', 'Undo should bring the arrow back');
  e.redo();
  assert(arrows(e) === '-', 'Redo should turn it off again');
  const again = flowchart(e.graph.toData());
  again.select(null, again.graph.links[0]);
  again.toggleDirected();
  again.undo();
  assert(arrows(again) === '-', 'Undo in a reloaded chart should keep the link plain');
}

// Data that doesn't say still gets arrows in a flowchart, and none anywhere else
{
  const data: GraphData = { nodes: [{ id: 'A' }, { id: 'B' }, { id: 'C' }], links: [{ source: 'A', target: 'B' }, { source: 'B', target: 'C', directed: false }] };
  assert(arrows(flowchart(data)) === '-> -', 'A flowchart gives a link arrows unless it says otherwise');
  const force = new ForceEditor(), uml = new UmlEditor('class');
  force.loadGraph(data); uml.loadGraph(data);
  assert(arrows(force) === '- -' && arrows(uml) === '- -', 'Other diagrams only draw arrows that are asked for');
  // Their data stays as short as it was; carried over to a flowchart it gets arrows
  assert(JSON.stringify(force.graph.toData().links) === '[{"source":"A","target":"B"},{"source":"B","target":"C"}]', 'A node graph should not write directed: false');
  assert(arrows(flowchart(force.graph.toData())) === '-> ->', 'A node graph opened as a flowchart gets arrows');
}

// In the text format every way of writing a plain link means a link without an arrow, in flowcharts too
{
  const text = 'A - B\nB -- C\nC <-> D\nD, E\nE -> F\nF <- G\nG - H -> I';
  assert(parseText(text).links.map(l => l.directed).join() === 'false,false,false,false,true,true,false,true', JSON.stringify(parseText(text).links));
  assert(arrows(flowchart(parseText(text))) === '- - - - -> -> - ->', arrows(flowchart(parseText(text))));
}

console.log('undirected link tests passed');
