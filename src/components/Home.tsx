import type { Calendar, Log } from '../App';
import { dayLabel, monthName } from '../lib/dates';
import { DAILY, TRACKING, unitFor, type Habit } from '../lib/habits';
import { dailyOn, doneCount, goalOn, markFor, totalFor } from '../lib/stats';
import { InstallHint } from './InstallHint';
import { MonthGrid, MonthNav } from './MonthGrid';

interface Props {
  tab: 'daily' | 'tracking';
  log: Log;
  calendar: Calendar;
  open: (route: string) => void;
  swap: (route: string) => void;
}

/** The two tabs. Daily is what every day asks for; Tracking is for things done now and then. */
export function Home({ tab, log, calendar, open, swap }: Props) {
  const { totals, goals } = log;
  const { month, day, today } = calendar;
  const tracked = (d: string) => TRACKING.filter((h) => totalFor(totals, d, h.id) > 0);
  const row = (h: Habit) => {
    const total = totalFor(totals, day, h.id);
    const goal = goalOn(goals, h.id, day);
    return (
      <li key={h.id}>
        <button data-habit={h.id} data-mark={markFor(totals, goals, day, h.id)} onClick={() => open(h.id)}>
          <span className="fill" style={{ transform: `scaleX(${markFor(totals, goals, day, h.id) === 'done' ? 1 : Math.min(1, total / goal)})` }} />
          <span className="name">{h.name}</span>
          <span className="amount">
            {h.anyCounts ? (
              <b>{markFor(totals, goals, day, h.id) !== 'done' ? 'No' : total > 0 ? `Yes, ${total} ${unitFor(h, total)}` : 'Yes'}</b>
            ) : h.yesNo ? (
              <b>{total > 0 ? 'Yes' : h.tracking ? '' : 'No'}</b>
            ) : (
              <>
                <b>{total}</b> / {goal} {unitFor(h, goal)}
              </>
            )}
          </span>
        </button>
      </li>
    );
  };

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

      {tab === 'daily' ? (
        <MonthGrid
          key="daily"
          calendar={calendar}
          describe={(d) => `${doneCount(totals, goals, d)} of ${dailyOn(totals, d).length} done`}
          render={(d) => (
            <span className="parts">
              {dailyOn(totals, d).map((h) => (
                <i key={h.id} data-habit={h.id} data-mark={markFor(totals, goals, d, h.id)} data-light={h.id === 'language' && log.appOnly.has(d)} />
              ))}
            </span>
          )}
        />
      ) : (
        <MonthGrid
          key="tracking"
          calendar={calendar}
          describe={(d) => tracked(d).map((h) => h.name).join(', ') || 'nothing logged'}
          render={(d) => (
            <span className="bands">
              {tracked(d).map((h) => (
                <i key={h.id} data-habit={h.id} />
              ))}
            </span>
          )}
        />
      )}

      <section className="day">
        <div className="day-head">
          <h2>{day === today ? 'Today' : dayLabel(day)}</h2>
          {tab === 'daily' && (
            <span>
              {doneCount(totals, goals, day)} of {dailyOn(totals, day).length}
            </span>
          )}
        </div>
        <ul className="habits">{(tab === 'daily' ? DAILY : TRACKING).map(row)}</ul>
      </section>

      <footer>
        <div className="row">
          <button className="line wide" onClick={() => open('books')}>
            Books
          </button>
          <button className="line wide" onClick={() => open('stats')}>
            All-time stats
          </button>
        </div>
        <button className="text" onClick={() => open('data')}>
          Backup and data
        </button>
      </footer>

      <nav className="tabs">
        <button aria-current={tab === 'daily' ? 'page' : undefined} onClick={() => swap('')}>
          Daily
        </button>
        <button aria-current={tab === 'tracking' ? 'page' : undefined} onClick={() => swap('tracking')}>
          Tracking
        </button>
      </nav>
    </main>
  );
}
