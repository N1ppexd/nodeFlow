import type { NodeShape, Point } from '../../canvas/editor.js';
import { reachOf } from '../../canvas/note.js';
import { measureText } from '../../core/text.js';
import type { GraphLink, GraphNode } from '../../core/types.js';

/** Kinds of nodes that are drawn around messages. `else` starts another branch inside `alt` or `par`. */
export const FRAGMENTS = ['alt', 'opt', 'loop', 'par', 'else'];

export const isFragment = (n: GraphNode): boolean => n.kind !== undefined && FRAGMENTS.includes(n.kind);

/** Half the width of the bar that shows a participant is busy. */
export const BAR = 5;
/** How far a message to oneself reaches out, and how far down it returns. */
const LOOP = { out: 30, down: 22 };
export const LABEL_SIZE = 12;
export const FRAGMENT_HEADER = 24;
const HEAD_GAP = 34;
const FIRST_MESSAGE = 40;
const STEP = 44;
const STEP_UNLABELLED = 30;
/** Room between a fragment and the messages around and in it. */
const FRAGMENT_GAP = 16;
const FRAGMENT_INSET = 30;
const NESTED_INSET = 12;

export interface FragmentBox { l: number; r: number; t: number; b: number }

/** While a participant works on a call: from the message that started it until the reply. */
export interface Activation { node: GraphNode; top: number; bottom: number; depth: number }

export interface SequenceLayout {
  participants: GraphNode[];
  /** The line of each message: two points, or four for a message to oneself. */
  messages: Map<GraphLink, Point[]>;
  fragments: Map<GraphNode, FragmentBox>;
  activations: Activation[];
  /** Where the lifelines end. */
  bottom: number;
}

type Item = { link: GraphLink } | { fragment: GraphNode; items: Item[] };

/** Sorts messages into the fragments they are in, each fragment where its first message is. */
function nest(links: GraphLink[]): Item[] {
  const top: Item[] = [];
  const inside = new Map<GraphNode, Item[]>();
  const itemsOf = (fragment: GraphNode | null | undefined): Item[] => {
    if (!fragment || !isFragment(fragment)) return top;
    let items = inside.get(fragment);
    if (!items) {
      inside.set(fragment, items = []);
      itemsOf(fragment.parent).push({ fragment, items });
    }
    return items;
  };
  for (const link of links) itemsOf(link.parent).push({ link });
  return top;
}

/** The messages in the order they are drawn: the ones in a fragment follow each other. */
export function messageOrder(links: GraphLink[]): GraphLink[] {
  const flat = (items: Item[]): GraphLink[] => items.flatMap(i => ('link' in i ? [i.link] : flat(i.items)));
  return flat(nest(links));
}

/** Whether a fragment has a condition: a title of its own instead of just its id. */
export const hasGuard = (n: GraphNode): boolean => n.label !== '' && n.label !== String(n.id);

/** A fragment's condition as it is drawn, in brackets, or ''. */
export const fragmentGuard = (n: GraphNode): string => (hasGuard(n) ? `[${n.label.replace(/^\[|\]$/g, '')}]` : '');

const labelWidth = (l: GraphLink) => (l.label ? measureText(l.label, LABEL_SIZE) + 12 : 0);

/**
 * Lays out a sequence diagram from the order of its nodes and links alone: participants from left to right, far enough apart
 * for the texts between them, and messages from top to bottom. Sets the position of every node.
 */
export function layoutSequence(nodes: GraphNode[], links: GraphLink[], shape: NodeShape): SequenceLayout {
  const participants = nodes.filter(n => !isFragment(n));
  const column = new Map(participants.map((n, i) => [n, i]));
  const shown = links.filter(l => column.has(l.s) && column.has(l.t));
  placeParticipants(participants, column, shown, shape);

  const messages = new Map<GraphLink, Point[]>();
  const fragments = new Map<GraphNode, FragmentBox>();
  let y = Math.max(0, ...participants.map(n => autoNotesBottom(n, shape))) + FIRST_MESSAGE - STEP;
  const rows = new Map<GraphLink, number>();

  /** Walks down the items of a fragment, and returns how far they reach to the sides. */
  const walk = (items: Item[]): { l: number; r: number } => {
    const span = { l: Infinity, r: -Infinity };
    const cover = (l: number, r: number) => { span.l = Math.min(span.l, l); span.r = Math.max(span.r, r); };
    for (const item of items) {
      if ('link' in item) {
        const { link } = item;
        y += link.label ? STEP : STEP_UNLABELLED;
        rows.set(link, y);
        cover(Math.min(link.s.x, link.t.x) - FRAGMENT_INSET, Math.max(link.s.x, link.t.x) + FRAGMENT_INSET);
        if (link.s === link.t) {
          cover(link.s.x, link.s.x + BAR + LOOP.out + labelWidth(link) + NESTED_INSET);
          y += LOOP.down;
        }
        continue;
      }
      const { fragment } = item, branch = fragment.kind === 'else';
      const t = y + (branch ? FRAGMENT_GAP - 2 : FRAGMENT_GAP);
      y = t + FRAGMENT_HEADER - 18;
      const inner = walk(item.items);
      y += branch ? 0 : FRAGMENT_GAP;
      const title = measureText(`${branch ? '' : fragment.kind} ${fragmentGuard(fragment)}`, LABEL_SIZE) + 50;
      const box = { l: inner.l, r: Math.max(inner.r, inner.l + title), t, b: y };
      fragments.set(fragment, box);
      cover(box.l - (branch ? 0 : NESTED_INSET), box.r + (branch ? 0 : NESTED_INSET));
    }
    return span;
  };
  const items = nest(shown);
  walk(items);

  // Branches are as wide as the fragment they divide
  for (const [n, box] of fragments) {
    const around = n.kind === 'else' && n.parent ? fragments.get(n.parent) : undefined;
    if (around) { box.l = around.l; box.r = around.r; box.b = Math.min(box.b, around.b); }
  }
  for (const [n, { l, r, t, b }] of fragments) { n.x = (l + r) / 2; n.y = (t + b) / 2; }

  const bottom = y + STEP;
  const activations = findActivations(items, rows, bottom);
  /** Where a message at height `at` meets a participant's lifeline, or the bar on it, on the side towards `dir`. */
  const edge = (n: GraphNode, at: number, dir: number) => {
    const depth = Math.max(-1, ...activations.filter(a => a.node === n && a.top <= at && a.bottom >= at).map(a => a.depth));
    return n.x + (depth < 0 ? 0 : depth * BAR + dir * BAR);
  };
  for (const [link, at] of rows) {
    if (link.s === link.t) {
      const x = edge(link.s, at, 1), back = edge(link.s, at + LOOP.down, 1), out = Math.max(x, back) + LOOP.out;
      messages.set(link, [{ x, y: at }, { x: out, y: at }, { x: out, y: at + LOOP.down }, { x: back, y: at + LOOP.down }]);
    } else {
      const dir = Math.sign(link.t.x - link.s.x);
      messages.set(link, [{ x: edge(link.s, at, dir), y: at }, { x: edge(link.t, at, -dir), y: at }]);
    }
  }
  return { participants, messages, fragments, activations, bottom };
}

/** How far down the notes below a participant's head reach, not counting notes that were moved. */
function autoNotesBottom(n: GraphNode, shape: NodeShape): number {
  const notes = n.notes.filter(note => !note.offset);
  return notes.length ? n.y + reachOf({ ...n, notes }, shape).bottom : 0;
}

/** Puts the participants side by side with the feet of their heads at height 0, the first one at x = 0. */
function placeParticipants(participants: GraphNode[], column: Map<GraphNode, number>, links: GraphLink[], shape: NodeShape): void {
  // Measured at the origin, so the result doesn't depend on where they were before (not even by a rounding error)
  for (const n of participants) n.x = n.y = 0;
  const half = participants.map(n => {
    const notes = n.notes.filter(note => !note.offset);
    return Math.max(shape.size(n).w / 2, notes.length ? reachOf({ ...n, notes }, shape).right : 0);
  });
  const gaps = participants.map((_, i) => (i ? half[i - 1] + half[i] + HEAD_GAP : 0));
  for (const l of links) {
    const next = column.get(l.s)! + 1;
    if (l.s === l.t && next < gaps.length) gaps[next] = Math.max(gaps[next], BAR + LOOP.out + labelWidth(l) + 16);
  }
  // Texts between neighbours first; what longer messages still lack is shared by the gaps they cross
  const span = (l: GraphLink) => [column.get(l.s)!, column.get(l.t)!].sort((a, b) => a - b);
  for (const l of [...links].sort((a, b) => span(a)[1] - span(a)[0] - (span(b)[1] - span(b)[0]))) {
    const [from, to] = span(l);
    const lacking = labelWidth(l) + 4 * BAR + 14 - gaps.slice(from + 1, to + 1).reduce((a, b) => a + b, 0);
    for (let i = from + 1; i <= to; i++) if (lacking > 0) gaps[i] += lacking / (to - from);
  }
  let x = 0;
  participants.forEach((n, i) => {
    x += gaps[i];
    n.x = x;
    n.y = -shape.size(n).h / 2;
  });
}

/**
 * Finds when each participant is busy: from a call it gets until its reply, or without one until the last thing it does before
 * that. Every branch of an `alt` or `par` starts with the calls that were open before it, so each can answer them.
 */
function findActivations(items: Item[], rows: Map<GraphLink, number>, end: number): Activation[] {
  type Open = Activation & { caller: GraphNode };
  const all: Open[] = [];
  let open: Open[] = [];
  const message = (l: GraphLink) => {
    const at = rows.get(l)!;
    if (l.kind === 'reply') {
      let i = open.length - 1;
      while (i >= 0 && !(open[i].node === l.s && open[i].caller === l.t)) i--;
      if (i < 0) return;
      open[i].bottom = at;
      open = open.slice(0, i);
      return;
    }
    const busy = [...open].reverse().find(a => a.node === l.s);
    if (busy) busy.bottom = Math.max(busy.bottom, at + (l.s === l.t ? LOOP.down : 0));
    if (l.s === l.t || l.kind === 'async') return;
    const call = { node: l.t, caller: l.s, top: at, bottom: at, depth: open.filter(a => a.node === l.t).length };
    all.push(call);
    open = [...open, call];
  };
  const walk = (list: Item[], before: Open[]) => {
    for (const item of list) {
      if ('link' in item) message(item.link);
      else {
        if (item.fragment.kind === 'else') open = before;
        walk(item.items, open);
      }
    }
  };
  walk(items, open);
  return all.map(({ node, top, bottom, depth }) => ({ node, top, bottom: Math.min(end, Math.max(bottom, top + 18)), depth }))
    .sort((a, b) => a.depth - b.depth);
}
