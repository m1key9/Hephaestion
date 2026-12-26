import { useState } from 'react';
import type { Log } from '../App';
import { dayKey, shiftDay, toDate } from '../lib/dates';
import { progress } from '../lib/db';
import { HABITS, STUDIES, type HabitId } from '../lib/habits';
import { allTime, byLabel, daysBetween, fullDays, goalDays, hoursAndMinutes, milesCovered, poundsLifted, sumOf } from '../lib/stats';
import { Arrow } from './MonthGrid';
import { YearGrid } from './YearGrid';

const num = (n: number) => n.toLocaleString('en-US');
const count = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

const longDate = (day: string) => toDate(day).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });

/** Everything logged so far: one line per habit that opens for the details, then every day as dots. */
export function Stats({ log, back }: { log: Log; back: () => void }) {
  const [open, setOpen] = useState<HabitId | null>(null);
  const { entries, goals, totals } = log;
  const first = entries.reduce((a, e) => (a && a < e.date ? a : e.date), '');
  const today = dayKey(new Date());
  const complete = fullDays(totals, goals, entries);

  /** The headline number, its unit, and the rows below it. */
  const block = (habit: HabitId): { big: string; unit: string; rows: [string, string][] } => {
    const { total, days, bestStreak } = allTime(totals, goals, entries, habit);
    const goalRows: [string, string][] = [
      ['Days goal met', num(days)],
      ['Longest streak', count(bestStreak, 'day')],
    ];
    switch (habit) {
      case 'exercise': {
        const pounds = poundsLifted(entries);
        const miles = milesCovered(entries);
        return {
          big: num(days),
          unit: days === 1 ? 'day exercised' : 'days exercised',
          rows: [
            goalRows[1],
            ...(pounds > 0 ? [['Total lifted', `${num(pounds)} lb`] as [string, string]] : []),
            ...(miles > 0 ? [['Distance', count(miles, 'mile')] as [string, string]] : []),
            ...byLabel(entries, habit).map((x): [string, string] => [x.label, count(x.total, 'time')]),
          ],
        };
      }
      case 'reading': {
        const finished = log.books.filter((b) => progress(b, entries).percent === 100).length;
        return { big: num(total), unit: total === 1 ? 'page read' : 'pages read', rows: [['Days read', num(days)], goalRows[1], ['Days page goal met', num(goalDays(totals, goals, entries, habit))], ['Books finished', num(finished)]] };
      }
      case 'walking':
      case 'meditating': {
        const minutes = sumOf(entries, habit, 'minutes');
        const miles = sumOf(entries, habit, 'miles');
        return {
          big: num(days),
          unit: `${days === 1 ? 'day' : 'days'} ${habit === 'walking' ? 'walked' : 'meditated'}`,
          rows: [
            ['Last 7 days', num(daysBetween(totals, habit, shiftDay(today, -6), today))],
            ...(minutes > 0 ? [['Time', hoursAndMinutes(minutes)] as [string, string]] : []),
            ...(miles > 0 ? [['Distance', count(miles, 'mile')] as [string, string]] : []),
          ],
        };
      }
      case 'language': {
        const minutes = sumOf(entries, habit, 'minutes');
        return {
          big: num(days),
          unit: days === 1 ? 'day of language' : 'days of language',
          rows: [
            goalRows[1],
            ...STUDIES.map((s): [string, string] => [
              s.id === 'app' ? 'Days with an app' : 'Days with textbook work',
              num(entries.filter((e) => e.habit === habit && e.amount > 0 && e.study?.includes(s.id)).length),
            ]),
            ...(minutes > 0 ? [['Time studied', hoursAndMinutes(minutes)] as [string, string]] : []),
          ],
        };
      }
      case 'prayer':
        return { big: num(days), unit: days === 1 ? 'day prayed' : 'days prayed', rows: [goalRows[1]] };
      case 'confession': {
        const latest = entries.reduce((a, e) => (e.habit === habit && e.date > a ? e.date : a), '');
        return {
          big: num(days),
          unit: days === 1 ? 'confession' : 'confessions',
          rows: [['Last time', latest ? longDate(latest) : 'None yet']],
        };
      }
      case 'water':
        return {
          big: num(total),
          unit: total === 1 ? 'ounce drunk' : 'ounces drunk',
          rows: [['In gallons', (total / 128).toLocaleString('en-US', { maximumFractionDigits: 1 })], ...goalRows],
        };
    }
  };

  return (
    <main className="page">
      <header className="habit-head plain">
        <button className="back" onClick={back}>
          <Arrow left /> Back
        </button>
        <h1>All time</h1>
      </header>
      <p className="since">
        {first
          ? `Since ${longDate(first)}. ${count(complete, 'day')} with every daily habit done.`
          : 'Nothing logged yet. Your totals will build up here.'}
      </p>
      <div className="totals">
        {HABITS.map((h) => {
          const { big, unit, rows } = block(h.id);
          const isOpen = open === h.id;
          return (
            <section key={h.id} data-habit={h.id}>
              <button aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : h.id)}>
                <span>
                  <strong>{big}</strong> {unit}
                </span>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={isOpen ? 'M4 12h16' : 'M4 12h16M12 4v16'} />
                </svg>
              </button>
              {isOpen && (
                <dl>
                  {rows.map(([name, value], i) => (
                    <div key={i}>
                      <dt>{name}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          );
        })}
      </div>
      <YearGrid log={log} first={first || today} today={today} />
    </main>
  );
}
