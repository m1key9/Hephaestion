import Dexie, { type EntityTable, type Table } from 'dexie';
import { isDay } from './dates';
import { habitById, type HabitId } from './habits';

/** One thing logged. A day's total is the sum of its entries. */
export interface Entry {
  id: string;
  date: string;
  habit: HabitId;
  amount: number;
  /** The exercise, the book or the language. */
  label?: string;
  /** Exercise only: sets, distance, time. */
  detail?: string;
  at: number;
}

export interface Goal {
  habit: HabitId;
  from: string;
  value: number;
}

export interface Settings {
  book: string;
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
};

db.version(1).stores({ entries: 'id, date', goals: '[habit+from]', settings: 'key' });

export const MAX_AMOUNT = 9999;

/** A whole number from what was typed, or null if it isn't a usable amount. */
export function parseAmount(s: string): number | null {
  const n = Math.round(Number(s.trim().replace(',', '.')));
  return s.trim() && Number.isFinite(n) && n >= 1 && n <= MAX_AMOUNT ? n : null;
}

export const addEntry = (e: Omit<Entry, 'id' | 'at'>) => db.entries.add({ ...e, id: crypto.randomUUID(), at: Date.now() });

export const removeEntry = (id: string) => db.entries.delete(id);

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

export const setGoal = (habit: HabitId, from: string, value: number) => db.goals.put({ habit, from, value });

export const saveSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => db.settings.put({ key, value });

// ---- backup ----

export interface Backup {
  app: 'hephaestion-habits';
  version: 1;
  exportedAt: string;
  entries: Entry[];
  goals: Goal[];
  settings: SettingRow[];
}

export async function exportBackup(): Promise<Backup> {
  return {
    app: 'hephaestion-habits',
    version: 1,
    exportedAt: new Date().toISOString(),
    entries: await db.entries.toArray(),
    goals: await db.goals.toArray(),
    settings: (await db.settings.toArray()).filter((s) => s.key !== 'installHintClosed'),
  };
}

const isAmount = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const isText = (s: unknown) => s === undefined || typeof s === 'string';

const validEntry = (e: Entry) =>
  !!e && typeof e.id === 'string' && isDay(e.date) && !!habitById(e.habit) && isAmount(e.amount) &&
  typeof e.at === 'number' && isText(e.label) && isText(e.detail);
const validGoal = (g: Goal) => !!g && !!habitById(g.habit) && isDay(g.from) && isAmount(g.value);
const validSetting = (s: SettingRow) => {
  if (!s) return false;
  if (s.key === 'languages') return Array.isArray(s.value) && s.value.every((v) => typeof v === 'string');
  return (s.key === 'book' || s.key === 'language') && typeof s.value === 'string';
};

/** Adds the backup to what is here. Restoring the same file twice changes nothing. */
export async function importBackup(data: unknown): Promise<number> {
  const b = data as Backup;
  if (
    !b || b.app !== 'hephaestion-habits' || !Array.isArray(b.entries) || !Array.isArray(b.goals) ||
    !Array.isArray(b.settings) || !b.entries.every(validEntry) || !b.goals.every(validGoal) || !b.settings.every(validSetting)
  ) {
    throw new Error('That file isn’t a Hephaestion backup. Nothing was changed.');
  }
  await db.transaction('rw', db.entries, db.goals, db.settings, async () => {
    await db.entries.bulkPut(b.entries);
    await db.goals.bulkPut(b.goals);
    await db.settings.bulkPut(b.settings);
  });
  return b.entries.length;
}

// ---- the app that lived at this address before ----

const OLD_DB = 'hephaestion';
export const hasOldData = () => Dexie.exists(OLD_DB);
export const deleteOldData = () => Dexie.delete(OLD_DB);
