// Where you were on each page. The browser forgets it, because the pages here are drawn
// after the address has changed. Going back lands where you left, a link lands at the top.

const KEY = 'wakeful.at';
const NEW = -1;
let all = {};
let now = 0; // the entry in the browser's history that is on the screen
let stop = null;

/** The number of this entry, or a new one. */
function entry() {
  const n = history.state?.at;
  if (Number.isInteger(n)) return [n, all[n] ?? 0];
  const next = Math.max(0, ...Object.keys(all).map(Number)) + 1;
  history.replaceState({ ...history.state, at: next }, '');
  return [next, NEW];
}

export function remember() {
  history.scrollRestoration = 'manual';
  try {
    all = JSON.parse(sessionStorage.getItem(KEY)) || {};
  } catch {
    all = {}; // storage is blocked, or somebody changed it
  }
  addEventListener(
    'scroll',
    () => {
      if (!stop) all[now] = Math.round(scrollY);
    },
    { passive: true },
  );
  addEventListener('pagehide', () => {
    try {
      const last = Object.entries(all).slice(-60);
      sessionStorage.setItem(KEY, JSON.stringify(Object.fromEntries(last)));
    } catch {
      /* then a reload begins at the top */
    }
  });
}

/** After a page was drawn: to the top, or to where you left it. It waits a moment for a page that is still loading. */
export function settle() {
  stop?.();
  const [n, y] = entry();
  now = n;
  all[n] = Math.max(0, y);
  if (y <= 0) {
    scrollTo(0, 0);
    return;
  }
  const until = performance.now() + 2000;
  const mine = ['wheel', 'touchstart', 'keydown', 'pointerdown'];
  let raf = 0;
  stop = () => {
    cancelAnimationFrame(raf);
    for (const e of mine) removeEventListener(e, stop);
    stop = null;
  };
  for (const e of mine) addEventListener(e, stop, { passive: true });
  const go = () => {
    scrollTo(0, y);
    if (Math.abs(scrollY - y) < 2 || performance.now() > until) stop?.();
    else raf = requestAnimationFrame(go);
  };
  go();
}
