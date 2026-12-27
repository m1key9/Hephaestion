import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { isDay, monthCells, monthsBack, spanLabel, shiftDay, shiftMonth } from './dates';
import { addEntry, addNote, clearDoneNotes, editNote, noteOrder, saveSetting, tickNote, addRecords, bookYears, readRecords, shelfOrder, clearExercise, db, removeFromCatalog, exportBackup, importBackup, lastTime, logExercise, parseAmount, parseNumber, progress, removeExercise, saveBook, sayRead, clearReading, saveWorkout, setGoal, setMeasure, setYes, toggleStudy, startWorkout, moveExercise, type Book, type Entry, type Goal } from './db';
import { calendarFile, isLocalTime, timeLabel } from './calendar';
import { readResults } from './openlibrary';
import { LIBRARY_NAMES } from './library';
import { describeSet, oneRepMax, records, setLabels, suggestion, toggleDone, type ExerciseSet } from './sets';
import { allTime, appOnlyDays, byLabel, dailyOn, daysBetween, doneCount, fullDays, goalDays, goalOn, hoursAndMinutes, markFor, poundsLifted, streak, totalFor, totalsOf } from './stats';

const e = (date: string, habit: Entry['habit'], amount: number): Entry => ({ id: `${date}${habit}${amount}`, date, habit, amount, at: 0 });

describe('dates', () => {
  it('lays a month out from Sunday', () => {
    const cells = monthCells('2026-12'); // the 1st is a Tuesday
    expect(cells.slice(0, 3)).toEqual([null, null, '2026-12-01']);
    expect(cells.at(-1)).toBe('2026-12-31');
    expect(monthCells('2028-02').filter(Boolean)).toHaveLength(29);
  });
  it('lists months newest first, back to the January of the first year', () => {
    const months = monthsBack('2026-12-26', '2027-02-03');
    expect(months).toHaveLength(14);
    expect([months[0], months[1], months[2], months.at(-1)]).toEqual(['2027-02', '2027-01', '2026-12', '2026-01']);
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
    expect(markFor(t, goals, '2026-12-02', 'water')).toBe('none');
    expect(markFor(t, goals, '2026-12-03', 'water')).toBe('none');
  });
  it('keeps the old goal for days before a change', () => {
    expect(goalOn(goals, 'water', '2026-12-09')).toBe(64);
    expect(goalOn(goals, 'water', '2026-12-10')).toBe(100);
  });
  it('marks a day with minutes but no yes as half done', () => {
    const t = totalsOf([{ ...e('2026-12-01', 'language', 0), minutes: 10 }, e('2026-12-02', 'language', 1)]);
    expect(markFor(t, [], '2026-12-01', 'language')).toBe('part');
    expect(markFor(t, [], '2026-12-02', 'language')).toBe('done');
  });
  it('takes any reading as a yes, with the goal counted on its own', () => {
    const days = [e('2026-12-01', 'reading', 3), e('2026-12-02', 'reading', 0), e('2026-12-03', 'reading', 20)];
    const t = totalsOf(days);
    for (const d of ['2026-12-01', '2026-12-02', '2026-12-03']) expect(markFor(t, [], d, 'reading')).toBe('done');
    expect(markFor(t, [], '2026-12-04', 'reading')).toBe('none');
    expect(goalDays(t, [], days, 'reading')).toBe(1);
  });
  it('counts only finished habits', () => {
    const t = totalsOf([e('2026-12-01', 'water', 64), e('2026-12-01', 'exercise', 1), e('2026-12-01', 'language', 0)]);
    expect(doneCount(t, [], '2026-12-01')).toBe(2);
  });
  it('treats exercise as one yes, whatever was listed or set as a goal before', () => {
    const old: Goal[] = [{ habit: 'exercise', from: '2026-12-01', value: 5 }];
    const t = totalsOf([e('2026-12-01', 'exercise', 1), e('2026-12-01', 'exercise', 2)]);
    expect(markFor(t, old, '2026-12-01', 'exercise')).toBe('done');
    expect(doneCount(t, old, '2026-12-01')).toBe(1);
  });
  it('does not break a streak on an unfinished today', () => {
    const t = totalsOf([e('2026-12-01', 'reading', 20), e('2026-12-02', 'reading', 25)]);
    expect(streak(t, [], 'reading', '2026-12-03')).toBe(2);
    expect(streak(t, [], 'reading', '2026-12-04')).toBe(0);
  });
});

describe('all time', () => {
  const log: Entry[] = [
    e('2026-11-29', 'water', 64), e('2026-11-30', 'water', 70), e('2026-12-01', 'water', 64), e('2026-12-02', 'water', 10), e('2026-12-03', 'water', 64),
    { ...e('2026-12-01', 'exercise', 1), label: 'Squats', sets: [{ id: 'a', weight: 100, reps: 5 }, { id: 'b', weight: 100, reps: 10 }] },
    { ...e('2026-12-02', 'exercise', 1), label: 'squats', sets: [{ id: 'c', weight: 100 }] },
    { ...e('2026-12-02', 'exercise', 1), label: 'Push-ups', sets: [{ id: 'd', reps: 12 }] },
    e('2026-12-01', 'reading', 20), e('2026-12-01', 'language', 1),
  ];
  const t = totalsOf(log);
  it('totals a habit and finds its longest streak across a month end', () => {
    expect(allTime(t, [], log, 'water')).toEqual({ total: 272, days: 4, bestStreak: 3 });
    expect(allTime(t, [], log, 'exercise').days).toBe(2);
    expect(allTime(t, [], [], 'reading')).toEqual({ total: 0, days: 0, bestStreak: 0 });
    // Walking is only tracked, and prayer was added later, so neither is needed on December 1.
    expect(fullDays(t, [], log)).toBe(1);
    const walked = totalsOf([...log, e('2026-12-02', 'walking', 1)]);
    expect(doneCount(walked, [], '2026-12-02')).toBe(doneCount(t, [], '2026-12-02'));
    expect(daysBetween(walked, 'walking', '2026-11-28', '2026-12-04')).toBe(1);
  });
  it('asks for prayer from the day it was added, and leaves earlier days complete', () => {
    const four = (d: string) => [e(d, 'exercise', 1), e(d, 'reading', 5), e(d, 'language', 1), e(d, 'water', 64)];
    const before = '2026-12-25';
    const after = '2026-12-26';
    const entries = [...four(before), ...four(after)];
    const totals = totalsOf(entries);
    expect(dailyOn(totals, before)).toHaveLength(4);
    expect(dailyOn(totals, after)).toHaveLength(5);
    expect(fullDays(totals, [], entries)).toBe(1);
    const prayed = [...entries, e(after, 'prayer', 1), e(before, 'prayer', 1)];
    expect(fullDays(totalsOf(prayed), [], prayed)).toBe(2);
  });
  it('groups exercises and adds up only complete lifts', () => {
    expect(byLabel(log, 'exercise')).toEqual([{ label: 'Squats', total: 2 }, { label: 'Push-ups', total: 1 }]);
    expect(poundsLifted(log)).toBe(1500);
    expect([45, 60, 95].map(hoursAndMinutes)).toEqual(['45 min', '1 hr', '1 hr 35 min']);
  });
});

describe('sets', () => {
  const day = (date: string, sets: ExerciseSet[]): Entry => ({ ...e(date, 'exercise', 1), label: 'Barbell curls', sets });
  it('reads what was typed, blank included', () => {
    expect(parseNumber('22.5')).toBe(22.5);
    expect(parseNumber('22,5')).toBe(22.5);
    for (const bad of ['', '.', '1.2.3']) expect(parseNumber(bad)).toBeUndefined();
  });
  it('finds the last time with numbers, before the day in question', () => {
    const past = [
      day('2026-12-01', [{ id: 'a', reps: 10 }]),
      day('2026-12-03', [{ id: 'b', weight: 45, reps: 12 }, { id: 'c', weight: 45, reps: 20 }, { id: 'x' }]),
      day('2026-12-04', [{ id: 'd' }]),
      day('2026-12-05', [{ id: 'e', weight: 99 }]),
    ];
    expect(lastTime(past, 'barbell curls', '2026-12-05').map((s) => s.id)).toEqual(['b', 'c']);
    expect(lastTime(past, 'Squats', '2026-12-05')).toEqual([]);
  });
  it('numbers ordinary sets and letters the rest', () => {
    expect(setLabels([{ id: 'a', kind: 'warmup' }, { id: 'b' }, { id: 'c', kind: 'drop' }, { id: 'd' }, { id: 'e', kind: 'failure' }])).toEqual(['W', '1', 'D', '2', 'F']);
  });
  it('suggests last time first, then the set above, but never a weight for a new drop set', () => {
    const last = [{ id: 'l', weight: 40, reps: 10 }];
    const sets: ExerciseSet[] = [{ id: 'a' }, { id: 'b' }, { id: 'c', kind: 'drop' }];
    expect(suggestion(sets, 0, last)?.id).toBe('l');
    expect(suggestion(sets, 1, last)?.id).toBe('l');
    expect(suggestion([{ id: 'a', weight: 50, reps: 8 }, { id: 'b' }], 1, last)?.id).toBe('a');
    expect(suggestion(sets, 2, last)).toBeUndefined();
    expect(suggestion([{ id: 'a' }], 0, [])).toBeUndefined();
  });
  it('fills blanks when ticked and clears them again when unticked', () => {
    const hint = { id: 'h', weight: 40, reps: 10 };
    const ticked = toggleDone({ id: 'a' }, hint);
    expect(ticked).toMatchObject({ id: 'a', weight: 40, reps: 10, done: true });
    expect(toggleDone(ticked, hint)).toEqual({ id: 'a' });
    const typed = toggleDone({ id: 'a', reps: 20 }, hint);
    expect(typed).toMatchObject({ weight: 40, reps: 20 });
    expect(toggleDone(typed, hint).reps).toBe(20);
  });
  it('finds the best lifts', () => {
    const r = records([{ id: 'a', weight: 100, reps: 5 }, { id: 'b', weight: 90, reps: 12 }, { id: 'c', reps: 30 }]);
    expect(describeSet(r.heaviest!)).toBe('100 × 5');
    expect(r.oneRep).toBe(126);
    expect(describeSet(r.mostReps!)).toBe('30 reps');
    expect(oneRepMax(100, 1)).toBe(100);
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
  const curls = (await db.entries.get('2'))!;
  expect(curls.sets).toEqual([]);
  expect((await db.exercises.toArray()).map((x) => x.name).sort()).toEqual(['Barbell curls', 'Push-ups']);
  const books = await db.books.toArray();
  expect(books.map((b) => b.title)).toEqual(['The Odyssey']);
  expect((await db.entries.get('4'))!.bookId).toBe(books[0].id);
  expect((await db.settings.get('bookId'))!.value).toBe(books[0].id);
  expect(await db.settings.get('language')).toBeUndefined();
  expect((await db.settings.get('languageGoal'))!.value).toBe('30 minutes');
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
  it('gives every set of a version 2 entry its own line', async () => {
    const rows = [
      { ...e('2026-12-26', 'exercise', 1), id: '1', label: 'Squats', weight: 100, sets: 3, reps: 5, detail: 'slow' },
      { ...e('2026-12-26', 'exercise', 1), id: '2', label: 'Push-ups', reps: 12 },
      { ...e('2026-12-26', 'exercise', 1), id: '3', label: 'Dips', sets: 900 },
      { ...e('2026-12-26', 'exercise', 1), id: '4' },
      { ...e('2026-12-26', 'water', 16), id: '5' },
    ];
    const check = async () => {
      const [squats, pushups, dips, plain, water] = await Promise.all(['1', '2', '3', '4', '5'].map((id) => db.entries.get(id)));
      expect(squats!.sets).toHaveLength(3);
      expect(squats!.sets![2]).toMatchObject({ weight: 100, reps: 5, done: true });
      expect(squats).toMatchObject({ detail: 'slow' });
      expect('weight' in squats! || 'reps' in squats!).toBe(false);
      expect(pushups!.sets).toHaveLength(1);
      expect(dips!.sets).toHaveLength(50);
      expect(dips!.detail).toBe('900 sets');
      expect(plain!.sets).toBeUndefined();
      expect(water!.amount).toBe(16);
    };
    db.close();
    await Dexie.delete('hephaestion-habits');
    const old = new Dexie('hephaestion-habits');
    old.version(2).stores({ entries: 'id, date', goals: '[habit+from]', settings: 'key', books: 'id', exercises: 'name' });
    await old.table('entries').bulkAdd(rows);
    old.close();
    await db.open();
    await check();
    await Promise.all(db.tables.map((t) => t.clear()));
    await importBackup({ app: 'hephaestion-habits', version: 2, goals: [], settings: [], books: [], exercises: [], entries: rows });
    await check();
  });
  it('turns version 3 language minutes into a yes for days that met the goal of the time', async () => {
    const min = (id: string, date: string, amount: number, label: string): Entry => ({ ...e(date, 'language', amount), id, label });
    const rows = [
      min('1', '2026-12-01', 15, 'Greek'), min('2', '2026-12-01', 15, 'Latin'),
      min('3', '2026-12-02', 20, 'French'),
      min('4', '2026-12-10', 20, 'French'),
      { ...e('2026-12-10', 'water', 16), id: '5' },
    ];
    const goals = [{ habit: 'language', from: '2026-12-05', value: 20 }];
    const check = async () => {
      expect(await db.entries.count()).toBe(4);
      expect(await db.entries.get('language|2026-12-01')).toMatchObject({ amount: 1, minutes: 30, detail: 'Greek 15 min, Latin 15 min' });
      expect(await db.entries.get('language|2026-12-02')).toMatchObject({ amount: 0, minutes: 20 });
      expect(await db.entries.get('language|2026-12-10')).toMatchObject({ amount: 1, minutes: 20 });
      expect((await db.settings.get('languageGoal'))!.value).toBe('20 minutes');
      expect(await db.settings.get('languages')).toBeUndefined();
    };
    db.close();
    await Dexie.delete('hephaestion-habits');
    const old = new Dexie('hephaestion-habits');
    old.version(3).stores({ entries: 'id, date', goals: '[habit+from]', settings: 'key', books: 'id', exercises: 'name', workouts: 'id' });
    await old.table('entries').bulkAdd(rows);
    await old.table('goals').bulkAdd(goals);
    await old.table('settings').add({ key: 'languages', value: ['Greek'] });
    old.close();
    await db.open();
    await check();
    await Promise.all(db.tables.map((t) => t.clear()));
    const file = { app: 'hephaestion-habits', version: 3, goals, settings: [], entries: rows };
    await importBackup(file);
    await importBackup(file);
    await check();
  });
  it('restores a version 1 backup the same way, even twice', async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
    const file = { app: 'hephaestion-habits', version: 1, goals: [], ...VERSION_1 };
    await importBackup(file);
    await importBackup(file);
    await expectVersion1Kept();
  });
});

describe('reminders', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });
  it('adds, edits, ticks and clears', async () => {
    await saveSetting('noteDraft', 'milk ');
    await addNote('milk ');
    expect((await db.settings.get('noteDraft'))!.value).toBe('');
    const [milk] = await db.notes.toArray();
    await editNote(milk.id, 'oat milk');
    await editNote(milk.id, '  ');
    expect((await db.notes.toArray())[0].text).toBe('oat milk');
    await db.notes.add({ id: 'new', text: 'call', at: milk.at + 1 });
    expect(noteOrder(await db.notes.toArray()).open.map((n) => n.text)).toEqual(['call', 'oat milk']);
    await tickNote('new', true);
    await tickNote(milk.id, true);
    await tickNote(milk.id, false);
    expect(noteOrder(await db.notes.toArray()).done.map((n) => n.text)).toEqual(['call']);
    await clearDoneNotes();
    expect(await db.notes.count()).toBe(1);
  });
  it('goes into a backup and back, without the draft', async () => {
    await addNote('stamps');
    await saveSetting('noteDraft', 'half a th');
    const file = JSON.parse(JSON.stringify(await exportBackup()));
    expect(file.settings).toEqual([]);
    const before = await db.notes.toArray();
    await db.notes.clear();
    await importBackup(file);
    expect(await db.notes.toArray()).toEqual(before);
    await importBackup({ ...file, version: 4, notes: undefined });
    await expect(importBackup({ ...file, notes: [{ id: 'x' }] })).rejects.toThrow();
  });
  it('keeps everything logged before there were reminders', async () => {
    await db.delete();
    const old = new Dexie('hephaestion-habits');
    old.version(4).stores({ entries: 'id, date', goals: '[habit+from]', settings: 'key', books: 'id', exercises: 'name', workouts: 'id' });
    const rows = {
      entries: [e('2020-01-05', 'water', 8), { ...e('2020-01-05', 'exercise', 1), label: 'Squat', sets: [{ id: 's', weight: 100, reps: 5 }] }],
      goals: [{ habit: 'water', from: '2020-01-01', value: 80 }],
      settings: [{ key: 'bookId', value: 'b' }],
      books: [{ id: 'b', title: 'Emma', author: 'Jane Austen', start: 0, at: 1 }],
      exercises: [{ name: 'Squat' }],
      workouts: [{ id: 'w', name: 'Legs', at: 1, exercises: [] }],
    };
    for (const [name, list] of Object.entries(rows)) await old.table(name).bulkAdd(list);
    const before = Object.fromEntries(await Promise.all(Object.keys(rows).map(async (n) => [n, await old.table(n).toArray()])));
    old.close();
    await db.open();
    for (const name of Object.keys(rows)) expect(await db.table(name).toArray()).toEqual(before[name]);
    expect(await db.notes.count()).toBe(0);
  });
});

describe('reminder times', () => {
  it('writes a calendar event with an alert at its start', () => {
    const when = '2020-01-05T09:30';
    const text = `Call Ana, then Bo; ${'é'.repeat(60)}\nsecond line`;
    const file = calendarFile({ id: 'n1', text }, when, new Date(0));
    const lines = file.split('\r\n');
    expect(lines.every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    const whole = file.replaceAll('\r\n ', '').split('\r\n');
    const utc = new Date(when).toISOString().replace(/[-:]|\.000/g, '');
    expect(whole).toContain(`DTSTART:${utc}`);
    expect(whole).toContain(`SUMMARY:Call Ana\\, then Bo\\; ${'é'.repeat(60)}`);
    expect(whole.some((l) => l.endsWith('\\nsecond line'))).toBe(true);
    expect(whole).toContain('TRIGGER:PT0S');
  });
  it('checks and words times', () => {
    expect(isLocalTime('2020-02-29T23:59')).toBe(true);
    for (const bad of ['2020-02-30T10:00', '2020-01-01', '', undefined]) expect(isLocalTime(bad)).toBe(false);
    expect(timeLabel('2020-01-05T09:30', new Date('2020-03-01T00:00')).replace(/\s/g, ' ')).toBe('Sun, Jan 5, 9:30 AM');
  });
  it('puts reminders whose time has come first', () => {
    const n = (id: string, at: number, when?: string) => ({ id, text: id, at, when });
    const { open } = noteOrder([n('later', 3, '2020-01-02T10:00'), n('due', 1, '2020-01-01T10:00'), n('plain', 4)], '2020-01-01T12:00');
    expect(open.map((x) => x.id)).toEqual(['due', 'plain', 'later']);
  });
});

describe('past records', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()));
  });
  const records = {
    app: 'hephaestion-add',
    books: [
      { title: 'Emma', author: 'Jane Austen', started: '2020-01-02', finished: '2020-01-09' },
      { title: 'Persuasion', author: 'Jane Austen', started: '2020-02-01', also: ['Persuassion'] },
    ],
    current: 'Persuasion',
    days: { walking: ['2020-01-05'] },
  };
  const text = `Here it is:\n${JSON.stringify(records).replace('"Emma"', '\u201cEmma\u201d')}\nThanks`;

  it('adds once, and again changes nothing', async () => {
    expect(await addRecords(readRecords(text))).toEqual({ books: 2, days: 1 });
    expect(await addRecords(readRecords(text))).toEqual({ books: 0, days: 0 });
    const books = await db.books.toArray();
    expect(shelfOrder(books).map((b) => b.title)).toEqual(['Persuasion', 'Emma']);
    expect(progress(books.find((b) => b.title === 'Emma')!, []).percent).toBe(100);
    expect((await db.settings.get('bookId'))!.value).toBe(books.find((b) => b.title === 'Persuasion')!.id);
    expect(await db.entries.count()).toBe(1);
    await importBackup(JSON.parse(JSON.stringify(await exportBackup())));
    expect(await db.books.toArray()).toEqual(books);
  });
  it('fills gaps in what is there without replacing it', async () => {
    await saveBook({ title: 'Persuassion', author: 'J. Austen', pages: 250, start: 40 });
    await saveBook({ title: 'Ulysses', author: '', start: 0 });
    await setYes('walking', '2020-01-05', true);
    await setMeasure('walking', '2020-01-05', 'minutes', 30);
    expect(await addRecords(readRecords(text))).toEqual({ books: 1, days: 0, keptCurrent: 'Ulysses' });
    const mine = (await db.books.toArray()).find((b) => b.title === 'Persuassion')!;
    expect(mine).toMatchObject({ author: 'J. Austen', pages: 250, start: 40, started: '2020-02-01' });
    expect((await db.entries.toArray())[0].minutes).toBe(30);
  });
  it('refuses anything else', () => {
    for (const bad of ['', 'hello', '{}', text.replace('2020-01-05', '2020-13-05'), text.replace('walking', 'water')]) {
      expect(() => readRecords(bad)).toThrow();
    }
  });
  it('sorts books into unfinished, then years, then undated', () => {
    const b = (id: string, more: object) => ({ id, title: id, author: '', start: 0, at: 1, ...more });
    const { reading, years } = bookYears(
      [b('old', { finished: '2019-05-01' }), b('now', {}), b('early', { finished: '2020-01-01' }), b('late', { finished: '2020-06-01' }), b('undated', { pages: 10, start: 10 })],
      [],
    );
    expect(reading.map((x) => x.id)).toEqual(['now']);
    expect(years.map((y) => [y.year, y.books.map((x) => x.id)])).toEqual([['2020', ['late', 'early']], ['2019', ['old']], ['', ['undated']]]);
  });
  it('puts dates in words', () => {
    expect(spanLabel('2020-01-02', '2020-01-09')).toBe('Jan 2 to Jan 9, 2020');
    expect(spanLabel('2020-01-02', '2020-01-02')).toBe('Jan 2, 2020');
    expect(spanLabel('2019-12-30', '2020-01-02')).toBe('Dec 30, 2019 to Jan 2, 2020');
    expect(spanLabel('2020-01-02')).toBe('Started Jan 2, 2020');
    expect(spanLabel()).toBe('');
  });
});

describe('book search', () => {
  it('keeps matches with a cover and copes with missing details', () => {
    const docs = [
      { key: '/works/1', title: 'The Odyssey', author_name: ['Homer', 'Emily Wilson', 'X'], cover_i: 5, number_of_pages_median: 324 },
      { key: '/works/2', title: 'No cover' },
      { key: '/works/3', title: 'Bare', cover_i: 6 },
    ];
    expect(readResults({ docs })).toEqual([
      { key: '/works/1', title: 'The Odyssey', author: 'Homer, Emily Wilson', pages: 324, coverId: 5 },
      { key: '/works/3', title: 'Bare', author: '', coverId: 6 },
    ]);
    expect(readResults(null)).toEqual([]);
    expect(readResults({ docs: 'x' })).toEqual([]);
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
  it('saves a workout and starts it another day, skipping what is there', async () => {
    const drop: ExerciseSet[] = [{ id: 'a', reps: 1 }, { id: 'b', kind: 'drop', reps: 1 }];
    await logExercise('2026-12-01', 'Squats', drop);
    await logExercise('2026-12-01', 'Running', []);
    const on = async (d: string) => (await db.entries.where('date').equals(d).toArray()).sort((a, b) => a.at - b.at);
    await saveWorkout('Legs', await on('2026-12-01'));
    await saveWorkout('legs', await on('2026-12-01'));
    const [w] = await db.workouts.toArray();
    expect(await db.workouts.count()).toBe(1);
    await logExercise('2026-12-02', 'running', []);
    await startWorkout('2026-12-02', w);
    const next = await on('2026-12-02');
    expect(next.map((x) => x.label)).toEqual(['Running', 'Squats']);
    expect(next[0].track).toBe('cardio');
    expect(next[1].sets!.map((s) => s.kind)).toEqual([undefined, 'drop']);
    await moveExercise('2026-12-02', next[1].id, -1);
    expect((await on('2026-12-02')).map((x) => x.label)).toEqual(['Squats', 'Running']);
    const file = JSON.parse(JSON.stringify(await exportBackup()));
    await db.workouts.clear();
    await importBackup(file);
    expect((await db.workouts.toArray())[0].exercises).toHaveLength(2);
  });
  it('deletes a saved exercise without touching the days it was logged on', async () => {
    await logExercise('2026-12-01', '10x push-ups', []);
    await removeFromCatalog('10x push-ups');
    expect(await db.exercises.count()).toBe(0);
    expect((await db.entries.toArray())[0].label).toBe('10x push-ups');
  });
  it('keeps one entry a day for walking and language', async () => {
    const day = '2026-12-01';
    await setYes('walking', day, true);
    await setMeasure('walking', day, 'miles', 1.5);
    expect(await db.entries.get(`walking|${day}`)).toMatchObject({ amount: 1, miles: 1.5 });
    await setYes('walking', day, false);
    expect(await db.entries.count()).toBe(0);
    await setMeasure('language', day, 'minutes', 25);
    await setYes('language', day, true);
    await setYes('language', day, false);
    expect(await db.entries.toArray()).toMatchObject([{ amount: 0, minutes: 25 }]);
    await importBackup(JSON.parse(JSON.stringify(await exportBackup())));
    await setMeasure('language', day, 'minutes', undefined);
    expect(await db.entries.count()).toBe(0);
  });
  it('says yes to reading without adding pages, and takes it all back', async () => {
    await sayRead('2026-12-01');
    await addEntry({ date: '2026-12-01', habit: 'reading', amount: 10 });
    await addEntry({ date: '2026-12-01', habit: 'water', amount: 8 });
    await importBackup(JSON.parse(JSON.stringify(await exportBackup())));
    expect(totalFor(totalsOf(await db.entries.toArray()), '2026-12-01', 'reading')).toBe(10);
    await clearReading('2026-12-01');
    expect(await db.entries.count()).toBe(1);
  });
  it('notes how a language was studied without changing the yes', async () => {
    const day = '2026-12-01';
    await setYes('language', day, true);
    expect(appOnlyDays(await db.entries.toArray()).size).toBe(0);
    await toggleStudy(day, 'app');
    expect(appOnlyDays(await db.entries.toArray()).has(day)).toBe(true);
    await toggleStudy(day, 'textbook');
    expect(appOnlyDays(await db.entries.toArray()).size).toBe(0);
    const all = await db.entries.toArray();
    expect(markFor(totalsOf(all), [], day, 'language')).toBe('done');
    await importBackup(JSON.parse(JSON.stringify(await exportBackup())));
    expect(all[0].study).toEqual(['app', 'textbook']);
    await setYes('language', day, false);
    expect(await db.entries.count()).toBe(0);
  });
  it('round-trips a backup without duplicating', async () => {
    await addEntry({ date: '2026-12-01', habit: 'reading', amount: 15, label: 'Emma' });
    await setGoal('reading', '2026-12-01', 45);
    await saveBook({ title: 'The Odyssey', author: 'Homer', pages: 300, start: 0, cover: 'data:image/jpeg;base64,AA' });
    await logExercise('2026-12-01', 'Squats', []);
    const file = JSON.parse(JSON.stringify(await exportBackup()));
    await importBackup(file);
    expect(await db.entries.count()).toBe(2);
    await Promise.all(db.tables.map((t) => t.clear()));
    await importBackup(file);
    expect((await db.entries.toArray()).map((x) => x.label).sort()).toEqual(['Emma', 'Squats']);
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
