export type HabitId = 'exercise' | 'reading' | 'language' | 'water' | 'prayer' | 'walking' | 'meditating' | 'confession';

/** Optional numbers beside a yes. */
export type Measure = 'minutes' | 'miles';

/** How a language was studied. Either one counts in full. */
export type Study = 'app' | 'textbook';
export const STUDIES: { id: Study; name: string; about: string }[] = [
  { id: 'app', name: 'Learning app', about: 'Busuu, Duolingo' },
  { id: 'textbook', name: 'Textbook work', about: 'In-depth translation' },
];

export interface Habit {
  id: HabitId;
  name: string;
  /** Unit for one, and for many. */
  unit: [string, string];
  defaultGoal: number;
  /** Kept on the Tracking tab: done now and then, never part of a complete day and never shown as missed. */
  tracking?: boolean;
  /** The first day a daily habit is asked for. Earlier days are complete without it. */
  since?: string;
  /** Done or not done for the day, with no number to reach. */
  yesNo?: {
    /** The button that says yes. */
    yes: string;
    /** Extra details to fill in, with the question each one answers. */
    measures?: { key: Measure; ask: string }[];
    /** The details can be filled in without a yes. Otherwise they appear after it. */
    always?: boolean;
  };
  /** Any entry makes the day a yes, however small. The goal is then only something to aim for. */
  anyCounts?: { yes: string };
  /** One-tap amounts. */
  quick: number[];
}

/** The order here is the order everywhere, including on the main grid. */
export const HABITS: Habit[] = [
  { id: 'exercise', name: 'Exercise', unit: ['exercise', 'exercises'], defaultGoal: 1, yesNo: { yes: 'Yes, I exercised' }, quick: [] },
  { id: 'reading', name: 'Reading', unit: ['page', 'pages'], defaultGoal: 20, anyCounts: { yes: 'Yes, I read' }, quick: [5, 10, 20] },
  {
    id: 'language',
    name: 'Language',
    unit: ['day', 'days'],
    defaultGoal: 1,
    yesNo: {
      yes: 'Yes, I met my goal',
      measures: [{ key: 'minutes', ask: 'How many minutes did you study? (optional)' }],
      always: true,
    },
    quick: [],
  },
  { id: 'water', name: 'Water', unit: ['ounce', 'ounces'], defaultGoal: 64, quick: [8, 12, 16] },
  { id: 'prayer', name: 'Prayer', unit: ['day', 'days'], defaultGoal: 1, since: '2026-12-26', yesNo: { yes: 'Yes, I prayed' }, quick: [] },
  {
    id: 'walking',
    name: 'Walking',
    unit: ['walk', 'walks'],
    defaultGoal: 1,
    tracking: true,
    yesNo: {
      yes: 'Yes, I went on a walk',
      measures: [
        { key: 'minutes', ask: 'Minutes (optional)' },
        { key: 'miles', ask: 'Miles (optional)' },
      ],
    },
    quick: [],
  },
  {
    id: 'meditating',
    name: 'Meditating',
    unit: ['session', 'sessions'],
    defaultGoal: 1,
    tracking: true,
    yesNo: { yes: 'Yes, I meditated', measures: [{ key: 'minutes', ask: 'Minutes (optional)' }] },
    quick: [],
  },
  { id: 'confession', name: 'Confession', unit: ['time', 'times'], defaultGoal: 1, tracking: true, yesNo: { yes: 'Yes, I went to confession' }, quick: [] },
];

export const DAILY = HABITS.filter((h) => !h.tracking);
export const TRACKING = HABITS.filter((h) => h.tracking);

export const habitById = (id: string): Habit | undefined => HABITS.find((h) => h.id === id);

export const unitFor = (h: Habit, n: number) => h.unit[n === 1 ? 0 : 1];
