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

export const coverUrl = (id: number, size: 'M' | 'L') => `https://covers.openlibrary.org/b/id/${id}-${size}.jpg`;

/** Downloads a cover and shrinks it, ready to keep on the phone. */
export async function downloadCover(id: number, signal: AbortSignal): Promise<string> {
  const res = await fetch(coverUrl(id, 'L'), { signal, referrerPolicy: 'no-referrer' });
  if (!res.ok) throw new Error(`Cover failed: ${res.status}`);
  return readCover(await res.blob());
}
