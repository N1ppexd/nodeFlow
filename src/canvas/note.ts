import { measureText } from '../core/text.js';
import type { GraphNode, GraphNote } from '../core/types.js';
import { wrapText } from '../core/wrap.js';
import type { Editor, NodeShape, Point } from './editor.js';
import type { DrawCommand } from './scene.js';

const FONT_SIZE = 11;
const LINE_HEIGHT = 15;
const PADDING_X = 9;
const PADDING_Y = 6;
const RADIUS = 5;
/** Widest a note grows before its text wraps, in world units. */
const MAX_WIDTH = 170;
const MIN_WIDTH = 32;
/** Space between a node and a note placed beside it automatically. */
const NODE_GAP = 16;
/** Space between automatically placed notes of the same node. */
const NOTE_GAP = 6;

/** A note's card: its centre, size and wrapped text, in world coordinates. */
export interface NoteBox { x: number; y: number; w: number; h: number; lines: string[] }

/** How far something reaches from a node's centre in each direction. */
export interface Reach { left: number; right: number; top: number; bottom: number }

const cardCache = new Map<string, { w: number; h: number; lines: string[] }>();

function noteCard(text: string): { w: number; h: number; lines: string[] } {
  let card = cardCache.get(text);
  if (card) return card;
  const width = (s: string) => measureText(s, FONT_SIZE);
  const lines = wrapText(text, MAX_WIDTH - PADDING_X * 2, width);
  card = {
    w: Math.max(MIN_WIDTH, Math.max(...lines.map(width)) + PADDING_X * 2),
    h: lines.length * LINE_HEIGHT + PADDING_Y * 2,
    lines,
  };
  if (cardCache.size > 2000) cardCache.clear();
  cardCache.set(text, card);
  return card;
}

/**
 * Where a note is: at its offset from the node, or beside the node (below it, if the shape says so) when it has none. Automatic notes stack downwards in order,
 * and one that was moved away keeps its slot, so moving a note never shifts the others.
 */
export function noteBox(note: GraphNote, shape: NodeShape): NoteBox {
  const { owner, offset } = note;
  const card = noteCard(note.text);
  if (offset) return { ...card, x: owner.x + offset.x, y: owner.y + offset.y };
  const below = shape.notesBelow?.(owner);
  const size = shape.size(owner);
  let y = below ? owner.y + size.h / 2 + NODE_GAP + noteCard(owner.notes[0].text).h / 2 : owner.y;
  for (const [i, other] of owner.notes.entries()) {
    const { h } = noteCard(other.text);
    if (i) y += h / 2;
    if (other === note) break;
    y += h / 2 + NOTE_GAP;
  }
  return { ...card, x: below ? owner.x : owner.x + size.w / 2 + NODE_GAP + card.w / 2, y };
}

export const noteHit = ({ x, y, w, h }: NoteBox, p: Point): boolean => Math.abs(p.x - x) <= w / 2 && Math.abs(p.y - y) <= h / 2;

/** How far a node and its notes reach from the node's centre: the room to leave around it, e.g. in a layout. */
export function reachOf(n: GraphNode, shape: NodeShape): Reach {
  const { w, h } = shape.size(n);
  const reach = { left: w / 2, right: w / 2, top: h / 2, bottom: h / 2 };
  for (const note of n.notes) {
    const b = noteBox(note, shape);
    reach.left = Math.max(reach.left, n.x - b.x + b.w / 2);
    reach.right = Math.max(reach.right, b.x + b.w / 2 - n.x);
    reach.top = Math.max(reach.top, n.y - b.y + b.h / 2);
    reach.bottom = Math.max(reach.bottom, b.y + b.h / 2 - n.y);
  }
  return reach;
}

/** Size of the box centred on the node that holds it and its notes. */
export function sizeWithNotes(n: GraphNode, shape: NodeShape): { w: number; h: number } {
  const r = reachOf(n, shape);
  return { w: 2 * Math.max(r.left, r.right), h: 2 * Math.max(r.top, r.bottom) };
}

/** Where the line from the node leaves the note's card: the border point facing (tx, ty). */
function cardBoundary({ x, y, w, h }: NoteBox, tx: number, ty: number): Point {
  const dx = tx - x, dy = ty - y;
  const scale = Math.min(w / 2 / Math.abs(dx || 1e-9), h / 2 / Math.abs(dy || 1e-9));
  return { x: x + dx * scale, y: y + dy * scale };
}

/** The lines joining notes to their nodes (skipped where a note overlaps its node). Drawn below the nodes. */
export function noteTethers(out: DrawCommand[], editor: Editor, alphaOf: (n: GraphNode) => number): void {
  const k = editor.viewport.k;
  for (const n of editor.graph.nodes) {
    n.notes.forEach((note, index) => {
      const box = noteBox(note, editor.shape);
      if (box.x === n.x && box.y === n.y) return;
      const from = editor.shape.boundary(n, box.x, box.y), to = cardBoundary(box, n.x, n.y);
      if ((to.x - from.x) * (box.x - n.x) + (to.y - from.y) * (box.y - n.y) <= 0) return;
      out.push({ type: 'poly', role: 'note-tether', node: n.id, note: index, alpha: alphaOf(n),
        stroke: editor.theme.noteBorder, lineWidth: 1 / k, dash: [3 / k, 3 / k], points: [from, to] });
    });
  }
}

/** The notes themselves: a card with left-aligned text, outlined when selected. Drawn above the nodes, so a note can always be reached. */
export function noteCards(out: DrawCommand[], editor: Editor, alphaOf: (n: GraphNode) => number): void {
  const { theme, selectedNote } = editor;
  const k = editor.viewport.k;
  for (const n of editor.graph.nodes) {
    n.notes.forEach((note, index) => {
      const { x, y, w, h, lines } = noteBox(note, editor.shape);
      const tag = { node: n.id, note: index, alpha: alphaOf(n) };
      const selected = note === selectedNote;
      out.push({ type: 'rect', role: 'note', ...tag, x: x - w / 2, y: y - h / 2, w, h, radius: RADIUS,
        fill: theme.note, stroke: selected ? theme.highlight : theme.noteBorder, lineWidth: (selected ? 2 : 1) / k });
      const left = x - w / 2 + PADDING_X, top = y - (lines.length - 1) * LINE_HEIGHT / 2;
      // Scene text is centred on x, so each line is centred on its own middle to line up on the left
      lines.forEach((text, i) => {
        if (text) out.push({ type: 'text', role: 'note-text', ...tag, fill: theme.noteText,
          x: left + measureText(text, FONT_SIZE) / 2, y: top + i * LINE_HEIGHT + .5, text, size: FONT_SIZE, baseline: 'middle' });
      });
    });
  }
}
