import type { AIGraphType } from '../src';
// To add another kind of graph: extend Mode, add an entry to TABS, and add its canvas to `views` in App.
export type Mode = 'force' | 'flowchart' | 'mindmap';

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

export const TABS: GraphTab[] = [
  { id: 'force', label: 'Node graph', shortcuts: [...COMMON_SHORTCUTS, ['W', 'Set weight of selected link / node']] },
  {
    id: 'flowchart', label: 'Flowchart',
    shortcuts: [...COMMON_SHORTCUTS, ['Drag link', 'Move a link segment'], ['Drag endpoint', 'Change the selected link attachment side'], ['U', 'Reset selected link route'], ['K', 'Cycle node kind'], ['L', 'Label selected edge (or double-click it)']],
  },
  { id: 'mindmap', label: 'Mind map', shortcuts: [...COMMON_SHORTCUTS, ['Drag node', 'Move node with its children'], ['Alt + drag node', 'Move only that node'], ['Right-click node', 'Add child, rename, make root']] },
];

export const tabLabel = (mode: Mode) => TABS.find(t => t.id === mode)?.label;

// The graph type each tab asks an AI for (prompt and backend `mode`)
export const AI_GRAPH_TYPE: Record<Mode, AIGraphType> = { force: 'graph', flowchart: 'flowchart', mindmap: 'mindmap' };
