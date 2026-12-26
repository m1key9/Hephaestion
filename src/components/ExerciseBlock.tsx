import { useEffect, useRef, useState } from 'react';
import type { Log } from '../App';
import { toDate } from '../lib/dates';
import { changeSets, lastTime, moveExercise, parseNumber, pastEntries, removeExercise, setNote, setTrack, type Entry } from '../lib/db';
import {
  addSet, describeSet, FIELDS, hasNumbers, KIND_LETTERS, KIND_NAMES, records, setLabels, suggestion, toggleDone, TRACK_NAMES,
  type ExerciseSet, type SetKind, type Track,
} from '../lib/sets';

interface Props {
  entry: Entry;
  log: Log;
  first: boolean;
  last: boolean;
  /** A set was just ticked off. */
  onTick: () => void;
}

const KINDS = Object.keys(KIND_NAMES) as SetKind[];
const TRACKS = Object.keys(TRACK_NAMES) as Track[];

export function ExerciseBlock({ entry, log, first, last, onTick }: Props) {
  const [open, setOpen] = useState<'none' | 'menu' | 'history'>('none');
  const [note, setNoteText] = useState(entry.detail ?? '');
  const [noting, setNoting] = useState(!!entry.detail);
  const name = entry.label!;
  const sets = entry.sets ?? [];
  const track = entry.track ?? 'reps';
  const previous = lastTime(log.entries, name, entry.date);
  const labels = setLabels(sets);
  const toggle = (which: 'menu' | 'history') => setOpen(open === which ? 'none' : which);

  return (
    <article className="exercise">
      <div className="exercise-head">
        <h3>{name}</h3>
        <div>
          <button className="text" aria-label={`History of ${name}`} aria-expanded={open === 'history'} onClick={() => toggle('history')}>
            History
          </button>
          <button className="text" aria-label={`Options for ${name}`} aria-expanded={open === 'menu'} onClick={() => toggle('menu')}>
            Options
          </button>
        </div>
      </div>

      {open === 'menu' && (
        <div className="options">
          <div className="choices">
            {!first && (
              <button className="choice" onClick={() => moveExercise(entry.date, entry.id, -1)}>
                Move up
              </button>
            )}
            {!last && (
              <button className="choice" onClick={() => moveExercise(entry.date, entry.id, 1)}>
                Move down
              </button>
            )}
            {!noting && (
              <button className="choice" onClick={() => setNoting(true)}>
                Add a note
              </button>
            )}
            <button className="choice" onClick={() => removeExercise(entry)}>
              Remove exercise
            </button>
          </div>
          <div className="choices" role="group" aria-label="Measured in">
            {TRACKS.map((t) => (
              <button key={t} className="choice" aria-pressed={t === track} onClick={() => setTrack(entry, t)}>
                {TRACK_NAMES[t]}
              </button>
            ))}
          </div>
        </div>
      )}
      {open === 'history' && <History log={log} entry={entry} />}

      {sets.length > 0 && (
        <div className="set set-head" data-track={track} aria-hidden="true">
          <span>Set</span>
          <span>Last time</span>
          {FIELDS[track].map((f) => (
            <span key={f.field}>{f.name}</span>
          ))}
          <span />
        </div>
      )}
      {sets.map((s, i) => (
        <SetRow
          key={s.id}
          entry={entry}
          set={s}
          label={labels[i]}
          track={track}
          previous={previous[i]}
          hint={suggestion(sets, i, previous)}
          onTick={onTick}
        />
      ))}
      <div className="add-sets">
        <button className="line" onClick={() => changeSets(entry.id, (now) => addSet(now))}>
          Add set
        </button>
        {track === 'reps' && (
          <button className="line" onClick={() => changeSets(entry.id, (now) => addSet(now, 'drop'))}>
            Add drop set
          </button>
        )}
      </div>
      {noting && (
        <label className="note">
          Note
          <input
            value={note}
            autoComplete="off"
            onChange={(e) => {
              setNoteText(e.target.value);
              void setNote(entry.id, e.target.value);
            }}
          />
        </label>
      )}
    </article>
  );
}

interface RowProps {
  entry: Entry;
  set: ExerciseSet;
  label: string;
  track: Track;
  previous?: ExerciseSet;
  hint?: ExerciseSet;
  onTick: () => void;
}

function SetRow({ entry, set, label, track, previous, hint, onTick }: RowProps) {
  const [open, setOpen] = useState(false);
  const fields = FIELDS[track];
  const change = (next: (s: ExerciseSet) => ExerciseSet) =>
    changeSets(entry.id, (now) => now.map((s) => (s.id === set.id ? next(s) : s)));
  const about = `${entry.label}, set ${label}`;
  const canTick = set.done || fields.some((f) => set[f.field] !== undefined || hint?.[f.field] !== undefined);

  const tick = () => {
    (document.activeElement as HTMLElement | null)?.blur();
    void change((s) => toggleDone(s, hint));
    if (!set.done) onTick();
  };
  const setKind = (kind: SetKind | undefined) => {
    void change(({ kind: _, ...s }) => (kind ? { ...s, kind } : s));
    setOpen(false);
  };

  return (
    <>
      <div className="set" data-track={track} data-done={!!set.done}>
        <button className="badge" aria-label={`${about}: change type or delete`} aria-expanded={open} onClick={() => setOpen(!open)}>
          {label}
        </button>
        <span className="previous">{previous ? describeSet(previous) : ''}</span>
        {fields.map((f) => (
          <NumberInput
            key={f.field}
            label={`${about}, ${f.name}`}
            decimal={f.decimal}
            value={set[f.field]}
            hint={hint?.[f.field]}
            save={(n) =>
              change(({ auto: _, ...s }) => {
                const next = { ...s, [f.field]: n };
                if (n === undefined) delete next[f.field];
                return next;
              })
            }
          />
        ))}
        <button className="tick" aria-label={`${about} done`} aria-pressed={!!set.done} disabled={!canTick} onClick={tick}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 12.5l5.5 5.5L20 7" />
          </svg>
        </button>
      </div>
      {open && (
        <div className="choices kinds">
          <button className="choice" aria-pressed={!set.kind} onClick={() => setKind(undefined)}>
            Normal
          </button>
          {KINDS.map((k) => (
            <button key={k} className="choice" aria-pressed={set.kind === k} onClick={() => setKind(k)}>
              {KIND_LETTERS[k]} {KIND_NAMES[k]}
            </button>
          ))}
          <button className="choice" onClick={() => changeSets(entry.id, (now) => now.filter((s) => s.id !== set.id))}>
            Delete set
          </button>
        </div>
      )}
    </>
  );
}

interface NumberProps {
  label: string;
  decimal: boolean;
  value?: number;
  hint?: number;
  save: (n: number | undefined) => void;
}

function NumberInput({ label, decimal, value, hint, save }: NumberProps) {
  const ref = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(value?.toString() ?? '');

  // Ticking a set can fill or clear it from outside. While typing, what was typed wins.
  useEffect(() => {
    if (document.activeElement !== ref.current) setText(value?.toString() ?? '');
  }, [value]);

  return (
    <input
      ref={ref}
      aria-label={label}
      inputMode={decimal ? 'decimal' : 'numeric'}
      maxLength={decimal ? 6 : 4}
      autoComplete="off"
      placeholder={hint?.toString()}
      value={text}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const next = e.target.value.replace(decimal ? /[^\d.,]/g : /\D/g, '');
        setText(next);
        save(parseNumber(next));
      }}
    />
  );
}

/** Best lifts, then the last few times. */
function History({ log, entry }: { log: Log; entry: Entry }) {
  const past = pastEntries(log.entries, entry.label!, entry.date);
  if (past.length === 0) return <p className="last">No earlier days with this exercise yet.</p>;
  const best = records(past.flatMap((e) => e.sets ?? []));
  const rows: [string, string][] = [];
  if (best.heaviest) rows.push(['Heaviest', describeSet(best.heaviest)]);
  if (best.oneRep) rows.push(['Estimated one-rep max', `${best.oneRep} lb`]);
  if (best.mostReps) rows.push(['Most reps', describeSet(best.mostReps)]);
  return (
    <div className="history">
      {rows.map(([k, v]) => (
        <p key={k}>
          <span>{k}</span> <b>{v}</b>
        </p>
      ))}
      {past.slice(0, 8).map((e) => (
        <p key={e.id}>
          <span>{toDate(e.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>{' '}
          <em>
            {e
              .sets!.filter(hasNumbers)
              .map((s) => `${describeSet(s)}${s.kind ? ` ${KIND_LETTERS[s.kind]}` : ''}`)
              .join(' / ')}
          </em>
        </p>
      ))}
    </div>
  );
}
