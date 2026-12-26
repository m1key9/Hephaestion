import { useEffect, useLayoutEffect, useRef } from 'react';

/** How far a finger must travel sideways, or how fast after a shorter distance, to count. */
const FAR = 70;
const SHORT = 30;
const FAST = 0.45;

/** Fields, and rows that scroll sideways themselves. */
const LEAVE_ALONE = 'input, textarea, [data-sideways]';

interface Touching {
  x: number;
  y: number;
  at: number;
  /** Not known until the finger has moved a little. */
  sideways: boolean;
  route: string;
}

/**
 * Runs `left` or `right` when the page is swiped that way. Scrolling up and down is untouched, and nothing happens
 * while a form on the page (`data-draft`) holds something that isn't saved yet.
 *
 * The iPhone has its own swipe from the edge of the screen. When it takes over, the touch is cancelled or the route
 * changes before the finger lifts, and this stands aside so that one swipe never goes back twice.
 */
export function useSwipe(route: string, actions: { left?: () => void; right?: () => void }) {
  const latest = useRef({ route, actions });
  const entering = useRef(0);
  useLayoutEffect(() => {
    latest.current = { route, actions };
  });

  // The page swiped to comes in from the side it was on.
  useLayoutEffect(() => {
    const from = entering.current;
    entering.current = 0;
    if (!from || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const el of document.querySelectorAll('.page > :not(.tabs)')) {
      el.animate([{ transform: `translateX(${from * 48}px)`, opacity: 0.3 }, { transform: 'none', opacity: 1 }], { duration: 180, easing: 'ease-out' });
    }
  }, [route]);

  useEffect(() => {
    let touch: Touching | null = null;
    const page = () => document.querySelector<HTMLElement>('.page');
    const end = () => {
      touch = null;
      page()?.removeAttribute('data-drag');
    };
    const action = (dx: number) => (dx < 0 ? latest.current.actions.left : latest.current.actions.right);

    const onStart = (e: TouchEvent) => {
      end();
      if (e.touches.length > 1 || (e.target as Element).closest(LEAVE_ALONE) || document.querySelector('[data-draft]')) return;
      const { clientX: x, clientY: y } = e.touches[0];
      touch = { x, y, at: e.timeStamp, sideways: false, route: latest.current.route };
    };
    const onMove = (e: TouchEvent) => {
      if (!touch) return;
      const dx = e.touches[0].clientX - touch.x;
      const dy = e.touches[0].clientY - touch.y;
      if (!touch.sideways) {
        if (Math.hypot(dx, dy) < 10) return;
        if (Math.abs(dx) < Math.abs(dy) * 1.5 || !action(dx)) return end();
        touch.sideways = true;
      }
      if (e.cancelable) e.preventDefault();
      // A little give under the finger. The rest timer is pinned to the screen and would come loose.
      const el = page();
      if (!el || el.querySelector('.rest')) return;
      el.style.setProperty('--drag', `${action(dx) ? Math.max(-60, Math.min(60, dx * 0.4)) : 0}px`);
      el.setAttribute('data-drag', '');
    };
    const onEnd = (e: TouchEvent) => {
      const t = touch;
      end();
      if (!t?.sideways || t.route !== latest.current.route) return;
      const dx = e.changedTouches[0].clientX - t.x;
      const far = Math.abs(dx);
      if (far < FAR && (far < SHORT || far / (e.timeStamp - t.at) < FAST)) return;
      const go = action(dx);
      if (!go) return;
      entering.current = dx < 0 ? 1 : -1;
      go();
    };

    window.addEventListener('touchstart', onStart, { passive: true });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
    window.addEventListener('touchcancel', end);
    return () => {
      window.removeEventListener('touchstart', onStart);
      window.removeEventListener('touchmove', onMove);
      window.removeEventListener('touchend', onEnd);
      window.removeEventListener('touchcancel', end);
    };
  }, []);
}
