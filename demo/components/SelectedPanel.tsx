import { useEffect, useState } from 'react';
import { ROOT_KIND, type FlowChartHandle, type NodeGraphHandle, type GraphHandle, type Selection } from '../../src';
import { KINDS } from '../examples';
import type { Mode } from '../tabs';
import { Section } from './ui';

// Edits the current selection through the handle (updateNode, labelSelectedEdge, weightSelected, ...)
export function SelectedPanel({ mode, api, selection }: { mode: Mode; api: GraphHandle | null; selection: Selection }) {
  const { node, link, note } = selection;
  const [dataText, setDataText] = useState('');
  const [dataError, setDataError] = useState<string | null>(null);

  const nodeDataJson = node?.data ? JSON.stringify(node.data, null, 2) : '';
  useEffect(() => {
    setDataText(nodeDataJson);
    setDataError(null);
  }, [node?.id, nodeDataJson]);

  const applyNodeData = () => {
    if (!node) return;
    try {
      const parsed = dataText.trim() ? JSON.parse(dataText) : null;
      if (parsed !== null && (typeof parsed !== 'object' || Array.isArray(parsed))) throw new Error('Data must be a JSON object');
      api?.updateNode(node.id, { data: parsed });
      setDataError(null);
    } catch (err) {
      setDataError((err as Error).message);
    }
  };

  const number = (v: string) => (v === '' ? null : +v);

  return (
    <Section title={selection.nodes.length > 1 ? `Selected (${selection.nodes.length} nodes)` : 'Selected'}>
      {selection.nodes.length > 1 ? (
        <>
          <p className="hint-text">{selection.nodes.map(n => n.label ?? n.id).join(', ')}</p>
          <button className="btn btn--danger" onClick={() => api?.deleteSelected()}>Delete {selection.nodes.length} nodes</button>
        </>
      ) : node ? (
        <>
          <label className="field-label">Title
            <input className="field" value={node.label ?? ''} onChange={e => api?.updateNode(node.id, { label: e.target.value })} />
          </label>
          {mode === 'force' && (
            <>
              <label className="field-label">Weight
                <input className="field" type="number" step="any" value={node.weight ?? ''} placeholder="none"
                  onChange={e => api?.updateNode(node.id, { weight: number(e.target.value) })} />
              </label>
              <button className="btn" onClick={() => (api as NodeGraphHandle).setRoot(node.id)}>
                {node.kind === ROOT_KIND ? 'Unset tree root' : 'Set as tree root'}
              </button>
            </>
          )}
          {mode === 'mindmap' && node.kind !== ROOT_KIND && (
            <button className="btn" onClick={() => (api as NodeGraphHandle).setRoot(node.id)}>Make root</button>
          )}
          {mode === 'flowchart' && (
            <label className="field-label">Kind
              <select className="field" value={KINDS.some(([k]) => k === (node.kind ?? '')) ? node.kind ?? '' : ''}
                onChange={e => api?.updateNode(node.id, { kind: e.target.value || null })}>
                {KINDS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
            </label>
          )}
          <button className="btn" onClick={() => { api?.addNote(node.id); api?.editSelectedNote(); }}>Add note</button>
          <label className="field-label">Data (JSON object)
            <textarea className="field" spellCheck={false} rows={4} value={dataText}
              placeholder={'{ "hp": 10, "tags": ["boss"] }'}
              onChange={e => setDataText(e.target.value)} onBlur={applyNodeData} />
          </label>
          {dataError && <p className="form-error">{dataError}</p>}
          <button className="btn btn--primary" onClick={applyNodeData}>Apply data</button>
        </>
      ) : note ? (
        <>
          <label className="field-label">Note on {note.node}
            <textarea className="field" rows={4} value={note.text} onChange={e => api?.editSelectedNote(e.target.value)} />
          </label>
          <button className="btn btn--danger" onClick={() => api?.deleteSelected()}>Delete note</button>
        </>
      ) : link ? (
        <>
          {mode === 'flowchart' && (
            <>
              <label className="field-label">Link label
                <input className="field" value={link.label ?? ''} placeholder="e.g. Yes"
                  onChange={e => api?.labelSelectedEdge(e.target.value)} />
              </label>
              <button className="btn" onClick={() => (api as FlowChartHandle | null)?.resetSelectedRoute()}>Refresh route</button>
              <p className="hint-text">Recalculates the route and removes manual bends and attachment sides.</p>
            </>
          )}
          {mode === 'force' && (
            <label className="field-label">Link weight
              <input className="field" type="number" step="any" value={link.weight ?? ''} placeholder="none"
                onChange={e => api?.weightSelected(number(e.target.value))} />
            </label>
          )}
          <p className="hint-text">Link {link.source} {link.directed ? '→' : '–'} {link.target}</p>
        </>
      ) : null}
    </Section>
  );
}
