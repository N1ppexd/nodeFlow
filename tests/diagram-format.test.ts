import { graphToDot, parseDot } from '../src/core/dot';
import { graphToMermaid, parseMermaid } from '../src/core/mermaid';
import { FlowEditor } from '../src/flowchart/editor';
import type { GraphData } from '../src/core/types';

Object.defineProperty(globalThis, 'document', {
  value: { createElement: () => ({ getContext: () => ({ measureText: () => ({ width: 30 }) }) }) },
});

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function throws(fn: () => unknown, message: string): void {
  try { fn(); } catch { return; }
  throw new Error(message);
}

const source: GraphData = {
  nodes: [
    { id: 1, label: 'Start "here" #1', kind: 'start' },
    { id: '1', label: 'Pick | <one> & two', kind: 'decision' },
    { id: 'input', label: 'Read / write', kind: 'io' },
    { id: 'end', label: 'Done\nnow', kind: 'end' },
    { id: 'isolated', label: 'Alone' },
  ],
  links: [
    { source: 1, target: '1', directed: true, label: 'yes | "sure"\n&' },
    { source: '1', target: 'input', directed: true },
    { source: 'input', target: 'end', directed: true },
  ],
};

for (const [name, exportGraph, parse] of [
  ['Mermaid', graphToMermaid, parseMermaid],
  ['DOT', graphToDot, parseDot],
] as const) {
  const parsed = parse(exportGraph(source));
  assert(parsed.nodes.length === source.nodes.length && parsed.links.length === source.links.length, `${name}: lost graph topology`);
  assert(parsed.nodes.map(n => n.label).join('\0') === source.nodes.map(n => n.label).join('\0'), `${name}: lost node labels`);
  assert(parsed.nodes.map(n => n.kind ?? '').join(',') === 'start,decision,io,end,', `${name}: lost flowchart shapes`);
  assert(parsed.links[0].label === source.links[0].label, `${name}: lost link label`);
  assert(parsed.links.every(link => link.directed), `${name}: lost link direction`);
  assert(parsed.nodes[0].id !== parsed.nodes[1].id, `${name}: numeric and string IDs collided`);
  const editor = new FlowEditor();
  editor.loadGraph(parsed);
  assert(editor.graph.links.length === parsed.links.length, `${name}: FlowEditor discarded imported links`);

  const mixed: GraphData = {
    nodes: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
    links: [{ source: 'a', target: 'b', directed: false }, { source: 'b', target: 'c', directed: true }],
  };
  const mixedParsed = parse(exportGraph(mixed));
  assert(!mixedParsed.links[0].directed && mixedParsed.links[1].directed === true, `${name}: mixed link directions changed`);
  throws(() => exportGraph({ nodes: [{ id: 'a' }], links: [{ source: 'a', target: 'missing' }] }), `${name}: missing endpoint accepted`);
  throws(() => exportGraph({ nodes: [{ id: 'a' }, { id: 'a' }], links: [] }), `${name}: duplicate node ID accepted`);
}

{
  const data = parseMermaid(`%% comment
flowchart LR
  Start(["Begin"]) --> Check{"Ready?"} -->|Yes| Finish([Done])
  Check -->|No| Input[/Read/]
  Input --- Other[Manual]`);
  assert(data.nodes.find(n => n.id === 'Start')?.kind === 'start', 'Mermaid start inference failed');
  assert(data.nodes.find(n => n.id === 'Finish')?.kind === 'end', 'Mermaid end inference failed');
  assert(data.nodes.find(n => n.id === 'Input')?.kind === 'io', 'Mermaid input shape failed');
  assert(data.links.length === 4 && data.links[1].label === 'Yes' && !data.links[3].directed, 'Mermaid chains failed');
  assert(parseMermaid('flowchart TB\nA([alone])').nodes[0].kind === undefined, 'Ambiguous terminator was inferred as start or end');
  assert(parseMermaid('flowchart TB\nA --> B\nB --> A').links.length === 2, 'Mermaid opposite arrows rejected');
  throws(() => parseMermaid('flowchart TB\nsubgraph X\nA --> B\nend'), 'Mermaid silently ignored subgraph');
  throws(() => parseMermaid('%%{init: {}}%%\nflowchart TB'), 'Mermaid silently ignored directive');
  throws(() => parseMermaid('flowchart TB\nA --> A'), 'Mermaid accepted self-link');
  throws(() => parseMermaid('flowchart TB\nA --> B\nA --> B'), 'Mermaid accepted duplicate link');
}

{
  const data = parseDot(`digraph "example" {
    rankdir=LR;
    "start node" [label="Start", shape=oval];
    check [shape=diamond];
    finish [shape=oval];
    "start node" -> check -> finish [label="go"];
    check -> other [dir=none];
    // comment
  }`);
  assert(data.nodes.find(n => n.id === 'start node')?.kind === 'start', 'DOT start inference failed');
  assert(data.nodes.find(n => n.id === 'finish')?.kind === 'end', 'DOT end inference failed');
  assert(data.nodes.find(n => n.id === 'check')?.kind === 'decision', 'DOT decision shape failed');
  assert(data.links.length === 3 && data.links[0].label === 'go' && !data.links[2].directed, 'DOT chains failed');
  assert(!parseDot('graph { a -- b }').links[0].directed, 'DOT undirected graph failed');
  assert(parseDot('digraph { a -> b; b -> a }').links.length === 2, 'DOT opposite arrows rejected');
  throws(() => parseDot('digraph { a [color=red] }'), 'DOT silently ignored unsupported attributes');
  throws(() => parseDot('digraph { subgraph cluster_x { a } }'), 'DOT silently ignored subgraph');
  throws(() => parseDot('digraph { a -> a }'), 'DOT accepted self-link');
  throws(() => parseDot('graph { a -- b; b -- a }'), 'DOT accepted duplicate link');
  throws(() => parseDot('digraph { a [label="bad\\l"] }'), 'DOT silently accepted unsupported escape');
}

console.log('Mermaid and DOT import/export tests passed.');
