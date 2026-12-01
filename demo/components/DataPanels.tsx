import { useRef, useState } from 'react';
import { randomGraphData, type GraphData, type GraphHandle } from '../../src';
import { DEFAULT_COUNT, MINDMAP_EXAMPLE, ROUTING_EXAMPLE, WEIGHTED_EXAMPLE } from '../examples';
import { GRAPH_EXAMPLES } from '../graph_examples';
import type { Mode } from '../tabs';
import { Section, Switch } from './ui';

const attempt = (fn: () => void, what: string) => {
  try { fn(); } catch (err) { alert(`${what}: ${(err as Error).message}`); }
};

export function OptionsPanel({ popupOn, setPopupOn, directed, setDirected }: {
  popupOn: boolean; setPopupOn: (v: boolean) => void; directed: boolean; setDirected: (v: boolean) => void;
}) {
  return (
    <Section title="Options">
      <Switch checked={popupOn} onChange={setPopupOn}>Show data popup on click</Switch>
      <Switch checked={directed} onChange={setDirected}>New edges have arrows</Switch>
    </Section>
  );
}

// Loads graphs: new `data` objects (random) or text through the handle's loadText()
export function GeneratePanel({ mode, api, setData }: { mode: Mode; api: () => GraphHandle | null; setData: (d: GraphData) => void }) {
  const [count, setCount] = useState(DEFAULT_COUNT);
  const [classic, setClassic] = useState(Object.keys(GRAPH_EXAMPLES)[0]);
  const generate = () => setData(randomGraphData(Math.min(5000, Math.max(1, count || DEFAULT_COUNT))));
  const example = { force: WEIGHTED_EXAMPLE, flowchart: ROUTING_EXAMPLE, mindmap: MINDMAP_EXAMPLE }[mode];
  const exampleLabel = { force: 'Weighted example', flowchart: 'Routing example', mindmap: 'Example map' }[mode];
  return (
    <Section title="Generate">
      {mode !== 'mindmap' && (
        <div className="row">
          <input className="field" type="number" min={1} max={5000} value={count} aria-label="Node count"
            onChange={e => setCount(+e.target.value)}
            onKeyDown={e => e.key === 'Enter' && generate()} />
          <button className="btn" onClick={generate}>Random graph</button>
        </div>
      )}
      <div className="grid-2">
        <button className="btn" onClick={() => attempt(() => api()?.loadText(example), 'Could not parse')}>{exampleLabel}</button>
      </div>
      {mode === 'force' && (
        <div className="row">
          <select className="field" value={classic} aria-label="Classical graph" onChange={e => setClassic(e.target.value)}>
            {Object.keys(GRAPH_EXAMPLES).map(name => <option key={name}>{name}</option>)}
          </select>
          <button className="btn" onClick={() => attempt(() => api()?.loadText(GRAPH_EXAMPLES[classic]), 'Could not parse')}>Load</button>
        </div>
      )}
    </Section>
  );
}

// Text format in, text / JSON out: loadText(), toText(), getData()
export function DataPanel({ api, json, setJson, stringify, render }: {
  api: () => GraphHandle | null; json: string | null; setJson: (updater: (j: string | null) => string | null) => void; stringify: () => string;
  render: () => string;
}) {
  const [definition, setDefinition] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const saveFile = () => {
    const blob = new Blob([stringify()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'graph.json';
    a.click();
  };

  return (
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
      <button className="btn" onClick={() => setJson(j => (j === null ? render() : null))}>
        {json === null ? 'Show data' : 'Hide data'}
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
  );
}
