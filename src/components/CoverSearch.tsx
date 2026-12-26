import { useState, type FormEvent } from 'react';
import { coverUrl, downloadCover, searchBooks, type Found } from '../lib/openlibrary';

interface Props {
  /** What to search for to begin with. */
  start: string;
  pick: (book: Found, cover: string) => void;
  close: () => void;
}

const PATIENCE = 20_000;

/** Finds a book on Open Library. Picking one saves its cover, so it shows without a connection afterwards. */
export function CoverSearch({ start, pick, close }: Props) {
  const [words, setWords] = useState(start);
  const [found, setFound] = useState<Found[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const attempt = async (doing: string, failed: string, work: (signal: AbortSignal) => Promise<void>) => {
    setBusy(true);
    setMessage(doing);
    try {
      await work(AbortSignal.timeout(PATIENCE));
    } catch {
      setMessage(navigator.onLine ? failed : 'You’re offline. Try again when you have a connection.');
    }
    setBusy(false);
  };

  const search = (e: FormEvent) => {
    e.preventDefault();
    if (!words.trim()) return;
    (document.activeElement as HTMLElement | null)?.blur();
    void attempt('Searching…', 'The search didn’t work. Try again in a moment.', async (signal) => {
      const books = await searchBooks(words.trim(), signal);
      setFound(books);
      setMessage(books.length ? 'Tap the right one.' : 'No covers found. Try fewer words, or just the title.');
    });
  };

  const choose = (b: Found) =>
    attempt('Saving the cover…', 'That cover couldn’t be saved. Try another one.', async (signal) => {
      pick(b, await downloadCover(b.coverId, signal));
    });

  return (
    <section className="shelf" aria-label="Find a book online">
      <div className="exercise-head">
        <h3>Find it online</h3>
        <button className="text" onClick={close}>
          Cancel
        </button>
      </div>
      <form className="row" onSubmit={search}>
        <input
          aria-label="Title or author"
          placeholder="Title or author"
          autoComplete="off"
          enterKeyHint="search"
          value={words}
          onChange={(e) => setWords(e.target.value)}
        />
        <button className="solid" disabled={busy || !words.trim()}>
          Search
        </button>
      </form>
      <p className="last found-note" role="status">
        {message}
      </p>
      <ul>
        {found.map((b) => (
          <li key={b.key}>
            <button disabled={busy} onClick={() => choose(b)}>
              <img className="cover" src={coverUrl(b.coverId, 'M')} alt="" loading="lazy" referrerPolicy="no-referrer" />
              <span>
                <b>{b.title}</b>
                <small>{[b.author, b.pages ? `${b.pages} pages` : ''].filter(Boolean).join(', ')}</small>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="last">
        Covers come from{' '}
        <a href="https://openlibrary.org" target="_blank" rel="noreferrer">
          Open Library
        </a>
        .
      </p>
    </section>
  );
}
