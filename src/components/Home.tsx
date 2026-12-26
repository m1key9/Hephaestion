import type { Calendar, Log } from '../App';
import { dayLabel, monthName } from '../lib/dates';
import { HABITS, unitFor } from '../lib/habits';
import { doneCount, goalOn, habitsOn, markFor, totalFor } from '../lib/stats';
import { InstallHint } from './InstallHint';
import { MonthGrid, MonthNav } from './MonthGrid';

export function Home({ log, calendar, open }: { log: Log; calendar: Calendar; open: (route: string) => void }) {
  const { totals, goals } = log;
  const { month, day, today } = calendar;
  const from = log.settings.walkingFrom;
  return (
    <main className="page">
      <header className="home-head">
        <div className="bar">
          <span className="year">{month.slice(0, 4)}</span>
          <MonthNav calendar={calendar} />
        </div>
        <h1>{monthName(month)}</h1>
      </header>

      {!log.settings.installHintClosed && <InstallHint />}

      <MonthGrid
        calendar={calendar}
        describe={(d) => `${doneCount(totals, goals, d)} of ${habitsOn(totals, d, from).length} done`}
        render={(d) => (
          <span className="quads">
            {HABITS.map((h) => (
              <i key={h.id} data-habit={h.id} data-mark={markFor(totals, goals, d, h.id)} />
            ))}
          </span>
        )}
      />

      <section className="day">
        <div className="day-head">
          <h2>{day === today ? 'Today' : dayLabel(day)}</h2>
          <span>
            {doneCount(totals, goals, day)} of {habitsOn(totals, day, from).length}
          </span>
        </div>
        <ul className="habits">
          {HABITS.map((h) => {
            const total = totalFor(totals, day, h.id);
            const goal = goalOn(goals, h.id, day);
            return (
              <li key={h.id}>
                <button data-habit={h.id} data-mark={markFor(totals, goals, day, h.id)} onClick={() => open(h.id)}>
                  <span className="fill" style={{ transform: `scaleX(${Math.min(1, total / goal)})` }} />
                  <span className="name">{h.name}</span>
                  <span className="amount">
                    {h.yesNo ? (
                      <b>{total > 0 ? 'Yes' : 'No'}</b>
                    ) : (
                      <>
                        <b>{total}</b> / {goal} {unitFor(h, goal)}
                      </>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <footer>
        <button className="line wide" onClick={() => open('stats')}>
          All-time stats
        </button>
        <button className="text" onClick={() => open('data')}>
          Backup and data
        </button>
      </footer>
    </main>
  );
}
