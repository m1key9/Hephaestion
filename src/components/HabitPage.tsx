import { useState, type FormEvent } from 'react';
import type { Calendar, Log } from '../App';
import { dayLabel, monthName, monthOf } from '../lib/dates';
import { parseAmount, removeEntry, saveSetting, setGoal } from '../lib/db';
import { unitFor, type Habit } from '../lib/habits';
import { goalOn, markFor, streak, totalFor } from '../lib/stats';
import { LogForm } from './LogForm';
import { Arrow, MonthGrid, MonthNav } from './MonthGrid';

interface Props {
  habit: Habit;
  log: Log;
  calendar: Calendar;
  open: (route: string) => void;
  back: () => void;
}

const MARK_WORDS = { none: 'nothing logged', part: 'logged, goal not met', done: 'done' };

export function HabitPage({ habit, log, calendar, open, back }: Props) {
  const { totals, goals } = log;
  const { month, day, today } = calendar;
  const light = (d: string) => habit.id === 'language' && log.appOnly.has(d);
  const total = totalFor(totals, day, habit.id);
  const goal = goalOn(goals, habit.id, day);
  const answer = habit.anyCounts ? (markFor(totals, goals, day, habit.id) === 'done' ? 'Yes' : 'No') : habit.yesNo ? (total > 0 ? 'Yes' : 'No') : total;
  const entries = log.entries.filter((e) => e.date === day && e.habit === habit.id && e.amount > 0).sort((a, b) => a.at - b.at);
  const run = streak(totals, goals, habit.id, today);
  const doneDays = new Set(
    log.entries
      .filter((e) => e.habit === habit.id && monthOf(e.date) === month && markFor(totals, goals, e.date, habit.id) === 'done')
      .map((e) => e.date),
  ).size;

  return (
    <main className="page" data-habit={habit.id}>
      <header className="habit-head">
        <button className="back" onClick={back}>
          <Arrow left /> {habit.tracking ? 'Tracking' : 'Daily'}
        </button>
        <h1>{habit.name}</h1>
      </header>

      <div className="bar month-bar">
        <h2>
          {monthName(month)} {month.slice(0, 4)}
        </h2>
        <MonthNav calendar={calendar} />
      </div>
      <MonthGrid
        calendar={calendar}
        describe={(d) => MARK_WORDS[markFor(totals, goals, d, habit.id)] + (light(d) ? ', app only' : '')}
        render={(d) => <Cross mark={markFor(totals, goals, d, habit.id)} light={light(d)} />}
      />
      <p className="stats">
        {doneDays} {doneDays === 1 ? 'day' : 'days'} this month.
        {!habit.tracking && ` ${run} in a row.`}
      </p>

      <section className="day">
        <div className="day-head">
          <h2>{day === today ? 'Today' : dayLabel(day)}</h2>
        </div>
        <div className="score">
          {(!habit.tracking || total > 0) && <strong>{answer}</strong>}
          {habit.id === 'language' && <LanguageGoal goal={log.settings.languageGoal} />}
          {!habit.yesNo && <GoalEditor key={goal} habit={habit} goal={goal} total={total} today={today} />}
        </div>
        <LogForm key={day} habit={habit} log={log} day={day} today={today} />
        {!habit.yesNo && entries.length > 0 && (
          <ul className="entries">
            {entries.map((e) => (
              <li key={e.id}>
                <span>
                  <b>
                    {e.amount} {unitFor(habit, e.amount)}
                  </b>{' '}
                  {log.books.find((b) => b.id === e.bookId)?.title ?? e.label}
                </span>
                <button className="text" aria-label={`Remove ${e.label ?? e.amount}`} onClick={() => removeEntry(e.id)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {habit.id === 'reading' && log.books.length > 0 && (
          <button className="line wide all-books" onClick={() => open('books')}>
            All your books
          </button>
        )}
      </section>
    </main>
  );
}

/** An X when the goal was met, half of one when something was logged but fell short. */
function Cross({ mark, light }: { mark: 'none' | 'part' | 'done'; light: boolean }) {
  if (mark === 'none') return null;
  return (
    <svg className="cross" data-light={light} viewBox="0 0 40 40" aria-hidden="true">
      <path d={mark === 'done' ? 'M6 34L34 6M6 6l28 28' : 'M6 34L34 6'} />
    </svg>
  );
}

/** The language goal is a sentence, not a number: whether it was met is up to the owner. */
function LanguageGoal({ goal }: { goal: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const clean = (draft ?? '').trim();

  if (draft === null) {
    return (
      <button className="goal" onClick={() => setDraft(goal)}>
        <span>Goal: {goal}</span>
        <u>Change goal</u>
      </button>
    );
  }
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!clean) return;
    await saveSetting('languageGoal', clean);
    setDraft(null);
  };
  return (
    <form className="goal-form" data-draft onSubmit={save}>
      <label htmlFor="goal">Your daily language goal</label>
      <div className="row">
        <input id="goal" autoFocus autoComplete="off" maxLength={80} value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button className="solid" disabled={!clean}>
          Save
        </button>
      </div>
    </form>
  );
}

function GoalEditor({ habit, goal, total, today }: { habit: Habit; goal: number; total: number; today: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const value = parseAmount(draft ?? '');

  if (draft === null) {
    return (
      <button className="goal" onClick={() => setDraft(String(goal))}>
        <span>
          {habit.anyCounts ? `${total >= goal ? 'Goal met: ' : 'Goal: '}${total} of` : 'of'} {goal} {unitFor(habit, goal)}
        </span>
        <u>Change goal</u>
      </button>
    );
  }
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (value === null) return;
    await setGoal(habit.id, today, value);
    setDraft(null);
  };
  return (
    <form className="goal-form" data-draft onSubmit={save}>
      <label htmlFor="goal">Daily {habit.unit[1]}, from today on</label>
      <div className="row">
        <input id="goal" inputMode="numeric" autoFocus value={draft} onFocus={(e) => e.target.select()} onChange={(e) => setDraft(e.target.value)} />
        <button className="solid" disabled={value === null}>
          Save
        </button>
      </div>
    </form>
  );
}
