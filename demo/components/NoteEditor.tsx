import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AttachedNote, NoteRect } from '../../src';

// A text field laid over the note being edited (the library reports onNoteEdit; the field is the app's own).
// Clicking elsewhere, zooming or Ctrl+Enter saves, Esc cancels, and saving an empty note removes it.
export function NoteEditor({ note, rect, onSave, onClose }: {
  note: AttachedNote; rect: NoteRect; onSave: (text: string) => void; onClose: () => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(note.text);
  const done = useRef(false);

  const finish = (save: boolean) => {
    if (done.current) return; // closing also blurs the field
    done.current = true;
    if (save && text !== note.text) onSave(text);
    onClose();
  };

  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, []);

  // Grows with the text, like the note itself
  useLayoutEffect(() => {
    const el = field.current!;
    el.style.height = '0';
    el.style.height = `${Math.max(rect.height, el.scrollHeight + 2)}px`;
  }, [text, rect.height]);

  useEffect(() => {
    const onWheel = (e: WheelEvent) => { if (e.target !== field.current) field.current?.blur(); };
    window.addEventListener('wheel', onWheel);
    return () => window.removeEventListener('wheel', onWheel);
  }, []);

  return (
    <textarea ref={field} className="note-editor" aria-label="Note text" value={text}
      style={{ left: rect.x, top: rect.y, width: Math.max(rect.width, 170 * rect.scale), fontSize: 11 * rect.scale }}
      onChange={e => setText(e.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={e => {
        if (e.key === 'Escape') finish(false);
        else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) finish(true);
      }} />
  );
}
