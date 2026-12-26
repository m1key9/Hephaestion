import { useRef, useState, type FormEvent } from 'react';
import type { Log } from '../App';
import { readCover } from '../lib/cover';
import { dayKey, spanLabel } from '../lib/dates';
import { finishBook, pagesLogged, parseAmount, progress, removeBook, saveBook, saveSetting, shelfOrder, type Book } from '../lib/db';
import { CoverSearch } from './CoverSearch';

/** The book being read, with ways to change it, switch to another or add one. */
export function BookPanel({ log, book }: { log: Log; book: Book | undefined }) {
  const [view, setView] = useState<'book' | 'shelf' | 'edit' | 'new'>('book');
  const show = () => setView('book');

  if (view === 'new' || (view === 'edit' && book)) {
    return <BookForm key={view} log={log} book={view === 'edit' ? book : undefined} close={show} />;
  }

  if (view === 'shelf') {
    return (
      <section className="shelf" aria-label="Your books">
        <div className="exercise-head">
          <h3>Your books</h3>
          <button className="text" onClick={show}>
            Close
          </button>
        </div>
        <ul>
          {shelfOrder(log.books)
            .map((b) => {
              const { percent, page } = progress(b, log.entries);
              return (
                <li key={b.id}>
                  <button
                    aria-pressed={b.id === book?.id}
                    onClick={async () => {
                      await saveSetting('bookId', b.id);
                      show();
                    }}
                  >
                    <Cover book={b} />
                    <span>
                      <b>{b.title}</b>
                      <small>{b.author}</small>
                      <small>
                        {[percent === null ? (page ? `Page ${page}` : '') : percent === 100 ? '' : `${percent}%`, spanLabel(b.started, b.finished) || (percent === 100 ? 'Finished' : '')]
                          .filter(Boolean)
                          .join(', ')}
                      </small>
                    </span>
                  </button>
                </li>
              );
            })}
        </ul>
        <button className="line wide" onClick={() => setView('new')}>
          Add a book
        </button>
      </section>
    );
  }

  if (!book) {
    return (
      <button className="line wide" onClick={() => setView(log.books.length ? 'shelf' : 'new')}>
        {log.books.length ? 'Choose a book' : 'Add the book you’re reading'}
      </button>
    );
  }

  const { page, percent } = progress(book, log.entries);
  return (
    <section className="book" aria-label="Currently reading">
      <Cover book={book} />
      <div className="book-text">
        <h3>{book.title}</h3>
        {book.author && <p>{book.author}</p>}
        {book.finished ? null : percent === null ? (
          <p>Page {page}. Add the total pages to see how far through you are.</p>
        ) : (
          <>
            <strong>{percent}%</strong>
            <span className="track">
              <span style={{ transform: `scaleX(${percent / 100})` }} />
            </span>
            <p>{percent === 100 ? `Finished, ${book.pages} pages` : `Page ${page} of ${book.pages}`}</p>
          </>
        )}
        {(book.started || book.finished) && <p>{book.finished ? `Read ${spanLabel(book.started, book.finished).replace(/^Finished /, '')}` : spanLabel(book.started)}</p>}
        <div>
          {!book.finished && (
            <button className="text" onClick={() => finishBook(book.id, dayKey(new Date()))}>
              Mark finished
            </button>
          )}
          <button className="text" onClick={() => setView('edit')}>
            Edit book
          </button>
          <button className="text" onClick={() => setView('shelf')}>
            Change book
          </button>
        </div>
      </div>
    </section>
  );
}

export function Cover({ book }: { book: Pick<Book, 'title' | 'cover'> }) {
  return book.cover ? (
    <img className="cover" src={book.cover} alt="" referrerPolicy="no-referrer" />
  ) : (
    <span className="cover blank" aria-hidden="true">
      {book.title}
    </span>
  );
}

interface BookFormProps {
  log: Log;
  book?: Book;
  /** The finish date a new book starts with, when adding one already read. */
  finishedOn?: string;
  close: () => void;
}

export function BookForm({ log, book, finishedOn = '', close }: BookFormProps) {
  const logged = book ? pagesLogged(log.entries, book.id) : 0;
  const [title, setTitle] = useState(book?.title ?? '');
  const [author, setAuthor] = useState(book?.author ?? '');
  const [pages, setPages] = useState(book?.pages?.toString() ?? '');
  const [page, setPage] = useState(book ? String(progress(book, log.entries).page) : '');
  const [pageTouched, setPageTouched] = useState(false);
  const [started, setStarted] = useState(book?.started ?? '');
  const [finished, setFinished] = useState(book ? (book.finished ?? '') : finishedOn);
  const [cover, setCover] = useState(book?.cover);
  const [problem, setProblem] = useState('');
  const [sure, setSure] = useState(false);
  const [finding, setFinding] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setProblem('');
    try {
      setCover(await readCover(file));
    } catch {
      setProblem('That picture couldn’t be opened. Try another one.');
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const total = parseAmount(pages);
    const at = Number(page.trim() || 0);
    if (!title.trim()) return setProblem('Add a title.');
    if (pages.trim() && total === null) return setProblem('Total pages should be a number from 1 to 9999.');
    if (pageTouched && total !== null && at > total) return setProblem(`The book has ${total} pages, so you can’t be on page ${at}.`);
    if (started && finished && finished < started) return setProblem('The finish date is before the start date.');
    await saveBook({
      ...(book ? { id: book.id, at: book.at } : {}),
      title: title.trim(),
      author: author.trim(),
      start: pageTouched ? at - logged : (book?.start ?? 0),
      ...(total !== null ? { pages: total } : {}),
      ...(cover ? { cover } : {}),
      ...(started ? { started } : {}),
      ...(finished ? { finished } : {}),
    });
    close();
  };

  if (finding) {
    return (
      <CoverSearch
        start={[title, author].filter((x) => x.trim()).join(' ')}
        pick={(found, image) => {
          setCover(image);
          setProblem('');
          // What was already typed wins over what was found.
          if (!title.trim()) setTitle(found.title);
          if (!author.trim()) setAuthor(found.author);
          if (!pages && found.pages) setPages(String(found.pages));
          setFinding(false);
        }}
        close={() => setFinding(false)}
      />
    );
  }

  return (
    <form className="book-form" data-draft onSubmit={submit}>
      <div className="exercise-head">
        <h3>{book ? 'Edit book' : 'New book'}</h3>
        <button type="button" className="text" onClick={close}>
          Cancel
        </button>
      </div>
      <div className="cover-row">
        {cover && <img className="cover" src={cover} alt="Cover" />}
        <div>
          <button type="button" className="line" onClick={() => setFinding(true)}>
            Find it online
          </button>
          <button type="button" className="line" onClick={() => picker.current?.click()}>
            Choose a photo
          </button>
          {cover && (
            <button type="button" className="text" onClick={() => setCover(undefined)}>
              Remove cover
            </button>
          )}
        </div>
        <input
          ref={picker}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            void choose(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      <label>
        Title
        <input value={title} autoComplete="off" onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        Author
        <input value={author} autoComplete="off" onChange={(e) => setAuthor(e.target.value)} />
      </label>
      <div className="pair">
        <label>
          Total pages
          <input inputMode="numeric" maxLength={4} value={pages} onChange={(e) => setPages(e.target.value.replace(/\D/g, ''))} />
        </label>
        <label>
          Page you’re on
          <input
            inputMode="numeric"
            maxLength={4}
            value={page}
            placeholder="0"
            onChange={(e) => {
              setPage(e.target.value.replace(/\D/g, ''));
              setPageTouched(true);
            }}
          />
        </label>
      </div>
      <div className="pair">
        <label>
          Started
          <input type="date" value={started} onChange={(e) => setStarted(e.target.value)} />
        </label>
        <label>
          Finished
          <input type="date" value={finished} onChange={(e) => setFinished(e.target.value)} />
        </label>
      </div>
      <p role="alert">{problem}</p>
      <button className="solid wide">Save book</button>
      {book && (
        <button
          type="button"
          className="text undo"
          onClick={async () => {
            if (!sure) return setSure(true);
            await removeBook(book.id);
            close();
          }}
        >
          {sure ? 'Tap again to delete. Your logged pages stay.' : 'Delete book'}
        </button>
      )}
    </form>
  );
}
