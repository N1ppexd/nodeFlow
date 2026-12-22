import type { GraphLink, GraphNode, GraphNote } from '../core/types.js';
import type { Viewport } from '../core/viewport.js';

/** `touch` covers fingers on any device; mice and pens count as `mouse`. */
export type PointerType = 'mouse' | 'touch';

/** One pointer event in view coordinates (pixels from the view's top-left corner). `time` is in ms on any steady clock. */
export interface PointerInput {
  id: number;
  x: number;
  y: number;
  type: PointerType;
  time: number;
}

/** Per-gesture changes to the tool, given on pointer-down (a keyboard adapter maps Shift, Ctrl/Cmd and Alt to these). */
export interface GestureOverrides {
  /** Draw a link instead of moving (Shift). */
  link?: boolean;
  /** Toggle nodes or box-select instead of moving (Ctrl/Cmd). */
  select?: boolean;
  /** Move only the grabbed node, not the subtree it carries (Alt). */
  alone?: boolean;
}

/** What dragging does: move nodes and pan, draw links, or box-select and toggle nodes. */
export type Tool = 'move' | 'link' | 'select';

export type Cursor = 'grab' | 'grabbing' | 'pointer';

/** What gesture recognition may do to the editor; the editor implements it over its own hooks. */
export interface GestureHost {
  readonly viewport: Viewport;
  readOnly(): boolean;
  pickNote(sx: number, sy: number): GraphNote | null;
  pickNode(sx: number, sy: number): GraphNode | null;
  pickEdge(sx: number, sy: number): GraphLink | null;
  selectedEdge(): GraphLink | null;
  select(node: GraphNode | null, edge?: GraphLink | null, note?: GraphNote | null): void;
  toggleSelected(node: GraphNode): void;
  selectInRect(a: Point, b: Point): void;
  addLink(a: GraphNode, b: GraphNode): void;
  /** `x`/`y` is where the node was grabbed, in world coordinates. */
  dragStart(node: GraphNode, alone: boolean, x: number, y: number): void;
  dragTo(node: GraphNode, x: number, y: number): void;
  dragEnd(node: GraphNode): void;
  clickNode(node: GraphNode, sx: number, sy: number): void;
  noteDragStart(note: GraphNote, x: number, y: number): void;
  noteDragTo(note: GraphNote, x: number, y: number): void;
  noteDragEnd(note: GraphNote): void;
  linkHandleDragStart(x: number, y: number, tolerance: number): boolean;
  linkDragStart(link: GraphLink, x: number, y: number): boolean;
  linkDragTo(x: number, y: number): void;
  linkDragEnd(): void;
  doubleClick(sx: number, sy: number): void;
  contextMenu(sx: number, sy: number): boolean;
}

interface Point { x: number; y: number }

/** Distance in view pixels a pointer may travel and still count as a tap. */
const SLOP: Record<PointerType, number> = { mouse: 4, touch: 10 };
/**
 * A selected link's endpoint handles, in view pixels: drawn small, grabbed from further away (fingers need more room).
 * The scene draws `radius`; gestures hit-test `hit`.
 */
export const HANDLE = { radius: 5, hit: { mouse: 9, touch: 18 } satisfies Record<PointerType, number> };
const LONG_PRESS_MS = 500;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_DISTANCE = 20;

/** A single-pointer gesture: where and when it started and whether it has passed the tap slop. */
interface Press {
  id: number;
  type: PointerType;
  start: Point;
  time: number;
  last: Point;
  moved: boolean;
}

type Active =
  | Press & { kind: 'node'; node: GraphNode; alone: boolean; toggle: boolean; dragging: boolean }
  | Press & { kind: 'note'; note: GraphNote; dragging: boolean }
  | Press & { kind: 'link'; node: GraphNode }
  | Press & { kind: 'handle' }
  | Press & { kind: 'segment'; link: GraphLink; dragging: boolean }
  | Press & { kind: 'pan'; origin: Point }
  | Press & { kind: 'box'; from: Point }
  | { kind: 'pinch'; ids: [number, number]; distance: number; k: number; anchor: Point }
  /** The gesture ended early (long press, pinch finger lifted); ignore pointers until all are up. */
  | { kind: 'done' };

type PressGesture = Extract<Active, Press>;

const isPress = (a: Active | null): a is PressGesture => !!a && 'id' in a;

/**
 * Turns a stream of pointer events into gestures: taps, double taps, long presses, drags and two-finger pinches,
 * with the current tool deciding what a drag does. It calls the host's hooks in a fixed order (start, moves, end once)
 * and holds no timers: time comes only from the events and `tick`.
 */
export class Gesture {
  tool: Tool = 'move';
  /** Node under a hovering mouse; touch never hovers. */
  hover: GraphNode | null = null;
  /** Last pointer position in world coordinates (the free end of a link being drawn). */
  pointer: Point = { x: 0, y: 0 };

  /** Whether a hovering mouse is over a note (which covers any node below it). */
  private overNote = false;
  private active: Active | null = null;
  private readonly down = new Map<number, Point>();
  private lastTap: { x: number; y: number; time: number } | null = null;

  constructor(private readonly host: GestureHost) {}

  /** Node being dragged (after it passed the tap slop). */
  get drag(): GraphNode | null {
    const a = this.active;
    return a?.kind === 'node' && a.dragging ? a.node : null;
  }

  /** Node a link is being drawn from. */
  get linking(): GraphNode | null {
    return this.active?.kind === 'link' ? this.active.node : null;
  }

  /** Selection rectangle in world coordinates. */
  get marquee(): { x0: number; y0: number; x1: number; y1: number } | null {
    const a = this.active;
    if (a?.kind !== 'box') return null;
    const to = this.host.viewport.toWorld(a.last.x, a.last.y);
    return { x0: a.from.x, y0: a.from.y, x1: to.x, y1: to.y };
  }

  get cursor(): Cursor {
    if (this.active && this.active.kind !== 'done') return 'grabbing';
    return this.hover || this.overNote ? 'pointer' : 'grab';
  }

  pointerDown(p: PointerInput, mods: GestureOverrides = {}): void {
    this.down.set(p.id, { x: p.x, y: p.y });
    if (this.down.size === 2 && this.active?.kind !== 'done' && this.active?.kind !== 'pinch') {
      this.startPinch();
      return;
    }
    if (this.down.size > 1 || this.active) return;
    this.hover = null;
    this.begin(p, mods);
  }

  pointerMove(p: PointerInput): void {
    const h = this.host, v = h.viewport;
    if (this.down.has(p.id)) this.down.set(p.id, { x: p.x, y: p.y });
    const a = this.active;
    if (!a) {
      this.pointer = v.toWorld(p.x, p.y);
      if (p.type === 'mouse') {
        this.overNote = !!h.pickNote(p.x, p.y);
        this.hover = this.overNote ? null : h.pickNode(p.x, p.y);
      }
      return;
    }
    if (a.kind === 'pinch') {
      if (a.ids.includes(p.id)) this.updatePinch(a);
      return;
    }
    if (a.kind === 'done' || a.id !== p.id) return;

    const w = v.toWorld(p.x, p.y);
    this.pointer = w;
    a.last = { x: p.x, y: p.y };
    if (!a.moved && Math.hypot(p.x - a.start.x, p.y - a.start.y) > SLOP[a.type]) {
      a.moved = true;
      if (a.kind === 'node') {
        const s = v.toWorld(a.start.x, a.start.y);
        a.dragging = true;
        h.dragStart(a.node, a.alone, s.x, s.y);
      } else if (a.kind === 'note') {
        const s = v.toWorld(a.start.x, a.start.y);
        a.dragging = true;
        h.noteDragStart(a.note, s.x, s.y);
      } else if (a.kind === 'segment') {
        const s = v.toWorld(a.start.x, a.start.y);
        a.dragging = h.linkDragStart(a.link, s.x, s.y);
      }
    }
    if (a.kind === 'node' && a.dragging) h.dragTo(a.node, w.x, w.y);
    else if (a.kind === 'note' && a.dragging) h.noteDragTo(a.note, w.x, w.y);
    else if (a.kind === 'handle' || (a.kind === 'segment' && a.dragging)) h.linkDragTo(w.x, w.y);
    else if (a.kind === 'pan' && a.moved) { v.x = a.origin.x + p.x - a.start.x; v.y = a.origin.y + p.y - a.start.y; }
  }

  pointerUp(p: PointerInput): void {
    this.down.delete(p.id);
    const a = this.active;
    if (!a) return;
    if (a.kind === 'pinch' || a.kind === 'done') {
      if (a.kind === 'done' || a.ids.includes(p.id)) this.active = this.down.size ? { kind: 'done' } : null;
      return;
    }
    if (a.id !== p.id) return;
    this.active = null;
    a.last = { x: p.x, y: p.y };
    this.finish(a, true, p.time);
  }

  /** Ends the pointer's gesture without treating it as a tap or a drop; with no id, ends everything (blur, unmount). Moves already made are kept. */
  pointerCancel(id?: number): void {
    if (id === undefined) this.down.clear();
    else this.down.delete(id);
    const a = this.active;
    if (!a) return;
    if (isPress(a) && (id === undefined || a.id === id)) {
      this.active = this.down.size ? { kind: 'done' } : null;
      this.finish(a, false, a.time);
    } else if (id === undefined || !this.down.size || (a.kind === 'pinch' && a.ids.includes(id))) {
      this.active = this.down.size ? { kind: 'done' } : null;
    }
  }

  /** Advances time with no pointer event (call every frame): fires the long press on a touch held still. */
  tick(time: number): void {
    const a = this.active;
    if (!isPress(a) || a.type !== 'touch' || a.moved || a.kind === 'handle' || time - a.time < LONG_PRESS_MS) return;
    this.active = { kind: 'done' };
    this.host.contextMenu(a.start.x, a.start.y);
  }

  /** Forgets every gesture without calling hooks, e.g. when a new graph is loaded. */
  reset(): void {
    this.active = null;
    this.down.clear();
    this.hover = null;
    this.overNote = false;
    this.lastTap = null;
  }

  private begin(p: PointerInput, mods: GestureOverrides): void {
    const h = this.host, v = h.viewport;
    const readOnly = h.readOnly();
    const tool: Tool = mods.link ? 'link' : mods.select ? 'select' : this.tool;
    const w = v.toWorld(p.x, p.y);
    const press: Press = { id: p.id, type: p.type, start: { x: p.x, y: p.y }, time: p.time, last: { x: p.x, y: p.y }, moved: false };
    this.pointer = w;

    if (tool === 'move' && !readOnly && h.selectedEdge() && h.linkHandleDragStart(w.x, w.y, HANDLE.hit[p.type] / v.k)) {
      this.active = { ...press, kind: 'handle' };
      return;
    }
    // Notes can't be linked or box-selected: the other tools act on what is below them
    const note = tool === 'move' ? h.pickNote(p.x, p.y) : null;
    if (note) {
      h.select(null, null, note);
      this.active = { ...press, kind: 'note', note, dragging: false };
      return;
    }
    const node = h.pickNode(p.x, p.y);
    if (node) {
      if (tool === 'link' && !readOnly) {
        h.select(node);
        this.active = { ...press, kind: 'link', node };
        return;
      }
      if (tool !== 'select') h.select(node);
      this.active = { ...press, kind: 'node', node, alone: !!mods.alone, toggle: tool === 'select', dragging: false };
      return;
    }
    if (tool === 'select') {
      this.active = { ...press, kind: 'box', from: w };
      return;
    }
    const edge = h.pickEdge(p.x, p.y);
    h.select(null, edge);
    this.active = edge && tool === 'move' && !readOnly
      ? { ...press, kind: 'segment', link: edge, dragging: false }
      : { ...press, kind: 'pan', origin: { x: v.x, y: v.y } };
  }

  /** Ends a single-pointer gesture. Drags always end normally; `drop` says whether taps, link drops and box selections apply. */
  private finish(a: PressGesture, drop: boolean, time: number): void {
    const h = this.host;
    let tap = false;
    if (a.kind === 'node') {
      if (a.dragging) h.dragEnd(a.node);
      else if (drop) {
        if (a.toggle) h.toggleSelected(a.node);
        else h.clickNode(a.node, a.start.x, a.start.y);
        tap = true;
      }
    } else if (a.kind === 'note') {
      if (a.dragging) h.noteDragEnd(a.note);
      else tap = drop;
    } else if (a.kind === 'link') {
      const target = drop && a.moved ? h.pickNode(a.last.x, a.last.y) : null;
      if (target) h.addLink(a.node, target);
    } else if (a.kind === 'handle') {
      h.linkDragEnd();
    } else if (a.kind === 'segment') {
      if (a.dragging) h.linkDragEnd();
      else tap = drop && !a.moved;
    } else if (a.kind === 'pan') {
      tap = drop && !a.moved;
    } else if (a.kind === 'box' && drop) {
      h.selectInRect(a.from, h.viewport.toWorld(a.last.x, a.last.y));
    }
    if (tap) this.tapped(a.start, time);
  }

  private tapped(at: Point, time: number): void {
    const prev = this.lastTap;
    if (prev && time - prev.time <= DOUBLE_TAP_MS && Math.hypot(at.x - prev.x, at.y - prev.y) <= DOUBLE_TAP_DISTANCE) {
      this.lastTap = null;
      this.host.doubleClick(at.x, at.y);
    } else {
      this.lastTap = { x: at.x, y: at.y, time };
    }
  }

  /** A second pointer landed: the single-pointer gesture ends (drags keep their moves) and two-finger zoom and pan begin. */
  private startPinch(): void {
    const a = this.active;
    if (isPress(a)) {
      this.active = null;
      this.finish(a, false, a.time);
    }
    const [i, j] = [...this.down.keys()];
    const p = this.down.get(i)!, q = this.down.get(j)!;
    const v = this.host.viewport;
    this.active = {
      kind: 'pinch', ids: [i, j],
      distance: Math.hypot(q.x - p.x, q.y - p.y) || 1, k: v.k,
      anchor: v.toWorld((p.x + q.x) / 2, (p.y + q.y) / 2),
    };
  }

  private updatePinch(a: Extract<Active, { kind: 'pinch' }>): void {
    const p = this.down.get(a.ids[0])!, q = this.down.get(a.ids[1])!;
    const scale = Math.hypot(q.x - p.x, q.y - p.y) / a.distance;
    this.host.viewport.place(a.anchor, (p.x + q.x) / 2, (p.y + q.y) / 2, a.k * scale);
  }
}
