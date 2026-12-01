import { useEffect, useState } from 'react';
import type { FlowChartHandle, RunState } from '../../src';
import { Section } from './ui';

const finished = (run: RunState | null) => run?.status === 'waiting' || run?.status === 'done' || run?.status === 'stuck';

// Drives FlowChart's runner (runStart / runStep / runStop); `run` is reported by the chart's onRunChange
export function RunPanel({ flow, run }: { flow: { current: FlowChartHandle | null }; run: RunState | null }) {
  const [playing, setPlaying] = useState(false);

  // Auto-play walks the chart until it ends or reaches a fork, where the user chooses a branch
  useEffect(() => {
    if (!playing) return;
    if (!run || finished(run)) { setPlaying(false); return; }
    const t = setTimeout(() => flow.current?.runStep(), 800);
    return () => clearTimeout(t);
  }, [playing, run, flow]);

  return (
    <Section title="Run">
      <div className="grid-2">
        <button className="btn btn--primary" onClick={() => flow.current?.runStart()}>{run ? 'Restart' : 'Start'}</button>
        <button className="btn" onClick={() => { setPlaying(false); flow.current?.runStop(); }} disabled={!run}>Stop</button>
        <button className="btn" onClick={() => flow.current?.runStep()} disabled={finished(run)}>Step</button>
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
  );
}
