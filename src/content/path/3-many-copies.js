// Stage 3. Many copies: a load balancer in front, and Kubernetes to look after them.

const ok = (t) => ({ t, s: 'ok' });
const down = (t) => ({ t, s: 'crash' });
const wait = (t) => ({ t, s: 'start' });

/** Copies of the shop on the machines that are still on. */
export const spread = (machines, copies) => {
  const on = machines.filter(Boolean).length;
  let left = on ? copies : 0;
  let seats = on;
  return machines.map((up) => {
    if (!up) return 0;
    const n = Math.ceil(left / seats--);
    left -= n;
    return n;
  });
};

export const THREE = [
  {
    id: 'copies',
    name: 'Load balancer',
    title: 'How do several copies share the work?',
    problem:
      'One copy of the shop is one accident away from being closed. So you start three. Now a visitor types one address. Which copy answers?',
    short: 'A load balancer shares the requests between the copies, and leaves out the ones that do not answer.',
    is: [
      'A **load balancer** stands in front. Visitors know only its address. It hands each request to one of the copies.',
      'Its second job is the more important one. It keeps asking every copy “are you well?”, and stops using those that do not answer. That is a **health check**.',
    ],
    like: 'Like the person at the entrance of a restaurant who sends each guest to a waiter. If a waiter has fainted, no guest should be sent there. How quickly that is noticed depends on how often somebody looks.',
    words: ['loadbalancer', 'healthcheck', 'proxy', 'nginx'],
    fig: {
      at: { v: [0, 0], lb: [1, 0], c: [2, 0] },
      wires: ['v>lb', 'lb>c'],
      state: { up: [true, true, true], check: true },
      acts: [
        [
          (s) => (s.up.every(Boolean) ? 'Crash one copy' : 'Repair the copies'),
          (s) => ({ up: s.up.every(Boolean) ? [true, false, true] : [true, true, true] }),
        ],
        [(s) => (s.check ? 'Switch health checks off' : 'Switch health checks on'), (s) => ({ check: !s.check })],
      ],
      show: (s) => {
        const hurt = !s.check && s.up.includes(false);
        return {
          boxes: [
            {
              id: 'v',
              name: 'Visitors',
              out: true,
              bad: hurt,
              note: hurt ? 'one in three gets an error' : 'all served',
            },
            {
              id: 'lb',
              name: 'Load balancer',
              warn: hurt,
              note: s.check ? 'asks each copy if it is well' : 'gives to everyone in turn',
            },
            {
              id: 'c',
              name: 'The copies',
              chips: s.up.map((u, i) => (u ? ok(`shop ${i + 1}`) : down(`shop ${i + 1}`))),
              note: s.up.includes(false) ? 'two of three work' : 'all well',
            },
          ],
          go: [
            ['v>lb', 'one address'],
            ['lb>c', 'shared out', hurt ? 'bad' : null],
          ],
          count: false,
          say: hurt
            ? 'It still sends every third visitor to a copy that is dead.'
            : s.up.includes(false)
              ? 'A copy is dead and no visitor notices. The load balancer walks around it.'
              : 'Everyone uses one address, and the work is shared.',
        };
      },
    },
    bench: {
      title: 'A load balancer you can read',
      lead: 'NGINX is a program that can do this job. This is its file. Two things can happen to a copy: its program stops, or its machine loses power. They look alike, and they are not.',
      file: 'shop/nginx/nginx.conf',
      at: { v: [0, 0], n: [1, 0], c: [2, 0] },
      wires: ['v>n', 'n>c'],
      rungs: [
        {
          name: 'One behind it',
          why: 'NGINX passes everything on to a single shop. Already useful, because visitors no longer talk to your program directly.',
          text: `events {}

http {
  server {
    listen 80;

    location / {
      proxy_pass http://shop-1:8080;
    }
  }
}
`,
        },
        {
          name: 'Three behind it',
          why: 'A group of copies with one name. NGINX takes turns. If one refuses, it tries the next one without telling the visitor.',
          text: `events {}

http {
  upstream shop {
    server shop-1:8080;
    server shop-2:8080;
    server shop-3:8080;
  }

  server {
    listen 80;

    location / {
      proxy_pass http://shop;
    }
  }
}
`,
        },
        {
          name: 'With patience you chose',
          why: 'NGINX waits up to 60 seconds for an answer unless you say otherwise. No visitor does. The new lines say how long is long enough, and what to do then.',
          text: `events {}

http {
  upstream shop {
    server shop-1:8080 max_fails=1 fail_timeout=10s;
    server shop-2:8080 max_fails=1 fail_timeout=10s;
    server shop-3:8080 max_fails=1 fail_timeout=10s;
  }

  server {
    listen 80;

    location / {
      proxy_pass http://shop;
      proxy_connect_timeout 1s;
      proxy_read_timeout 5s;
      proxy_next_upstream error timeout;
      proxy_next_upstream_tries 2;
    }
  }
}
`,
        },
      ],
      notes: [
        ['events', 'NGINX insists on this block, even when it is empty.'],
        ['http {', 'Everything inside is about web traffic.'],
        ['upstream', 'A group of copies, with a name. “Upstream” means: whoever is behind NGINX.'],
        ['max_fails', 'One failure, and this copy gets nobody for the next ten seconds. Then it may try again.'],
        ['server shop-', 'One copy: its name and its port.'],
        ['server {', 'One website that NGINX answers for.'],
        ['listen', 'The door that visitors knock on.'],
        ['location /', 'Which addresses this is about. `/` means all of them.'],
        ['proxy_pass', 'Pass the request on, and send the answer back.'],
        [
          'connect_timeout',
          'One second to open a connection. A healthy copy needs a thousandth of that. Without this line: 60 seconds.',
        ],
        ['read_timeout', 'Five seconds to wait for more of the answer.'],
        [
          'next_upstream error',
          'If it fails or takes too long, ask another copy. NGINX does not repeat a purchase (a POST) that has already been sent, because the first one may have gone through.',
        ],
        ['upstream_tries', 'Two tries, not more. Otherwise every problem becomes many times the traffic.'],
      ],
      state: { kind: 'ok' },
      acts: [
        ['Stop the program of copy 2', () => ({ kind: 'crash' })],
        ['Cut the power of copy 2', () => ({ kind: 'power' })],
        ['Repair it', () => ({ kind: 'ok' })],
      ],
      show: (s) => {
        const n = s.rung ? 3 : 1;
        const sick = s.kind !== 'ok';
        const bad = sick && (!s.rung || (s.kind === 'power' && s.rung === 1));
        const slow = sick && s.kind === 'power' && s.rung === 2;
        return {
          boxes: [
            {
              id: 'v',
              name: 'Visitors',
              out: true,
              bad,
              note: !sick
                ? 'served'
                : !s.rung
                  ? 'all get an error'
                  : bad
                    ? 'one in three waits for 60 s'
                    : slow
                      ? 'served; a few wait one second'
                      : 'served, and notice nothing',
            },
            {
              id: 'n',
              name: 'NGINX',
              read: 'port 80',
              warn: sick && !bad,
              note: !sick
                ? 'takes turns'
                : !s.rung
                  ? 'has nobody else to ask'
                  : s.kind === 'crash'
                    ? 'refused at once, asks the next one'
                    : slow
                      ? 'gives up after 1 s, asks the next one'
                      : 'waits, and waits',
            },
            {
              id: 'c',
              name: n > 1 ? 'Copies' : 'One copy',
              chips: Array.from({ length: n }, (_, i) =>
                (n === 1 || i === 1) && sick ? down(`shop-${i + 1}`) : ok(`shop-${i + 1}`),
              ),
              note: s.kind === 'crash' ? 'the machine says: refused' : s.kind === 'power' ? 'nobody says anything' : '',
            },
          ],
          go: [
            ['v>n', 'GET /'],
            ['n>c', sick ? (s.kind === 'crash' ? 'refused' : 'silence') : 'in turn', bad ? 'bad' : null],
          ],
          count: false,
          say: !sick
            ? 'All is well. Break copy 2 in both ways, in each version of the file.'
            : !s.rung
              ? 'One copy, so there is nowhere to go.'
              : s.kind === 'crash'
                ? 'A stopped program is easy: the machine refuses at once, and NGINX moves on.'
                : slow
                  ? 'Silence is the hard case. Now NGINX gives up after one second, and leaves that copy alone for ten.'
                  : 'Nobody refuses. NGINX is waiting for an answer that will never come, and so is every third visitor.',
        };
      },
      goals: [
        [
          'Find a version where a stopped program does no harm, but a power cut does.',
          (s) => s.rung === 1 && s.kind === 'power',
        ],
        ['Survive the power cut too.', (s) => s.rung === 2 && s.kind === 'power'],
      ],
    },
    mix: [
      [
        'Does it make the shop faster?',
        'Not a single request. It lets more requests happen at the same time, and it hides broken copies.',
      ],
    ],
    check: [
      {
        q: 'You have three copies behind a load balancer. The load balancer itself breaks. What happens?',
        of: [
          [
            'The shop is closed',
            'Yes, although all three copies are healthy. You moved the single point of failure. So load balancers come in pairs, or you rent one that somebody else keeps running.',
          ],
          [
            'Visitors reach the three copies directly',
            'They know only the address of the load balancer. Nobody ever gave them the others.',
          ],
          [
            'One of the copies takes over its work',
            'The copies do not know that it exists, so they cannot replace it.',
          ],
        ],
        a: 0,
      },
      {
        q: 'A health check asks each copy every 30 seconds, and three wrong answers mean “dead”. A copy dies. For how long can visitors be sent there?',
        of: [
          [
            'Up to about 90 seconds',
            'Yes. Three questions, 30 seconds apart. Looking more often finds it sooner, and also reacts to every small hiccup.',
          ],
          [
            'Not at all, the balancer sees it die',
            'Nobody tells the balancer. Until the third wrong answer it believes that the copy is fine.',
          ],
          ['Until somebody repairs the copy', 'Finding out without a person is what health checks are for.'],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'What are the two jobs of a load balancer, and which one would you miss first?',
      points: [
        'Share requests between copies',
        'Notice broken copies and avoid them',
        'The second is what makes a failure invisible',
      ],
      model:
        'It spreads requests over several copies, and it stops sending people to copies that are broken. On a quiet day the first job hardly matters. On a bad day the second decides whether anybody notices.',
    },
    own: {
      needs: 'Docker, and this repository.',
      cmds: [
        [
          'cd labs/front-door && docker compose up -d',
          'Four small programs, with real NGINX and real Traefik in front.',
        ],
        ['for i in 1 2 3 4; do curl -s localhost:9180; done', 'A different one answers each time.'],
        ['docker compose stop pod-2, then ask again', 'Three are left, and no error.'],
        ['docker compose down', 'Clean up.'],
      ],
    },
  },
  {
    id: 'kubernetes',
    name: 'Kubernetes',
    title: 'What is Kubernetes?',
    problem:
      'You run six containers on three computers. At three in the morning one of them crashes, and somebody has to start it again. On Friday a whole computer dies.',
    short: 'You say what you want. Kubernetes keeps comparing that with what is running, and repairs the difference.',
    is: [
      '**Kubernetes** looks after containers on many computers. You do not tell it what to do. You tell it what you want: “six copies of the shop”. It compares that with what is running, all day and all night, and repairs the difference.',
      'This one idea, **desired state**, returns in Terraform and in Argo CD. If you understand it here, you have understood half of modern infrastructure.',
    ],
    like: 'Like a thermostat. You set 21 degrees, not “heat for ten minutes”. It measures, compares and acts, for ever. Open a window, and it works against you.',
    words: ['cluster', 'node', 'pod', 'deployment', 'replicas', 'manifest', 'yaml', 'kubectl', 'desired'],
    fig: {
      state: { kube: false, copies: 6, machines: [true, true, true] },
      groups: [],
      acts: [
        [
          (s) => (s.kube ? 'Take Kubernetes away' : 'Add Kubernetes'),
          (s) => ({ kube: !s.kube, copies: 6, machines: [true, true, true] }),
        ],
        [
          'Crash one copy',
          (s) => ({ copies: Math.max(0, s.copies - 1) }),
          (s) => (s.kube && s.machines.includes(true) ? { copies: 6 } : {}),
        ],
        [
          'Switch a computer off',
          (s) => {
            const i = s.machines.indexOf(true);
            const lost = i < 0 ? 0 : spread(s.machines, s.copies)[i];
            return { machines: s.machines.map((m, j) => m && j !== i), copies: s.copies - lost };
          },
          (s) => (s.kube && s.machines.includes(true) ? { copies: 6 } : {}),
        ],
      ],
      show: (s) => {
        const n = spread(s.machines, s.copies);
        return {
          boxes: s.machines.map((up, i) => ({
            name: `Computer ${i + 1}`,
            bad: !up,
            chips: Array.from({ length: n[i] }, () => ok('shop')),
            note: up ? `${n[i]} running` : 'off',
          })),
          say: !s.machines.includes(true)
            ? 'Every computer is off. Kubernetes moves work around, but it needs somewhere to put it.'
            : s.copies === 6
              ? s.kube
                ? 'You asked for six, and six are running. Break something and count again.'
                : 'Six copies, started by hand. Crash one and see who repairs it.'
              : s.kube
                ? `${s.copies} are running and you asked for six. Kubernetes has noticed…`
                : `${s.copies} are left, and nobody repairs them. That would be you, at three in the morning.`,
        };
      },
    },
    bench: {
      title: 'What you write down',
      lead: 'This file is an order, not a program. Change what you want and press “apply”. Then try to disagree with it.',
      file: 'deployment.yaml',
      at: { me: [0, 0], k: [1, 0], run: [2, 0] },
      wires: ['me>k', 'k>run'],
      rungs: [
        {
          name: 'A Deployment',
          why: 'The shortest useful one. The values with a frame can be changed.',
          text: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop
spec:
  replicas: ⟦replicas⟧
  selector:
    matchLabels: { app: shop }
  template:
    metadata:
      labels: { app: shop }
    spec:
      containers:
        - name: shop
          image: shop:⟦version⟧
          ports:
            - containerPort: 8080
`,
        },
      ],
      knobs: {
        replicas: { of: [1, 3, 6, 0], v: 3, label: 'How many copies' },
        version: { of: ['1.0.0', '1.1.0', '1.1.o'], label: 'Version of the image' },
      },
      notes: [
        ['apiVersion', 'Which edition of the form this is. You copy it from the documentation.'],
        [
          'kind:',
          'What kind of thing you want. A Deployment means: keep this many copies running, and replace them carefully when something changes.',
        ],
        ['name: shop', 'What you call it. You will use this name in commands.'],
        ['spec:', '“Specification”. From here on: what you want.'],
        ['replicas', 'How many copies. This is the number Kubernetes compares with reality, over and over.'],
        ['selector', 'How it recognises its own pods: by their label, not by their name.'],
        ['template', 'What each copy looks like. A stamp, not a pod.'],
        ['labels:', 'The sticker that every copy gets. It has to match the selector above.'],
        ['containers:', 'What runs in each pod. Usually one container.'],
        ['image:', 'Which package, and which version of it.'],
        ['containerPort', 'The port the program listens at. It is a note for the reader.'],
      ],
      state: { want: 3, runs: 3, ver: '1.0.0', now: '1.0.0', note: '' },
      touched: () => ({ note: 'edited' }),
      acts: [
        [
          'kubectl apply',
          (s) => ({ want: s.replicas, ver: s.version, note: 'applied' }),
          (s) =>
            s.ver === '1.1.o'
              ? { runs: Math.min(s.runs || 0, Math.max(s.want, 0)), note: 'stuck' }
              : { runs: s.want, now: s.ver, note: 'done' },
        ],
        [
          'Delete a pod',
          (s) => ({ runs: Math.max(0, s.runs - 1), note: 'deleted' }),
          (s) => ({ runs: s.want, note: 'healed' }),
        ],
      ],
      show: (s) => ({
        boxes: [
          {
            id: 'me',
            name: 'Your file',
            paper: true,
            lines: [`replicas: ${s.replicas}`, `image: shop:${s.version}`],
            hot: s.note === 'edited',
          },
          {
            id: 'k',
            name: 'Kubernetes',
            lines: [`wanted: ${s.want}`, `running: ${s.runs}`],
            warn: s.want !== s.runs || s.note === 'stuck',
            note:
              s.want !== s.runs ? 'is working on it' : s.note === 'stuck' ? 'cannot find that image' : 'nothing to do',
          },
          {
            id: 'run',
            name: 'Pods',
            chips: [
              ...Array.from({ length: s.runs }, () => ok(s.now)),
              ...(s.note === 'stuck' ? [down('ImagePullBackOff')] : []),
            ],
            note: s.runs ? '' : 'none',
          },
        ],
        go:
          s.note === 'applied'
            ? [['me>k', 'what I want']]
            : s.want !== s.runs || s.note === 'done' || s.note === 'healed'
              ? [['k>run', 'repairs']]
              : [],
        say: {
          '': 'The file, Kubernetes and the pods agree.',
          edited: 'You changed the file. Nothing happened, because Kubernetes has not seen it. Apply it.',
          applied: 'It took your order. It has not done it yet. It is comparing…',
          done: s.want
            ? 'What you want and what is running are the same again.'
            : 'Zero is a number too. The shop is closed, exactly as you asked.',
          stuck:
            'There is no image with that tag: somebody typed the letter o. The new pod cannot start, so Kubernetes keeps the old ones running and tries again. A typo, and no outage.',
          deleted: 'One is missing…',
          healed: 'It is back. If you really want one fewer, you have to change what you **want**.',
        }[s.note],
      }),
      goals: [
        ['Get more copies.', (s) => s.note === 'done' && s.runs > 3],
        ['Delete a pod and watch it come back.', (s) => s.note === 'healed'],
        ['Release a version that does not exist.', (s) => s.note === 'stuck'],
      ],
    },
    hands: {
      title: 'Now in a real-looking cluster',
      intro: 'Nightjar runs four programs in Kubernetes. The board shows what your commands do.',
      focus: ['web'],
      tasks: [
        {
          say: 'What does Kubernetes keep running? This lists the orders.',
          cmd: 'kubectl get deploy',
          ok: /^kubectl get deploy/,
          then: '`6/6` means: six are ready, six are wanted. When those two numbers differ, something is going on.',
        },
        {
          say: 'And the pods themselves.',
          cmd: 'kubectl get pods',
          ok: /^kubectl get po/,
          then: 'Every name ends in random letters. Nobody is supposed to care which one it is.',
        },
        {
          say: 'Delete one. Copy a name that starts with `web-`, or take any.',
          cmd: 'kubectl delete pod <name>',
          ok: /^kubectl delete po/,
          then: 'On a small website this would be an outage. Look at the board.',
        },
        {
          say: 'Look again. Compare the AGE column.',
          cmd: 'kubectl get pods',
          ok: /^kubectl get po/,
          then: 'Still six, and one is a few seconds old, with a new name. It is not the old one repaired. It is a new one.',
        },
        {
          say: 'Change what you want.',
          cmd: 'kubectl scale deploy/web --replicas=8',
          ok: /^kubectl scale/,
          then: 'Two more start. In stage 6 you will see why this change does not last here, and why that is good.',
        },
      ],
    },
    mix: [
      [
        'Docker or Kubernetes?',
        'Docker makes and runs a package. Kubernetes decides on which computer packages run, how many of them, and what to do when one is gone. You use both.',
      ],
      [
        'Pod or container?',
        'A pod is the box Kubernetes moves around. Usually there is one container in it. Sometimes there is a helper beside it, and then the two always move together.',
      ],
      [
        'Do I need it?',
        'For one small site, no. It pays off when you have many programs, many computers, or people who should not have to get up at night.',
      ],
    ],
    check: [
      {
        q: 'You delete a pod because it behaves strangely. A new one appears. A colleague says “Kubernetes ignored you”. What do you say?',
        of: [
          [
            '“I also asked for six copies, and it keeps them”',
            'Yes. Deleting a pod changes what is there. It does not change what you want.',
          ],
          [
            '“I was too slow, it has to be deleted faster”',
            'You will lose that race. The order for six copies is still there.',
          ],
          [
            '“That is a bug, a deleted pod should stay away”',
            'It is the whole point. This is also what repairs the shop when a machine dies.',
          ],
        ],
        a: 0,
      },
      {
        q: 'The shop has a bug that shows wrong prices. All six pods run it. Will Kubernetes notice?',
        of: [
          [
            'No, all six pods are running',
            'Yes. It keeps programs running, as ordered. Whether they do the right thing is something you have to measure yourself.',
          ],
          [
            'Yes, it keeps checking that the shop is healthy',
            'It checks only what you told it to check, and a page with a wrong price is still a page.',
          ],
          [
            'Yes, but only when it starts the next new pod',
            'The new pod would have the same bug, and it would look just as healthy.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'Explain why “I want six” is better than “start six”.',
      points: [
        '“Start six” is done once',
        '“I want six” is compared with reality again and again',
        'So it also covers what goes wrong later',
      ],
      model:
        '“Start six” is true for a moment. If one dies an hour later, nobody remembers the order. “I want six” is written down and checked all the time, so whatever happens, somebody works on getting back to six.',
    },
    own: {
      needs: 'Docker, kind and kubectl. kind makes a Kubernetes cluster out of containers on your computer.',
      cmds: [
        ['cd shop && kind create cluster --config k8s/kind.yaml', 'Three “machines” in about a minute.'],
        [
          'docker build -t shop:1.0.0 . && kind load docker-image shop:1.0.0 --name shop',
          'Build the image and give it to the cluster.',
        ],
        [
          'kubectl apply -f k8s/practice-db.yaml -f k8s/shop.yaml -f k8s/service.yaml',
          'What you want, in three files.',
        ],
        ['kubectl get pods -o wide', 'Which pod runs on which machine?'],
        [
          'kubectl delete pod -l app=shop --wait=false && kubectl get pods -w',
          'Delete all of them and watch. Press Ctrl+C to stop watching.',
        ],
        ['kubectl port-forward svc/shop 8080:80, then open localhost:8080', 'Your shop, served by Kubernetes.'],
        ['kind delete cluster --name shop', 'Gone again.'],
      ],
    },
    more: ['The overview on kubernetes.io', 'https://kubernetes.io/docs/concepts/overview/'],
  },
  {
    id: 'control-plane',
    name: 'Inside Kubernetes',
    title: 'Who does what inside Kubernetes?',
    problem: 'You type `kubectl apply`, and a moment later a container runs on some machine. Who started it?',
    short: 'Kubernetes is several small programs that look at the same notebook, and each does its own part.',
    is: [
      'Not one big program, but several small ones, and each does one thing. The **API server** takes your order. **etcd** writes it down. **Controllers** notice what is missing. The **scheduler** picks a machine. The **kubelet** on that machine starts the container.',
      'None of them gives orders to another. They all look at the same notebook and do their own part. That is why the system keeps going when one of them is away for a while.',
    ],
    like: 'Like a kitchen with a board of order slips. The cook, the runner and the dishwasher never talk. Each reads the board and does what is theirs.',
    words: ['controlplane', 'apiserver', 'etcd', 'controller', 'scheduler', 'kubelet'],
    inside: {
      title: 'What happens after you press Enter',
      min: 150,
      at: { you: [0, 0], api: [1, 0], etcd: [2, 0], con: [1, 1], sch: [2, 1], k1: [3, 0], k2: [3, 1] },
      tall: { you: [0, 0], api: [0, 1], etcd: [1, 1], con: [0, 2], sch: [1, 2], k1: [0, 3], k2: [1, 3] },
      wires: ['you>api', 'api>etcd', 'con>api', 'sch>api', 'k1>api', 'k2>api'],
      groups: [{ name: 'Control plane', of: ['api', 'etcd', 'con', 'sch'] }],
      nodes: {
        you: { name: 'You', out: true, lines: ['kubectl apply', '-f shop.yaml'] },
        api: { name: 'API server', note: 'the front desk' },
        etcd: { name: 'etcd', lines: ['(nothing)'] },
        con: { name: 'Controller', note: 'watches the numbers' },
        sch: { name: 'Scheduler', note: 'watches for homeless pods' },
        k1: { name: 'Machine 1', note: 'kubelet, busy', meter: 0.85 },
        k2: { name: 'Machine 2', note: 'kubelet, has room', meter: 0.3 },
      },
      steps: [
        {
          say: 'You send the file to the API server. It is the only one you ever talk to.',
          go: [['you>api', 'I want one shop']],
        },
        {
          say: 'It checks the form and writes it into etcd. Then it answers “created”. **Nothing is running yet.** Only a wish has been written down.',
          go: [['api>etcd', 'write down']],
          set: { etcd: { lines: ['wanted: 1 shop'] } },
        },
        {
          say: 'The controller compares. Wanted: one. There: none. It writes down a pod.',
          go: [['con>api', 'one pod, please']],
          set: { etcd: { lines: ['wanted: 1 shop', 'pod: no machine yet'] }, con: { note: '1 wanted, 0 there' } },
        },
        {
          say: 'The scheduler sees a pod without a machine. It looks for one with enough room, and writes down its choice.',
          go: [['sch>api', 'machine 2']],
          set: { etcd: { lines: ['wanted: 1 shop', 'pod: machine 2'] } },
          ask: {
            q: 'What if no machine has enough room?',
            of: [
              'The pod is put on the fullest machine anyway',
              'The pod waits, and shows as Pending',
              'The order is deleted',
            ],
            a: 1,
            why: '**Pending** means: written down, but there is nowhere to put it. `kubectl describe pod` says why, for example “insufficient memory”. This is among the most common puzzles for beginners.',
          },
        },
        {
          say: 'The kubelet on machine 2 sees that a pod has been given to it. It pulls the image and starts the container. Then it reports back.',
          go: [['k2>api', 'it is running']],
          set: {
            k2: { chips: [ok('shop')], meter: 0.45 },
            etcd: { lines: ['wanted: 1 shop', 'pod: machine 2', 'state: running'] },
            con: { note: '1 wanted, 1 there' },
          },
        },
        {
          say: 'Now machine 2 loses power. Its kubelet goes quiet. After most of a minute without a sign of life, Kubernetes marks the machine as not ready.',
          set: {
            k2: { bad: true, chips: [], note: 'silent', meter: 0 },
            etcd: { lines: ['wanted: 1 shop', 'machine 2: NotReady'] },
          },
          ask: {
            q: 'And if the control plane itself goes away for an hour? The machines are fine.',
            of: [
              'All containers stop',
              'Running containers go on, but nothing is repaired or changed',
              'Another machine becomes the control plane',
            ],
            a: 1,
            why: 'The containers are ordinary programs on the machines. They need nobody’s permission to go on. But if one dies in that hour, no one replaces it.',
          },
        },
      ],
    },
    hands: {
      title: 'Look behind the counter',
      intro: 'Every part leaves traces. Find them.',
      focus: ['web', 'catalog'],
      tasks: [
        {
          say: 'The machines, and whether their kubelets are reporting.',
          cmd: 'kubectl get nodes',
          ok: /^kubectl get no/,
          then: '`Ready` means that its kubelet has reported recently.',
        },
        {
          say: 'Close a machine for new pods. This is called cordon.',
          cmd: 'kubectl cordon ip-10-0-1-45',
          ok: /^kubectl cordon/,
          then: 'Nothing stops. The scheduler just will not choose it any more.',
        },
        {
          say: 'Now empty it, as you would before maintenance.',
          cmd: 'kubectl drain ip-10-0-1-45 --ignore-daemonsets',
          ok: /^kubectl drain/,
          then: 'Look at the board. The pods from that machine are started on the others. Some helpers run once on every machine, such as the one that collects logs. They cannot move, so `drain` wants to hear that you know about them.',
        },
        {
          say: 'Read what Kubernetes wrote about it.',
          cmd: 'kubectl get events',
          ok: /^kubectl get ev/,
          then: '**Events** are Kubernetes’ diary. When something does not start, this is where you look first.',
        },
        {
          say: 'Open the machine again.',
          cmd: 'kubectl uncordon ip-10-0-1-45',
          ok: /^kubectl uncordon/,
          then: 'It is empty, and it stays empty for now. Kubernetes does not move running pods just to make things even.',
        },
      ],
    },
    mix: [
      [
        'Is the control plane a machine?',
        'It is a set of programs. They run on one or more machines of their own. On AWS you usually rent it: that is EKS, and you never see those machines.',
      ],
    ],
    check: [
      {
        q: 'A pod is `Pending` for ten minutes. Whose step has not happened?',
        of: [
          [
            'The scheduler’s: it found no machine',
            'Yes. `Pending` means that nobody has picked a machine yet. `kubectl describe pod` shows the reason.',
          ],
          [
            'The kubelet’s: it cannot start the container',
            'It has not been asked yet. Then the state would be ContainerCreating or an image error.',
          ],
          ['The API server’s: it did not accept the file', 'Then there would be no pod to look at.'],
        ],
        a: 0,
      },
      {
        q: '`kubectl apply` answered “deployment.apps/shop created”. What do you know for certain?',
        of: [
          [
            'Your wish has been written down',
            'Yes, and only that. `kubectl rollout status deploy/shop` waits until it has come true.',
          ],
          [
            'The shop is running and can take visitors',
            'Not yet. Perhaps it never will. `created` is about the order, not about the pods.',
          ],
          [
            'The image was found and can be started',
            'Nobody has looked for it yet. A typo in its name shows up later, on the machine.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'Tell the story of one pod, from your file to a running container. Name everybody who touches it.',
      points: [
        'API server takes it, etcd keeps it',
        'A controller creates the pod',
        'The scheduler picks a node',
        'The kubelet starts the container',
      ],
      model:
        'I send a file to the API server, which stores it in etcd. A controller sees that a pod is missing and writes one down. The scheduler gives it a node. The kubelet on that node pulls the image, starts the container and reports that it runs.',
    },
    more: ['Kubernetes components', 'https://kubernetes.io/docs/concepts/overview/components/'],
  },
  {
    id: 'probes',
    name: 'Probes and Services',
    title: 'How does Kubernetes know that a copy works?',
    problem:
      'You release a new version on a quiet afternoon. For thirty seconds, one visitor in eight gets an error. The new version has no bug at all.',
    short:
      'Readiness decides who gets visitors. Liveness decides who is restarted. Liveness only ever asks about the program itself.',
    is: [
      'A program that has been started is not yet a program that can answer. It may still be loading. Kubernetes does not know that unless you give it a question to ask: a **probe**.',
      '**Readiness** asks “can you take visitors now?”. A no means: send nobody, for the moment. **Liveness** asks “are you stuck?”. Several bad answers mean: restart it. A **Service** is the one lasting address for all ready pods.',
    ],
    like: 'Readiness is a waiter who says “not yet, I am just putting on my apron”. Liveness is somebody checking whether the waiter is still breathing. Mix up the two, and you will send healthy people to hospital.',
    words: ['probe', 'readiness', 'liveness', 'service', 'rolling', 'drain'],
    fig: {
      at: { v: [0, 0], svc: [1, 0], p1: [2, 0], p2: [2, 1] },
      tall: { v: [0, 0], svc: [0, 1], p1: [0, 2], p2: [1, 2] },
      wires: ['v>svc', 'svc>p1', 'svc>p2'],
      state: { ready: false, p2: 'none' },
      acts: [
        ['Start a new pod', () => ({ p2: 'starting' }), (s) => (s.p2 === 'starting' ? { p2: 'up' } : {})],
        [
          (s) => (s.ready ? 'Remove the readiness probe' : 'Add a readiness probe'),
          (s) => ({ ready: !s.ready, p2: 'none' }),
        ],
      ],
      show: (s) => {
        const early = s.p2 === 'starting' && !s.ready;
        return {
          boxes: [
            { id: 'v', name: 'Visitors', out: true, bad: early, note: early ? 'half of them get an error' : 'served' },
            {
              id: 'svc',
              name: 'Service: shop',
              lines: ['pod-1', ...(s.p2 === 'up' || early ? ['pod-2'] : [])],
              note: 'who gets visitors',
            },
            { id: 'p1', name: 'pod-1', chips: [ok('ready')] },
            {
              id: 'p2',
              name: 'pod-2',
              chips: s.p2 === 'none' ? [] : [s.p2 === 'up' ? ok('ready') : wait('loading')],
              note: s.p2 === 'none' ? 'not there yet' : '',
              bad: early,
              out: s.p2 === 'none',
            },
          ],
          go: [['v>svc'], ['svc>p1'], ...(s.p2 === 'up' ? [['svc>p2']] : early ? [['svc>p2', 'refused', 'bad']] : [])],
          count: false,
          say:
            s.p2 === 'none'
              ? 'One pod. Start a second one, with and without the probe.'
              : s.p2 === 'up'
                ? 'It answers now, and it is on the list.'
                : early
                  ? 'It has been started, so it is on the list. But it is still loading, and visitors are already there.'
                  : 'It is asked every few seconds, and says “not yet”. So it is not on the list, and no visitor goes there.',
        };
      },
    },
    bench: {
      title: 'The shop’s Deployment, from first try to production',
      lead: 'The whole file is in the repository. Release a new version and take a machine away, in all three versions. The numbers in the first two were measured on a real cluster.',
      file: 'shop/k8s/shop.yaml',
      at: { v: [0, 0], m1: [1, 0], m2: [1, 1], m3: [1, 2] },
      tall: { v: [0, 0], m1: [0, 1], m2: [0, 2], m3: [0, 3] },
      groups: [{ name: 'Kubernetes', of: ['m1', 'm2', 'm3'] }],
      wires: ['v>m1', 'v>m2', 'v>m3'],
      rungs: [
        {
          name: 'It runs',
          why: 'Three copies. Kubernetes keeps them running, and knows nothing else about them.',
          text: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop
spec:
  replicas: 3
  selector:
    matchLabels: { app: shop }
  template:
    metadata:
      labels: { app: shop }
    spec:
      containers:
        - name: shop
          image: shop:1.0.0
          ports:
            - containerPort: 8080
          env:
            - name: DATABASE_URL
              valueFrom:
                secretKeyRef: { name: shop, key: database-url }
`,
        },
        {
          name: 'It can be asked',
          why: 'Two probes and an estimate of what it needs. Now Kubernetes can wait for a copy, restart a stuck one, and choose a machine with room.',
          text: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop
spec:
  replicas: 3
  selector:
    matchLabels: { app: shop }
  template:
    metadata:
      labels: { app: shop }
    spec:
      containers:
        - name: shop
          image: shop:1.0.0
          ports:
            - containerPort: 8080
          env:
            - name: DATABASE_URL
              valueFrom:
                secretKeyRef: { name: shop, key: database-url }
          readinessProbe:
            httpGet: { path: /readyz, port: 8080 }
            periodSeconds: 5
          livenessProbe:
            httpGet: { path: /livez, port: 8080 }
            periodSeconds: 10
            failureThreshold: 3
          resources:
            requests: { cpu: 100m, memory: 96Mi }
            limits: { memory: 192Mi }
`,
        },
        {
          name: 'It survives a bad day',
          why: 'Never fewer copies than wanted, spread over the machines, and as few rights as possible.',
          text: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop
spec:
  replicas: 3
  selector:
    matchLabels: { app: shop }
  strategy:
    rollingUpdate: { maxUnavailable: 0, maxSurge: 1 }
  template:
    metadata:
      labels: { app: shop }
    spec:
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: kubernetes.io/hostname
          whenUnsatisfiable: ScheduleAnyway
          labelSelector:
            matchLabels: { app: shop }
      containers:
        - name: shop
          image: shop:1.0.0
          ports:
            - containerPort: 8080
          env:
            - name: DATABASE_URL
              valueFrom:
                secretKeyRef: { name: shop, key: database-url }
          readinessProbe:
            httpGet: { path: /readyz, port: 8080 }
            periodSeconds: 5
          livenessProbe:
            httpGet: { path: /livez, port: 8080 }
            periodSeconds: 10
            failureThreshold: 3
          resources:
            requests: { cpu: 100m, memory: 96Mi }
            limits: { memory: 192Mi }
          securityContext:
            runAsNonRoot: true
            runAsUser: 1000
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: [ALL] }
            seccompProfile: { type: RuntimeDefault }
`,
        },
      ],
      notes: [
        ['replicas', 'How many copies you want.'],
        ['selector', 'It recognises its pods by this label.'],
        [
          'maxUnavailable',
          'During a release: never fewer copies than wanted, and one extra. New first, then the old one goes. With three copies this is already the default, because a quarter of three rounds down to none. Written out, it stays true when you have thirty.',
        ],
        ['topologySpread', 'Do not put all eggs in one basket…'],
        ['maxSkew', '…the machines may differ by one pod at most.'],
        [
          'topologyKey',
          'What counts as a basket: here, a machine. For data centres you would write `topology.kubernetes.io/zone`.',
        ],
        ['whenUnsatisfiable', 'If that is not possible, start the pod anyway. Uneven is better than missing.'],
        ['template', 'What each copy looks like.'],
        ['image:', 'Which package, in which version.'],
        ['DATABASE_URL', 'The shop reads its database address from here…'],
        [
          'secretKeyRef',
          '…and Kubernetes takes it from a Secret. So no password stands in this file, which lies in Git.',
        ],
        [
          'readinessProbe',
          '“Can you take visitors?” Asked every five seconds. Until the first yes, nobody is sent there.',
        ],
        ['/readyz', 'The address that is asked. You saw the other end of it in `shop.mjs`.'],
        ['livenessProbe', '“Are you stuck?” Three bad answers, ten seconds apart, and it is restarted.'],
        [
          '/livez',
          'It answers only for itself. **It must not ask the database.** Otherwise a slow database makes Kubernetes restart every healthy copy at once.',
        ],
        ['failureThreshold', 'One missed answer is bad luck. Three are a pattern.'],
        ['requests:', 'What it needs. The scheduler uses this to find a machine. `100m` is a tenth of a CPU core.'],
        ['limits:', 'The most it may take. More memory than this, and it is killed.'],
        ['resources', 'What it needs, and what it may take at most.'],
        ['securityContext', 'What the program may not do. If someone breaks in, these lines decide how far they get.'],
        ['runAsNonRoot', 'Not as administrator.'],
        ['readOnlyRoot', 'It cannot change its own files.'],
        [
          'capabilities',
          'Linux hands out special rights one by one, such as changing the network. A shop needs none of them.',
        ],
        ['seccompProfile', 'It may ask the kernel only for what ordinary programs ask for.'],
      ],
      state: { ev: 'none', gone: false },
      acts: [
        ['Release a new version', () => ({ ev: 'release' }), () => ({ ev: 'released' })],
        [(s) => (s.gone ? 'Repair the machine' : 'Take machine 1 away'), (s) => ({ gone: !s.gone, ev: 'none' })],
      ],
      show: (s) => {
        const r = s.rung;
        // Without a rule for spreading, nothing promises that the copies are on different machines.
        const home = r === 2 ? [1, 1, 1] : [2, 1, 0];
        const live = home.map((n, i) => (s.gone && i === 0 ? 0 : n));
        const busy = s.ev === 'release';
        const lost = s.gone ? home[0] : 0;
        const wrong = busy && r === 0;
        return {
          boxes: [
            {
              id: 'v',
              name: 'Visitors',
              out: true,
              bad: wrong || lost > 1,
              warn: lost === 1,
              note: wrong ? 'one in eight gets an error' : lost ? `${lost} of 3 copies are gone` : 'all served',
            },
            ...home.map((_, i) => ({
              id: `m${i + 1}`,
              name: `Machine ${i + 1}`,
              bad: s.gone && i === 0,
              note: s.gone && i === 0 ? 'no power' : '',
              chips: [
                ...Array.from({ length: live[i] }, () => ok(s.ev === 'released' ? 'new' : 'shop')),
                ...(busy && i === (r === 2 ? 1 : 2) ? [wait(r ? 'new, not ready' : 'new, loading')] : []),
              ],
            })),
          ],
          go: [1, 2, 3]
            .filter((i) => live[i - 1] || (busy && r === 0 && i === 3))
            .map((i) => [`v>m${i}`, wrong && i === 3 ? 'refused' : '', wrong && i === 3 ? 'bad' : null]),
          count: false,
          say: busy
            ? r
              ? 'The new copy says “not yet”. It gets no visitors, and the old ones stay until it says yes.'
              : 'The new copy gets visitors before it can answer, and an old one is already gone.'
            : s.ev === 'released'
              ? r === 0
                ? 'Measured on a real cluster, with a program that takes 5 seconds to start: **343 of 2,752** requests failed. No bug was involved.'
                : r === 1
                  ? 'Measured: with the probe, **none** failed. One condition: the old copies must finish their work before they stop. A program that quits at once lost 80 requests. That is what the last lines of `shop.mjs` are for.'
                  : 'The files in this repository, on a real cluster: every copy replaced and one deleted by hand, under 3,153 requests. **None failed.**'
              : s.gone
                ? r === 2
                  ? 'One copy is gone, two are working. Visitors hardly notice, and Kubernetes starts a new one elsewhere.'
                  : 'Two of the three copies were on the same machine. Kubernetes tries a little to spread them, but it promises nothing unless you say that it matters.'
                : 'Three copies are running. Release something, or take a machine away.',
        };
      },
      goals: [
        ['Hurt visitors with a release that has no bug.', (s) => s.rung === 0 && s.ev === 'released'],
        ['Release without a single error.', (s) => s.rung > 0 && s.ev === 'released'],
        ['Lose a machine and keep two copies.', (s) => s.rung === 2 && s.gone],
      ],
    },
    spot: {
      q: 'Last night the database was slow for a minute. All copies of the shop were restarted, again and again, and the shop was down for ten minutes. Which line did that?',
      file: 'deployment.yaml',
      text: `containers:
  - name: shop
    image: shop:1.0.0
    readinessProbe:
      httpGet: { path: /readyz, port: 8080 }
    livenessProbe:
      httpGet: { path: /healthz-with-database, port: 8080 }
      periodSeconds: 10
    resources:
      requests: { cpu: 100m, memory: 96Mi }
`,
      line: 7,
      hint: 'Something restarted healthy copies. Which probe can restart?',
      why: 'The liveness probe asks the shop to ask the database. When the database was slow, every copy failed the test at the same time, and Kubernetes restarted them all. A restart does not make a database faster. Liveness should only ask about the program itself.',
    },
    check: [
      {
        q: 'The shop cannot reach the database. What should its probes say?',
        of: [
          [
            'Liveness says yes, it is alive',
            'Yes. Only its neighbour is not. Whether readiness should say no is a matter of debate: if all copies say no at once, nobody is left to show a friendly error page.',
          ],
          [
            'Liveness says no, so that the shop is restarted',
            'A restart does not repair the database. It only adds a shop that is starting up.',
          ],
          [
            'Both say no, so that nothing wrong can be sold',
            'Now all copies restart in a circle while the database is trying to recover.',
          ],
        ],
        a: 0,
      },
      {
        q: 'Pods come and go and change their address each time. How does another program find the shop?',
        of: [
          [
            'It asks for the name of the Service',
            'Yes. `http://shop` always works. The Service keeps the list of ready pods up to date.',
          ],
          [
            'It keeps a list of the pods’ addresses',
            'The list would be wrong after the next release, and it would know nothing about pods that are not ready.',
          ],
          ['It asks Docker where the containers run', 'Docker knows only about its own machine, and pods run on many.'],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'What is the difference between readiness and liveness, and what goes wrong if you mix them up?',
      points: [
        'Readiness decides about visitors',
        'Liveness decides about restarts',
        'Liveness that depends on something else restarts healthy copies',
      ],
      model:
        'Readiness decides whether a copy gets visitors right now. Liveness decides whether it gets restarted. If liveness also tests the database, a slow database makes Kubernetes restart healthy copies, and a small problem becomes a large one.',
    },
    own: {
      needs: 'The kind cluster from the Kubernetes lesson, with the shop in it.',
      cmds: [
        [
          'kubectl get endpointslices -l kubernetes.io/service-name=shop',
          'The list behind the Service: the addresses of the ready pods.',
        ],
        [
          'kubectl run load --image=busybox --restart=Never -- sh -c "while true; do wget -qO- http://shop || echo FAILED; done"',
          'A visitor who never stops asking.',
        ],
        [
          'kubectl rollout restart deploy/shop && kubectl logs -f load',
          'Replace all copies while it asks. Do you see a single FAILED?',
        ],
        [
          'kubectl delete pod load',
          'Clean up. Then remove the readinessProbe from `shop.yaml`, apply it, and try again.',
        ],
      ],
    },
    more: [
      'Probes on kubernetes.io',
      'https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/',
    ],
  },
];
