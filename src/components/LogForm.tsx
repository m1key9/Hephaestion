import { useState, type FormEvent } from 'react';
import type { Log } from '../App';
import { addEntry, clearReading, parseAmount, sayRead } from '../lib/db';
import { unitFor, type Habit } from '../lib/habits';
import { BookPanel } from './BookPanel';
import { ExerciseForm } from './ExerciseForm';
import { YesForm } from './YesForm';

interface Props {
  habit: Habit;
  log: Log;
  day: string;
  today: string;
}

export function LogForm(props: Props) {
  const { habit, log, day, today } = props;
  if (habit.id === 'exercise') return <ExerciseForm log={log} day={day} today={today} />;
  return habit.yesNo ? <YesForm habit={habit} log={log} day={day} /> : <AmountForm {...props} />;
}

function AmountForm({ habit, log, day }: Props) {
  const { settings } = log;
  const [custom, setCustom] = useState('');
  const book = log.books.find((b) => b.id === settings.bookId);
  const [sure, setSure] = useState(false);
  const value = parseAmount(custom);
  const entries = log.entries.filter((e) => e.habit === habit.id && e.date === day);
  const logged = entries.reduce((n, e) => n + e.amount, 0);

  const undo = async () => {
    if (logged > 0 && !sure) return setSure(true);
    setSure(false);
    await clearReading(day);
  };

  const add = (amount: number) => {
    const about = habit.id === 'reading' && book ? { label: book.title, bookId: book.id } : {};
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
      {habit.anyCounts && entries.length === 0 && (
        <button className="solid wide" onClick={() => sayRead(day)}>
          {habit.anyCounts.yes}
        </button>
      )}
      {habit.id === 'reading' && <BookPanel log={log} book={book} />}
      {habit.anyCounts && <p className="ask">How many {habit.unit[1]}? (optional)</p>}
      <div className="quick">
        {habit.quick.map((n) => (
          <button key={n} className="solid" aria-label={`Add ${n} ${habit.unit[1]}`} onClick={() => add(n)}>
            +{n}
          </button>
        ))}
      </div>
      <form className="row" data-draft={custom.trim() ? '' : undefined} onSubmit={submit}>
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
      {habit.anyCounts && entries.length > 0 && (
        <button className="text undo" onClick={undo}>
          {sure ? `Tap again to remove the ${logged} ${unitFor(habit, logged)} too` : 'Change to no'}
        </button>
      )}
    </div>
  );
}
