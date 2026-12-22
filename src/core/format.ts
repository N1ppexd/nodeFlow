import type { GraphData, NodeData, NoteData } from './types.js';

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

/** Writes text on one line: `\n` for a line break and `\\` for a backslash. */
export const escapeLines = (text: string): string => text.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n');
export const unescapeLines = (text: string): string => text.replace(/\\([\\n])/g, (_, c) => (c === 'n' ? '\n' : '\\'));

/** The node id and the rest of a note line, or null when the line is something else. */
function matchNote(line: string): { id: string; body: string } | null {
  const m = line.trim().match(NOTE);
  return m && !NOT_A_NODE.test(m[1]) ? { id: m[1], body: m[2] ?? '' } : null;
}

export const isNoteLine = (line: string): boolean => !!matchNote(line);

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
    // Notes and JSON data may contain '#', so they are matched before comments are stripped
    const note = matchNote(raw);
    if (note) {
      (get(note.id).notes ??= []).push(parseNote(note.body));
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
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    let label: string | undefined;
    let body = line;
    if ((m = line.match(/^([^:|]+?)\s*\|\s*(.+)$/))) { body = m[1]; label = m[2].trim(); }
    let weight: number | undefined;
    const stripWeight = (s: string) => {
      if (NO_WEIGHT.test(s)) return s.replace(NO_WEIGHT, '');
      const w = s.match(WEIGHT);
      if (!w) return s;
      weight = +w[1];
      return s.slice(0, w.index);
    };
    if (label !== undefined) label = stripWeight(label) || undefined;
    // A trailing [n] on a title line ("A: Pick [2]") is part of the title
    if (label === undefined && !/^[^:]+:(?!:)/.test(body)) body = stripWeight(body);

    if (label === undefined && (m = body.match(/^(.+?)\s*@\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)$/))) {
      const n = get(m[1].trim());
      n.x = +m[2]; n.y = +m[3]; n.pinned = true;
    } else if (label === undefined && (m = body.match(/^(.+?)\s*::(.*)$/))) {
      // The rest of the line is the kind, so it may be several words; "A ::" alone sets nothing
      const kind = m[2].trim();
      const n = get(m[1].trim());
      if (kind) n.kind = kind;
    } else if (label === undefined && (m = body.match(/^(.+?)\s*:\s*(.+)$/))) {
      get(m[1].trim()).label = m[2].trim();
    } else {
      // Splitting on a capture group yields [node, separator, node, separator, ...]
      const tokens = body.split(LINK_SEP).map(p => p.trim());
      if (weight !== undefined && tokens.length === 1) get(tokens[0]).weight = weight;
      for (let i = 0; i < tokens.length; i += 2) {
        const a = tokens[i], sep = tokens[i + 1], b = tokens[i + 2];
        if (a) get(a);
        if (sep && (!a || !b)) warnings?.push(`Link is missing a node: "${raw.trim()}"`);
        if (sep && b?.includes(' ~ ')) warnings?.push(`A note needs its own line, starting with its node: "${raw.trim()}"`);
        if (!sep || !a || !b) continue;
        get(b);
        const last = i + 2 >= tokens.length - 1;
        const extra = {
          ...(label !== undefined && last ? { label } : {}),
          ...(weight !== undefined && last ? { weight } : {}),
        };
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
    if (n.weight !== undefined) lines.push(`${n.id} [${n.weight}]`);
    for (const note of n.notes ?? []) lines.push(`${n.id} ~ ${noteToText(note)}`);
  }
  const linked = new Set<unknown>();
  for (const l of data.links) {
    const text = l.label && l.weight === undefined && (WEIGHT.test(l.label) || NO_WEIGHT.test(l.label)) ? `${l.label} []` : l.label;
    lines.push(`${l.source} ${l.directed ? '->' : '-'} ${l.target}${text ? ` | ${text}` : ''}${l.weight !== undefined ? ` [${l.weight}]` : ''}`);
    linked.add(l.source); linked.add(l.target);
  }
  const mentioned = new Set(lines.join('\n').split('\n').map(s => s.split(/\s*(?::|@|=|\[)|\s+~/)[0]));
  data.nodes.filter(n => !linked.has(n.id) && !mentioned.has(String(n.id))).forEach(n => lines.push(String(n.id)));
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
