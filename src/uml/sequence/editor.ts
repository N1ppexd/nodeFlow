import { Editor, type KeyModifiers, type NodeShape, type Point } from '../../canvas/editor.js';
import type { DrawCommand, LinkLook } from '../../canvas/scene.js';
import { isInside } from '../../core/graph.js';
import type { GraphData, GraphLink, GraphNode } from '../../core/types.js';
import { linkNotation, SEQUENCE, UML_KINDS } from '../notation.js';
import { umlNodeColor } from '../scene.js';
import { createUmlShape } from '../shape.js';
import { FRAGMENT_HEADER, FRAGMENTS, hasGuard, isFragment, layoutSequence, messageOrder, type SequenceLayout } from './layout.js';
import { sequenceBackground, sequenceForeground } from './scene.js';

/**
 * Editor for UML sequence diagrams. Nodes are participants and links the messages between them; their order in the graph is
 * the order from left to right and from top to bottom, and all positions follow from it. Dragging therefore reorders.
 * Nodes with a kind such as `loop` or `alt` are fragments: boxes around the messages that have them as `parent`.
 */
export class SequenceEditor extends Editor {
  override readonly supportsWeights = false;
  override readonly textOptions = { nodeOrder: true };
  protected override readonly screenSizedScene: boolean = false;
  /** Sizes and texts of the participants' heads. */
  readonly head = createUmlShape(SEQUENCE, () => null, () => true, 160);
  readonly shape: NodeShape;
  /** Where everything is, from the order of the nodes and links. */
  layout: SequenceLayout;

  constructor() {
    super();
    this.graph.multi = true;
    this.defaultDirected = true;
    this.shape = {
      size: n => {
        const box = this.layout?.fragments.get(n);
        return box ? { w: box.r - box.l, h: box.b - box.t } : this.head.size(n);
      },
      hit: (n, x, y) => this.hits(n, x, y),
      // Messages end on the lifeline or its bar, which the layout has worked out
      boundary: (n, _x, _y, from) => (from ? { x: from.x, y: from.y } : this.head.boundary(n, _x, _y)),
      notesBelow: n => !isFragment(n),
    };
    this.layout = layoutSequence([], [], this.shape);
  }

  /** A participant is its head and its lifeline; a fragment its label and its border, so what is in it stays reachable. */
  private hits(n: GraphNode, x: number, y: number): boolean {
    const box = this.layout.fragments.get(n);
    if (box) {
      if (x < box.l - 4 || x > box.r + 4 || y < box.t - 4 || y > box.b + 4) return false;
      if (y < box.t + FRAGMENT_HEADER && x < box.l + 90) return true;
      return n.kind === 'else' ? y < box.t + 4 : x < box.l + 4 || x > box.r - 4 || y < box.t + 4 || y > box.b - 4;
    }
    if (isFragment(n)) return false;
    return this.head.hit(n, x, y) || (Math.abs(x - n.x) <= 8 && y > 0 && y <= this.layout.bottom);
  }

  // ---- Positions follow from the order: work them out again after every change ----

  private measure(): void {
    this.layout = layoutSequence(this.graph.nodes, this.graph.links, this.shape);
  }

  /** Puts the messages of each fragment next to each other, and drops fragments that no message is in and links that join one. */
  private tidy(): void {
    const { graph } = this;
    for (const n of graph.nodes) if (n.parent && !(isFragment(n) && isFragment(n.parent))) n.parent = null;
    for (const l of graph.links) {
      if (l.parent && !isFragment(l.parent)) l.parent = undefined;
      l.directed = true;
    }
    graph.links.filter(l => isFragment(l.s) || isFragment(l.t)).forEach(l => graph.removeLink(l));
    graph.links = messageOrder(graph.links);
    const used = (n: GraphNode) => graph.links.some(l => l.parent && isInside(l.parent, n));
    const empty = graph.nodes.filter(n => isFragment(n) && !used(n));
    empty.forEach(n => graph.removeNode(n));
    if (empty.some(n => this.selectedNodes().includes(n) || this.selectedNote?.owner === n)) this.select(null);
  }

  protected override afterEdit(): void {
    this.tidy();
    this.measure();
  }

  protected override commit(kind: 'edit' | 'layout'): void {
    this.measure();
    super.commit(kind);
  }

  protected override restoreData(data: GraphData): void {
    super.restoreData(data);
    this.measure();
  }

  /** Positions in the data are ignored, and so are weights. */
  override loadGraph(data: GraphData): void {
    super.loadGraph({
      nodes: data.nodes.map(({ weight, x, y, pinned, ...n }) => n),
      links: data.links.map(({ weight, waypoints, ...l }) => ({ ...l, directed: true })),
    });
  }

  protected override loaded(): void {
    this.tidy();
    this.measure();
    this.fitView();
  }

  protected override extent(): { l: number; r: number; t: number; b: number } | null {
    const nodes = super.extent();
    return nodes && { ...nodes, b: Math.max(nodes.b, this.layout.bottom) };
  }

  /** Sets how wide the participants' heads grow before their titles wrap. */
  setMaxWidth(width: number): void {
    this.head.maxWidth = width;
    this.measure();
  }

  // ---- Reordering: a participant or message moves along with the pointer, one place at a time ----

  /** Repeats a step in one direction while it brings what is moved closer to the pointer. */
  private approach(distance: () => number, step: (dir: -1 | 1) => (() => void) | null): boolean {
    let moved = false;
    for (const dir of [-1, 1] as const) {
      for (;;) {
        const before = distance();
        const undo = step(dir);
        if (!undo) break;
        this.measure();
        if (distance() < before - 1e-6) { moved = true; continue; }
        undo();
        this.measure();
        break;
      }
    }
    return moved;
  }

  private grab = 0;
  private reordered = false;

  protected override dragStart(node: GraphNode, alone = false, at: Point = node): void {
    super.dragStart(node, alone);
    this.grab = node.x - at.x;
    this.reordered = false;
  }

  protected override dragTo(node: GraphNode, x: number): void {
    if (isFragment(node)) return;
    const { graph } = this, to = x + this.grab;
    const moved = this.approach(() => Math.abs(node.x - to), dir => {
      const row = this.layout.participants, next = row[row.indexOf(node) + dir];
      if (!next) return null;
      const i = graph.nodes.indexOf(node), j = graph.nodes.indexOf(next);
      const swap = () => { [graph.nodes[i], graph.nodes[j]] = [graph.nodes[j], graph.nodes[i]]; };
      swap();
      return swap;
    });
    this.reordered ||= moved;
  }

  protected override dragEnd(node: GraphNode): void {
    super.dragEnd(node);
    if (this.reordered) this.commit('layout');
  }

  private message: { link: GraphLink; grab: number } | null = null;

  protected override linkDragStart(link: GraphLink, _x: number, y: number): boolean {
    const line = this.layout.messages.get(link);
    if (!line) return false;
    this.message = { link, grab: line[0].y - y };
    this.reordered = false;
    return true;
  }

  protected override linkDragTo(_x: number, y: number): void {
    const { link, grab } = this.message!;
    const moved = this.approach(() => Math.abs(this.layout.messages.get(link)![0].y - y - grab), dir => this.stepMessage(link, dir));
    this.reordered ||= moved;
  }

  protected override linkDragEnd(): void {
    this.message = null;
    if (!this.reordered) return;
    this.batch(() => { this.emitSelection(); this.commit('edit'); });
  }

  /** Moves a message past its neighbour, or in or out of a fragment that begins or ends there. Returns how to take that back. */
  private stepMessage(link: GraphLink, dir: -1 | 1): (() => void) | null {
    const { graph } = this, { links } = graph, parent = link.parent;
    const i = links.indexOf(link), next = links[i + dir];
    const within = (l: GraphLink | undefined, fragment: GraphNode) => !!l?.parent && isInside(l.parent, fragment);
    const back = () => { graph.links = links; link.parent = parent; };
    if (parent && !within(next, parent)) {
      // At the edge of its fragment: leave it, unless that would leave the fragment empty
      if (!within(links[i - dir], parent)) return null;
      link.parent = parent.parent ?? undefined;
      return back;
    }
    if (!next) return null;
    let entered = next.parent ?? null;
    while (entered && entered.parent !== (parent ?? null)) entered = entered.parent;
    if (entered && next.parent !== parent) {
      link.parent = entered;
      return back;
    }
    graph.links = [...links];
    [graph.links[i], graph.links[i + dir]] = [next, link];
    return back;
  }

  // ---- Editing ----

  /** Messages always have a direction; `reverseSelectedEdge` changes it. */
  override toggleDirected(): void {}

  /** Adds a participant between the ones to the left and right of the position. */
  override addNode(pos: Point): void {
    if (this.readOnly) return;
    const node = this.graph.addNode(pos), { nodes } = this.graph;
    const after = this.layout.participants.find(n => n.x > pos.x);
    if (after) {
      nodes.pop();
      nodes.splice(nodes.indexOf(after), 0, node);
    }
    this.commit('edit');
  }

  /** Adds a message at the height of the pointer when it was drawn there, inside the fragment at that height, otherwise at the end. */
  override addLink(a: GraphNode, b: GraphNode): void {
    if (this.readOnly || isFragment(a) || isFragment(b)) return;
    const { graph } = this, y = this.linking || this.mouse.y > 0 ? this.mouse.y : Infinity;
    const link = graph.addLink(a, b, true)!;
    const at = (l: GraphLink) => this.layout.messages.get(l)?.[0].y ?? Infinity;
    const others = graph.links.filter(l => l !== link);
    const before = others.findIndex(l => at(l) > y);
    if (before >= 0) graph.links = [...others.slice(0, before), link, ...others.slice(before)];
    const x = (a.x + b.x) / 2;
    const around = [...this.layout.fragments].filter(([, f]) => y > f.t && y < f.b && x > f.l && x < f.r).map(([n]) => n);
    link.parent = around.find(n => !around.some(o => o !== n && isInside(o, n)));
    this.commit('edit');
  }

  /**
   * Draws a fragment (`alt`, `opt`, `loop` or `par`) around the selected message; more messages can be dragged into it.
   * `else` starts another branch of the fragment the message is in, from that message on.
   */
  addFragment(kind = 'alt', label = ''): void {
    const link = this.selectedEdge, { graph } = this;
    if (this.readOnly || !link || !FRAGMENTS.includes(kind)) return;
    const outer = link.parent ?? null;
    if (kind === 'else' && !outer) return;
    const fragment = graph.addNode({ x: 0, y: 0 });
    fragment.kind = kind;
    fragment.label = label || String(fragment.id);
    if (kind === 'else') {
      fragment.parent = outer!.kind === 'else' ? outer!.parent : outer;
      const from = graph.links.indexOf(link);
      for (const n of graph.nodes) if (n !== fragment && n.parent === outer && this.firstMessage(n) >= from) n.parent = fragment;
      graph.links.forEach((l, i) => { if (i >= from && l.parent === outer) l.parent = fragment; });
    } else {
      fragment.parent = outer;
      link.parent = fragment;
    }
    this.commit('edit');
  }

  private firstMessage(fragment: GraphNode): number {
    return this.graph.links.findIndex(l => l.parent && isInside(l.parent, fragment));
  }

  /** Steps the selected message through call, async and reply, a participant through box and actor, a fragment through alt, opt, loop and par. */
  cycleKind(): void {
    const target = this.selected ?? this.selectedEdge;
    if (!target) return;
    const { nodes, links } = UML_KINDS.sequence;
    const kinds = !this.selected ? ['', ...links] : isFragment(this.selected) ? FRAGMENTS.filter(k => k !== 'else') : ['', ...nodes.filter(k => !FRAGMENTS.includes(k))];
    if (this.selected?.kind === 'else') return;
    const next = kinds[(kinds.indexOf(target.kind ?? '') + 1) % kinds.length] || null;
    if (this.selected) this.updateNode(this.selected.id, { kind: next });
    else this.updateSelectedEdge({ kind: next });
  }

  /** Renames a participant or sets a fragment's condition; asks via promptText when no label is given. */
  override renameSelected(label?: string): void {
    const n = this.selected;
    if (this.readOnly || !n || !isFragment(n)) return super.renameSelected(label);
    const next = label ?? this.promptText('Condition:', hasGuard(n) ? n.label : '');
    if (next !== null) this.updateNode(n.id, { label: next || String(n.id) });
  }

  protected override nodeDoubleClick(node: GraphNode): void {
    this.select(node);
    this.renameSelected();
  }

  protected override doubleClick(sx: number, sy: number): void {
    if (this.readOnly) return;
    const edge = this.pickNote(sx, sy) || this.pickNode(sx, sy) ? null : this.pickEdge(sx, sy);
    if (edge) {
      this.select(null, edge);
      this.labelSelectedEdge();
    } else super.doubleClick(sx, sy);
  }

  override keyDown(key: string, mods: KeyModifiers = {}): boolean {
    if (mods.ctrl) return super.keyDown(key, mods);
    switch (key.toLowerCase()) {
      case 'k': this.cycleKind(); return true;
      case 'l': this.labelSelectedEdge(); return true;
      case 'f': this.addFragment(); return true;
      default: return super.keyDown(key, mods);
    }
  }

  // ---- Drawing and picking ----

  override linkPoints(l: GraphLink): Point[] {
    return this.layout.messages.get(l) ?? [l.s, l.t];
  }

  /** Participants lie above fragments, and inner fragments above the ones around them. */
  override pickNode(sx: number, sy: number): GraphNode | null {
    const { x, y } = this.viewport.toWorld(sx, sy);
    const fragments = [...this.layout.fragments.keys()].reverse();
    return [...this.layout.participants, ...fragments].find(n => this.hits(n, x, y)) ?? null;
  }

  protected override colorOf(n: GraphNode): string { return umlNodeColor(n, this.theme); }

  protected override sceneLinkLook(l: GraphLink): LinkLook { return { color: this.theme.linkDirected, ...linkNotation(SEQUENCE, l) }; }

  /** Drawn above the lines by `sceneNodes`. */
  protected override sceneLinkText(): string { return ''; }

  protected override sceneFocus(): GraphNode | null {
    const focus = super.sceneFocus();
    return focus && isFragment(focus) ? null : focus;
  }

  protected override sceneUnder(out: DrawCommand[]): void { sequenceBackground(out, this); }

  protected override sceneNodes(out: DrawCommand[], focus: GraphNode | null, near: Set<GraphNode>): void {
    sequenceForeground(out, this, focus, near);
  }
}
