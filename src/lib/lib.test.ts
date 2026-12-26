import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { isDay, monthCells, shiftDay, shiftMonth } from './dates';
import { addEntry, clearExercise, db, describeEffort, removeFromCatalog, exportBackup, importBackup, lastTime, logExercise, parseAmount, parseEffort, progress, removeExercise, saveBook, setGoal, type Book, type Entry, type Goal } from './db';
import { LIBRARY_NAMES } from './library';
import { allTime, byLabel, doneCount, fullDays, goalOn, hoursAndMinutes, markFor, poundsLifted, streak, totalFor, totalsOf } from './stats';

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

describe('all time', () => {
  const log: Entry[] = [
    e('2026-11-29', 'water', 64), e('2026-11-30', 'water', 70), e('2026-12-01', 'water', 64), e('2026-12-02', 'water', 10), e('2026-12-03', 'water', 64),
    { ...e('2026-12-01', 'exercise', 1), label: 'Squats', weight: 100, sets: 3, reps: 5 },
    { ...e('2026-12-02', 'exercise', 1), label: 'squats', weight: 100, sets: 3 },
    { ...e('2026-12-02', 'exercise', 1), label: 'Push-ups', sets: 3, reps: 12 },
    e('2026-12-01', 'reading', 20), e('2026-12-01', 'language', 30),
  ];
  const t = totalsOf(log);
  it('totals a habit and finds its longest streak across a month end', () => {
    expect(allTime(t, [], log, 'water')).toEqual({ total: 272, days: 4, bestStreak: 3 });
    expect(allTime(t, [], log, 'exercise').days).toBe(2);
    expect(allTime(t, [], [], 'reading')).toEqual({ total: 0, days: 0, bestStreak: 0 });
    expect(fullDays(t, [], log)).toBe(1);
  });
  it('groups exercises and adds up only complete lifts', () => {
    expect(byLabel(log, 'exercise')).toEqual([{ label: 'Squats', total: 2 }, { label: 'Push-ups', total: 1 }]);
    expect(poundsLifted(log)).toBe(1500);
    expect([45, 60, 95].map(hoursAndMinutes)).toEqual(['45 min', '1 hr', '1 hr 35 min']);
  });
});

describe('weight, sets and reps', () => {
  const day = (date: string, effort: Partial<Entry>): Entry => ({ ...e(date, 'exercise', 1), label: 'Barbell curls', ...effort });
  it('reads what was typed, blank included', () => {
    expect(parseEffort('22.5')).toBe(22.5);
    expect(parseEffort('22,5')).toBe(22.5);
    for (const bad of ['', '.', '1.2.3']) expect(parseEffort(bad)).toBeUndefined();
  });
  it('finds the last time with numbers, before the day in question', () => {
    const past = [
      day('2026-12-01', { weight: 40, sets: 3, reps: 10 }),
      day('2026-12-03', { weight: 45, sets: 3 }),
      day('2026-12-04', {}),
      day('2026-12-05', { weight: 99 }),
    ];
    expect(lastTime(past, 'barbell curls', '2026-12-05')).toEqual({ weight: 45, sets: 3 });
    expect(lastTime(past, 'Squats', '2026-12-05')).toEqual({});
  });
  it('puts them in words', () => {
    expect(describeEffort({ weight: 45, sets: 3, reps: 10 })).toBe('45 lb, 3 × 10');
    expect(describeEffort({ sets: 1 })).toBe('1 set');
    expect(describeEffort({})).toBe('');
  });
});

describe('books', () => {
  const book: Book = { id: 'b1', title: 'The Odyssey', author: 'Homer', pages: 300, start: 100, at: 0 };
  const read = (n: number): Entry => ({ ...e('2026-12-01', 'reading', n), bookId: 'b1' });
  it('works out the page and percent, and stops at the end', () => {
    expect(progress(book, [read(50), { ...read(20), bookId: 'other' }])).toEqual({ page: 150, percent: 50 });
    expect(progress(book, [read(199)])).toEqual({ page: 299, percent: 99 });
    expect(progress(book, [read(500)])).toEqual({ page: 300, percent: 100 });
    expect(progress({ ...book, pages: undefined }, [read(5)])).toEqual({ page: 105, percent: null });
  });
});

const VERSION_1 = {
  entries: [
    { ...e('2026-12-26', 'exercise', 1), id: '1', label: 'Push-ups', detail: '3 × 12' },
    { ...e('2026-12-26', 'exercise', 1), id: '2', label: 'Barbell curls' },
    { ...e('2026-12-26', 'exercise', 1), id: '3', label: 'push-ups' },
    { ...e('2026-12-26', 'reading', 10), id: '4', label: 'The Odyssey' },
    { ...e('2026-12-26', 'water', 16), id: '5' },
  ],
  settings: [{ key: 'book', value: 'The Odyssey' }, { key: 'language', value: 'Latin' }],
};
async function expectVersion1Kept() {
  expect(await db.entries.count()).toBe(5);
  expect((await db.entries.get('1'))!.detail).toBe('3 × 12');
  expect((await db.exercises.toArray()).map((x) => x.name).sort()).toEqual(['Barbell curls', 'Push-ups']);
  const books = await db.books.toArray();
  expect(books.map((b) => b.title)).toEqual(['The Odyssey']);
  expect((await db.entries.get('4'))!.bookId).toBe(books[0].id);
  expect((await db.settings.get('bookId'))!.value).toBe(books[0].id);
  expect((await db.settings.get('language'))!.value).toBe('Latin');
}

describe('coming from version 1', () => {
  it('upgrades the phone’s database without losing anything', async () => {
    db.close();
    await Dexie.delete('hephaestion-habits');
    const old = new Dexie('hephaestion-habits');
    old.version(1).stores({ entries: 'id, date', goals: '[habit+from]', settings: 'key' });
    await old.table('entries').bulkAdd(VERSION_1.entries);
    await old.table('settings').bulkAdd(VERSION_1.settings);
    old.close();
    await db.open();
    await expectVersion1Kept();
  });
  it('restores a version 1 backup the same way, even twice', async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
    const file = { app: 'hephaestion-habits', version: 1, goals: [], ...VERSION_1 };
    await importBackup(file);
    await importBackup(file);
    await expectVersion1Kept();
  });
});

describe('library', () => {
  it('has no exercise twice', () => {
    expect(new Set(LIBRARY_NAMES.map((n) => n.toLowerCase())).size).toBe(LIBRARY_NAMES.length);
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
  it('deletes a saved exercise without touching the days it was logged on', async () => {
    await logExercise('2026-12-01', '10x push-ups', {});
    await removeFromCatalog('10x push-ups');
    expect(await db.exercises.count()).toBe(0);
    expect((await db.entries.toArray())[0].label).toBe('10x push-ups');
  });
  it('round-trips a backup without duplicating', async () => {
    await addEntry({ date: '2026-12-01', habit: 'language', amount: 15, label: 'Greek' });
    await setGoal('language', '2026-12-01', 45);
    await saveBook({ title: 'The Odyssey', author: 'Homer', pages: 300, start: 0, cover: 'data:image/jpeg;base64,AA' });
    await logExercise('2026-12-01', 'Squats', {});
    const file = JSON.parse(JSON.stringify(await exportBackup()));
    await importBackup(file);
    expect(await db.entries.count()).toBe(2);
    await Promise.all(db.tables.map((t) => t.clear()));
    await importBackup(file);
    expect((await db.entries.toArray()).map((x) => x.label).sort()).toEqual(['Greek', 'Squats']);
    expect((await db.books.toArray())[0]).toMatchObject({ author: 'Homer', cover: 'data:image/jpeg;base64,AA' });
    expect(await db.exercises.count()).toBe(1);
  });
  it('refuses a damaged or foreign file and changes nothing', async () => {
    await expect(importBackup({ app: 'other' })).rejects.toThrow();
    const file = await exportBackup();
    await expect(importBackup({ ...file, entries: [e('2026-13-01', 'water', 8)] })).rejects.toThrow();
    expect(await db.entries.count()).toBe(0);
  });
});
