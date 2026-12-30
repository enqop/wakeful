// One experiment: a question, your prediction, the run, and what it means.

import { h, fill, add, md, put, icon, calm, copy } from './dom.js';
import { Board } from './board.js';
import { Chart, judge, mmss, say } from './chart.js';
import { frame } from './frame.js';
import { seg, answers, SURE } from './widgets.js';
import { shown } from './terminal.js';
import { byId, defaults } from '../content/experiments.js';
import { stageOf, needs, after } from '../content/path.js';
import { perform, truthOf, close as near, tidy as round } from '../content/lab.js';
import { place } from './lesson.js';
import { explain as markWords } from './words.js';
import * as store from './store.js';

export function experimentPage(id, go) {
  const e = byId(id);
  const p = e.predict;
  const S = stageOf(id);
  const base1 = needs(id);
  const mine = { v: null, conf: null };
  let raf = 0;
  let film = null;
  let res = null;
  let base = null;
  const board = new Board({
    focus: e.focus,
    gauges: false,
    machines: true,
    reveal: true,
    change: e.focus.some((f) => ['git', 'argo'].includes(f)),
  });

  // The quiet part before anything happens, so the paper is not empty.
  let before = [];
  if (p.type === 'draw') {
    const r = perform(e, {}, false);
    before = r.span(p.key, 0, p.known);
  }
  const first = [];
  {
    const seen = perform({ ...e, secs: 1 }, {}, false, (w) => first.push(frame(w)));
    void seen;
  }
  board.update(first[0]);

  const chart = new Chart({
    secs: e.secs,
    unit: p.type === 'draw' ? p.unit : e.chart.unit,
    max: p.type === 'draw' ? undefined : e.chart.max,
    min: e.chart.min,
    label: p.type === 'draw' ? p.label : e.chart.label || e.chart.keys[0][1],
    marks: e.chart.marks,
    series: p.type === 'draw' ? [{ data: before, ink: 'k1' }] : [],
    until: p.type === 'draw' ? p.known : 0,
    draw:
      p.type === 'draw'
        ? {
            known: p.known,
            max: p.max,
            onchange: () => {
              mine.v = 1;
              ready();
            },
          }
        : null,
    onscrub: (t) => seek(t, false),
  });
  const under = e.under
    ? new Chart({
        secs: e.secs,
        unit: e.under.unit,
        max: e.under.max,
        min: e.under.min,
        label: e.under.label || (e.under.keys.length === 1 ? e.under.keys[0][1] : ''),
        series: [],
        small: true,
        onscrub: (t) => seek(t, false),
      })
    : null;

  const run = h('button.btn', { type: 'button', disabled: true, onclick: () => perform1() }, icon('play'), 'Run it');
  const need = h('span.soft.small');
  const ready = () => {
    const ok = mine.v !== null && mine.conf !== null;
    run.disabled = !ok;
    put(
      need,
      ok
        ? ''
        : mine.v === null
          ? p.type === 'draw'
            ? 'Draw your curve on the paper first.'
            : p.type === 'number'
              ? 'Move the slider to your estimate.'
              : 'Pick an answer first.'
          : 'How sure are you?',
    );
  };
  let ans = null;
  let ask;
  if (p.type === 'choice') {
    ans = answers('Your prediction', p.options, (i) => {
      mine.v = i;
      ready();
    });
    ask = ans;
  } else if (p.type === 'number') {
    const lo = p.log ? Math.log(p.min) : p.min;
    const hi = p.log ? Math.log(p.max) : p.max;
    const read = h('output.big', { for: 'est' }, '?');
    const val = (x) => round(e, p.log ? Math.exp(x) : x);
    ask = h(
      'div.estimate',
      h('div', read, h('span', p.unit[0] === '%' ? p.unit : ` ${p.unit}`)),
      h('input', {
        id: 'est',
        type: 'range',
        min: 0,
        max: 1000,
        value: String(Math.round((((p.log ? Math.log(p.start) : p.start) - lo) / (hi - lo)) * 1000)),
        'aria-label': `Your estimate in ${p.unit}`,
        oninput: (ev) => {
          mine.v = val(lo + ((hi - lo) * ev.target.value) / 1000);
          put(read, mine.v.toLocaleString('en'));
          ready();
        },
      }),
      h('div.ends.small.soft', h('span', String(p.min)), h('span', String(p.max))),
    );
  } else {
    const n = 5;
    const vals = Array(n).fill(before.at(-1) ?? 0);
    const top = p.max;
    ask = h(
      'details.keys',
      h('summary', 'Use sliders instead of drawing'),
      h(
        'div.sl',
        vals.map((v, i) => {
          const t = p.known + ((e.secs - p.known) * (i + 1)) / n;
          const out = h('output', '–');
          return h(
            'label',
            h('span', mmss(t)),
            h('input', {
              type: 'range',
              min: 0,
              max: 1000,
              value: String(Math.round((v / top) * 1000)),
              oninput: (ev) => {
                vals[i] = (top * ev.target.value) / 1000;
                put(out, (say[p.unit] || say[''])(vals[i]));
                chart.bend(vals);
              },
            }),
            out,
          );
        }),
      ),
    );
  }
  const sure = seg('How sure are you?', SURE, null, (v) => {
    mine.conf = v;
    ready();
  });
  const form = h(
    'div.predict',
    p.type === 'draw'
      ? h('p.do', icon('draw', 24), h('span', 'Draw on the paper, from the line to the right edge.'))
      : null,
    ask,
    h('div.sure', h('span', 'How sure are you?'), sure),
    h('div.row', run, need),
  );
  const verdict = h('div.verdict', { hidden: true, tabindex: '-1' });

  const time = h('input', {
    type: 'range',
    id: 'time',
    min: 0,
    max: e.secs - 1,
    value: '0',
    'aria-label': 'Time in this run',
    oninput: (ev) => seek(+ev.target.value, true),
  });
  const clock = h('output', { for: 'time' }, '0:00');
  const again = h('button.btn.line.small', { type: 'button', onclick: () => play() }, icon('redo'), 'Play again');
  const skip = h('button.btn.line.small', { type: 'button', onclick: () => finish() }, 'Skip to the end');
  const deck = h('div.deck', { hidden: true }, h('label', { for: 'time' }, 'Time'), time, clock, again, skip);
  const after1 = h('div.after', { hidden: true });
  const seen = new Set(['server', 'request', 'response']);
  const el = h(
    'article.lab',
    h(
      'section.wall.wrap',
      h(
        'div.bench',
        h(
          'div.q',
          h('p.crumb', h('a', { href: '#learn' }, `Stage ${S.n}: ${S.name}`), ', experiment'),
          h('h1', e.title),
          h('p.ask', md(e.ask)),
          h('p.soft', md(e.scene)),
          base1.length
            ? h(
                'p.small.needs',
                'Builds on ',
                base1.map((l, i) => [i ? ' and ' : '', h('a', { href: `#learn-${l.id}` }, l.name)]),
                '.',
              )
            : null,
          form,
          verdict,
        ),
        h('div.papers', chart.root, under?.root, deck),
      ),
      board.root,
    ),
    after1,
  );

  function seek(t, fromSlider) {
    if (!film) return;
    const k = Math.max(0, Math.min(e.secs - 1, Math.round(t)));
    board.update(film[k]);
    put(clock, mmss(k));
    time.value = String(k);
    if (fromSlider) {
      chart.mark(k);
      under?.mark(k);
    }
  }
  const lines = (r, k = {}) => {
    const d = Object.keys(k).length;
    const s = e.chart.keys.map(([key, name], i) => ({
      name: d && e.chart.keys.length === 1 ? 'with your change' : name,
      data: r.span(key, 0, e.secs),
      ink: `k${i + 1}`,
    }));
    return s;
  };
  const others = (r) =>
    (e.versus || []).map((v, i) => ({
      name: v.label,
      data: r.vs[i].span(v.key || e.chart.keys[0][0], 0, e.secs),
      ink: `k${i + 2}`,
    }));
  const lower = (r) =>
    under?.set(
      e.under.keys.map(([key, name], i) => ({
        name: e.under.keys.length > 1 ? name : '',
        data: r.span(key, 0, e.secs),
        ink: `k${i + 1}`,
      })),
    );

  function perform1() {
    run.disabled = true;
    form.classList.add('locked');
    form.querySelectorAll('button, input').forEach((x) => {
      x.disabled = true;
    });
    film = [];
    res = base = perform(e, {}, true, (w) => film.push(frame(w)));
    chart.o.unit = e.chart.unit;
    chart.o.max = p.type === 'draw' ? Math.max(p.max, e.chart.max || 0) : e.chart.max;
    if (p.type === 'draw') chart.freeze();
    chart.o.label = e.chart.label || '';
    deck.hidden = false;
    chart.series = lines(res);
    lower(res);
    play();
    if (innerWidth < 900) chart.root.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
  }
  function play() {
    cancelAnimationFrame(raf);
    const from = 0;
    const secs = Math.max(4.5, Math.min(9, e.secs / 45));
    let t0 = null;
    skip.hidden = false;
    again.hidden = true;
    chart.mark(null);
    under?.mark(null);
    if (calm()) {
      finish();
      return;
    }
    const go1 = (now) => {
      t0 ??= now;
      const t = from + ((now - t0) / 1000 / secs) * e.secs;
      if (t >= e.secs) {
        finish();
        return;
      }
      chart.show(t);
      under?.show(t);
      seek(t, false);
      raf = requestAnimationFrame(go1);
    };
    raf = requestAnimationFrame(go1);
  }
  let told = false;
  function finish() {
    cancelAnimationFrame(raf);
    skip.hidden = true;
    again.hidden = false;
    chart.show(e.secs);
    under?.show(e.secs);
    if (res === base) chart.set([...lines(res), ...others(res)]);
    seek(e.secs - 1, false);
    if (!told) {
      told = true;
      tell();
    }
  }

  function tell() {
    const truth = truthOf(e, base);
    let right;
    let head;
    let sub = '';
    if (p.type === 'choice') {
      right = mine.v === truth;
      ans.reveal(truth);
      head = right ? 'You called it.' : 'Not this time.';
    } else if (p.type === 'number') {
      right = near(e, mine.v, truth);
      const t = round(e, truth);
      head = right ? 'Close.' : mine.v < truth ? 'More than that.' : 'Less than that.';
      const u = p.unit[0] === '%' ? p.unit : ` ${p.unit}`;
      sub = `You said ${mine.v.toLocaleString('en')}${u}. It was ${t.toLocaleString('en')}${u}.`;
    } else {
      const j = judge(chart.predicted(), base.span(p.key, p.known, e.secs), chart.y1, chart.y0);
      right = j.right;
      head = `${j.word}.`;
      sub = `On average your line was ${Math.round(j.err * 100)}% of the paper’s height away from the ink.`;
      mine.off = j.err;
    }
    const old = store.first(e.id);
    store.predicted({
      id: e.id,
      type: p.type,
      conf: mine.conf,
      right,
      off: mine.off,
      said: p.type === 'choice' ? p.options[mine.v] : p.type === 'number' ? mine.v : undefined,
      first: !old,
    });
    const lucky =
      !right && mine.conf >= 95
        ? 'You were certain. Those are the ones worth remembering.'
        : right && mine.conf <= 25
          ? 'You called it a guess, but you knew more than you thought.'
          : '';
    fill(verdict, h('h2', head), sub ? h('p', sub) : null, h('p', md(e.tell(base))), lucky ? h('p.soft', lucky) : null);
    verdict.hidden = false;
    form.hidden = p.type !== 'choice';
    if (p.type === 'choice')
      form.querySelectorAll('.sure, .row').forEach((x) => {
        x.hidden = true;
      });
    explain();
    after1.hidden = false;
    verdict.focus({ preventScroll: true });
  }

  function explain() {
    const cur = defaults(e);
    const knobs = Object.entries(e.knobs || {});
    const twist = (k, v) => {
      cur[k] = v;
      const d = Object.entries(cur).filter(([x, y]) => y !== defaults(e)[x]);
      film = [];
      if (!d.length) {
        film = [];
        res = base = perform(e, {}, true, (w) => film.push(frame(w)));
        chart.set([...lines(base), ...others(base)]);
      } else {
        res = perform(e, cur, false, (w) => film.push(frame(w)));
        chart.set([
          ...lines(res, cur),
          ...(e.chart.keys.length === 1
            ? [{ name: 'as it was', data: base.span(e.chart.keys[0][0], 0, e.secs), ink: 'k2' }]
            : []),
        ]);
      }
      lower(res);
      chart.show(e.secs);
      seek(e.secs - 1, false);
    };
    const nxt = place(after(id)) || { name: 'The whole path', href: '#learn' };
    const why = h('div.quizwhy', { hidden: true });
    const qz = answers('Check', e.quiz.options, (k) => {
      qz.reveal(e.quiz.answer);
      store.answered(e.id, k === e.quiz.answer);
      add(why, h('p', h('strong', k === e.quiz.answer ? 'Yes. ' : 'No. '), md(e.quiz.why)));
      why.hidden = false;
    });
    const outs = h('div.outs');
    const open = (cmd, b) => {
      fill(outs, shown(res.w, cmd));
      reals.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    };
    const reals = h(
      'ul.reals',
      e.real.map(([c, n]) =>
        h(
          'li',
          h('button', { type: 'button', onclick: (ev) => open(c, ev.currentTarget) }, h('code', c)),
          h('span', md(n)),
        ),
      ),
    );
    const claude = `/explain-back ${e.id}`;
    const knobbox = knobs.length
      ? h(
          'div.knobs',
          h('h3', 'Turn a knob, and it runs again'),
          h(
            'div.kn',
            knobs.map(([k, v]) =>
              h(
                'div',
                h('span', v.label),
                seg(
                  v.label,
                  v.of.map((x) => [x, v.say(x)]),
                  v.of[0],
                  (x) => twist(k, x),
                ),
              ),
            ),
          ),
        )
      : null;
    if (knobbox) deck.after(knobbox);
    fill(
      after1,
      h(
        'section.wrap.band.why',
        h(
          'div',
          h('h2', 'Why'),
          e.why.map((t) => h('p', md(t))),
          e.more
            ? h('p.small', 'Read more: ', h('a', { href: e.more[1], target: '_blank', rel: 'noopener' }, e.more[0]))
            : null,
        ),
        h('div.quiz', h('h3', 'Same idea, new situation'), h('p', md(e.quiz.q)), qz, why),
      ),
      h(
        'section.desk.wrap.band',
        h(
          'div.realbox',
          h(
            'div',
            h('h2', 'See it in the terminal'),
            h(
              'p',
              'These run against the last second of the run above. They are the commands you would use on a real system.',
            ),
            reals,
          ),
          outs,
        ),
      ),
      h(
        'section.wrap.band.onward',
        h('div', h('p.soft', 'Next on the path'), h('h2', h('a', { href: nxt.href }, nxt.name))),
        h(
          'div.row',
          h('a.btn', { href: nxt.href }, 'Go on', icon('next')),
          h('a.btn.line', { href: '#experiments' }, 'All experiments'),
        ),
        h(
          'p.small.soft',
          'Think you can explain it? In Claude Code, ',
          h('code', claude),
          ' asks you questions until you can. ',
          h('button.more', { type: 'button', onclick: (ev) => copy(claude, ev.currentTarget) }, 'Copy'),
        ),
      ),
    );
    void go;
    markWords(after1, { seen });
    markWords(verdict, { seen });
    open(e.real[0][0], reals.querySelector('button'));
  }
  ready();
  markWords(el, { seen });
  store.visit(id);
  return {
    el,
    title: e.title,
    destroy() {
      cancelAnimationFrame(raf);
      board.destroy();
      chart.destroy();
      under?.destroy();
    },
  };
}
