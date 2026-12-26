import { useState, type FormEvent } from 'react';
import type { Log } from '../App';
import {
  addEntry, clearExercise, describeEffort, lastTime, logExercise, parseEffort, removeExercise, removeFromCatalog,
  setEffort, setNote, type Effort, type Entry,
} from '../lib/db';
import { LIBRARY, LIBRARY_NAMES } from '../lib/library';

/** Yes for the day, and under it the exercises done, each with weight, sets and reps. */
export function ExerciseForm({ log, day }: { log: Log; day: string }) {
  const [picking, setPicking] = useState(false);
  const [sure, setSure] = useState(false);
  const logged = log.entries.filter((e) => e.habit === 'exercise' && e.date === day).sort((a, b) => a.at - b.at);
  const listed = logged.filter((e) => e.label);

  if (logged.length === 0) {
    return (
      <button className="solid wide" onClick={() => addEntry({ date: day, habit: 'exercise', amount: 1 })}>
        Yes, I exercised
      </button>
    );
  }

  const undo = async () => {
    if (listed.length > 0 && !sure) return setSure(true);
    setSure(false);
    await clearExercise(day);
  };

  return (
    <div className="log">
      {listed.map((e) => (
        <ExerciseBlock key={e.id} entry={e} last={lastTime(log.entries, e.label!, day)} />
      ))}
      {picking ? (
        <Catalog
          log={log}
          today={listed.map((e) => e.label!.toLowerCase())}
          pick={async (name) => {
            await logExercise(day, name, lastTime(log.entries, name, day));
            setPicking(false);
          }}
          close={() => setPicking(false)}
        />
      ) : (
        <button className="solid wide" onClick={() => setPicking(true)}>
          Add an exercise
        </button>
      )}
      <button className="text undo" onClick={undo}>
        {sure ? `Tap again to remove ${listed.length === 1 ? 'the exercise' : `all ${listed.length} exercises`} too` : 'Change to no'}
      </button>
    </div>
  );
}

function ExerciseBlock({ entry, last }: { entry: Entry; last: Effort }) {
  const [note, setNoteText] = useState(entry.detail ?? '');
  const [noting, setNoting] = useState(!!entry.detail);
  const lastWords = describeEffort(last);

  return (
    <article className="exercise">
      <div className="exercise-head">
        <h3>{entry.label}</h3>
        <button className="text" aria-label={`Remove ${entry.label}`} onClick={() => removeExercise(entry)}>
          Remove
        </button>
      </div>
      {lastWords && <p className="last">Last time: {lastWords}</p>}
      <div className="effort">
        <EffortField entry={entry} field="weight" name="Weight (lb)" />
        <EffortField entry={entry} field="sets" name="Sets" />
        <EffortField entry={entry} field="reps" name="Reps" />
      </div>
      {!noting && (
        <button className="text undo" onClick={() => setNoting(true)}>
          Add a note
        </button>
      )}
      {noting && (
        <label>
          Note
          <input
            value={note}
            placeholder="2 miles, 20 min"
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

function EffortField({ entry, field, name }: { entry: Entry; field: keyof Effort; name: string }) {
  const [text, setText] = useState(entry[field]?.toString() ?? '');
  const decimal = field === 'weight';
  return (
    <label>
      {name}
      <input
        inputMode={decimal ? 'decimal' : 'numeric'}
        maxLength={decimal ? 6 : 4}
        autoComplete="off"
        value={text}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const next = e.target.value.replace(decimal ? /[^\d.,]/g : /\D/g, '');
          setText(next);
          void setEffort(entry.id, field, parseEffort(next));
        }}
      />
    </label>
  );
}

interface CatalogProps {
  log: Log;
  /** Names already listed on this day, in lower case. */
  today: string[];
  pick: (name: string) => Promise<void>;
  close: () => void;
}

function Catalog({ log, today, pick, close }: CatalogProps) {
  const [text, setText] = useState('');
  const [group, setGroup] = useState('');
  const query = text.trim().toLowerCase();
  const matches = (n: string) => n.toLowerCase().includes(query);

  const names = log.exercises.map((x) => x.name).sort((a, b) => a.localeCompare(b));
  const taken = new Set(names.map((n) => n.toLowerCase()));
  const saved = names.filter(matches);
  // Searching looks through the whole library. Otherwise it stays folded until a group is chosen.
  const library = (query ? LIBRARY_NAMES.filter(matches) : (LIBRARY[group] ?? [])).filter((n) => !taken.has(n.toLowerCase()));
  const canAdd = query !== '' && !taken.has(query) && !today.includes(query);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (canAdd) await pick(LIBRARY_NAMES.find((n) => n.toLowerCase() === query) ?? text);
  };

  const pickButton = (n: string) => {
    const listed = today.includes(n.toLowerCase());
    return (
      <button className="pick" disabled={listed} onClick={() => pick(n)}>
        {n} {listed && <span>On this day</span>}
      </button>
    );
  };

  return (
    <section className="catalog" aria-label="Add an exercise">
      <div className="exercise-head">
        <h3>Add an exercise</h3>
        <button className="text" onClick={close}>
          Close
        </button>
      </div>
      <form className="row" onSubmit={submit}>
        <input
          aria-label="Search exercises or type a new one"
          placeholder="Search, or type a new one"
          autoComplete="off"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button className="solid" disabled={!canAdd}>
          Add new
        </button>
      </form>
      {saved.length > 0 && (
        <>
          <h4>Saved</h4>
          <ul>
            {saved.map((n) => (
              <li key={n}>
                {pickButton(n)}
                <button className="delete" aria-label={`Delete ${n} from saved`} onClick={() => removeFromCatalog(n)}>
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {(!query || library.length > 0) && <h4>Library</h4>}
      {!query && (
        <div className="choices" role="group" aria-label="Library groups">
          {Object.keys(LIBRARY).map((g) => (
            <button key={g} className="choice" aria-pressed={g === group} onClick={() => setGroup(g === group ? '' : g)}>
              {g}
            </button>
          ))}
        </div>
      )}
      <ul>
        {library.map((n) => (
          <li key={n}>{pickButton(n)}</li>
        ))}
      </ul>
    </section>
  );
}
