import { useLayoutEffect, useRef, useState, type FormEvent, type TextareaHTMLAttributes } from 'react';
import type { Log } from '../App';
import { addNote, clearDoneNotes, editNote, noteOrder, removeNote, saveSetting, tickNote, type Note } from '../lib/db';
import { InstallHint } from './InstallHint';
import { Tabs } from './Tabs';

/** A notepad: write something down, tick it off when it's done. What is typed is saved at once, added or not. */
export function Reminders({ log, swap }: { log: Log; swap: (route: string) => void }) {
  const [text, setText] = useState(log.settings.noteDraft);
  const [editing, setEditing] = useState('');
  const [sure, setSure] = useState(false);
  const { open, done } = noteOrder(log.notes);

  const type = (next: string) => {
    setText(next);
    void saveSetting('noteDraft', next);
  };
  const add = async () => {
    if (!text.trim()) return;
    setText('');
    await addNote(text);
  };

  const row = (n: Note) =>
    n.id === editing ? (
      <NoteEditor key={n.id} note={n} close={() => setEditing('')} />
    ) : (
      <li key={n.id} data-done={!!n.done}>
        <button className="tick" aria-label={`Done: ${n.text}`} aria-pressed={!!n.done} onClick={() => tickNote(n.id, !n.done)}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {n.done && <path d="M4 12.5l5.5 5.5L20 7" />}
          </svg>
        </button>
        <button className="note-text" aria-label={`Edit: ${n.text}`} onClick={() => setEditing(n.id)}>
          {n.text}
        </button>
      </li>
    );

  return (
    <main className="page">
      <header className="home-head">
        <div className="bar notes-bar">
          <span className="year">{open.length} to do</span>
        </div>
        <h1>Reminders</h1>
      </header>

      {!log.settings.installHintClosed && <InstallHint />}

      <form
        className="row note-add"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          void add();
        }}
      >
        <GrowingText
          aria-label="New reminder"
          placeholder="Write something down"
          enterKeyHint="done"
          value={text}
          onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            void add();
          }}
        />
        <button className="solid" disabled={!text.trim()}>
          Add
        </button>
      </form>

      {open.length > 0 && <ul className="notes">{open.map(row)}</ul>}
      {done.length > 0 && (
        <section>
          <div className="exercise-head notes-done">
            <h2>Done</h2>
            <button
              className="text"
              onClick={async () => {
                if (!sure) return setSure(true);
                setSure(false);
                await clearDoneNotes();
              }}
            >
              {sure ? `Tap again to delete ${done.length}` : 'Clear done'}
            </button>
          </div>
          <ul className="notes">{done.map(row)}</ul>
        </section>
      )}
      <Tabs at="reminders" swap={swap} />
    </main>
  );
}

function NoteEditor({ note, close }: { note: Note; close: () => void }) {
  const [text, setText] = useState(note.text);
  const [sure, setSure] = useState(false);
  return (
    <li className="note-edit">
      <GrowingText
        aria-label="Edit reminder"
        autoFocus
        value={text}
        onFocus={(e) => e.target.setSelectionRange(text.length, text.length)}
        onChange={(e) => {
          setText(e.target.value);
          void editNote(note.id, e.target.value);
        }}
      />
      <div className="foot-row">
        <button className="text" onClick={() => (sure ? removeNote(note.id) : setSure(true))}>
          {sure ? 'Tap again to delete' : 'Delete'}
        </button>
        <button className="text" onClick={close}>
          Close
        </button>
      </div>
    </li>
  );
}

/** A text box as tall as what is in it. */
function GrowingText(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current!;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`; // 2 for the borders
  }, [props.value]);
  return <textarea ref={ref} rows={1} {...props} />;
}
