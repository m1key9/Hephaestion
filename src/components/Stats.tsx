import type { Log } from '../App';
import { dayKey, shiftDay, toDate } from '../lib/dates';
import { progress } from '../lib/db';
import { HABITS, type HabitId } from '../lib/habits';
import { allTime, byLabel, daysBetween, fullDays, hoursAndMinutes, milesCovered, poundsLifted, sumOf } from '../lib/stats';
import { Arrow } from './MonthGrid';

const num = (n: number) => n.toLocaleString('en-US');
const count = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

/** Everything logged so far, one block per habit. */
export function Stats({ log, back }: { log: Log; back: () => void }) {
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
        return { big: num(total), unit: total === 1 ? 'page read' : 'pages read', rows: [['Books finished', num(finished)], ...goalRows] };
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
          unit: days === 1 ? 'day goal met' : 'days goal met',
          rows: [goalRows[1], ...(minutes > 0 ? [['Time studied', hoursAndMinutes(minutes)] as [string, string]] : [])],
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
          <Arrow left /> All habits
        </button>
        <h1>All time</h1>
      </header>
      <p className="since">
        {first
          ? `Since ${toDate(first).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}. ${count(complete, 'day')} with all four daily habits done.`
          : 'Nothing logged yet. Your totals will build up here.'}
      </p>
      {HABITS.map((h) => {
        const { big, unit, rows } = block(h.id);
        return (
          <section key={h.id} className="stat" data-habit={h.id} aria-label={h.name}>
            <h2>{h.name}</h2>
            <p className={`big${big.length > 6 ? ' long' : ''}`}>
              <strong>{big}</strong> {unit}
            </p>
            <dl>
              {rows.map(([name, value], i) => (
                <div key={i}>
                  <dt>{name}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        );
      })}
    </main>
  );
}
