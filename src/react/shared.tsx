import { useEffect, useRef, type CSSProperties, type RefObject } from 'react';
import type { CommitKind, Editor, LinkPatch, LinkStyle, NodePatch, NotePatch, NoteRect, Tool } from '../canvas/editor.js';
import { resolveTheme, type ThemeOption } from '../canvas/theme.js';
import type { GraphView } from '../canvas/view.js';
import { graphToText, parseDefinition } from '../core/format.js';
import type { AttachedNote, ContextMenuInfo, GraphData, NodeData, NodeId, NoteData, Selection } from '../core/types.js';

/** Props shared by every graph component. */
export interface GraphProps {
  /** Graph to display. Reloaded (layout restarts, undo history cleared) whenever the object identity changes. */
  data?: GraphData;
  /** New links created in the editor get arrows. Per-link: `directed: true` in the data. */
  directed?: boolean;
  /** Link colour, thickness and dashing (see `LinkStyle`). Default: thin translucent white. */
  linkStyle?: LinkStyle;
  /** Colours: `'dark'` (default), `'light'` or a `Theme` of your own, e.g. `{ ...LIGHT_THEME, background: '#fff' }`. Also sets the background behind the canvas. */
  theme?: ThemeOption;
  /** Disables adding, removing and renaming. Nodes can still be dragged. */
  readOnly?: boolean;
  /**
   * What dragging does, for touch screens without modifier keys: `'move'` (default) moves nodes and pans,
   * `'link'` draws a link from the pressed node, `'select'` box-selects on empty space and toggles tapped nodes.
   * Shift, Ctrl/Cmd and Alt still override it per gesture.
   */
  tool?: Tool;
  /**
   * Called once per action that changed the graph, with the new graph. `kind` is `'edit'` for structure and metadata
   * (nodes, links, labels, kinds, data, weights, direction, notes) and `'layout'` for positions, routes and pins
   * (drag end, arrange, pin). Undo and redo report the kind of change they revert. Not called while dragging, on `data` reloads or for physics movement.
   */
  onChange?: (data: GraphData, info: { kind: CommitKind }) => void;
  onSelectionChange?: (selection: Selection) => void;
  /**
   * A node was clicked (not dragged). Gives the full node, `data` included, and the click position in
   * pixels relative to the graph's top-left corner, e.g. for placing a popup. Nothing happens unless you set this.
   */
  onNodeClick?: (node: NodeData, position: { x: number; y: number }) => void;
  /**
   * A note's text should be edited (double-click, F2, N, or `editSelectedNote()`). `rect` is where the note is drawn, in pixels
   * from the graph's top-left corner, e.g. for a text field on top of it; save with `updateNote(note.node, note.index, { text })`.
   * Without this prop the browser's prompt asks for the text.
   */
  onNoteEdit?: (note: AttachedNote, rect: NoteRect) => void;
  /**
   * The canvas was right-clicked. Gives what is under the pointer (the selection is updated to match) and the
   * pixel position relative to the graph's top-left corner. Setting this suppresses the browser's context menu on the canvas.
   */
  onContextMenu?: (info: ContextMenuInfo) => void;
  className?: string;
  style?: CSSProperties;
}

/** Methods available on a component's ref. */
export interface GraphHandle {
  load(data: GraphData): void;
  /** Loads JSON or the text format ("A - B", "A @ 0,0", ...). Throws if the input is invalid. */
  loadText(text: string): void;
  getData(): GraphData;
  toText(): string;
  /** Adds a node, linked to the selected node if there is one. */
  addNode(): void;
  /** Adds a node at a graph position (e.g. `world` from `onContextMenu`), linked to the selected node if there is one. */
  addNodeAt(position: { x: number; y: number }): void;
  /** Selects every node. */
  selectAll(): void;
  deleteSelected(): void;
  /** Changes a node's title, kind, data, weight, members or container; fields left out of the patch are unchanged. */
  updateNode(id: NodeId, patch: NodePatch): void;
  /** Attaches a note (text that moves with the node) and selects it. Without `dx`/`dy` it sits beside the node; without `note` it reads "New note". */
  addNote(node: NodeId, note?: NoteData): void;
  /** Changes the text or offset of a node's note (`index` = its place in the node's `notes`). `dx: null, dy: null` puts it back beside the node. */
  updateNote(node: NodeId, index: number, patch: NotePatch): void;
  removeNote(node: NodeId, index: number): void;
  /** Sets the text of the selected note; without `text` it asks for one, through `onNoteEdit` if set, otherwise with a prompt. */
  editSelectedNote(text?: string): void;
  /** Renames the selected node; prompts when no label is given. */
  renameSelected(label?: string): void;
  /** Sets the text on the selected link; prompts when no label is given. */
  labelSelectedEdge(label?: string): void;
  /** Changes the selected link's label, kind, end texts (`sourceLabel`, `targetLabel`) or arrow; fields left out of the patch are unchanged. */
  updateSelectedEdge(patch: LinkPatch): void;
  /** Sets the weight of the selected link (or node if no link is selected); prompts when omitted. `null` or empty clears it. */
  weightSelected(weight?: number | null): void;
  /** Turns the arrow on the selected link on or off. */
  toggleDirected(): void;
  /** Flips the selected link's direction (and makes it directed). */
  reverseSelectedEdge(): void;
  /** Zooms and pans so the whole graph is visible. */
  fitView(): void;
  /** The colour node `id` is drawn in right now (theme, kind, group, `nodeColor` prop), or null if there is no such node. */
  nodeColor(id: NodeId): string | null;
  /** Reverts the last edit or layout change (Ctrl+Z on the canvas). Returns false when there is nothing to undo. */
  undo(): boolean;
  /** Re-applies the last undone change (Ctrl+Shift+Z or Ctrl+Y). Returns false when there is nothing to redo. */
  redo(): boolean;
  /** Whether `undo()` would do something. Changes only with commits (`onChange`) and loads. */
  canUndo(): boolean;
  /** Whether `redo()` would do something. */
  canRedo(): boolean;
  /** Forgets every undo and redo step; undo stops at the current graph. Loading does this already. */
  clearHistory(): void;
  /** Runs several handle calls as one action: one `onChange` and one undo step. */
  batch(fn: () => void): void;
}

/** Mounts the view into a canvas and keeps the editor in sync with the common props. */
export function useGraphView<E extends Editor>(
  mount: (canvas: HTMLCanvasElement) => GraphView<E>,
  { data, directed, linkStyle, theme, readOnly = false, tool = 'move', onChange, onSelectionChange, onNodeClick, onNoteEdit, onContextMenu }: GraphProps & { directed: boolean },
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<GraphView<E> | null>(null);
  const callbacks = useRef({ onChange, onSelectionChange, onNodeClick, onNoteEdit, onContextMenu });
  callbacks.current = { onChange, onSelectionChange, onNodeClick, onNoteEdit, onContextMenu };
  // Last graph we reported via onChange; passing it straight back as `data` must not reset the layout.
  const lastEmitted = useRef<GraphData | null>(null);

  useEffect(() => {
    const view = mount(canvasRef.current!);
    viewRef.current = view;
    lastEmitted.current = null;
    const offChange = view.editor.on('change', ({ data, kind }) => {
      lastEmitted.current = data;
      callbacks.current.onChange?.(data, { kind });
    });
    const offSelection = view.editor.on('selection', s => callbacks.current.onSelectionChange?.(s));
    const offClick = view.editor.on('nodeclick', ({ node, x, y }) => callbacks.current.onNodeClick?.(node, { x, y }));
    return () => {
      offChange(); offSelection(); offClick();
      view.destroy();
      viewRef.current = null;
    };
    // The view is created once per component instance
  }, []);

  useEffect(() => {
    if (data && data !== lastEmitted.current) viewRef.current?.editor.loadGraph(data);
  }, [data]);

  useEffect(() => {
    if (viewRef.current) viewRef.current.editor.readOnly = readOnly;
  }, [readOnly]);

  useEffect(() => {
    viewRef.current?.editor.setTool(tool);
  }, [tool]);

  // Only listens while the prop is set, so the browser's menu stays untouched otherwise
  const wantsContextMenu = !!onContextMenu;
  useEffect(() => {
    const editor = viewRef.current?.editor;
    if (!editor || !wantsContextMenu) return;
    return editor.on('contextmenu', info => callbacks.current.onContextMenu?.(info));
  }, [wantsContextMenu]);

  // Listening replaces the editor's own prompt
  const editsNotes = !!onNoteEdit;
  useEffect(() => {
    const editor = viewRef.current?.editor;
    if (!editor || !editsNotes) return;
    return editor.on('noteedit', ({ note, rect }) => callbacks.current.onNoteEdit?.(note, rect));
  }, [editsNotes]);

  useEffect(() => {
    if (viewRef.current) viewRef.current.editor.defaultDirected = directed;
  }, [directed]);

  const { color: linkColor, width: linkWidth, dashed: linkDashed } = linkStyle ?? {};
  useEffect(() => {
    if (viewRef.current) viewRef.current.editor.linkStyle = { color: linkColor, width: linkWidth, dashed: linkDashed };
  }, [linkColor, linkWidth, linkDashed]);

  useEffect(() => {
    if (viewRef.current) viewRef.current.editor.theme = resolveTheme(theme);
  }, [theme]);

  return { canvasRef, viewRef };
}

export function graphHandle(editor: () => Editor): GraphHandle {
  return {
    load: d => editor().loadGraph(d),
    loadText: text => editor().loadGraph(parseDefinition(text)),
    getData: () => editor().graph.toData(),
    toText: () => graphToText(editor().graph.toData(), editor().textOptions),
    addNode: () => {
      const e = editor(), c = e.viewport.toWorld(e.viewport.width / 2, e.viewport.height / 2);
      e.addNode({ x: c.x + (Math.random() - .5) * 60, y: c.y + (Math.random() - .5) * 60 });
    },
    addNodeAt: position => editor().addNode(position),
    selectAll: () => editor().selectAll(),
    deleteSelected: () => editor().deleteSelected(),
    updateNode: (id, patch) => editor().updateNode(id, patch),
    addNote: (node, note) => editor().addNote(node, note),
    updateNote: (node, index, patch) => editor().updateNote(node, index, patch),
    removeNote: (node, index) => editor().removeNote(node, index),
    editSelectedNote: text => editor().editSelectedNote(text),
    renameSelected: label => editor().renameSelected(label),
    labelSelectedEdge: label => editor().labelSelectedEdge(label),
    updateSelectedEdge: patch => editor().updateSelectedEdge(patch),
    weightSelected: weight => editor().weightSelected(weight),
    toggleDirected: () => editor().toggleDirected(),
    reverseSelectedEdge: () => editor().reverseSelectedEdge(),
    fitView: () => editor().fitView(),
    nodeColor: id => editor().nodeColor(id),
    undo: () => editor().undo(),
    redo: () => editor().redo(),
    canUndo: () => editor().canUndo,
    canRedo: () => editor().canRedo,
    clearHistory: () => editor().clearHistory(),
    batch: fn => editor().batch(fn),
  };
}

export function GraphCanvas({ canvasRef, className, style, theme }: {
  canvasRef: RefObject<HTMLCanvasElement | null>; className?: string; style?: CSSProperties; theme?: ThemeOption;
}) {
  return (
    <div className={className} style={{ position: 'relative', width: '100%', height: '100%', background: resolveTheme(theme).background, ...style }}>
      <canvas ref={canvasRef} style={{ display: 'block', width: '100%', height: '100%', cursor: 'grab' }} />
    </div>
  );
}
