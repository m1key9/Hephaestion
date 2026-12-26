import type { Log } from '../App';
import { setMeasure, setYes, toggleStudy } from '../lib/db';
import { STUDIES, type Habit } from '../lib/habits';
import { NumberInput } from './NumberInput';

/** A yes for the day, with a few optional details. */
export function YesForm({ habit, log, day }: { habit: Habit; log: Log; day: string }) {
  const { yes, measures = [], always } = habit.yesNo!;
  const entry = log.entries.find((e) => e.habit === habit.id && e.date === day);
  const done = !!entry && entry.amount > 0;

  return (
    <div className="log">
      {!done && (
        <button className="solid wide" onClick={() => setYes(habit.id, day, true)}>
          {yes}
        </button>
      )}
      {done && habit.id === 'language' && (
        <div className="studies" role="group" aria-label="What did you do?">
          {STUDIES.map((s) => (
            <button key={s.id} aria-pressed={!!entry.study?.includes(s.id)} onClick={() => toggleStudy(day, s.id)}>
              {s.name}
              <small>{s.about}</small>
            </button>
          ))}
        </div>
      )}
      {measures.length > 0 && (done || always) && (
        <div className={measures.length > 1 ? 'pair' : undefined}>
          {measures.map((m) => (
            <label key={m.key}>
              {m.ask}
              <NumberInput
                label={m.ask}
                decimal={m.key === 'miles'}
                value={entry?.[m.key]}
                save={(n) => setMeasure(habit.id, day, m.key, n)}
              />
            </label>
          ))}
        </div>
      )}
      {done && (
        <button className="text undo" onClick={() => setYes(habit.id, day, false)}>
          Change to no
        </button>
      )}
    </div>
  );
}
