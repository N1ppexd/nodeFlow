import { diagramIds, inferTerminators, validateFlowLinks } from './diagram.js';
import type { GraphData, NodeData } from './types.js';

function quote(value: string): string {
  if (/[\x00-\x09\x0b-\x1f\x7f]/.test(value)) throw new Error('DOT labels cannot contain control characters other than newline');
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;
}

/** Export graph topology and flowchart shapes as a DOT digraph. */
export function graphToDot(data: GraphData): string {
  const ids = diagramIds(data);
  const lines = ['digraph G {'];
  for (const node of data.nodes) {
    const shape = node.kind === 'decision' ? 'diamond' : node.kind === 'io' ? 'parallelogram'
      : node.kind === 'start' || node.kind === 'end' ? 'oval' : 'box';
    lines.push(`  ${ids.get(node.id)} [label=${quote(node.label ?? String(node.id))}, shape=${shape}];`);
  }
  for (const link of data.links) {
    const attributes = [
      ...(link.label !== undefined ? [`label=${quote(link.label)}`] : []),
      ...(!link.directed ? ['dir=none'] : []),
    ];
    lines.push(`  ${ids.get(link.source)} -> ${ids.get(link.target)}${attributes.length ? ` [${attributes.join(', ')}]` : ''};`);
  }
  lines.push('}');
  return lines.join('\n');
}

type Token = { value: string; quoted: boolean; line: number };

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let pos = 0, line = 1;
  while (pos < text.length) {
    const c = text[pos];
    if (/\s/.test(c)) { if (c === '\n') line++; pos++; continue; }
    if (text.startsWith('//', pos) || c === '#') {
      while (pos < text.length && text[pos] !== '\n') pos++;
      continue;
    }
    if (text.startsWith('/*', pos)) {
      const end = text.indexOf('*/', pos + 2);
      if (end < 0) throw new Error(`DOT line ${line}: unterminated comment`);
      line += (text.slice(pos, end + 2).match(/\n/g) ?? []).length;
      pos = end + 2;
      continue;
    }
    if (c === '"') {
      const startLine = line;
      let value = '';
      pos++;
      while (pos < text.length && text[pos] !== '"') {
        if (text[pos] === '\\') {
          const next = text[++pos];
          if (next === 'n') value += '\n';
          else if (next === '"' || next === '\\') value += next;
          else throw new Error(`DOT line ${line}: unsupported escape sequence`);
        } else {
          if (text[pos] === '\n') line++;
          value += text[pos];
        }
        pos++;
      }
      if (pos >= text.length) throw new Error(`DOT line ${startLine}: unterminated quoted string`);
      pos++;
      tokens.push({ value, quoted: true, line: startLine });
      continue;
    }
    const operator = text.startsWith('->', pos) ? '->' : text.startsWith('--', pos) ? '--' : null;
    if (operator) { tokens.push({ value: operator, quoted: false, line }); pos += 2; continue; }
    if ('{}[];,='.includes(c)) { tokens.push({ value: c, quoted: false, line }); pos++; continue; }
    const id = text.slice(pos).match(/^(?:[A-Za-z_\x80-\uffff][A-Za-z0-9_\x80-\uffff]*|-?(?:\d+(?:\.\d*)?|\.\d+))/);
    if (!id) throw new Error(`DOT line ${line}: unsupported character "${c}"`);
    tokens.push({ value: id[0], quoted: false, line });
    pos += id[0].length;
  }
  return tokens;
}

/** Parse the documented DOT graph/digraph subset. Unsupported syntax throws. */
export function parseDot(text: string): GraphData {
  const tokens = tokenize(text);
  let pos = 0;
  const nodes = new Map<string, NodeData>();
  const links: GraphData['links'] = [];
  const terminators = new Set<string>();
  const fail = (message: string): never => {
    throw new Error(`DOT line ${tokens[pos]?.line ?? tokens[tokens.length - 1]?.line ?? 1}: ${message}`);
  };
  const is = (value: string) => tokens[pos]?.value === value && !tokens[pos]?.quoted;
  const take = (value: string) => { if (!is(value)) fail(`expected "${value}"`); pos++; };
  const identifier = (): string => {
    const token = tokens[pos];
    if (!token || (!token.quoted && /^(?:[{}\[\];,=]|->|--)$/.test(token.value))) return fail('expected an identifier');
    pos++;
    return token.value;
  };
  const attributes = (): Record<string, string> => {
    const values: Record<string, string> = Object.create(null);
    while (is('[')) {
      pos++;
      while (!is(']')) {
        if (!tokens[pos]) fail('unterminated attributes');
        const key = identifier().toLowerCase();
        take('=');
        if (key in values) fail(`duplicate attribute "${key}"`);
        values[key] = identifier();
        if (is(',') || is(';')) pos++;
      }
      pos++;
    }
    return values;
  };
  const checkKeys = (values: Record<string, string>, allowed: string[]) => {
    for (const key of Object.keys(values)) if (!allowed.includes(key)) fail(`unsupported attribute "${key}"`);
  };
  const getNode = (id: string): NodeData => {
    let node = nodes.get(id);
    if (!node) { node = { id, label: id }; nodes.set(id, node); }
    return node;
  };

  if (!is('graph') && !is('digraph')) fail('expected graph or digraph');
  const directed = is('digraph');
  pos++;
  if (!is('{')) identifier();
  take('{');
  while (!is('}')) {
    if (!tokens[pos]) fail('expected "}"');
    if (is(';')) { pos++; continue; }
    const quoted = tokens[pos].quoted;
    const first = identifier();
    if (is('=')) {
      pos++;
      const value = identifier();
      if (first.toLowerCase() !== 'rankdir' || !/^(?:TB|BT|LR|RL)$/i.test(value)) fail(`unsupported graph attribute "${first}"`);
    } else if (is('->') || is('--')) {
      const chain = [first];
      const expected = directed ? '->' : '--';
      while (is('->') || is('--')) {
        if (!is(expected)) fail(`expected "${expected}" in this graph`);
        pos++;
        chain.push(identifier());
      }
      const attrs = attributes();
      checkKeys(attrs, ['label', 'dir']);
      if (attrs.dir !== undefined && (!directed || attrs.dir.toLowerCase() !== 'none')) fail('only dir=none is supported');
      chain.forEach(getNode);
      for (let i = 1; i < chain.length; i++) {
        links.push({
          source: chain[i - 1], target: chain[i], directed: directed && attrs.dir === undefined,
          ...(attrs.label !== undefined ? { label: attrs.label } : {}),
        });
      }
    } else {
      if (!quoted && ['node', 'edge', 'graph', 'subgraph'].includes(first.toLowerCase())) fail(`unsupported statement "${first}"`);
      const node = getNode(first);
      const attrs = attributes();
      checkKeys(attrs, ['label', 'shape']);
      if (attrs.label !== undefined) node.label = attrs.label;
      if (attrs.shape !== undefined) {
        const shape = attrs.shape.toLowerCase();
        if (!['box', 'rectangle', 'diamond', 'parallelogram', 'oval', 'ellipse'].includes(shape)) fail(`unsupported shape "${attrs.shape}"`);
        node.kind = shape === 'diamond' ? 'decision' : shape === 'parallelogram' ? 'io' : undefined;
        if (shape === 'oval' || shape === 'ellipse') terminators.add(first);
        else terminators.delete(first);
      }
    }
    if (is(';')) pos++;
  }
  take('}');
  if (tokens[pos]) fail('unexpected input after graph');
  validateFlowLinks(links);
  const result = { nodes: [...nodes.values()], links };
  inferTerminators(result.nodes, links, terminators);
  return result;
}
