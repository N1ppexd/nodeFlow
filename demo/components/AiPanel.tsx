import { useState } from 'react';
import { cleanAIText, loadFromAIText, type GraphHandle } from '../../src';
import type { Mode } from '../tabs';
import { Section } from './ui';

const STORAGE_KEY = 'nodeflow.backendUrl';
const BACKEND_MODE: Record<Mode, string> = { force: 'graph', flowchart: 'flowchart', mindmap: 'mindmap' };

const readUrl = () => {
  try { return localStorage.getItem(STORAGE_KEY) ?? ''; } catch { return ''; }
};

// Sends a prompt to the user's own nodeFlowBackend (e.g. http://localhost:8787); the browser calls it directly.
export function AiPanel({ mode, api }: { mode: Mode; api: () => GraphHandle | null }) {
  const [url, setUrl] = useState(readUrl);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ message: string; error: boolean } | null>(null);

  const changeUrl = (value: string) => {
    setUrl(value);
    try { localStorage.setItem(STORAGE_KEY, value.trim()); } catch { /* storage unavailable */ }
  };

  const generate = async () => {
    const base = url.trim().replace(/\/+$/, '');
    if (!base || !prompt.trim() || busy) return;
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch(`${base}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, mode: BACKEND_MODE[mode] }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? `Backend returned ${res.status}`);
      const { warnings } = loadFromAIText(body.text);
      api()?.loadText(cleanAIText(body.text));
      setStatus({ message: warnings.length ? `Loaded with warnings: ${warnings.join('; ')}` : 'Graph generated.', error: warnings.length > 0 });
    } catch (err) {
      const msg = err instanceof TypeError ? 'Could not reach the backend. Is it running, and does its ALLOWED_ORIGIN match this page?' : (err as Error).message;
      setStatus({ message: msg, error: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="AI prompt" open={false}>
      <input className="field" type="url" value={url} placeholder="Backend URL, e.g. http://localhost:8787"
        aria-label="Backend URL" spellCheck={false} onChange={e => changeUrl(e.target.value)} />
      {url.trim() ? (
        <>
          <textarea className="field" rows={4} value={prompt} aria-label="Graph prompt"
            placeholder="Describe the graph you want…" onChange={e => setPrompt(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) generate(); }} />
          <button className="btn btn--primary" disabled={busy || !prompt.trim()} onClick={generate}>
            {busy ? 'Generating…' : 'Generate graph'}
          </button>
        </>
      ) : (
        <p className="hint-text">Enter the URL of your nodeFlowBackend to enable prompts. It is stored only in this browser.</p>
      )}
      {status && <p className={status.error ? 'form-error' : 'hint-text'} role="status">{status.message}</p>}
    </Section>
  );
}
