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

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The colour a custom property stands for right now, theme included. */
let probe;
export function css(name) {
  probe ??= document.body.appendChild(h('i', { hidden: true, style: { display: 'none' } }));
  probe.style.color = `var(${name})`;
  return getComputedStyle(probe).color;
}
