import type { NodeData } from '../../src';

// Shown by the demo when the library reports onNodeClick; the library itself never renders UI
export function NodePopup({ node, x, y, onClose }: { node: NodeData; x: number; y: number; onClose: () => void }) {
  return (
    <div className="popup" style={{ left: Math.min(x + 14, window.innerWidth - 300), top: Math.min(y + 14, window.innerHeight - 240) }}>
      <div className="popup__head">
        <strong>{node.label}</strong>
        {node.kind && <span className="chip">{node.kind}</span>}
        {node.weight !== undefined && <span className="chip">weight {node.weight}</span>}
        <button className="btn btn--small" onClick={onClose} aria-label="Close">✕</button>
      </div>
      <pre>{node.data ? JSON.stringify(node.data, null, 2) : 'No data'}</pre>
    </div>
  );
}
