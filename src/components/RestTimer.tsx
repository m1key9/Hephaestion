import { useEffect, useState } from 'react';
import { saveSetting } from '../lib/db';
import { clock } from '../lib/sets';

/** Counts from a stored end time, so it is still right after the phone was locked. */
export function RestTimer({ until }: { until: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);
  const left = Math.ceil((until - now) / 1000);
  const stop = () => saveSetting('restUntil', 0);

  // The finished message stays for a few seconds, then clears itself.
  const stale = left <= -8;
  useEffect(() => {
    if (stale) void saveSetting('restUntil', 0);
  }, [stale]);
  if (stale) return null;

  return (
    <aside className="rest" aria-label="Rest timer">
      {left > 0 ? (
        <>
          <strong>{clock(left)}</strong>
          <button onClick={() => saveSetting('restUntil', until - 15_000)}>−15</button>
          <button onClick={() => saveSetting('restUntil', until + 15_000)}>+15</button>
          <button onClick={stop}>Skip</button>
        </>
      ) : (
        <>
          <strong role="status">Rest over</strong>
          <button onClick={stop}>Close</button>
        </>
      )}
    </aside>
  );
}
