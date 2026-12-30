// The way through all of this, from “what is a server?” to being on call.
//
// A stage is a handful of lessons, then the experiments and incidents that need
// them. Every experiment and incident belongs to exactly one stage; the tests
// check that.

import { ONE } from './path/1-one-computer.js';
import { TWO } from './path/2-containers.js';
import { THREE } from './path/3-many-copies.js';
import { FOUR } from './path/4-many-parts.js';
import { FIVE } from './path/5-cloud.js';
import { SIX } from './path/6-change.js';
import { SEVEN } from './path/7-seeing.js';
import { EIGHT } from './path/8-on-call.js';
import { NINE, TEN } from './path/9-advanced.js';

export const STAGES = [
  {
    id: 'one-computer',
    name: 'One computer',
    line: 'What a website really is: a program on a computer that answers questions.',
    tools: 'Linux, HTTP, DNS, SQL',
    can: 'You can say what happens between typing an address and seeing a page, and look around on a Linux computer.',
    parts: ['visitor', 'dns', 'pods', 'db'],
    lessons: ONE,
    tries: { 'dns-move': ['network'] },
    calls: [],
    check: [
      {
        q: 'A page does not open. The browser says “connection refused” at once. What do you know?',
        of: [
          [
            'The computer was reached, but no program is listening there',
            'Yes. Somebody answered, and the answer was no.',
          ],
          ['The name could not be found', 'Then it would say so, and there would be no connection at all.'],
          ['The computer is switched off', 'Then nobody would answer, and you would wait.'],
        ],
        a: 0,
      },
      {
        q: 'The shop answers 500. Where do you look first?',
        of: [
          ['In the visitor’s browser', '4xx means that the request was wrong. 5xx is the server’s own fault.'],
          ['In what the shop’s program wrote down', 'Yes. A 500 means: I tried, and something went wrong in me.'],
          ['In DNS', 'The request arrived. DNS did its work.'],
        ],
        a: 1,
      },
      {
        q: 'You restart the shop’s computer. What is still there afterwards?',
        of: [
          ['Everything', 'What was only in memory is gone.'],
          ['What was written to the disk, such as the database', 'Yes. Memory forgets, disks remember.'],
          ['Nothing', 'Disks keep what they have.'],
        ],
        a: 1,
      },
      {
        q: 'Two people buy the last ticket at the same moment. Who makes sure that only one of them gets it?',
        of: [
          ['The browser', 'The two browsers know nothing of each other.'],
          ['The network', 'It only carries messages.'],
          ['The database', 'Yes. It lets the two changes happen one after the other.'],
        ],
        a: 2,
      },
    ],
  },
  {
    id: 'containers',
    name: 'Containers',
    line: 'How to pack a program so that it runs the same everywhere.',
    tools: 'Docker, images, limits',
    can: 'You can pack a program into an image, run it, limit it, and explain why it was “OOMKilled”.',
    parts: ['ci', 'registry', 'pods'],
    lessons: TWO,
    tries: { 'half-busy': ['container'] },
    calls: [],
    check: [
      {
        q: 'What is the difference between an image and a container?',
        of: [
          ['None, they are two words for the same thing', 'One of them is lying on a shelf, the other is running.'],
          [
            'The image is the packed program, the container is a running copy of it',
            'Yes. One image can become a hundred containers.',
          ],
          ['The image is for Windows', 'No.'],
        ],
        a: 1,
      },
      {
        q: 'You change something inside a running container and then replace it. Where is your change?',
        of: [
          ['In the new container', 'It starts from the image, and the image has not changed.'],
          ['Gone', 'Yes. So change the Dockerfile and build a new image, or keep data in a volume.'],
          ['In the registry', 'Only images that somebody pushed are there.'],
        ],
        a: 1,
      },
      {
        q: 'A container ended with code 137. What is the most likely story?',
        of: [
          ['It finished its work', 'That would be 0.'],
          ['It wanted more memory than its limit, and was killed', 'Yes. Linux does not discuss it.'],
          ['It had no network', 'Then it would run and complain in its log.'],
        ],
        a: 1,
      },
      {
        q: 'A container is slow. CPU use looks low, at 40%. Could the CPU still be the reason?',
        of: [
          ['No', 'The average over a minute hides the short moments when it is stopped.'],
          [
            'Yes: it may use up its share early in each tenth of a second and then has to stand still',
            'Yes. Look for throttling.',
          ],
        ],
        a: 1,
      },
    ],
  },
  {
    id: 'kubernetes',
    name: 'Many copies',
    line: 'Running ten copies of a program without losing sleep over any of them.',
    tools: 'Kubernetes, probes, load balancing',
    can: 'You can describe to Kubernetes what you want, read what it says, and explain why it did not notice something.',
    parts: ['lb', 'pods', 'k8s', 'node'],
    lessons: THREE,
    tries: {
      'dead-node': ['control-plane'],
      leak: ['container', 'kubernetes'],
      'moving-disk': ['linux', 'control-plane'],
      'ten-questions': ['network', 'probes'],
      'killer-probe': ['probes'],
    },
    calls: [],
    check: [
      {
        q: 'You delete a pod that belongs to a Deployment. What happens?',
        of: [
          ['The shop is down until you start it again', 'You did not say “I want one fewer”.'],
          ['A new one appears', 'Yes. The Deployment still says how many you want, and Kubernetes makes it so.'],
          ['The other pods stop as well', 'They do not notice.'],
        ],
        a: 1,
      },
      {
        q: 'A pod is running, but its readiness probe fails. What does Kubernetes do?',
        of: [
          ['It restarts it', 'That is what a failing liveness probe leads to.'],
          ['It sends it no visitors, and waits', 'Yes. Not ready means: leave me alone for now.'],
          ['It deletes it', 'No.'],
        ],
        a: 1,
      },
      {
        q: 'Three copies, all on the same machine. The machine loses power. What do visitors get?',
        of: [
          ['Pages from the copies that are left', 'None is left.'],
          [
            'Nothing, until new ones have started somewhere else, and that takes longer than you think',
            'Yes. Kubernetes waits before it believes that a machine is gone.',
          ],
          ['Slow pages', 'There is nobody to give even a slow one.'],
        ],
        a: 1,
      },
      {
        q: 'Why should a liveness probe not ask whether the database works?',
        of: [
          [
            'Because then a sick database makes Kubernetes restart all healthy shops',
            'Yes. A restart does not heal a database.',
          ],
          ['Because the database has a password', 'That is not the point.'],
          ['It should', 'Think about what Kubernetes does when the answer is no.'],
        ],
        a: 0,
      },
    ],
  },
  {
    id: 'services',
    name: 'Many parts',
    line: 'When one program becomes four, they need each other, and they can fail each other.',
    tools: 'services, Redis, queues, traces',
    can: 'You can read how a request travels through several programs and name the one that is really in trouble.',
    parts: ['pods', 'redis', 'queue', 'db', 'pay'],
    lessons: FOUR,
    tries: {
      'slowest-one-percent': ['services'],
      'refused-or-silent': ['network', 'services'],
      'all-green': ['services', 'cache'],
    },
    calls: [],
    check: [
      {
        q: 'checkout shows errors. Is checkout the problem?',
        of: [
          ['Yes, that is what it says', 'It says that it cannot do its work. It does not say why.'],
          [
            'Not necessarily. Something it depends on may be the reason',
            'Yes. Follow the request further. The one that complains is often the victim.',
          ],
        ],
        a: 1,
      },
      {
        q: 'The cache is emptied by accident. What do you expect?',
        of: [
          ['Lost data', 'The cache only holds copies.'],
          [
            'The database suddenly gets many times the usual work',
            'Yes. And if it cannot carry that, everything fails.',
          ],
          ['Nothing at all', 'Think about who answers now.'],
        ],
        a: 1,
      },
      {
        q: 'What belongs in a queue?',
        of: [
          ['Work that nobody is waiting for, such as an email', 'Yes.'],
          ['The question whether there is still a seat', 'The visitor is waiting for that answer.'],
          ['Everything, queues make things faster', 'They do not make anything faster. They let you do it later.'],
        ],
        a: 0,
      },
      {
        q: 'Four programs must all work for one page. Each works 99.9% of the time. And the page?',
        of: [
          ['99.9%', 'Any of the four can spoil it.'],
          ['About 99.6%', 'Yes. The failures add up.'],
          ['99.99%', 'More parts, more that can fail.'],
        ],
        a: 1,
      },
    ],
  },
  {
    id: 'cloud',
    name: 'The cloud',
    line: 'Renting computers by the second, and describing them in files.',
    tools: 'AWS, zones, security groups, Terraform',
    can: 'You can read a Terraform plan before saying yes, and explain what an availability zone protects you from.',
    parts: ['aws', 'terraform', 'node', 'db', 'lb'],
    lessons: FIVE,
    tries: {
      'spare-zone': ['aws-network'],
      'late-autoscaler': ['kubernetes', 'cloud'],
      'plan-surprise': ['terraform'],
    },
    calls: [],
    check: [
      {
        q: 'AWS has an outage in one zone. What decides whether your shop goes on?',
        of: [
          ['Whether you pay for premium support', 'They are busy as well.'],
          [
            'Whether you have enough machines in the other zones, already running',
            'Yes. New ones are hard to get at that moment: everybody wants them.',
          ],
          ['Whether you have backups', 'Good to have. They do not serve visitors.'],
        ],
        a: 1,
      },
      {
        q: '`terraform plan` says: “1 to add, 0 to change, 1 to destroy”, and it is the database. What does that mean?',
        of: [
          ['It gets a new name', 'Read the word “destroy” again.'],
          ['It will be deleted, and an empty one created', 'Yes. Say no, and find out which line causes it.'],
          ['It moves to another machine, with its data', 'Terraform does not carry data over.'],
        ],
        a: 1,
      },
      {
        q: 'Connecting to the database takes for ever and then fails. No refusal. What do you suspect?',
        of: [
          ['A wrong password', 'Then it would answer, and say so.'],
          ['A security group that drops the packets', 'Yes. Silence is typical of a firewall.'],
          ['The program is not running', 'Then you would be refused at once.'],
        ],
        a: 1,
      },
      {
        q: 'Somebody changed a firewall rule in the AWS console in an emergency. What happens at the next `terraform apply`?',
        of: [
          ['Terraform keeps it', 'It only knows what is in the files.'],
          ['Terraform puts back what the files say', 'Yes. So write the emergency change into the files as well.'],
        ],
        a: 1,
      },
    ],
  },
  {
    id: 'change',
    name: 'Change',
    line: 'Most outages begin with somebody improving something. How to improve things anyway.',
    tools: 'Git, GitHub Actions, Helm, Argo CD, canaries',
    can: 'You can bring a change to production in small steps, and take it back within a minute.',
    parts: ['you', 'git', 'ci', 'registry', 'argo', 'k8s'],
    lessons: SIX,
    tries: {
      undone: ['gitops'],
      'harmless-deploy': ['pipeline', 'cache'],
      'one-in-ten': ['pipeline', 'gitops'],
      'two-owners': ['gitops', 'capacity'],
    },
    calls: [],
    check: [
      {
        q: 'Put them in order: a change you made on your laptop reaches visitors.',
        of: [
          ['Git, tests, image, registry, Argo CD, Kubernetes', 'Yes.'],
          ['Argo CD, Git, Kubernetes, tests, image', 'Argo CD reads Git. It cannot be first.'],
          ['Image, Git, tests, Kubernetes, registry', 'The image is built from what is in Git, after the tests.'],
        ],
        a: 0,
      },
      {
        q: 'All tests are green. What do you know?',
        of: [
          ['That there is no bug', 'If only.'],
          [
            'That none of the mistakes somebody thought of is in there',
            'Yes. For the others you need small steps and good eyes.',
          ],
        ],
        a: 1,
      },
      {
        q: 'You raised a memory limit with `kubectl` last night. This morning it is back to the old value. Who did it?',
        of: [
          ['A colleague', 'Possible. But there is a tireless one.'],
          ['Argo CD: Git still had the old value', 'Yes.'],
          ['Kubernetes gave up', 'Kubernetes does not change what you want.'],
        ],
        a: 1,
      },
      {
        q: 'A canary shows 2% errors, and the old version 0.1%. Traffic is low. What do you do?',
        of: [
          ['Go on, 2% is not much', 'It is twenty times as much.'],
          ['Take it back and look at it calmly', 'Yes. Even if it was chance, you have lost ten minutes.'],
          ['Give it more traffic to be sure', 'Then you make sure at your visitors’ expense.'],
        ],
        a: 1,
      },
    ],
  },
  {
    id: 'seeing',
    name: 'Seeing',
    line: 'How to know what is going on in a system that you cannot see.',
    tools: 'Prometheus, Grafana, percentiles, SLOs',
    can: 'You can choose numbers that tell the truth, and write an alert that only rings when it matters.',
    parts: ['pods', 'prometheus', 'alerts', 'oncall'],
    lessons: SEVEN,
    tries: { 'median-asleep': ['percentiles'], burn: ['slo'], 'which-alarm': ['slo'] },
    calls: [],
    check: [
      {
        q: 'The average is 80 ms, p99 is 6 seconds. Which one do you tell your team?',
        of: [
          ['The average, it is about everybody', 'It describes nobody.'],
          [
            'p99: one visit in a hundred takes 6 seconds or more',
            'Yes. And at 300 visits a second that is three people every second.',
          ],
        ],
        a: 1,
      },
      {
        q: 'Which question can a trace answer, and a metric cannot?',
        of: [
          ['Since when is it slow?', 'That is what a metric is for.'],
          ['In which of the five programs did this request spend its time?', 'Yes.'],
          ['How many visitors are there?', 'That is a metric.'],
        ],
        a: 1,
      },
      {
        q: 'Your goal is 99.9% in 30 days. A bad release costs 20 minutes of complete outage. How bad is that?',
        of: [
          ['The budget is gone', 'You have about 43 minutes in 30 days.'],
          [
            'About half of the budget',
            'Yes. You are still within your promise, and should be careful for the rest of the month.',
          ],
          ['Irrelevant', 'Two more of those, and the promise is broken.'],
        ],
        a: 1,
      },
      {
        q: 'An alert rings every night at three, and nobody ever has to do anything. What now?',
        of: [
          ['Leave it, one day it will be real', 'By then nobody will look any more.'],
          [
            'Delete it, or make it ask about visitors instead',
            'Yes. Every false alarm makes the next real one less likely to be heard.',
          ],
        ],
        a: 1,
      },
    ],
  },
  {
    id: 'on-call',
    name: 'On call',
    line: 'It is broken, and you are the one whose phone rings.',
    tools: 'alerts, rollback, postmortems',
    can: 'You can take a page, find what changed, stop the harm, and write it down so that it does not return.',
    parts: ['alerts', 'oncall', 'git', 'pods'],
    lessons: EIGHT,
    tries: {},
    calls: ['nobody-can-buy', 'very-quiet', 'every-ship', 'will-not-stick', 'not-refused'],
    check: [
      {
        q: 'The page comes. What is your first question?',
        of: [
          ['Who was it?', 'Nobody has ever repaired anything with that.'],
          ['Who is affected, and since when?', 'Yes. It tells you how much of a hurry you are in, and where to look.'],
          ['Which server should I restart?', 'You do not know yet whether that would help.'],
        ],
        a: 1,
      },
      {
        q: 'You have two theories. For one you can take back a change in a minute. For the other you would restart the database. What first?',
        of: [
          ['Take back the change', 'Yes. Start with what is quick and can be undone.'],
          [
            'Restart the database, it is the bigger lever',
            'And the bigger risk. It cannot be undone, and nobody can buy while it starts.',
          ],
          ['Both at once', 'Then you will never know what helped.'],
        ],
        a: 0,
      },
      {
        q: 'Everything has been green again for five minutes. What do you still have to do today?',
        of: [
          ['Nothing', 'Tomorrow you will have forgotten half of it.'],
          [
            'Write down what happened and when, while you still remember',
            'Yes. The thinking can wait until tomorrow. The facts cannot.',
          ],
        ],
        a: 1,
      },
    ],
  },
  {
    id: 'front-door',
    name: 'The front door',
    line: 'Something stands between your visitors and your programs, and it makes decisions.',
    tools: 'NGINX, Traefik, Gateway API, HTTPRoute',
    can: 'You can tell 502, 503 and 504 apart, and know which defaults of a proxy will hurt you.',
    parts: ['visitor', 'lb', 'proxy', 'pods', 'k8s'],
    lessons: NINE,
    page: ['front-door', 'Play with a real front door: NGINX and Traefik side by side'],
    tries: {
      'one-connection': ['front-door'],
      'fifty-two-or-four': ['front-door'],
      'quiet-rescue': ['front-door', 'timeouts'],
      'sixty-seconds': ['front-door', 'timeouts'],
      'fastest-is-broken': ['front-door'],
      'ten-percent-nowhere': ['front-door'],
      'clean-deploy': ['front-door', 'probes'],
    },
    calls: ['half-migrated', 'five-are-fine'],
    check: [
      {
        q: 'Visitors get 504. What happened?',
        of: [
          ['There was no pod', 'That would be 503.'],
          ['A pod was asked and took too long', 'Yes. The proxy lost its patience.'],
          ['The pod gave a broken answer', 'That would be 502.'],
        ],
        a: 1,
      },
      {
        q: 'What carries your visitors’ requests: the HTTPRoute, or NGINX?',
        of: [
          ['The HTTPRoute', 'It is a text that says where they should go.'],
          ['NGINX', 'Yes. It follows the rules that were made from the HTTPRoute.'],
        ],
        a: 1,
      },
      {
        q: 'One of six pods fails every request, very quickly. The proxy prefers the pod with the fewest open requests. What happens?',
        of: [
          ['It avoids the broken one', 'How would it know? All it sees is that this pod is always free.'],
          ['The broken one gets more visitors than the others', 'Yes. Failing is fast, so it always looks free.'],
        ],
        a: 1,
      },
    ],
  },
  {
    id: 'overload',
    name: 'Overload',
    line: 'Failures that feed themselves, and how to break the circle.',
    tools: 'queues, retries, budgets, autoscaling, load shedding',
    can: 'You can explain why a healthy system stays down, and choose what to give up so that the rest survives.',
    parts: ['visitor', 'pods', 'redis', 'db', 'pay'],
    lessons: TEN,
    tries: {
      knee: ['capacity'],
      'slow-or-down': ['timeouts'],
      'bigger-pool': ['capacity', 'database'],
      'three-tries': ['timeouts'],
      'cold-cache': ['cache', 'capacity'],
      outlives: ['timeouts'],
      'first-move': ['incident', 'timeouts'],
    },
    calls: ['provider-says-fixed', 'one-wrong-price', 'more-pods', 'restarting-everything', 'hopping'],
    check: [
      {
        q: 'At 60% load, pages take 50 ms. What do you expect at 95%?',
        of: [
          ['About 80 ms', 'It does not grow in a straight line.'],
          ['Several hundred, and very uneven', 'Yes. Near the end, waiting grows explosively.'],
          ['50 ms, there is still room', 'There is room on average. Visitors do not come on average.'],
        ],
        a: 1,
      },
      {
        q: 'Slow or down: which is worse for the programs that depend on it?',
        of: [
          ['Down', 'Down gives you an answer at once, and your worker is free again.'],
          ['Slow', 'Yes. Every worker is held until the timeout, and soon none is left for anybody else.'],
        ],
        a: 1,
      },
      {
        q: 'The database is overloaded. A colleague wants to add ten more pods of the shop. What do you say?',
        of: [
          ['Good idea', 'Those ten will ask the database as well.'],
          [
            'Please don’t: more pods send more questions to what is already full',
            'Yes. Reduce the load, or make the questions cheaper.',
          ],
        ],
        a: 1,
      },
      {
        q: 'Which of these breaks a retry storm?',
        of: [
          ['Restart everything', 'All those who are waiting come back at once.'],
          [
            'Turn away part of the visitors for a few minutes',
            'Yes. With less work, the rest succeeds, and what succeeds is not repeated.',
          ],
          ['Wait', 'It keeps itself going.'],
        ],
        a: 1,
      },
    ],
  },
  {
    id: 'on-your-own',
    name: 'On your own',
    line: 'No more lessons. Hard incidents, real tools, and your own code.',
    tools: 'everything so far, kind, Claude Code',
    can: 'You can walk up to a system you have never seen, find out how it works, and find out why it does not.',
    parts: [],
    lessons: [],
    tries: { 'spend-it': ['slo', 'pipeline'] },
    calls: ['small-migration', 'a-third-gone', 'where-is-my-ticket'],
    real: [
      [
        'Four labs with real programs',
        'They run on your computer and measure what you have learned here: `node bin/outagemedic.mjs lab`.',
      ],
      [
        'The shop, on a real cluster',
        'The folder `shop/` holds every file from the lessons, finished and tested. Its README takes you from `docker compose up` to a cluster with kind.',
      ],
      [
        'Your own code',
        'In Claude Code, `/in-my-code` looks for the failures from this path in a repository of yours.',
      ],
      [
        'Teach somebody',
        'With `/forge-incident` you build an incident for a colleague. You only really know a thing when you can break it on purpose.',
      ],
    ],
    check: [],
  },
];
STAGES.forEach((s, i) => {
  s.n = i + 1;
});

export const LESSONS = STAGES.flatMap((s) => s.lessons);

// Whoever writes a question likes to put the right answer in the middle. Move
// it, so that nobody learns that instead.
[...LESSONS, ...STAGES]
  .flatMap((x) => x.check)
  .forEach((c, i) => {
    const to = (i * 2 + (i >> 2)) % c.of.length;
    const of = [...c.of];
    [of[c.a], of[to]] = [of[to], of[c.a]];
    c.of = of;
    c.a = to;
  });
export const lesson = (id) => LESSONS.find((l) => l.id === id);
export const stage = (id) => STAGES.find((s) => s.id === id);
export const stageOf = (id) =>
  STAGES.find((s) => s.lessons.some((l) => l.id === id) || id in s.tries || s.calls.includes(id));
/** Which lessons an experiment builds on. */
export const needs = (id) => (stageOf(id)?.tries[id] || []).map(lesson);

/** Everything in order: { kind, id, hash }. */
export const ROUTE = STAGES.flatMap((s) => [
  ...s.lessons.map((l) => ({ kind: 'lesson', id: l.id, hash: `learn-${l.id}`, stage: s })),
  ...(s.check.length ? [{ kind: 'check', id: s.id, hash: `check-${s.id}`, stage: s }] : []),
  ...Object.keys(s.tries).map((id) => ({ kind: 'try', id, hash: id, stage: s })),
  ...s.calls.map((id) => ({ kind: 'call', id, hash: `incident-${id}`, stage: s })),
]);
export const after = (hash) => ROUTE[ROUTE.findIndex((x) => x.hash === hash) + 1] || null;

/** Lessons that existed before the path did. Old links still work. */
export const OLD = { aws: 'cloud', monitoring: 'metrics', sre: 'slo' };

/** A question that comes back later: from a lesson or from a stage. Asked again, it is a different one. */
export function question(key, step = 0) {
  const m = key.match(/^(learn|check)-(.+)$/);
  if (!m) return null;
  const from = m[1] === 'learn' ? lesson(m[2]) : stage(m[2]);
  if (!from?.check.length) return null;
  const c = from.check[step % from.check.length];
  return {
    q: c.q,
    options: c.of.map((x) => x[0]),
    answer: c.a,
    why: (i) => (i === c.a ? c.of[i][1] : `${c.of[i][1]} The better answer: “${c.of[c.a][0]}”.`),
    title: m[1] === 'learn' ? from.name : `${from.name}: the check`,
    hash: key,
  };
}
