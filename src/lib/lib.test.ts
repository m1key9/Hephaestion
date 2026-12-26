import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { isDay, monthCells, shiftDay, shiftMonth } from './dates';
import { addEntry, clearExercise, db, exportBackup, importBackup, parseAmount, removeExercise, setGoal, type Entry, type Goal } from './db';
import { doneCount, goalOn, markFor, streak, totalFor, totalsOf } from './stats';

const e = (date: string, habit: Entry['habit'], amount: number): Entry => ({ id: `${date}${habit}${amount}`, date, habit, amount, at: 0 });

describe('dates', () => {
  it('lays a month out from Sunday', () => {
    const cells = monthCells('2026-12'); // the 1st is a Tuesday
    expect(cells.slice(0, 3)).toEqual([null, null, '2026-12-01']);
    expect(cells.at(-1)).toBe('2026-12-31');
    expect(monthCells('2028-02').filter(Boolean)).toHaveLength(29);
  });
  it('steps over month and year ends', () => {
    expect(shiftDay('2027-01-01', -1)).toBe('2026-12-31');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(isDay('2026-02-30')).toBe(false);
  });
});

describe('marks', () => {
  const goals: Goal[] = [{ habit: 'water', from: '2026-12-10', value: 100 }];
  it('adds up a day and compares it with the goal', () => {
    const t = totalsOf([e('2026-12-01', 'water', 16), e('2026-12-01', 'water', 48), e('2026-12-02', 'water', 63)]);
    expect(totalFor(t, '2026-12-01', 'water')).toBe(64);
    expect(markFor(t, goals, '2026-12-01', 'water')).toBe('done');
    expect(markFor(t, goals, '2026-12-02', 'water')).toBe('part');
    expect(markFor(t, goals, '2026-12-03', 'water')).toBe('none');
  });
  it('keeps the old goal for days before a change', () => {
    expect(goalOn(goals, 'water', '2026-12-09')).toBe(64);
    expect(goalOn(goals, 'water', '2026-12-10')).toBe(100);
  });
  it('counts only finished habits', () => {
    const t = totalsOf([e('2026-12-01', 'water', 64), e('2026-12-01', 'exercise', 1), e('2026-12-01', 'reading', 3)]);
    expect(doneCount(t, [], '2026-12-01')).toBe(2);
  });
  it('treats exercise as one yes, whatever was listed or set as a goal before', () => {
    const old: Goal[] = [{ habit: 'exercise', from: '2026-12-01', value: 5 }];
    const t = totalsOf([e('2026-12-01', 'exercise', 1), e('2026-12-01', 'exercise', 2)]);
    expect(markFor(t, old, '2026-12-01', 'exercise')).toBe('done');
    expect(doneCount(t, old, '2026-12-01')).toBe(1);
  });
  it('does not break a streak on an unfinished today', () => {
    const t = totalsOf([e('2026-12-01', 'reading', 20), e('2026-12-02', 'reading', 25), e('2026-12-03', 'reading', 5)]);
    expect(streak(t, [], 'reading', '2026-12-03')).toBe(2);
    expect(streak(t, [], 'reading', '2026-12-04')).toBe(0);
  });
});

describe('storage', () => {
  beforeEach(() => Promise.all(db.tables.map((t) => t.clear())));
  it('reads typed amounts', () => {
    expect(parseAmount(' 12 ')).toBe(12);
    for (const bad of ['', '0', '-4', 'abc', '10000']) expect(parseAmount(bad)).toBeNull();
  });
  it('keeps the yes when the last exercise is removed, until the yes is taken back', async () => {
    await addEntry({ date: '2026-12-01', habit: 'exercise', amount: 1, label: 'Push-ups' });
    await addEntry({ date: '2026-12-01', habit: 'water', amount: 8 });
    await removeExercise((await db.entries.filter((x) => x.label === 'Push-ups').first())!);
    const left = await db.entries.filter((x) => x.habit === 'exercise').toArray();
    expect(left).toHaveLength(1);
    expect(left[0].label).toBeUndefined();
    await clearExercise('2026-12-01');
    expect((await db.entries.toArray()).map((x) => x.habit)).toEqual(['water']);
  });
  it('round-trips a backup without duplicating', async () => {
    await addEntry({ date: '2026-12-01', habit: 'language', amount: 15, label: 'Greek' });
    await setGoal('language', '2026-12-01', 45);
    const file = JSON.parse(JSON.stringify(await exportBackup()));
    await importBackup(file);
    expect(await db.entries.count()).toBe(1);
    await db.entries.clear();
    await importBackup(file);
    expect((await db.entries.toArray())[0].label).toBe('Greek');
  });
  it('refuses a damaged or foreign file and changes nothing', async () => {
    await expect(importBackup({ app: 'other' })).rejects.toThrow();
    const file = await exportBackup();
    await expect(importBackup({ ...file, entries: [e('2026-13-01', 'water', 8)] })).rejects.toThrow();
    expect(await db.entries.count()).toBe(0);
  });
});
