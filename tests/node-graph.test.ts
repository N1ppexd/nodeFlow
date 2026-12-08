import { ForceEditor } from '../src/graph/editor';
import { parseDefinition } from '../src/core/format';
import type { GraphData, LinkData } from '../src/core/types';

Object.defineProperty(globalThis, 'document', {
  value: { createElement: () => ({ getContext: () => ({ measureText: () => ({ width: 30 }) }) }) },
});

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

/** A hub `r` linked to each of `children`, every node starting at the origin's neighbourhood. */
function hub(children: string[], rootKind: boolean, extra: LinkData[] = []): ForceEditor {
  const editor = new ForceEditor();
  editor.setPhysics(false);
  const data: GraphData = {
    nodes: [{ id: 'r', kind: rootKind ? 'root' : undefined }, ...children.map(id => ({ id })), ...extra.map(l => ({ id: l.source }))],
    links: [...children.map(id => ({ source: 'r', target: id })), ...extra],
  };
  // Unpositioned nodes stay unpinned, so every layout can move them
  editor.loadGraph(data);
  editor.graph.nodes.forEach((n, i) => { n.x = i * 7; n.y = i * 3; });
  return editor;
}

const at = (editor: ForceEditor, id: string) => editor.graph.nodes.find(n => n.id === id)!;

/** Tree layout: every child sits exactly on the row below the root (rows are 90 apart). */
const isTree = (editor: ForceEditor, children: string[]) =>
  children.every(id => at(editor, id).y === at(editor, 'r').y + 90);

// A root with two children is drawn as a tree
{
  const editor = hub(['a', 'b'], true);
  editor.arrange('auto');
  assert(isTree(editor, ['a', 'b']), 'Root with 2 children was not arranged as a tree');
}

// A root with three children is drawn radially: some child ends up above the root
{
  const editor = hub(['a', 'b', 'c'], true);
  editor.arrange('auto');
  assert(!isTree(editor, ['a', 'b', 'c']), 'Root with 3 children was arranged as a tree, expected radial');
  const r = at(editor, 'r');
  const distances = ['a', 'b', 'c'].map(id => Math.hypot(at(editor, id).x - r.x, at(editor, id).y - r.y));
  assert(distances.every(d => Math.abs(d - distances[0]) < 1e-6), 'Radial children are not on one ring around the root');
}

// Without a root the force layout runs: nothing lands on tree rows
{
  const editor = hub(['a', 'b'], false);
  editor.arrange('auto');
  assert(!isTree(editor, ['a', 'b']), 'Graph without a root was arranged as a tree, expected force');
}

// A directed link into the root doesn't make its source a child, as in the tree layout
{
  const editor = hub(['a', 'b'], true, [{ source: 'x', target: 'r', directed: true }]);
  editor.arrange('auto');
  assert(isTree(editor, ['a', 'b']), 'A directed link into the root was counted as a child');
}

// JSON definitions must have node and link arrays
{
  for (const text of ['{"nodes": []}', '{"links": []}', '{"nodes": {}, "links": []}']) {
    let error = '';
    try { parseDefinition(text); } catch (e) { error = (e as Error).message; }
    assert(error.includes('"nodes" and "links" arrays'), `parseDefinition accepted ${text} (error: "${error}")`);
  }
  const data = parseDefinition('{"nodes": [{"id": "a"}], "links": []}');
  assert(data.nodes.length === 1, 'parseDefinition rejected valid JSON');
}

console.log('node graph tests passed');
