import { useRef, useState, type ReactNode } from 'react';
import {
  ActivityDiagram, ClassDiagram, FlowChart, NodeGraph, parseText, randomGraphData, SequenceDiagram, StateDiagram, UseCaseDiagram, DEFAULT_FORCES,
  type FlowChartHandle, type NodeGraphHandle, type FlowIssue, type RunState, type GraphData, type GraphHandle,
  type NodeData, type NodeId, type Selection, type ContextMenuInfo, type LinkStyle, type CommitKind,
  type AttachedNote, type NoteRect, type UmlDiagramComponent, type SequenceDiagramHandle, type UmlDiagramHandle,
} from '../src';
import { isUml, UML_MODES, type Mode, type UmlMode } from './tabs';
import { DEFAULT_COUNT, newMindMap, UML_EXAMPLES } from './examples';
import { arrangeOnLoad } from './graphApi';
import { useNodeAppearance } from './nodeAppearance';
import { TopBar } from './components/TopBar';
import { ContextMenu } from './components/ContextMenu';
import { NodePopup } from './components/NodePopup';
import { NoteEditor } from './components/NoteEditor';
import { JsonPanel, type DataPreview } from './components/JsonPanel';
import { exportGraph, type DataFormat } from './formats';
import { Inspector } from './components/Inspector';

/** The component behind each UML tab but the sequence diagram's, which has props and a handle of its own. */
const UML_VIEWS: Record<Exclude<UmlMode, 'sequence'>, UmlDiagramComponent> = { class: ClassDiagram, usecase: UseCaseDiagram, state: StateDiagram, activity: ActivityDiagram };

/** The UML canvases start to the right of the floating sidebar, so diagrams are fitted into the part that is visible. Same as in `.uml-view`. */
const SIDEBAR = 284;

const NO_SELECTION: Selection = { node: null, link: null, note: null, nodes: [] };

// The graph components are used in the `views` map below; everything else in the demo (panels, menu, popup)
// lives in ./components and only talks to the graph through its ref handle.
export function App() {
  // Handles to the mounted graph components (load, getData, arrange, updateNode, ...)
  const force = useRef<NodeGraphHandle>(null);
  const flow = useRef<FlowChartHandle>(null);
  const mind = useRef<NodeGraphHandle>(null);
  const uml = useRef<UmlDiagramHandle>(null);
  const sequence = useRef<SequenceDiagramHandle>(null);

  const [mode, setMode] = useState<Mode>('force');
  // Each mode keeps its own graph for the session; switching modes doesn't carry data across
  const [forceData, setForceData] = useState(() => randomGraphData(DEFAULT_COUNT));
  const [flowData, setFlowData] = useState<GraphData>({ nodes: [], links: [] });
  const [mindData, setMindData] = useState<GraphData>(newMindMap);
  const [umlData, setUmlData] = useState<Record<UmlMode, GraphData>>(
    () => Object.fromEntries(UML_MODES.map(m => [m, parseText(UML_EXAMPLES[m])])) as Record<UmlMode, GraphData>);

  // Props of the graph components
  const [forces, setForces] = useState(DEFAULT_FORCES);
  const [physics, setPhysics] = useState(true);
  const forceNodes = useNodeAppearance('circle');
  const mindNodes = useNodeAppearance('rounded');
  const [linkStyle, setLinkStyle] = useState<LinkStyle>({});
  const [lightTheme, setLightTheme] = useState(false);
  const [grid, setGrid] = useState(10);
  const [flowMaxWidth, setFlowMaxWidth] = useState(200);
  const [umlMaxWidth, setUmlMaxWidth] = useState(260);
  // "New edges have arrows", remembered per tab: off for the node graph and mind map
  const [directedBy, setDirectedBy] = useState<Record<Mode, boolean>>({ force: false, flowchart: true, mindmap: false, class: true, usecase: false, state: true, activity: true, sequence: true });

  // State reported back by the graph components' callbacks
  const [selection, setSelection] = useState<Selection>(NO_SELECTION);
  const [menu, setMenu] = useState<ContextMenuInfo | null>(null);
  const [popup, setPopup] = useState<{ id: NodeId; x: number; y: number } | null>(null);
  const [noteEdit, setNoteEdit] = useState<{ note: AttachedNote; rect: NoteRect } | null>(null);
  const [run, setRun] = useState<RunState | null>(null);
  const [edits, setEdits] = useState(0);

  // Demo-only UI state
  const [popupOn, setPopupOn] = useState(true);
  const [issues, setIssues] = useState<FlowIssue[] | null>(null);
  const [json, setJson] = useState<DataPreview | null>(null); // null = hidden
  const [format, setFormat] = useState<DataFormat>('text');

  // Whichever graph component is currently mounted
  const api = (): GraphHandle | null => {
    if (mode === 'flowchart') return flow.current;
    if (isUml(mode)) return mode === 'sequence' ? sequence.current : uml.current;
    const h = mode === 'force' ? force.current : mind.current;
    return h && arrangeOnLoad(h);
  };

  const directed = directedBy[mode];
  const setDirected = (on: boolean) => setDirectedBy(d => ({ ...d, [mode]: on }));
  // Positions reported by a component are relative to its canvas
  const left = isUml(mode) ? SIDEBAR : 0;
  const data = { force: forceData, flowchart: flowData, mindmap: mindData, ...umlData }[mode];
  const setData = isUml(mode) ? (d: GraphData) => setUmlData(all => ({ ...all, [mode]: d }))
    : { force: setForceData, flowchart: setFlowData, mindmap: setMindData }[mode];
  const stringify = () => exportGraph('json', api()?.getData() ?? { nodes: [], links: [] });
  const render = (f: DataFormat = format, d?: GraphData): DataPreview => {
    try {
      const graph = d ?? api()?.getData();
      if (!graph) return { error: 'Could not display data: graph is not ready.' };
      return { text: exportGraph(f, graph, mode === 'sequence') };
    } catch (error) {
      return { error: `Could not display ${f}: ${error instanceof Error ? error.message : String(error)}` };
    }
  };

  // The modes are separate components, so the mode being left saves its graph and the other one restores its own.
  const switchMode = (next: Mode) => {
    if (next === mode) return;
    const current = api()?.getData();
    if (current) setData(current);
    setIssues(null);
    setRun(null);
    setSelection(NO_SELECTION);
    setMenu(null);
    setPopup(null);
    setNoteEdit(null);
    setMode(next);
  };

  // Props every component shares
  const shared = {
    data,
    linkStyle,
    theme: lightTheme ? 'light' as const : 'dark' as const,
    onChange: (d: GraphData, { kind }: { kind: CommitKind }) => {
      // Moving nodes keeps the edit count and the validation results; the data preview follows every change
      if (kind === 'edit') {
        setEdits(n => n + 1);
        setIssues(null);
      }
      setJson(j => (j === null ? j : render(format, d)));
    },
    onSelectionChange: (s: Selection) => {
      setSelection(s);
      setPopup(p => (p && s.node?.id === p.id ? p : null));
    },
    // The library only reports clicks and right-clicks; showing a popup or menu is the app's choice
    onNodeClick: popupOn ? (node: NodeData, pos: { x: number; y: number }) => setPopup({ id: node.id, x: pos.x + left, y: pos.y }) : undefined,
    onNoteEdit: (note: AttachedNote, rect: NoteRect) => setNoteEdit({ note, rect: { ...rect, x: rect.x + left } }),
    onContextMenu: (info: ContextMenuInfo) => { setPopup(null); setMenu({ ...info, x: info.x + left }); },
  };



  // NodeGraph takes `forces`, `physics` and `directed`; FlowChart takes `grid`, `nodeMaxWidth`, `directed` and run callbacks;
  // the UML diagrams take `grid`, `nodeMaxWidth` and `directed`.
  const umlView = (m: UmlMode) => {
    if (m === 'sequence') return <SequenceDiagram ref={sequence} {...shared} className="uml-view" />;
    const Diagram = UML_VIEWS[m];
    return <Diagram key={m} ref={uml} {...shared} grid={grid} nodeMaxWidth={umlMaxWidth} directed={directed} className="uml-view" />;
  };
  const views: Record<Exclude<Mode, UmlMode>, ReactNode> = {
    force: <NodeGraph ref={force} {...shared} forces={forces} physics={physics} {...forceNodes.props} directed={directed} />,
    flowchart: (
      <FlowChart ref={flow} {...shared} grid={grid} nodeMaxWidth={flowMaxWidth} directed={directed}
        onRunChange={s => setRun(s.status === 'idle' ? null : s)} />
    ),
    mindmap: <NodeGraph ref={mind} {...shared} physics={false} requireRoot {...mindNodes.props} directed={directed} />,
  };




  return (
    <>
      <TopBar mode={mode} onSwitch={switchMode} light={lightTheme} setLight={setLightTheme} />

      {isUml(mode) ? umlView(mode) : views[mode]}

      <Inspector
        mode={mode} edits={edits} selection={selection} api={api} refs={{ force, flow, mind, uml, sequence }}
        setData={setData} resetMindMap={() => setMindData(newMindMap())}
        forces={[forces, setForces]} physics={[physics, setPhysics]} forceNodes={forceNodes} mindNodes={mindNodes}
        grid={[grid, setGrid]} flowMaxWidth={[flowMaxWidth, setFlowMaxWidth]} umlMaxWidth={[umlMaxWidth, setUmlMaxWidth]}
        linkStyle={[linkStyle, setLinkStyle]}
        directed={[directed, setDirected]} issues={[issues, setIssues]} run={run}
        popupOn={[popupOn, on => { setPopupOn(on); setPopup(null); }]}
        json={json} setJson={setJson} stringify={stringify} render={() => render()}
      />

      {menu && <ContextMenu info={menu} mode={mode} api={api()} selection={selection} onClose={() => setMenu(null)} />}
      {popupOn && popup && selection.node?.id === popup.id && (
        <NodePopup node={selection.node} x={popup.x} y={popup.y} onClose={() => setPopup(null)} />
      )}
      {noteEdit && (
        <NoteEditor key={`${noteEdit.note.node}/${noteEdit.note.index}`} {...noteEdit} onClose={() => setNoteEdit(null)}
          onSave={text => {
            const { node, index } = noteEdit.note;
            if (text.trim()) api()?.updateNote(node, index, { text });
            else api()?.removeNote(node, index);
          }} />
      )}
      {json !== null && (
        <JsonPanel data={json} format={format} onRefresh={() => setJson(render())} onClose={() => setJson(null)}
          onFormat={f => { setFormat(f); setJson(render(f)); }} />
      )}
    </>
  );
}
