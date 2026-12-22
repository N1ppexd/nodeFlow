import { GRAPH_FORMAT_PROMPT, graphFormatPrompt, loadFromAIText, type AIGraphType } from '../src/core/ai';
import { ROOT_KIND } from '../src/core/types';
import { FLOW_KINDS } from '../src/flowchart/shape';
import { validateFlowchart } from '../src/flowchart/validate';

// Tests compile to CommonJS without @types/node, and run from the project root
declare function require(id: 'node:fs'): { readFileSync(path: string, encoding: 'utf8'): string };
const { readFileSync } = require('node:fs');

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

// The example at the end of a typed prompt, without its indentation
const example = (type: AIGraphType) => graphFormatPrompt(type).split('Example:\n')[1].replace(/^ {2}/gm, '');

// Each prompt's example is valid in its own graph type
for (const type of ['graph', 'flowchart', 'mindmap'] as const) {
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
  assert(['Node graph:', 'Flowchart:', 'Mind map:'].every(h => GRAPH_FORMAT_PROMPT.includes(h)), 'GRAPH_FORMAT_PROMPT should cover every type');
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
  for (const type of ['graph', 'flowchart', 'mindmap'] as const) {
    const shown = guide.match(new RegExp(`<!-- prompt:${type} -->\\n\`\`\`text\\n([\\s\\S]*?)\\n\`\`\``))?.[1];
    assert(shown === graphFormatPrompt(type),
      `docs/guide.md: the ${type} prompt differs from graphFormatPrompt('${type}'); replace its block with:\n${graphFormatPrompt(type)}`);
  }
}

console.log('ai prompt tests passed');
