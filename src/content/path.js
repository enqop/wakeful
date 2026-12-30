// The way through all of this, from “what is a server?” to being on call.
//
// A stage is a handful of lessons, then the experiments and incidents that need
// them. Every experiment and incident belongs to exactly one stage; the tests
// check that.

import { byId } from './experiments.js';
import { shuffle } from './shuffle.js';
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
          ['No program is listening there', 'Yes. The computer was reached. Somebody answered, and the answer was no.'],
          ['The name of the shop could not be found', 'Then it would say so, and there would be no connection at all.'],
          ['The computer is switched off or unplugged', 'Then nobody would answer, and you would wait.'],
        ],
        a: 0,
      },
      {
        q: 'The shop answers 500. Where do you look first?',
        of: [
          [
            'In what the shop’s program wrote down',
            'Yes, its log. A 500 means: I tried, and something went wrong in me.',
          ],
          [
            'In the visitor’s browser, which asked wrongly',
            '4xx means that the request was wrong. 5xx is the server’s own fault.',
          ],
          [
            'In DNS, which may have sent them elsewhere',
            'Somebody answered with a 500, so the request arrived. DNS did its work.',
          ],
        ],
        a: 0,
      },
      {
        q: 'You restart the shop’s computer. What is still there afterwards?',
        of: [
          ['What was written to the disk', 'Yes, such as the database. Memory forgets, disks remember.'],
          [
            'Everything, it only pauses for a moment',
            'What was only in memory is gone, such as carts that were never saved.',
          ],
          ['Nothing, everything has to be installed again', 'Disks keep what they have, also without power.'],
        ],
        a: 0,
      },
      {
        q: 'Two people buy the last ticket at the same moment. Who makes sure that only one of them gets it?',
        of: [
          ['The database', 'Yes. It lets the two changes happen one after the other.'],
          ['The load balancer', 'It hands out requests. It does not know what is in them.'],
          ['The browser that was first', 'The two browsers know nothing of each other.'],
        ],
        a: 0,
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
          [
            'A container is a running copy of an image',
            'Yes. The image is the packed program, and one image can become a hundred containers.',
          ],
          [
            'An image is a container that has been stopped',
            'A stopped container still has its own changes. An image never changes, whoever starts it.',
          ],
          [
            'An image holds the data, a container holds the program',
            'The program is in the image. Data that must stay belongs in neither of them, but in a volume.',
          ],
        ],
        a: 0,
      },
      {
        q: 'You change something inside a running container and then replace it. Where is your change?',
        of: [
          ['Gone', 'Yes. So change the Dockerfile and build a new image, or keep data in a volume.'],
          ['In the new container', 'It starts from the image, and the image has not changed.'],
          ['In the registry', 'Only images that somebody pushed are there.'],
        ],
        a: 0,
      },
      {
        q: 'A container ended with code 137. What is the most likely story?',
        of: [
          [
            'It wanted more memory than its limit',
            'Yes, and Linux killed it. 137 is 128 + 9, and 9 is the signal that ends a program at once.',
          ],
          ['It finished its work and ended normally', 'That would be 0.'],
          [
            'It could not reach the network and gave up',
            'Then it would say so in its log and end with a code of its own, often 1.',
          ],
        ],
        a: 0,
      },
      {
        q: 'A container is slow. CPU use looks low, at 40%. Could the CPU still be the reason?',
        of: [
          [
            'Yes, it can still be stopped again and again',
            'Yes. It may use up its share early in each tenth of a second, and then it has to stand still. Look for throttling.',
          ],
          [
            'No, there is more than half of the CPU left',
            'The average over a minute hides the short moments when it is stopped.',
          ],
          [
            'No, then its log would show a warning',
            'Throttling leaves nothing in the program’s log. The program does not know that it was stopped.',
          ],
        ],
        a: 0,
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
          ['A new one appears', 'Yes. The Deployment still says how many you want, and Kubernetes makes it so.'],
          [
            'One fewer is running from now on',
            'You did not say “I want one fewer”. For that you would change `replicas`.',
          ],
          ['The other pods restart as well', 'They do not notice.'],
        ],
        a: 0,
      },
      {
        q: 'A pod is running, but its readiness probe fails. What does Kubernetes do?',
        of: [
          ['It sends it no visitors', 'Yes, and it waits. Not ready means: leave me alone for now.'],
          ['It restarts it until the probe succeeds', 'That is what a failing liveness probe leads to.'],
          [
            'It deletes it and starts a new one elsewhere',
            'It leaves the pod where it is. The pod may be ready again in a second.',
          ],
        ],
        a: 0,
      },
      {
        q: 'Three copies, all on the same machine. The machine loses power. What do visitors get?',
        of: [
          [
            'Nothing, for some minutes',
            'Yes. Kubernetes waits before it believes that a machine is gone, and only then starts new copies somewhere else.',
          ],
          ['Pages from the copies that are left', 'None is left. All three stood on that machine.'],
          ['Slow pages, until it has been repaired', 'There is nobody to give even a slow one.'],
        ],
        a: 0,
      },
      {
        q: 'Why should a liveness probe not ask whether the database works?',
        of: [
          ['A sick database would get all shops restarted', 'Yes, and a restart does not heal a database.'],
          [
            'The probe would slow the database down too much',
            'A small question every few seconds is nothing for it. Think about what Kubernetes does when the answer is no.',
          ],
          [
            'The shop may not be allowed to ask the database',
            'It asks it all day. Think about what Kubernetes does when the answer is no.',
          ],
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
          [
            'Perhaps. It may be something it depends on',
            'Yes. Follow the request further. The one that complains is often the victim.',
          ],
          [
            'Yes. The errors are in checkout, so it is broken',
            'It says that it cannot do its work. It does not say why.',
          ],
          [
            'No. The one that shows errors is always the victim',
            'Often, not always. Sometimes the bug really is there, so you have to look.',
          ],
        ],
        a: 0,
      },
      {
        q: 'The cache is emptied by accident. What do you expect?',
        of: [
          [
            'Much more work for the database',
            'Yes, many times the usual. And if it cannot carry that, everything fails.',
          ],
          ['Lost orders, until they are restored', 'The cache only holds copies. The orders are in the database.'],
          [
            'Slightly slower pages, and nothing else',
            'For a few pages, yes. But now all visitors ask the database at once.',
          ],
        ],
        a: 0,
      },
      {
        q: 'What belongs in a queue?',
        of: [
          ['An email that nobody is waiting for', 'Yes. It may take a minute, and it is still in time.'],
          ['The question whether a seat is still free', 'The visitor is waiting for that answer.'],
          [
            'Everything, because a queue makes things faster',
            'It does not make anything faster. It lets you do it later.',
          ],
        ],
        a: 0,
      },
      {
        q: 'Four programs must all work for one page. Each works 99.9% of the time. And the page?',
        of: [
          ['About 99.6%', 'Yes. The failures add up.'],
          ['About 99.9%', 'Any of the four can spoil it.'],
          ['About 99.99%', 'More parts, more that can fail.'],
        ],
        a: 0,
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
          [
            'Enough machines running in other zones',
            'Yes, already running. New ones are hard to get at that moment: everybody wants them.',
          ],
          [
            'A contract with support around the clock',
            'They are busy with everybody else, and they cannot move your shop.',
          ],
          ['A backup from last night in another zone', 'Good to have. It does not serve visitors.'],
        ],
        a: 0,
      },
      {
        q: '`terraform plan` says: “1 to add, 0 to change, 1 to destroy”, and it is the database. What does that mean?',
        of: [
          ['It is deleted, and an empty one is made', 'Yes. Say no, and find out which line causes it.'],
          ['It moves to another machine, with its data', 'Terraform does not carry data over.'],
          ['It gets a new name, and everything else stays', 'Read the word “destroy” again.'],
        ],
        a: 0,
      },
      {
        q: 'Connecting to the database takes for ever and then fails. No refusal. What do you suspect?',
        of: [
          ['A security group that drops the packets', 'Yes. Silence is typical of a firewall.'],
          ['A wrong password in the shop’s settings', 'Then it would answer, and say so.'],
          ['A database program that has stopped', 'The machine would still be there, and it would refuse you at once.'],
        ],
        a: 0,
      },
      {
        q: 'Somebody changed a firewall rule in the AWS console in an emergency. What happens at the next `terraform apply`?',
        of: [
          ['It puts back what the files say', 'Yes. So write the emergency change into the files as well.'],
          [
            'It keeps the change and adds it to the files',
            'It never writes your files. It compares them with what is there, and the files win.',
          ],
          [
            'It stops, because somebody else changed something',
            'It does not stop for that. It shows the difference in the plan and offers to undo it.',
          ],
        ],
        a: 0,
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
          ['Git, tests, image, registry, Argo CD, Kubernetes', 'Yes. Each step uses what the one before has made.'],
          ['Argo CD, Git, Kubernetes, tests, image, registry', 'Argo CD reads Git. It cannot be first.'],
          [
            'Image, Git, tests, Kubernetes, Argo CD, registry',
            'The image is built from what is in Git, after the tests.',
          ],
        ],
        a: 0,
      },
      {
        q: 'All tests are green. What do you know?',
        of: [
          ['None of the mistakes we thought of is in there', 'Yes. For the others you need small steps and good eyes.'],
          [
            'The new version has no bugs that visitors could see',
            'Tests find what somebody thought of. Visitors find the rest.',
          ],
          ['The new version is at least as fast as the old one', 'Only if a test measures that, and most do not.'],
        ],
        a: 0,
      },
      {
        q: 'You raised a memory limit with `kubectl` last night. This morning it is back to the old value. Who did it?',
        of: [
          ['Argo CD', 'Yes. Git still had the old value, and Argo CD makes the cluster match Git.'],
          ['A colleague', 'Possible. But there is a tireless one who does it every time.'],
          ['Kubernetes', 'Kubernetes does not change what you want.'],
        ],
        a: 0,
      },
      {
        q: 'A canary shows 2% errors, and the old version 0.1%. Traffic is low. What do you do?',
        of: [
          ['Take it back and look at it calmly', 'Yes. Even if it was chance, you have lost ten minutes.'],
          [
            'Go on, because 2% is still a small number',
            'It is twenty times as much as before. With everybody on it, that is one visitor in fifty.',
          ],
          ['Give it more traffic, to be sure about the numbers', 'Then you make sure at your visitors’ expense.'],
        ],
        a: 0,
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
          [
            'p99, because it shows who is waiting',
            'Yes. One visit in a hundred takes 6 seconds or more. At 300 visits a second that is three people every second.',
          ],
          [
            'The average, because it is about everybody',
            'It describes nobody: most visits are faster, and some are far slower.',
          ],
          [
            'Neither, because the two contradict each other',
            'They do not. A few very slow visits hardly move an average.',
          ],
        ],
        a: 0,
      },
      {
        q: 'Which question can a trace answer, and a metric cannot?',
        of: [
          ['Where did this request spend its time?', 'Yes. A trace follows one request through all the programs.'],
          ['Since when are the pages slower than usual?', 'That is what a metric is for: a line over time.'],
          ['How many visitors were there in the last hour?', 'That is a count, so a metric.'],
        ],
        a: 0,
      },
      {
        q: 'Your goal is 99.9% in 30 days. A bad release costs 20 minutes of complete outage. How bad is that?',
        of: [
          [
            'About half of the budget is gone',
            'Yes. You have about 43 minutes in 30 days. You are still within your promise, and should be careful for the rest of the month.',
          ],
          ['The whole budget is gone, and more', 'You have about 43 minutes in 30 days.'],
          ['It hardly counts, 20 minutes is nothing', 'Two more of those, and the promise is broken.'],
        ],
        a: 0,
      },
      {
        q: 'An alert rings every night at three, and nobody ever has to do anything. What now?',
        of: [
          [
            'Delete it, or make it ask about visitors',
            'Yes. Every false alarm makes the next real one less likely to be heard.',
          ],
          ['Leave it, because one night it may be real', 'By then nobody will look any more.'],
          ['Send it to more people, so that somebody looks', 'Then more people learn to ignore it.'],
        ],
        a: 0,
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
          ['Who is affected, and since when?', 'Yes. It tells you how much of a hurry you are in, and where to look.'],
          [
            'Who changed something today, and why?',
            'What changed is a good second question. First find out what is wrong, and for whom.',
          ],
          ['Which of the servers should I restart?', 'You do not know yet whether that would help.'],
        ],
        a: 0,
      },
      {
        q: 'You have two theories. For one you can take back a change in a minute. For the other you would restart the database. What first?',
        of: [
          ['Take back the change', 'Yes. Start with what is quick and can be undone.'],
          ['Restart the database', 'It is the bigger risk. It cannot be undone, and nobody can buy while it starts.'],
          ['Both at the same time', 'Then you will never know what helped.'],
        ],
        a: 0,
      },
      {
        q: 'Everything has been green again for five minutes. What do you still have to do today?',
        of: [
          [
            'Write down what happened, and when',
            'Yes, while you still remember. The thinking can wait until tomorrow. The facts cannot.',
          ],
          [
            'Nothing, a green board means it is over',
            'It is over. But tomorrow you will have forgotten half of it, and the next person learns nothing.',
          ],
          [
            'Find the person who made the change',
            'Their name does not prevent anything. What made the mistake possible does.',
          ],
        ],
        a: 0,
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
          ['A pod was asked and took too long', 'Yes. The proxy lost its patience.'],
          ['There was no pod that could be asked', 'That would be 503.'],
          ['A pod gave an answer that made no sense', 'That would be 502.'],
        ],
        a: 0,
      },
      {
        q: 'What carries your visitors’ requests: the HTTPRoute, or NGINX?',
        of: [
          ['NGINX', 'Yes. It follows the rules that were made from the HTTPRoute.'],
          ['The HTTPRoute', 'It is a text that says where requests should go. A text carries nothing.'],
          [
            'Both, one after the other',
            'Only one of them is a program. The other is a text that says where requests should go.',
          ],
        ],
        a: 0,
      },
      {
        q: 'One of six pods fails every request, very quickly. The proxy prefers the pod with the fewest open requests. What happens?',
        of: [
          ['It gets more visitors than the others', 'Yes. Failing is fast, so it always looks free.'],
          [
            'It gets fewer visitors, because it fails',
            'How would the proxy know? All it sees is that this pod is always free.',
          ],
          [
            'It gets a sixth, like all the others',
            'It would if they took turns. Here the one that is free is asked first, and this one is always free.',
          ],
        ],
        a: 0,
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
          ['Several hundred, and uneven', 'Yes. Near the end, waiting grows explosively.'],
          ['About 80 ms, in proportion', 'It does not grow in a straight line.'],
          ['50 ms, there is still room', 'There is room on average. Visitors do not come on average.'],
        ],
        a: 0,
      },
      {
        q: 'Slow or down: which is worse for the programs that depend on it?',
        of: [
          ['Slow', 'Yes. Every worker is held until the timeout, and soon none is left for anybody else.'],
          ['Down', 'Down gives you an answer at once, and your worker is free again.'],
          ['Both are equally bad', 'Down gives an answer at once. Slow holds every worker until the timeout.'],
        ],
        a: 0,
      },
      {
        q: 'The database is overloaded. A colleague wants to add ten more pods of the shop. What do you say?',
        of: [
          ['“Please don’t, they will ask it even more”', 'Yes. Reduce the load, or make the questions cheaper.'],
          [
            '“Good idea, then each pod has less to do”',
            'Each pod has less to do, and the database has more. It is the one that is full.',
          ],
          [
            '“Good idea, but add them one by one”',
            'That only makes it worse more slowly. Each of them asks the full database.',
          ],
        ],
        a: 0,
      },
      {
        q: 'Which of these breaks a retry storm?',
        of: [
          [
            'Turn some visitors away for minutes',
            'Yes. With less work, the rest succeeds, and what succeeds is not repeated.',
          ],
          ['Restart all the programs at once', 'All those who are waiting come back at once.'],
          ['Wait until the storm has passed', 'It keeps itself going.'],
        ],
        a: 0,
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
        'They run on your computer and measure what you have learned here: `node bin/wakeful.mjs lab`.',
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

shuffle([...LESSONS, ...STAGES].flatMap((x) => x.check));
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

/**
 * A question that comes back later: `learn-pod/1` is the second one of that lesson, `leak` the one of that
 * experiment. If the key does not say which one, `step` picks it.
 */
export function question(key, step = 0) {
  const e = byId(key);
  const m = key.match(/^(learn|check)-([^/]+)(?:\/(\d+))?$/);
  const from = e || (m?.[1] === 'learn' ? lesson(m[2]) : m ? stage(m[2]) : null);
  const list = e ? [e.quiz] : from?.check;
  if (!list?.length) return null;
  const c = list[Number(m?.[3] ?? step) % list.length];
  return {
    q: c.q,
    options: c.of.map((x) => x[0]),
    answer: c.a,
    why: (i) => (i === c.a ? c.of[i][1] : `${c.of[i][1]} The better answer: “${c.of[c.a][0]}”.`),
    title: e ? e.title : m[1] === 'learn' ? from.name : `${from.name}: the check`,
    hash: key.split('/')[0],
  };
}
