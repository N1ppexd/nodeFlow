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

// Members keep their text as written, and a link's label is not one
{
  const { nodes, links } = parseText('Order | #id: int # not a comment\nOrder | ~items(a: int, b = {x: 1}): List\nOrder | a -> b | c [5]\nOrder -> Line | has\nA-B | label\n Order |');
  const order = nodes.find(n => n.id === 'Order');
  assert(JSON.stringify(order?.members) === '["#id: int # not a comment","~items(a: int, b = {x: 1}): List","a -> b | c [5]"]', `members: ${JSON.stringify(order)}`);
  assert(links.length === 2 && links[0].label === 'has' && links[1].source === 'A' && links[1].label === 'label', `labels: ${JSON.stringify(links)}`);
}

// A link's kind and end texts, in the order the nodes are written
{
  const warnings: string[] = [];
  const { nodes, links } = parseText('A -> B :: composition "1" "0..*" | has [2]\nA <- B :: "left" "right"\nA - B -> C :: uses # comment\nA -> B :: x "#p" "say \\"hi\\" | ok"\nuser-service :: server', warnings);
  const pick = (i: number) => { const { source, target, kind, sourceLabel, targetLabel, label, weight } = links[i]; return [source, target, kind, sourceLabel, targetLabel, label, weight].map(v => v ?? '').join('/'); };
  assert(pick(0) === 'A/B/composition/1/0..*/has/2', pick(0));
  assert(pick(1) === 'B/A//right/left//', `"<-" swaps the ends: ${pick(1)}`);
  assert(pick(2) === 'A/B/////' && pick(3) === 'B/C/uses////', `The kind belongs to the last link: ${pick(2)} ${pick(3)}`);
  assert(pick(4) === 'A/B/x/#p/say "hi" | ok//', pick(4));
  assert(nodes.find(n => n.id === 'user-service')?.kind === 'server' && warnings.length === 0, 'A node kind is still a node kind');
  parseText('A -> B :: "1"', warnings);
  assert(warnings.length === 1 && warnings[0].includes('pairs'), 'A single end text is reported');
}

// Containers: a list in braces, or a block of lines; names with braces are left alone
{
  const warnings: string[] = [];
  const { nodes, links } = parseText('Shop { A, B }\nGreet {name} -> A | f { x, y }\nSay {hi}\nLoop {\n  A -> B\n  Inner {\n    C\n    B -> A\n  }\n}\nA -> D', warnings);
  const parent = (id: string) => nodes.find(n => n.id === id)?.parent;
  assert(parent('A') === 'Shop' && parent('B') === 'Shop' && parent('C') === 'Inner' && parent('Inner') === 'Loop' && parent('D') === undefined, JSON.stringify(nodes));
  assert(nodes.some(n => n.id === 'Greet {name}') && nodes.some(n => n.id === 'Say {hi}'), 'Braces in names');
  assert(links.map(l => l.parent ?? '-').join() === '-,Loop,Inner,-' && !warnings.length, links.map(l => l.parent).join());
  parseText('A {\nB', warnings); parseText('}', warnings);
  assert(warnings.length === 2, `Unbalanced blocks are reported: ${warnings.join(' / ')}`);
}

// Everything above survives a round trip
{
  const text = 'Order | -id: int\nOrder | a \\\\ b\nOrder :: entity\nShop { Order, Line }\nOrder - Line :: composition "1" "" | has []x\nOrder -> Line :: kind [3]\nLoop {\n  Line -> Order | back\n}';
  const once = graphToText(parseText(text)), twice = graphToText(parseText(once));
  assert(once === twice && JSON.stringify(parseText(once).links) === JSON.stringify(parseText(text).links), `${once}\n---\n${twice}`);
}

console.log('text-format: ok');
