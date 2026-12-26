import { saveSetting } from '../lib/db';

const installed = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** On iPhone, Safari and the Home Screen app keep separate storage, so this has to come before any logging. */
export function InstallHint() {
  if (installed()) return null;
  return (
    <aside className="hint">
      <p>
        <b>Put this on your Home Screen before you log.</b> In Safari, tap Share, then Add to Home Screen. What you log
        in the browser does not carry over to the Home Screen app.
      </p>
      <button className="text" onClick={() => saveSetting('installHintClosed', true)}>
        Hide this
      </button>
    </aside>
  );
}
