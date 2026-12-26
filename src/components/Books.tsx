import { useLayoutEffect, useRef, useState } from 'react';
import type { Log } from '../App';
import { dayKey, spanLabel } from '../lib/dates';
import { bookYears, progress, type Book } from '../lib/db';
import { BookForm, Cover } from './BookPanel';
import { Arrow } from './MonthGrid';

/** Every book: the ones being read, then the ones finished, newest first, year by year. */
export function Books({ log, back }: { log: Log; back: () => void }) {
  const [editing, setEditing] = useState<Book | 'new' | null>(null);
  const place = useRef(0);
  const { reading, years } = bookYears(log.books, log.entries);
  const finished = years.reduce((n, y) => n + y.books.length, 0);

  const edit = (which: Book | 'new') => {
    place.current = window.scrollY;
    setEditing(which);
  };
  const close = () => setEditing(null);

  // Forms open at the top; closing one returns to the same place in the list.
  useLayoutEffect(() => {
    window.scrollTo(0, editing ? 0 : place.current);
  }, [editing]);

  const row = (b: Book) => {
    const { percent, page } = progress(b, log.entries);
    const how = percent === 100 ? '' : percent !== null ? `${percent}%` : page ? `Page ${page}` : '';
    return (
      <li key={b.id}>
        <button onClick={() => edit(b)}>
          <Cover book={b} />
          <span>
            <b>{b.title}</b>
            {b.author && <small>{b.author}</small>}
            <small>{[how, spanLabel(b.started, b.finished)].filter(Boolean).join(', ')}</small>
          </span>
        </button>
      </li>
    );
  };

  return (
    <main className="page" data-habit="reading">
      <header className="habit-head">
        <button className="back" onClick={editing ? close : back}>
          <Arrow left /> {editing ? 'Books' : 'Back'}
        </button>
        <h1>Books</h1>
      </header>
      {editing ? (
        <BookForm log={log} book={editing === 'new' ? undefined : editing} finishedOn={dayKey(new Date())} close={close} />
      ) : (
        <>
          <p className="since">{finished === 1 ? '1 book read.' : `${finished} books read.`}</p>
          <button className="solid wide add-book" onClick={() => edit('new')}>
            Add a book you’ve read
          </button>
          {reading.length > 0 && (
            <section className="shelf library">
              <h2>Not finished</h2>
              <ul>{reading.map(row)}</ul>
            </section>
          )}
          {years.map(({ year, books }) => (
            <section key={year} className="shelf library">
              <h2>
                {year || 'No finish date'} <span>{books.length}</span>
              </h2>
              <ul>{books.map(row)}</ul>
            </section>
          ))}
        </>
      )}
    </main>
  );
}
