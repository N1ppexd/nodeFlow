import { ROOT_KIND, type ContextMenuInfo, type FlowChartHandle, type NodeGraphHandle, type GraphHandle, type NodeId, type Selection, type SequenceDiagramHandle, type UmlDiagramHandle } from '../../src';
import { isUml, type Mode } from '../tabs';

type Item = [string, () => void] | [string, () => void, 'danger'] | 'sep' | { title: string };

// What the right-click menu offers for the node, link or empty space that was clicked
function menuItems(m: ContextMenuInfo, mode: Mode, h: GraphHandle, selection: Selection): Item[] {
  const force = mode === 'force';
  const mind = mode === 'mindmap';
  if (selection.nodes.length > 1) {
    return [{ title: `${selection.nodes.length} nodes` }, ['Select all', () => h.selectAll()],
      'sep', [`Delete ${selection.nodes.length} nodes`, () => h.deleteSelected(), 'danger']];
  }
  if (m.note) {
    const { node, index, dx } = m.note;
    return [
      { title: 'Note' },
      ['Edit text', () => h.editSelectedNote()],
      ...(dx !== undefined ? [['Move back beside node', () => h.updateNote(node, index, { dx: null, dy: null })] as Item] : []),
      'sep', ['Delete note', () => h.deleteSelected(), 'danger'],
    ];
  }
  const addNote = (id: NodeId): Item => ['Add note', () => { h.addNote(id); h.editSelectedNote(); }];
  if (m.node && mind) {
    const id = m.node.id;
    const isRoot = m.node.kind === ROOT_KIND;
    return [
      { title: m.node.label ?? String(id) },
      ['Add child', () => h.batch(() => { h.addNodeAt({ x: m.world.x + 60, y: m.world.y + 40 }); (h as NodeGraphHandle).arrange('auto'); })],
      addNote(id),
      ['Rename', () => h.renameSelected()],
      ...(isRoot ? [] : [
        ['Make root', () => (h as NodeGraphHandle).setRoot(id)] as Item,
        'sep' as Item, ['Delete branch node', () => h.deleteSelected(), 'danger'] as Item,
      ]),
    ];
  }
  if (m.node) {
    const id = m.node.id;
    return [
      { title: m.node.label ?? String(id) },
      ['Rename', () => h.renameSelected()],
      ...(force ? [
        ['Set weight', () => h.weightSelected()] as Item,
        [m.node.kind === ROOT_KIND ? 'Unset tree root' : 'Set as tree root', () => (h as NodeGraphHandle).setRoot(id)] as Item,
      ] : []),
      ...(isUml(mode) ? [
        ...(mode === 'sequence' || mode === 'usecase' ? [] : [['Add member…', () => (h as UmlDiagramHandle).addMember()] as Item]),
        ['Next kind', () => (h as UmlDiagramHandle).cycleKind()] as Item,
      ] : []),
      ...(mode === 'sequence' ? [] : [['Add linked node', () => h.addNodeAt({ x: m.world.x + 60, y: m.world.y + 40 })] as Item]),
      addNote(id),
      'sep', ['Delete node', () => h.deleteSelected(), 'danger'],
    ];
  }
  if (m.link) {
    return [
      { title: `Link ${m.link.source} ${m.link.directed ? '→' : '–'} ${m.link.target}` },
      force ? ['Set weight', () => h.weightSelected()] : ['Label…', () => h.labelSelectedEdge()],
      ...(isUml(mode) ? [['Next kind', () => (h as UmlDiagramHandle).cycleKind()] as Item] : []),
      ...(mode === 'sequence' ? ['loop', 'opt', 'alt', 'else'].map(k => [k === 'else' ? 'Start else branch here' : `Put in ${k}`, () => (h as SequenceDiagramHandle).addFragment(k)] as Item) : []),
      ...(mode === 'flowchart' || (isUml(mode) && mode !== 'sequence' && mode !== 'usecase') ? [['Refresh route', () => (h as FlowChartHandle | UmlDiagramHandle).resetSelectedRoute()] as Item] : []),
      ...(mode === 'sequence' ? [] : [['Toggle arrow', () => h.toggleDirected()] as Item]),
      ['Reverse direction', () => h.reverseSelectedEdge()],
      'sep', ['Delete link', () => h.deleteSelected(), 'danger'],
    ];
  }
  const history: Item[] = [
    ...(h.canUndo() ? [['Undo', () => h.undo()] as Item] : []),
    ...(h.canRedo() ? [['Redo', () => h.redo()] as Item] : []),
  ];
  return [
    ...(mind ? [] : [['Add node here', () => h.addNodeAt(m.world)] as Item]), ['Select all', () => h.selectAll()],
    ...(history.length ? ['sep' as Item, ...history] : []),
  ];
}

export function ContextMenu({ info, mode, api, selection, onClose }: {
  info: ContextMenuInfo; mode: Mode; api: GraphHandle | null; selection: Selection; onClose: () => void;
}) {
  const items = api ? menuItems(info, mode, api, selection) : [];
  return (
    <>
      <div className="menu-backdrop" onMouseDown={onClose} onContextMenu={e => { e.preventDefault(); onClose(); }} />
      <div className="menu" role="menu"
        style={{ left: Math.min(info.x, window.innerWidth - 190), top: Math.min(info.y, window.innerHeight - 220) }}>
        {items.map((item, i) => {
          if (item === 'sep') return <div key={i} className="menu__sep" />;
          if (!Array.isArray(item)) return <div key={i} className="menu__title">{item.title}</div>;
          const [label, run, kind] = item;
          return (
            <button key={i} role="menuitem" className={`menu__item${kind ? ` menu__item--${kind}` : ''}`}
              onClick={() => { onClose(); run(); }}>{label}</button>
          );
        })}
      </div>
    </>
  );
}
