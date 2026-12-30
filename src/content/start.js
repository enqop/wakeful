// For people who have never met these tools. One small shop grows, and each tool
// arrives when there is a problem that it solves.
//
// Every step has a toy: `state` is where it begins, `acts` are its buttons, and
// `show(s)` says what is on the picture. An act may name what happens `later`.

const ok = (t) => ({ t, s: 'ok' });
const down = (t) => ({ t, s: 'crash' });
const visitors = (served, note) => ({ name: 'Visitors', note, bad: !served, out: true });

/** Copies of the shop on the machines that are still on. */
const spread = (machines, copies) => {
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

export const STEPS = [
  {
    id: 'server',
    name: 'Server',
    title: 'What is a server?',
    problem: 'You want to sell concert tickets online. Somebody’s phone asks for a page, and something has to answer.',
    is: 'A **server** is a computer that waits for questions and answers them. The question is called a **request**. The program that answers is often called a server too. There is nothing magic about it: your laptop could do it, as long as it stayed on.',
    words: [
      ['Request', 'one question from a visitor, such as “show me this concert”'],
      ['Production', 'the real system that real people are using right now'],
    ],
    state: { on: true },
    acts: [[(s) => (s.on ? 'Switch the computer off' : 'Switch it on again'), (s) => ({ on: !s.on })]],
    show: (s) => ({
      boxes: [
        visitors(s.on, s.on ? 'get their page' : 'get an error'),
        {
          name: 'Your computer',
          bad: !s.on,
          chips: s.on ? [ok('ticket shop')] : [],
          note: s.on ? 'answers requests' : 'off',
        },
      ],
      say: s.on
        ? 'One computer, one program, happy visitors.'
        : 'One computer was off, so the whole shop was closed. Most of what follows exists because of this moment.',
    }),
    quiz: {
      q: 'What is a server?',
      of: ['A computer or program that answers requests', 'A kind of website', 'A cable to the internet'],
      a: 0,
    },
    next: 'slowest-one-percent',
  },
  {
    id: 'linux',
    name: 'Linux',
    title: 'What is Linux?',
    problem:
      'Several programs run on your server. They all want its processor and its memory, and something has to share them out.',
    is: '**Linux** is an operating system, like Windows or macOS. Most servers run it. It starts programs, shares the processor (**CPU**) and the **memory** between them, and stops a program when there is no other way. You usually talk to it by typing commands in a **terminal**.',
    words: [
      ['CPU', 'does the work. When it is full, everything gets slower'],
      ['Memory', 'what programs keep at hand. When it is full, something is killed'],
      ['Process', 'a program that is running'],
    ],
    state: { mem: 1 },
    acts: [
      [
        (s) => (s.mem < 4 ? 'Let the report use more memory' : 'Start the report again'),
        (s) => ({ mem: s.mem < 4 ? s.mem + 1 : 1 }),
      ],
    ],
    show: (s) => ({
      boxes: [
        {
          name: 'Linux server',
          read: s.mem < 4 ? `${s.mem + 1} of 4 GB used` : '1 of 4 GB used',
          chips: [ok('ticket shop, 1 GB'), s.mem < 4 ? ok(`report, ${s.mem} GB`) : down('report, killed')],
          note: s.mem === 3 ? 'memory is full' : s.mem < 4 ? 'room to spare' : 'memory is free again',
          warn: s.mem === 3,
        },
      ],
      say:
        s.mem < 3
          ? 'Two programs share one computer. Linux gives each what it asks for, while there is some left.'
          : s.mem === 3
            ? 'Nothing is left. What happens if the report asks for one more?'
            : 'Linux killed the report to save the rest. It is called an out-of-memory kill, or **OOM kill**, and you will meet it again.',
    }),
    real: [
      'Commands on a Linux server',
      'top        # what is running, and what it uses\ndf -h      # how full the disks are\nfree -h    # how much memory is left',
    ],
    quiz: {
      q: 'A server has no memory left. What does Linux do?',
      of: ['It buys more memory', 'It kills a program', 'Nothing, programs wait their turn'],
      a: 1,
    },
    next: 'leak',
  },
  {
    id: 'docker',
    name: 'Docker',
    title: 'What is Docker?',
    problem:
      'The shop works on your laptop. You copy it to the server, and it does not start: it needs Python 3.13 and the server has 3.9.',
    is: '**Docker** packs a program together with everything it needs. The package is an **image**. A running copy of it is a **container**. The image is the same on every computer, so “it works on my machine” becomes “it works”. Several containers share one computer and its Linux, each in its own closed-off space.',
    words: [
      ['Image', 'the package: the program and what it needs, ready to run'],
      ['Container', 'a running copy of an image. You can start many from one image'],
      ['Dockerfile', 'the recipe for building an image'],
    ],
    state: { packed: false, ran: false },
    acts: [
      [(s) => (s.packed ? 'Unpack it again' : 'Pack it with Docker'), (s) => ({ packed: !s.packed, ran: false })],
      ['Run it on the server', () => ({ ran: true })],
    ],
    show: (s) => {
      const shop = s.packed ? 'image: shop + Python 3.13' : 'ticket shop';
      return {
        boxes: [
          { name: 'Your laptop', read: 'has Python 3.13', chips: [ok(shop)], note: 'works here' },
          {
            name: 'The server',
            read: 'has Python 3.9',
            chips: s.ran ? [s.packed ? ok('container: shop + Python 3.13') : down('ticket shop')] : [],
            bad: s.ran && !s.packed,
            note: !s.ran ? 'empty' : s.packed ? 'works here too' : 'error: needs Python 3.13',
          },
        ],
        say: !s.ran
          ? s.packed
            ? 'The package now holds the right Python as well. Run it on the server.'
            : 'Try to run it on the server as it is.'
          : s.packed
            ? 'The server still has the wrong Python, and it no longer matters. The container brought its own.'
            : 'It fails, although nobody changed the shop. The computer around it is different.',
      };
    },
    real: [
      'A Dockerfile, and how to use it',
      'FROM python:3.13\nCOPY shop.py .\nCMD ["python", "shop.py"]\n\ndocker build -t shop .    # make the image\ndocker run shop           # start a container',
    ],
    quiz: {
      q: 'What is the difference between an image and a container?',
      of: [
        'None, they are two words for one thing',
        'An image is the package, a container is a running copy',
        'An image is a picture of the server',
      ],
      a: 1,
    },
    next: 'half-busy',
    more: ['Docker’s own overview', 'https://docs.docker.com/get-started/docker-overview/'],
  },
  {
    id: 'kubernetes',
    name: 'Kubernetes',
    title: 'What is Kubernetes?',
    problem:
      'The shop is popular. You run six containers on three computers. At three in the morning one of them crashes, and somebody has to start it again.',
    is: '**Kubernetes** looks after containers on many computers. You tell it what you want, for example “six copies of the shop”. It compares that with what is running, all day and all night, and repairs the difference. Docker makes and runs the package. Kubernetes decides where packages run and keeps them running.',
    words: [
      ['Cluster', 'all the computers Kubernetes looks after'],
      ['Node', 'one of those computers'],
      ['Pod', 'one running copy of your app, usually a single container'],
      ['Deployment', 'your order: which image, and how many copies'],
    ],
    state: { kube: false, copies: 6, machines: [true, true, true] },
    acts: [
      [
        (s) => (s.kube ? 'Take Kubernetes away' : 'Add Kubernetes'),
        (s) => ({ kube: !s.kube, copies: 6, machines: [true, true, true] }),
      ],
      ['Crash one copy', (s) => ({ copies: Math.max(0, s.copies - 1) }), (s) => (s.kube ? { copies: 6 } : null)],
      [
        'Switch a computer off',
        (s) => {
          const i = s.machines.indexOf(true);
          const lost = i < 0 ? 0 : spread(s.machines, s.copies)[i];
          return { machines: s.machines.map((m, j) => m && j !== i), copies: s.copies - lost };
        },
        (s) => (s.kube && s.machines.includes(true) ? { copies: 6 } : null),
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
    real: [
      'What you write, shortened, and what you type',
      'kind: Deployment\nspec:\n  replicas: 6          # I want six copies\n  template:\n    spec:\n      containers:\n        - image: shop:1.0\n\nkubectl get pods       # what is running?',
    ],
    quiz: {
      q: 'You asked for six copies and one crashes. What does Kubernetes do?',
      of: ['Sends you an email and waits', 'Starts another one', 'Starts all six again'],
      a: 1,
    },
    next: 'dead-node',
    more: ['The overview on kubernetes.io', 'https://kubernetes.io/docs/concepts/overview/'],
  },
  {
    id: 'aws',
    name: 'AWS',
    title: 'What is AWS?',
    problem:
      'A famous band announces a tour. You need three more computers today and none next week. Buying them takes a month.',
    is: '**AWS**, Amazon Web Services, rents out computers, databases, storage and networks in Amazon’s data centres. You ask for one through a web page or a command, have it in minutes, and pay for as long as you use it. This is called **the cloud**. Google Cloud and Microsoft Azure do the same.',
    words: [
      ['EC2', 'a rented computer'],
      ['RDS', 'a rented database that AWS backs up and repairs'],
      ['EKS', 'Kubernetes, with the difficult part run by AWS'],
      ['Region, zone', 'where it stands. Zones are separate data centres within one region'],
    ],
    state: { rent: false, n: 1, wait: false },
    acts: [
      [
        (s) => (s.rent ? 'Buy computers instead' : 'Rent from AWS instead'),
        (s) => ({ rent: !s.rent, n: 1, wait: false }),
      ],
      [
        'Get another computer',
        (s) => (s.n < 4 ? { wait: true } : {}),
        (s) => (s.rent && s.wait ? { n: s.n + 1, wait: false } : null),
      ],
      ['Give one back', (s) => (s.rent && s.n > 1 ? { n: s.n - 1, wait: false } : { stuck: true })],
    ],
    show: (s) => ({
      boxes: [
        ...Array.from({ length: s.n }, (_, i) => ({
          name: s.rent ? 'EC2' : 'Your own',
          chips: [ok('shop')],
          note: s.rent ? 'paid by the second' : 'paid for, whatever happens',
        })),
        ...(s.wait
          ? [
              {
                name: s.rent ? 'Starting' : 'Ordered',
                out: true,
                chips: [],
                note: s.rent ? 'about a minute' : 'arrives in four weeks',
                warn: !s.rent,
              },
            ]
          : []),
      ],
      say: s.rent
        ? s.wait
          ? 'Asked for, and nearly there.'
          : s.n >= 4
            ? 'Enough for the tour. When it is over, give them back.'
            : 'Computers you can have for an afternoon.'
        : s.wait
          ? 'The tickets will be sold out before the lorry comes.'
          : s.stuck
            ? 'You cannot give back what you bought.'
            : 'One computer in your own cupboard. Try to get another.',
    }),
    real: [
      'Asking AWS from a terminal',
      'aws ec2 describe-instances        # my computers\naws rds describe-db-instances     # my databases',
    ],
    quiz: {
      q: 'How do AWS and Kubernetes fit together?',
      of: [
        'They do the same job, you choose one',
        'AWS rents out the computers, Kubernetes runs containers on them',
        'Kubernetes is a part of Amazon',
      ],
      a: 1,
    },
    next: 'spare-zone',
    more: ['What is AWS?', 'https://aws.amazon.com/what-is-aws/'],
  },
  {
    id: 'network',
    name: 'Load balancer',
    title: 'How do visitors find it?',
    problem:
      'There are now several copies of the shop on several computers. A visitor types one name and has to reach one that works.',
    is: '**DNS** is the phone book of the internet: it turns a name like `nightjar.example` into a number, the **IP address**. At that address stands a **load balancer**. It hands each request to one of the copies and skips those that do not answer. NGINX and Traefik are programs that can do this.',
    words: [
      ['DNS', 'turns a name into an address'],
      ['Load balancer', 'shares requests between copies'],
      ['Health check', 'asking each copy “are you well?” every few seconds'],
    ],
    state: { up: [true, true, true], lb: true },
    acts: [
      [
        (s) => (s.up.every(Boolean) ? 'Crash one copy' : 'Repair the copies'),
        (s) => (s.up.every(Boolean) ? { up: [true, false, true] } : { up: [true, true, true] }),
      ],
      [(s) => (s.lb ? 'Switch health checks off' : 'Switch health checks on'), (s) => ({ lb: !s.lb })],
    ],
    show: (s) => {
      const hurt = !s.lb && s.up.includes(false);
      return {
        boxes: [
          visitors(!hurt, hurt ? 'one in three gets an error' : 'all served'),
          {
            name: 'Load balancer',
            note: s.lb ? 'asks each copy if it is well' : 'sends to everyone in turn',
            warn: hurt,
          },
          {
            name: 'The copies',
            chips: s.up.map((u) => (u ? ok('shop') : down('crashed'))),
            note: s.up.includes(false) ? 'two of three work' : 'all well',
          },
        ],
        say: hurt
          ? 'It still sends every third visitor to a copy that is dead.'
          : s.up.includes(false)
            ? 'A copy is dead and no visitor notices. The load balancer walks around it.'
            : 'Everyone uses one address, and the work is shared.',
      };
    },
    real: [
      'Asking by hand',
      'dig nightjar.example              # name to address\ncurl https://nightjar.example/    # ask for the page',
    ],
    quiz: {
      q: 'What does a load balancer do?',
      of: ['Makes each computer faster', 'Shares requests between copies that work', 'Turns names into addresses'],
      a: 1,
    },
    next: 'dns-move',
  },
  {
    id: 'terraform',
    name: 'Terraform',
    title: 'What is Terraform?',
    problem:
      'Somebody clicked your AWS setup together a year ago and has left. Nobody knows exactly what is there, or how to build it again.',
    is: 'With **Terraform** you write down in a file which computers, databases and networks you want. It compares the file with what exists, shows you the difference, and makes the changes when you agree. The file can be read, reviewed and used again. The idea is called **infrastructure as code**.',
    words: [
      ['Plan', 'the list of what would change. Read it before you agree'],
      ['Apply', 'make those changes'],
      ['Drift', 'the world no longer matches the file, usually because someone clicked'],
    ],
    state: { file: 3, real: 3, plan: false },
    acts: [
      ['Write one more in the file', (s) => ({ file: Math.min(5, s.file + 1), plan: false })],
      ['Remove one by clicking in AWS', (s) => ({ real: Math.max(1, s.real - 1), plan: false })],
      ['terraform plan', () => ({ plan: true })],
      ['terraform apply', (s) => ({ real: s.file, plan: false })],
    ],
    show: (s) => ({
      boxes: [
        { name: 'The file', note: `node_count = ${s.file}` },
        {
          name: 'AWS',
          read: `${s.real} running`,
          chips: Array.from({ length: s.real }, () => ok('EC2')),
          warn: s.file !== s.real,
        },
      ],
      say:
        s.file === s.real
          ? s.plan
            ? 'Plan: **no changes**. The world matches the file.'
            : 'The file and the world agree. Change one of them.'
          : s.plan
            ? `Plan: **${s.file - s.real} to add**. Nothing has happened yet. Apply, if that is what you want.`
            : 'They no longer agree. Ask for a plan.',
    }),
    real: [
      'A piece of a Terraform file',
      'resource "aws_instance" "shop" {\n  count         = 3\n  ami           = var.image\n  instance_type = "m7i.large"\n}',
    ],
    quiz: {
      q: 'What does terraform plan do?',
      of: ['Shows what would change, and changes nothing', 'Changes AWS', 'Draws a diagram'],
      a: 0,
    },
    next: 'plan-surprise',
    more: ['What is Terraform?', 'https://developer.hashicorp.com/terraform/intro'],
  },
  {
    id: 'gitops',
    name: 'Git and Argo CD',
    title: 'What are Git, Helm and Argo CD?',
    problem:
      'Four people change the shop every day. Somebody has to know who changed what, how to go back, and how a change reaches Kubernetes.',
    is: '**Git** keeps every version of your files, with who changed them and why. **Helm** fills in the long Kubernetes files from a short list of settings. **Argo CD** watches Git and makes Kubernetes match it. So you release by changing a file, and go back by undoing that change.',
    words: [
      ['Commit', 'one saved change, with a message'],
      ['Deploy', 'bring a new version into production'],
      ['Rollback', 'go back to the version before'],
    ],
    state: { git: 1, run: 1 },
    acts: [
      ['Commit version 2', () => ({ git: 2 }), (s) => ({ run: s.git })],
      ['Undo that commit', () => ({ git: 1 }), (s) => ({ run: s.git })],
    ],
    show: (s) => ({
      boxes: [
        { name: 'Git', note: `shop, version ${s.git}` },
        { name: 'Argo CD', note: s.git === s.run ? 'nothing to do' : 'sees a difference', warn: s.git !== s.run },
        {
          name: 'Kubernetes',
          chips: [1, 2, 3].map(() => (s.run === 2 ? down('version 2') : ok('version 1'))),
          bad: s.run === 2,
          note: s.run === 2 ? 'version 2 has a bug' : 'running well',
        },
      ],
      say:
        s.git !== s.run
          ? 'Git changed. Argo CD is bringing Kubernetes into line…'
          : s.run === 2
            ? 'It is live, and it is broken. You know exactly which change did it. Undo it.'
            : 'Kubernetes runs what Git says.',
    }),
    real: [
      'Finding the change, and undoing it',
      'git log          # who changed what?\ngit revert a1b2  # undo that one\ngit push         # Argo CD does the rest',
    ],
    quiz: {
      q: 'A release is broken. What is the calm way back when you use Argo CD?',
      of: ['Edit the running containers by hand', 'Undo the change in Git', 'Delete the cluster'],
      a: 1,
    },
    next: 'undone',
    more: ['Argo CD’s documentation', 'https://argo-cd.readthedocs.io/en/stable/'],
  },
  {
    id: 'monitoring',
    name: 'Monitoring',
    title: 'What is monitoring?',
    problem: 'A customer writes that the shop has been slow since yesterday. You had no idea.',
    is: '**Monitoring** collects numbers from everything that runs, such as how many requests fail and how long they take. **Prometheus** is a common program that collects them, and **Grafana** draws them. An **alert** wakes a person when a number gets bad. **Logs** are the notes a program writes about what it does.',
    words: [
      ['Metric', 'a number over time, such as failed requests per second'],
      ['Log', 'a line of text about one thing that happened'],
      ['Alert', 'a rule that calls somebody'],
    ],
    state: { watch: false, slow: false },
    acts: [
      [(s) => (s.slow ? 'Repair the shop' : 'Make the shop slow'), (s) => ({ slow: !s.slow })],
      [(s) => (s.watch ? 'Take monitoring away' : 'Add monitoring'), (s) => ({ watch: !s.watch })],
    ],
    show: (s) => ({
      boxes: [
        visitors(!s.slow, s.slow ? 'wait 8 seconds' : 'get their page at once'),
        { name: 'The shop', chips: [ok('running')], note: 'says that it is fine' },
        {
          name: 'You',
          bad: s.slow && s.watch,
          note: !s.watch ? 'know nothing' : s.slow ? 'pager: pages take 8 s' : 'graphs look normal',
        },
      ],
      say: s.slow
        ? s.watch
          ? 'You know before the first customer writes. Now you can look for the cause.'
          : 'The program is running, so everything looks fine to you. Only the visitors know.'
        : 'All is well. Make it slow, with and without monitoring.',
    }),
    quiz: {
      q: 'A program is running. Does that mean visitors are happy?',
      of: ['Yes', 'No, it can run and still be slow or wrong'],
      a: 1,
    },
    next: 'median-asleep',
    more: ['Prometheus overview', 'https://prometheus.io/docs/introduction/overview/'],
  },
  {
    id: 'sre',
    name: 'SRE',
    title: 'What is SRE?',
    problem: 'Now you have all these parts, and any of them can fail. Whose job is it that people can buy a ticket?',
    is: '**Site reliability engineering** is the work of keeping a system good enough for the people who use it, while it keeps changing. You agree on how good is good enough, measure it, repair what breaks, and then change the system so that it does not break like that again. The tools are only the means.',
    words: [
      ['SLO', 'the goal, such as “99.9% of requests are good”'],
      ['Error budget', 'the part that may go wrong before you slow down and repair'],
      ['Incident', 'something is broken for users, and people are working on it'],
      ['On call', 'being the one whose phone rings'],
    ],
    state: { nines: 1 },
    acts: [
      ['Promise more', (s) => ({ nines: Math.min(3, s.nines + 1) })],
      ['Promise less', (s) => ({ nines: Math.max(0, s.nines - 1) })],
    ],
    show: (s) => {
      const [goal, may, say] = [
        ['99%', '7 hours', 'Easy to keep. Would you buy tickets there?'],
        ['99.9%', '43 minutes', 'Enough time for a person to wake up and repair one thing.'],
        ['99.99%', '4 minutes', 'Too short for a person. The system has to repair itself.'],
        ['99.999%', '26 seconds', 'Very expensive, and few visitors could tell the difference.'],
      ][s.nines];
      return {
        boxes: [
          { name: 'You promise', note: `${goal} good` },
          { name: 'So in 30 days', note: `it may be down for ${may}` },
        ],
        say,
      };
    },
    quiz: {
      q: 'What is an error budget?',
      of: ['Money for repairs', 'How much may go wrong before the promise is broken', 'The number of bugs in the code'],
      a: 1,
    },
    next: 'burn',
    more: ['Google’s SRE book, free to read', 'https://sre.google/sre-book/table-of-contents/'],
  },
];
export const step = (id) => STEPS.find((s) => s.id === id);
