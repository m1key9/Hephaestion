import { useState, type FormEvent } from 'react';
import type { Log } from '../App';
import { addEntry, clearExercise, parseAmount, saveSetting } from '../lib/db';
import type { Habit } from '../lib/habits';

interface Props {
  habit: Habit;
  log: Log;
  day: string;
}

export function LogForm(props: Props) {
  return props.habit.yesNo ? <ExerciseForm {...props} /> : <AmountForm {...props} />;
}

function AmountForm({ habit, log, day }: Props) {
  const { settings } = log;
  const [custom, setCustom] = useState('');
  const [book, setBook] = useState(settings.book);
  const language = settings.languages.includes(settings.language) ? settings.language : settings.languages[0];
  const value = parseAmount(custom);

  const add = (amount: number) => {
    const label = habit.id === 'reading' ? book.trim() : habit.id === 'language' ? language : '';
    return addEntry({ date: day, habit: habit.id, amount, ...(label ? { label } : {}) });
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (value === null) return;
    await add(value);
    setCustom('');
  };
  const saved = settings.book;
  const pagesInBook = log.entries.reduce((n, e) => (e.habit === 'reading' && saved && e.label === saved ? n + e.amount : n), 0);

  return (
    <div className="log">
      {habit.id === 'reading' && (
        <div className="field">
          <label htmlFor="book">Currently reading</label>
          <input
            id="book"
            className="book"
            value={book}
            placeholder="Book title"
            autoComplete="off"
            enterKeyHint="done"
            onChange={(e) => setBook(e.target.value)}
            onBlur={() => saveSetting('book', book.trim())}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
          {pagesInBook > 0 && (
            <small>
              {pagesInBook} {pagesInBook === 1 ? 'page' : 'pages'} logged in this book
            </small>
          )}
        </div>
      )}
      {habit.id === 'language' && <LanguagePicker languages={settings.languages} current={language} />}
      <div className="quick">
        {habit.quick.map((n) => (
          <button key={n} className="solid" aria-label={`Add ${n} ${habit.unit[1]}`} onClick={() => add(n)}>
            +{n}
          </button>
        ))}
      </div>
      <form className="row" onSubmit={submit}>
        <input
          aria-label={`Other number of ${habit.unit[1]}`}
          inputMode="numeric"
          placeholder={`Other ${habit.unit[1]}`}
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
        />
        <button className="line" disabled={value === null}>
          Add
        </button>
      </form>
    </div>
  );
}

function LanguagePicker({ languages, current }: { languages: string[]; current: string }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const clean = name.trim();
  const isNew = clean !== '' && !languages.some((l) => l.toLowerCase() === clean.toLowerCase());

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!isNew) return;
    await saveSetting('languages', [...languages, clean]);
    await saveSetting('language', clean);
    setName('');
    setEditing(false);
  };

  return (
    <div className="field">
      <div className="choices" role="group" aria-label="Language">
        {languages.map((l) =>
          editing ? (
            <button
              key={l}
              className="choice"
              disabled={languages.length === 1}
              aria-label={`Remove ${l} from the list`}
              onClick={() => saveSetting('languages', languages.filter((x) => x !== l))}
            >
              {l} ×
            </button>
          ) : (
            <button key={l} className="choice" aria-pressed={l === current} onClick={() => saveSetting('language', l)}>
              {l}
            </button>
          ),
        )}
        <button className="text" onClick={() => setEditing(!editing)}>
          {editing ? 'Done' : 'Edit list'}
        </button>
      </div>
      {editing && (
        <form className="row" onSubmit={add}>
          <input aria-label="New language" placeholder="New language" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="line" disabled={!isNew}>
            Add
          </button>
        </form>
      )}
    </div>
  );
}

function ExerciseForm({ log, day }: Props) {
  const [name, setName] = useState('');
  const [detail, setDetail] = useState('');
  const [sure, setSure] = useState(false);
  const label = name.trim();
  const logged = log.entries.filter((e) => e.habit === 'exercise' && e.date === day);
  const listed = logged.filter((e) => e.label).length;

  if (logged.length === 0) {
    return (
      <button className="solid wide" onClick={() => addEntry({ date: day, habit: 'exercise', amount: 1 })}>
        Yes, I exercised
      </button>
    );
  }

  const undo = async () => {
    if (listed > 0 && !sure) return setSure(true);
    setSure(false);
    await clearExercise(day);
  };

  // The last few different exercises, newest first, to log again with one tap.
  const recent = [
    ...new Set(
      log.entries
        .filter((e) => e.habit === 'exercise' && e.label)
        .sort((a, b) => b.at - a.at)
        .map((e) => e.label!),
    ),
  ].slice(0, 6);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!label) return;
    await addEntry({ date: day, habit: 'exercise', amount: 1, label, ...(detail.trim() ? { detail: detail.trim() } : {}) });
    setName('');
    setDetail('');
  };

  return (
    <div className="log">
      <form className="field" onSubmit={submit}>
        <label htmlFor="exercise">What did you do? (optional)</label>
        <input id="exercise" placeholder="Push-ups" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        {recent.length > 0 && (
          <div className="choices" role="group" aria-label="Recent exercises">
            {recent.map((r) => (
              <button type="button" key={r} className="choice" aria-pressed={r === label} onClick={() => setName(r)}>
                {r}
              </button>
            ))}
          </div>
        )}
        <div className="row">
          <input
            aria-label="Sets, distance or time (optional)"
            placeholder="3 × 12, 2 miles, 20 min"
            autoComplete="off"
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
          />
          <button className="solid" disabled={!label}>
            Add
          </button>
        </div>
      </form>
      <button className="text undo" onClick={undo}>
        {sure ? `Tap again to remove ${listed === 1 ? 'the exercise' : `all ${listed} exercises`} too` : 'Change to no'}
      </button>
    </div>
  );
}
