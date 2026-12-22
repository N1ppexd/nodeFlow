import type { AIGraphType, UmlType } from '../src';
// To add another kind of graph: extend Mode, add an entry to TABS, and add its canvas to `views` in App.
export type Mode = 'force' | 'flowchart' | 'mindmap' | UmlMode;

/** The UML tabs; each shows the component of the same name (see `UML_VIEWS` in App). */
export const UML_MODES = ['class', 'usecase', 'state', 'activity', 'sequence'] as const satisfies UmlType[];
export type UmlMode = typeof UML_MODES[number];
export const isUml = (mode: Mode): mode is UmlMode => (UML_MODES as readonly string[]).includes(mode);

const COMMON_SHORTCUTS: [string, string][] = [
  ['Shift + drag', 'Link node to node'],
  ['Right-click', 'Context menu (add, rename, delete...)'],
  ['Ctrl + click', 'Add / remove node from selection'],
  ['Ctrl + drag', 'Box-select nodes'],
  ['Ctrl + A', 'Select all'],
  ['Ctrl + Z', 'Undo'],
  ['Ctrl + Shift + Z / Ctrl + Y', 'Redo'],
  ['Esc', 'Clear selection'],
  ['Delete', 'Remove selection'],
  ['F2', 'Rename node / edit note'],
  ['N', 'Add a note to the selected node'],
  ['D', 'Toggle arrow'],
  ['R', 'Reverse edge'],
  ['Wheel', 'Zoom'],
  ['Drag', 'Move node or note / pan'],
  ['Double-click', 'Pin node (force) or rename (flowchart); edit note; add node on empty space'],
];

export interface GraphTab {
  id: Mode;
  label: string;
  shortcuts: [string, string][];
}

const ROUTE_SHORTCUTS: [string, string][] = [
  ['Drag link', 'Move a link segment'], ['Drag endpoint', 'Change where the selected link is attached'], ['U', 'Reset selected link route'],
];
const UML_SHORTCUTS: [string, string][] = [
  ...COMMON_SHORTCUTS, ['K', 'Cycle the kind of the selected node or link'], ['M', 'Add a member line to the selected node'],
  ['Double-click', 'Rename, or edit a member line, label or note'], ['L', 'Label selected link (or double-click it)'],
];

export const TABS: GraphTab[] = [
  { id: 'force', label: 'Node graph', shortcuts: [...COMMON_SHORTCUTS, ['W', 'Set weight of selected link / node']] },
  {
    id: 'flowchart', label: 'Flowchart',
    shortcuts: [...COMMON_SHORTCUTS, ['Drag link', 'Move a link segment'], ['Drag endpoint', 'Change the selected link attachment side'], ['U', 'Reset selected link route'], ['K', 'Cycle node kind'], ['L', 'Label selected edge (or double-click it)']],
  },
  { id: 'mindmap', label: 'Mind map', shortcuts: [...COMMON_SHORTCUTS, ['Drag node', 'Move node with its children'], ['Alt + drag node', 'Move only that node'], ['Right-click node', 'Add child, rename, make root']] },
  { id: 'class', label: 'Class', shortcuts: [...UML_SHORTCUTS, ...ROUTE_SHORTCUTS] },
  { id: 'usecase', label: 'Use case', shortcuts: UML_SHORTCUTS },
  { id: 'state', label: 'State', shortcuts: [...UML_SHORTCUTS, ...ROUTE_SHORTCUTS] },
  { id: 'activity', label: 'Activity', shortcuts: [...UML_SHORTCUTS, ...ROUTE_SHORTCUTS] },
  {
    id: 'sequence', label: 'Sequence',
    shortcuts: [...COMMON_SHORTCUTS.filter(([, what]) => what !== 'Toggle arrow'), ['Drag participant', 'Change its place'], ['Drag message', 'Change its place, also into or out of a fragment'],
      ['F', 'Put the selected message in a fragment'], ['K', 'Cycle the kind of what is selected'], ['L', 'Label selected message (or double-click it)']],
  },
];

export const tabLabel = (mode: Mode) => TABS.find(t => t.id === mode)?.label;

// The graph type each tab asks an AI for (prompt and backend `mode`)
export const AI_GRAPH_TYPE: Record<Mode, AIGraphType> = { force: 'graph', flowchart: 'flowchart', mindmap: 'mindmap', class: 'class', usecase: 'usecase', state: 'state', activity: 'activity', sequence: 'sequence' };
