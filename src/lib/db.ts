import Dexie, { type EntityTable, type Table, type Transaction } from 'dexie';
import { isDay } from './dates';
import { habitById, type HabitId } from './habits';

/** How an exercise was done. Any of it can be left out: no weight for push-ups, for example. */
export interface Effort {
  /** Pounds. */
  weight?: number;
  sets?: number;
  reps?: number;
}

/** One thing logged. A day's total is the sum of its entries. */
export interface Entry extends Effort {
  id: string;
  date: string;
  habit: HabitId;
  amount: number;
  /** The exercise, the book's title when logged, or the language. */
  label?: string;
  /** Reading only. */
  bookId?: string;
  /** Exercise only: a free note, such as "2 miles, 20 min". */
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
  /** A small JPEG as a data URL, so that it travels in the backup file. */
  cover?: string;
  at: number;
}

/** The catalog. Removing an exercise from it leaves past days alone. */
export interface Exercise {
  name: string;
}

export interface Settings {
  bookId: string;
  languages: string[];
  language: string;
  installHintClosed: boolean;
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
};

db.version(1).stores({ entries: 'id, date', goals: '[habit+from]', settings: 'key' });
db.version(2).stores({ books: 'id', exercises: 'name' }).upgrade(adoptVersion1);

const uid = () => crypto.randomUUID();
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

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

export const MAX_AMOUNT = 9999;

/** A whole number from what was typed, or null if it isn't a usable amount. */
export function parseAmount(s: string): number | null {
  const n = Math.round(Number(s.trim().replace(',', '.')));
  return s.trim() && Number.isFinite(n) && n >= 1 && n <= MAX_AMOUNT ? n : null;
}

/** A weight, set count or rep count as typed, or undefined while it is blank or unfinished. */
export function parseEffort(s: string): number | undefined {
  const n = Number(s.trim().replace(',', '.'));
  return s.trim() && Number.isFinite(n) && n >= 0 && n <= MAX_AMOUNT ? Math.round(n * 100) / 100 : undefined;
}

export const addEntry = (e: Omit<Entry, 'id' | 'at'>) => db.entries.add({ ...e, id: uid(), at: Date.now() });

export const removeEntry = (id: string) => db.entries.delete(id);

export const setGoal = (habit: HabitId, from: string, value: number) => db.goals.put({ habit, from, value });

export const saveSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => db.settings.put({ key, value });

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

const EFFORT = ['weight', 'sets', 'reps'] as const;

/** What was done the last time this exercise was logged before the given day. */
export function lastTime(entries: Entry[], name: string, day: string): Effort {
  let best: Entry | undefined;
  for (const e of entries) {
    if (e.habit !== 'exercise' || !e.label || !same(e.label, name) || e.date >= day) continue;
    if (EFFORT.every((k) => e[k] === undefined)) continue;
    if (!best || e.date > best.date || (e.date === best.date && e.at > best.at)) best = e;
  }
  const last: Effort = {};
  for (const k of EFFORT) if (best?.[k] !== undefined) last[k] = best[k];
  return last;
}

/** Lists an exercise under a day, starting from last time's numbers, and adds it to the catalog if it is new. */
export const logExercise = (date: string, name: string, last: Effort) =>
  db.transaction('rw', db.entries, db.exercises, async () => {
    const known = (await db.exercises.toArray()).find((x) => same(x.name, name));
    const label = known?.name ?? name.trim();
    if (!known) await db.exercises.add({ name: label });
    await addEntry({ date, habit: 'exercise', amount: 1, label, ...last });
  });

export const setEffort = (id: string, key: keyof Effort, value: number | undefined) =>
  db.entries.where('id').equals(id).modify((e) => {
    if (value === undefined) delete e[key];
    else e[key] = value;
  });

export const setNote = (id: string, note: string) =>
  db.entries.where('id').equals(id).modify((e) => {
    if (note.trim()) e.detail = note;
    else delete e.detail;
  });

export const removeFromCatalog = (name: string) => db.exercises.delete(name);

export function describeEffort({ weight, sets, reps }: Effort): string {
  const count = (n: number | undefined, one: string) => (n === undefined ? '' : `${n} ${n === 1 ? one : `${one}s`}`);
  const work = sets !== undefined && reps !== undefined ? `${sets} × ${reps}` : count(sets, 'set') || count(reps, 'rep');
  return [weight ? `${weight} lb` : '', work].filter(Boolean).join(', ');
}

// ---- books ----

export const pagesLogged = (entries: Entry[], bookId: string) =>
  entries.reduce((n, e) => (e.habit === 'reading' && e.bookId === bookId ? n + e.amount : n), 0);

/** The page reached, never past the end, and the percent through once the length is known. */
export function progress(book: Book, entries: Entry[]): { page: number; percent: number | null } {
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
    if (!book.id) await saveSetting('bookId', id);
  });

export const removeBook = (id: string) => db.books.delete(id);

// ---- backup ----

export interface Backup {
  app: 'hephaestion-habits';
  version: 1 | 2;
  exportedAt: string;
  entries: Entry[];
  goals: Goal[];
  settings: SettingRow[];
  books?: Book[];
  exercises?: Exercise[];
}

export async function exportBackup(): Promise<Backup> {
  return {
    app: 'hephaestion-habits',
    version: 2,
    exportedAt: new Date().toISOString(),
    entries: await db.entries.toArray(),
    goals: await db.goals.toArray(),
    settings: (await db.settings.toArray()).filter((s) => s.key !== 'installHintClosed'),
    books: await db.books.toArray(),
    exercises: await db.exercises.toArray(),
  };
}

const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const isAmount = (n: unknown): n is number => isNumber(n) && n > 0;
const isText = (s: unknown) => s === undefined || typeof s === 'string';
const isEffort = (n: unknown) => n === undefined || (isNumber(n) && n >= 0);

const validEntry = (e: Entry) =>
  !!e && typeof e.id === 'string' && isDay(e.date) && !!habitById(e.habit) && isAmount(e.amount) &&
  typeof e.at === 'number' && isText(e.label) && isText(e.detail) && isText(e.bookId) &&
  EFFORT.every((k) => isEffort(e[k]));
const validGoal = (g: Goal) => !!g && !!habitById(g.habit) && isDay(g.from) && isAmount(g.value);
const validBook = (b: Book) =>
  !!b && typeof b.id === 'string' && typeof b.title === 'string' && typeof b.author === 'string' && isNumber(b.start) &&
  isNumber(b.at) && (b.pages === undefined || isAmount(b.pages)) &&
  (b.cover === undefined || (typeof b.cover === 'string' && b.cover.startsWith('data:image/')));
const validExercise = (x: Exercise) => !!x && typeof x.name === 'string' && x.name !== '';
const validSetting = (s: SettingRow) => {
  if (!s) return false;
  if (s.key === 'languages') return Array.isArray(s.value) && s.value.every((v) => typeof v === 'string');
  return ['book', 'bookId', 'language'].includes(s.key) && typeof s.value === 'string';
};
const all = <T>(rows: unknown, valid: (row: T) => boolean): rows is T[] => Array.isArray(rows) && rows.every(valid);

/** Adds the backup to what is here. Restoring the same file twice changes nothing. */
export async function importBackup(data: unknown): Promise<number> {
  const b = data as Backup;
  if (
    !b || b.app !== 'hephaestion-habits' || !all(b.entries, validEntry) || !all(b.goals, validGoal) ||
    !all(b.settings, validSetting) || !all(b.books ?? [], validBook) || !all(b.exercises ?? [], validExercise)
  ) {
    throw new Error('That file isn’t a Hephaestion backup. Nothing was changed.');
  }
  await db.transaction('rw', db.tables, async (tx) => {
    await db.entries.bulkPut(b.entries);
    await db.goals.bulkPut(b.goals);
    await db.settings.bulkPut(b.settings);
    await db.books.bulkPut(b.books ?? []);
    await db.exercises.bulkPut(b.exercises ?? []);
    if (b.version === 1) await adoptVersion1(tx);
  });
  return b.entries.length;
}

// ---- the app that lived at this address before ----

const OLD_DB = 'hephaestion';
export const hasOldData = () => Dexie.exists(OLD_DB);
export const deleteOldData = () => Dexie.delete(OLD_DB);
