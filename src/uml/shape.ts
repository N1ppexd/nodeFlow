import type { NodeShape, Point } from '../canvas/editor.js';
import { measureText } from '../core/text.js';
import type { GraphNode } from '../core/types.js';
import { wrapText } from '../core/wrap.js';
import { fitDiamond } from '../routed/diamond.js';
import { nodeNotation, type UmlForm, type UmlNotation } from './notation.js';

type Nodes = Pick<UmlNotation, 'nodes'>;

export const TITLE_SIZE = 13;
export const TITLE_LINE = 16;
export const KEYWORD_SIZE = 10;
export const MEMBER_SIZE = 12;
/** Height of an actor's stick figure; its name goes below. */
export const FIGURE_HEIGHT = 46;
export const DEFAULT_MAX_WIDTH = 260;
const KEYWORD_LINE = 13;
const MEMBER_LINE = 16;
const PADDING_X = 10;
const COMPARTMENT_PADDING = 5;
/** How far wrapped member lines are indented. */
const HANGING = 10;

/** One drawn line of a node's member list; `y` is relative to the node's centre. */
export interface MemberRow { text: string; member: number; indent: number; y: number }

/** A node's size and where its text goes, relative to its centre. */
export interface UmlBox {
  form: UmlForm;
  w: number;
  h: number;
  keyword?: { text: string; y: number };
  title: { text: string; y: number }[];
  /** The lists below the title: top edge and rows. */
  compartments: { top: number; rows: MemberRow[] }[];
}

const titleWidth = (s: string) => measureText(s, TITLE_SIZE);
const memberWidth = (s: string) => measureText(s, MEMBER_SIZE);
const keywordText = (keyword: string) => `«${keyword}»`;

/** Operations are the members written with parentheses, as in "total(): Money". */
const isOperation = (member: string) => member.includes('(');

const SIZES: Partial<Record<UmlForm, [number, number]>> = {
  start: [20, 20], end: [24, 24], stop: [24, 24], history: [26, 26], merge: [40, 40],
};

function measure(n: GraphNode, notation: Nodes, maxWidth: number): UmlBox {
  const { form, keyword } = nodeNotation(notation, n);
  const fixed = SIZES[form];
  if (fixed) return { form, w: fixed[0], h: fixed[1], title: form === 'history' ? [{ text: 'H', y: 1 }] : [], compartments: [] };
  if (form === 'bar') return { form, w: Math.max(70, (n.deg - 1) * 32 + 24), h: 6, title: [], compartments: [] };

  const head = keyword === undefined ? 0 : KEYWORD_LINE;
  const lines = form === 'diamond' ? fitDiamond(n.label, maxWidth, TITLE_LINE, titleWidth)
    : { lines: wrapText(n.label, Math.max(20, (maxWidth - PADDING_X * 2) / (form === 'ellipse' ? 1.42 : 1)), titleWidth), w: 0, h: 0 };
  const block = lines.lines.length * TITLE_LINE + head;
  const textW = Math.max(...lines.lines.map(titleWidth), keyword === undefined ? 0 : measureText(keywordText(keyword), KEYWORD_SIZE));
  /** Keyword and title lines, one below the other from `top`. */
  const stack = (top: number): Pick<UmlBox, 'keyword' | 'title'> => ({
    ...(keyword !== undefined && { keyword: { text: keywordText(keyword), y: top + KEYWORD_LINE / 2 } }),
    title: lines.lines.map((text, i) => ({ text, y: top + head + (i + .5) * TITLE_LINE + 1 })),
  });

  if (form === 'diamond') return { form, w: lines.w, h: lines.h + head * 2, ...stack(-block / 2), compartments: [] };
  if (form === 'ellipse') {
    // The ellipse through the corners of the text block, plus some room
    return { form, w: Math.max(96, textW * 1.42 + 14), h: Math.max(46, block * 1.42 + 14), ...stack(-block / 2), compartments: [] };
  }
  if (form === 'actor') {
    const h = FIGURE_HEIGHT + 4 + block;
    return { form, w: Math.max(44, textW + 6), h, ...stack(h / 2 - block), compartments: [] };
  }

  const members = n.members.map((text, member) => ({ text, member }));
  const lists = form === 'class' ? [members.filter(m => !isOperation(m.text)), members.filter(m => isOperation(m.text))] : [members];
  const rows = lists.filter(list => list.length).map(list => list.flatMap(({ text, member }) => {
    const room = maxWidth - PADDING_X * 2;
    const fits = memberWidth(text) <= room;
    return wrapText(text, fits ? room : Math.max(20, room - HANGING), memberWidth).map((line, i) => ({ text: line, member, indent: i ? HANGING : 0 }));
  }));
  const header = block + 14;
  const w = Math.max(form === 'class' ? 90 : 60, textW + PADDING_X * 2 + 4, ...rows.flat().map(r => memberWidth(r.text) + r.indent + PADDING_X * 2));
  const h = header + rows.reduce((sum, list) => sum + list.length * MEMBER_LINE + COMPARTMENT_PADDING * 2, 0);
  let top = -h / 2 + header;
  const compartments = rows.map(list => {
    const compartment = { top, rows: list.map((r, i) => ({ ...r, y: top + COMPARTMENT_PADDING + (i + .5) * MEMBER_LINE + .5 })) };
    top += list.length * MEMBER_LINE + COMPARTMENT_PADDING * 2;
    return compartment;
  });
  return { form, w, h, ...stack(-h / 2 + 7), compartments };
}

export const MEMBER_PADDING = PADDING_X;

/** Where a ray from `p` along `d` leaves the unit shape of a form (everything scaled so the node reaches from -1 to 1). */
function exit(form: UmlForm, p: Point, d: Point): number {
  if (form === 'ellipse' || form === 'start' || form === 'end' || form === 'stop' || form === 'history') {
    const a = d.x * d.x + d.y * d.y, b = p.x * d.x + p.y * d.y, c = p.x * p.x + p.y * p.y - 1;
    return (-b + Math.sqrt(Math.max(0, b * b - a * c))) / a;
  }
  const along = (dir: number, from: number) => (dir ? (1 - from) / dir : Infinity);
  const positive = (ts: number[]) => Math.min(...ts.filter(t => t >= 0));
  if (form === 'diamond' || form === 'merge') {
    return positive([[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sx, sy]) => along(sx * d.x + sy * d.y, sx * p.x + sy * p.y)).filter(Number.isFinite));
  }
  return positive([along(Math.abs(d.x), Math.sign(d.x) * p.x), along(Math.abs(d.y), Math.sign(d.y) * p.y)]);
}

/** Where a line from an actor's centre towards `d` ends: at the figure, or below it at the name. */
function leaveActor({ w, h }: UmlBox, p: Point, d: Point): number {
  /** Distance along the line to the border of a box given by its half width, top and bottom. */
  const leave = (half: number, top: number, bottom: number) => Math.min(
    d.x ? ((d.x > 0 ? half : -half) - p.x) / d.x : Infinity, d.y ? ((d.y > 0 ? bottom : top) - p.y) / d.y : Infinity);
  const feet = -h / 2 + FIGURE_HEIGHT + 2;
  const t = leave(17, -h / 2 - 2, feet);
  return Math.abs(p.y + d.y * t - feet) < 1e-6 && d.y > 0 ? leave(w / 2, -h / 2, h / 2) : t;
}

export interface UmlNodeShape extends NodeShape {
  /** Widest a node grows (world units) before its text wraps onto another line. */
  maxWidth: number;
  /** The node's outline and text, for drawing. */
  box(n: GraphNode): UmlBox;
  /** Index of the member drawn at a point, or null. */
  memberAt(n: GraphNode, x: number, y: number): number | null;
}

/** Sizes, hit areas and borders of a diagram's nodes. Containers are as big as `containerSize` says; everything else follows from its text. */
export function createUmlShape(
  notation: Nodes, containerSize: (n: GraphNode) => { w: number; h: number } | null, notesBelow: () => boolean, maxWidth = DEFAULT_MAX_WIDTH,
): UmlNodeShape {
  /** What each node's box was measured from. Edits replace the member list, so comparing the array itself is enough. */
  const cache = new WeakMap<GraphNode, { from: unknown[]; box: UmlBox }>();
  const shape: UmlNodeShape = {
    maxWidth,
    box(n) {
      const cached = cache.get(n);
      const from = [shape.maxWidth, n.kind, n.deg, n.label, n.members];
      if (cached?.from.every((v, i) => v === from[i])) return cached.box;
      const box = measure(n, notation, shape.maxWidth);
      cache.set(n, { from, box });
      return box;
    },
    size(n) {
      const container = containerSize(n);
      if (container) return { w: container.w, h: container.h };
      const { w, h } = shape.box(n);
      return { w, h };
    },
    hit(n, x, y) {
      const { w, h } = shape.size(n);
      const dx = Math.abs(x - n.x), dy = Math.abs(y - n.y);
      if (dx > w / 2 + 2 || dy > Math.max(h / 2 + 2, 9)) return false;
      const form = containerSize(n) ? 'container' : shape.box(n).form;
      // Inside a container is empty space, for panning and adding nodes; only its title and border belong to it
      if (form === 'container') return dx > w / 2 - 6 || dy > h / 2 - 6 || y < n.y - h / 2 + containerHeader(n);
      if (form === 'diamond' || form === 'merge') return dx / (w / 2 + 2) + dy / (h / 2 + 2) <= 1;
      if (form === 'ellipse') return (dx / (w / 2 + 2)) ** 2 + (dy / (h / 2 + 2)) ** 2 <= 1;
      return true;
    },
    boundary(n, tx, ty, from = n) {
      const dx = tx - from.x, dy = ty - from.y;
      if (dx === 0 && dy === 0) return { x: from.x, y: from.y };
      const { w, h } = shape.size(n);
      const form = containerSize(n) ? 'container' : shape.box(n).form;
      const t = form === 'actor' ? leaveActor(shape.box(n), { x: from.x - n.x, y: from.y - n.y }, { x: dx, y: dy }) : exit(form, { x: (from.x - n.x) / (w / 2), y: (from.y - n.y) / (h / 2) }, { x: dx / (w / 2), y: dy / (h / 2) });
      return Number.isFinite(t) ? { x: from.x + dx * t, y: from.y + dy * t } : { x: from.x, y: from.y };
    },
    memberAt(n, x, y) {
      const container = containerSize(n);
      if (container) {
        const row = Math.floor((y - (n.y - container.h / 2 + CONTAINER_TITLE + COMPARTMENT_PADDING)) / MEMBER_LINE);
        return row >= 0 && row < n.members.length ? row : null;
      }
      const { w, compartments } = shape.box(n);
      if (Math.abs(x - n.x) > w / 2) return null;
      return compartments.flatMap(c => c.rows).find(r => Math.abs(y - n.y - r.y) <= MEMBER_LINE / 2)?.member ?? null;
    },
    notesBelow,
  };
  return shape;
}

/** Height of the strip with a container's title. */
export const CONTAINER_TITLE = 28;

/** Height of a container's title and, below it, the members it lists itself (a composite state's actions). */
export const containerHeader = (n: GraphNode): number =>
  CONTAINER_TITLE + (n.members.length ? n.members.length * MEMBER_LINE + COMPARTMENT_PADDING * 2 : 0);

/** Where the text of a container's member goes, from the container's top edge. */
export const containerMemberY = (index: number): number => CONTAINER_TITLE + COMPARTMENT_PADDING + (index + .5) * MEMBER_LINE + .5;

/** Width a container needs for its title and members. */
export const containerTextWidth = (n: GraphNode): number => Math.max(titleWidth(n.label), ...n.members.map(memberWidth)) + PADDING_X * 2;
