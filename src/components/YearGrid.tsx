import { useState } from 'react';
import type { Log } from '../App';
import { monthCells, monthName, monthsBack } from '../lib/dates';
import { HABITS, type HabitId } from '../lib/habits';
import { markFor } from '../lib/stats';

/** Month after month of dots, newest first: one habit, or all of them together. */
export function YearGrid({ log, first, today }: { log: Log; first: string; today: string }) {
  const [which, setWhich] = useState<HabitId | 'all'>('all');
  const { totals, goals } = log;
  const mark = (day: string, habit: HabitId) => markFor(totals, goals, day, habit);
  const light = (day: string, habit: HabitId) => habit === 'language' && log.appOnly.has(day);
  const doneOn = (day: string) => HABITS.filter((h) => mark(day, h.id) === 'done');

  return (
    <>
      <div className="which" data-sideways role="group" aria-label="Show on the calendar">
        <button className="choice" aria-pressed={which === 'all'} onClick={() => setWhich('all')}>
          All
        </button>
        {HABITS.map((h) => (
          <button key={h.id} className="choice" data-habit={h.id} aria-pressed={which === h.id} onClick={() => setWhich(h.id)}>
            {h.name}
          </button>
        ))}
      </div>
      <div className="months" data-habit={which}>
        {monthsBack(first, today).map((month) => {
          const cells = monthCells(month);
          const days = cells.filter((d) => d !== null && (which === 'all' ? doneOn(d).length > 0 : mark(d, which) === 'done')).length;
          const summary = `${days} ${days === 1 ? 'day' : 'days'}`;
          return (
            <section key={month} aria-label={`${monthName(month)} ${month.slice(0, 4)}, ${summary}`}>
              <h2>
                {monthName(month)} {month.slice(0, 4)}
                {days > 0 && <span>{summary}</span>}
              </h2>
              <div className="dots" aria-hidden="true">
                {cells.map((day, i) => {
                  if (!day) return <span key={i} />;
                  const later = day > today ? ' later' : '';
                  if (which !== 'all') {
                    return (
                      <span key={day} className={`dot${later}`} data-mark={mark(day, which)} data-light={light(day, which)}>
                        {Number(day.slice(8))}
                      </span>
                    );
                  }
                  return (
                    <span key={day} className={`dot many${later}`}>
                      {Number(day.slice(8))}
                      <span>
                        {doneOn(day).map((h) => (
                          <i key={h.id} data-habit={h.id} data-light={light(day, h.id)} />
                        ))}
                      </span>
                    </span>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
