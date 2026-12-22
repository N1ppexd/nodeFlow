// Everything shared by the graph, flowchart and UML entry points.
export { Editor } from './canvas/editor.js';
export type {
  ChangeEvent, CommitKind, Cursor, EditorEvents, GestureOverrides, KeyModifiers, LinkPatch, LinkStyle, NodePatch, NodeShape, NotePatch, NoteRect, PointerInput, PointerType, Tool,
} from './canvas/editor.js';
export type { GraphView } from './canvas/view.js';
export { paintScene } from './canvas/paint.js';
export type { DrawCommand, DrawStyle, DrawTag, LinkEnd, LinkLook, Scene, SceneRole } from './canvas/scene.js';
export { DARK_THEME, LIGHT_THEME } from './canvas/theme.js';
export type { Theme, ThemeOption } from './canvas/theme.js';
export { setTextMeasurer } from './core/text.js';
export type { TextMeasurer } from './core/text.js';
export { randomGraphData } from './core/graph.js';
export { GRAPH_FORMAT_PROMPT, cleanAIText, graphFormatPrompt, loadFromAIText } from './core/ai.js';
export type { AIGraphResult, AIGraphType } from './core/ai.js';
export { graphToText, parseDefinition, parseText } from './core/format.js';
export type { TextOptions } from './core/format.js';
export { graphToMermaid } from './core/mermaid.js';
export { graphToDot } from './core/dot.js';
export type { AttachedNote, GraphData, LinkData, NodeData, NodeId, NoteData, Selection, ContextMenuInfo } from './core/types.js';
export type { GraphHandle, GraphProps } from './react/shared.js';
