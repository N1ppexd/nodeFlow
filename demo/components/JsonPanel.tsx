export type DataFormat = 'json' | 'text';

export function JsonPanel({ data, format, onFormat, onRefresh, onClose }: {
  data: string; format: DataFormat; onFormat: (f: DataFormat) => void; onRefresh: () => void; onClose: () => void;
}) {
  return (
    <aside className="json-panel">
      <div className="json-panel__head">
        <h2>Data</h2>
        <div className="segmented">
          {(['text', 'json'] as const).map(f => (
            <button key={f} className={f === format ? 'is-active' : ''} onClick={() => onFormat(f)}>{f}</button>
          ))}
        </div>
        <button className="btn btn--small" onClick={onRefresh}>Refresh</button>
        <button className="btn btn--small" onClick={() => navigator.clipboard.writeText(data)}>Copy</button>
        <button className="btn btn--small" onClick={onClose}>Close</button>
      </div>
      <pre>{data}</pre>
    </aside>
  );
}
