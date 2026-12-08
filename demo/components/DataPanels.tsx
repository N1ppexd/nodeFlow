import { useRef, useState } from 'react';
import { GRAPH_FORMAT_PROMPT, randomGraphData, type GraphData, type GraphHandle } from '../../src';
import { DEFAULT_COUNT, MINDMAP_EXAMPLE, NPC_EXAMPLE, ROUTING_EXAMPLE, WEIGHTED_EXAMPLE } from '../examples';
import { GRAPH_EXAMPLES } from '../graph_examples';
import type { Mode } from '../tabs';
import { DEFINITION_FORMATS, canImport, exportGraph, importGraph, type DefinitionFormat } from '../formats';
import type { DataPreview } from './JsonPanel';
import { Section, Switch } from './ui';

const attempt = (fn: () => void, what: string) => {
  try { fn(); } catch (err) { alert(`${what}: ${(err as Error).message}`); }
};

const AI_MODE_INSTRUCTIONS: Record<Mode, string> = {
  force: 'Create a node graph, not necessarily a flowchart. Apply flowchart-specific rules only if the requested graph is a flowchart.',
  flowchart: 'Create a flowchart. Follow the flowchart-specific rules above.',
  mindmap: 'Create a mind map, not a flowchart. The central node must have kind root (use "Central :: root"); this is an exception to the kinds listed above. Connect all other nodes as a tree using undirected links (-). Do not apply flowchart-specific rules.',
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
        {mode === 'flowchart' && (
          <button className="btn" onClick={() => attempt(() => api()?.loadText(NPC_EXAMPLE), 'Could not parse')}>NPC example</button>
        )}
      </div>
      {mode === 'force' && (
        <div className="row">
          <select className="field" value={classic} aria-label="Example graph" onChange={e => setClassic(e.target.value)}>
            {Object.keys(GRAPH_EXAMPLES).map(name => <option key={name}>{name}</option>)}
          </select>
          <button className="btn" onClick={() => attempt(() => api()?.loadText(GRAPH_EXAMPLES[classic]), 'Could not parse')}>Load</button>
        </div>
      )}
    </Section>
  );
}

// Text format in, text / JSON out: loadText(), toText(), getData()
export function DataPanel({ mode, api, json, setJson, stringify, render }: {
  mode: Mode; api: () => GraphHandle | null; json: DataPreview | null; setJson: (updater: (j: DataPreview | null) => DataPreview | null) => void; stringify: () => string;
  render: () => DataPreview;
}) {
  const [definition, setDefinition] = useState('');
  const [definitionFormat, setDefinitionFormat] = useState<DefinitionFormat>('text');
  const [copyStatus, setCopyStatus] = useState<{ mode: Mode; message: string; error: boolean } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const editorDialog = useRef<HTMLDialogElement>(null);
  const expandedInput = useRef<HTMLTextAreaElement>(null);

  const copyPrompt = async () => {

    const propmtAddition = 'The example above is a flowchart example; adapt the output to the requested graph type.' +
                            '\nWait for my graph description before generating the graph.';

    const prompt = `${GRAPH_FORMAT_PROMPT}\n\n${AI_MODE_INSTRUCTIONS[mode]}\n${propmtAddition}`;
    try {
      await navigator.clipboard.writeText(prompt);
      setCopyStatus(
        { 
          mode, 
          message: 'Prompt copied.', 
          error: false 
        });
    } catch {
      setCopyStatus(
        { 
          mode, 
          message: 'Could not copy the prompt. Clipboard access requires permission and a secure connection.', 
          error: true 
        });
    }
  };



  const saveFile = () => {
    const blob = new Blob([stringify()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'graph.json';
    a.click();
  };



  const applyDefinition = () => attempt(() => {
    const handle = api();

    if (!handle) return;

    if (canImport(definitionFormat, mode === 'flowchart')) {
      importGraph(handle, definitionFormat, definition);
    }

  }, 'Could not parse');



  const currentDefinition = () => attempt(() => {
    const handle = api();
    if (!handle) return;
    setDefinition(exportGraph(definitionFormat, handle.getData()));
  }, 'Could not export');


  const formatSelector = (label: string) => (
    <select className="field" aria-label={label} value={definitionFormat}
      onChange={e => {
        const value = e.target.value;
        const format = DEFINITION_FORMATS.find(f => f === value);
        if (format) setDefinitionFormat(format);
      }}>
      <option value="text">Text / JSON</option>
      <option value="mermaid">Mermaid</option>
      <option value="dot">DOT</option>
    </select>
  );


  const placeholder = definitionFormat === 'mermaid' ? 'flowchart TB\nA([Start]) --> B{Ready?}\nB -->|Yes| C([Done])'
    : definitionFormat === 'dot' ? 'digraph {\n  A [label="Start", shape=oval];\n  A -> B [label="Next"];\n}'
      : 'A - B\nB -> C | Yes\nD: Title text\nD :: decision\nD = {"hp": 10}\nA @ 0,0   (fixed position)';
  const importDisabled = !canImport(definitionFormat, mode === 'flowchart');



  return (
    <Section title="Data">
      <button className="btn" onClick={copyPrompt}>
        Copy AI prompt
      </button>
      <p className="hint-text">
        Paste the prompt into an AI chat, describe your graph, then paste its plain text reply below and click Apply.
      </p>
      {copyStatus?.mode === mode && <p className={copyStatus.error ? 'form-error' : 'hint-text'} role="status">{copyStatus.message}</p>}
      {formatSelector('Data format')}
      <textarea className="field" spellCheck={false} rows={6} value={definition}
        onChange={e => setDefinition(e.target.value)}
        placeholder={placeholder} />
      <button className="btn" onClick={() => { editorDialog.current?.showModal(); expandedInput.current?.focus(); }}>
        Expand editor
      </button>
      <div className="grid-2">
        <button className="btn btn--primary" disabled={importDisabled} onClick={applyDefinition}>Apply</button>
        <button className="btn" onClick={currentDefinition}>Current as {definitionFormat}</button>
      </div>
      {definitionFormat !== 'text' && <p className="hint-text">
        Diagram export omits IDs and nodeFlow-specific data. Use JSON for lossless storage.
      </p>}
      {mode !== 'flowchart' && definitionFormat !== 'text' && <p className="hint-text">
        Mermaid and DOT import is available in Flowchart mode.
      </p>}
      <div className="grid-2">
        <button className="btn" onClick={() => fileInput.current?.click()}>
          Load JSON
        </button>
        <button className="btn" onClick={saveFile}>
          Save JSON
        </button>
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
      <dialog ref={editorDialog} className="data-editor" aria-labelledby="data-editor-title">
        <div className="data-editor__head">
          <h2 id="data-editor-title">
            Edit graph data
          </h2>
          <button className="btn btn--small" onClick={() => editorDialog.current?.close()}>
            Close
          </button>
        </div>
        <div className="data-editor__body">
          {formatSelector('Editor format')}
          <textarea ref={expandedInput} className="field data-editor__input" aria-label="Graph data"
            spellCheck={false} value={definition} onChange={e => setDefinition(e.target.value)} placeholder={placeholder} />
          {importDisabled &&
            <p className="hint-text">
              Mermaid and DOT import is available in Flowchart mode.
            </p>}
          <div className="data-editor__actions">
            <button className="btn" onClick={currentDefinition}>
              Current as {definitionFormat}
            </button>
            <button className="btn btn--primary" disabled={importDisabled} onClick={applyDefinition}>
              Apply
            </button>
          </div>
        </div>
      </dialog>
    </Section>
  );
}
