import { useState, type FormEvent } from 'react';
import type { Log } from '../App';
import { addEntry, parseAmount, saveSetting } from '../lib/db';
import type { Habit } from '../lib/habits';
import { BookPanel } from './BookPanel';
import { ExerciseForm } from './ExerciseForm';

interface Props {
  habit: Habit;
  log: Log;
  day: string;
  today: string;
}

export function LogForm(props: Props) {
  return props.habit.yesNo ? <ExerciseForm log={props.log} day={props.day} today={props.today} /> : <AmountForm {...props} />;
}

function AmountForm({ habit, log, day }: Props) {
  const { settings } = log;
  const [custom, setCustom] = useState('');
  const book = log.books.find((b) => b.id === settings.bookId);
  const language = settings.languages.includes(settings.language) ? settings.language : settings.languages[0];
  const value = parseAmount(custom);

  const add = (amount: number) => {
    const about =
      habit.id === 'reading' && book ? { label: book.title, bookId: book.id } : habit.id === 'language' ? { label: language } : {};
    return addEntry({ date: day, habit: habit.id, amount, ...about });
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (value === null) return;
    await add(value);
    setCustom('');
  };
  return (
    <div className="log">
      {habit.id === 'reading' && <BookPanel log={log} book={book} />}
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
