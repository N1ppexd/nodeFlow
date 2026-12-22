import { GRAPH_FORMAT_PROMPT, graphFormatPrompt, loadFromAIText, type AIGraphType } from '../src/core/ai';
import { ROOT_KIND } from '../src/core/types';
import { FLOW_KINDS } from '../src/flowchart/shape';
import { validateFlowchart } from '../src/flowchart/validate';
import { setTextMeasurer } from '../src/core/text';
import { UmlEditor } from '../src/uml/editor';
import { UML_KINDS, type UmlGraphType } from '../src/uml/notation';
import { FRAGMENTS } from '../src/uml/sequence/layout';
import { SequenceEditor } from '../src/uml/sequence/editor';

// Tests compile to CommonJS without @types/node, and run from the project root
declare function require(id: 'node:fs'): { readFileSync(path: string, encoding: 'utf8'): string };
const { readFileSync } = require('node:fs');

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

setTextMeasurer((text, size) => text.length * size * .55);
const TYPES = ['graph', 'flowchart', 'mindmap', 'class', 'usecase', 'state', 'activity', 'sequence'] as const satisfies AIGraphType[];

// The example at the end of a typed prompt, without its indentation
const example = (type: AIGraphType) => graphFormatPrompt(type).split('Example:\n')[1].replace(/^ {2}/gm, '');

// Each prompt's example is valid in its own graph type
for (const type of TYPES) {
  const { data, warnings } = loadFromAIText(example(type));
  assert(warnings.length === 0, `${type} example has warnings: ${warnings.join('; ')}`);
  assert(data.nodes.length > 2, `${type} example has too few nodes`);
  assert(data.nodes.filter(n => n.notes?.length).length === 1 && data.nodes.every(n => !String(n.id).includes('~')), `${type} example should show one note`);
}
{
  const flow = loadFromAIText(example('flowchart')).data;
  const issues = validateFlowchart(flow);
  assert(issues.length === 0, `flowchart example fails validation: ${issues.map(i => i.message).join('; ')}`);
  const mind = loadFromAIText(example('mindmap')).data;
  assert(mind.nodes.filter(n => n.kind === ROOT_KIND).length === 1, 'mind map example needs exactly one root');
  assert(mind.links.every(l => !l.directed) && mind.links.length === mind.nodes.length - 1, 'mind map example should be an undirected tree');
  assert(loadFromAIText(example('graph')).data.links.some(l => l.weight !== undefined), 'node graph example should show weights');
}

// Each prompt names the kinds its graph type draws specially, and only the untyped prompt covers all types
{
  for (const kind of Object.keys(FLOW_KINDS)) assert(graphFormatPrompt('flowchart').includes(`"${kind}"`), `flowchart prompt misses kind ${kind}`);
  assert(graphFormatPrompt('mindmap').includes(`"${ROOT_KIND}"`) && graphFormatPrompt('graph').includes(`"${ROOT_KIND}"`), 'root kind missing');
  assert(!graphFormatPrompt('mindmap').includes('decision'), 'mind map prompt mentions flowchart kinds');
  assert(['Node graph:', 'Flowchart:', 'Mind map:', 'Class diagram:', 'Use case diagram:', 'State diagram:', 'Activity diagram:', 'Sequence diagram:'].every(h => GRAPH_FORMAT_PROMPT.includes(h)), 'GRAPH_FORMAT_PROMPT should cover every type');
}

// The UML prompts name every kind their diagram draws, and their examples only use those and lose nothing when loaded
for (const [type, kinds] of Object.entries(UML_KINDS) as [keyof typeof UML_KINDS, { nodes: string[]; links: string[] }][]) {
  const prompt = graphFormatPrompt(type), { data } = loadFromAIText(example(type));
  for (const kind of kinds.nodes) assert(prompt.includes(`"${kind}"`), `${type} prompt misses node kind ${kind}`);
  for (const kind of kinds.links) assert(prompt.includes(`:: ${kind}`), `${type} prompt misses link kind ${kind}`);
  assert(data.nodes.every(n => !n.kind || kinds.nodes.includes(n.kind)) && data.links.every(l => !l.kind || kinds.links.includes(l.kind)), `${type} example uses an unknown kind`);
  const editor = type === 'sequence' ? new SequenceEditor() : new UmlEditor(type as UmlGraphType);
  editor.loadGraph(data);
  assert(editor.graph.nodes.length === data.nodes.length && editor.graph.links.length === data.links.length, `${type} example loses something when loaded`);
  const containers = data.nodes.filter(n => data.nodes.some(m => m.parent === n.id) || data.links.some(l => l.parent === n.id));
  assert(containers.length > 0 || type === 'class', `${type} example should show a container`);
}
assert(FRAGMENTS.every(f => graphFormatPrompt('sequence').includes(`"${f}"`)), 'sequence prompt misses a fragment');

// Members are left alone when a reply is cleaned up, also with arrows and bullets in it
{
  const { data } = loadFromAIText('```\n- Shop | +find(match: (p) => bool): List\n* Shop → Item :: composition "1" "0..*"\n```');
  assert(data.nodes[0].members?.[0] === '+find(match: (p) => bool): List' && data.links[0].kind === 'composition' && data.links[0].targetLabel === '0..*', JSON.stringify(data));
}

// Cleaning a reply leaves the text of notes alone, and a note put on a link's line is reported
{
  const { data, warnings } = loadFromAIText('- A → B\n- A ~ Day 1 → day 2 => rest\n2. B ~ First\\nsecond');
  assert(!warnings.length && data.links.length === 1 && data.links[0].directed === true, `Reply with notes: ${warnings.join('; ')}`);
  assert(data.nodes.map(n => n.notes?.[0].text).join('|') === 'Day 1 → day 2 => rest|First\nsecond', `Cleaning changed the notes: ${JSON.stringify(data.nodes)}`);
  assert(loadFromAIText('A → B ~ Explains B').warnings.some(w => w.includes('own line')), 'A note on a link line was not reported');
}

// The guide shows each prompt for setups that can't import the package; the copies must match the code
{
  const guide = readFileSync('docs/guide.md', 'utf8').replace(/\r\n/g, '\n');
  for (const type of TYPES) {
    const shown = guide.match(new RegExp(`<!-- prompt:${type} -->\\n\`\`\`text\\n([\\s\\S]*?)\\n\`\`\``))?.[1];
    assert(shown === graphFormatPrompt(type),
      `docs/guide.md: the ${type} prompt differs from graphFormatPrompt('${type}'); replace its block with:\n${graphFormatPrompt(type)}`);
  }
}

console.log('ai prompt tests passed');
