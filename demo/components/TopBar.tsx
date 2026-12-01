import { useState } from 'react';
import { TABS, type Mode } from '../tabs';

// Graph-type tabs (top centre) and the shortcuts popover (top right)
export function TopBar({ mode, onSwitch }: { mode: Mode; onSwitch: (m: Mode) => void }) {
  const [helpOpen, setHelpOpen] = useState(false);
  return (
    <>
      <nav className="tabs segmented" role="tablist" aria-label="Graph type">
        {TABS.map(t => (
          <button key={t.id} role="tab" aria-selected={mode === t.id} className={mode === t.id ? 'is-active' : ''}
            onClick={() => onSwitch(t.id)}>{t.label}</button>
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
    </>
  );
}
