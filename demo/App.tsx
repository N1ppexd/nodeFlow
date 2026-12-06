import { useRef, useState, type ReactNode } from 'react';
import {
  FlowChart, NodeGraph, randomGraphData, graphToText, graphToMermaid, graphToDot, DEFAULT_FORCES, ROOT_KIND,
  type FlowChartHandle, type NodeGraphHandle, type FlowIssue, type RunState, type GraphData, type GraphHandle,
  type NodeData, type NodeId, type Selection, type ContextMenuInfo, type NodeShapeKind, type NodeStyle, type LinkStyle,
} from '../src';
import { TABS, tabLabel, type Mode } from './tabs';
import { DEFAULT_COUNT, newMindMap } from './examples';
import { TopBar } from './components/TopBar';
import { ContextMenu } from './components/ContextMenu';
import { NodePopup } from './components/NodePopup';
import { JsonPanel, type DataFormat, type DataPreview } from './components/JsonPanel';
import { RunPanel } from './components/RunPanel';
import { ForceLayoutPanel, FlowLayoutPanel, LinkStylePanel, MindMapPanel, NodeStylePanel } from './components/LayoutPanel';
import { SelectedPanel } from './components/SelectedPanel';
import { DataPanel, GeneratePanel, OptionsPanel } from './components/DataPanels';

const NO_SELECTION: Selection = { node: null, link: null, nodes: [] };

// The graph components are used in the `views` map below; everything else in the demo (panels, menu, popup)
// lives in ./components and only talks to the graph through its ref handle.
export function App() {
  // Handles to the mounted graph components (load, getData, arrange, updateNode, ...)
  const force = useRef<NodeGraphHandle>(null);
  const flow = useRef<FlowChartHandle>(null);
  const mind = useRef<NodeGraphHandle>(null);

  const [mode, setMode] = useState<Mode>('force');
  // Each mode keeps its own graph for the session; switching modes doesn't carry data across
  const [forceData, setForceData] = useState(() => randomGraphData(DEFAULT_COUNT));
  const [flowData, setFlowData] = useState<GraphData>({ nodes: [], links: [] });
  const [mindData, setMindData] = useState<GraphData>(newMindMap);

  // Props of the graph components
  const [forces, setForces] = useState(DEFAULT_FORCES);
  const [physics, setPhysics] = useState(true);
  const [nodeShape, setNodeShape] = useState<NodeShapeKind>('circle');
  const [nodeStyle, setNodeStyle] = useState<NodeStyle>('filled');
  const [mindShape, setMindShape] = useState<NodeShapeKind>('rounded');
  const [mindStyle, setMindStyle] = useState<NodeStyle>('filled');
  const [nodeColor, setNodeColor] = useState<string>();
  const [nodeRadius, setNodeRadius] = useState(1);
  const [showLabels, setShowLabels] = useState(true);
  const [linkStyle, setLinkStyle] = useState<LinkStyle>({});
  const [mindRadius, setMindRadius] = useState(1);
  const [mindLabels, setMindLabels] = useState(true);
  const [mindColor, setMindColor] = useState<string>();
  const [grid, setGrid] = useState(10);
  const [directed, setDirected] = useState(true);

  // State reported back by the graph components' callbacks
  const [selection, setSelection] = useState<Selection>(NO_SELECTION);
  const [menu, setMenu] = useState<ContextMenuInfo | null>(null);
  const [popup, setPopup] = useState<{ id: NodeId; x: number; y: number } | null>(null);
  const [run, setRun] = useState<RunState | null>(null);
  const [edits, setEdits] = useState(0);

  // Demo-only UI state
  const [popupOn, setPopupOn] = useState(true);
  const [issues, setIssues] = useState<FlowIssue[] | null>(null);
  const [json, setJson] = useState<DataPreview | null>(null); // null = hidden
  const [format, setFormat] = useState<DataFormat>('text');

  // Whichever graph component is currently mounted. A node graph with a root arranges as a tree after loading, otherwise it settles with the force layout (`arrange('force')`; pinned nodes, e.g. those with `@ x,y`, stay put).
  const api = (): GraphHandle | null => {
    if (mode === 'flowchart') return flow.current;
    const h = mode === 'force' ? force.current : mind.current;
    return h && {
      ...h,
      loadText: (text: string) => {
        h.loadText(text);
        const rooted = h.getData().nodes.some(n => n.kind === ROOT_KIND);
        h.arrange(rooted ? 'tree' : 'force');
        h.fitView();
      },
    };
  };

  const data = { force: forceData, flowchart: flowData, mindmap: mindData }[mode];
  const setData = { force: setForceData, flowchart: setFlowData, mindmap: setMindData }[mode];
  const stringify = (d?: GraphData) => JSON.stringify(d ?? api()?.getData(), null, 2);
  const render = (f: DataFormat = format, d?: GraphData): DataPreview => {
    try {
      const graph = d ?? api()?.getData();
      if (!graph) return { error: 'Could not display data: graph is not ready.' };
      return { text: f === 'text' ? graphToText(graph)
        : f === 'json' ? stringify(graph)
        : f === 'mermaid' ? graphToMermaid(graph) : graphToDot(graph) };
    } catch (error) {
      return { error: `Could not display ${f}: ${error instanceof Error ? error.message : String(error)}` };
    }
  };

  // The two modes are separate components, so the mode being left saves its graph and the other one restores its own.
  const switchMode = (next: Mode) => {
    if (next === mode) return;
    const current = api()?.getData();
    if (current) setData(current);
    setIssues(null);
    setRun(null);
    setSelection(NO_SELECTION);
    setMenu(null);
    setPopup(null);
    setMode(next);
  };

  // Props both components share
  const shared = {
    data,
    linkStyle,
    onChange: (d: GraphData) => {
      setEdits(n => n + 1);
      setIssues(null);
      setJson(j => (j === null ? j : render(format, d)));
    },
    onSelectionChange: (s: Selection) => {
      setSelection(s);
      setPopup(p => (p && s.node?.id === p.id ? p : null));
    },
    // The library only reports clicks and right-clicks; showing a popup or menu is the app's choice
    onNodeClick: popupOn ? (node: NodeData, pos: { x: number; y: number }) => setPopup({ id: node.id, ...pos }) : undefined,
    onContextMenu: (info: ContextMenuInfo) => { setPopup(null); setMenu(info); },
  };

  // NodeGraph takes `forces`, `physics` and `directed`; FlowChart takes `grid`, `directed` and run callbacks.
  const views: Record<Mode, ReactNode> = {
    force: <NodeGraph ref={force} {...shared} forces={forces} physics={physics} nodeShape={nodeShape} nodeStyle={nodeStyle} nodeColor={nodeColor} nodeRadiusScale={nodeRadius} showLabels={showLabels} directed={directed} />,
    flowchart: (
      <FlowChart ref={flow} {...shared} grid={grid} directed={directed}
        onRunChange={s => setRun(s.status === 'idle' ? null : s)} />
    ),
    mindmap: <NodeGraph ref={mind} {...shared} physics={false} requireRoot nodeShape={mindShape} nodeStyle={mindStyle} nodeColor={mindColor} nodeRadiusScale={mindRadius} showLabels={mindLabels} directed={false} />,
  };

  const status = selection.link
    ? `Edge ${selection.link.source} ${selection.link.directed ? '→' : '-'} ${selection.link.target}`
    : selection.node ? `Node ${selection.node.label}` : 'Nothing selected';

  return (
    <>
      {views[mode]}
      <TopBar mode={mode} onSwitch={switchMode} />

      <aside className="panel">
        <header className="panel__header">
          <h1 className="panel__title">{tabLabel(mode)}</h1>
          <span className="chip">{edits} edits</span>
        </header>

        <div className="panel__scroll">
          {mode === 'force' && <ForceLayoutPanel force={force} forces={forces} setForces={setForces} physics={physics} setPhysics={setPhysics} />}
          {mode === 'force' && <NodeStylePanel shape={nodeShape} setShape={setNodeShape} style={nodeStyle} setStyle={setNodeStyle} color={nodeColor} setColor={setNodeColor} radius={nodeRadius} setRadius={setNodeRadius} labels={showLabels} setLabels={setShowLabels} />}
          {mode === 'mindmap' && <NodeStylePanel shape={mindShape} setShape={setMindShape} style={mindStyle} setStyle={setMindStyle} color={mindColor} setColor={setMindColor} radius={mindRadius} setRadius={setMindRadius} labels={mindLabels} setLabels={setMindLabels} />}
          {mode === 'flowchart' && <FlowLayoutPanel flow={flow} grid={grid} setGrid={setGrid} issues={issues} setIssues={setIssues} />}
          {mode === 'mindmap' && <MindMapPanel mind={mind} reset={() => setMindData(newMindMap())} />}
          <LinkStylePanel style={linkStyle} setStyle={setLinkStyle} />
          {mode === 'flowchart' && <RunPanel flow={flow} run={run} />}
          {(selection.node || selection.link) && <SelectedPanel mode={mode} api={api()} selection={selection} />}
          {mode !== 'mindmap' && (
            <OptionsPanel popupOn={popupOn} setPopupOn={on => { setPopupOn(on); setPopup(null); }} directed={directed} setDirected={setDirected} />
          )}
          <GeneratePanel mode={mode} api={api} setData={setData} />
          <DataPanel mode={mode} api={api} json={json} setJson={setJson} stringify={stringify} render={() => render()} />
        </div>

        <footer className="panel__footer">
          <span className="panel__status">{status}</span>
        </footer>
      </aside>

      {menu && <ContextMenu info={menu} mode={mode} api={api()} selection={selection} onClose={() => setMenu(null)} />}
      {popupOn && popup && selection.node?.id === popup.id && (
        <NodePopup node={selection.node} x={popup.x} y={popup.y} onClose={() => setPopup(null)} />
      )}
      {json !== null && (
        <JsonPanel data={json} format={format} onRefresh={() => setJson(render())} onClose={() => setJson(null)}
          onFormat={f => { setFormat(f); setJson(render(f)); }} />
      )}
    </>
  );
}
