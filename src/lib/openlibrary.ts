import { readCover } from './cover';

/** Open Library: free, no account, no key. Only the words searched for and the cover picked are sent. */

export interface Found {
  key: string;
  title: string;
  author: string;
  pages?: number;
  coverId: number;
}

interface Doc {
  key?: unknown;
  title?: unknown;
  author_name?: unknown;
  cover_i?: unknown;
  number_of_pages_median?: unknown;
}

/** Keeps only matches that have a cover. */
export function readResults(data: unknown): Found[] {
  const docs = (data as { docs?: Doc[] } | null)?.docs;
  if (!Array.isArray(docs)) return [];
  return docs.flatMap((d) => {
    if (typeof d.title !== 'string' || typeof d.cover_i !== 'number' || d.cover_i <= 0) return [];
    const pages = d.number_of_pages_median;
    return [
      {
        key: String(d.key ?? d.cover_i),
        title: d.title,
        author: Array.isArray(d.author_name) ? d.author_name.slice(0, 2).join(', ') : '',
        ...(typeof pages === 'number' && pages > 0 && pages < 10_000 ? { pages: Math.round(pages) } : {}),
        coverId: d.cover_i,
      },
    ];
  });
}

const FIELDS = 'key,title,author_name,cover_i,number_of_pages_median';

export async function searchBooks(words: string, signal: AbortSignal): Promise<Found[]> {
  const q = new URLSearchParams({ q: words, fields: FIELDS, limit: '20' });
  const res = await fetch(`https://openlibrary.org/search.json?${q}`, { signal, referrerPolicy: 'no-referrer' });
  if (!res.ok) throw new Error(`Search failed: ${res.status}`);
  return readResults(await res.json());
}

export const COVER_HOST = 'https://covers.openlibrary.org/';
export const coverUrl = (id: number, size: 'M' | 'L') => `${COVER_HOST}b/id/${id}-${size}.jpg`;

/**
 * Downloads a cover and shrinks it, ready to keep on the phone. If the site lets the picture be shown but
 * not copied, its address is kept instead, and the service worker holds on to the picture (vite.config.ts).
 */
export async function downloadCover(id: number, signal: AbortSignal): Promise<string> {
  const url = coverUrl(id, 'L');
  try {
    const res = await fetch(url, { signal, referrerPolicy: 'no-referrer' });
    if (res.ok) return await readCover(await res.blob());
  } catch {
    signal.throwIfAborted();
  }
  await loadPicture(url, signal);
  return url;
}

const loadPicture = (url: string, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Cover failed to load'));
    signal.addEventListener('abort', () => reject(signal.reason));
    img.src = url;
  });
