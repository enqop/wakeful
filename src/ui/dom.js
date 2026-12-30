// A few helpers instead of a framework. Nothing here takes HTML strings, so
// text from anywhere stays text.

const NS = 'http://www.w3.org/2000/svg';
const SVG = new Set([
  'svg',
  'g',
  'path',
  'line',
  'rect',
  'circle',
  'ellipse',
  'text',
  'tspan',
  'polyline',
  'defs',
  'clipPath',
  'title',
]);

/** h('button.big', { onclick }, 'Run') */
export function h(sel, props, ...kids) {
  const [tag, ...cls] = sel.split('.');
  const el = SVG.has(tag) ? document.createElementNS(NS, tag) : document.createElement(tag || 'div');
  if (cls.length) el.setAttribute('class', cls.join(' '));
  if (props && (props instanceof Node || typeof props !== 'object' || Array.isArray(props))) {
    kids.unshift(props);
    props = null;
  }
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b);
    else if (k === 'class') el.setAttribute('class', [el.getAttribute('class'), v].filter(Boolean).join(' '));
    else if (k in el && !SVG.has(tag) && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
export function add(el, ...kids) {
  for (const k of kids.flat(9))
    if (k !== null && k !== undefined && k !== false) el.append(k instanceof Node ? k : String(k));
  return el;
}
export const fill = (el, ...kids) => {
  el.replaceChildren();
  return add(el, ...kids);
};
export const put = (el, s) => {
  if (el.textContent !== s) el.textContent = s;
};
export const attr = (el, k, v) => {
  if (v === null || v === false) el.removeAttribute(k);
  else if (el.getAttribute(k) !== String(v)) el.setAttribute(k, v);
};

/** The only markup the lessons use: **strong** and `code`. */
export const md = (text) =>
  text
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
    .map((x) => (x.startsWith('**') ? h('strong', x.slice(2, -2)) : x.startsWith('`') ? h('code', x.slice(1, -1)) : x));

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The colour a custom property stands for right now, theme included. */
let probe;
export function css(name) {
  probe ??= document.body.appendChild(h('i', { hidden: true, style: { display: 'none' } }));
  probe.style.color = `var(${name})`;
  return getComputedStyle(probe).color;
}

export async function copy(text, btn) {
  const was = btn.textContent;
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = 'Copied';
  } catch {
    btn.textContent = 'Copying is blocked here';
  }
  setTimeout(() => {
    btn.textContent = was;
  }, 1600);
}

/** Icons drawn for this project, on a 20 x 20 grid. */
const PATHS = {
  draw: 'M3 16c2-7 4-9 6-6s4 2 8-7',
  choice: 'M4 5h2M4 10h2M4 15h2M9 5h7M9 10h7M9 15h7',
  number: 'M3 14a7 7 0 0 1 14 0M10 14l3.4-4.4',
  play: 'M6 4l10 6-10 6z',
  pause: 'M6 4v12M14 4v12',
  fast: 'M3 5l6 5-6 5zM10 5l6 5-6 5z',
  tick: 'M4 11l4 4 8-10',
  cross: 'M5 5l10 10M15 5L5 15',
  next: 'M4 10h12M11 5l5 5-5 5',
  back: 'M16 10H4M9 5l-5 5 5 5',
  redo: 'M15 6a6.5 6.5 0 1 0 1.5 5M15 2v4h-4',
  pager: 'M3 6h14v9H3zM6 9h8M6 12h4',
  term: 'M4 6l4 4-4 4M10 14h6',
};
export const icon = (name, size = 20) =>
  h(
    'svg',
    { viewBox: '0 0 20 20', width: size, height: size, 'aria-hidden': 'true', class: `ic ic-${name}` },
    h('path', { d: PATHS[name] }),
  );
