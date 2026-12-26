import { useState, type FormEvent } from 'react';
import type { Log } from '../App';
import { removeFromCatalog } from '../lib/db';
import { LIBRARY, LIBRARY_NAMES } from '../lib/library';

interface CatalogProps {
  log: Log;
  /** Names already listed on this day, in lower case. */
  today: string[];
  pick: (name: string) => Promise<void>;
  close: () => void;
}

export function Catalog({ log, today, pick, close }: CatalogProps) {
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
