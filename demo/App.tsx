import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  FlowChart, ForceGraph, randomGraphData, DEFAULT_FORCES,
  type FlowChartHandle, type ForceGraphHandle, type FlowIssue, type RunState, type GraphData, type GraphHandle, type NodeData, type NodeId, type Selection, type ContextMenuInfo,
} from '../src';

// To add another kind of graph: extend Mode, add an entry to TABS, and add its canvas to `views` in App.
type Mode = 'force' | 'flowchart';

const KINDS: [string, string][] = [['', 'Process'], ['start', 'Start'], ['end', 'End'], ['decision', 'Decision'], ['io', 'Input / output']];

const DEFAULT_COUNT = 5;
const NO_SELECTION: Selection = { node: null, link: null, nodes: [] };

// Link weights are distances; node weights are costs for a traversal to play with
const WEIGHTED_EXAMPLE = `S [0]
A [2]
B [3]
S - A [7]
S - B [2]
A - B [3]
A - C [1]
B - D [5]
C - T [4]
D - T [2]
C - D [6]`;

// The Skip link jumps over the middle steps and has to bend around them
const ROUTING_EXAMPLE = `Start :: start
Start -> Load
Load -> Check
Check :: decision
Check -> Save | Yes
Check -> Fail | No
Save -> Done
Fail -> Done
Done :: end
Start -> Done | Skip`;

function Section({ title, open = true, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details className="section" open={open}>
      <summary>{title}</summary>
      <div className="section__body">{children}</div>
    </details>
  );
}

function Slider({ label, value, min, max, step = 1, format, onChange }: {
  label: string; value: number; min: number; max: number; step?: number;
  format?: (v: number) => string; onChange: (v: number) => void;
}) {
  return (
    <label className="slider">
      <span className="slider__head">
        {label}<span className="slider__value">{format ? format(value) : value}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={e => onChange(+e.target.value)} />
    </label>
  );
}

const SHORTCUTS: [string, string][] = [
  ['Shift + drag', 'Link node to node'],
  ['Right-click', 'Context menu (add, rename, delete...)'],
  ['Ctrl + click', 'Add / remove node from selection'],
  ['Ctrl + drag', 'Box-select nodes'],
  ['Ctrl + A', 'Select all'],
  ['Esc', 'Clear selection'],
  ['Delete', 'Remove selection'],
  ['F2', 'Rename node'],
  ['D', 'Toggle arrow'],
  ['R', 'Reverse edge'],
  ['Wheel', 'Zoom'],
  ['Drag', 'Move node / pan'],
  ['Double-click', 'Pin node (force) or rename (flowchart); add node on empty space'],
];
const FORCE_SHORTCUTS: [string, string][] = [
  ['W', 'Set weight of selected link / node'],
];
const FLOW_SHORTCUTS: [string, string][] = [
  ['K', 'Cycle node kind'],
  ['L', 'Label selected edge (or double-click it)'],
];

interface GraphTab {
  id: Mode;
  label: string;
  shortcuts: [string, string][];
}

const TABS: GraphTab[] = [
  { id: 'force', label: 'Node graph', shortcuts: [...SHORTCUTS, ...FORCE_SHORTCUTS] },
  { id: 'flowchart', label: 'Flowchart', shortcuts: [...SHORTCUTS, ...FLOW_SHORTCUTS] },
];

export function App() {
  const force = useRef<ForceGraphHandle>(null);
  const flow = useRef<FlowChartHandle>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  // Each mode keeps its own graph for the session; switching modes doesn't carry data across
  const [forceData, setForceData] = useState(() => randomGraphData(DEFAULT_COUNT));
  const [flowData, setFlowData] = useState<GraphData>({ nodes: [], links: [] });
  const [forces, setForces] = useState(DEFAULT_FORCES);
  const [physics, setPhysics] = useState(true);
  const [count, setCount] = useState(DEFAULT_COUNT);
  const [definition, setDefinition] = useState('');
  const [selection, setSelection] = useState<Selection>(NO_SELECTION);
  const [menu, setMenu] = useState<ContextMenuInfo | null>(null);
  const [edits, setEdits] = useState(0);
  const [directed, setDirected] = useState(true);
  const [mode, setMode] = useState<Mode>('force');
  const [json, setJson] = useState<string | null>(null); // null = hidden
  const [helpOpen, setHelpOpen] = useState(false);
  const [grid, setGrid] = useState(10);
  const [popupOn, setPopupOn] = useState(true);
  const [popup, setPopup] = useState<{ id: NodeId; x: number; y: number } | null>(null);
  const [issues, setIssues] = useState<FlowIssue[] | null>(null);
  const [run, setRun] = useState<RunState | null>(null);
  const [playing, setPlaying] = useState(false);
  const [dataText, setDataText] = useState('');
  const [dataError, setDataError] = useState<string | null>(null);

  // Whichever graph component is currently mounted
  const api = () => (mode === 'flowchart' ? flow.current : force.current);

  const data = mode === 'force' ? forceData : flowData;
  const setData = mode === 'force' ? setForceData : setFlowData;

  // The two modes are separate components, so the mode being left saves its graph and the other one restores its own.
  const switchMode = (next: Mode) => {
    if (next === mode) return;
    const current = api()?.getData();
    if (current) setData(current);
    setIssues(null);
    setRun(null);
    setPlaying(false);
    setSelection(NO_SELECTION);
    setMenu(null);
    setPopup(null);
    setMode(next);
  };

  // Auto-play walks the chart until it ends or reaches a fork, where the user chooses a branch
  useEffect(() => {
    if (!playing) return;
    if (!run || run.status === 'waiting' || run.status === 'done' || run.status === 'stuck') { setPlaying(false); return; }
    const t = setTimeout(() => flow.current?.runStep(), 800);
    return () => clearTimeout(t);
  }, [playing, run]);

  const nodeDataJson = selection.node?.data ? JSON.stringify(selection.node.data, null, 2) : '';
  useEffect(() => {
    setDataText(nodeDataJson);
    setDataError(null);
  }, [selection.node?.id, nodeDataJson]);

  const applyNodeData = () => {
    if (!selection.node) return;
    try {
      const parsed = dataText.trim() ? JSON.parse(dataText) : null;
      if (parsed !== null && (typeof parsed !== 'object' || Array.isArray(parsed))) throw new Error('Data must be a JSON object');
      api()?.updateNode(selection.node.id, { data: parsed });
      setDataError(null);
    } catch (err) {
      setDataError((err as Error).message);
    }
  };

  const stringify = (d?: GraphData) => JSON.stringify(d ?? api()?.getData(), null, 2);

  const attempt = (fn: () => void, what: string) => {
    try { fn(); } catch (err) { alert(`${what}: ${(err as Error).message}`); }
  };

  const generate = () => setData(randomGraphData(Math.min(5000, Math.max(1, count || DEFAULT_COUNT))));

  const saveFile = () => {
    const blob = new Blob([stringify()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'graph.json';
    a.click();
  };

  const status = useMemo(() => {
    if (selection.link) return `Edge ${selection.link.source} ${selection.link.directed ? '→' : '–'} ${selection.link.target}`;
    if (selection.node) return `Node ${selection.node.label}`;
    return 'Nothing selected';
  }, [selection]);

  const setForce = (key: keyof typeof forces) => (v: number) => setForces({ ...forces, [key]: v });

  const shared = {
    data,
    onChange: (d: GraphData) => {
      setEdits(n => n + 1);
      setIssues(null);
      setJson(j => (j === null ? j : stringify(d)));
    },
    onSelectionChange: (s: Selection) => {
      setSelection(s);
      setPopup(p => (p && s.node?.id === p.id ? p : null));
    },
    // The library only reports clicks; showing a popup is the app's choice
    onNodeClick: popupOn ? (node: NodeData, pos: { x: number; y: number }) => setPopup({ id: node.id, ...pos }) : undefined,
    onContextMenu: (info: ContextMenuInfo) => { setPopup(null); setMenu(info); },
  };

  // Right-click menu: the actions that used to live in the Edit section
  const menuItems = (m: ContextMenuInfo): ([string, () => void] | 'sep' | { title: string } | [string, () => void, 'danger'])[] => {
    const h = api();
    if (!h) return [];
    if (selection.nodes.length > 1) {
      return [{ title: `${selection.nodes.length} nodes` }, ['Select all', () => h.selectAll()],
        'sep', [`Delete ${selection.nodes.length} nodes`, () => h.deleteSelected(), 'danger']];
    }
    if (m.node) {
      return [
        { title: m.node.label ?? String(m.node.id) },
        ['Rename', () => h.renameSelected()],
        ...(mode === 'force' ? [['Set weight', () => h.weightSelected()] as [string, () => void]] : []),
        ...(mode === 'force' ? [[m.node.kind === 'root' ? 'Unset tree root' : 'Set as tree root', () => force.current?.setRoot(m.node!.id)] as [string, () => void]] : []),
        ['Add linked node', () => h.addNodeAt({ x: m.world.x + 60, y: m.world.y + 40 })],
        'sep', ['Delete node', () => h.deleteSelected(), 'danger'],
      ];
    }
    if (m.link) {
      return [
        { title: `Link ${m.link.source} ${m.link.directed ? '→' : '–'} ${m.link.target}` },
        ...(mode === 'flowchart' ? [['Label…', () => h.labelSelectedEdge()] as [string, () => void]] : []),
        ...(mode === 'force' ? [['Set weight', () => h.weightSelected()] as [string, () => void]] : []),
        ['Toggle arrow', () => h.toggleDirected()],
        ['Reverse direction', () => h.reverseSelectedEdge()],
        'sep', ['Delete link', () => h.deleteSelected(), 'danger'],
      ];
    }
    return [['Add node here', () => h.addNodeAt(m.world)], ['Select all', () => h.selectAll()]];
  };

  const views: Record<Mode, ReactNode> = {
    force:     <ForceGraph ref={force} {...shared} forces={forces} physics={physics} directed={directed} />,
    flowchart: (
      <FlowChart ref={flow} {...shared} grid={grid} directed={directed}
        onRunChange={s => setRun(s.status === 'idle' ? null : s)} />
    ),
  };

  return (
    <>
      {views[mode]}

      <nav className="tabs segmented" role="tablist" aria-label="Graph type">
        {TABS.map(t => (
          <button key={t.id} role="tab" aria-selected={mode === t.id} className={mode === t.id ? 'is-active' : ''}
            onClick={() => switchMode(t.id)}>{t.label}</button>
        ))}
      </nav>

      <button className={`btn help-toggle${helpOpen ? ' is-active' : ''}`} aria-expanded={helpOpen}
        onClick={() => setHelpOpen(o => !o)}>Shortcuts</button>
      {helpOpen && (
        <aside className="help">
          <dl className="shortcuts">
            {(TABS.find(t => t.id === mode)?.shortcuts ?? []).map(([key, what]) => (
              <div key={key} className="shortcuts__row">
                <dt><kbd>{key}</kbd></dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </aside>
      )}

      <aside className="panel">
        <header className="panel__header">
          <h1 className="panel__title">{TABS.find(t => t.id === mode)?.label}</h1>
          <span className="chip">{edits} edits</span>
        </header>

        <div className="panel__scroll">
          <Section title={mode === 'force' ? 'Physics' : 'Layout'}>
            {mode === 'force' ? (
              <>
                <label className="switch">
                  <input type="checkbox" checked={physics} onChange={e => setPhysics(e.target.checked)} />
                  <span className="switch__track" />
                  Physics enabled
                </label>
                {physics && (
                  <>
                    <Slider label="Repulsion" value={forces.repel} min={0} max={3000} onChange={setForce('repel')} />
                    <Slider label="Link length" value={forces.linkDistance} min={20} max={300} onChange={setForce('linkDistance')} />
                    <Slider label="Link strength" value={forces.linkStrength} min={0} max={0.1} step={0.001}
                      format={v => v.toFixed(3)} onChange={setForce('linkStrength')} />
                    <Slider label="Center pull" value={forces.centerStrength} min={0} max={0.1} step={0.001}
                      format={v => v.toFixed(3)} onChange={setForce('centerStrength')} />
                  </>
                )}
                <div className="grid-2">
                  <button className="btn" onClick={() => force.current?.arrange('force')}>Arrange ✻</button>
                  <button className="btn" onClick={() => force.current?.arrange('circle')}>Arrange ○</button>
                  <button className="btn" onClick={() => force.current?.arrange('tree')}>Arrange tree</button>
                  <button className="btn" onClick={() => force.current?.fitView()}>Fit view</button>
                </div>
              </>
            ) : (
              <>
                <div className="grid-2">
                  <button className="btn" onClick={() => flow.current?.autoLayout('TB')}>Arrange ↓</button>
                  <button className="btn" onClick={() => flow.current?.autoLayout('LR')}>Arrange →</button>
                </div>
                <div className="grid-2">
                  <button className="btn" onClick={() => flow.current?.fitView()}>Fit view</button>
                  <button className="btn" onClick={() => setIssues(flow.current?.validate() ?? null)}>Validate</button>
                </div>
                <label className="switch">
                  <input type="checkbox" checked={grid > 0} onChange={e => setGrid(e.target.checked ? 10 : 0)} />
                  <span className="switch__track" />
                  Snap to grid
                </label>
                {issues && (issues.length ? (
                  <ul className="issues">
                    {issues.map((i, n) => <li key={n} className={`issue issue--${i.level}`}>{i.message}</li>)}
                  </ul>
                ) : <p className="hint-text">No problems found.</p>)}
              </>
            )}
          </Section>

          {mode === 'flowchart' && (
            <Section title="Run">
              <div className="grid-2">
                <button className="btn btn--primary" onClick={() => flow.current?.runStart()}>{run ? 'Restart' : 'Start'}</button>
                <button className="btn" onClick={() => { setPlaying(false); flow.current?.runStop(); }} disabled={!run}>Stop</button>
                <button className="btn" onClick={() => flow.current?.runStep()}
                  disabled={run?.status === 'waiting' || run?.status === 'done' || run?.status === 'stuck'}>Step</button>
                <button className="btn" onClick={() => { if (!run) flow.current?.runStart(); setPlaying(p => !p); }}>
                  {playing ? 'Pause' : 'Play'}
                </button>
              </div>
              {run && (
                <>
                  <p className="hint-text">
                    {run.status === 'done' ? 'Finished at ' : run.status === 'stuck' ? 'Stuck at ' : 'At '}
                    <strong>{run.node?.label}</strong>
                    {run.status === 'waiting' && ' — choose a branch:'}
                  </p>
                  {run.status === 'waiting' && (
                    <div className="choices">
                      {run.choices.map((c, i) => (
                        <button key={i} className="btn" onClick={() => flow.current?.runStep(c.to)}>
                          {c.label || String(c.to)}
                        </button>
                      ))}
                    </div>
                  )}
                  {run.node?.data && <pre className="run-data">{JSON.stringify(run.node.data, null, 2)}</pre>}
                  <p className="hint-text">{run.path.length} steps</p>
                </>
              )}
            </Section>
          )}

          {(selection.node || selection.link) && (
          <Section title={selection.nodes.length > 1 ? `Selected (${selection.nodes.length} nodes)` : 'Selected'}>
            {selection.nodes.length > 1 ? (
              <>
                <p className="hint-text">{selection.nodes.map(n => n.label ?? n.id).join(', ')}</p>
                <button className="btn btn--danger" onClick={() => api()?.deleteSelected()}>Delete {selection.nodes.length} nodes</button>
              </>
            ) : selection.node ? (
              <>
                <label className="field-label">Title
                  <input className="field" value={selection.node.label ?? ''}
                    onChange={e => api()?.updateNode(selection.node!.id, { label: e.target.value })} />
                </label>
                {mode === 'force' && (
                  <label className="field-label">Weight
                    <input className="field" type="number" step="any" value={selection.node.weight ?? ''} placeholder="none"
                      onChange={e => api()?.updateNode(selection.node!.id, { weight: e.target.value === '' ? null : +e.target.value })} />
                  </label>
                )}
                {mode === 'flowchart' && (
                  <label className="field-label">Kind
                    <select className="field" value={KINDS.some(([k]) => k === (selection.node!.kind ?? '')) ? selection.node.kind ?? '' : ''}
                      onChange={e => api()?.updateNode(selection.node!.id, { kind: e.target.value || null })}>
                      {KINDS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
                    </select>
                  </label>
                )}
                {mode === 'force' && (
                  <button className="btn" onClick={() => force.current?.setRoot(selection.node!.id)}>
                    {selection.node.kind === 'root' ? 'Unset tree root' : 'Set as tree root'}
                  </button>
                )}
                <label className="field-label">Data (JSON object)
                  <textarea className="field" spellCheck={false} rows={4} value={dataText}
                    placeholder={'{ "hp": 10, "tags": ["boss"] }'}
                    onChange={e => setDataText(e.target.value)} onBlur={applyNodeData} />
                </label>
                {dataError && <p className="form-error">{dataError}</p>}
                <button className="btn btn--primary" onClick={applyNodeData}>Apply data</button>
              </>
            ) : selection.link ? (
              <>
                {mode === 'flowchart' && (
                  <label className="field-label">Link label
                    <input className="field" value={selection.link.label ?? ''} placeholder="e.g. Yes"
                      onChange={e => api()?.labelSelectedEdge(e.target.value)} />
                  </label>
                )}
                {mode === 'force' && (
                  <label className="field-label">Link weight
                    <input className="field" type="number" step="any" value={selection.link.weight ?? ''} placeholder="none"
                      onChange={e => api()?.weightSelected(e.target.value === '' ? null : +e.target.value)} />
                  </label>
                )}
                <p className="hint-text">Link {selection.link.source} {selection.link.directed ? '→' : '–'} {selection.link.target}</p>
              </>
            ) : null}
          </Section>
          )}

          <Section title="Options">
            <label className="switch">
              <input type="checkbox" checked={popupOn} onChange={e => { setPopupOn(e.target.checked); setPopup(null); }} />
              <span className="switch__track" />
              Show data popup on click
            </label>
            <label className="switch">
              <input type="checkbox" checked={directed} onChange={e => setDirected(e.target.checked)} />
              <span className="switch__track" />
              New edges have arrows
            </label>
          </Section>

          <Section title="Generate">
            <div className="row">
              <input className="field" type="number" min={1} max={5000} value={count} aria-label="Node count"
                onChange={e => setCount(+e.target.value)}
                onKeyDown={e => e.key === 'Enter' && generate()} />
              <button className="btn" onClick={generate}>Random graph</button>
            </div>
            <div className="grid-2">
              {mode === 'force' ? (
                <button className="btn" onClick={() => attempt(() => api()?.loadText(WEIGHTED_EXAMPLE), 'Could not parse')}>Weighted example</button>
              ) : (
                <button className="btn" onClick={() => attempt(() => api()?.loadText(ROUTING_EXAMPLE), 'Could not parse')}>Routing example</button>
              )}
            </div>
          </Section>

          <Section title="Data">
            <textarea className="field" spellCheck={false} rows={6} value={definition}
              onChange={e => setDefinition(e.target.value)}
              placeholder={'A - B\nB -> C | Yes\nD: Title text\nD :: decision\nD = {"hp": 10}\nA @ 0,0   (fixed position)'} />
            <div className="grid-2">
              <button className="btn btn--primary" onClick={() => attempt(() => api()?.loadText(definition), 'Could not parse')}>Apply</button>
              <button className="btn" onClick={() => setDefinition(api()?.toText() ?? '')}>Current as text</button>
            </div>
            <div className="grid-2">
              <button className="btn" onClick={() => fileInput.current?.click()}>Load JSON</button>
              <button className="btn" onClick={saveFile}>Save JSON</button>
            </div>
            <button className="btn" onClick={() => setJson(j => (j === null ? stringify() : null))}>
              {json === null ? 'Show JSON' : 'Hide JSON'}
            </button>
            <input ref={fileInput} type="file" accept=".json" hidden onChange={async e => {
              const file = e.target.files?.[0];
              if (file) {
                const text = await file.text();
                attempt(() => api()?.loadText(text), 'Invalid JSON');
              }
              e.target.value = '';
            }} />
          </Section>
        </div>

        <footer className="panel__footer">
          <span className="panel__status">{status}</span>
        </footer>
      </aside>

      {menu && (
        <>
          <div className="menu-backdrop" onMouseDown={() => setMenu(null)} onContextMenu={e => { e.preventDefault(); setMenu(null); }} />
          <div className="menu" role="menu"
            style={{ left: Math.min(menu.x, window.innerWidth - 190), top: Math.min(menu.y, window.innerHeight - 220) }}>
            {menuItems(menu).map((item, i) => {
              if (item === 'sep') return <div key={i} className="menu__sep" />;
              if (!Array.isArray(item)) return <div key={i} className="menu__title">{item.title}</div>;
              const [label, run, kind] = item;
              return (
                <button key={i} role="menuitem" className={`menu__item${kind ? ` menu__item--${kind}` : ''}`}
                  onClick={() => { setMenu(null); run(); }}>{label}</button>
              );
            })}
          </div>
        </>
      )}

      {popupOn && popup && selection.node?.id === popup.id && (
        <div className="popup" style={{ left: Math.min(popup.x + 14, window.innerWidth - 300), top: Math.min(popup.y + 14, window.innerHeight - 240) }}>
          <div className="popup__head">
            <strong>{selection.node.label}</strong>
            {selection.node.kind && <span className="chip">{selection.node.kind}</span>}
            {selection.node.weight !== undefined && <span className="chip">weight {selection.node.weight}</span>}
            <button className="btn btn--small" onClick={() => setPopup(null)} aria-label="Close">✕</button>
          </div>
          <pre>{selection.node.data ? JSON.stringify(selection.node.data, null, 2) : 'No data'}</pre>
        </div>
      )}

      {json !== null && (
        <aside className="json-panel">
          <div className="json-panel__head">
            <h2>JSON</h2>
            <button className="btn btn--small" onClick={() => setJson(stringify())}>Refresh</button>
            <button className="btn btn--small" onClick={() => navigator.clipboard.writeText(json)}>Copy</button>
            <button className="btn btn--small" onClick={() => setJson(null)}>Close</button>
          </div>
          <pre>{json}</pre>
        </aside>
      )}
    </>
  );
}
