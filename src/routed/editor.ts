import { Editor, type KeyModifiers, type Point } from '../canvas/editor.js';
import { HANDLE } from '../canvas/gesture.js';
import { sizeWithNotes } from '../canvas/note.js';
import type { DrawCommand } from '../canvas/scene.js';
import type { GraphData, GraphLink, GraphNode } from '../core/types.js';
import { layeredLayout, type FlowDirection, type LayoutOptions } from './layout.js';
import { LinkRouter, type RouteOptions } from './router.js';

/**
 * Editor for diagrams whose nodes stay where they are put: dragged nodes snap to a grid, links follow orthogonal routes
 * that can be adjusted by hand, and nodes without positions are arranged in layers. Flowcharts and UML diagrams build on it.
 */
export abstract class RoutedEditor extends Editor {
  override readonly supportsWeights = false;
  /** Dragged nodes snap to this grid size in world units; 0 turns snapping off. */
  grid = 10;
  protected override readonly screenSizedScene: boolean = false;
  private linkRouter: LinkRouter | null = null;

  constructor() {
    super();
    this.defaultDirected = true;
  }

  /** How this diagram's links are routed; read once, when the first link is. */
  protected routeOptions(): RouteOptions { return {}; }

  // Created on first use: a subclass's `shape` isn't set yet while this constructor runs
  protected get router(): LinkRouter {
    return this.linkRouter ??= new LinkRouter(this.graph, this.shape, this.routeOptions());
  }

  /** A graph with any unpositioned node is arranged automatically. Weights belong to node graphs and are dropped. */
  override loadGraph(data: GraphData): void {
    super.loadGraph({
      nodes: data.nodes.map(({ weight, ...n }) => n),
      links: data.links.map(({ weight, ...l }) => l),
    });
  }

  protected override loaded(data: GraphData): void {
    if (data.nodes.some(n => n.x == null || n.y == null)) this.arrange();
  }

  /** Arranges all nodes in layers following link direction (source -> target). */
  autoLayout(direction?: FlowDirection): void {
    this.arrange(direction);
    this.commit('layout');
  }

  private arrange(direction?: FlowDirection): void {
    // Manual bends belong to the old node positions, so let layout recalculate all routes.
    this.graph.links.forEach(l => { l.waypoints = undefined; });
    this.placeNodes(direction);
    this.fitView();
  }

  /** Sets the position of every node; `direction` is what the caller asked for, if anything. */
  protected placeNodes(direction: FlowDirection = 'TB', options: LayoutOptions = {}): void {
    layeredLayout(this.graph, n => sizeWithNotes(n, this.shape), { ...options, direction });
  }

  /** Automatic links follow orthogonal routes around nodes; manually adjusted links keep their bends. */
  override linkPoints(l: GraphLink): Point[] {
    return this.router.points(l);
  }

  /** The nodes that move along when `node` is dragged. */
  protected carriedBy(_node: GraphNode): GraphNode[] { return []; }
  private carried: GraphNode[] = [];

  protected override dragStart(node: GraphNode, alone = false): void {
    super.dragStart(node, alone);
    this.carried = this.carriedBy(node);
    // Reconnect from the drag-start route, not from bends produced by earlier pointer moves.
    this.router.beginNodeDrag([node, ...this.carried]);
  }

  protected override dragEnd(node: GraphNode): void {
    this.router.endNodeDrag();
    this.carried = [];
    super.dragEnd(node);
  }

  /** Where a node dragged to (x, y) goes: the nearest grid point. */
  protected snap(_node: GraphNode, x: number, y: number): Point {
    const g = this.grid;
    return g ? { x: Math.round(x / g) * g, y: Math.round(y / g) * g } : { x, y };
  }

  protected override dragTo(node: GraphNode, x: number, y: number): void {
    const to = this.snap(node, x, y);
    const dx = to.x - node.x, dy = to.y - node.y;
    if (!dx && !dy) return;
    super.dragTo(node, to.x, to.y);
    for (const n of this.carried) { n.x += dx; n.y += dy; }
    this.router.moveNodes();
  }

  /** Hit test for the selected link's attachment handles. */
  protected override linkHandleDragStart(x: number, y: number, tolerance: number): boolean {
    const link = this.selectedEdge;
    if (!link || !this.router.adjustable(link)) return false;
    for (const source of [true, false]) {
      const handle = this.router.endpointHandle(link, source);
      if (Math.hypot(x - handle.x, y - handle.y) <= tolerance) {
        this.router.beginEndpointDrag(link, source);
        return true;
      }
    }
    return false;
  }

  /** Begins moving the nearest eligible orthogonal segment of a link. */
  protected override linkDragStart(link: GraphLink, x: number, y: number): boolean {
    return this.router.beginSegmentDrag(link, x, y);
  }

  /** Moves the active segment perpendicularly and stores the resulting bends as waypoints. */
  protected override linkDragTo(x: number, y: number): void {
    this.router.moveLinkDrag(x, y);
  }

  /** Finishes a link drag and commits a layout change only if its route changed. */
  protected override linkDragEnd(): void {
    if (this.router.endLinkDrag()) {
      this.emitSelection();
      this.commit('layout');
    }
  }

  /** Recalculates the selected link using automatic routing. */
  resetSelectedRoute(): void {
    const link = this.selectedEdge;
    if (this.readOnly || !link) return;
    if (!this.router.reset(link)) return;
    this.emitSelection();
    this.commit('layout');
  }

  protected override sceneLinkText(l: GraphLink): string {
    return l.label ?? '';
  }

  /** The selected link's endpoint handles, where gestures grab them; hidden while read-only. */
  protected override sceneOverlay(out: DrawCommand[]): void {
    const link = this.selectedEdge;
    if (!link || this.readOnly || !this.router.adjustable(link)) return;
    const k = this.viewport.k, index = this.graph.links.indexOf(link);
    for (const source of [true, false]) {
      const { x, y } = this.router.endpointHandle(link, source);
      out.push({ type: 'circle', role: 'handle', link: index, fill: this.theme.handle, stroke: this.theme.selected, lineWidth: 2 / k, x, y, r: HANDLE.radius / k });
    }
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
    if (key === 'u' || key === 'U') { this.resetSelectedRoute(); return true; }
    if (key === 'l' || key === 'L') { this.labelSelectedEdge(); return true; }
    return super.keyDown(key, mods);
  }
}
