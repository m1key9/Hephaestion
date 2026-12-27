import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Books } from './components/Books';
import { Data } from './components/Data';
import { HabitPage } from './components/HabitPage';
import { Home } from './components/Home';
import { Reminders } from './components/Reminders';
import { Stats } from './components/Stats';
import { TABS } from './components/Tabs';
import { dayKey, monthOf } from './lib/dates';
import { db, type Book, type Entry, type Exercise, type Goal, type Note, type Settings, type Workout } from './lib/db';
import { habitById } from './lib/habits';
import { useSwipe } from './lib/swipe';
import { appOnlyDays, totalsOf, type Totals } from './lib/stats';

export interface Log {
  entries: Entry[];
  goals: Goal[];
  totals: Totals;
  /** Language days that were only an app. */
  appOnly: Set<string>;
  books: Book[];
  exercises: Exercise[];
  workouts: Workout[];
  notes: Note[];
  settings: Settings;
}

export interface Calendar {
  today: string;
  day: string;
  month: string;
  setDay: (day: string) => void;
  setMonth: (month: string) => void;
}

const DEFAULTS: Settings = { bookId: '', languageGoal: '30 minutes', installHintClosed: false, rest: 120, restUntil: 0, noteDraft: '' };

/** Pages other than the habits and the tabs. */
const PAGES = ['books', 'data', 'stats'];

/** Today's date, kept right when the app is left open past midnight or reopened the next day. */
function useToday(): string {
  const [today, setToday] = useState(() => dayKey(new Date()));
  useEffect(() => {
    const check = () => setToday(dayKey(new Date()));
    const timer = setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
    };
  }, []);
  return today;
}

function useRoute() {
  const [route, setRoute] = useState(() => location.hash.slice(1));
  useEffect(() => {
    const read = () => setRoute(location.hash.slice(1));
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);
  const open = useCallback((to: string) => {
    history.pushState({ inApp: true }, '', `#${to}`);
    setRoute(to);
  }, []);
  /** Switches tabs in place, so that going back never steps through them. */
  const swap = useCallback((to: string) => {
    history.replaceState(history.state, '', to ? `#${to}` : location.pathname);
    setRoute(to);
  }, []);
  const back = useCallback(
    (fallback = '') => {
      if (history.state?.inApp) history.back();
      else swap(fallback);
    },
    [swap],
  );
  return { route, open, swap, back };
}

export default function App() {
  const today = useToday();
  const { route, open, swap, back } = useRoute();
  const [day, setDayState] = useState(today);
  const [month, setMonth] = useState(monthOf(today));
  const [lastToday, setLastToday] = useState(today);

  // A new day began: move to it.
  if (lastToday !== today) {
    setLastToday(today);
    setDayState(today);
    setMonth(monthOf(today));
  }

  const entries = useLiveQuery(() => db.entries.toArray(), []);
  const goals = useLiveQuery(() => db.goals.toArray(), []);
  const rows = useLiveQuery(() => db.settings.toArray(), []);
  const books = useLiveQuery(() => db.books.toArray(), []);
  const exercises = useLiveQuery(() => db.exercises.toArray(), []);
  const workouts = useLiveQuery(() => db.workouts.toArray(), []);
  const notes = useLiveQuery(() => db.notes.toArray(), []);
  const totals = useMemo(() => totalsOf(entries ?? []), [entries]);
  const appOnly = useMemo(() => appOnlyDays(entries ?? []), [entries]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [route]);

  const habit = habitById(route);
  const leave = () => back(habit?.tracking ? 'tracking' : '');
  const inside = !!habit || PAGES.includes(route);
  const tab = Math.max(0, TABS.findIndex((t) => t.route === route));
  const toTab = (i: number) => TABS[i] && (() => swap(TABS[i].route));
  useSwipe(route, inside ? { right: leave } : { left: toTab(tab + 1), right: toTab(tab - 1) });

  if (!entries || !goals || !rows || !books || !exercises || !workouts || !notes) return null;

  const settings: Settings = { ...DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
  const log: Log = { entries, goals, totals, appOnly, books, exercises, workouts, notes, settings };
  const calendar: Calendar = {
    today,
    day,
    month,
    setMonth,
    setDay: (d) => {
      setDayState(d);
      setMonth(monthOf(d));
    },
  };

  if (habit) return <HabitPage key={habit.id} habit={habit} log={log} calendar={calendar} open={open} back={leave} />;
  if (route === 'books') return <Books log={log} back={leave} />;
  if (route === 'data') return <Data log={log} back={leave} />;
  if (route === 'stats') return <Stats log={log} back={leave} />;
  if (route === 'reminders') return <Reminders log={log} swap={swap} />;
  return <Home tab={route === 'tracking' ? 'tracking' : 'daily'} log={log} calendar={calendar} open={open} swap={swap} />;
}
