import type {
  FlowChartHandle, FlowIssue, Forces, GraphData, GraphHandle, LinkStyle, NodeGraphHandle, RunState, Selection, SequenceDiagramHandle, UmlDiagramHandle,
} from '../../src';
import { isUml, tabLabel, type Mode } from '../tabs';
import type { useNodeAppearance } from '../nodeAppearance';
import type { DataPreview } from './JsonPanel';
import { ForceLayoutPanel, FlowLayoutPanel, LinkStylePanel, MindMapPanel, NodeStylePanel, SequencePanel, UmlLayoutPanel } from './LayoutPanel';
import { RunPanel } from './RunPanel';
import { SelectedPanel } from './SelectedPanel';
import { DataPanel, GeneratePanel, OptionsPanel } from './DataPanels';
import { AiPanel } from './AiPanel';

type Ref<T> = { current: T | null };
type Appearance = ReturnType<typeof useNodeAppearance>;
type State<T> = [T, (value: T) => void];

export interface InspectorProps {
  mode: Mode;
  edits: number;
  selection: Selection;
  /** Whichever graph component is mounted. */
  api: () => GraphHandle | null;
  refs: { force: Ref<NodeGraphHandle>; flow: Ref<FlowChartHandle>; mind: Ref<NodeGraphHandle>; uml: Ref<UmlDiagramHandle>; sequence: Ref<SequenceDiagramHandle> };
  setData: (d: GraphData) => void;
  resetMindMap: () => void;
  // Graph component props, edited here
  forces: State<Forces>;
  physics: State<boolean>;
  forceNodes: Appearance;
  mindNodes: Appearance;
  grid: State<number>;
  flowMaxWidth: State<number>;
  umlMaxWidth: State<number>;
  linkStyle: State<LinkStyle>;
  directed: State<boolean>;
  // Demo state
  issues: State<FlowIssue[] | null>;
  run: RunState | null;
  popupOn: State<boolean>;
  json: DataPreview | null;
  setJson: (updater: (j: DataPreview | null) => DataPreview | null) => void;
  stringify: () => string;
  render: () => DataPreview;
}

// The left sidebar: the current mode's panels, edit count and selection status
export function Inspector(p: InspectorProps) {
  const { mode, selection, api } = p;
  const { force, flow, mind, uml, sequence } = p.refs;
  const [forces, setForces] = p.forces;
  const [physics, setPhysics] = p.physics;
  const [grid, setGrid] = p.grid;
  const [flowMaxWidth, setFlowMaxWidth] = p.flowMaxWidth;
  const [umlMaxWidth, setUmlMaxWidth] = p.umlMaxWidth;
  const [linkStyle, setLinkStyle] = p.linkStyle;
  const [directed, setDirected] = p.directed;
  const [issues, setIssues] = p.issues;
  const [popupOn, setPopupOn] = p.popupOn;

  const status = selection.note ? `Note on ${selection.note.node}` : selection.link
    ? `Edge ${selection.link.source} ${selection.link.directed ? '→' : '-'} ${selection.link.target}`
    : selection.node ? `Node ${selection.node.label}` : 'Nothing selected';

  return (
    <aside className="panel">
      <header className="panel__header">
        <h1 className="panel__title">{tabLabel(mode)}</h1>
        <span className="chip">{p.edits} edits</span>
      </header>

      <div className="panel__scroll">
        {mode === 'force' && <ForceLayoutPanel force={force} forces={forces} setForces={setForces} physics={physics} setPhysics={setPhysics} />}
        {mode === 'force' && <NodeStylePanel appearance={p.forceNodes.appearance} update={p.forceNodes.update} />}
        {mode === 'mindmap' && <NodeStylePanel appearance={p.mindNodes.appearance} update={p.mindNodes.update} />}
        {mode === 'flowchart' && <FlowLayoutPanel flow={flow} grid={grid} setGrid={setGrid} maxWidth={flowMaxWidth} setMaxWidth={setFlowMaxWidth} issues={issues} setIssues={setIssues} />}
        {mode === 'mindmap' && <MindMapPanel mind={mind} reset={p.resetMindMap} />}
        {mode === 'sequence' && <SequencePanel sequence={sequence} messageSelected={!!selection.link} />}
        {isUml(mode) && mode !== 'sequence' && <UmlLayoutPanel uml={uml} grid={grid} setGrid={setGrid} maxWidth={umlMaxWidth} setMaxWidth={setUmlMaxWidth} />}
        <LinkStylePanel style={linkStyle} setStyle={setLinkStyle} />
        {mode === 'flowchart' && <RunPanel flow={flow} run={p.run} />}
        {(selection.node || selection.link || selection.note) && <SelectedPanel mode={mode} api={api()} selection={selection} />}
        <OptionsPanel popupOn={popupOn} setPopupOn={setPopupOn} directed={directed} setDirected={setDirected} />
        <GeneratePanel mode={mode} api={api} setData={p.setData} />
        <AiPanel mode={mode} api={api} />
        <DataPanel mode={mode} api={api} json={p.json} setJson={p.setJson} stringify={p.stringify} render={p.render} />
      </div>

      <footer className="panel__footer">
        <span className="panel__status">{status}</span>
      </footer>
    </aside>
  );
}
