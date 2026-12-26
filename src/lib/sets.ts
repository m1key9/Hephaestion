/** What an exercise is measured in. */
export type Track = 'reps' | 'cardio' | 'time';
export type SetKind = 'warmup' | 'drop' | 'failure';
export type Field = 'weight' | 'reps' | 'miles' | 'minutes' | 'seconds';

/** One set. Only the fields its exercise is measured in are used. */
export interface ExerciseSet {
  id: string;
  /** Left out for an ordinary set. */
  kind?: SetKind;
  weight?: number;
  reps?: number;
  miles?: number;
  minutes?: number;
  seconds?: number;
  /** Ticked off. */
  done?: boolean;
  /** Its numbers came from the suggestion when it was ticked, so taking the tick back clears them. */
  auto?: boolean;
}

export const FIELDS: Record<Track, { field: Field; name: string; decimal: boolean }[]> = {
  reps: [
    { field: 'weight', name: 'lb', decimal: true },
    { field: 'reps', name: 'Reps', decimal: false },
  ],
  cardio: [
    { field: 'miles', name: 'Miles', decimal: true },
    { field: 'minutes', name: 'Min', decimal: true },
  ],
  time: [{ field: 'seconds', name: 'Seconds', decimal: false }],
};
export const ALL_FIELDS: Field[] = ['weight', 'reps', 'miles', 'minutes', 'seconds'];

export const TRACK_NAMES: Record<Track, string> = { reps: 'Weight and reps', cardio: 'Distance and time', time: 'Time held' };
export const KIND_NAMES: Record<SetKind, string> = { warmup: 'Warm-up', drop: 'Drop set', failure: 'To failure' };
export const KIND_LETTERS: Record<SetKind, string> = { warmup: 'W', drop: 'D', failure: 'F' };

const newSet = (kind?: SetKind): ExerciseSet => ({ id: crypto.randomUUID(), ...(kind ? { kind } : {}) });

export const hasNumbers = (s: ExerciseSet) => ALL_FIELDS.some((f) => s[f] !== undefined);

/** Blank sets in the same pattern as before: as many, of the same kinds. One ordinary set if there is no pattern. */
export const blankSets = (kinds: (SetKind | null)[]): ExerciseSet[] =>
  kinds.length ? kinds.map((k) => newSet(k ?? undefined)) : [newSet()];

export const kindsOf = (sets: ExerciseSet[]) => sets.map((s) => s.kind ?? null);

export const addSet = (sets: ExerciseSet[], kind?: SetKind) => [...sets, newSet(kind)];

/** The label in front of each set: ordinary sets are numbered, the others get a letter. */
export function setLabels(sets: ExerciseSet[]): string[] {
  let n = 0;
  return sets.map((s) => (s.kind ? KIND_LETTERS[s.kind] : String(++n)));
}

/**
 * The numbers suggested in grey: this set last time, or else the set above. A new drop set gets
 * no suggestion from above, since its whole point is a different weight.
 */
export function suggestion(sets: ExerciseSet[], i: number, last: ExerciseSet[]): ExerciseSet | undefined {
  if (last[i]) return last[i];
  const above = sets[i - 1];
  if (!above || sets[i].kind === 'drop' || sets[i].kind !== above.kind) return undefined;
  return hasNumbers(above) ? above : suggestion(sets, i - 1, last);
}

/** Ticks a set off, filling blanks from the suggestion, or takes the tick back. */
export function toggleDone(s: ExerciseSet, hint: ExerciseSet | undefined): ExerciseSet {
  const next = { ...s };
  if (s.done) {
    if (s.auto) for (const f of ALL_FIELDS) delete next[f];
    delete next.done;
    delete next.auto;
    return next;
  }
  if (!hasNumbers(s) && hint) next.auto = true;
  for (const f of ALL_FIELDS) if (next[f] === undefined && hint?.[f] !== undefined) next[f] = hint[f];
  next.done = true;
  return next;
}

export function describeSet(s: ExerciseSet): string {
  const parts = [
    s.weight ? (s.reps !== undefined ? `${s.weight} × ${s.reps}` : `${s.weight} lb`) : s.reps !== undefined ? `${s.reps} reps` : '',
    s.miles !== undefined ? `${s.miles} mi` : '',
    s.minutes !== undefined ? `${s.minutes} min` : '',
    s.seconds !== undefined ? `${s.seconds} sec` : '',
  ].filter(Boolean);
  return parts.join(', ');
}

/** Epley's estimate of the most that could be lifted once. */
export const oneRepMax = (weight: number, reps: number) => (reps === 1 ? weight : Math.round(weight * (1 + reps / 30)));

export interface Records {
  heaviest?: ExerciseSet;
  mostReps?: ExerciseSet;
  oneRep?: number;
}

export function records(sets: ExerciseSet[]): Records {
  const r: Records = {};
  for (const s of sets) {
    if (s.weight && (!r.heaviest || s.weight > r.heaviest.weight! || (s.weight === r.heaviest.weight && (s.reps ?? 0) > (r.heaviest.reps ?? 0)))) r.heaviest = s;
    if (s.reps && (!r.mostReps || s.reps > r.mostReps.reps!)) r.mostReps = s;
    if (s.weight && s.reps) r.oneRep = Math.max(r.oneRep ?? 0, oneRepMax(s.weight, s.reps));
  }
  return r;
}

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
