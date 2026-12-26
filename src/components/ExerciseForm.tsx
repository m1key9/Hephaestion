import { useState, type FormEvent } from 'react';
import type { Log } from '../App';
import { addEntry, clearExercise, lastTime, logExercise, removeWorkout, saveSetting, saveWorkout, startWorkout, type Entry } from '../lib/db';
import { clock } from '../lib/sets';
import { Catalog } from './Catalog';
import { ExerciseBlock } from './ExerciseBlock';
import { RestTimer } from './RestTimer';

const RESTS = [0, 60, 90, 120, 180];

/** Yes for the day, and under it the exercises done, set by set. */
export function ExerciseForm({ log, day, today }: { log: Log; day: string; today: string }) {
  const [panel, setPanel] = useState<'none' | 'pick' | 'save'>('none');
  const [sure, setSure] = useState(false);
  const { rest, restUntil } = log.settings;
  const logged = log.entries.filter((e) => e.habit === 'exercise' && e.date === day).sort((a, b) => a.at - b.at);
  const listed = logged.filter((e) => e.label);
  const close = () => setPanel('none');

  const undo = async () => {
    if (listed.length > 0 && !sure) return setSure(true);
    setSure(false);
    await clearExercise(day);
  };
  const setTicked = () => {
    if (rest > 0 && day === today) void saveSetting('restUntil', Date.now() + rest * 1000);
  };

  if (logged.length === 0) {
    return (
      <div className="log">
        <button className="solid wide" onClick={() => addEntry({ date: day, habit: 'exercise', amount: 1 })}>
          Yes, I exercised
        </button>
        <Workouts log={log} day={day} />
      </div>
    );
  }

  return (
    <div className="log">
      {listed.map((e, i) => (
        <ExerciseBlock key={e.id} entry={e} log={log} first={i === 0} last={i === listed.length - 1} onTick={setTicked} />
      ))}
      {panel === 'pick' ? (
        <Catalog
          log={log}
          today={listed.map((e) => e.label!.toLowerCase())}
          pick={async (name) => {
            await logExercise(day, name, lastTime(log.entries, name, day));
            close();
          }}
          close={close}
        />
      ) : (
        <button className="solid wide" onClick={() => setPanel('pick')}>
          Add an exercise
        </button>
      )}
      {listed.length === 0 && <Workouts log={log} day={day} />}
      {listed.length > 0 &&
        (panel === 'save' ? (
          <SaveWorkout log={log} listed={listed} close={close} />
        ) : (
          <button className="line wide" onClick={() => setPanel('save')}>
            Save as a workout
          </button>
        ))}
      <div className="foot-row">
        {listed.length > 0 && (
          <button className="text" onClick={() => saveSetting('rest', RESTS[(RESTS.indexOf(rest) + 1) % RESTS.length])}>
            Rest timer: {rest ? clock(rest) : 'off'}
          </button>
        )}
        <button className="text" onClick={undo}>
          {sure ? `Tap again to remove ${listed.length === 1 ? 'the exercise' : `all ${listed.length} exercises`} too` : 'Change to no'}
        </button>
      </div>
      {restUntil > 0 && <RestTimer key={restUntil} until={restUntil} />}
    </div>
  );
}

function Workouts({ log, day }: { log: Log; day: string }) {
  const [deleting, setDeleting] = useState('');
  if (log.workouts.length === 0) return null;
  return (
    <section className="catalog" aria-label="Your workouts">
      <div className="exercise-head">
        <h3>Start a workout</h3>
      </div>
      <ul>
        {[...log.workouts]
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((w) => (
            <li key={w.id}>
              <button className="pick stack" onClick={() => startWorkout(day, w)}>
                {w.name}
                <span>{w.exercises.map((x) => x.name).join(', ')}</span>
              </button>
              <button
                className="delete"
                aria-label={`Delete workout ${w.name}`}
                onClick={() => (deleting === w.id ? removeWorkout(w.id) : setDeleting(w.id))}
              >
                {deleting === w.id ? 'Sure?' : 'Delete'}
              </button>
            </li>
          ))}
      </ul>
    </section>
  );
}

function SaveWorkout({ log, listed, close }: { log: Log; listed: Entry[]; close: () => void }) {
  const [name, setName] = useState('');
  const clean = name.trim();
  const exists = log.workouts.some((w) => w.name.toLowerCase() === clean.toLowerCase());

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!clean) return;
    await saveWorkout(clean, listed);
    close();
  };

  return (
    <form className="catalog" data-draft={clean ? '' : undefined} onSubmit={submit}>
      <div className="exercise-head">
        <h3>Save as a workout</h3>
        <button type="button" className="text" onClick={close}>
          Cancel
        </button>
      </div>
      <p className="last">
        {exists
          ? 'You already have a workout with this name. Saving replaces it.'
          : `Keeps ${listed.length === 1 ? 'this exercise' : `these ${listed.length} exercises`} and their sets, to start again another day.`}
      </p>
      <div className="row">
        <input aria-label="Workout name" placeholder="Upper body" autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="solid" disabled={!clean}>
          {exists ? 'Replace' : 'Save'}
        </button>
      </div>
    </form>
  );
}
