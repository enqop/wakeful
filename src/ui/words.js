// Unfamiliar words can be pressed, wherever they appear. The first time a word
// comes up on a page it gets a thin line under it.

import { h, fill, attr, md } from './dom.js';
import { WORDS, SPELLINGS } from '../content/words.js';
import { lesson } from '../content/path.js';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const BY = new Map(SPELLINGS.map(([s, k]) => [s.toLowerCase(), k]));
const RE = new RegExp(`(?<![\\w-])(${SPELLINGS.map(([s]) => esc(s)).join('|')})(?![\\w-])`, 'gi');
const SKIP =
  'a, button, code, pre, select, textarea, h1, h2, h3, summary, svg, label, .pic, .reals, .wordl, .goals, .like, .tasks li:not([data-s])';

let card = null;
let from = null;
const close = () => {
  card?.remove();
  card = null;
  attr(from || document.body, 'aria-expanded', from ? 'false' : null);
  from = null;
};
function open(btn, key) {
  if (from === btn) return close();
  close();
  from = btn;
  attr(btn, 'aria-expanded', 'true');
  const [name, what, id] = WORDS[key];
  const L = lesson(id);
  card = h(
    'div.wordcard',
    { role: 'status' },
    h('b', name),
    h('p', md(what)),
    L ? h('a', { href: `#learn-${id}` }, `Lesson: ${L.name}`) : null,
  );
  btn.after(card);
  // Keep it on the screen: it hangs below the word, and moves left if it has to.
  const box = card.offsetParent.getBoundingClientRect();
  const b = btn.getBoundingClientRect();
  const wide = card.offsetWidth;
  const left = Math.max(12, Math.min(b.left, document.documentElement.clientWidth - wide - 12));
  card.style.left = `${left - box.left}px`;
  card.style.top = `${b.bottom - box.top + 6}px`;
}
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && card) {
    const b = from;
    close();
    b?.focus();
  }
});
addEventListener('click', (e) => {
  if (card && !card.contains(e.target) && e.target !== from) close();
});
addEventListener('hashchange', close);

/** Mark the words in `root`. `not` are keys that need no help here. */
export function explain(root, { not = [], seen = new Set() } = {}) {
  for (const k of not) seen.add(k);
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) =>
      !n.data.trim() || n.parentElement.closest(SKIP) || n.parentElement.closest('.wordcard')
        ? NodeFilter.FILTER_REJECT
        : NodeFilter.FILTER_ACCEPT,
  });
  const texts = [];
  while (walk.nextNode()) texts.push(walk.currentNode);
  for (const t of texts) {
    const out = [];
    let i = 0;
    for (const m of t.data.matchAll(RE)) {
      const key = BY.get(m[0].toLowerCase());
      if (seen.has(key)) continue;
      // “Argo CD” is a name. “service” with a small s is not always the Kubernetes one.
      if (/^[A-Z]{2,}$/.test(WORDS[key][0]) && m[0] !== m[0].toUpperCase()) continue;
      seen.add(key);
      out.push(t.data.slice(i, m.index));
      const b = h('button.word', { type: 'button', 'aria-expanded': 'false', onclick: () => open(b, key) }, m[0]);
      out.push(b);
      i = m.index + m[0].length;
    }
    if (out.length) t.replaceWith(...out.filter((x) => x !== ''), t.data.slice(i));
  }
  return root;
}

export const wordlist = (keys) =>
  h(
    'dl.wordl',
    keys.map((k) => h('div', h('dt', WORDS[k][0]), h('dd', md(WORDS[k][1])))),
  );

/** Every word, in alphabetical order, with something to search in. */
export function wordsPage() {
  const all = Object.entries(WORDS).sort((a, b) => a[1][0].localeCompare(b[1][0], 'en'));
  const list = h('dl.wordl.cols');
  const none = h('p', { hidden: true }, 'Nothing here with that name.');
  const draw = (q) => {
    const hit = all.filter(([, [n, what, , also = []]]) => [n, what, ...also].join(' ').toLowerCase().includes(q));
    none.hidden = hit.length > 0;
    fill(
      list,
      hit.map(([, [n, what, id]]) =>
        h(
          'div',
          h('dt', n),
          h('dd', md(what), lesson(id) ? [' ', h('a', { href: `#learn-${id}` }, lesson(id).name)] : null),
        ),
      ),
    );
  };
  draw('');
  return {
    title: 'Words',
    el: h(
      'article',
      h(
        'section.wall.wrap.intro',
        h('h1', 'Words'),
        h(
          'p.ask',
          `${all.length} words that people in this trade use without explaining them. Here is what they mean.`,
        ),
        h('label.find', { for: 'find' }, 'Find a word'),
        h('input', {
          id: 'find',
          type: 'search',
          autocomplete: 'off',
          oninput: (e) => draw(e.target.value.trim().toLowerCase()),
        }),
      ),
      h('section.wrap.band', list, none),
    ),
  };
}
