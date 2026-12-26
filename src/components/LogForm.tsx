import { useState, type FormEvent } from 'react';
import type { Log } from '../App';
import { addEntry, parseAmount } from '../lib/db';
import type { Habit } from '../lib/habits';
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
  const value = parseAmount(custom);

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
      {habit.id === 'reading' && <BookPanel log={log} book={book} />}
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
