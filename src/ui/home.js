import { h, put, fill, attr, md, icon } from './dom.js';
import { Board, annunciator } from './board.js';
import { Live } from './live.js';
import { moodOf } from './frame.js';
import { potoo } from './potoo.js';
import { trips } from './sandbox.js';
import { pagers } from './lists.js';
import { here, begun } from './learn.js';
import { place } from './lesson.js';
import { PARTS } from '../content/parts.js';
import { STAGES, LESSONS } from '../content/path.js';
import { narrate } from '../content/narrate.js';
import { INCIDENTS } from '../content/incidents.js';
import { EXPERIMENTS } from '../content/experiments.js';

// The parts of the board, and the lesson about each.
const LEARN = {
  users: 'server',
  edge: 'network',
  lb: 'copies',
  web: 'kubernetes',
  catalog: 'services',
  checkout: 'services',
  worker: 'queue',
  redis: 'cache',
  db: 'database',
  pay: 'timeouts',
  queue: 'queue',
};

const bar = (label, v, strong) =>
  h(
    'div.bar1',
    { class: strong ? 'on' : null },
    h('span', label),
    h('div', h('i', { style: { width: `${v * 2.6}%` } }), h('b', `${v}%`)),
  );

export function homePage(go) {
  const live = new Live({}, { speed: 3 });
  const alarms = annunciator();
  const bird = potoo(150, 'calm');
  const now = h('p.tellnow', { 'aria-live': 'off' });
  const T = trips(['node', 'pay', 'flush', 'surge'], live);
  const some = begun();
  const next = place(here());
  const reset = h('button.btn.line.small', { type: 'button', onclick: () => live.reset() }, 'Put everything right');
  const what = h('div.homecard', { role: 'status', hidden: true });
  const board = new Board({
    onpick: (k) => {
      const p = PARTS[k];
      what.hidden = false;
      fill(
        what,
        h('h2', p.name),
        h('p', md(p.is)),
        LEARN[k] ? h('a', { href: `#learn-${LEARN[k]}` }, 'The lesson about this') : null,
      );
      what.scrollIntoView({ block: 'nearest' });
    },
    bird,
    controls: h('div', T),
    head: h(
      'div.homehead',
      h('h1', 'Learn how real systems work, from the very beginning'),
      h(
        'p.ask',
        'Docker, Kubernetes, AWS, Terraform and the rest, explained from zero. You see each idea, change it, and break it.',
      ),
      h(
        'div.row',
        h('a.btn', { href: next.href }, some ? `Carry on: ${next.name}` : 'Start from the beginning', icon('next')),
        h('a.btn.line', { href: some ? '#learn' : '#map' }, some ? 'The whole path' : 'See how it all connects'),
      ),
    ),
  });
  const three = ['nobody-can-buy', 'provider-says-fixed', 'very-quiet'].map((id) => INCIDENTS.find((i) => i.id === id));
  const el = h(
    'article',
    h('section.wall.wrap', alarms.el, board.root, what, h('div.under', now, reset)),
    h(
      'section.wrap.band',
      h(
        'div.sech',
        h('h2', 'One path, from beginner to on call'),
        h('a.btn.line.small', { href: '#learn' }, 'Open the path'),
      ),
      h(
        'p',
        `${LESSONS.length} lessons in ${STAGES.length} stages. Each starts with a problem somebody really has, shows you the idea, and then hands you the real file: a Dockerfile, a Kubernetes manifest, a Terraform plan. ${EXPERIMENTS.length} experiments and ${INCIDENTS.length} incidents come where you are ready for them.`,
      ),
      h(
        'ol.short',
        STAGES.map((x) =>
          h(
            'li',
            h(
              'a',
              { href: x.lessons[0] ? `#learn-${x.lessons[0].id}` : '#learn' },
              h('b', x.name),
              h('span', x.line),
              h('small', x.tools),
            ),
          ),
        ),
      ),
    ),
    h(
      'section.wrap.band.about',
      h(
        'div',
        h('h2', 'Say what will happen. Then run it.'),
        h(
          'p',
          'The board above is Nightjar, a company that sells concert tickets. Four services, a database, a cache, a queue and three machines, with Git, Argo CD and Terraform behind them. It all runs in this page, one second at a time, and nothing is scripted. Fill a queue and it overflows. Add retries and they pile up. Break one thing and watch it reach the others.',
        ),
        h(
          'p',
          md(
            'In every experiment you commit to a prediction **before** the pen moves. That one habit is what separates watching from learning.',
          ),
        ),
      ),
      h(
        'figure.ev',
        h('figcaption', 'Students who understood why a physics demonstration came out the way it did'),
        bar('Never saw it', 22),
        bar('Watched it', 24),
        bar('Predicted, then watched', 30, true),
        bar('Predicted, watched, discussed', 32, true),
        h(
          'p.small.soft',
          h(
            'a',
            {
              href: 'https://mazur.harvard.edu/publications/classroom-demonstrations-learning-tools-or-entertainment',
              target: '_blank',
              rel: 'noopener',
            },
            'Crouch, Fagen, Callan and Mazur, 2004',
          ),
          '. Watching alone was barely better than not being there.',
        ),
      ),
    ),
    h(
      'section.desk.wrap.band',
      h(
        'div.sech',
        h('h2', 'Your phone is about to buzz'),
        h('a.btn.line.small', { href: '#incidents' }, `All ${INCIDENTS.length} incidents`),
      ),
      pagers(three),
    ),
    h(
      'section.desk.wrap.band.cc',
      h(
        'div',
        h('h2', 'An assistant that will not do your homework'),
        h(
          'p',
          'Open the repository in Claude Code and it becomes a colleague on the same simulated system: it can page you, watch what you type, question your reasoning and review your write-up. It does not give answers away, and a hook keeps the incident answers sealed from it while you are on call.',
        ),
        h(
          'p.small',
          'In a trial with almost a thousand students, those with a plain chatbot did 17% worse once it was taken away. With one that gave hints instead of answers, that harm was largely gone. ',
          h(
            'a',
            {
              href: 'https://knowledge.wharton.upenn.edu/article/without-guardrails-generative-ai-can-harm-education/',
              target: '_blank',
              rel: 'noopener',
            },
            'Bastani et al., 2025',
          ),
          '.',
        ),
      ),
      h(
        'dl.skills',
        [
          ['/page-me', 'Runs an incident in your terminal and plays the rest of the company.'],
          ['/mentor', 'Looks at your logbook and picks what to work on.'],
          ['/explain-back', 'You teach it. It finds the hole in your explanation.'],
          ['/postmortem', 'Reviews your write-up the way a careful senior would.'],
          ['/in-my-code', 'Looks for the same failure in a repository of your own.'],
          ['/forge-incident', 'Builds a new incident with you, and proves it is fair.'],
        ].map(([a, b]) => h('div', h('dt', h('code', a)), h('dd', b))),
      ),
    ),
  );
  let said = 0;
  live.onframe = (f, w) => {
    board.update(f);
    alarms.update(f);
    T.update(w);
    attr(bird, 'data-mood', moodOf(f));
    attr(document.querySelector('.brand .potoo'), 'data-mood', moodOf(f));
    if (w.t - said >= 2 || w.t < said) {
      said = w.t;
      put(now, narrate(w, f));
    }
  };
  live.onframe(live.f, live.w);
  put(now, narrate(live.w, live.f));
  live.play();
  return {
    el,
    title: null,
    destroy() {
      live.stop();
      board.destroy();
      attr(document.querySelector('.brand .potoo'), 'data-mood', 'calm');
    },
  };
}
