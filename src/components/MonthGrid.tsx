import type { ReactNode } from 'react';
import type { Calendar } from '../App';
import { dayLabel, monthCells, monthName, monthOf, shiftMonth } from '../lib/dates';

interface Props {
  calendar: Calendar;
  /** What fills a day's cell. */
  render: (day: string) => ReactNode;
  /** The same, in words, for VoiceOver. */
  describe: (day: string) => string;
}

export function MonthNav({ calendar, className = '' }: { calendar: Calendar; className?: string }) {
  const { month, setMonth, today } = calendar;
  return (
    <div className={`month-nav ${className}`}>
      <button aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>
        <Arrow left />
      </button>
      <button aria-label="Next month" disabled={month >= monthOf(today)} onClick={() => setMonth(shiftMonth(month, 1))}>
        <Arrow />
      </button>
    </div>
  );
}

export const Arrow = ({ left = false }) => (
  <svg viewBox="0 0 24 24" className="arrow" aria-hidden="true" style={left ? { transform: 'scaleX(-1)' } : undefined}>
    <path d="M3 12h17M13 5l7 7-7 7" />
  </svg>
);

export function MonthGrid({ calendar, render, describe }: Props) {
  const { month, day: selected, today, setDay } = calendar;
  return (
    <section aria-label={`${monthName(month)} ${month.slice(0, 4)}`}>
      <div className="weekdays" aria-hidden="true">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="grid">
        {monthCells(month).map((day, i) =>
          day === null ? (
            <span key={i} />
          ) : (
            <button
              key={day}
              className={`cell${day === today ? ' today' : ''}`}
              disabled={day > today}
              aria-pressed={day === selected}
              aria-label={`${dayLabel(day)}${day > today ? '' : `, ${describe(day)}`}`}
              onClick={() => setDay(day)}
            >
              {render(day)}
              <span className="num">{Number(day.slice(8))}</span>
            </button>
          ),
        )}
      </div>
    </section>
  );
}
