import type { Point } from '../canvas/editor.js';
import type { Reach } from '../canvas/note.js';
import { isInside, type Graph } from '../core/graph.js';
import type { GraphNode } from '../core/types.js';

/** Room between a container's border and what is in it. */
const PADDING = 24;
/** Smallest container, and the size of an empty one. */
const MIN_WIDTH = 150;
const MIN_HEIGHT = 90;

export interface ContainerOptions {
  /** Whether a node is a container even when nothing is in it. */
  always(n: GraphNode): boolean;
  /** Whether it is a swimlane: lanes stand side by side without gaps and are equally tall. */
  lane(n: GraphNode): boolean;
  /** Width its text needs. */
  textWidth(n: GraphNode): number;
  /** Height of the strip with its title. */
  header(n: GraphNode): number;
  /** How far a node, with everything attached to it, reaches from its centre. */
  reach(n: GraphNode): Reach;
}

/**
 * The containers of a diagram: nodes that others are drawn inside (`GraphNode.parent`). A container has no size of its own;
 * it always fits what is in it, so `settle` has to run after anything that moves or resizes nodes.
 */
export class Containers {
  private sizes = new Map<GraphNode, { w: number; h: number }>();
  private order: GraphNode[] = [];

  constructor(private readonly graph: Graph, private readonly options: ContainerOptions) {}

  /** The container's size, or null for any other node. */
  sizeOf(n: GraphNode): { w: number; h: number } | null { return this.sizes.get(n) ?? null; }

  has(n: GraphNode): boolean { return this.sizes.has(n); }

  /** Every container, outer ones before the ones inside them. */
  get all(): readonly GraphNode[] { return this.order; }

  children(n: GraphNode | null): GraphNode[] { return this.graph.nodes.filter(c => c.parent === n); }

  /** Everything inside a container, at any depth. */
  contents(n: GraphNode): GraphNode[] {
    return this.sizes.has(n) ? this.graph.nodes.filter(c => c !== n && isInside(c, n)) : [];
  }

  /** The innermost container at a point, leaving out `except` and everything inside it. */
  at({ x, y }: Point, except: GraphNode | null = null): GraphNode | null {
    for (let i = this.order.length - 1; i >= 0; i--) {
      const c = this.order[i], { w, h } = this.sizes.get(c)!;
      if (except && isInside(c, except)) continue;
      if (Math.abs(x - c.x) <= w / 2 && Math.abs(y - c.y) <= h / 2) return c;
    }
    return null;
  }

  /** Fits every container around what is in it, from the inside out. */
  settle(): void {
    const inside = new Map<GraphNode, GraphNode[]>();
    for (const n of this.graph.nodes) {
      if (n.parent) inside.set(n.parent, [...(inside.get(n.parent) ?? []), n]);
      if (this.options.always(n) && !inside.has(n)) inside.set(n, []);
    }
    const depth = (n: GraphNode) => { let d = 0; for (let p = n.parent; p; p = p.parent) d++; return d; };
    const depths = new Map([...inside.keys()].map(n => [n, depth(n)]));
    this.order = [...inside.keys()].sort((a, b) => depths.get(a)! - depths.get(b)!);
    this.sizes = new Map(this.order.map(n => [n, { w: MIN_WIDTH, h: MIN_HEIGHT }]));
    for (const n of [...this.order].reverse()) this.fit(n, inside.get(n)!);
    this.lineUpLanes(inside);
  }

  /**
   * Makes lanes share their borders and reach equally far up and down. A border runs halfway between what is in the lanes beside
   * it; lanes that lack room, such as a new one between two others, push the ones to their right.
   */
  private lineUpLanes(inside: Map<GraphNode, GraphNode[]>): void {
    const lanes = this.order.filter(n => this.options.lane(n)).sort((a, b) => a.x - b.x);
    if (!lanes.length) return;
    const isFull = (n: GraphNode) => inside.get(n)!.length > 0;
    const full = lanes.filter(isFull);
    const width = (n: GraphNode) => this.sizes.get(n)!.w;
    const reach = (full.length ? full : lanes).map(n => [n.y - this.sizes.get(n)!.h / 2, n.y + this.sizes.get(n)!.h / 2]);
    const top = Math.min(...reach.map(r => r[0])), bottom = Math.max(...reach.map(r => r[1]));

    // Empty lanes have a width but no place of their own: they follow the lane before them, or come right before the first full one
    const first = full.length ? lanes.indexOf(full[0]) : 0;
    const left = lanes[first].x - width(lanes[first]) / 2 - lanes.slice(0, first).reduce((sum, n) => sum + width(n), 0);

    // Make room first, in whole units as saved positions are; then the borders follow from where everything is
    let end = left;
    for (const n of lanes) {
      if (isFull(n)) this.shift(n, Math.max(0, Math.ceil(end - (n.x - width(n) / 2) - 1e-6)));
      end = isFull(n) ? n.x + width(n) / 2 : end + width(n);
    }
    let edge = left;
    lanes.forEach((n, i) => {
      const start = edge, right = isFull(n) ? n.x + width(n) / 2 : start + width(n);
      const next = lanes[i + 1];
      edge = next && i >= first && isFull(next) ? (right + Math.max(right, next.x - width(next) / 2)) / 2 : right;
      this.sizes.set(n, { w: edge - start, h: bottom - top });
      n.x = (start + edge) / 2;
      n.y = (top + bottom) / 2;
    });
  }

  /** Moves a container and what is in it to the right. */
  private shift(n: GraphNode, by: number): void {
    if (!by) return;
    for (const c of [n, ...this.contents(n)]) c.x += by;
  }

  private fit(n: GraphNode, contents: GraphNode[]): void {
    const header = this.options.header(n);
    const least = Math.max(MIN_WIDTH, this.options.textWidth(n));
    if (!contents.length) { this.sizes.set(n, { w: least, h: Math.max(MIN_HEIGHT, header + PADDING * 2) }); return; }
    let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
    for (const c of contents) {
      const reach = this.options.reach(c);
      l = Math.min(l, c.x - reach.left); r = Math.max(r, c.x + reach.right);
      t = Math.min(t, c.y - reach.top); b = Math.max(b, c.y + reach.bottom);
    }
    const w = Math.max(least, r - l + PADDING * 2), h = b - t + header + PADDING * 1.5;
    this.sizes.set(n, { w, h });
    n.x = (l + r) / 2;
    n.y = b + PADDING - h / 2;
  }
}
