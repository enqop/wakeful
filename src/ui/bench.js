// A real file you can change, next to what it builds. Press a line to read what
// it is for. Change a value, then break something and see what the file does.

import { h, fill, md, attr, icon, copy } from './dom.js';
import { seg } from './widgets.js';
import { picture } from './picture.js';
import { actions } from './figure.js';
import { filled, lines, noteFor, added } from '../content/files.js';

const TINT =
  /("[^"]*"|'[^']*'|`[^`]*`)|((?:^|\s)(?:#|\/\/|--\s).*$)|(\b\d+(?:\.\d+)?[a-zA-Z%]*\b)|(^\s*-?\s*[\w./-]+(?=:(?:\s|$)))/g;
const tint = (t) => {
  const out = [];
  let i = 0;
  for (const m of t.matchAll(TINT)) {
    out.push(t.slice(i, m.index));
    out.push(h(`span.${m[1] ? 'c-s' : m[2] ? 'c-c' : m[3] ? 'c-n' : 'c-k'}`, m[0]));
    i = m.index + m[0].length;
  }
  return [...out, t.slice(i)];
};

/** Just the file, with an explanation behind each line. */
export function codeView({ file, notes = [], knobs = {}, get, set, onpick }) {
  const list = h('ol.code2');
  const say = h('div.linesay', { role: 'status' });
  let rows = [];
  let on = -1;
  const pick = (i) => {
    on = i;
    [...list.children].forEach((l, j) => attr(l, 'data-on', j === i ? '1' : null));
    const note = i >= 0 ? noteFor(notes, rows, i) : null;
    fill(
      say,
      i < 0
        ? h('p', 'Press a line to see what it is for.')
        : h('p', h('strong', `Line ${i + 1}. `), md(note || 'Part of the lines above it.')),
    );
    onpick?.(i);
  };
  const step = (d) => {
    for (let i = on + d; i >= 0 && i < rows.length; i += d)
      if (noteFor(notes, rows, i, true)) {
        pick(i);
        list.children[i].scrollIntoView({ block: 'nearest' });
        return;
      }
  };
  const el = h(
    'div.file',
    h(
      'div.fileh',
      h('code', file),
      h(
        'button.more',
        { type: 'button', onclick: (e) => copy(filled(rows.join('\n'), get?.() || {}), e.currentTarget) },
        'Copy',
      ),
    ),
    h('div.scroll', { tabindex: '0', role: 'group', 'aria-label': file }, list),
    say,
    notes.length
      ? h(
          'div.row',
          h('button.btn.line.small', { type: 'button', onclick: () => step(1) }, 'Explain the next line'),
          h('button.btn.line.small', { type: 'button', onclick: () => step(-1) }, 'Back'),
        )
      : null,
  );
  return {
    el,
    pick,
    show(text, before) {
      rows = lines(text);
      const fresh = before === undefined ? new Set() : added(lines(before), rows);
      fill(
        list,
        rows.map((row, i) =>
          h(
            'li',
            {
              'data-new': fresh.has(i) ? '1' : null,
              onclick: (e) => {
                if (!e.target.closest('select')) pick(i);
              },
            },
            h('button.ln', { type: 'button', 'aria-label': `Explain line ${i + 1}` }, String(i + 1)),
            h(
              'code',
              row.split(/(⟦\w+⟧)/).map((part) => {
                const k = part.match(/^⟦(\w+)⟧$/)?.[1];
                if (!k) return tint(part);
                const K = knobs[k];
                return h(
                  'select.knob',
                  { 'aria-label': K.label || k, onchange: (e) => set({ [k]: K.of[e.target.selectedIndex] }) },
                  K.of.map((v) => h('option', { selected: v === get()[k] }, v === '' ? '(nothing)' : String(v))),
                );
              }),
            ),
          ),
        ),
      );
      pick(-1);
    },
  };
}

export function bench(B) {
  const base = { rung: 0, ...Object.fromEntries(Object.entries(B.knobs || {}).map(([k, v]) => [k, v.v ?? v.of[0]])) };
  let s = { ...base, ...B.state, ...B.rungs[0].with };
  const done = new Set();
  const pic = B.show ? picture(B) : null;
  const say = h('p.toysay', { role: 'status' });
  const why = h('p.rungwhy');
  const change = (d) => {
    s = { ...s, ...d };
    if (Object.keys(d).some((k) => k in (B.knobs || {}))) s = { ...s, ...(B.touched?.(s) || {}) };
    draw();
  };
  const view = codeView({
    file: B.file,
    notes: B.notes,
    knobs: B.knobs,
    get: () => s,
    set: change,
  });
  const acts = B.acts ? actions(B.acts, () => s, change) : null;
  const goals = B.goals
    ? h(
        'ul.goals',
        B.goals.map(([t]) => h('li', h('i'), h('span', md(t)))),
      )
    : null;
  const draw = () => {
    if (!pic) return;
    const v = B.show(s);
    pic.update(v);
    fill(say, md(v.say));
    acts?.draw();
    B.goals?.forEach(([, ok], i) => {
      if (ok(s)) done.add(i);
      attr(goals.children[i], 'data-ok', done.has(i) ? '1' : null);
    });
  };
  const open = (i) => {
    s = { ...s, ...B.state, ...B.rungs[i].with, rung: i };
    view.show(B.rungs[i].text, i ? B.rungs[i - 1].text : undefined);
    fill(why, md(B.rungs[i].why));
    draw();
  };
  const tabs =
    B.rungs.length > 1
      ? seg(
          'Version of the file',
          B.rungs.map((r, i) => [i, `${i + 1}. ${r.name}`]),
          0,
          open,
        )
      : null;
  open(0);
  return {
    el: h(
      'div.workbench',
      h('div.wbh', tabs, why),
      view.el,
      pic
        ? h(
            'div.wbr',
            pic.el,
            say,
            acts?.el,
            goals ? h('div.goalbox', h('h3', B.goalsTitle || 'Can you make it do this?'), goals) : null,
          )
        : null,
    ),
    destroy() {
      acts?.stop();
      pic?.destroy();
    },
  };
}

/** Find the line that is wrong. */
export function spot(P) {
  const out = h('div', { role: 'status' });
  let i = -1;
  const v = codeView({ file: P.file, get: () => ({}), onpick: (k) => (i = k) });
  v.show(P.text);
  v.el.querySelector('.linesay').hidden = true;
  const check = h(
    'button.btn',
    {
      type: 'button',
      onclick: () => {
        const right = i === P.line - 1;
        fill(
          out,
          i < 0
            ? h('p', 'Press a line in the file first.')
            : right
              ? h('p', icon('tick'), ' ', h('strong', 'That is the one. '), md(P.why))
              : h('p', `Line ${i + 1} is fine. `, md(P.hint)),
        );
      },
    },
    'This line is wrong',
  );
  return { el: h('div.spot', h('p.ask', md(P.q)), v.el, h('div.row', check), out), destroy() {} };
}
