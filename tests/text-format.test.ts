import { graphToText, parseText } from '../src/core/format';

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

const node = (text: string, id: string) => parseText(text).nodes.find(n => n.id === id);

// Kinds may be several words; the whole rest of the line is the kind
{
  const a = node('A :: big kind', 'A');
  assert(a?.kind === 'big kind', `multi-word kind: got ${JSON.stringify(a)}`);
  assert(a?.label === 'A', `a kind line leaves the title alone: got ${a?.label}`);
}

// Surrounding and repeated spaces don't end up in the kind
{
  const a = node('A ::   enemy  npc  ', 'A');
  assert(a?.kind === 'enemy  npc', `kind is trimmed at the ends only: got ${JSON.stringify(a?.kind)}`);
}

// One-word kinds keep working
assert(node('D :: decision', 'D')?.kind === 'decision', 'one-word kind');

// A kind line with nothing after "::" sets no kind
assert(node('A ::', 'A')?.kind === undefined, 'empty kind sets nothing');

// Multi-word kinds survive a round trip through the text format
{
  const text = graphToText({ nodes: [{ id: 'Guard', kind: 'enemy npc' }, { id: 'Gate' }], links: [{ source: 'Guard', target: 'Gate' }] });
  const back = parseText(text).nodes.find(n => n.id === 'Guard');
  assert(back?.kind === 'enemy npc', `round trip keeps the kind: got ${JSON.stringify(back)} from ${JSON.stringify(text)}`);
}

// Titles are still told apart from kinds
{
  const a = node('A: Big title', 'A');
  assert(a?.label === 'Big title' && a.kind === undefined, `title line: got ${JSON.stringify(a)}`);
}

console.log('text-format: ok');
