export type HabitId = 'exercise' | 'reading' | 'language' | 'water';

export interface Habit {
  id: HabitId;
  name: string;
  /** Unit for one, and for many. */
  unit: [string, string];
  defaultGoal: number;
  /** Done or not done for the day: any entry at all makes it a yes, and there is no goal to set. */
  yesNo?: boolean;
  /** One-tap amounts. */
  quick: number[];
}

/** The order here is the order everywhere, including the four corners of a day on the main grid. */
export const HABITS: Habit[] = [
  { id: 'exercise', name: 'Exercise', unit: ['exercise', 'exercises'], defaultGoal: 1, yesNo: true, quick: [] },
  { id: 'reading', name: 'Reading', unit: ['page', 'pages'], defaultGoal: 20, quick: [5, 10, 20] },
  { id: 'language', name: 'Language', unit: ['minute', 'minutes'], defaultGoal: 30, quick: [5, 15, 30] },
  { id: 'water', name: 'Water', unit: ['ounce', 'ounces'], defaultGoal: 64, quick: [8, 12, 16] },
];

export const habitById = (id: string): Habit | undefined => HABITS.find((h) => h.id === id);

export const unitFor = (h: Habit, n: number) => h.unit[n === 1 ? 0 : 1];

export const DEFAULT_LANGUAGES = ['Greek', 'Latin', 'French'];
