import { useState } from 'react';
import { TABS, type Mode } from '../tabs';
import { Switch } from './ui';

// Graph-type tabs (top centre), the canvas theme switch and the shortcuts popover (top right)
export function TopBar({ mode, onSwitch, light, setLight }: {
  mode: Mode; onSwitch: (m: Mode) => void; light: boolean; setLight: (on: boolean) => void;
}) {
  const [helpOpen, setHelpOpen] = useState(false);
  return (
    <>
      <nav className="tabs segmented" role="tablist" aria-label="Graph type">
        {TABS.map(t => (
          <button key={t.id} role="tab" aria-selected={mode === t.id} className={mode === t.id ? 'is-active' : ''}
            onClick={() => onSwitch(t.id)}>{t.label}</button>
        ))}
      </nav>

      <div className="top-actions">
        <div className="segmented" role="group" aria-label="Canvas theme">
          <Switch checked={light} onChange={() => setLight(!light)}>
            {light ? 'Light' : 'Dark'}
          </Switch>
        </div>
        <button className={`btn help-toggle${helpOpen ? ' is-active' : ''}`} aria-expanded={helpOpen}
          onClick={() => setHelpOpen(o => !o)}>Shortcuts</button>
      </div>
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
