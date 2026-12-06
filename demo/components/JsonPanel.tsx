export type DataFormat = 'text' | 'json' | 'mermaid' | 'dot';
export type DataPreview = { text: string; error?: never } | { text?: never; error: string };

export function JsonPanel({ data, format, onFormat, onRefresh, onClose }: {
  data: DataPreview; format: DataFormat; onFormat: (f: DataFormat) => void; onRefresh: () => void; onClose: () => void;
}) {
  const copy = async () => {
    if (data.text === undefined) return;
    try {
      await navigator.clipboard.writeText(data.text);
    } catch {
      alert('Could not copy the data. Clipboard access requires permission and a secure connection.');
    }
  };
  return (
    <aside className="json-panel">
      <div className="json-panel__head">
        <h2>Data</h2>
        <div className="segmented">
          {(['text', 'json', 'mermaid', 'dot'] as const).map(f => (
            <button key={f} className={f === format ? 'is-active' : ''} onClick={() => onFormat(f)}>{f}</button>
          ))}
        </div>
        <div className="json-panel__actions">
          <button className="btn btn--small" onClick={onRefresh}>Refresh</button>
          <button className="btn btn--small" disabled={data.error !== undefined} onClick={copy}>Copy</button>
          <button className="btn btn--small" onClick={onClose}>Close</button>
        </div>
      </div>
      {data.error !== undefined
        ? <p className="json-panel__error form-error" role="alert">{data.error}</p>
        : <pre>{data.text}</pre>}
    </aside>
  );
}
