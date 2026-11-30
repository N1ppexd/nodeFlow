import type { GraphData, NodeData } from './types';

const LINK_SEP = /\s*(<->|->|<-|--|-|,)\s*/;

/**
 * Parses the text format for defining graphs by hand. One statement per line; '#' starts a comment.
 *   A - B            plain link            A -> B   arrow A to B        A <- B   arrow B to A
 *   A -> B | Yes     link with a label     A        lone node
 *   A @ x,y          fixed position        A: Title text
 *   A :: decision    node kind             A = {"hp": 10}   JSON data attached to the node
 */
export function parseText(text: string, warnings?: string[]): GraphData {
  const nodes = new Map<string, NodeData>();
  const links: GraphData['links'] = [];
  const get = (id: string) => {
    let n = nodes.get(id);
    if (!n) nodes.set(id, n = { id, label: id });
    return n;
  };
  for (const raw of text.split('\n')) {
    // JSON data may contain '#', so it is matched before comments are stripped
    let m = raw.trim().match(/^(.+?)\s*=\s*(\{.*\})$/);
    if (m) {
      try {
        get(m[1].trim()).data = JSON.parse(m[2]);
      } catch {
        const msg = `Invalid JSON for node "${m[1].trim()}": ${m[2]}`;
        if (!warnings) throw new Error(msg);
        warnings.push(msg);
      }
      continue;
    }
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    let label: string | undefined;
    let body = line;
    if ((m = line.match(/^([^:|]+?)\s*\|\s*(.+)$/))) { body = m[1]; label = m[2].trim(); }

    if (label === undefined && (m = body.match(/^(.+?)\s*@\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)$/))) {
      const n = get(m[1].trim());
      n.x = +m[2]; n.y = +m[3]; n.pinned = true;
    } else if (label === undefined && (m = body.match(/^(.+?)\s*::\s*(\S+)$/))) {
      get(m[1].trim()).kind = m[2];
    } else if (label === undefined && (m = body.match(/^(.+?)\s*:\s*(.+)$/))) {
      get(m[1].trim()).label = m[2].trim();
    } else {
      // Splitting on a capture group yields [node, separator, node, separator, ...]
      const tokens = body.split(LINK_SEP).map(p => p.trim());
      for (let i = 0; i < tokens.length; i += 2) {
        const a = tokens[i], sep = tokens[i + 1], b = tokens[i + 2];
        if (a) get(a);
        if (sep && (!a || !b)) warnings?.push(`Link is missing a node: "${raw.trim()}"`);
        if (!sep || !a || !b) continue;
        get(b);
        const last = i + 2 >= tokens.length - 1;
        const extra = label !== undefined && last ? { label } : {};
        if (sep === '->') links.push({ source: a, target: b, directed: true, ...extra });
        else if (sep === '<-') links.push({ source: b, target: a, directed: true, ...extra });
        else links.push({ source: a, target: b, ...extra });
      }
    }
  }
  return { nodes: [...nodes.values()], links };
}

/** Serialises a graph to the text format (pinned nodes keep their positions). */
export function graphToText(data: GraphData): string {
  const lines: string[] = [];
  for (const n of data.nodes) {
    if (n.label && n.label !== String(n.id)) lines.push(`${n.id}: ${n.label}`);
    if (n.kind) lines.push(`${n.id} :: ${n.kind}`);
    if (n.data && Object.keys(n.data).length) lines.push(`${n.id} = ${JSON.stringify(n.data)}`);
    if (n.pinned) lines.push(`${n.id} @ ${n.x ?? 0},${n.y ?? 0}`);
  }
  const linked = new Set<unknown>();
  for (const l of data.links) {
    lines.push(`${l.source} ${l.directed ? '->' : '-'} ${l.target}${l.label ? ` | ${l.label}` : ''}`);
    linked.add(l.source); linked.add(l.target);
  }
  const mentioned = new Set(lines.join('\n').split('\n').map(s => s.split(/\s*(?::|@|=)/)[0]));
  data.nodes.filter(n => !linked.has(n.id) && !mentioned.has(String(n.id))).forEach(n => lines.push(String(n.id)));
  return lines.join('\n');
}

/** Accepts JSON (starts with "{") or the text format. */
export function parseDefinition(text: string): GraphData {
  const t = text.trim();
  return t.startsWith('{') ? (JSON.parse(t) as GraphData) : parseText(t);
}
