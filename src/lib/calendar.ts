import type { Note } from './db';

const two = (n: number) => String(n).padStart(2, '0');

/** "2026-12-28T09:00", the form a date and time field uses, on the phone's own clock. */
export const localTime = (d: Date) =>
  `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;

export const isLocalTime = (s: unknown): s is string =>
  typeof s === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(s) && !Number.isNaN(new Date(s).getTime()) && localTime(new Date(s)) === s;

export function timeLabel(when: string, now = new Date()): string {
  const d = new Date(when);
  const year = d.getFullYear() === now.getFullYear() ? {} : ({ year: 'numeric' } as const);
  const day = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...year });
  return `${day}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d+/g, '');
const escape = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');

/** Calendar files allow 75 bytes to a line; longer ones go on after a line break and a space. */
function fold(line: string): string {
  const bytes = new TextEncoder();
  let out = '';
  let size = 0;
  for (const c of line) {
    const n = bytes.encode(c).length;
    if (size + n > 74) {
      out += '\r\n ';
      size = 1;
    }
    out += c;
    size += n;
  }
  return out;
}

/** A 15 minute event with an alert at its start. */
export function calendarFile(note: Pick<Note, 'id' | 'text'>, when: string, now = new Date()): string {
  const start = new Date(when);
  const [title] = note.text.split('\n');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Hephaestion//Reminders//EN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${note.id}@hephaestion`,
    `DTSTAMP:${stamp(now)}`,
    `SEQUENCE:${Math.floor(now.getTime() / 1000)}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(new Date(start.getTime() + 15 * 60_000))}`,
    `SUMMARY:${escape(title)}`,
    ...(title === note.text ? [] : [`DESCRIPTION:${escape(note.text)}`]),
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escape(title)}`,
    'TRIGGER:PT0S',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n');
}

/** Opens the iPhone's sheet for adding the reminder to Calendar. False when the app isn't ready for it. */
export async function openInCalendar(note: Pick<Note, 'id' | 'text'>, when: string): Promise<boolean> {
  // Without the service worker the address would go out to the web server and find nothing.
  if (!navigator.serviceWorker?.controller) return false;
  const url = new URL(`${import.meta.env.BASE_URL}calendar/${crypto.randomUUID()}.ics`, location.origin).href;
  await caches.delete('calendar');
  await (await caches.open('calendar')).put(
    url,
    new Response(calendarFile(note, when), {
      headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'inline; filename="reminder.ics"' },
    }),
  );
  const check = await fetch(url);
  if (!check.ok || !check.headers.get('Content-Type')?.startsWith('text/calendar')) return false;
  Object.assign(document.createElement('a'), { href: url, target: '_self' }).click();
  return true;
}
