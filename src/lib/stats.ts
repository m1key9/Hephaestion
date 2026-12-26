import type { Entry, Goal } from './db';
import { shiftDay } from './dates';
import { DAILY, habitById, type HabitId, type Measure } from './habits';

export type Mark = 'none' | 'part' | 'done';
export type Totals = Map<string, number>;

const key = (day: string, habit: HabitId) => `${day}|${habit}`;

export function totalsOf(entries: Entry[]): Totals {
  const t: Totals = new Map();
  for (const e of entries) t.set(key(e.date, e.habit), (t.get(key(e.date, e.habit)) ?? 0) + e.amount);
  return t;
}

export const totalFor = (t: Totals, day: string, habit: HabitId) => t.get(key(day, habit)) ?? 0;

/**
 * The goal in force on a day: the latest one set on or before it. Changing a goal therefore
 * never rewrites the past. Days before the first change use the starting goal.
 */
export function goalOn(goals: Goal[], habit: HabitId, day: string): number {
  if (habitById(habit)!.yesNo) return 1;
  let best: Goal | undefined;
  for (const g of goals) if (g.habit === habit && g.from <= day && (!best || g.from > best.from)) best = g;
  return best?.value ?? habitById(habit)!.defaultGoal;
}

export function markFor(t: Totals, goals: Goal[], day: string, habit: HabitId): Mark {
  const total = totalFor(t, day, habit);
  const { yesNo, anyCounts } = habitById(habit)!;
  if (anyCounts) return t.has(key(day, habit)) ? 'done' : 'none';
  // A day with an entry but no total has optional numbers and no yes.
  if (yesNo) return total > 0 ? 'done' : t.has(key(day, habit)) ? 'part' : 'none';
  return total >= goalOn(goals, habit, day) ? 'done' : 'none';
}

/** The daily habits asked for on a day. One added later is left out of earlier days unless it was done. */
export const dailyOn = (t: Totals, day: string) => DAILY.filter((h) => !h.since || day >= h.since || totalFor(t, day, h.id) > 0);

/** How many of the daily habits were done. The tracking ones don't count either way. */
export const doneCount = (t: Totals, goals: Goal[], day: string) =>
  DAILY.filter((h) => markFor(t, goals, day, h.id) === 'done').length;

/** Days in a row with the goal met. An unfinished today doesn't break it. */
export function streak(t: Totals, goals: Goal[], habit: HabitId, today: string): number {
  const done = (d: string) => markFor(t, goals, d, habit) === 'done';
  let day = done(today) ? today : shiftDay(today, -1);
  let n = 0;
  for (; done(day); day = shiftDay(day, -1)) n++;
  return n;
}

export interface HabitStats {
  total: number;
  /** Days with the goal met. */
  days: number;
  bestStreak: number;
}

export function allTime(t: Totals, goals: Goal[], entries: Entry[], habit: HabitId): HabitStats {
  const mine = entries.filter((e) => e.habit === habit);
  const done = [...new Set(mine.map((e) => e.date))].filter((d) => markFor(t, goals, d, habit) === 'done').sort();
  let best = 0;
  let run = 0;
  done.forEach((d, i) => {
    run = i > 0 && shiftDay(done[i - 1], 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return { total: mine.reduce((n, e) => n + e.amount, 0), days: done.length, bestStreak: best };
}

/** Times each exercise was done, largest first. Spelling differences in case count as one. */
export function byLabel(entries: Entry[], habit: HabitId): { label: string; total: number }[] {
  const groups = new Map<string, { label: string; total: number }>();
  for (const e of entries) {
    if (e.habit !== habit || !e.label) continue;
    const k = e.label.trim().toLowerCase();
    const g = groups.get(k) ?? { label: e.label, total: 0 };
    g.total += e.amount;
    groups.set(k, g);
  }
  return [...groups.values()].sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
}

const setsIn = (entries: Entry[]) => entries.flatMap((e) => (e.habit === 'exercise' ? (e.sets ?? []) : []));

/** Weight times reps, over every set that has both. */
export const poundsLifted = (entries: Entry[]) =>
  Math.round(setsIn(entries).reduce((n, s) => n + (s.weight ?? 0) * (s.reps ?? 0), 0));

export const milesCovered = (entries: Entry[]) =>
  Math.round(setsIn(entries).reduce((n, s) => n + (s.miles ?? 0), 0) * 10) / 10;

export const fullDays = (t: Totals, goals: Goal[], entries: Entry[]) =>
  [...new Set(entries.map((e) => e.date))].filter((d) => doneCount(t, goals, d) === dailyOn(t, d).length).length;

/** Days the number itself was reached, whether or not less would have counted. */
export const goalDays = (t: Totals, goals: Goal[], entries: Entry[], habit: HabitId) =>
  [...new Set(entries.filter((e) => e.habit === habit).map((e) => e.date))].filter((d) => totalFor(t, d, habit) >= goalOn(goals, habit, d)).length;

export const sumOf = (entries: Entry[], habit: HabitId, key: Measure) =>
  Math.round(entries.reduce((n, e) => n + (e.habit === habit ? (e[key] ?? 0) : 0), 0) * 10) / 10;

/** Language days that were only an app. They count in full but are drawn lighter. */
export const appOnlyDays = (entries: Entry[]) =>
  new Set(entries.filter((e) => e.habit === 'language' && e.amount > 0 && e.study?.length === 1 && e.study[0] === 'app').map((e) => e.date));

/** Days it was done within a stretch of days, both ends included. */
export const daysBetween = (t: Totals, habit: HabitId, from: string, to: string) => {
  let n = 0;
  for (let d = from; d <= to; d = shiftDay(d, 1)) if (totalFor(t, d, habit) > 0) n++;
  return n;
};

export function hoursAndMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h.toLocaleString('en-US')} hr` : `${h.toLocaleString('en-US')} hr ${m} min`;
}
