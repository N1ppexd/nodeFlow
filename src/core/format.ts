import type { GraphData, LinkData, NodeData, NodeId, NoteData } from './types.js';

const WEIGHT = /\s*\[\s*(-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)\s*\]$/i;
/** Written after a label that itself ends in "[...]" so it isn't read back as a weight. */
const NO_WEIGHT = /\s*\[\]$/;
const LINK_SEP = /\s*(<->|->|<-|--|-|,)\s*/;
/** "A ~ text". The tilde stands alone between spaces, so ids like "a~b" still work. */
const NOTE = /^([^:|#,]+?)\s+~(?:\s+(.*))?$/;
/** What precedes a tilde that belongs to something else: a link's target or a JSON value. */
const NOT_A_NODE = /->|<-|\s--?\s|=\s*\{/;
const NOTE_OFFSET = /(?:^|\s+)@\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/;
/** Written after a note without an offset whose text would otherwise be read as having one. */
const NO_OFFSET = /(?:^|\s+)@$/;

/** "A | +name: string". Before the pipe is one node, so a link's label ("A -> B | Yes") is something else. */
const MEMBER = /^([^:|#]+?)\s*\|(.*)$/;
/** "Shop { Login, Pay }": the braces stand apart from the names, or hold a list, so a name like "Greet {name}" still works. */
const CONTAINER = /^([^:|{}=,]+?)\s+\{(\s+(?:[^{}|]*\s+)?|[^{}|]*,[^{}|]*)\}$/;
/** "Shop {" on a line of its own starts a block that a "}" line ends. */
const BLOCK = /^([^:|{}=,]+?)\s*\{$/;
/** "A -> B :: kind ...": a kind after a link, not after a node. */
const TYPED_LINK = /^([^:|]*?(?:->|<-|\s--?\s)[^:|]*?)\s*::(.*)$/;
const QUOTED = /"((?:[^"\\]|\\.)*)"/.source;
/** The part between "::" and the label: a kind, then optionally the texts at both ends. */
const LINK_TYPE = new RegExp(`^([^"]*?)\\s*(?:${QUOTED}\\s*${QUOTED})?$`);

/** Writes text on one line: `\n` for a line break and `\\` for a backslash. */
export const escapeLines = (text: string): string => text.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n');
export const unescapeLines = (text: string): string => text.replace(/\\([\\n])/g, (_, c) => (c === 'n' ? '\n' : '\\'));

/** The node id and the rest of a note line, or null when the line is something else. */
function matchNote(line: string): { id: string; body: string } | null {
  const m = line.trim().match(NOTE);
  return m && !NOT_A_NODE.test(m[1]) ? { id: m[1], body: m[2] ?? '' } : null;
}

/** The node id and text of a member line, or null when the line is something else. */
function matchMember(line: string): { id: string; text: string } | null {
  const m = line.trim().match(MEMBER);
  return m && m[2].trim() && !LINK_SEP.test(m[1]) && !NOT_A_NODE.test(m[1]) ? { id: m[1], text: unescapeLines(m[2].trim()) } : null;
}

/** Whether the line is a note or a member, whose text is free-form and must not be cleaned up or searched for links. */
export const isTextLine = (line: string): boolean => !!matchNote(line) || !!matchMember(line);

const quote = (text = ''): string => `"${escapeLines(text).replace(/"/g, '\\"')}"`;
const unquote = (text: string): string => text.replace(/\\([\\n"])/g, (_, c) => (c === 'n' ? '\n' : c));

/** Drops a "# comment"; on a link with a kind, "#" inside quotes is text (UML writes protected roles as "#role"). */
const stripComment = (line: string): string =>
  (TYPED_LINK.test(line) ? line.replace(new RegExp(`${QUOTED}|#.*`, 'g'), part => (part.startsWith('#') ? '' : part)) : line.replace(/#.*/, ''));

function parseNote(body: string): NoteData {
  const at = body.match(NOTE_OFFSET);
  if (at) return { text: unescapeLines(body.slice(0, at.index)), dx: +at[1], dy: +at[2] };
  return { text: unescapeLines(body.replace(NO_OFFSET, '')) };
}

function noteToText({ text, dx, dy }: NoteData): string {
  const line = escapeLines(text);
  if (dx !== undefined && dy !== undefined) return `${line} @ ${dx},${dy}`;
  return NOTE_OFFSET.test(line) || NO_OFFSET.test(line) ? `${line} @` : line;
}

/**
 * Parses the text format for defining graphs by hand. One statement per line; '#' starts a comment.
 *   A - B            plain link            A -> B   arrow A to B        A <- B   arrow B to A
 *   A -> B | Yes     link with a label     A        lone node
 *   A @ x,y          fixed position        A: Title text
 *   A -> B [5]       link weight (also "| Yes [5]")      A [3]   node weight
 *   A :: decision    node kind             A = {"hp": 10}   JSON data attached to the node
 *   A :: enemy npc   a kind may be several words: the rest of the line
 *   A ~ Some text    note attached to the node (repeat for more; "\n" breaks the line)
 *   A ~ Text @ x,y   note at an offset from the node
 *   A | +name: Text  member: a line listed below the title (UML classes and states; repeat for more)
 *   A { B, C }       B and C are inside A (UML packages, boundaries, composite states, lanes)
 *   A {              starts a block, up to a line with "}": links in it are inside A, and so are nodes mentioned there first
 *   A -> B :: composition          link kind; with texts at the two ends, in the order the nodes are written:
 *   A -> B :: composition "1" "0..*" | has
 */
export function parseText(text: string, warnings?: string[]): GraphData {
  const nodes = new Map<string, NodeData>();
  const links: GraphData['links'] = [];
  /** Containers of the blocks that are open, the innermost last. */
  const open: string[] = [];
  const get = (id: string) => {
    let n = nodes.get(id);
    if (!n) nodes.set(id, n = { id, label: id, ...(open.length ? { parent: open[open.length - 1] } : {}) });
    return n;
  };
  for (const raw of text.split('\n')) {
    // Notes and JSON data may contain '#', so they are matched before comments are stripped
    const note = matchNote(raw);
    if (note) {
      (get(note.id).notes ??= []).push(parseNote(note.body));
      continue;
    }
    const member = matchMember(raw);
    if (member) {
      (get(member.id).members ??= []).push(member.text);
      continue;
    }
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
    const line = stripComment(raw).trim();
    if (!line) continue;
    if ((m = line.match(CONTAINER)) && !NOT_A_NODE.test(m[1])) {
      const container = get(m[1].trim());
      for (const id of m[2].split(',').map(s => s.trim()).filter(Boolean)) get(id).parent = container.id;
      continue;
    }
    if ((m = line.match(BLOCK)) && !NOT_A_NODE.test(m[1])) {
      const block = get(m[1].trim());
      if (open.length) block.parent = open[open.length - 1];
      open.push(String(block.id));
      continue;
    }
    if (line === '}') {
      if (open.pop() === undefined) warnings?.push('"}" without a block to end');
      continue;
    }
    let label: string | undefined;
    let body = line;
    let type: string | undefined;
    if ((m = line.match(TYPED_LINK))) {
      body = m[1];
      // The label starts at the first "|" outside the quoted end texts
      const [, before, after] = m[2].match(new RegExp(`^((?:${QUOTED.replace('(', '(?:')}|[^"|])*)(?:\\|(.*))?$`)) ?? [m[2], m[2], undefined];
      type = before.trim();
      label = after?.trim() || undefined;
    } else if ((m = line.match(/^([^:|]+?)\s*\|\s*(.+)$/))) { body = m[1]; label = m[2].trim(); }
    let weight: number | undefined;
    const stripWeight = (s: string) => {
      if (NO_WEIGHT.test(s)) return s.replace(NO_WEIGHT, '');
      const w = s.match(WEIGHT);
      if (!w) return s;
      weight = +w[1];
      return s.slice(0, w.index);
    };
    if (label !== undefined) label = stripWeight(label) || undefined;
    else if (type !== undefined) type = stripWeight(type).trim();
    // A trailing [n] on a title line ("A: Pick [2]") is part of the title
    if (label === undefined && type === undefined && !/^[^:]+:(?!:)/.test(body)) body = stripWeight(body);

    const plain = label === undefined && type === undefined;
    if (plain && (m = body.match(/^(.+?)\s*@\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)$/))) {
      const n = get(m[1].trim());
      n.x = +m[2]; n.y = +m[3]; n.pinned = true;
    } else if (plain && (m = body.match(/^(.+?)\s*::(.*)$/))) {
      // The rest of the line is the kind, so it may be several words; "A ::" alone sets nothing
      const kind = m[2].trim();
      const n = get(m[1].trim());
      if (kind) n.kind = kind;
    } else if (plain && (m = body.match(/^(.+?)\s*:\s*(.+)$/))) {
      get(m[1].trim()).label = m[2].trim();
    } else {
      const [kind, left, right] = (type === undefined ? null : type.match(LINK_TYPE))?.slice(1) ?? [type?.split('"')[0].trim()];
      if (type !== undefined && left === undefined && type.includes('"')) warnings?.push(`A link's end texts come in pairs, e.g. "1" "0..*" ("" for none): "${raw.trim()}"`);
      // Splitting on a capture group yields [node, separator, node, separator, ...]
      const tokens = body.split(LINK_SEP).map(p => p.trim());
      if (weight !== undefined && tokens.length === 1) get(tokens[0]).weight = weight;
      if (open.length && tokens.length === 1) get(tokens[0]).parent = open[open.length - 1];
      for (let i = 0; i < tokens.length; i += 2) {
        const a = tokens[i], sep = tokens[i + 1], b = tokens[i + 2];
        if (a) get(a);
        if (sep && (!a || !b)) warnings?.push(`Link is missing a node: "${raw.trim()}"`);
        if (sep && b?.includes(' ~ ')) warnings?.push(`A note needs its own line, starting with its node: "${raw.trim()}"`);
        if (!sep || !a || !b) continue;
        get(b);
        const last = i + 2 >= tokens.length - 1;
        // The end texts are written in the order of the nodes, so "<-" swaps them
        const [source, target] = (sep === '<-' ? [right, left] : [left, right]).map(end => end && unquote(end));
        const extra: Partial<LinkData> = last ? {
          ...(label !== undefined && { label }),
          ...(kind && { kind }),
          ...(source && { sourceLabel: source }),
          ...(target && { targetLabel: target }),
          ...(weight !== undefined && { weight }),
        } : {};
        if (open.length) extra.parent = open[open.length - 1];
        if (sep === '->') links.push({ source: a, target: b, directed: true, ...extra });
        else if (sep === '<-') links.push({ source: b, target: a, directed: true, ...extra });
        else links.push({ source: a, target: b, directed: false, ...extra });
      }
    }
  }
  if (open.length) warnings?.push(`Block is missing its "}": "${open.join(' {", "')} {"`);
  return { nodes: [...nodes.values()], links };
}

/** A link as one line of text: its nodes, then the kind and end texts, the label and the weight, as far as it has them. */
function linkToText(l: LinkData): string {
  const ends = l.sourceLabel || l.targetLabel ? `${quote(l.sourceLabel)} ${quote(l.targetLabel)}` : '';
  // Characters that would end the kind early can't be part of it
  const type = [l.kind?.replace(/["|#\r\n]+/g, ' ').trim(), ends].filter(Boolean).join(' ');
  const text = `${type ? ` :: ${type}` : ''}${l.label ? ` | ${l.label}` : ''}`;
  const weight = l.weight !== undefined ? ` [${l.weight}]` : text && (WEIGHT.test(text) || NO_WEIGHT.test(text)) ? ' []' : '';
  return `${l.source} ${l.directed ? '->' : '-'} ${l.target}${text}${weight}`;
}

export interface TextOptions {
  /** Mentions every node before the links, in order. Sequence diagrams need this: the order of the nodes is the order of the lifelines. Default false. */
  nodeOrder?: boolean;
}

/** Serialises a graph to the text format (pinned nodes keep their positions). */
export function graphToText(data: GraphData, options: TextOptions = {}): string {
  const lines: string[] = [];
  // A node first mentioned in a block would end up inside it
  const everyNode = options.nodeOrder || data.links.some(l => l.parent !== undefined);
  const mentioned = new Set<unknown>();
  for (const n of data.nodes) {
    const before = lines.length;
    if (n.label && n.label !== String(n.id)) lines.push(`${n.id}: ${n.label}`);
    if (n.kind) lines.push(`${n.id} :: ${n.kind}`);
    if (n.data && Object.keys(n.data).length) lines.push(`${n.id} = ${JSON.stringify(n.data)}`);
    if (n.pinned) lines.push(`${n.id} @ ${n.x ?? 0},${n.y ?? 0}`);
    if (n.weight !== undefined) lines.push(`${n.id} [${n.weight}]`);
    for (const member of n.members ?? []) if (member.trim()) lines.push(`${n.id} | ${escapeLines(member)}`);
    for (const note of n.notes ?? []) lines.push(`${n.id} ~ ${noteToText(note)}`);
    if (everyNode && lines.length === before) lines.push(String(n.id));
    if (lines.length > before) mentioned.add(n.id);
  }
  for (const container of data.nodes) {
    const inside = data.nodes.filter(n => n.parent === container.id);
    if (!inside.length) continue;
    lines.push(`${container.id} { ${inside.map(n => n.id).join(', ')} }`);
    [container, ...inside].forEach(n => mentioned.add(n.id));
  }
  const parents = new Map(data.nodes.map(n => [n.id, n.parent]));
  /** The containers a link is in, the outermost first. */
  const around = (l: LinkData): NodeId[] => {
    const path: NodeId[] = [];
    for (let id = l.parent; id !== undefined && parents.has(id) && !path.includes(id); id = parents.get(id)) path.unshift(id);
    return path;
  };
  const open: NodeId[] = [];
  const nest = (path: NodeId[]) => {
    let shared = 0;
    while (shared < open.length && open[shared] === path[shared]) shared++;
    while (open.length > shared) { open.pop(); lines.push(`${'  '.repeat(open.length)}}`); }
    for (const id of path.slice(shared)) { lines.push(`${'  '.repeat(open.length)}${id} {`); open.push(id); }
  };
  for (const l of data.links) {
    nest(around(l));
    lines.push('  '.repeat(open.length) + linkToText(l));
    mentioned.add(l.source); mentioned.add(l.target);
  }
  nest([]);
  data.nodes.filter(n => !mentioned.has(n.id)).forEach(n => lines.push(String(n.id)));
  return lines.join('\n');
}

/**
 * Accepts JSON (starts with "{") or the text format. JSON must have `nodes` and `links` arrays;
 * throws on invalid JSON or when they are missing.
 */
export function parseDefinition(text: string): GraphData {
  const t = text.trim();
  if (!t.startsWith('{')) return parseText(t);
  const data = JSON.parse(t) as Partial<GraphData>;
  if (!Array.isArray(data.nodes) || !Array.isArray(data.links)) throw new Error('JSON must have "nodes" and "links" arrays');
  return data as GraphData;
}
