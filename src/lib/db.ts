import Dexie, { type EntityTable, type Table, type Transaction } from 'dexie';
import { isLocalTime, localTime } from './calendar';
import { dayKey, isDay } from './dates';
import { habitById, STUDIES, type HabitId, type Measure, type Study } from './habits';
import { trackFor } from './library';
import { ALL_FIELDS, blankSets, hasNumbers, kindsOf, type ExerciseSet, type SetKind, type Track } from './sets';

/**
 * One thing logged. A day's total is the sum of its entries.
 * Habits that are only a yes or no, exercise aside, have a single entry a day, with an amount of 1 for a yes. An amount of 0
 * means that only the optional numbers were filled in. Reading's amounts are pages, and an amount
 * of 0 is a plain yes with no pages given.
 */
export interface Entry {
  id: string;
  date: string;
  habit: HabitId;
  amount: number;
  /** The exercise, the book's title when logged. */
  label?: string;
  /** Reading only. */
  bookId?: string;
  /** Exercise only. */
  sets?: ExerciseSet[];
  /** Exercise only. Weight and reps when left out. */
  track?: Track;
  /** Walking, meditating and language only. */
  minutes?: number;
  /** Walking only. */
  miles?: number;
  /** Language only: how it was studied, when that was said. */
  study?: Study[];
  /** Exercise: a free note. Language: which languages were studied, for days logged before they were dropped. */
  detail?: string;
  at: number;
}

export interface Goal {
  habit: HabitId;
  from: string;
  value: number;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  /** Total pages, once known. */
  pages?: number;
  /** Where in the book logging began. The current page is this plus the pages logged. */
  start: number;
  /** A small JPEG as a data URL, so that it travels in the backup file. Rarely, an Open Library address instead. */
  cover?: string;
  /** Days, when known. A finish date makes the book finished, whatever the pages say. */
  started?: string;
  finished?: string;
  at: number;
}

/** The catalog. Removing an exercise from it leaves past days alone. */
export interface Exercise {
  name: string;
  track?: Track;
}

/** A saved group of exercises. The numbers come from the last time each one was done. */
export interface Workout {
  id: string;
  name: string;
  exercises: { name: string; track?: Track; kinds: (SetKind | null)[] }[];
  at: number;
}

export interface Settings {
  bookId: string;
  /** The language goal, in the owner's words. */
  languageGoal: string;
  installHintClosed: boolean;
  /** Seconds to rest after a set. Zero turns the timer off. */
  rest: number;
  /** When the running rest ends, in milliseconds. Zero when there is none. */
  restUntil: number;
  /** What is typed in the reminder box and not added yet. */
  noteDraft: string;
}

/** A reminder. */
export interface Note {
  id: string;
  text: string;
  at: number;
  /** When it was ticked off. */
  done?: number;
  /** Date and time to be reminded, as in "2026-12-28T09:00". */
  when?: string;
  /** The time last handed to the iPhone's Calendar, which is what sounds the alert. */
  alert?: string;
}

interface SettingRow {
  key: string;
  value: unknown;
}

/** Everything lives in IndexedDB on this phone. Nothing is sent anywhere. */
export const db = new Dexie('hephaestion-habits') as Dexie & {
  entries: EntityTable<Entry, 'id'>;
  goals: Table<Goal, [HabitId, string]>;
  settings: EntityTable<SettingRow, 'key'>;
  books: EntityTable<Book, 'id'>;
  exercises: EntityTable<Exercise, 'name'>;
  workouts: EntityTable<Workout, 'id'>;
  notes: EntityTable<Note, 'id'>;
};

db.version(1).stores({ entries: 'id, date', goals: '[habit+from]', settings: 'key' });
db.version(2).stores({ books: 'id', exercises: 'name' }).upgrade(adoptVersion1);
db.version(3).stores({ workouts: 'id' }).upgrade((tx) =>
  tx.table<Entry>('entries').toCollection().modify((e, ref) => {
    ref.value = splitSets(e);
  }),
);

db.version(4).upgrade(adoptVersion3);
db.version(5).stores({ notes: 'id' });

const uid = () => crypto.randomUUID();
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Versions 1 and 2 kept one weight and rep count for all sets, and only the number of sets. */
interface OldEffort {
  weight?: number;
  sets?: number;
  reps?: number;
}
const MOST_SETS = 50;

/** Gives each set of an older entry its own line. Newer entries come back as they are. */
export function splitSets(entry: Entry): Entry {
  if (!entry || entry.habit !== 'exercise' || Array.isArray(entry.sets)) return entry;
  const { weight, sets, reps, ...rest } = entry as Omit<Entry, 'sets'> & OldEffort;
  if (!rest.label) return rest;
  const next: Entry = { ...rest, sets: [] };
  if (weight === undefined && reps === undefined && sets === undefined) return next;
  const count = Math.max(1, Math.min(MOST_SETS, Math.round(sets ?? 1)));
  next.sets = Array.from({ length: count }, () => ({
    id: uid(),
    ...(weight !== undefined ? { weight } : {}),
    ...(reps !== undefined ? { reps } : {}),
    done: true,
  }));
  if (sets !== undefined && sets !== count) next.detail = [rest.detail, `${sets} sets`].filter(Boolean).join(', ');
  return next;
}

/**
 * Version 1 kept books and exercises only as text on each entry. This gives every one of them a
 * book or a catalog line. It runs once on the phone, and again when a version 1 backup is restored.
 */
async function adoptVersion1(tx: Transaction): Promise<void> {
  const entries = tx.table<Entry, string>('entries');
  const books = tx.table<Book, string>('books');
  const exercises = tx.table<Exercise, string>('exercises');
  const settings = tx.table<SettingRow, string>('settings');

  const shelf = await books.toArray();
  const catalog = await exercises.toArray();
  const bookFor = async (title: string) => {
    let book = shelf.find((b) => same(b.title, title));
    if (!book) {
      book = { id: uid(), title: title.trim(), author: '', start: 0, at: Date.now() };
      shelf.push(book);
      await books.add(book);
    }
    return book.id;
  };

  for (const e of await entries.toArray()) {
    if (!e.label) continue;
    if (e.habit === 'reading' && !e.bookId) await entries.update(e.id, { bookId: await bookFor(e.label) });
    if (e.habit === 'exercise' && !catalog.some((x) => same(x.name, e.label!))) {
      catalog.push({ name: e.label });
      await exercises.add({ name: e.label });
    }
  }
  const current = await settings.get('book');
  if (typeof current?.value === 'string' && current.value.trim()) {
    await settings.put({ key: 'bookId', value: await bookFor(current.value) });
  }
  await settings.delete('book');
}

const dayEntryId = (habit: HabitId, date: string) => `${habit}|${date}`;

/**
 * Up to version 3, language was minutes per language against a goal in minutes. This turns each day
 * into one entry: a yes if the goal was met, the minutes, and a note of which languages they were.
 */
async function adoptVersion3(tx: Transaction): Promise<void> {
  const entries = tx.table<Entry, string>('entries');
  const settings = tx.table<SettingRow, string>('settings');
  const goals = (await tx.table<Goal>('goals').toArray()).filter((g) => g.habit === 'language');
  const today = dayKey(new Date());
  const goalOn = (day: string) =>
    goals.filter((g) => g.from <= day).sort((a, b) => b.from.localeCompare(a.from))[0]?.value ?? 30;

  const days = new Map<string, Entry[]>();
  for (const e of await entries.toArray()) {
    if (e.habit !== 'language' || e.id === dayEntryId('language', e.date)) continue;
    days.set(e.date, [...(days.get(e.date) ?? []), e]);
  }
  for (const [date, old] of days) {
    const id = dayEntryId('language', date);
    const minutes = old.reduce((n, e) => n + e.amount, 0);
    const detail = old.filter((e) => e.label).map((e) => `${e.label} ${e.amount} min`).join(', ');
    if (!(await entries.get(id))) {
      await entries.add({
        id, date, habit: 'language', amount: minutes >= goalOn(date) ? 1 : 0, minutes, ...(detail ? { detail } : {}), at: old[0].at,
      });
    }
    await entries.bulkDelete(old.map((e) => e.id));
  }
  if (!(await settings.get('languageGoal'))) await settings.put({ key: 'languageGoal', value: `${goalOn(today)} minutes` });
  await settings.bulkDelete(['languages', 'language']);
}

export const MAX_AMOUNT = 9999;

/** A whole number from what was typed, or null if it isn't a usable amount. */
export function parseAmount(s: string): number | null {
  const n = Math.round(Number(s.trim().replace(',', '.')));
  return s.trim() && Number.isFinite(n) && n >= 1 && n <= MAX_AMOUNT ? n : null;
}

/** A weight, rep count, distance or time as typed, or undefined while it is blank or unfinished. */
export function parseNumber(s: string): number | undefined {
  const n = Number(s.trim().replace(',', '.'));
  return s.trim() && Number.isFinite(n) && n >= 0 && n <= MAX_AMOUNT ? Math.round(n * 100) / 100 : undefined;
}

export const addEntry = (e: Omit<Entry, 'id' | 'at'>) => db.entries.add({ ...e, id: uid(), at: Date.now() });

export const removeEntry = (id: string) => db.entries.delete(id);

export const setGoal = (habit: HabitId, from: string, value: number) => db.goals.put({ habit, from, value });

export const saveSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => db.settings.put({ key, value });

// ---- plain yes or no ----

/** Changes a day's single entry, creating it when needed and dropping it once nothing is left in it. */
const changeDay = (habit: HabitId, date: string, change: (e: Entry) => Entry) =>
  db.transaction('rw', db.entries, async () => {
    const id = dayEntryId(habit, date);
    const e = change((await db.entries.get(id)) ?? { id, date, habit, amount: 0, at: Date.now() });
    if (e.amount === 0 && e.minutes === undefined && e.miles === undefined) await db.entries.delete(id);
    else await db.entries.put(e);
  });

/** Taking a yes back also clears its details, unless those stand on their own. */
export const setYes = (habit: HabitId, date: string, yes: boolean) =>
  changeDay(habit, date, (e) => {
    if (yes) return { ...e, amount: 1 };
    const { study: _, ...rest } = e;
    if (habitById(habit)!.yesNo?.always) return { ...rest, amount: 0 };
    const { minutes: __, miles: ___, ...bare } = rest;
    return { ...bare, amount: 0 };
  });

/** Adds or takes away one way of studying. A day can have both. */
export const toggleStudy = (date: string, study: Study) =>
  changeDay('language', date, (e) => {
    const now = e.study ?? [];
    return { ...e, study: now.includes(study) ? now.filter((s) => s !== study) : [...now, study] };
  });

export const setMeasure = (habit: HabitId, date: string, key: Measure, value: number | undefined) =>
  changeDay(habit, date, (e) => {
    const next = { ...e };
    if (value) next[key] = value;
    else delete next[key];
    return next;
  });

// ---- reading ----

export const sayRead = (date: string) => db.entries.put({ id: dayEntryId('reading', date), date, habit: 'reading', amount: 0, at: Date.now() });

/** Takes back the day's yes, along with any pages logged. */
export const clearReading = (date: string) => db.entries.where('date').equals(date).filter((e) => e.habit === 'reading').delete();

// ---- exercise ----
// Exercise is a yes for the day. An entry with no label is a plain yes; named ones are the details under it.

/** Removes one exercise but keeps the day's yes, even if it was the last one listed. */
export const removeExercise = (e: Entry) =>
  db.transaction('rw', db.entries, async () => {
    await db.entries.delete(e.id);
    const left = await db.entries.where('date').equals(e.date).filter((x) => x.habit === 'exercise').count();
    if (left === 0) await addEntry({ date: e.date, habit: 'exercise', amount: 1 });
  });

/** Takes back the day's yes, along with anything listed under it. */
export const clearExercise = (date: string) =>
  db.entries.where('date').equals(date).filter((e) => e.habit === 'exercise').delete();

/** Past days this exercise was logged with numbers, newest first. */
export const pastEntries = (entries: Entry[], name: string, before: string) =>
  entries
    .filter((e) => e.habit === 'exercise' && !!e.label && same(e.label, name) && e.date < before && !!e.sets?.some(hasNumbers))
    .sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);

/** The sets from the last time, leaving out any that were never filled in. */
export const lastTime = (entries: Entry[], name: string, day: string): ExerciseSet[] =>
  pastEntries(entries, name, day)[0]?.sets?.filter(hasNumbers) ?? [];

/** Lists an exercise under a day, with blank sets in last time's pattern, and saves it to the catalog if it is new. */
export const logExercise = (date: string, name: string, last: ExerciseSet[]) =>
  db.transaction('rw', db.entries, db.exercises, async () => {
    const known = (await db.exercises.toArray()).find((x) => same(x.name, name));
    const label = known?.name ?? name.trim();
    const track = known?.track ?? trackFor(label);
    if (!known) await db.exercises.add({ name: label, ...(track ? { track } : {}) });
    await addEntry({ date, habit: 'exercise', amount: 1, label, ...(track ? { track } : {}), sets: blankSets(kindsOf(last)) });
  });

/** Changes an entry's sets from whatever is stored at that moment, so quick edits don't undo each other. */
export const changeSets = (id: string, change: (sets: ExerciseSet[]) => ExerciseSet[]) =>
  db.entries.where('id').equals(id).modify((e) => {
    e.sets = change(e.sets ?? []);
  });

export const setTrack = (entry: Entry, track: Track) =>
  db.transaction('rw', db.entries, db.exercises, async () => {
    await db.entries.update(entry.id, { track });
    await db.exercises.filter((x) => same(x.name, entry.label ?? '')).modify({ track });
  });

/** Moves an exercise one place up or down in its day. */
export const moveExercise = (date: string, id: string, by: -1 | 1) =>
  db.transaction('rw', db.entries, async () => {
    const list = (await db.entries.where('date').equals(date).toArray())
      .filter((e) => e.habit === 'exercise' && e.label)
      .sort((a, b) => a.at - b.at);
    const i = list.findIndex((e) => e.id === id);
    if (i < 0 || !list[i + by]) return;
    const start = list[0].at;
    [list[i], list[i + by]] = [list[i + by], list[i]];
    await db.entries.bulkPut(list.map((e, k) => ({ ...e, at: start + k })));
  });

// ---- workouts ----

/** Saves a day's exercises as a workout. One with the same name is replaced. */
export const saveWorkout = (name: string, listed: Entry[]) =>
  db.transaction('rw', db.workouts, async () => {
    const old = (await db.workouts.toArray()).find((w) => same(w.name, name));
    await db.workouts.put({
      id: old?.id ?? uid(),
      name: name.trim(),
      exercises: listed.map((e) => ({ name: e.label!, ...(e.track ? { track: e.track } : {}), kinds: kindsOf(e.sets ?? []) })),
      at: Date.now(),
    });
  });

/** Lists a workout's exercises under a day, skipping any already there. */
export const startWorkout = (date: string, w: Workout) =>
  db.transaction('rw', db.entries, async () => {
    const there = (await db.entries.where('date').equals(date).toArray()).filter((e) => e.habit === 'exercise' && e.label);
    const at = Math.max(Date.now(), ...there.map((e) => e.at + 1));
    await db.entries.bulkAdd(
      w.exercises
        .filter((x) => !there.some((e) => same(e.label!, x.name)))
        .map((x, i) => ({
          id: uid(), date, habit: 'exercise' as const, amount: 1, label: x.name, ...(x.track ? { track: x.track } : {}),
          sets: blankSets(x.kinds), at: at + i,
        })),
    );
  });

export const removeWorkout = (id: string) => db.workouts.delete(id);

export const setNote = (id: string, note: string) =>
  db.entries.where('id').equals(id).modify((e) => {
    if (note.trim()) e.detail = note;
    else delete e.detail;
  });

export const removeFromCatalog = (name: string) => db.exercises.delete(name);

// ---- books ----

export const pagesLogged = (entries: Entry[], bookId: string) =>
  entries.reduce((n, e) => (e.habit === 'reading' && e.bookId === bookId ? n + e.amount : n), 0);

/** The page reached, never past the end, and the percent through once the length is known. */
export function progress(book: Book, entries: Entry[]): { page: number; percent: number | null } {
  if (book.finished) return { page: book.pages ?? 0, percent: 100 };
  const reached = Math.max(0, book.start + pagesLogged(entries, book.id));
  if (!book.pages) return { page: reached, percent: null };
  const page = Math.min(book.pages, reached);
  // Rounded down, so that 100% always means the last page.
  return { page, percent: Math.floor((page / book.pages) * 100) };
}

export const saveBook = (book: Omit<Book, 'id' | 'at'> & { id?: string; at?: number }) =>
  db.transaction('rw', db.books, db.settings, async () => {
    const id = book.id ?? uid();
    await db.books.put({ ...book, id, at: book.at ?? Date.now() });
    // A new book becomes the current one, unless it is being added as already read.
    if (!book.id && !book.finished) await saveSetting('bookId', id);
  });

export const finishBook = (id: string, day: string) => db.books.update(id, { finished: day });

/** The order on the shelf: unfinished books, newest first, then finished ones by finish date. */
export const shelfOrder = (books: Book[]) =>
  [...books].sort((a, b) =>
    !a.finished || !b.finished ? Number(!!a.finished) - Number(!!b.finished) || b.at - a.at : b.finished.localeCompare(a.finished) || b.at - a.at,
  );

/** Unfinished books, then finished ones by the year they were finished. Those without a date come last. */
export function bookYears(books: Book[], entries: Entry[]) {
  const reading: Book[] = [];
  const byYear = new Map<string, Book[]>();
  for (const b of shelfOrder(books)) {
    const year = b.finished?.slice(0, 4) ?? '';
    if (progress(b, entries).percent !== 100) reading.push(b);
    else byYear.set(year, [...(byYear.get(year) ?? []), b]);
  }
  const years = [...byYear].map(([year, list]) => ({ year, books: list })).sort((a, b) => b.year.localeCompare(a.year));
  return { reading, years };
}

export const removeBook = (id: string) => db.books.delete(id);

// ---- reminders ----

/** Still to do, those whose time has come first and then newest first; and done, most recently ticked first. */
export function noteOrder(notes: Note[], now = localTime(new Date())) {
  const due = (n: Note) => Number(!!n.when && n.when <= now);
  return {
    open: notes.filter((n) => !n.done).sort((a, b) => due(b) - due(a) || b.at - a.at),
    done: notes.filter((n) => n.done).sort((a, b) => b.done! - a.done!),
  };
}

/** Adds a note and empties the draft it was typed in. */
export const addNote = (text: string) =>
  db.transaction('rw', db.notes, db.settings, async () => {
    const id = uid();
    await db.notes.add({ id, text: text.trim(), at: Date.now() });
    await saveSetting('noteDraft', '');
    return id;
  });

/** Saves while typing. An emptied note keeps its last words until it is deleted. */
export const editNote = async (id: string, text: string) => {
  if (text.trim()) await db.notes.update(id, { text: text.trim() });
};

export const setNoteTime = (id: string, when: string) => db.notes.update(id, { when: when || undefined });
export const setNoteAlert = (id: string, when: string) => db.notes.update(id, { alert: when });
export const tickNote = (id: string, done: boolean) => db.notes.update(id, { done: done ? Date.now() : undefined });
export const removeNote = (id: string) => db.notes.delete(id);
export const clearDoneNotes = () => db.notes.filter((n) => !!n.done).delete();

// ---- backup ----

export interface Backup {
  app: 'hephaestion-habits';
  version: 1 | 2 | 3 | 4 | 5;
  exportedAt: string;
  entries: Entry[];
  goals: Goal[];
  settings: SettingRow[];
  books?: Book[];
  exercises?: Exercise[];
  workouts?: Workout[];
  notes?: Note[];
}

const NOT_BACKED_UP = ['installHintClosed', 'restUntil', 'noteDraft'];

export async function exportBackup(): Promise<Backup> {
  return {
    app: 'hephaestion-habits',
    version: 5,
    exportedAt: new Date().toISOString(),
    entries: await db.entries.toArray(),
    goals: await db.goals.toArray(),
    settings: (await db.settings.toArray()).filter((s) => !NOT_BACKED_UP.includes(s.key)),
    books: await db.books.toArray(),
    exercises: await db.exercises.toArray(),
    workouts: await db.workouts.toArray(),
    notes: await db.notes.toArray(),
  };
}

const all = <T>(rows: unknown, valid: (row: T) => boolean): rows is T[] => Array.isArray(rows) && rows.every(valid);
const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const isAmount = (n: unknown): n is number => isNumber(n) && n > 0;
const isText = (s: unknown) => s === undefined || typeof s === 'string';
const isTrack = (t: unknown) => t === undefined || t === 'reps' || t === 'cardio' || t === 'time';
const isKind = (k: unknown) => k === undefined || k === null || k === 'warmup' || k === 'drop' || k === 'failure';

const validSet = (s: ExerciseSet) =>
  !!s && typeof s.id === 'string' && isKind(s.kind) && ALL_FIELDS.every((f) => s[f] === undefined || (isNumber(s[f]) && s[f] >= 0));
const validEntry = (e: Entry) =>
  !!e && typeof e.id === 'string' && isDay(e.date) && !!habitById(e.habit) && (isAmount(e.amount) || (e.amount === 0 && (e.habit === 'reading' || isAmount(e.minutes ?? e.miles)))) &&
  (e.minutes === undefined || isAmount(e.minutes)) && (e.miles === undefined || isAmount(e.miles)) &&
  typeof e.at === 'number' && isText(e.label) && isText(e.detail) && isText(e.bookId) &&
  (e.study === undefined || all(e.study, (x: Study) => STUDIES.some((s) => s.id === x))) &&
  isTrack(e.track) && (e.sets === undefined || all(e.sets, validSet));
const validGoal = (g: Goal) => !!g && !!habitById(g.habit) && isDay(g.from) && isAmount(g.value);
const isDayOrNone = (d: unknown) => d === undefined || isDay(d);
const validBook = (b: Book) =>
  !!b && typeof b.id === 'string' && typeof b.title === 'string' && typeof b.author === 'string' && isNumber(b.start) &&
  isNumber(b.at) && isDayOrNone(b.started) && isDayOrNone(b.finished) && (b.pages === undefined || isAmount(b.pages)) &&
  (b.cover === undefined || (typeof b.cover === 'string' && (b.cover.startsWith('data:image/') || b.cover.startsWith('https://covers.openlibrary.org/'))));
const validExercise = (x: Exercise) => !!x && typeof x.name === 'string' && x.name !== '' && isTrack(x.track);
const validWorkout = (w: Workout) =>
  !!w && typeof w.id === 'string' && typeof w.name === 'string' && isNumber(w.at) &&
  all(w.exercises, (x: Workout['exercises'][number]) => validExercise(x) && all(x.kinds, isKind));
const validNote = (n: Note) =>
  !!n && typeof n.id === 'string' && typeof n.text === 'string' && isNumber(n.at) && (n.done === undefined || isNumber(n.done)) &&
  (n.when === undefined || isLocalTime(n.when)) && (n.alert === undefined || isLocalTime(n.alert));
const validSetting = (s: SettingRow) => {
  if (!s) return false;
  if (s.key === 'languages') return Array.isArray(s.value) && s.value.every((v) => typeof v === 'string');
  if (s.key === 'rest') return isNumber(s.value) && s.value >= 0;
  if (s.key === 'walkingFrom') return isDay(s.value); // Written by an earlier version, no longer used.
  return ['book', 'bookId', 'language', 'languageGoal'].includes(s.key) && typeof s.value === 'string';
};

/** Adds the backup to what is here. Restoring the same file twice changes nothing. */
export async function importBackup(data: unknown): Promise<number> {
  const b = data as Backup;
  const entries = Array.isArray(b?.entries) ? b.entries.map(splitSets) : null;
  if (
    !b || b.app !== 'hephaestion-habits' || !all(entries, validEntry) || !all(b.goals, validGoal) ||
    !all(b.settings, validSetting) || !all(b.books ?? [], validBook) || !all(b.exercises ?? [], validExercise) ||
    !all(b.workouts ?? [], validWorkout) || !all(b.notes ?? [], validNote)
  ) {
    throw new Error('That file isn’t a Hephaestion backup. Nothing was changed.');
  }
  await db.transaction('rw', db.tables, async (tx) => {
    await db.entries.bulkPut(entries);
    await db.goals.bulkPut(b.goals);
    await db.settings.bulkPut(b.settings);
    await db.books.bulkPut(b.books ?? []);
    await db.exercises.bulkPut(b.exercises ?? []);
    await db.workouts.bulkPut(b.workouts ?? []);
    await db.notes.bulkPut(b.notes ?? []);
    if (b.version === 1) await adoptVersion1(tx);
    if (b.version < 4) await adoptVersion3(tx);
  });
  return entries.length;
}

// ---- adding past records ----

/** Records from before the app, written by hand or by Claude, to paste in on the phone. */
export interface Records {
  app: 'hephaestion-add';
  /** `also` lists other spellings the book may already be saved under. */
  books?: { title: string; author?: string; started?: string; finished?: string; also?: string[] }[];
  /** The title of the book being read. Used only if no other book is. */
  current?: string;
  /** Days with a yes, for habits that are only a yes or no. */
  days?: Partial<Record<HabitId, string[]>>;
}

export interface Added {
  books: number;
  days: number;
  /** Set when the book being read was left alone because another one already was. */
  keptCurrent?: string;
}

const validRecord = (b: NonNullable<Records['books']>[number]) =>
  !!b && typeof b.title === 'string' && b.title.trim() !== '' && isText(b.author) && isDayOrNone(b.started) && isDayOrNone(b.finished) &&
  (b.also === undefined || all(b.also, (t: string) => typeof t === 'string'));
const plainYes = (id: string) => !!habitById(id)?.yesNo && id !== 'exercise';

/** Reads pasted text, forgiving what a phone keyboard or a copied message adds around it. */
export function readRecords(text: string): Records {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  let r: Records | undefined;
  try {
    r = JSON.parse(text.slice(start, end + 1).replace(/[\u201c\u201d]/g, '"').replace(/\u00a0/g, ' ')) as Records;
  } catch {
    // Reported below, the same as any other text that isn't records.
  }
  if (
    !r || r.app !== 'hephaestion-add' || !all(r.books ?? [], validRecord) || !isText(r.current) ||
    !Object.entries(r.days ?? {}).every(([id, days]) => plainYes(id) && all(days, isDay))
  ) {
    throw new Error('That text couldn\u2019t be read. Copy all of it and try again. Nothing was changed.');
  }
  return r;
}

/** Adds what is missing and leaves everything already logged as it is, so doing it twice changes nothing. */
export const addRecords = (r: Records) =>
  db.transaction('rw', db.entries, db.books, db.settings, async (): Promise<Added> => {
    const added: Added = { books: 0, days: 0 };
    const shelf = await db.books.toArray();
    const find = (title: string) => shelf.find((b) => same(b.title, title));

    for (const { title, author, started, finished, also = [] } of r.books ?? []) {
      const old = [title, ...also].map(find).find(Boolean);
      if (old) {
        if (!old.author && author) old.author = author;
        if (!old.started && started) old.started = started;
        if (!old.finished && finished) old.finished = finished;
        await db.books.put(old);
        continue;
      }
      const book: Book = {
        id: uid(), title: title.trim(), author: author ?? '', start: 0, at: Date.now(),
        ...(started ? { started } : {}), ...(finished ? { finished } : {}),
      };
      shelf.push(book);
      await db.books.add(book);
      added.books++;
    }

    const record = r.books?.find((b) => same(b.title, r.current ?? ''));
    const wanted = r.current ? [r.current, ...(record?.also ?? [])].map(find).find(Boolean) : undefined;
    if (wanted) {
      const id = (await db.settings.get('bookId'))?.value;
      const now = shelf.find((b) => b.id === id);
      if (!now || now.finished) await saveSetting('bookId', wanted.id);
      else if (now.id !== wanted.id) added.keptCurrent = now.title;
    }

    for (const [habit, days] of Object.entries(r.days ?? {}) as [HabitId, string[]][]) {
      for (const date of days) {
        const id = dayEntryId(habit, date);
        const old = await db.entries.get(id);
        if (old && old.amount > 0) continue;
        await db.entries.put({ at: Date.now(), ...old, id, date, habit, amount: 1 });
        added.days++;
      }
    }
    return added;
  });

// ---- the app that lived at this address before ----

const OLD_DB = 'hephaestion';
export const hasOldData = () => Dexie.exists(OLD_DB);
export const deleteOldData = () => Dexie.delete(OLD_DB);
