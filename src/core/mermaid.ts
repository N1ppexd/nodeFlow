import { diagramIds, inferTerminators, validateFlowLinks } from './diagram.js';
import type { GraphData, NodeData } from './types.js';

function encodeLabel(value: string): string {
  return value.replace(/[&#"<>|\r\n]/g, char => `#${char.codePointAt(0)};`);
}

function decodeLabel(value: string): string {
  return value.replace(/#(\d+|quot|amp|lt|gt);/g, (entity, code: string) => {
    const named: Record<string, string> = { quot: '"', amp: '&', lt: '<', gt: '>' };
    if (code in named) return named[code];
    const point = Number(code);
    if (!Number.isInteger(point) || point < 0 || point > 0x10ffff) throw new Error(`Invalid Mermaid entity: ${entity}`);
    return String.fromCodePoint(point);
  });
}

/** Export graph topology and flowchart shapes as a Mermaid flowchart. */
export function graphToMermaid(data: GraphData): string {
  const ids = diagramIds(data);
  const lines = ['flowchart TB'];
  for (const node of data.nodes) {
    const label = `"${encodeLabel(node.label ?? String(node.id))}"`;
    const shape = node.kind === 'decision' ? `{${label}}`
      : node.kind === 'io' ? `[/${label}/]`
      : node.kind === 'start' || node.kind === 'end' ? `([${label}])`
      : `[${label}]`;
    lines.push(`  ${ids.get(node.id)}${shape}`);
  }
  for (const link of data.links) {
    const arrow = link.directed ? '-->' : '---';
    const label = link.label !== undefined ? `|"${encodeLabel(link.label)}"|` : '';
    lines.push(`  ${ids.get(link.source)} ${arrow}${label} ${ids.get(link.target)}`);
  }
  return lines.join('\n');
}

/** Parse the documented Mermaid flowchart subset. Unsupported syntax throws. */
export function parseMermaid(text: string): GraphData {
  const lines = text.split(/\r?\n/);
  const nodes = new Map<string, NodeData>();
  const links: GraphData['links'] = [];
  const terminators = new Set<string>();
  let header = false;

  for (let lineNumber = 0; lineNumber < lines.length; lineNumber++) {
    let line = lines[lineNumber].trim();
    if (!line) continue;
    const fail = (message: string): never => { throw new Error(`Mermaid line ${lineNumber + 1}: ${message}`); };
    if (line.startsWith('%%{')) fail('directives are not supported');
    if (line.startsWith('%%')) continue;
    if (!header) {
      if (!/^(?:flowchart|graph)\s+(?:TB|TD|BT|LR|RL)\s*;?$/i.test(line)) fail('expected a flowchart direction header');
      header = true;
      continue;
    }
    if (line.endsWith(';')) line = line.slice(0, -1).trimEnd();
    let pos = 0;
    const space = () => { while (/\s/.test(line[pos] ?? '') && pos < line.length) pos++; };
    const parseNode = (): string => {
      space();
      const match = line.slice(pos).match(/^(?:[A-Za-z_][A-Za-z0-9_]*|[0-9]+)/);
      if (!match) return fail('expected a node ID');
      const id = match[0];
      pos += id.length;
      let node = nodes.get(id);
      if (!node) { node = { id, label: id }; nodes.set(id, node); }
      const shapes: [string, string, string | undefined][] = [
        ['([', '])', 'terminator'], ['[/', '/]', 'io'], ['[', ']', undefined], ['{', '}', 'decision'],
      ];
      const shape = shapes.find(([open]) => line.startsWith(open, pos));
      if (shape) {
        pos += shape[0].length;
        let label: string;
        if (line[pos] === '"') {
          const end = line.indexOf('"', ++pos);
          if (end < 0) return fail('unterminated quoted node label');
          label = line.slice(pos, end);
          pos = end + 1;
          if (!line.startsWith(shape[1], pos)) return fail('invalid node shape');
        } else {
          const end = line.indexOf(shape[1], pos);
          if (end < 0) return fail('unterminated node shape');
          label = line.slice(pos, end).trim();
          pos = end;
        }
        pos += shape[1].length;
        node.label = decodeLabel(label);
        node.kind = shape[2] === 'terminator' ? undefined : shape[2];
        if (shape[2] === 'terminator') terminators.add(id);
        else terminators.delete(id);
      }
      return id;
    };
    let source = parseNode();
    while (true) {
      space();
      if (pos === line.length) break;
      const arrow = line.startsWith('-->', pos) ? '-->' : line.startsWith('---', pos) ? '---' : null;
      if (!arrow) fail('unsupported statement or link');
      pos += arrow!.length;
      space();
      let label: string | undefined;
      if (line[pos] === '|') {
        const end = line.indexOf('|', ++pos);
        if (end < 0) fail('unterminated link label');
        label = line.slice(pos, end).trim();
        if (label.startsWith('"') && label.endsWith('"')) label = label.slice(1, -1);
        label = decodeLabel(label);
        pos = end + 1;
      }
      const target = parseNode();
      links.push({ source, target, directed: arrow === '-->', ...(label !== undefined ? { label } : {}) });
      source = target;
    }
  }
  if (!header) throw new Error('Mermaid: expected a flowchart direction header');
  validateFlowLinks(links);
  const result = { nodes: [...nodes.values()], links };
  inferTerminators(result.nodes, links, terminators);
  return result;
}
