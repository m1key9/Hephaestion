import { useEffect, useRef, useState } from 'react';
import type { Log } from '../App';
import { dayKey } from '../lib/dates';
import { addRecords, deleteOldData, exportBackup, hasOldData, importBackup, readRecords } from '../lib/db';
import { Arrow } from './MonthGrid';

async function shareBackup() {
  const file = new File([JSON.stringify(await exportBackup())], `hephaestion-${dayKey(new Date())}.json`, {
    type: 'application/json',
  });
  if (navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file] });
    return;
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function Data({ log, back }: { log: Log; back: () => void }) {
  const [message, setMessage] = useState('');
  const [old, setOld] = useState(false);
  const [sure, setSure] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState('');
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void hasOldData().then(setOld);
  }, []);

  const save = async () => {
    setMessage('');
    try {
      await shareBackup();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setMessage('The backup could not be saved. Try again.');
    }
  };

  const add = async () => {
    try {
      const { books, days, keptCurrent } = await addRecords(readRecords(text));
      const parts = [books && `${books} ${books === 1 ? 'book' : 'books'}`, days && `${days} ${days === 1 ? 'day' : 'days'}`].filter(Boolean);
      const what = parts.length ? `Added ${parts.join(' and ')}.` : 'Everything in that text was already here.';
      setMessage(keptCurrent ? `${what} You\u2019re still reading ${keptCurrent}. To switch, tap Change book on the Reading page.` : what);
      setText('');
      setPasting(false);
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  const restore = async (file: File | undefined) => {
    if (!file) return;
    try {
      let data: unknown = null;
      try {
        data = JSON.parse(await file.text());
      } catch {
        // Not JSON: importBackup refuses it with a clear message.
      }
      const n = await importBackup(data);
      setMessage(`Restored ${n} ${n === 1 ? 'entry' : 'entries'}.`);
    } catch (e) {
      setMessage((e as Error).message);
    }
  };

  return (
    <main className="page">
      <header className="habit-head plain">
        <button className="back" onClick={back}>
          <Arrow left /> Back
        </button>
        <h1>Data</h1>
      </header>
      <section className="prose">
        <p>
          Everything you log is stored on this phone and nowhere else. If you delete the app or lose the phone, the log
          goes with it, so save a backup now and then.
        </p>
        <button className="solid wide" disabled={log.entries.length + log.notes.length === 0} onClick={save}>
          Save a backup
        </button>
        <button className="line wide" onClick={() => picker.current?.click()}>
          Restore a backup
        </button>
        <input
          ref={picker}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            void restore(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        {pasting ? (
          <>
            <label>
              Paste the text here. It only adds, and never changes what you’ve logged.
              <textarea data-draft rows={6} autoFocus autoCapitalize="off" autoCorrect="off" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <button className="solid wide" disabled={!text.trim()} onClick={add}>
              Add to my log
            </button>
          </>
        ) : (
          <button className="line wide" onClick={() => setPasting(true)}>
            Add past records from text
          </button>
        )}
        <p role="status">{message}</p>
      </section>
      {old && (
        <section className="prose">
          <h2>Previous app</h2>
          <p>Entries and any API key from the old version of Hephaestion are still on this phone. This app doesn’t use them.</p>
          <button
            className="line wide"
            onClick={async () => {
              if (!sure) return setSure(true);
              await deleteOldData();
              setOld(false);
              setMessage('Old data deleted.');
            }}
          >
            {sure ? 'Tap again to delete for good' : 'Delete old data'}
          </button>
        </section>
      )}
    </main>
  );
}
