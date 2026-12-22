import type { FlowChartHandle, FlowIssue, Forces, LinkStyle, NodeGraphHandle, NodeShapeKind, NodeStyle, SequenceDiagramHandle, UmlDiagramHandle } from '../../src';
import type { NodeAppearance } from '../nodeAppearance';
import { Section, Slider, Switch } from './ui';

function Choice<T extends string>({ value, options, onChange }: { value: T; options: T[]; onChange: (v: T) => void }) {
  return (
    <div className="segmented">
      {options.map(o => <button key={o} className={o === value ? 'is-active' : ''} onClick={() => onChange(o)}>{o}</button>)}
    </div>
  );
}

// NodeGraph: the `nodeShape`, `nodeStyle`, `nodeColor`, `nodeRadiusScale` and `showLabels` props (no colour = default, coloured by group)
export function NodeStylePanel({ appearance, update }: { appearance: NodeAppearance; update: (patch: Partial<NodeAppearance>) => void }) {
  const { shape, style, color, radius, maxWidth, labels } = appearance;
  const setShape = (shape: NodeShapeKind) => update({ shape });
  const setStyle = (style: NodeStyle) => update({ style });
  const setColor = (color: string | undefined) => update({ color });
  const setRadius = (radius: number) => update({ radius });
  const setMaxWidth = (maxWidth: number) => update({ maxWidth });
  const setLabels = (labels: boolean) => update({ labels });
  return (
    <Section title="Node style" open={false}>
      <Choice value={shape} options={['circle', 'box', 'rounded']} onChange={setShape} />
      <Choice value={style} options={['filled', 'outline']} onChange={setStyle} />
      {shape === 'circle' && <Slider label="Radius ×" value={radius} min={0.5} max={4} step={0.1} format={v => v.toFixed(1)} onChange={setRadius} />}
      {shape !== 'circle' && <Slider label="Max width" value={maxWidth} min={60} max={400} step={10} format={v => String(v)} onChange={setMaxWidth} />}
      <Switch checked={labels} onChange={setLabels}>Show labels</Switch>
      <Switch checked={color !== undefined} onChange={on => setColor(on ? '#ff5555' : undefined)}>Custom colour</Switch>
      {color !== undefined && <input type="color" className="color-input" value={color} onChange={e => setColor(e.target.value)} />}
    </Section>
  );
}

// The `linkStyle` prop (all graph kinds): colour, thickness, dashing
export function LinkStylePanel({ style, setStyle }: { style: LinkStyle; setStyle: (s: LinkStyle) => void }) {
  const set = (patch: Partial<LinkStyle>) => setStyle({ ...style, ...patch });
  return (
    <Section title="Link style" open={false}>
      <Slider label="Thickness" value={style.width ?? 1} min={0.5} max={6} step={0.5} format={v => v.toFixed(1)} onChange={width => set({ width })} />
      <Switch checked={style.color !== undefined} onChange={on => set({ color: on ? '#8fb4ff' : undefined })}>Custom colour</Switch>
      {style.color !== undefined && <input type="color" className="color-input" value={style.color} onChange={e => set({ color: e.target.value })} />}
      <Switch checked={!!style.dashed} onChange={dashed => set({ dashed })}>Dashed</Switch>
    </Section>
  );
}

// NodeGraph: the `forces` and `physics` props, plus the arrange() handle method
export function ForceLayoutPanel({ force, forces, setForces, physics, setPhysics }: {
  force: { current: NodeGraphHandle | null }; forces: Forces; setForces: (f: Forces) => void;
  physics: boolean; setPhysics: (on: boolean) => void;
}) {
  const set = (key: keyof Forces) => (v: number) => setForces({ ...forces, [key]: v });
  return (
    <Section title="Physics" open={false}>
      <Switch checked={physics} onChange={setPhysics}>Physics enabled</Switch>
      {physics && (
        <>
          <Slider label="Repulsion" value={forces.repel} min={0} max={3000} onChange={set('repel')} />
          <Slider label="Link length" value={forces.linkDistance} min={20} max={300} onChange={set('linkDistance')} />
          <Slider label="Link strength" value={forces.linkStrength} min={0} max={0.1} step={0.001}
            format={v => v.toFixed(3)} onChange={set('linkStrength')} />
          <Slider label="Center pull" value={forces.centerStrength} min={0} max={0.1} step={0.001}
            format={v => v.toFixed(3)} onChange={set('centerStrength')} />
        </>
      )}
      <div className="grid-2">
        <button className="btn" onClick={() => force.current?.arrange('force')}>Arrange ✻</button>
        <button className="btn" onClick={() => force.current?.arrange('circle')}>Arrange ○</button>
        <button className="btn" onClick={() => force.current?.arrange('tree')}>Arrange tree</button>
        <button className="btn" onClick={() => force.current?.arrange('radial')}>Arrange radial</button>
        <button className="btn" onClick={() => force.current?.fitView()}>Fit view</button>
      </div>
    </Section>
  );
}

// Mind map = NodeGraph with physics off; the tree layout fans branches out from the root
export function MindMapPanel({ mind, reset }: { mind: { current: NodeGraphHandle | null }; reset: () => void }) {
  return (
    <Section title="Layout" open={false}>
      <p className="hint-text">Right-click a node to add a child. The root can't be deleted.</p>
      <div className="grid-2">
        <button className="btn" onClick={() => mind.current?.arrange('tree')}>Arrange tree</button>
        <button className="btn" onClick={() => mind.current?.arrange('radial')}>Arrange radial</button>
        <button className="btn" onClick={() => mind.current?.fitView()}>Fit view</button>
        <button className="btn" onClick={reset}>New map</button>
      </div>
    </Section>
  );
}

// SequenceDiagram: addFragment(); there is no layout to choose, since positions follow from the order
export function SequencePanel({ sequence, messageSelected }: { sequence: { current: SequenceDiagramHandle | null }; messageSelected: boolean }) {
  return (
    <Section title="Fragments">
      <p className="hint-text">Select a message to put a fragment around it, then drag more messages in or out. Else starts another branch from the selected message on.</p>
      <div className="grid-2">
        {['loop', 'opt', 'alt', 'else', 'par'].map(kind => (
          <button key={kind} className="btn" disabled={!messageSelected} onClick={() => sequence.current?.addFragment(kind)}>{kind}</button>
        ))}
        <button className="btn" onClick={() => sequence.current?.fitView()}>Fit view</button>
      </div>
    </Section>
  );
}

// UML diagrams: autoLayout() and the `grid` and `nodeMaxWidth` props
export function UmlLayoutPanel({ uml, grid, setGrid, maxWidth, setMaxWidth }: {
  uml: { current: UmlDiagramHandle | null }; grid: number; setGrid: (g: number) => void; maxWidth: number; setMaxWidth: (w: number) => void;
}) {
  return (
    <Section title="Layout" open={false}>
      <p className="hint-text">Drag a node into a container to put it inside, or out of it to take it out. Hold Alt to stretch the container instead.</p>
      <div className="grid-2">
        <button className="btn" onClick={() => uml.current?.autoLayout('TB')}>Arrange ↓</button>
        <button className="btn" onClick={() => uml.current?.autoLayout('LR')}>Arrange →</button>
        <button className="btn" onClick={() => uml.current?.fitView()}>Fit view</button>
      </div>
      <Switch checked={grid > 0} onChange={on => setGrid(on ? 10 : 0)}>Snap to grid</Switch>
      <Slider label="Max width" value={maxWidth} min={100} max={500} step={10} format={v => String(v)} onChange={setMaxWidth} />
    </Section>
  );
}

// FlowChart: autoLayout(), validate() and the `grid` and `nodeMaxWidth` props
export function FlowLayoutPanel({ flow, grid, setGrid, maxWidth, setMaxWidth, issues, setIssues }: {
  flow: { current: FlowChartHandle | null }; grid: number; setGrid: (g: number) => void;
  maxWidth: number; setMaxWidth: (w: number) => void;
  issues: FlowIssue[] | null; setIssues: (i: FlowIssue[] | null) => void;
}) {
  return (
    <Section title="Layout" open={false}>
      <p className="hint-text">Drag a link segment to adjust it, or select a link and drag an endpoint handle to change its attachment side. Manual routes follow connected nodes. Press U or arrange to reset routes.</p>
      <div className="grid-2">
        <button className="btn" onClick={() => flow.current?.autoLayout('TB')}>Arrange ↓</button>
        <button className="btn" onClick={() => flow.current?.autoLayout('LR')}>Arrange →</button>
      </div>
      <div className="grid-2">
        <button className="btn" onClick={() => flow.current?.fitView()}>Fit view</button>
        <button className="btn" onClick={() => setIssues(flow.current?.validate() ?? null)}>Validate</button>
      </div>
      <Switch checked={grid > 0} onChange={on => setGrid(on ? 10 : 0)}>Snap to grid</Switch>
      <Slider label="Max width" value={maxWidth} min={80} max={400} step={10} format={v => String(v)} onChange={setMaxWidth} />
      {issues && (issues.length ? (
        <ul className="issues">
          {issues.map((i, n) => <li key={n} className={`issue issue--${i.level}`}>{i.message}</li>)}
        </ul>
      ) : <p className="hint-text">No problems found.</p>)}
    </Section>
  );
}
