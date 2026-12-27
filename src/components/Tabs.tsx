/** Left to right. Swiping moves between neighbours. */
export const TABS = [
  { route: '', name: 'Daily' },
  { route: 'tracking', name: 'Tracking' },
  { route: 'reminders', name: 'Reminders' },
];

export function Tabs({ at, swap }: { at: string; swap: (route: string) => void }) {
  return (
    <nav className="tabs">
      {TABS.map((t) => (
        <button key={t.route} aria-current={t.route === at ? 'page' : undefined} onClick={() => swap(t.route)}>
          {t.name}
        </button>
      ))}
    </nav>
  );
}
