// Stages 9 and 10. The front door in depth, and what happens when it gets crowded.

const ok = (t) => ({ t, s: 'ok' });

const wave = (n, f) => Array.from({ length: n }, (_, i) => f(i));

export const NINE = [
  {
    id: 'front-door',
    name: 'The front door',
    title: 'NGINX, Traefik, Gateway API: what is what?',
    problem:
      'Your cluster has four programs, two websites and a new version that only a few visitors should see. Who decides which request goes where?',
    short: 'NGINX and Traefik move the requests. Gateway API is a language for the rules they follow.',
    is: [
      'A **proxy** at the entrance of the cluster. It reads each request, finds the rule that fits, and passes it to the right pods. **NGINX** and **Traefik** are two such programs. They do the work.',
      '**Gateway API** is something else. It is a language for writing down the rules, the same for both. You write an **HTTPRoute**, and a controller translates it for whichever proxy you use.',
    ],
    like: 'NGINX and Traefik are two doormen. Gateway API is the form on which you write who should be let in where. Change the doorman, and you keep the form.',
    words: ['proxy', 'nginx', 'traefik', 'gatewayapi', 'httproute', 'gateway'],
    inside: {
      title: 'From your file to a visitor',
      min: 150,
      at: { you: [0, 0], api: [1, 0], con: [2, 0], v: [0, 1], px: [2, 1], pods: [3, 1] },
      tall: { you: [0, 0], api: [0, 1], con: [0, 2], px: [0, 3], v: [1, 3], pods: [0, 4] },
      wires: ['you>api', 'api>con', 'con>px', 'v>px', 'px>pods'],
      nodes: {
        you: { name: 'You', out: true, lines: ['HTTPRoute', '/ → shop'] },
        api: { name: 'API server', note: 'stores it' },
        con: { name: 'Controller', note: 'watches for routes' },
        v: { name: 'Visitor', out: true },
        px: { name: 'NGINX or Traefik', note: 'no rules yet' },
        pods: { name: 'shop', chips: [ok(''), ok(''), ok('')] },
      },
      steps: [
        { say: 'You write what you want: requests for `/` go to the shop.', go: [['you>api', 'kubectl apply']] },
        {
          say: 'A **controller** sees the new route and translates it into the language of its proxy. For NGINX, that is an `nginx.conf` like the one you have read.',
          go: [
            ['api>con', 'a new route'],
            ['con>px', 'its own language'],
          ],
          set: { px: { lines: ['location / {', '  → shop', '}'], note: '' } },
        },
        {
          say: 'A visitor comes. Only the proxy is involved now.',
          go: [
            ['v>px', 'GET /'],
            ['px>pods', 'to a ready pod'],
          ],
        },
        {
          say: 'The controller crashes.',
          set: { con: { bad: true, note: 'crashed' } },
          ask: {
            q: 'What do visitors notice?',
            of: ['Nothing, for now', 'They get errors at once'],
            a: 0,
            why: 'The proxy has its rules and goes on. But from now on it learns nothing new: no new routes, and depending on the proxy no new pods either. It is quiet, and it is getting out of date. On the front door page you can try this out.',
          },
        },
      ],
    },
    bench: {
      title: 'A route you can read',
      lead: 'The rule of the shop. Change the share for the new version, and mistype a name.',
      file: 'shop/k8s/route.yaml',
      at: { v: [0, 0], g: [1, 0], a: [2, 0], b: [2, 1] },
      tall: { v: [0, 0], g: [0, 1], a: [0, 2], b: [1, 2] },
      wires: ['v>g', 'g>a', 'g>b'],
      rungs: [
        {
          name: 'Some visitors see the new one',
          why: 'The two weights are shares. They have nothing to do with how many pods there are.',
          text: `apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: shop
spec:
  parentRefs:
    - name: front-door
  hostnames: ["shop.example"]
  rules:
    - backendRefs:
        - name: shop
          port: 80
          weight: 90
        - name: ⟦next⟧
          port: 80
          weight: ⟦weight⟧
`,
        },
        {
          name: 'The one in the repository',
          why: 'One version, a path, and a limit on patience.',
          text: `# Needs a Gateway controller that supports \`timeouts\`, such as Traefik 3.8.
# NGINX Gateway Fabric accepts this file and ignores the timeout.
apiVersion: gateway.networking.k8s.io/v1
kind: HTTPRoute
metadata:
  name: shop
spec:
  parentRefs:
    - name: front-door
  hostnames: ["shop.example"]
  rules:
    - matches:
        - path: { type: PathPrefix, value: / }
      timeouts: { request: 5s }
      backendRefs:
        - name: shop
          port: 80
`,
        },
      ],
      knobs: {
        next: { of: ['shop-next', 'shop-nxt'], label: 'Name of the second Service' },
        weight: { of: [10, 0, 30, 90], label: 'Weight of the second Service' },
      },
      notes: [
        ['kind: HTTPRoute', 'A rule: which requests go where.'],
        ['parentRefs', 'At which door does it apply? The Gateway is the door. Often another team looks after it.'],
        ['front-door', 'The name of the Gateway.'],
        ['hostnames', 'Only for visitors who asked for this name.'],
        ['matches', 'Which requests this is about.'],
        ['PathPrefix', 'Everything that begins with `/`, and that is everything.'],
        [
          'timeouts',
          'After five seconds the proxy gives up and says 504. The visitor would have left by then. Not every controller obeys this line: the front door page has a table of who does what.',
        ],
        ['backendRefs', 'And where they go.'],
        ['name: shop', 'To the Service called shop.'],
        ['weight: 90', '90 parts…'],
        ['weight:', '…and so many parts for the other. 90 and 10 make 10%. 90 and 90 make half.'],
        [
          'name: ⟦next',
          'The Service of the new version. Kubernetes accepts this file even if there is no such Service.',
        ],
        ['port: 80', 'The port of the Service, not of the pod.'],
        ['rules:', 'The rules. If several fit, the most specific one wins, not the first.'],
      ],
      state: {},
      acts: [],
      show: (s) => {
        const one = s.rung === 1;
        const share = one ? 0 : Math.round((s.weight / (90 + s.weight)) * 100);
        const typo = !one && s.next === 'shop-nxt' && share > 0;
        return {
          boxes: [
            { id: 'v', name: 'Visitors', out: true, bad: typo, note: typo ? `${share}% get a 500` : 'served' },
            { id: 'g', name: 'Gateway', note: 'follows the route' },
            { id: 'a', name: 'shop', chips: [ok('1.0'), ok('1.0'), ok('1.0')], note: `${100 - share}% of visitors` },
            ...(one
              ? []
              : [
                  {
                    id: 'b',
                    name: s.next,
                    chips: typo || s.next === 'shop-nxt' ? [] : [ok('1.1')],
                    bad: typo,
                    dim: s.next === 'shop-nxt',
                    note: s.next === 'shop-nxt' ? 'there is no such Service' : `${share}%, all on one pod`,
                  },
                ]),
          ],
          go: [['v>g'], ['g>a', `${100 - share}%`], ...(share ? [['g>b', `${share}%`, typo ? 'bad' : null]] : [])],
          count: false,
          say: one
            ? 'Everything goes to one Service, and nobody waits longer than five seconds.'
            : typo
              ? 'The file was accepted, no pod is broken, no log shows an error. And a part of your visitors is sent to nowhere. `kubectl describe httproute` says so: `BackendNotFound`.'
              : share === 0
                ? 'Weight 0: the new version is there, and nobody sees it.'
                : share > 40
                  ? 'Half of the visitors, on one pod. Weights do not look at how much a pod can carry.'
                  : 'A few visitors see the new version. If it does badly, set the weight to 0.',
        };
      },
      goals: [
        ['Hide the new version without removing it.', (s) => s.rung === 0 && s.weight === 0],
        ['Send visitors to nowhere.', (s) => s.rung === 0 && s.next === 'shop-nxt' && s.weight > 0],
      ],
    },
    mix: [
      [
        '502, 503 or 504?',
        'All three come from the proxy. **502**: the pod gave no proper answer. **503**: there was no pod to ask. **504**: the pod took too long.',
      ],
      [
        'Ingress or Gateway API?',
        'Ingress is the older form for the same purpose. It still works and is still widely used. New features only go into Gateway API.',
      ],
    ],
    check: [
      {
        q: 'Visitors get a 503. The pods’ log shows nothing for the last five minutes. What is likely?',
        of: [
          [
            'The proxy has no ready pod to ask',
            'Yes, so the pods never hear of it. Look at the readiness probe, and at the list behind the Service.',
          ],
          ['The pods crash on every request they get', 'Then there would be something in the log, and rather a 502.'],
          [
            'The database is slow, and the pods wait for it',
            'That would show up as slow answers or 504, and the pods would have started a request.',
          ],
        ],
        a: 0,
      },
      {
        q: 'A company moves from NGINX to Traefik. It uses Gateway API. What has to be rewritten?',
        of: [
          [
            'Hardly anything, the routes stay',
            'Yes. Only the controller changes. Special settings of one program are the exception, and behaviour in failures may differ. So test those.',
          ],
          [
            'All rules, each has its own language',
            'Their own files do look different. That is what Gateway API was made to avoid: both read the same routes.',
          ],
          [
            'Nothing at all, both behave the same',
            'The routes stay. What they do when a pod breaks can differ, so test that before you move.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'Somebody asks: “Should we use NGINX or Gateway API?” What is wrong with the question?',
      points: [
        'NGINX is a program that moves requests',
        'Gateway API is a way to write rules',
        'You can use both together',
      ],
      model:
        'They are not alternatives. NGINX is a program that passes requests on. Gateway API is a way of writing down which requests go where. You can write your rules with Gateway API and let NGINX carry them out.',
    },
    more: ['Gateway API, introduction', 'https://gateway-api.sigs.k8s.io/'],
  },
];

export const TEN = [
  {
    id: 'capacity',
    name: 'Capacity',
    title: 'Why does it get slow long before it is full?',
    problem:
      'The servers are at 85%. “We still have 15% left”, says somebody. Pages already take five times as long as usual.',
    short: 'Waiting grows steeply before anything is full, so leave room.',
    is: [
      'Visitors do not come evenly. They come in clumps. While a worker is busy, whoever arrives next has to wait. The busier it is, the less likely it is to be free in the moment you come.',
      'So waiting does not grow in a straight line. From 50% to 60% you notice nothing. From 85% to 95% it triples. This bend in the curve is called **the knee**, and most outages of overloaded systems begin there.',
    ],
    like: 'A supermarket with one till. When it is half empty, you hardly ever wait. When the cashier is busy nine minutes out of ten, there is always a queue, although they have a free minute in every ten.',
    words: ['utilization', 'saturation', 'capacity', 'hpa'],
    fig: {
      state: { busy: 50 },
      acts: [{ slide: 'busy', label: 'How busy it is', min: 10, max: 98, step: 1, say: (v) => `${v}%` }],
      show: (s) => {
        const r = s.busy / 100;
        const line = r / (1 - r);
        return {
          boxes: [
            {
              name: 'The till',
              meter: r,
              note: `free for ${100 - s.busy} minutes out of 100`,
              warn: r > 0.8,
              bad: r > 0.92,
            },
            {
              name: 'At the till, waiting or paying',
              chips: Array.from({ length: Math.min(50, Math.round(line)) }, () => ({
                t: '',
                s: r > 0.92 ? 'crash' : 'start',
              })),
              note: line < 0.5 ? 'hardly anybody' : `${line.toFixed(line < 10 ? 1 : 0)} people`,
            },
            {
              name: 'Waiting and paying',
              spark: { v: wave(60, (i) => Math.min(1, 0.05 / (1 - Math.min(0.98, i / 60)))), at: r },
              note: `takes ${(1 / (1 - r)).toFixed(1)} times as long as paying alone`,
            },
          ],
          say:
            r < 0.6
              ? 'Hardly any waiting. Push it up slowly and watch the curve.'
              : r < 0.82
                ? 'It begins. This is where most teams want to stay: enough to be worth the money, with some air left.'
                : r < 0.93
                  ? 'Every further per cent now costs more than the one before.'
                  : 'There is still time left, on paper. In reality, one school class is enough.',
        };
      },
    },
    bench: {
      title: 'More copies when it gets busy',
      lead: 'Kubernetes can add copies by itself. This file tells it when. The difficult part is not the file: it is that new copies need time, and visitors do not wait.',
      file: 'shop/k8s/safety.yaml',
      at: { l: [0, 0], p: [1, 0], v: [2, 0] },
      rungs: [
        {
          name: 'The autoscaler',
          why: 'It compares how busy the copies are with a target, and calculates how many it needs. The other block protects the copies during maintenance.',
          text: `# When a machine is emptied for maintenance, always leave two copies running.
apiVersion: policy/v1
kind: PodDisruptionBudget
metadata:
  name: shop
spec:
  minAvailable: 2
  selector:
    matchLabels: { app: shop }
---
# More copies when they get busy, fewer when they are not. Needs metrics-server in the cluster.
# From now on this decides how many there are. So delete \`replicas\` from shop.yaml.
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: shop
spec:
  scaleTargetRef: { apiVersion: apps/v1, kind: Deployment, name: shop }
  minReplicas: ⟦min⟧
  maxReplicas: 12
  metrics:
    - type: Resource
      resource:
        name: cpu
        target: { type: Utilization, averageUtilization: ⟦goal⟧ }
`,
        },
      ],
      knobs: {
        min: { of: [3, 2, 6], label: 'Smallest number of copies' },
        goal: { of: [60, 90, 40], label: 'Target for the CPU' },
      },
      notes: [
        [
          'PodDisruptionBudget',
          'A brake for planned work. If somebody empties a machine, Kubernetes removes a copy only when enough others are running.',
        ],
        [
          'minAvailable',
          'Always at least two. This does not protect against a power cut: that asks nobody’s permission.',
        ],
        ['HorizontalPodAutoscaler', 'HPA for short. “Horizontal” means more copies. Vertical would mean larger ones.'],
        ['scaleTargetRef', 'Whose number of copies it may change.'],
        ['minReplicas', 'Never fewer than this. It is what you have ready when the rush begins.'],
        [
          'maxReplicas',
          'Never more. A limit protects your money and your database: twelve copies ask it twelve times as much.',
        ],
        [
          'averageUtilization',
          'The target: this per cent of the CPU that each copy has requested. Copies needed = copies now × busy now ÷ target.',
        ],
        [
          'name: cpu',
          'It looks at the CPU. If your copies wait for a slow database, the CPU is idle, and this rule sees no reason to act.',
        ],
      ],
      state: { x: 1 },
      acts: [{ slide: 'x', label: 'Visitors', min: 1, max: 5, step: 0.5, say: (v) => `${v} times as many as now` }],
      show: (s) => {
        const work = 1.2 * s.x; // in copies working flat out
        const want = Math.max(s.min, Math.min(12, Math.ceil((work / s.goal) * 100)));
        const before = Math.max(s.min, Math.ceil((1.2 / s.goal) * 100));
        const now = work / before;
        const then = work / want;
        return {
          boxes: [
            {
              id: 'l',
              name: 'In the first minutes',
              read: `${before} copies`,
              meter: now,
              bad: now >= 1,
              warn: now > 0.8,
              note:
                now >= 1
                  ? `would need ${Math.round(now * 100)}%: visitors are turned away`
                  : `${Math.round(now * 100)}% busy`,
            },
            {
              id: 'p',
              name: 'After the autoscaler',
              read: `${want} copies`,
              meter: then,
              warn: then > 0.8,
              note: `${Math.round(then * 100)}% busy`,
            },
            {
              id: 'v',
              name: 'On a quiet day',
              chips: Array.from({ length: before }, () => ok('')),
              note: `${before} copies`,
            },
          ],
          say:
            now >= 1
              ? 'It will be fine, in a few minutes. Until then the copies you already have must hold out, and they cannot. Raise the minimum or lower the target, and look at what that costs on a quiet day.'
              : s.goal === 90
                ? 'Cheap, and without any air. One clump of visitors is enough.'
                : now > 0.8
                  ? 'It just holds out until help arrives.'
                  : 'Enough air for the first minutes. That air is what you pay for.',
        };
      },
      goals: [
        [
          'Survive 4 times as many visitors in the first minutes.',
          (s) => s.x >= 4 && (1.2 * s.x) / Math.max(s.min, Math.ceil(120 / s.goal)) < 1,
        ],
        [
          'Pay as little as possible, and fall over at the first rush.',
          (s) => s.goal === 90 && s.x >= 3 && (1.2 * s.x) / Math.max(s.min, Math.ceil(120 / s.goal)) >= 1,
        ],
      ],
    },
    mix: [
      [
        'Bigger machines or more machines?',
        'More machines also help when one of them fails. Bigger ones are simpler, and for databases often the only way.',
      ],
    ],
    check: [
      {
        q: 'Three zones, and one of them may fail. How busy may the machines be on a normal day?',
        of: [
          ['Up to about 60%', 'Yes. If a third is missing, 60% becomes 90%. Tight, and it works.'],
          ['Up to about 90%', 'With a third gone, the rest would need 135%.'],
          ['100%, there are backups', 'Backups hold data. They do not serve visitors.'],
        ],
        a: 0,
      },
      {
        q: 'CPU of the copies: 20%. Visitors wait for ten seconds. Will the autoscaler help?',
        of: [
          [
            'No, it only sees an idle CPU',
            'Yes. The copies are waiting for something else. More of them would even put more load on whatever they are waiting for.',
          ],
          [
            'Yes, it adds copies when pages are slow',
            'It looks at the CPU, and the CPU is bored. Nobody told it about slow pages.',
          ],
          [
            'Yes, but only after a few minutes',
            'It would be late if it reacted at all. At 20% CPU it rather takes copies away.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'Why do you leave a third of your machines nearly idle? Isn’t that a waste?',
      points: [
        'Visitors come in clumps',
        'Waiting grows steeply when it is almost full',
        'It has to be enough when a zone fails',
        'New machines need minutes',
      ],
      model:
        'It is not idle, it is room. When visitors arrive in a clump or a zone fails, the rest has to carry it at once, and new machines need minutes. Near 100% the waiting explodes long before anything is really full.',
    },
  },
  {
    id: 'timeouts',
    name: 'Timeouts and retries',
    title: 'How can a small hiccup become a large outage?',
    problem: 'The database was slow for thirty seconds. It has been healthy again for an hour. The shop is still down.',
    short: 'Retries turn a hiccup into an outage. Wait less long, try again more slowly, and stop when too much fails.',
    is: [
      'When a request fails, it is tempting to try again. Against bad luck that helps. Against overload it is poison: every failed request becomes three, and so the overload feeds itself.',
      'Three habits prevent it. A **timeout**: do not wait for ever. **Backoff** with some randomness: wait longer after each try, and not all at the same time. And a **budget**: if too much is failing, stop trying again.',
    ],
    like: 'A telephone line is busy, so everybody redials at once. Now it is busy because of the redialling. The original reason has long been forgotten.',
    words: ['timeout', 'retry', 'backoff', 'circuitbreaker', 'shed', 'saturation'],
    fig: {
      min: 150,
      at: { b: [0, 0], w: [1, 0], c: [2, 0], d: [3, 0] },
      wires: ['b>w', 'w>c', 'c>d'],
      state: { t: 1, down: false },
      acts: [
        [(s) => (s.down ? 'The database works again' : 'The database refuses everybody'), (s) => ({ down: !s.down })],
        { slide: 't', label: 'Tries at each layer', min: 1, max: 4 },
      ],
      show: (s) => {
        const n = s.down ? s.t : 1;
        return {
          boxes: [
            { id: 'b', name: 'Browser', out: true, note: '1 click' },
            { id: 'w', name: 'web', note: `asked ${n} ${n === 1 ? 'time' : 'times'}` },
            { id: 'c', name: 'catalog', note: `asked ${n ** 2} ${n === 1 ? 'time' : 'times'}` },
            {
              id: 'd',
              name: 'Database',
              note: `asked ${n ** 3} ${n === 1 ? 'time' : 'times'}`,
              bad: s.down,
              chips: Array.from({ length: Math.min(64, n ** 3) }, () => ({ t: '', s: s.down ? 'crash' : 'ok' })),
            },
          ],
          go: [
            ['b>w', `${n}x`],
            ['w>c', `${n ** 2}x`],
            ['c>d', `${n ** 3}x`, s.down ? 'bad' : null],
          ],
          count: false,
          say: !s.down
            ? 'On a good day, the number of tries makes no difference. That is why nobody notices it.'
            : s.t === 1
              ? 'One click, one question, one error. Now let each layer try more often.'
              : `Each team decided on ${s.t} tries, and each had a good reason. Together: ${s.t} × ${s.t} × ${s.t} = **${s.t ** 3}** questions for one click, to a database that is already in trouble.`,
        };
      },
    },
    bench: {
      title: 'Asking another program, properly',
      lead: 'The code with which checkout asks the payment company. Three versions, two kinds of trouble.',
      file: 'ask.mjs',
      at: { c: [0, 0], p: [1, 0], g: [1, 1] },
      tall: { c: [0, 0], p: [0, 1], g: [0, 2] },
      min: 200,
      wires: ['c>p'],
      rungs: [
        {
          name: 'Just ask',
          why: 'One line. It waits until there is an answer. If there is never one, it never comes back.',
          text: `export async function ask(url, body) {
  return fetch(url, { method: 'POST', body });
}
`,
        },
        {
          name: 'Try three times',
          why: 'It gives up after two seconds, and tries again. Good against bad luck. Everybody tries again at the same moment.',
          text: `export async function ask(url, body) {
  for (let i = 1; ; i++) {
    try {
      const answer = await fetch(url, { method: 'POST', body, signal: AbortSignal.timeout(2000) });
      if (answer.status >= 500 || answer.status === 429) throw new Error('HTTP ' + answer.status);
      return answer;
    } catch (error) {
      if (i === 3) throw error;
    }
  }
}
`,
        },
        {
          name: 'With consideration',
          why: 'It waits longer after each try, by a random amount. It has a budget: at most one retry for every ten requests. And it sends a key, so that nobody is charged twice.',
          text: `let budget = 10;

export async function ask(url, body, key) {
  budget = Math.min(10, budget + 0.1);
  for (let i = 1; ; i++) {
    try {
      const headers = { 'idempotency-key': key };
      const answer = await fetch(url, { method: 'POST', body, headers, signal: AbortSignal.timeout(2000) });
      if (answer.status >= 500 || answer.status === 429) throw new Error('HTTP ' + answer.status);
      return answer;
    } catch (error) {
      if (i === 3 || budget < 1) throw error;
      budget -= 1;
      await sleep(Math.random() * 200 * 2 ** i);
    }
  }
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
`,
        },
      ],
      notes: [
        ['let budget', 'Ten retries in reserve. Shared by all requests of this copy.'],
        [
          'budget + 0.1',
          'Each request adds a tenth. So ten requests pay for one retry. In good times the reserve is full.',
        ],
        ['for (let i', 'First try, second try, third try.'],
        [
          'idempotency-key',
          'The same key for every try of this purchase. If the first one did go through, and only the answer got lost, the payment company recognises it and does not charge again.',
        ],
        [
          'AbortSignal',
          'Two seconds, then we give up. While we wait, a worker is standing still that somebody else could use.',
        ],
        ['fetch(url', 'The actual question. Without a timeout, this line may wait for minutes.'],
        [
          'budget < 1',
          'Three tries, or no reserve left: pass the error on. When everything fails, retrying only makes it worse.',
        ],
        ['if (i === 3)', 'After the third failure, pass the error on.'],
        ['budget -= 1', 'A retry costs one.'],
        [
          'Math.random()',
          'Wait up to 0.4 seconds, then up to 0.8. Random, so that a thousand callers do not all come back at the same instant.',
        ],
        [
          'answer.status',
          '`fetch` is content with any answer, also with “503, I cannot” or “429, too many questions”. For us those are failures, so we say so.',
        ],
        [
          'return answer',
          'It worked, or the answer is a clear no, such as “card declined”. Asking again would not change that.',
        ],
        ['const sleep', 'A small helper: do nothing for this long.'],
        ['catch', 'It failed, or it took too long.'],
      ],
      state: { ev: 'none' },
      acts: [
        ['One lost request', () => ({ ev: 'luck' })],
        ['They are overloaded', () => ({ ev: 'load' })],
        ['They are slow: 30 seconds each', () => ({ ev: 'slow' })],
      ],
      show: (s) => {
        const r = s.rung;
        const e = s.ev;
        const calls = { none: 100, luck: r ? 101 : 100, load: [100, 300, 120][r], slow: [100, 300, 120][r] }[e];
        const stuck = e === 'slow' && r === 0;
        return {
          boxes: [
            {
              id: 'c',
              name: 'checkout',
              note: {
                none: '100 purchases',
                luck: r ? 'all 100 succeed' : '99 of 100 succeed',
                load: r === 1 ? 'fails, and keeps asking' : 'fails quickly, says so',
                slow: stuck
                  ? 'every worker is waiting'
                  : r === 1
                    ? 'each buyer waits 6 s, then an error'
                    : 'an error after 2 s, for most',
              }[e],
              bad: stuck || (e === 'load' && r === 1),
              warn: (e === 'luck' && !r) || (e === 'slow' && r > 0) || (e === 'load' && r !== 1),
            },
            {
              id: 'p',
              name: 'Payment company',
              out: true,
              read: `${calls} calls`,
              meter: { none: 0.5, luck: 0.5, load: [1, 1, 1][r], slow: 1 }[e],
              bad: (e === 'load' || e === 'slow') && r === 1,
              warn: (e === 'load' || e === 'slow') && r !== 1,
            },
            {
              id: 'g',
              name: 'When will it recover?',
              note: {
                none: 'nothing is wrong',
                luck: 'nothing is wrong',
                load: r === 1 ? 'not while you do this' : 'as soon as they have caught up',
                slow:
                  r === 1
                    ? 'you are making it slower'
                    : stuck
                      ? 'they may, but you have stopped'
                      : 'as soon as they are faster',
              }[e],
            },
          ],
          go: [['c>p', `${calls} calls`, r === 1 && (e === 'load' || e === 'slow') ? 'bad' : null]],
          say: {
            none: '100 purchases, 100 calls. All three versions look the same today.',
            luck: r
              ? 'The second try went through, and nobody noticed. This is what retries are for.'
              : 'One buyer got an error because of nothing but bad luck.',
            load:
              r === 1
                ? 'They can handle 100 calls, and you send 300. All other customers of theirs do the same. This is how thirty seconds become an hour.'
                : r === 2
                  ? 'The reserve is used up after about twenty retries. From then on there is one retry for every ten requests at most, and they get a chance to recover.'
                  : 'Not a single unnecessary call. Harsh to your buyers, kind to the system.',
            slow: stuck
              ? 'Nobody gives up, so soon all workers are waiting for the payment company, and checkout answers nobody. No error anywhere: just silence.'
              : r === 1
                ? 'Three times two seconds. And three times the work for somebody who is already slow.'
                : 'Two seconds, then a clear answer for the buyer. The workers are free again.',
          }[e],
        };
      },
      goals: [
        ['Stop your own shop because somebody else is slow.', (s) => s.rung === 0 && s.ev === 'slow'],
        ['Turn an overload into a bigger one.', (s) => s.rung === 1 && s.ev === 'load'],
        ['Find the version that survives all three.', (s) => s.rung === 2 && s.ev === 'load'],
      ],
    },
    mix: [
      [
        'Retry or circuit breaker?',
        'A retry says: perhaps it works this time. A circuit breaker says: it has failed often enough, I will not ask for a while. Good systems have both.',
      ],
      ['Which layer should retry?', 'One of them. Usually the one closest to the failure, or the browser. Not all.'],
    ],
    check: [
      {
        q: 'Which of these may you safely try again without a key?',
        of: [
          ['“Show me concert 1041”', 'Yes. Reading twice does no harm.'],
          ['“Charge this card 40 euros”', 'The first one may have gone through, and only the answer got lost.'],
          ['“Send the ticket by email”', 'Then it arrives twice.'],
        ],
        a: 0,
      },
      {
        q: 'An outage goes on although its cause has long been repaired. What usually ends it?',
        of: [
          [
            'Turning some visitors away for a while',
            'Yes. With less load the rest is served, and then you let them back in. The circle has to be broken. It feels wrong in an outage, and it is often the only thing that works.',
          ],
          [
            'Waiting until everybody has been served once',
            'Those who wait try again, so the work never gets less. It keeps itself alive.',
          ],
          ['Adding copies of the shop to share the work', 'More copies ask more often. That feeds it.'],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'How can an outage outlive its cause?',
      points: [
        'Failures lead to retries',
        'Retries are extra load',
        'The extra load causes new failures',
        'It ends when the load is reduced, not when the first cause is gone',
      ],
      model:
        'A short problem makes requests fail. Everybody tries again, so there is more load than before. That load is now too much on its own, so requests go on failing, and everybody goes on trying. The first cause is no longer needed. Only less load ends it.',
    },
    own: {
      needs: 'Node.js, and this repository.',
      cmds: [
        [
          'node bin/wakeful.mjs lab retries',
          'The same with real programs on your computer: with and without a budget.',
        ],
        ['node bin/wakeful.mjs lab knee', 'And the curve from the lesson before this one, measured.'],
      ],
    },
    more: [
      'AWS: timeouts, retries and backoff with jitter',
      'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/',
    ],
  },
];
