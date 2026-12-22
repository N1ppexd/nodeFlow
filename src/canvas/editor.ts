import { escapeLines, unescapeLines, type TextOptions } from '../core/format.js';
import { attachedNote, Graph, memberLines, nodeToData, noteOffset, noteToData, validWeight } from '../core/graph.js';
import type {
  AttachedNote, ContextMenuInfo, GraphData, GraphLink, GraphNode, GraphNote, NodeData, NodeId, NoteData, Selection,
} from '../core/types.js';
import { Viewport } from '../core/viewport.js';
import { Gesture, type Cursor, type GestureOverrides, type PointerInput, type Tool } from './gesture.js';
import { noteBox, noteHit, reachOf } from './note.js';
import { buildScene, type DrawCommand, type LinkLook, type Scene } from './scene.js';
import { DARK_THEME, type Theme } from './theme.js';

export type { Cursor, GestureOverrides, PointerInput, PointerType, Tool } from './gesture.js';

export interface Point { x: number; y: number }

/** How links are drawn. Selected and hovered-node links keep their highlight colours. */
export interface LinkStyle {
  /** CSS colour. Omitted = translucent white (a bit stronger for arrows). */
  color?: string;
  /** Line width in world units. Default 1. */
  width?: number;
  /** Draw links dashed. Default false. */
  dashed?: boolean;
}

/** Geometry of a node: used for hit-testing, fitting the view and finding where links meet it. */
export interface NodeShape {
  size(n: GraphNode): { w: number; h: number };
  hit(n: GraphNode, x: number, y: number): boolean;
  /** Point on the node's border in the direction of (tx, ty), seen from the centre, or from `from` for shapes that links meet off-centre. */
  boundary(n: GraphNode, tx: number, ty: number, from?: Point): { x: number; y: number };
  /** Puts notes without an offset below the node instead of to its right, e.g. where links leave to the right. */
  notesBelow?(n: GraphNode): boolean;
}

/**
 * What a commit changed: `edit` = graph structure or metadata (nodes, links, labels, kinds, data, weights, direction, notes, root);
 * `layout` = only positions (of nodes or notes), link routes (waypoints) or pins.
 */
export type CommitKind = 'edit' | 'layout';

/** One user action or library call, reported once however many modifications it made. */
export interface ChangeEvent {
  data: GraphData;
  kind: CommitKind;
}

/** One undo or redo step: the graph to restore and the kind of commit it reverts. */
interface HistoryEntry {
  data: GraphData;
  kind: CommitKind;
}

/** Modifier keys held with a key press. */
export interface KeyModifiers {
  /** Ctrl, or Cmd on a Mac. */
  ctrl?: boolean;
  shift?: boolean;
}

export interface EditorEvents {
  /**
   * One commit: emitted once per action, never while the pointer moves (a drag commits when it ends).
   * Not emitted by loadGraph or by physics movement.
   */
  change: ChangeEvent;
  selection: Selection;
  /** A node was clicked (pressed and released without dragging). x/y are canvas pixel coordinates. */
  nodeclick: { node: NodeData; x: number; y: number };
  /** A note's text should be edited (double-click, F2, N). While something listens, the editor doesn't prompt for the text itself. */
  noteedit: { note: AttachedNote; rect: NoteRect };
  /** The canvas was right-clicked. The browser's own menu is only suppressed while something listens. */
  contextmenu: ContextMenuInfo;
}

/** Where a note is drawn, in canvas pixels, e.g. for putting a text field over it. `scale` is the zoom: note text is 11px times this. */
export interface NoteRect { x: number; y: number; width: number; height: number; scale: number }

/** Fields of a note that can be edited. */
export interface NotePatch {
  text?: string;
  /** Offset from the node's centre. `null` for both puts the note back beside the node. */
  dx?: number | null;
  dy?: number | null;
}

/** Fields of a node that can be edited after creation. `null` clears a field. */
export interface NodePatch {
  label?: string;
  kind?: string | null;
  data?: Record<string, unknown> | null;
  /** `null` clears the weight. */
  weight?: number | null;
  /** The lines below the title of a UML node; replaces them all. */
  members?: string[] | null;
  /** The node to put this one inside; `null` takes it out to the top level. Ignored when it would put a node inside itself. */
  parent?: NodeId | null;
}

/** Fields of a link that can be edited after creation. `null` or an empty text clears a field. */
export interface LinkPatch {
  label?: string | null;
  kind?: string | null;
  sourceLabel?: string | null;
  targetLabel?: string | null;
  directed?: boolean;
}

/**
 * Editor state shared by every graph flavour: graph, selection, and the actions that change them.
 * Subclasses (ForceEditor, FlowEditor) supply the node shape and the behaviour that differs.
 */
export abstract class Editor {
  readonly graph = new Graph();
  readonly viewport = new Viewport();
  abstract readonly shape: NodeShape;

  selected: GraphNode | null = null;
  selectedEdge: GraphLink | null = null;
  selectedNote: GraphNote | null = null;
  /** Nodes selected together (two or more); empty when at most one node is selected. */
  group = new Set<GraphNode>();
  /** Whether nodes and links can carry weights. Flowcharts turn this off. */
  readonly supportsWeights: boolean = true;
  /** What the text format has to keep for this type of diagram (see `graphToText`). */
  readonly textOptions: TextOptions = {};
  /** Disables editing (adding/removing/renaming); dragging nodes still works. */
  readOnly = false;
  /** Whether links created by the user (shift-drag, add node) have arrows. */
  defaultDirected = false;
  /** Appearance of links; the renderer reads it every frame. */
  linkStyle: LinkStyle = {};
  /** Colours of everything drawn; the renderer reads it every frame. */
  theme: Theme = DARK_THEME;
  /** Asks for a line of text; return null to cancel. Replace to use your own dialog. */
  promptText: (message: string, current: string) => string | null = (message, current) => window.prompt(message, current);

  // ---- Pointer input: gestures are recognised here, adapters only forward pointer events ----

  private readonly gesture = new Gesture({
    viewport: this.viewport,
    readOnly: () => this.readOnly,
    pickNote: (sx, sy) => this.pickNote(sx, sy),
    pickNode: (sx, sy) => this.pickNode(sx, sy),
    pickEdge: (sx, sy) => this.pickEdge(sx, sy),
    selectedEdge: () => this.selectedEdge,
    select: (node, edge, note) => this.select(node, edge, note),
    toggleSelected: node => this.toggleSelected(node),
    selectInRect: (a, b) => this.selectInRect(a, b),
    addLink: (a, b) => this.addLink(a, b),
    dragStart: (node, alone, x, y) => this.dragStart(node, alone, { x, y }),
    dragTo: (node, x, y) => this.dragTo(node, x, y),
    dragEnd: node => this.dragEnd(node),
    clickNode: (node, sx, sy) => this.clickNode(node, sx, sy),
    noteDragStart: (note, x, y) => this.noteDragStart(note, x, y),
    noteDragTo: (note, x, y) => this.noteDragTo(note, x, y),
    noteDragEnd: () => this.noteDragEnd(),
    linkHandleDragStart: (x, y, tolerance) => this.linkHandleDragStart(x, y, tolerance),
    linkDragStart: (link, x, y) => this.linkDragStart(link, x, y),
    linkDragTo: (x, y) => this.linkDragTo(x, y),
    linkDragEnd: () => this.linkDragEnd(),
    doubleClick: (sx, sy) => this.doubleClick(sx, sy),
    contextMenu: (sx, sy) => this.contextMenu(sx, sy),
  });

  /** A pointer touched down. `mods` change the tool for this gesture only (Shift = link, Ctrl/Cmd = select, Alt = alone). */
  pointerDown(p: PointerInput, mods?: GestureOverrides): void { this.gesture.pointerDown(p, mods); }
  pointerMove(p: PointerInput): void { this.gesture.pointerMove(p); }
  pointerUp(p: PointerInput): void { this.gesture.pointerUp(p); }
  /** Ends that pointer's gesture (all gestures when no id is given) without a tap or drop; moves already made are kept and committed. */
  pointerCancel(id?: number): void { this.gesture.pointerCancel(id); }
  /** Lets time pass without pointer events (call every frame, same clock as the events): fires touch long presses. */
  tick(time: number): void { this.gesture.tick(time); }

  get tool(): Tool { return this.gesture.tool; }
  /** What dragging does: 'move' (default) moves nodes and pans, 'link' draws links, 'select' box-selects and toggles nodes. */
  setTool(tool: Tool): void { this.gesture.tool = tool; }
  /** Cursor that fits the pointer's situation; input adapters copy it to the view. */
  get cursor(): Cursor { return this.gesture.cursor; }
  /** Node under a hovering mouse. */
  get hover(): GraphNode | null { return this.gesture.hover; }
  /** Node being dragged. */
  get drag(): GraphNode | null { return this.gesture.drag; }
  /** Node a link is being drawn from. */
  get linking(): GraphNode | null { return this.gesture.linking; }
  /** Pointer position in world coordinates. */
  get mouse(): Point { return this.gesture.pointer; }
  /** Selection rectangle being dragged, in world coordinates. */
  get marquee(): { x0: number; y0: number; x1: number; y1: number } | null { return this.gesture.marquee; }

  private listeners: { [K in keyof EditorEvents]: Set<(payload: EditorEvents[K]) => void> } = {
    change: new Set(), selection: new Set(), nodeclick: new Set(), noteedit: new Set(), contextmenu: new Set(),
  };

  on<K extends keyof EditorEvents>(event: K, fn: (payload: EditorEvents[K]) => void): () => void {
    this.listeners[event].add(fn);
    return () => { this.listeners[event].delete(fn); };
  }

  protected emit<K extends keyof EditorEvents>(event: K, payload: EditorEvents[K]): void {
    this.listeners[event].forEach(fn => fn(payload));
  }

  // ---- Commits: one change event per action ----

  private batchDepth = 0;
  private pendingCommit: CommitKind | null = null;
  private pendingSelection = false;

  /** Records that the current action changed the graph; reported when the outermost batch ends. An edit outranks a layout change. */
  protected commit(kind: CommitKind): void {
    this.pendingCommit = this.pendingCommit === 'edit' ? 'edit' : kind;
    if (!this.batchDepth) this.flush();
  }

  /** Reports the selection, once per batch. */
  protected emitSelection(): void {
    this.pendingSelection = true;
    if (!this.batchDepth) this.flush();
  }

  /** Runs `fn` as one action: its commits and selection events are reported once, after it returns, and undo reverts them in one step. */
  batch<T>(fn: () => T): T {
    this.batchDepth++;
    try {
      return fn();
    } finally {
      if (!--this.batchDepth) this.flush();
    }
  }

  /** Runs before an edit is reported (not a layout change): subclasses restore invariants and drop state that described the old graph. */
  protected afterEdit(): void {}

  private flush(): void {
    const kind = this.pendingCommit, selection = this.pendingSelection;
    this.pendingCommit = null;
    this.pendingSelection = false;
    if (kind === 'edit') this.afterEdit();
    if (selection) this.emit('selection', this.getSelection());
    if (!kind) return;
    this.record(kind);
    this.emit('change', { data: this.graph.toData(), kind });
  }

  // ---- History: every commit is one undo step ----

  /** How many commits undo can step back; the oldest are dropped beyond it. */
  historyLimit = 100;
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  /** The graph as of the last commit (or load): what an undo entry restores. */
  private baseline: GraphData = { nodes: [], links: [] };
  private restoring = false;

  private record(kind: CommitKind): void {
    const before = this.baseline;
    this.baseline = this.snapshot();
    if (this.restoring) return;
    this.undoStack.push({ data: before, kind });
    if (this.undoStack.length > this.historyLimit) this.undoStack.splice(0, this.undoStack.length - this.historyLimit);
    this.redoStack = [];
  }

  get canUndo(): boolean { return !this.readOnly && this.undoStack.length > 0; }
  get canRedo(): boolean { return !this.readOnly && this.redoStack.length > 0; }

  /** Reverts the last commit (edit or layout change); reports it as a commit of the same kind. Returns false when there was nothing to undo. */
  undo(): boolean { return this.step(this.undoStack, this.redoStack); }

  /** Re-applies the last undone commit. Any new commit clears what can be redone. */
  redo(): boolean { return this.step(this.redoStack, this.undoStack); }

  /** Forgets all undo and redo steps; the current graph becomes the state undo stops at. `loadGraph` does this. */
  clearHistory(): void {
    this.undoStack = [];
    this.redoStack = [];
    this.baseline = this.snapshot();
  }

  private step(from: HistoryEntry[], to: HistoryEntry[]): boolean {
    if (this.readOnly) return false;
    this.pointerCancel(); // a drag in progress commits first, so it is the step undone
    const entry = from.pop();
    if (!entry) return false;
    to.push({ data: this.snapshot(), kind: entry.kind });
    this.restoring = true;
    try {
      this.batch(() => {
        const nodes = new Set(this.selectedNodes().map(n => n.id)), edge = this.selectedEdge && this.linkKey(this.selectedEdge);
        const note = this.selectedNote && attachedNote(this.selectedNote);
        this.restoreData(entry.data);
        this.gesture.reset();
        // Graph objects are new: keep the selection by id
        const link = edge ? this.graph.links.find(l => this.linkKey(l) === edge) ?? null : null;
        if (link) this.select(null, link);
        else if (note) this.select(null, null, this.findNote(note.node, note.index));
        else this.selectNodes(this.graph.nodes.filter(n => nodes.has(n.id)));
        this.emitSelection();
        this.relayout(.3);
        this.commit(entry.kind);
      });
    } finally {
      this.restoring = false;
    }
    return true;
  }

  /** Identifies a link across snapshots: its ends and its position among the links joining the same two nodes. */
  private linkKey(l: GraphLink): string {
    const same = this.graph.links.filter(o => o.s === l.s && o.t === l.t);
    return JSON.stringify([l.s.id, l.t.id, same.indexOf(l)]);
  }

  /** The graph as the history keeps it. Subclasses can remember state of their own for `restoreData` with it. */
  protected snapshot(): GraphData {
    return this.graph.toData();
  }

  /** Puts a snapshot from the history back into the graph. Subclasses may keep state the history doesn't own (e.g. positions physics moves). */
  protected restoreData(data: GraphData): void {
    this.graph.setData(data);
  }

  /** Called after the graph structure changed; subclasses restart their layout here. */
  protected relayout(_strength: number): void {}

  getSelection(): Selection {
    return {
      node: this.selected ? nodeToData(this.selected) : null,
      link: this.selectedEdge ? this.graph.linkToData(this.selectedEdge) : null,
      note: this.selectedNote ? attachedNote(this.selectedNote) : null,
      nodes: this.selectedNodes().map(nodeToData),
    };
  }

  /** All selected nodes: the group when several are selected, otherwise the single selected node. */
  selectedNodes(): GraphNode[] {
    return this.group.size ? [...this.group] : this.selected ? [this.selected] : [];
  }

  /** Selects one node, link or note, or nothing. */
  select(node: GraphNode | null, edge: GraphLink | null = null, note: GraphNote | null = null): void {
    if (node === this.selected && edge === this.selectedEdge && note === this.selectedNote && !this.group.size) return;
    this.group.clear();
    this.selected = node;
    this.selectedEdge = edge;
    this.selectedNote = note;
    this.emitSelection();
  }

  /** Selects exactly these nodes. */
  selectNodes(nodes: GraphNode[]): void {
    if (nodes.length < 2) { this.select(nodes[0] ?? null); return; }
    this.group = new Set(nodes);
    this.selected = nodes[nodes.length - 1];
    this.selectedEdge = null;
    this.selectedNote = null;
    this.emitSelection();
  }

  /** Adds the node to the selection, or removes it if already selected. */
  toggleSelected(node: GraphNode): void {
    const current = this.selectedNodes();
    this.selectNodes(current.includes(node) ? current.filter(n => n !== node) : [...current, node]);
  }

  selectAll(): void {
    this.selectNodes([...this.graph.nodes]);
  }

  /** Selects the nodes whose centre lies inside the world-space rectangle. */
  selectInRect(a: { x: number; y: number }, b: { x: number; y: number }, additive = false): void {
    const [x0, x1] = [Math.min(a.x, b.x), Math.max(a.x, b.x)], [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
    const inside = this.graph.nodes.filter(n => n.x >= x0 && n.x <= x1 && n.y >= y0 && n.y <= y1);
    this.selectNodes(additive ? [...new Set([...this.selectedNodes(), ...inside])] : inside);
  }

  hasListeners(event: keyof EditorEvents): boolean {
    return this.listeners[event].size > 0;
  }

  /** Reports a right-click; first selects what is under the pointer unless it is already part of the selection. */
  contextMenu(sx: number, sy: number): boolean {
    if (!this.hasListeners('contextmenu')) return false;
    const note = this.pickNote(sx, sy);
    const node = note ? null : this.pickNode(sx, sy);
    const edge = note || node ? null : this.pickEdge(sx, sy);
    if (note) this.select(null, null, note);
    else if (node && !this.selectedNodes().includes(node)) this.select(node);
    else if (edge && edge !== this.selectedEdge) this.select(null, edge);
    else if (!node && !edge) this.select(null);
    this.emit('contextmenu', {
      node: node ? nodeToData(node) : null,
      link: edge ? this.graph.linkToData(edge) : null,
      note: note ? attachedNote(note) : null,
      x: sx, y: sy,
      world: this.viewport.toWorld(sx, sy),
    });
    return true;
  }

  loadGraph(data: GraphData): void {
    this.graph.setData(data);
    this.gesture.reset();
    this.select(null);
    this.viewport.centerOrigin();
    this.relayout(1);
    this.loaded(data);
    this.clearHistory();
  }

  /** Runs at the end of loadGraph, before the history restarts from the loaded graph: subclasses complete the graph here. */
  protected loaded(_data: GraphData): void {}

  /** Zooms and pans so the whole graph is visible. */
  fitView(padding = 60): void {
    const v = this.viewport;
    const extent = this.extent();
    if (!extent || !v.width) return;
    const { l: minX, r: maxX, t: minY, b: maxY } = extent;
    const fit = Math.min((v.width - 2 * padding) / (maxX - minX), (v.height - 2 * padding) / (maxY - minY));
    v.k = Math.min(1.5, Math.max(.1, fit));
    v.x = v.width / 2 - (minX + maxX) / 2 * v.k;
    v.y = v.height / 2 - (minY + maxY) / 2 * v.k;
  }

  /** How far everything drawn reaches, in world coordinates; null for an empty graph. */
  protected extent(): { l: number; r: number; t: number; b: number } | null {
    if (!this.graph.nodes.length) return null;
    let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
    for (const n of this.graph.nodes) {
      const { left, right, top, bottom } = reachOf(n, this.shape);
      l = Math.min(l, n.x - left); r = Math.max(r, n.x + right);
      t = Math.min(t, n.y - top); b = Math.max(b, n.y + bottom);
    }
    return { l, r, t, b };
  }

  // ---- Editing ----

  addNode(pos: { x: number; y: number }): void {
    if (this.readOnly) return;
    this.graph.addNode(pos, this.selected, this.defaultDirected);
    this.relayout(1);
    this.commit('edit');
  }

  addLink(a: GraphNode, b: GraphNode): void {
    if (this.readOnly || !this.graph.addLink(a, b, this.defaultDirected)) return;
    this.relayout(1);
    this.commit('edit');
  }

  /** The colour node `id` is drawn in right now (theme, kind, group and appearance settings applied), or null if there is no such node. */
  nodeColor(id: NodeId): string | null {
    const node = this.graph.nodes.find(n => n.id === id);
    return node ? this.colorOf(node) : null;
  }

  /** Changes a node's title, kind, data, weight, members or container. Fields left out of the patch are unchanged. */
  updateNode(id: NodeId, patch: NodePatch): void {
    const node = this.graph.nodes.find(n => n.id === id);
    if (this.readOnly || !node) return;
    if (patch.label !== undefined) node.label = patch.label;
    if (patch.kind !== undefined) node.kind = patch.kind ?? undefined;
    if (patch.data !== undefined) node.data = patch.data ? JSON.parse(JSON.stringify(patch.data)) : undefined;
    if (patch.weight !== undefined && this.supportsWeights) node.weight = validWeight(patch.weight);
    if (patch.members !== undefined) node.members = memberLines(patch.members);
    if (patch.parent !== undefined) {
      const parent = patch.parent === null ? null : this.graph.nodes.find(n => n.id === patch.parent);
      if (parent !== undefined) this.graph.setParent(node, parent);
    }
    if (node === this.selected) this.emitSelection();
    this.commit('edit');
  }

  private findNote(node: NodeId, index: number): GraphNote | null {
    return this.graph.nodes.find(n => n.id === node)?.notes[index] ?? null;
  }

  /** Attaches a note to a node and selects it. Without an offset it is placed beside the node. */
  addNote(node: NodeId, note: NoteData = { text: 'New note' }): void {
    const owner = this.graph.nodes.find(n => n.id === node);
    if (this.readOnly || !owner) return;
    this.batch(() => {
      this.select(null, null, this.graph.addNote(owner, note));
      this.commit('edit');
    });
  }

  /** Changes the text or offset of a node's note, given its place in the node's `notes`. Fields left out of the patch are unchanged. */
  updateNote(node: NodeId, index: number, patch: NotePatch): void {
    const note = this.findNote(node, index);
    if (this.readOnly || !note) return;
    const before = noteToData(note);
    if (patch.text !== undefined) note.text = patch.text;
    if (patch.dx !== undefined || patch.dy !== undefined) {
      const { dx = before.dx, dy = before.dy } = patch;
      note.offset = noteOffset({ dx: dx ?? undefined, dy: dy ?? undefined });
    }
    if (note === this.selectedNote) this.emitSelection();
    this.commit(patch.text === undefined ? 'layout' : 'edit');
  }

  /** Removes a note from its node. */
  removeNote(node: NodeId, index: number): void {
    const note = this.findNote(node, index);
    if (this.readOnly || !note) return;
    this.batch(() => {
      this.graph.removeNote(note);
      if (note === this.selectedNote) this.select(null);
      else if (this.selectedNote?.owner === note.owner) this.emitSelection(); // its index may have changed
      this.commit('edit');
    });
  }

  /**
   * Sets the text of the selected note. Without `text` it asks for one: through `noteedit` listeners if there are any,
   * otherwise via promptText, where `\n` stands for a line break and an empty answer removes the note.
   */
  editSelectedNote(text?: string): void {
    const note = this.selectedNote;
    if (this.readOnly || !note) return;
    const { node, index } = attachedNote(note);
    if (text !== undefined) { this.updateNote(node, index, { text }); return; }
    if (this.hasListeners('noteedit')) {
      const { x, y, w, h } = noteBox(note, this.shape), k = this.viewport.k;
      const corner = this.viewport.toScreen(x - w / 2, y - h / 2);
      this.emit('noteedit', { note: attachedNote(note), rect: { ...corner, width: w * k, height: h * k, scale: k } });
      return;
    }
    const answer = this.promptText('Note (\\n starts a new line):', escapeLines(note.text));
    if (answer === null) return;
    if (answer.trim()) this.updateNote(node, index, { text: unescapeLines(answer) });
    else this.removeNote(node, index);
  }

  /** Renames the selected node; asks via promptText when no label is given. */
  renameSelected(label?: string): void {
    if (this.readOnly || !this.selected) return;
    const next = label ?? this.promptText('Title:', this.selected.label);
    if (next !== null) this.updateNode(this.selected.id, { label: next });
  }

  /** Sets the text on the selected link; asks via promptText when no label is given. Empty clears it. */
  labelSelectedEdge(label?: string): void {
    const l = this.selectedEdge;
    if (this.readOnly || !l) return;
    const next = label ?? this.promptText('Link label:', l.label ?? '');
    if (next === null) return;
    l.label = next || undefined;
    this.afterLinkEdit();
  }

  /** Changes the selected link's label, kind, end texts or arrow. Fields left out of the patch are unchanged. */
  updateSelectedEdge(patch: LinkPatch): void {
    const l = this.selectedEdge;
    if (this.readOnly || !l) return;
    for (const key of ['label', 'kind', 'sourceLabel', 'targetLabel'] as const) {
      if (patch[key] !== undefined) l[key] = patch[key] || undefined;
    }
    if (patch.directed !== undefined) l.directed = patch.directed;
    this.afterLinkEdit();
  }

  /**
   * Sets the weight of the selected link, or of the selected node when no link is selected.
   * Prompts via promptText when `weight` is omitted; an empty answer or `null` clears it, text that isn't a number is ignored.
   */
  weightSelected(weight?: number | null): void {
    const target = this.selectedEdge ?? this.selected;
    if (this.readOnly || !this.supportsWeights || !target) return;
    let next = weight;
    if (next === undefined) {
      const answer = this.promptText('Weight:', target.weight === undefined ? '' : String(target.weight));
      if (answer === null) return;
      next = answer.trim() === '' ? null : Number(answer);
    }
    if (next !== null && validWeight(next) === undefined) return;
    target.weight = next ?? undefined;
    this.afterLinkEdit();
  }

  /** Turns the arrow on the selected link on or off. */
  toggleDirected(): void {
    const l = this.selectedEdge;
    if (this.readOnly || !l) return;
    l.directed = !l.directed;
    this.afterLinkEdit();
  }

  /** Flips the selected link so it points the other way (and makes it directed). */
  reverseSelectedEdge(): void {
    const l = this.selectedEdge;
    if (this.readOnly || !l) return;
    [l.s, l.t] = [l.t, l.s];
    [l.sourceLabel, l.targetLabel] = [l.targetLabel, l.sourceLabel]; // these stay with their nodes
    l.waypoints?.reverse();
    // A link whose ends already differ (e.g. a composition's diamond) shows its direction without an arrow
    const { source, target } = this.sceneLinkLook(l);
    if (!source && !target) l.directed = true;
    this.afterLinkEdit();
  }

  private afterLinkEdit(): void {
    this.emitSelection();
    this.commit('edit');
  }

  deleteSelected(): void {
    if (this.readOnly) return;
    this.batch(() => this.deleteSelection());
  }

  private deleteSelection(): void {
    if (this.selectedEdge) {
      this.graph.removeLink(this.selectedEdge);
      this.select(null);
    } else if (this.selectedNote) {
      const { node, index } = attachedNote(this.selectedNote);
      this.removeNote(node, index);
      return; // the graph's structure is the same, so there is nothing to lay out again
    } else if (this.selectedNodes().length) {
      this.selectedNodes().forEach(n => this.graph.removeNode(n));
      this.gesture.hover = null;
      this.select(null);
    } else return;
    this.relayout(.5);
    this.commit('edit');
  }

  // ---- Gesture hooks: called only by the gesture module, in order (start, moves, end once); coordinates in world space unless named sx/sy ----

  private dragMoved = false;

  /** A node drag began (the pointer passed the tap slop) by grabbing it at `at`; `alone` = move only this node. Overrides must call super. */
  protected dragStart(_node: GraphNode, _alone = false, _at?: Point): void {
    this.dragMoved = false;
  }

  /** A node drag finished; commits a layout change if it moved anything. Overrides must call super. */
  protected dragEnd(_node: GraphNode): void {
    if (!this.dragMoved) return;
    this.dragMoved = false;
    this.commit('layout');
  }

  /** A node was tapped without being dragged; reports it to `nodeclick` listeners with its view position. */
  protected clickNode(node: GraphNode, x: number, y: number): void {
    this.emit('nodeclick', { node: nodeToData(node), x, y });
  }

  /** The grabbed node moved to a world position. */
  protected dragTo(node: GraphNode, x: number, y: number): void {
    if (node.x === x && node.y === y) return;
    node.x = x; node.y = y;
    this.dragMoved = true;
  }

  private noteGrab: Point = { x: 0, y: 0 };

  /** A note drag began at a world position; the note keeps its place under the pointer. */
  protected noteDragStart(note: GraphNote, x: number, y: number): void {
    const box = noteBox(note, this.shape);
    this.dragMoved = false;
    this.noteGrab = { x: box.x - x, y: box.y - y };
  }

  protected noteDragTo(note: GraphNote, x: number, y: number): void {
    note.offset = { x: x + this.noteGrab.x - note.owner.x, y: y + this.noteGrab.y - note.owner.y };
    this.dragMoved = true;
  }

  /** A note drag finished; reports the new offset as a layout change. */
  protected noteDragEnd(): void {
    if (!this.dragMoved) return;
    this.dragMoved = false;
    this.batch(() => {
      this.emitSelection();
      this.commit('layout');
    });
  }

  /** Optional link-segment dragging: return true to take the drag. Only called when editing is allowed. */
  protected linkDragStart(_link: GraphLink, _x: number, _y: number): boolean { return false; }
  protected linkDragTo(_x: number, _y: number): void {}
  protected linkDragEnd(): void {}
  /** Begins dragging the selected link's endpoint handle within `tolerance` (world units) of the point, if supported. */
  protected linkHandleDragStart(_x: number, _y: number, _tolerance: number): boolean { return false; }

  /** Double tap or double-click at a view position: edits a note, or by default adds a node on empty space. */
  protected doubleClick(sx: number, sy: number): void {
    if (this.readOnly) return;
    const note = this.pickNote(sx, sy);
    if (note) {
      this.select(null, null, note);
      this.editSelectedNote();
      return;
    }
    const n = this.pickNode(sx, sy);
    if (n) this.nodeDoubleClick(n);
    else this.addNode(this.viewport.toWorld(sx, sy));
  }

  protected nodeDoubleClick(_node: GraphNode): void {}

  /** Returns true when the key was handled. `mods.ctrl` = Ctrl or Cmd held (Ctrl+A selects all, Ctrl+Z undoes, Ctrl+Shift+Z or Ctrl+Y redoes). */
  keyDown(key: string, mods: KeyModifiers = {}): boolean {
    if (mods.ctrl) {
      switch (key.toLowerCase()) {
        case 'a': this.selectAll(); return true;
        case 'z': if (mods.shift) this.redo(); else this.undo(); return true;
        case 'y': this.redo(); return true;
        default: return false;
      }
    }
    switch (key) {
      case 'Delete': case 'Backspace': this.deleteSelected(); return true;
      case 'Escape': this.select(null); return true;
      case 'F2': if (this.selectedNote) this.editSelectedNote(); else this.renameSelected(); return true;
      case 'n': case 'N': this.newNote(); return true;
      case 'w': case 'W': this.weightSelected(); return true;
      case 'd': case 'D': this.toggleDirected(); return true;
      case 'r': case 'R': this.reverseSelectedEdge(); return true;
      default: return false;
    }
  }

  /** Adds a note to the selected node (or next to the selected note) and asks for its text. */
  private newNote(): void {
    const owner = this.selected ?? this.selectedNote?.owner;
    if (this.readOnly || !owner) return;
    this.addNote(owner.id);
    this.editSelectedNote();
  }

  // ---- Drawing: the editor describes each frame as a scene; a painter draws it ----

  /** Everything to draw for the current state, in world coordinates (see `paintScene`). Built fresh on every call. */
  scene(): Scene {
    return buildScene(this, {
      screenSized: this.screenSizedScene,
      focus: () => this.sceneFocus(),
      under: out => this.sceneUnder(out),
      linkText: l => this.sceneLinkText(l),
      linkLook: l => this.sceneLinkLook(l),
      afterLink: (out, l, i) => this.sceneAfterLink(out, l, i),
      nodes: (out, focus, near) => this.sceneNodes(out, focus, near),
      overlay: out => this.sceneOverlay(out),
    });
  }

  /** Link text and arrowheads keep their size on screen (true) or scale with the zoom (false). */
  protected readonly screenSizedScene: boolean = true;
  /** The node whose links and neighbours stand out while everything else is dimmed. */
  protected sceneFocus(): GraphNode | null { return this.hover || this.selected; }
  /** Drawn below everything else. */
  protected sceneUnder(_out: DrawCommand[]): void {}
  /** Text drawn at the middle of a link: the weight by default. */
  protected sceneLinkText(l: GraphLink): string { return l.weight === undefined ? '' : String(l.weight); }
  /** A link's line and what is drawn at its ends: an arrowhead at the target of directed links by default. */
  protected sceneLinkLook(l: GraphLink): LinkLook { return l.directed ? { target: 'arrow' } : {}; }
  /** Drawn right after each link. */
  protected sceneAfterLink(_out: DrawCommand[], _l: GraphLink, _index: number): void {}
  /** The colour a node is drawn in, by this flavour's rule and the current theme. */
  protected abstract colorOf(n: GraphNode): string;
  /** The nodes; `focus` is the hovered or selected node and `near` its neighbours (others are dimmed). */
  protected abstract sceneNodes(out: DrawCommand[], focus: GraphNode | null, near: Set<GraphNode>): void;
  /** Drawn on top of everything else. */
  protected sceneOverlay(_out: DrawCommand[]): void {}

  // ---- Picking ----

  /** The topmost note at a view position; notes are drawn above nodes. */
  pickNote(sx: number, sy: number): GraphNote | null {
    const w = this.viewport.toWorld(sx, sy);
    const { nodes } = this.graph;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const { notes } = nodes[i];
      for (let j = notes.length - 1; j >= 0; j--) {
        if (noteHit(noteBox(notes[j], this.shape), w)) return notes[j];
      }
    }
    return null;
  }

  pickNode(sx: number, sy: number): GraphNode | null {
    const w = this.viewport.toWorld(sx, sy);
    const nodes = this.graph.nodes;
    for (let i = nodes.length - 1; i >= 0; i--) {
      if (this.shape.hit(nodes[i], w.x, w.y)) return nodes[i];
    }
    return null;
  }

  /** Link geometry centre to centre, including any bend points. Subclasses may route around nodes. */
  linkPoints(l: GraphLink): Point[] { return this.straightPoints(l); }

  /** Straight lines, curved apart where several links join the same two nodes, and loops for links from a node to itself. */
  protected straightPoints(l: GraphLink): Point[] {
    if (l.s === l.t) return this.loopPoints(l);
    const same = this.graph.links.filter(o => (o.s === l.s && o.t === l.t) || (o.s === l.t && o.t === l.s));
    if (same.length < 2) return [l.s, l.t];
    // Parallel links fan out as curves; the side is fixed by node id order so opposite links separate too
    const flip = String(l.s.id) > String(l.t.id) ? -1 : 1;
    const off = (same.indexOf(l) - (same.length - 1) / 2) * 36 * flip;
    const dx = l.t.x - l.s.x, dy = l.t.y - l.s.y, len = Math.hypot(dx, dy) || 1;
    const cx = (l.s.x + l.t.x) / 2 - dy / len * off, cy = (l.s.y + l.t.y) / 2 + dx / len * off;
    if (!off) return [l.s, l.t];
    const pts: Point[] = [l.s];
    for (let i = 1; i < 12; i++) {
      const t = i / 12, u = 1 - t;
      pts.push({ x: u * u * l.s.x + 2 * u * t * cx + t * t * l.t.x, y: u * u * l.s.y + 2 * u * t * cy + t * t * l.t.y });
    }
    pts.push(l.t);
    return pts;
  }

  /** A link from a node to itself: a loop above the node (larger for each further loop), starting and ending just outside its border. */
  private loopPoints(l: GraphLink): Point[] {
    const n = l.s, { w, h } = this.shape.size(n);
    const idx = this.graph.links.filter(o => o.s === n && o.t === n).indexOf(l);
    const r = Math.max(w, h) / 2, R = (r * .6 + 10) * (1 + idx * .6);
    const cx = n.x, cy = n.y - r - R * .5;
    const out: Point[] = [];
    // Walk the circle from the right-hand crossing with the node, over the top, to the left-hand crossing
    for (let i = 0; i <= 40; i++) {
      const a = Math.PI / 2 - i / 40 * 2 * Math.PI;
      const p = { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R };
      if (!this.shape.hit(n, p.x, p.y)) out.push(p);
    }
    return [n, ...out, n];
  }

  pickEdge(sx: number, sy: number): GraphLink | null {
    const w = this.viewport.toWorld(sx, sy), tol = 6 / this.viewport.k;
    for (const l of this.graph.links) {
      const pts = this.linkPoints(l);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const dx = b.x - a.x, dy = b.y - a.y, len2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((w.x - a.x) * dx + (w.y - a.y) * dy) / len2));
        if (Math.hypot(a.x + t * dx - w.x, a.y + t * dy - w.y) <= tol) return l;
      }
    }
    return null;
  }
}
