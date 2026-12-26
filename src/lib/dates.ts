/** Days are local calendar days, written YYYY-MM-DD. Months are YYYY-MM. */
const pad = (n: number) => String(n).padStart(2, '0');

export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const monthOf = (day: string) => day.slice(0, 7);

/** Noon, so that clock changes never push a day into its neighbour. */
export const toDate = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

export function shiftDay(day: string, by: number): string {
  const d = toDate(day);
  d.setDate(d.getDate() + by);
  return dayKey(d);
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  return monthOf(dayKey(new Date(y, m - 1 + by, 1, 12)));
}

/** The month's days, led by one null for each blank cell before the 1st. Weeks start on Sunday. */
export function monthCells(month: string): (string | null)[] {
  const [y, m] = month.split('-').map(Number);
  const lead = new Date(y, m - 1, 1, 12).getDay();
  const count = new Date(y, m, 0, 12).getDate();
  return [...Array<null>(lead).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${pad(i + 1)}`)];
}

export const isDay = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && dayKey(toDate(s)) === s;

export const monthName = (month: string) => toDate(`${month}-01`).toLocaleDateString('en-US', { month: 'long' });

export const dayLabel = (day: string) =>
  toDate(day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

/** Every month from the January before the first day up to today's month, newest first. */
export function monthsBack(first: string, today: string): string[] {
  const start = `${first.slice(0, 4)}-01`;
  const months: string[] = [];
  for (let m = monthOf(today); m >= start; m = shiftMonth(m, -1)) months.push(m);
  return months;
}

const shortDay = (day: string, year: boolean) =>
  toDate(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) });

/** When something was started and finished, in words. Empty when neither is known. */
export function spanLabel(started?: string, finished?: string): string {
  if (started && finished) {
    if (started === finished) return shortDay(finished, true);
    return `${shortDay(started, started.slice(0, 4) !== finished.slice(0, 4))} to ${shortDay(finished, true)}`;
  }
  if (started) return `Started ${shortDay(started, true)}`;
  return finished ? `Finished ${shortDay(finished, true)}` : '';
}
