import type { KeyModifiers, Point } from '../canvas/editor.js';
import { reachOf, type Reach } from '../canvas/note.js';
import type { DrawCommand, LinkLook } from '../canvas/scene.js';
import { isInside } from '../core/graph.js';
import { measureText } from '../core/text.js';
import type { GraphData, GraphLink, GraphNode, GraphNote, NodeId } from '../core/types.js';
import { RoutedEditor } from '../routed/editor.js';
import { layeredLayout, type FlowDirection } from '../routed/layout.js';
import type { RouteOptions } from '../routed/router.js';
import { Containers } from './containers.js';
import { linkNotation, nodeNotation, NOTATIONS, type UmlGraphType, type UmlNotation } from './notation.js';
import { linkText, umlContainers, umlLinkTexts, umlNodeColor, umlNodes } from './scene.js';
import { containerHeader, containerTextWidth, createUmlShape } from './shape.js';
import { spreadRoutes } from './spread.js';

/** Editor for UML class, use case, state and activity diagrams: nodes in their notation, containers around them, and routed links with typed ends. */
export class UmlEditor extends RoutedEditor {
  readonly notation: UmlNotation;
  readonly shape: ReturnType<typeof createUmlShape>;
  /** The nodes drawn around others, always fitted to what is in them. */
  readonly containers: Containers;

  constructor(readonly type: UmlGraphType) {
    super();
    this.notation = NOTATIONS[type];
    this.containers = new Containers(this.graph, {
      always: n => ['container', 'lane'].includes(nodeNotation(this.notation, n).form),
      lane: n => this.isLane(n),
      textWidth: containerTextWidth,
      header: containerHeader,
      reach: n => this.reach(n),
    });
    // Links of a diagram that runs left to right would pass under notes beside the nodes
    this.shape = createUmlShape(this.notation, n => this.containers.sizeOf(n), () => this.flow === 'LR');
    this.defaultDirected = this.notation.directed;
    // Two classes can be related in several ways, and a state can lead back to itself
    this.graph.multi = true;
  }

  /** Lanes divide the whole diagram; one inside another node is an ordinary container. */
  private isLane(n: GraphNode): boolean { return !n.parent && nodeNotation(this.notation, n).form === 'lane'; }

  protected override routeOptions(): RouteOptions {
    return {
      pad: 24,
      // The branches of a diamond leave through any corner
      flow: (n, source) => (source && this.isDiamond(n) ? undefined : this.flow === 'TB' ? 'y' : 'x'),
      sideShare: n => (this.isDiamond(n) ? .3 : 1),
      // A link crosses the border of a container that one of its ends is in, and goes around the others
      obstacles: (l, nodes) => {
        const around = (n: GraphNode) => this.containers.has(n) && !this.isLane(n) && n !== l.s && n !== l.t && !isInside(l.s, n) && !isInside(l.t, n);
        return nodes.filter(n => {
          if (n === l.s || n === l.t) return true;
          for (let p = n.parent; p; p = p.parent) if (around(p)) return false; // covered by its container
          return around(n) || !this.containers.has(n);
        });
      },
      // Marks too small for several arrows side by side have their links join as well
      share: l => (linkNotation(this.notation, l).joined ? l.kind! : this.shape.size(l.t).w < 30 ? '' : null),
      spread: spreadRoutes,
    };
  }

  private isDiamond(n: GraphNode): boolean {
    const { form } = nodeNotation(this.notation, n);
    return form === 'diamond' || form === 'merge';
  }

  /** How far a node reaches from its centre with its notes, and with its links to itself and their labels. */
  private reach(n: GraphNode): Reach {
    const reach = reachOf(n, this.shape);
    const loops = this.graph.links.filter(l => l.s === n && l.t === n);
    if (loops.length) {
      const { w, h } = this.shape.size(n), out = 26 + (loops.length - 1) * 16;
      const labels = Math.max(...loops.map(l => measureText(linkText(this, l), 12)));
      reach.right = Math.max(reach.right, w / 2 + out + 4 + labels);
      reach.top = Math.max(reach.top, h / 2 + out + 12);
    }
    return reach;
  }

  /** Size of the box centred on a node that holds everything it reaches to. */
  private roomFor(n: GraphNode): { w: number; h: number } {
    const r = this.reach(n);
    return { w: 2 * Math.max(r.left, r.right), h: 2 * Math.max(r.top, r.bottom) };
  }

  /** Sets how wide nodes grow before their text wraps. Doesn't move nodes; routes and containers follow the new sizes. */
  setMaxWidth(width: number): void {
    this.shape.maxWidth = width;
    this.containers.settle();
  }

  // ---- Keeping containers fitted: before anything is reported, recorded or drawn ----

  protected override commit(kind: 'edit' | 'layout'): void {
    this.containers.settle();
    super.commit(kind);
  }

  protected override loaded(data: GraphData): void {
    this.containers.settle();
    this.flow = this.flowOf(this.graph.links);
    this.containers.settle(); // notes may have gone below their nodes
    super.loaded(data);
  }

  protected override snapshot(): GraphData {
    const data = super.snapshot();
    this.flows.set(data, this.flow);
    return data;
  }

  protected override restoreData(data: GraphData): void {
    super.restoreData(data);
    this.flow = this.flows.get(data) ?? this.flow;
    this.containers.settle();
  }

  protected override noteDragTo(note: GraphNote, x: number, y: number): void {
    super.noteDragTo(note, x, y);
    this.containers.settle();
  }

  // ---- Layout ----

  /** The way the diagram runs, which decides the sides links prefer: as arranged last, or as loaded nodes lie. */
  private flow: FlowDirection = 'TB';
  /** The direction at each step of the history. */
  private readonly flows = new WeakMap<GraphData, FlowDirection>();

  private flowOf(links: GraphLink[]): FlowDirection {
    let across = 0;
    for (const { s, t } of links) {
      const a = this.shape.size(s), b = this.shape.size(t);
      const beside = Math.abs(s.x - t.x) > (a.w + b.w) / 2, below = Math.abs(s.y - t.y) > (a.h + b.h) / 2;
      if (beside !== below) across += beside ? 1 : -1;
    }
    return across > 0 ? 'LR' : across < 0 ? 'TB' : this.notation.direction;
  }

  /** Lays out what is in each container first, then the containers and nodes around them as blocks. */
  protected override placeNodes(direction: FlowDirection = this.notation.direction): void {
    const { layerGap, nodeGap } = this.notation;
    const lanes = this.graph.nodes.filter(n => this.isLane(n));
    // Lanes are columns, so the flow runs down them
    this.flow = lanes.length ? 'TB' : direction;
    const inLane = new Map(lanes.flatMap(lane => this.containers.children(lane).map(n => [n, lane])));
    const place = (parent: GraphNode | null) => {
      const level = parent ? this.containers.children(parent)
        : [...this.containers.children(null).filter(n => !this.isLane(n)), ...inLane.keys()];
      for (const n of level) if (this.containers.has(n)) place(n);
      this.containers.settle();
      const before = new Map(level.map(n => [n, { x: n.x, y: n.y }]));
      /** The node on this level that a link's end is, or is in. */
      const lift = (n: GraphNode | null) => { while (n && !here.has(n)) n = n.parent; return n; };
      const here = new Set(level);
      const links = this.graph.links.flatMap(l => {
        const s = lift(l.s), t = lift(l.t);
        // Actors stand beside the use cases, also the ones that specialise other actors
        return s && t && s !== t && !(s.kind === 'actor' && t.kind === 'actor') ? [{ ...l, s, t }] : [];
      });
      layeredLayout({ nodes: level, links }, n => this.roomFor(n), {
        direction: this.flow, layerGap, nodeGap, align: true, reversed: l => !!linkNotation(this.notation, l).reversed,
      });
      if (!parent && lanes.length) this.sortIntoLanes(level, lanes, inLane);
      for (const n of level) {
        const from = before.get(n)!;
        for (const inside of this.containers.contents(n)) { inside.x += n.x - from.x; inside.y += n.y - from.y; }
      }
    };
    place(null);
    // Whole units, as saved positions are: containers then fit the same after loading and undo
    for (const n of this.graph.nodes) { n.x = Math.round(n.x); n.y = Math.round(n.y); }
    this.containers.settle();
  }

  /** Moves nodes that are arranged in rows sideways into the column of their lane; nodes outside the lanes go to the right of them. */
  private sortIntoLanes(level: GraphNode[], lanes: GraphNode[], inLane: Map<GraphNode, GraphNode>): void {
    const { nodeGap } = this.notation, margin = 24;
    const width = (n: GraphNode) => this.roomFor(n).w;
    let left = 0;
    for (const lane of [...lanes, undefined]) {
      const rows = new Map<number, GraphNode[]>();
      for (const n of level) if (inLane.get(n) === lane) rows.set(n.y, [...(rows.get(n.y) ?? []), n]);
      if (!lane && !rows.size) break;
      const length = (row: GraphNode[]) => row.reduce((sum, n) => sum + width(n), 0) + nodeGap * (row.length - 1);
      const w = Math.max(lane ? 150 : 0, lane ? containerTextWidth(lane) : 0, ...[...rows.values()].map(row => length(row) + margin * 2));
      for (const row of rows.values()) {
        let x = left + (w - length(row)) / 2;
        for (const n of row.sort((a, b) => a.x - b.x)) { n.x = x + width(n) / 2; x += width(n) + nodeGap; }
      }
      if (lane) { lane.x = left + w / 2; lane.y = 0; }
      left += w;
    }
  }

  // ---- Dragging: containers carry what is in them, and a node belongs to the container it is dropped in ----

  private grab: Point = { x: 0, y: 0 };
  private dragged: { node: GraphNode; from: Point; staysIn: boolean } | null = null;

  protected override carriedBy(node: GraphNode): GraphNode[] {
    return this.containers.contents(node);
  }

  protected override dragStart(node: GraphNode, alone = false, at: Point = node): void {
    super.dragStart(node, alone);
    // Nodes can be large, so they keep their place under the pointer instead of centring on it
    this.grab = { x: node.x - at.x, y: node.y - at.y };
    this.dragged = { node, from: { x: node.x, y: node.y }, staysIn: alone || this.readOnly };
  }

  protected override dragTo(node: GraphNode, x: number, y: number): void {
    super.dragTo(node, x + this.grab.x, y + this.grab.y);
    // Containers keep their size while a node is dragged, so it can leave; one that stays stretches its container.
    // Lanes wait for the drop, as they push each other aside
    if (this.dragged?.staysIn && !this.graph.nodes.some(n => this.isLane(n))) this.containers.settle();
  }

  /** A container's centre depends on its size, so it moves in whole grid steps to keep its contents on the grid. */
  protected override snap(node: GraphNode, x: number, y: number): Point {
    if (!this.containers.has(node) || !this.grid) return super.snap(node, x, y);
    const step = (from: number, to: number) => from + Math.round((to - from) / this.grid) * this.grid;
    return { x: step(node.x, x), y: step(node.y, y) };
  }

  /** The container the node being dragged would end up in if dropped now, when that is another one than it is in. */
  get dropTarget(): GraphNode | null {
    if (!this.dragged || this.dragged.staysIn) return null;
    const { node } = this.dragged;
    const target = this.containers.at(node, node);
    return target === node.parent ? null : target;
  }

  protected override dragEnd(node: GraphNode): void {
    const drag = this.dragged;
    const moved = drag && (node.x !== drag.from.x || node.y !== drag.from.y);
    const parent = moved && !drag.staysIn ? this.containers.at(node, node) : node.parent;
    this.dragged = null;
    this.batch(() => {
      if (this.graph.setParent(node, parent)) this.commit('edit');
      super.dragEnd(node);
    });
  }

  // ---- Editing ----

  /** Adds a node, linked to the selected node if there is one, inside the container at that position. */
  override addNode(pos: Point): void {
    if (this.readOnly) return;
    const node = this.graph.addNode(pos, this.selected && !this.containers.has(this.selected) ? this.selected : null, this.defaultDirected);
    this.graph.setParent(node, this.containers.at(pos));
    this.commit('edit');
  }

  /** Steps the selected node, or else the selected link, through the kinds this type of diagram knows. */
  cycleKind(): void {
    const target = this.selected ?? this.selectedEdge;
    if (!target) return;
    const kinds = Object.keys(this.selected ? this.notation.nodes : this.notation.links);
    const next = kinds[(kinds.indexOf(target.kind ?? '') + 1) % kinds.length] || null;
    if (this.selected) this.updateNode(this.selected.id, { kind: next });
    else this.updateSelectedEdge({ kind: next });
  }

  /** Turns the arrow on the selected link on or off, unless its kind always has one there. */
  override toggleDirected(): void {
    const l = this.selectedEdge;
    if (l && !linkNotation(this.notation, { kind: l.kind, directed: false }).target) super.toggleDirected();
  }

  /** Adds a line below the selected node's title (an attribute, operation, enum value or state action); asks via promptText when no text is given. */
  addMember(text?: string): void {
    const n = this.selected;
    if (this.readOnly || !n) return;
    const line = (text ?? this.promptText('Member, e.g. +name: string or +save(): void', ''))?.trim();
    if (line) this.updateNode(n.id, { members: [...n.members, line] });
  }

  /** Changes one of a node's member lines; asks via promptText when no text is given. An empty text removes the line. */
  editMember(node: NodeId, index: number, text?: string): void {
    const n = this.graph.nodes.find(n => n.id === node);
    if (this.readOnly || n?.members[index] === undefined) return;
    const line = text ?? this.promptText('Member (empty removes it):', n.members[index]);
    if (line === null) return;
    this.updateNode(node, { members: n.members.flatMap((m, i) => (i !== index ? [m] : line.trim() ? [line.trim()] : [])) });
  }

  protected override doubleClick(sx: number, sy: number): void {
    const node = this.pickNote(sx, sy) ? null : this.pickNode(sx, sy);
    const at = this.viewport.toWorld(sx, sy);
    const member = node && this.shape.memberAt(node, at.x, at.y);
    if (node && member !== null) this.editMember(node.id, member);
    else super.doubleClick(sx, sy);
  }

  override keyDown(key: string, mods: KeyModifiers = {}): boolean {
    if (mods.ctrl) return super.keyDown(key, mods);
    if (key === 'k' || key === 'K') { this.cycleKind(); return true; }
    if (key === 'm' || key === 'M') { this.addMember(); return true; }
    return super.keyDown(key, mods);
  }

  // ---- Picking: containers lie below what is in them ----

  override pickNode(sx: number, sy: number): GraphNode | null {
    const w = this.viewport.toWorld(sx, sy);
    const { nodes } = this.graph;
    for (let i = nodes.length - 1; i >= 0; i--) {
      if (!this.containers.has(nodes[i]) && this.shape.hit(nodes[i], w.x, w.y)) return nodes[i];
    }
    return [...this.containers.all].reverse().find(n => this.shape.hit(n, w.x, w.y)) ?? null;
  }

  /** Selects the nodes whose centre lies inside the rectangle; containers only when they lie inside it completely. */
  override selectInRect(a: Point, b: Point, additive = false): void {
    super.selectInRect(a, b, additive);
    const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x, b.x)], [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
    const outside = this.selectedNodes().filter(n => {
      const size = this.containers.sizeOf(n);
      return size && (n.x - size.w / 2 < x0 || n.x + size.w / 2 > x1 || n.y - size.h / 2 < y0 || n.y + size.h / 2 > y1);
    });
    if (outside.length) this.selectNodes(this.selectedNodes().filter(n => !outside.includes(n)));
  }

  // ---- Links: routed, or straight lines in notations that draw them so (those have no route to adjust) ----

  override linkPoints(l: GraphLink): Point[] {
    return this.notation.straight && l.s !== l.t ? this.straightPoints(l) : super.linkPoints(l);
  }

  protected override linkHandleDragStart(x: number, y: number, tolerance: number): boolean {
    return !this.notation.straight && super.linkHandleDragStart(x, y, tolerance);
  }

  protected override linkDragStart(link: GraphLink, x: number, y: number): boolean {
    return !this.notation.straight && super.linkDragStart(link, x, y);
  }

  protected override sceneOverlay(out: DrawCommand[]): void {
    if (!this.notation.straight) super.sceneOverlay(out);
  }

  // ---- Drawing ----

  protected override colorOf(n: GraphNode): string { return umlNodeColor(n, this.theme); }

  protected override sceneLinkLook(l: GraphLink): LinkLook { return { color: this.theme.linkDirected, ...linkNotation(this.notation, l) }; }

  /** Drawn after all links by `sceneNodes`, so no line runs through them. */
  protected override sceneLinkText(): string { return ''; }

  /** A container doesn't dim what is around it. */
  protected override sceneFocus(): GraphNode | null {
    const focus = super.sceneFocus();
    return focus && this.containers.has(focus) ? null : focus;
  }

  protected override sceneUnder(out: DrawCommand[]): void {
    umlContainers(out, this);
  }

  protected override sceneNodes(out: DrawCommand[], focus: GraphNode | null, near: Set<GraphNode>): void {
    umlLinkTexts(out, this);
    umlNodes(out, this, focus, near);
  }
}
