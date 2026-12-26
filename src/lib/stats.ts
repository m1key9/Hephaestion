import type { Entry, Goal } from './db';
import { shiftDay } from './dates';
import { HABITS, habitById, type HabitId } from './habits';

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
  if (total <= 0) return 'none';
  return total >= goalOn(goals, habit, day) ? 'done' : 'part';
}

export const doneCount = (t: Totals, goals: Goal[], day: string) =>
  HABITS.filter((h) => markFor(t, goals, day, h.id) === 'done').length;

/** Days in a row with the goal met. An unfinished today doesn't break it. */
export function streak(t: Totals, goals: Goal[], habit: HabitId, today: string): number {
  const done = (d: string) => markFor(t, goals, d, habit) === 'done';
  let day = done(today) ? today : shiftDay(today, -1);
  let n = 0;
  for (; done(day); day = shiftDay(day, -1)) n++;
  return n;
}
