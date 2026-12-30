// The experiments. Each one asks for a prediction, then runs the real thing.
//
//   scn(k)     builds the scenario from the knob settings
//   predict    draw a curve, pick an answer, or give a number
//   tell(r)    what happened, written from this run's own numbers
//   expect(r)  the claim the text makes, checked by `npm test`
//
// r.at(key, t) and r.span(key, a, b) read the main run; r.vs[i] reads a comparison.

import { shuffle } from './shuffle.js';

const cfg = (apps = {}, infra = {}) => ({ do: 'config', apps, infra });
const set = (path, val) => ({ do: 'patch', path, val });
const at = (t, a) => ({ at: t, ...a });
const pc = (x) => `${Math.round(x * 100)}%`;
const ms = (x) => (x >= 1000 ? `${(x / 1000).toFixed(1)} s` : `${Math.round(x)} ms`);
const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const door = (engine, d = {}, apps = {}) => ({ do: 'config', door: { engine, ...d }, apps });
const PROXY = { nginx: 'NGINX', traefik: 'Traefik' };
const noBuying = { do: 'users', checkoutShare: 0 };
const bigDb = { db_instance_class: 'db.r7g.2xlarge' };

export const EXPERIMENTS = [
  {
    id: 'slowest-one-percent',
    title: 'What the slowest 1% are waiting for',
    secs: 120,
    focus: ['web', 'checkout', 'pay'],
    ask: 'Half of Nightjar’s visitors get their page in about 20 ms. The slowest one in a hundred waits around 350 ms. What are those slow ones waiting for?',
    scene:
      'Everything is healthy. Nine visitors in ten look at an event page. One in ten buys a ticket, which means asking the payment company to charge a card.',
    predict: {
      type: 'choice',
      options: ['The database', 'Busy web servers', 'The payment company', 'Bad luck: random network delay'],
      answer: 2,
    },
    scn: (k) => ({ events: [at(40, { do: 'pay', slow: k.pay })] }),
    knobs: {
      pay: { label: 'Payment company, from 0:40', of: [2, 1, 4], say: (v) => (v === 1 ? 'normal' : `${v}x slower`) },
    },
    chart: {
      keys: [
        ['user.p99', 'slowest 1%'],
        ['user.p50', 'median'],
      ],
      unit: 'ms',
    },
    tell: (r) =>
      `At 0:40 the payment company became twice as slow. The slowest 1% went from ${ms(r.at('user.p99', 30))} to ${ms(r.at('user.p99', 90))}. The median stayed at ${ms(r.at('user.p50', 90))}, because the visitor in the middle never pays for anything.`,
    why: [
      'A percentile is not a kind of server. It is a kind of visitor. Only one visitor in ten calls the payment company, so that call cannot move the median. It owns almost everything above the 90th percentile.',
      'So "make p99 faster" is never one project. First find out **who** is up there, then which step only they take.',
    ],
    real: [
      ['trace buy --slow', 'One purchase, span by span. Compare it with `trace browse`.'],
      ['query service:latency_p99_ms:5m', 'The slow tail of each service on its own.'],
    ],
    quiz: {
      q: 'You make the database twice as fast. What happens to the site’s p99?',
      of: [
        [
          'It hardly changes',
          'Yes. The slow 1% are buyers waiting for a card to be charged. The database is a few milliseconds of their 350.',
        ],
        [
          'It is about half of what it was',
          'That would need the slow visits to spend their time in the database. They spend it waiting for a card to be charged.',
        ],
        [
          'It gets worse, as more people get through',
          'Nobody was waiting for the database, so no more get through than before.',
        ],
      ],
      a: 0,
    },
    expect: (r) =>
      r.at('user.p99', 90) > 1.6 * r.at('user.p99', 30) && Math.abs(r.at('user.p50', 90) - r.at('user.p50', 30)) < 3,
  },
  {
    id: 'dns-move',
    title: 'Moving house without telling everyone',
    secs: 600,
    focus: ['edge'],
    ask: 'At 1:00 you point www.nightjar.example at a new load balancer, the machine that receives all visitors, and switch the old one off. The DNS record has a TTL of 300 seconds. Draw the share of visitors who still go to the old address.',
    scene:
      'A TTL is how long everyone’s resolver may keep an answer before asking again. Nothing tells them the answer changed.',
    predict: {
      type: 'draw',
      key: 'stale',
      unit: '%',
      max: 1,
      known: 60,
      label: 'visitors sent to an address where nobody answers',
    },
    scn: (k) => ({ setup: [cfg({}, { dns_ttl: k.ttl })], events: [at(60, { do: 'dns' })] }),
    knobs: { ttl: { label: 'TTL', of: [300, 60, 30], say: (v) => `${v} s` } },
    chart: { keys: [['stale', 'still going to the old address']], unit: '%' },
    tell: (r) =>
      `At first nobody knew: right after the switch ${pc(r.at('stale', 63))} still went to the old address. Then it fell in a straight line, to ${pc(r.at('stale', 210))} halfway through the TTL. It never quite reached zero: about ${pc(r.at('stale', 500))} were still lost at the end.`,
    why: [
      'Each resolver looked the name up at a different moment, so their copies expire evenly over the next 300 seconds. Hence a line, not a cliff. The last few per cent are clients that ignore TTLs: old runtimes, home routers, connections that stay open for hours.',
      'The fix happens **before** the move. Lower the TTL to 30 seconds, wait out the old TTL, then switch, and keep the old address answering for a day.',
    ],
    real: [
      ['dig www.nightjar.example', 'The number after the name is the TTL.'],
      ['aws route53 list-resource-record-sets', 'The record as your DNS provider has it.'],
    ],
    quiz: {
      q: 'The TTL is 3,600 s. You lower it to 30 s and move the site one minute later. How long can visitors be lost?',
      of: [
        [
          'About an hour',
          'Yes. Resolvers that asked just before you lowered it were told they may keep the answer for an hour. The new TTL only reaches them when the old one runs out.',
        ],
        [
          'About a minute',
          'Only those who ask after the change hear of the 30 seconds. The others were told an hour, and they keep to it.',
        ],
        [
          'About 30 seconds',
          'That is true for everybody who asked after you lowered it. The others still have an hour on their clock.',
        ],
      ],
      a: 0,
    },
    expect: (r) =>
      r.at('stale', 63) > 0.95 &&
      Math.abs(r.at('stale', 210) - 0.5) < 0.06 &&
      r.at('stale', 500) > 0 &&
      r.at('stale', 500) < 0.05,
  },
  {
    id: 'refused-or-silent',
    title: 'Refused, or silence?',
    secs: 120,
    focus: ['checkout', 'db', 'web'],
    ask: 'The database can vanish in two ways. Either its process stops, and the machine answers every connection with "refused". Or a firewall rule changes, and packets disappear without an answer. Which one keeps the checkout pods busier?',
    scene:
      'In both cases the database is unreachable and nobody can buy a ticket. The only difference is whether anyone says so.',
    predict: {
      type: 'choice',
      options: [
        'Refused: every failure costs extra work',
        'Silence: every failure costs waiting',
        'The same: no database is no database',
      ],
      answer: 1,
    },
    scn: (k) => ({
      setup: [cfg({ web: { timeout: k.timeout }, checkout: { timeout: k.timeout }, catalog: { timeout: k.timeout } })],
      events: [
        at(
          30,
          k.how === 'silent'
            ? { do: 'aws', key: 'db_allow_from_nodes', val: false, who: 'platform-bot' }
            : set('db.downUntil', 1e9),
        ),
      ],
    }),
    knobs: {
      how: {
        label: 'The database',
        of: ['silent', 'refused'],
        say: (v) => (v === 'silent' ? 'says nothing' : 'refuses'),
      },
      timeout: { label: 'Timeouts', of: [2000, 500, 10000], say: (v) => ms(v) },
    },
    versus: [{ label: 'refused', k: { how: 'refused' } }],
    chart: { keys: [['checkout.busy', 'silence']], unit: '%', max: 1, label: 'checkout workers in use' },
    tell: (r) =>
      `With silence, ${pc(r.at('checkout.busy', 100))} of checkout’s workers were taken, up from ${pc(r.at('checkout.busy', 20))}. With "refused", ${pc(r.vs[0].at('checkout.busy', 100))}. The same database was missing. In one case checkout was mostly idle, in the other it was full and turning people away.`,
    why: [
      '"Refused" is an answer. It takes a millisecond, the worker reports an error, and it moves on. Silence has no answer, so the worker holds its place, its memory and its connection until **its own** timeout runs out.',
      'That makes your timeouts part of your capacity. It is also your first clue in an incident: `connection refused` means the machine is there and the process is not. `i/o timeout` means something on the way is eating packets, usually a security group, a network policy or a route.',
    ],
    real: [
      ['nc -zv db 5432', 'Refused comes back at once. A dropped packet hangs.'],
      ['aws ec2 describe-security-groups', 'Security groups drop silently. They never refuse.'],
    ],
    quiz: {
      q: 'Logs say `dial tcp 10.0.20.15:5432: i/o timeout`. What do you check first?',
      of: [
        [
          'Whether something drops the packets',
          'Yes: security groups, network policies, routes. Only a path that drops packets is silent.',
        ],
        [
          'Whether PostgreSQL has crashed',
          'A crashed process on a machine that is running refuses at once. You would read “connection refused”.',
        ],
        [
          'Whether the password is right',
          'A wrong password is a polite, fast error. To give it, the database has to be reached first.',
        ],
      ],
      a: 0,
    },
    expect: (r) => r.at('checkout.busy', 100) > 0.9 && r.vs[0].at('checkout.busy', 100) < 0.3,
  },
  {
    id: 'ten-questions',
    title: 'How often do you ask for an address?',
    secs: 60,
    focus: ['checkout', 'pay'],
    ask: 'Checkout opens a connection to api.payments.example. First it has to look up the address. How many DNS questions leave the pod for that one lookup?',
    scene:
      'These are the default DNS settings of a Kubernetes pod on AWS: Kubernetes adds three endings to a name, and the machine adds a fourth. The name is correct and the answer is not in any cache.',
    predict: {
      type: 'number',
      unit: 'questions',
      min: 1,
      max: 50,
      log: true,
      start: 2,
      whole: true,
      truth: (r) => avg(r.span('dns.outside', 30, 60)) / avg(r.span('pay.arr', 30, 60)),
    },
    scn: (k) => ({ setup: [set('coredns.ndots', k.ndots)] }),
    knobs: { ndots: { label: 'ndots in resolv.conf', of: [5, 2], say: (v) => v } },
    versus: [{ label: 'ndots set to 2', k: { ndots: 2 } }],
    chart: {
      keys: [['dns.outside', 'ndots 5, the default']],
      unit: '',
      label: 'DNS questions per second, for 30 payments a second',
    },
    tell: (r) =>
      `${Math.round(avg(r.span('dns.outside', 30, 60)) / avg(r.span('pay.arr', 30, 60)))}. The pod asks for the name with four endings that do not exist, then for the real one, and each time for an IPv4 **and** an IPv6 address. Thirty payments a second become ${Math.round(avg(r.span('dns.outside', 30, 60)))} questions a second.`,
    why: [
      'A pod’s resolver has a list of endings to try, so that `catalog` can mean `catalog.default.svc.cluster.local`. The setting `ndots:5` says: if a name has fewer than five dots, try the endings **first**. `api.payments.example` has two dots. So the pod asks for `api.payments.example.default.svc.cluster.local`, is told it does not exist, and works its way down the list.',
      'You do not notice at small scale. At large scale, CoreDNS is one of the first things to fall over, and then every service fails at once with errors that name everything except DNS. A dot at the end of the name, `api.payments.example.`, skips the list completely.',
    ],
    real: [
      ['kubectl exec deploy/checkout -- cat /etc/resolv.conf', 'The search list and `ndots`, as the pod sees them.'],
    ],
    quiz: {
      q: 'Which of these names needs the fewest questions from a pod with default settings?',
      of: [
        [
          'api.payments.example. (dot at the end)',
          'Yes. The dot means “this name is complete”. No endings are tried: one question for IPv4 and one for IPv6.',
        ],
        [
          'api.payments.example (no dot)',
          'It has two dots, and the default asks for five. So every ending is tried first, and the real name last.',
        ],
        [
          'payments.shop (another namespace)',
          'The first ending gives `payments.shop.default.svc…`, which does not exist. The second one is right, so it needs twice as many questions.',
        ],
      ],
      a: 0,
    },
    expect: (r) =>
      Math.abs(avg(r.span('dns.outside', 30, 60)) / avg(r.span('pay.arr', 30, 60)) - 10) < 0.01 &&
      Math.abs(avg(r.vs[0].span('dns.outside', 30, 60)) / avg(r.vs[0].span('pay.arr', 30, 60)) - 2) < 0.01,
  },

  {
    id: 'half-busy',
    title: 'Half busy, and already throttled',
    secs: 150,
    focus: ['catalog'],
    ask: 'Each catalog pod may use half a CPU core and on average uses a quarter of a core. At 1:00 the limit is removed. What happens to the slowest 1% of catalog requests?',
    scene:
      'The dashboard says CPU is at 50% of the limit. Nothing else changes: same traffic, same code, same machines.',
    predict: {
      type: 'choice',
      options: ['Nothing. Half the CPU was free anyway', 'A little faster, maybe 10%', 'More than twice as fast'],
      answer: 2,
    },
    scn: (k) => ({
      setup: [
        cfg({ catalog: { cpuLimit: 500 } }),
        { do: 'argo', app: 'catalog', op: 'off' },
        { do: 'users', rps: k.rps },
      ],
      events: [at(60, { do: 'resize', app: 'catalog', patch: { cpuLimit: k.to } })],
    }),
    knobs: {
      to: { label: 'From 1:00, limit', of: [0, 1000, 500], say: (v) => (v ? `${v / 1000} core` : 'none') },
      rps: { label: 'Traffic', of: [300, 450], say: (v) => `${v}/s` },
    },
    chart: {
      keys: [
        ['catalog.p99', 'slowest 1%'],
        ['catalog.p50', 'median'],
      ],
      unit: 'ms',
    },
    tell: (r) =>
      `p99 went from ${ms(r.at('catalog.p99', 50))} to ${ms(r.at('catalog.p99', 140))}. Before the change, ${pc(r.at('catalog.thr', 50))} of all 100 ms slices were being throttled, on pods that looked half idle.`,
    why: [
      'A CPU limit is not a speed. It is an allowance per 100 ms slice. Half a core means 50 ms of work per slice, shared by every thread. Ten requests arriving together, running on four cores, burn that in about 12 ms of real time, and then the whole pod is **stopped** until the next slice.',
      'Your graph averages over 15 seconds or more, which is 150 slices. The stalls are inside the average. Requests tell the scheduler what you need; limits only take away.',
    ],
    real: [
      [
        'kubectl exec deploy/catalog -- cat /sys/fs/cgroup/cpu.stat',
        '`nr_throttled` divided by `nr_periods` is the number to watch.',
      ],
      ['query service:cpu_throttled_ratio:5m', 'The same thing over time.'],
    ],
    quiz: {
      q: 'A pod uses 40% of its CPU limit and has a bad p99. What do you look at next?',
      of: [
        [
          'How often it is throttled',
          'Yes. Average use cannot rule throttling out. The kernel counts throttled slices for you.',
        ],
        [
          'Its memory, as the CPU is fine',
          'At 40% on average the CPU can still be stopped many times a second. Short of memory, it would be killed, not slow.',
        ],
        [
          'Its network, as the CPU is fine',
          'Perhaps later. First look at how often it is throttled, because 40% on average does not rule that out.',
        ],
      ],
      a: 0,
    },
    expect: (r) => r.at('catalog.p99', 140) < 0.5 * r.at('catalog.p99', 50) && r.at('catalog.util', 50) < 0.6,
  },
  {
    id: 'leak',
    title: 'The heartbeat of a memory leak',
    secs: 900,
    focus: ['catalog'],
    ask: 'A new catalog release leaks 90 MiB of memory a minute. Its container may use 512 MiB. Draw the memory of the hungriest pod over the next fifteen minutes.',
    scene: 'The release goes out at 0:10. It passes every test, because no test runs for five minutes.',
    predict: {
      type: 'draw',
      key: 'catalog.mem',
      unit: 'MiB',
      max: 700,
      known: 60,
      label: 'memory of the largest catalog pod',
    },
    scn: (k) => ({
      setup: [cfg({ catalog: { memLimit: k.limit } })],
      events: [
        at(10, {
          do: 'merge',
          author: 'dana',
          msg: 'Keep recently viewed events in memory',
          apps: { catalog: { image: '4.4.0' } },
        }),
      ],
    }),
    knobs: { limit: { label: 'Memory limit', of: [512, 1024], say: (v) => `${v} MiB` } },
    chart: { keys: [['catalog.mem', 'largest catalog pod']], unit: 'MiB' },
    tell: (r) =>
      `It climbs to the limit, the kernel kills it, and it starts again: a sawtooth. By the end there had been ${Math.round(r.at('restarts', 890))} restarts. Visitors barely noticed at first, because pods restart one or two at a time and the others cover for them.`,
    why: [
      'Memory is not like CPU. A container that wants too much CPU is slowed down. A container that wants too much memory is **killed**, by the kernel, with no chance to clean up. Kubernetes reports it as `OOMKilled` with exit code 137, which is 128 plus signal 9.',
      'Doubling the limit does not fix a leak. It doubles the time between kills. The dangerous part is the back-off: each quick crash doubles the wait before the next start, up to five minutes.',
    ],
    real: [
      ['kubectl get pods', 'Look at RESTARTS, not only STATUS.'],
      [
        'kubectl describe pod <name>',
        '`Last State: OOMKilled` survives the restart. The logs of the dead container do not explain it.',
      ],
      ['kubectl top pods -l app=catalog', 'Memory now. A leak needs the graph, not the number.'],
    ],
    quiz: {
      q: 'A pod restarts with exit code 137 and its logs end mid-sentence. What happened?',
      of: [
        [
          'It was killed, most likely for memory',
          'Yes. 137 is 128 + 9: SIGKILL. A process cannot log anything about a SIGKILL, so the log simply stops.',
        ],
        [
          'It crashed on an error that nobody caught',
          'Then the error would be the last thing in the log, and the exit code would be 1.',
        ],
        [
          'Its liveness probe failed three times',
          'Then it is asked to stop first, and the events say so. The log would usually end with a goodbye.',
        ],
      ],
      a: 0,
    },
    expect: (r) => {
      const s = r.span('catalog.mem', 60, 900);
      let drops = 0;
      for (let i = 1; i < s.length; i++) if (s[i] < s[i - 1] * 0.75) drops++;
      return drops >= 2 && Math.max(...s) <= 512.5 && r.at('restarts', 890) >= 8;
    },
  },
  {
    id: 'moving-disk',
    title: 'The disk that moved house',
    secs: 1500,
    focus: ['nodes', 'catalog'],
    ask: 'Someone left debug mode on, and catalog pods are writing a file for every request. One machine’s disk is at 80%. Kubernetes will protect the machine when it reaches 85%. Then what?',
    scene: 'Three machines, each running two catalog pods. The other two disks are at 70% and 62%.',
    predict: {
      type: 'choice',
      options: [
        'Kubernetes deletes the files and everything carries on',
        'The pods move to the other two machines, and it settles',
        'The pods move, and take the problem with them',
      ],
      answer: 2,
    },
    scn: (k) => ({
      setup: [
        cfg({ catalog: { logLevel: k.level } }),
        set('nodes.0.disk', 80),
        set('nodes.1.disk', 70),
        set('nodes.2.disk', 62),
      ],
    }),
    knobs: { level: { label: 'Catalog logs', of: ['debug', 'info'], say: (v) => v } },
    chart: {
      keys: [
        ['disk.a', 'machine in zone a'],
        ['disk.b', 'zone b'],
        ['disk.c', 'zone c'],
      ],
      unit: '%100',
      max: 100,
      table: true,
      marks: [[85, 'eviction at 85%']],
    },
    tell: (r) => {
      const n = ['a', 'b', 'c'].filter((z) => {
        const s = r.span(`disk.${z}`, 0, 1500);
        return s.some((v, i) => i && v < s[i - 1] - 20);
      }).length;
      return `One machine evicted its pods. They restarted on the others and kept writing, so the next disk filled faster than the first. ${n} of the 3 machines went through it, and at the worst moment ${Math.round(Math.max(...r.span('pending', 0, 1500)))} pods had nowhere to run.`;
    },
    why: [
      'Eviction is Kubernetes protecting the **machine**, not your service. A real one first deletes images nobody uses, then removes pods until there is room, starting with the ones that take the most, and new pods stay away for five minutes. Our simulator is blunter and removes them all. The scheduler then does its job and finds the pods a new home.',
      'If the pods are the cause, you have just moved the cause. And each move leaves fewer machines doing more work. When a failure hops from node to node, stop looking at nodes and look at what is hopping.',
    ],
    real: [
      ['ssh <node> df -h', 'What the kubelet sees. It acts when less than 15% is free.'],
      ['kubectl get events', '`Evicted` and `EvictionThresholdMet` tell the story in order.'],
      ['kubectl describe node <node>', 'Look for the DiskPressure condition and its taint.'],
    ],
    quiz: {
      q: 'Pods keep getting evicted from different nodes, one after another. What is the most useful question?',
      of: [
        [
          'What do the evicted pods have in common?',
          'Yes. A bad node fails alone. A bad workload takes a new node down each time it lands.',
        ],
        [
          'Which of the nodes has the faulty disk?',
          'Several nodes in a row rarely break by chance. Something is travelling between them.',
        ],
        ['How large would the disks have to be?', 'That buys time. What is filling them fills the bigger ones too.'],
      ],
      a: 0,
    },
    expect: (r) =>
      ['a', 'b', 'c'].filter((z) => {
        const s = r.span(`disk.${z}`, 0, 1500);
        return s.some((v, i) => i && v < s[i - 1] - 20);
      }).length >= 2,
  },

  {
    id: 'knee',
    title: 'The knee',
    secs: 300,
    focus: ['web'],
    ask: 'Traffic climbs in a straight line, from 300 to about 1,000 requests a second over five minutes. The web pods can handle about 1,000. Draw what the slowest 1% of visitors feel.',
    scene:
      'Nothing breaks and nothing is deployed. There is simply more and more to do, until there is exactly as much as the system can take.',
    predict: { type: 'draw', key: 'user.p99', unit: 'ms', max: 1000, known: 20, label: 'time the slowest 1% wait' },
    scn: (k) => ({
      setup: [
        noBuying,
        cfg(
          { catalog: { replicas: 9 }, checkout: { replicas: 2 }, web: { replicas: k.pods } },
          { ...bigDb, node_count: 4 },
        ),
      ],
      events: [at(0, { do: 'surge', x: 3.45, ramp: 300 })],
    }),
    knobs: { pods: { label: 'Web pods', of: [6, 8, 10], say: (v) => v } },
    chart: { keys: [['user.p99', 'slowest 1%']], unit: 'ms' },
    under: { keys: [['web.util', 'web CPU']], unit: '%', max: 1 },
    tell: (r) =>
      `At half load the slowest 1% waited ${ms(r.at('user.p99', 90))}. At about 70% they waited ${ms(r.at('user.p99', 165))}. In the last minute it went past ${ms(Math.max(...r.span('user.p99', 240, 300)))}. The load was a straight line. The wait was not.`,
    why: [
      'Requests do not arrive evenly. They bunch. While there is spare capacity, a bunch is absorbed. As the spare shrinks, each bunch is still being cleared when the next arrives, and waits pile onto waits. For one worker the average wait is `load / (1 - load)`: at 50% you wait one job’s time, at 90% nine, at 99% ninety-nine.',
      'So the last 20% of a server is not capacity you own. It is the shock absorber. That is why sensible autoscaling targets sit at 50 to 70%.',
    ],
    real: [
      ['query service:cpu_utilisation:1m', 'Where you are on the curve.'],
      [
        'query service:queue_length:1m',
        'The early warning. A queue that is ever longer than zero for long is the knee.',
      ],
    ],
    quiz: {
      q: 'A service runs at 90% and feels fine. Traffic grows by 5%. What happens to waiting time?',
      of: [
        [
          'It roughly doubles',
          'Yes. 0.9 / 0.1 = 9. At 94.5% it is 0.945 / 0.055 = 17. Five per cent more traffic, twice the wait.',
        ],
        [
          'It grows by about 5%',
          'Work grows by 5%. What is left free shrinks by almost half, and waiting depends on what is free.',
        ],
        [
          'It stays, up to 100%',
          'Visitors do not come evenly. Close to 100% there is no quiet moment in which a queue could empty.',
        ],
      ],
      a: 0,
    },
    expect: (r) => {
      const a = r.at('user.p99', 90);
      const b = r.at('user.p99', 165);
      const c = Math.max(...r.span('user.p99', 240, 300));
      return a < 140 && b < 260 && c > 3 * b;
    },
  },
  {
    id: 'slow-or-down',
    title: 'Slow is worse than down',
    secs: 200,
    focus: ['pay', 'checkout', 'web'],
    ask: 'Only buyers use the payment company. It can fail in two ways: go completely down, or answer every call after 8 seconds. Which one stops people from merely **looking** at events?',
    scene: 'Nobody set timeouts on these calls. That is the default in a surprising number of HTTP libraries.',
    predict: {
      type: 'choice',
      options: ['Down', 'Slow', 'Neither. Looking at events never touches payments', 'Both'],
      answer: 1,
    },
    scn: (k) => ({
      setup: [
        cfg({ web: { timeout: k.timeout, retries: 0 }, checkout: { timeout: k.timeout, retries: 0, queueMax: 400 } }),
      ],
      events: [at(30, k.how === 'slow' ? { do: 'pay', slow: 45 } : { do: 'pay', down: true })],
    }),
    knobs: {
      how: { label: 'Payment company', of: ['slow', 'down'], say: (v) => v },
      timeout: { label: 'Our timeout', of: [30000, 2000, 1000], say: (v) => (v > 20000 ? 'none (30 s)' : ms(v)) },
    },
    versus: [{ label: 'down', k: { how: 'down' } }],
    chart: { keys: [['browse', 'slow']], unit: '%', max: 1, label: 'event pages that load' },
    tell: (r) =>
      `With payments down, ${pc(r.vs[0].at('browse', 180))} of event pages still loaded. With payments slow, ${pc(r.at('browse', 180))} did. Every web worker (${pc(r.at('web.busy', 180))} of them) was standing still, holding the hand of a buyer.`,
    why: [
      'Web pods have 192 workers between them. Little’s law says how many are busy: arrivals per second times seconds each one stays. Thirty buyers a second times 8 seconds is 240. There are only 192, so there is nobody left to serve a simple page.',
      'A dependency that is down gives your workers back at once. A slow one keeps them. This is why every call needs a timeout, and why the timeout matters more than the retry.',
    ],
    real: [
      ['query service:workers_busy:1m', 'Saturation of workers, not CPU. CPU looks wonderfully idle here.'],
      ['edit apps/web/values.yaml env.UPSTREAM_TIMEOUT_MS=1000', 'The cheapest fix in this whole course.'],
    ],
    quiz: {
      q: 'You get 50 calls a second and each takes 200 ms. How many workers are busy on average?',
      of: [
        [
          '10',
          'Yes. 50 per second times 0.2 seconds is 10. If the calls start taking 2 seconds you need 100, with no change in traffic at all.',
        ],
        ['50', 'That would be right if each call took a whole second. They take a fifth of one.'],
        ['250', 'Multiply the calls by their time in seconds: 50 × 0.2, not 50 / 0.2.'],
      ],
      a: 0,
    },
    expect: (r) => r.at('browse', 180) < 0.2 && r.vs[0].at('browse', 180) > 0.95,
  },
  {
    id: 'bigger-pool',
    title: 'More connections, more throughput?',
    secs: 240,
    focus: ['db', 'catalog'],
    ask: 'The database is overloaded and pages are failing. Each pod keeps 10 connections to it. A colleague suggests 20, so that twice as many queries can run at once. What happens to pages?',
    scene: 'The database has 2 CPU cores, both flat out. Pods give up on a query after 1 second.',
    predict: { type: 'choice', options: ['More pages succeed', 'No difference', 'Fewer pages succeed'], answer: 2 },
    scn: (k) => ({
      setup: [
        cfg({ catalog: { pool: k.pool }, checkout: { pool: k.pool } }, { db_max_connections: 400 }),
        set('redis.max', 0.62),
      ],
    }),
    knobs: { pool: { label: 'Connections per pod', of: [20, 10, 5], say: (v) => v } },
    versus: [
      { label: '10 per pod', k: { pool: 10 } },
      { label: '5 per pod', k: { pool: 5 } },
    ],
    chart: { keys: [['good', '20 per pod']], unit: '%', max: 1, min: 0.6, label: 'good requests' },
    tell: (r) =>
      `With 20 connections ${pc(avg(r.span('good', 120, 240)))} of requests were good. With 10, ${pc(avg(r.vs[0].span('good', 120, 240)))}. With 5, ${pc(avg(r.vs[1].span('good', 120, 240)))}. A query took ${ms(r.at('db.p50', 200))} with 20 connections and ${ms(r.vs[1].at('db.p50', 200))} with 5.`,
    why: [
      'Two cores run two queries at a time. Everyone else who is "connected" is in a queue that you cannot see. More connections do not make the database faster, they make the queue longer: 217 people in line for the same two tills.',
      'And once the line takes longer than your 1 second timeout, the database spends its time answering people who have already left. A small pool keeps the line short enough that the work still counts.',
    ],
    real: [
      ['psql "select * from pg_stat_activity"', 'Count the active rows. Far more than your cores means a queue.'],
      ['psql "show max_connections"', 'The ceiling, shared by every pod you will ever add.'],
    ],
    quiz: {
      q: 'A 4-core database is at 100% CPU with 150 active queries. Which change is most likely to help right now?',
      of: [
        ['Let fewer queries in at once', 'Yes. Only less work, or cheaper work, gets a saturated CPU back.'],
        [
          'Raise `max_connections` on the database',
          'Then more queries share the same four cores, and each of them takes longer.',
        ],
        [
          'Add more pods, to share the work',
          'The pods are not what is full. More of them send more queries to the same four cores.',
        ],
      ],
      a: 0,
    },
    expect: (r) =>
      avg(r.span('good', 120, 240)) + 0.04 < avg(r.vs[0].span('good', 120, 240)) &&
      avg(r.vs[0].span('good', 120, 240)) < avg(r.vs[1].span('good', 120, 240)),
  },

  {
    id: 'one-connection',
    title: 'Twice the pods, the same hot one',
    secs: 200,
    focus: ['web', 'catalog'],
    ask: 'Web talks to catalog over gRPC, and one catalog pod is flat out. At 1:00 you go from 6 catalog pods to 10. Draw how busy the **busiest** catalog pod is.',
    scene: 'On average the catalog pods are 70% busy, so there is room. It just is not where the work is.',
    predict: {
      type: 'draw',
      key: 'catalog.hot',
      unit: '%',
      max: 1.1,
      known: 60,
      label: 'CPU of the busiest catalog pod',
    },
    scn: (k) => ({
      setup: [
        cfg({ web: { grpc: k.by === 'connection' }, catalog: { image: '4.5.0' } }),
        { ...noBuying, rps: 180 },
        { do: 'argo', app: 'catalog', op: 'off' },
      ],
      events: [at(60, { do: 'set', app: 'catalog', patch: { replicas: 10 } })],
    }),
    knobs: {
      by: {
        label: 'Who picks the pod',
        of: ['connection', 'request'],
        say: (v) => (v === 'connection' ? 'the Service, once per connection' : 'a proxy, for every request'),
      },
    },
    versus: [{ label: 'picked for every request', k: { by: 'request' } }],
    chart: {
      keys: [['catalog.hot', 'picked once per connection']],
      unit: '%',
      max: 1.1,
      label: 'CPU of the busiest catalog pod',
    },
    tell: (r) =>
      `The busiest pod was at ${pc(r.at('catalog.hot', 50))} before and ${pc(r.at('catalog.hot', 190))} after. The average fell to ${pc(r.at('catalog.util', 190))}, because the new pods got nothing at all. The slowest 1% of pages took ${ms(r.at('user.p99', 190))}. With a choice for every request: ${pc(r.vs[0].at('catalog.hot', 190))} busy and ${ms(r.vs[0].at('user.p99', 190))}.`,
    why: [
      'A Kubernetes Service works at **layer 4**. It sees connections, not requests, and it chooses once: when the connection opens. HTTP/1.1 clients open many, so it evens out. gRPC opens one, keeps it for hours and sends everything down it. Six web pods made six choices, some of them the same one, and new pods were not there to be chosen.',
      'A **layer 7** proxy reads the requests inside the connection and chooses again for each. That is the first job of NGINX, Traefik and every service mesh. Without one: let the client balance, or close connections every few minutes on purpose.',
    ],
    real: [
      ['kubectl top pods -l app=catalog', 'One hot pod among bored ones is the signature.'],
      [
        'edit apps/web/values.yaml env.CATALOG_GRPC=false',
        'In the simulator, plain HTTP. In real life, a proxy or client-side balancing.',
      ],
    ],
    quiz: {
      q: 'You restart all the web pods and the load is suddenly even. Is it fixed?',
      of: [
        [
          'For now. They got luckier this time',
          'Yes. They reconnected, and restarting rolls the dice again. The next restart, or the next scale-up, rolls them once more.',
        ],
        [
          'Yes. The old connections were broken',
          'They worked well, that is why they were kept. New ones are spread by chance and then kept again.',
        ],
        [
          'No. Restarting web cannot change that',
          'It can: every new pod opens new connections, and they land somewhere else.',
        ],
      ],
      a: 0,
    },
    expect: (r) =>
      r.at('catalog.hot', 190) > 0.95 &&
      r.at('catalog.util', 190) < 0.55 &&
      r.vs[0].at('catalog.hot', 190) < 0.6 &&
      r.at('user.p99', 190) > 4 * r.vs[0].at('user.p99', 190),
  },
  {
    id: 'fifty-two-or-four',
    title: 'Two numbers for one crash',
    secs: 110,
    focus: ['gw', 'web'],
    ask: 'From here on, a proxy inside the cluster stands in front of the web pods. At 0:30 all six web processes crash at the same moment. Which error do visitors get?',
    scene: 'The proxy itself is healthy. It has three ways to say that something behind it is not: 502, 503 and 504.',
    predict: {
      type: 'choice',
      options: [
        '502, until the pods are back',
        '503, until the pods are back',
        '504, until the pods are back',
        'First 502, then 503',
      ],
      answer: 3,
    },
    scn: (k) => ({ setup: [door(k.engine, { timeout: 2 })], events: [at(30, { do: 'ill', kind: k.how, all: true })] }),
    knobs: {
      how: {
        label: 'The web pods',
        of: ['down', 'hang'],
        say: (v) => (v === 'down' ? 'crash' : 'accept, and never answer'),
      },
      engine: { label: 'The proxy', of: ['nginx', 'traefik'], say: (v) => PROXY[v] },
    },
    chart: {
      keys: [
        ['gw.502', '502'],
        ['gw.503', '503'],
        ['gw.504', '504'],
      ],
      unit: '%',
      max: 1,
      label: 'what visitors are told',
    },
    tell: (r) => {
      const n = (k) => r.span(k, 25, 110).filter((v) => v > 0.5).length;
      return `For ${n('gw.502')} seconds everyone got a 502. Then, with nothing repaired, it turned into a 503 for ${n('gw.503')} seconds. The crash was the same all along. What changed is what the proxy knew about it.`;
    },
    why: [
      '**502**: I had an address, I tried it, and what came back was not an answer. **503**: I have no address to try. **504**: I tried, they took it, and I got tired of waiting.',
      'So the number is a statement about the **path**, not about your code. It turned from 502 to 503 when readiness probes had failed three times and Kubernetes took the pods off the list. Set the first knob to "never answer" and the same story starts with 504.',
    ],
    real: [
      ['kubectl logs deploy/gateway --tail=8', 'NGINX prints which pods it tried and what each one said.'],
      ['kubectl get endpointslices', 'The proxy’s address book. Empty means 503.'],
    ],
    quiz: {
      q: 'Your site answers 503, at once, for every page. Where do you look first?',
      of: [
        [
          'Why no pod is ready',
          'Yes. Instant and everywhere means that nobody was asked. A Service whose label selector matches no pods looks exactly like this.',
        ],
        [
          'What the application logged',
          'The application was never asked, so its log is silent. That is a clue in itself.',
        ],
        ['Whether the timeouts are too short', 'A timeout takes time, and it gives 504. These come at once.'],
      ],
      a: 0,
    },
    expect: (r) =>
      r.at('gw.502', 40) > 0.95 && r.at('gw.503', 40) < 0.01 && r.at('gw.503', 60) > 0.95 && r.at('good', 95) > 0.98,
  },
  {
    id: 'quiet-rescue',
    title: 'The error nobody saw',
    secs: 90,
    focus: ['gw', 'web'],
    ask: 'One web pod out of six crashes at 0:30. Kubernetes needs about 25 seconds to notice. The proxy is NGINX, with nothing configured except where the pods are. How many visitors get an error in those 25 seconds?',
    scene:
      'NGINX deals pods out in turn, so every sixth request goes to the dead one. That pod’s machine is fine and refuses the connection at once.',
    predict: {
      type: 'choice',
      options: ['One in six', 'About one in fifty', 'Next to none', 'One in six, but only at first'],
      answer: 2,
    },
    scn: (k) => ({
      setup: [door(k.engine, k.tries === 'default' ? {} : { tries: k.tries })],
      events: [at(30, { do: 'ill', kind: 'down', i: 1 })],
    }),
    knobs: {
      engine: { label: 'The proxy', of: ['nginx', 'traefik'], say: (v) => PROXY[v] },
      tries: {
        label: 'Try another pod',
        of: ['default', 0, 2],
        say: (v) => (v === 'default' ? 'as it comes' : v ? `${v} times` : 'never'),
      },
    },
    versus: [{ label: 'Traefik, as it comes', k: { engine: 'traefik' } }],
    chart: { keys: [['bad', 'NGINX, as it comes']], unit: '%', max: 0.25, label: 'failed requests' },
    tell: (r) =>
      `With NGINX the worst second had ${(100 * Math.max(...r.span('bad', 30, 90))).toFixed(1)}% errors. With Traefik it was ${pc(Math.max(...r.vs[0].span('bad', 30, 90)))}, for ${r.vs[0].span('bad', 30, 90).filter((v) => v > 0.1).length} seconds. The same crash behind the same rules.`,
    why: [
      'NGINX comes with an opinion: if a pod refuses, ask the next one, and leave the broken one alone for ten seconds. Traefik comes without it: you add a `retry` middleware or a health check when you want one. Neither is wrong. What hurts is not knowing which you have.',
      'We measured this with the real programs before building it into the simulator: 0.0% with NGINX and 25% with Traefik, for one pod of four. With `retry` switched on, Traefik also has 0.0%. The lab is in `labs/front-door`.',
    ],
    real: [
      ['kubectl logs deploy/gateway --tail=12', 'Look for a line with two addresses. That visitor was rescued.'],
      ['kubectl exec deploy/gateway -- nginx -T', 'The whole configuration. The rescue is `proxy_next_upstream`.'],
    ],
    quiz: {
      q: 'A line in the NGINX log says `tried=10.0.1.5:8080, 10.0.2.9:8080 said=502, 200`. What did the visitor see?',
      of: [
        [
          'The page, after one failed attempt',
          'Yes. The commas are attempts. Your error rate looks perfect while a pod is broken, so count the attempts too, or you will find out when a second pod breaks.',
        ],
        [
          'An error page, because one pod said 502',
          'NGINX kept the 502 to itself and asked another pod. The last code is what the visitor got.',
        ],
        ['The error first, and then the page', 'A visitor gets one answer. NGINX waited until it had a good one.'],
      ],
      a: 0,
    },
    expect: (r) =>
      Math.max(...r.span('bad', 30, 90)) < 0.01 &&
      Math.max(...r.vs[0].span('bad', 30, 90)) > 0.15 &&
      r.vs[0].at('bad', 80) < 0.01,
  },
  {
    id: 'sixty-seconds',
    title: 'Sixty seconds of politeness',
    secs: 130,
    focus: ['gw', 'web', 'nodes'],
    ask: 'The same NGINX, still trying another pod when one fails. This time a whole machine loses power at 0:30, with a third of the web pods on it. What do the visitors sent there get?',
    scene:
      'A machine without power does not refuse. It does not say anything. And visitors close a page after about eight seconds.',
    predict: {
      type: 'choice',
      options: ['The page. NGINX tries another pod, as before', 'A 502, at once', 'Nothing, until they give up'],
      answer: 2,
    },
    scn: (k) => ({
      setup: [
        door(
          'nginx',
          { connect: k.connect },
          { web: { retries: 2, timeout: 300 }, catalog: { retries: 2, timeout: 300 } },
        ),
      ],
      events: [at(30, { do: 'killNode', i: 0 })],
    }),
    knobs: { connect: { label: 'Give up on a silent pod after', of: [60, 2, 0.5], say: (v) => `${v} s` } },
    versus: [{ label: 'after 0.5 s', k: { connect: 0.5 } }],
    chart: { keys: [['bad', 'after 60 s, the default']], unit: '%', max: 0.6, label: 'failed requests' },
    tell: (r) =>
      `${pc(r.at('gw.none', 45))} of visitors waited and left, for ${r.span('gw.none', 30, 130).filter((v) => v > 0.1).length} seconds. The rescue was there the whole time. It would have started after a minute, for people who had been gone for fifty seconds. With half a second instead of sixty, ${pc(r.vs[0].at('bad', 45))} of requests failed.`,
    why: [
      'A second attempt only begins when the first one ends, and silence never ends by itself. NGINX waits 60 seconds to connect and 60 seconds for an answer. Traefik waits 30 seconds to connect and, unless you say so, **forever** for an answer.',
      'Set the time to connect low: inside one network a second is a very long time. Set the time to answer a little above your slowest honest request. And keep the sum of all attempts shorter than your visitor’s patience.',
    ],
    real: [
      [
        'edit gateway/values.yaml timeouts.connectSeconds=1',
        '`proxy_connect_timeout` in NGINX, `dialTimeout` in Traefik.',
      ],
      ['kubectl logs deploy/gateway --tail=12', '499 is NGINX for "the visitor hung up first".'],
    ],
    quiz: {
      q: 'NGINX tries up to 3 pods and waits up to 5 seconds for each. The AWS load balancer in front gives up after 10. All pods hang. What do visitors get?',
      of: [
        [
          'A 504 from the load balancer after 10 s',
          'Yes. The outermost clock wins, and NGINX goes on working for nobody. Timeouts should get shorter as you go inwards.',
        ],
        [
          'A 504 from NGINX after 15 s, when all three failed',
          'NGINX would send it, but after 10 seconds nobody in front of it is listening any more.',
        ],
        ['The page from the third pod, a little late', 'All pods hang, so the third one has no page either.'],
      ],
      a: 0,
    },
    expect: (r) =>
      r.at('gw.none', 45) > 0.25 &&
      r.at('gw.none', 45) < 0.4 &&
      r.vs[0].at('gw.none', 45) < 0.02 &&
      r.vs[0].at('bad', 45) < 0.5 * r.at('bad', 45) &&
      r.at('bad', 110) < 0.02,
  },
  {
    id: 'fastest-is-broken',
    title: 'The broken pod is the fastest',
    secs: 120,
    focus: ['gw', 'web'],
    ask: 'The proxy sends each request to the pod with the fewest requests in progress. At 0:30 one web pod of six goes wrong: it answers every request with an error, within a millisecond. What share of all visitors get that error?',
    scene: 'The pod’s health check still says yes. It tests whether the process is alive, and it is.',
    predict: {
      type: 'number',
      min: 1,
      max: 100,
      start: 17,
      unit: '% of visitors',
      truth: (r) => 100 * avg(r.span('gw.500', 40, 110)),
    },
    scn: (k) => ({
      setup: [door('nginx', { lb: k.lb })],
      events: [at(30, { do: 'ill', kind: k.how, i: 1, slowMs: 900 })],
    }),
    knobs: {
      lb: {
        label: 'How a pod is picked',
        of: ['least', 'turn', 'two'],
        say: (v) => ({ least: 'fewest in progress', turn: 'in turn', two: 'the less busy of two' })[v],
      },
      how: {
        label: 'The sick pod',
        of: ['fail', 'slow'],
        say: (v) => (v === 'fail' ? 'fails at once' : 'takes 0.9 s'),
      },
    },
    versus: [{ label: 'in turn', k: { lb: 'turn' } }],
    chart: { keys: [['bad', 'fewest in progress']], unit: '%', max: 1, label: 'failed requests' },
    under: { keys: [['user.p50', 'median time']], unit: 'ms', label: 'median time of an answer' },
    tell: (r) =>
      `One pod of six, and ${pc(avg(r.span('gw.500', 40, 110)))} of all visitors. Dealt out in turn it would have been ${pc(avg(r.vs[0].span('gw.500', 40, 110)))}. Every dashboard about speed was delighted: the median went from ${ms(r.at('user.p50', 20))} to ${ms(r.at('user.p50', 80))}.`,
    why: [
      'A pod that fails in a millisecond is never busy, so it always looks like the best choice. Each new visitor is sent there because it got rid of the last one so quickly.',
      'Try the second knob before you blame the method: with one **slow** pod, "fewest in progress" is wonderful, and taking turns is the bad idea. So keep it, and pair it with something that notices errors. Let a 500 count as a failure (`http_500` in `proxy_next_upstream`), or make the health check ask for a real page. In our lab the real NGINX sent 78% of requests to a pod like this one, out of four.',
    ],
    real: [
      ['kubectl logs deploy/gateway --tail=20', 'One address beside almost every 500.'],
      ['edit gateway/values.yaml retry.on5xx=true', 'A 500 now means "ask another pod".'],
    ],
    quiz: {
      q: 'Error rate up, median latency **down**, and nobody deployed. What do you suspect?',
      of: [
        [
          'A pod that fails fast and attracts traffic',
          'Yes. Errors are often faster than answers. Always measure the latency of successful requests separately from the latency of failures.',
        ],
        [
          'A database that has become faster since then',
          'That would explain the latency. It would not explain the errors.',
        ],
        ['Fewer visitors, so that everything is quicker', 'That would not make errors more frequent.'],
      ],
      a: 0,
    },
    expect: (r) =>
      avg(r.span('gw.500', 40, 110)) > 0.5 &&
      Math.abs(avg(r.vs[0].span('gw.500', 40, 110)) - 1 / 6) < 0.02 &&
      r.at('user.p50', 80) < r.at('user.p50', 20),
  },
  {
    id: 'ten-percent-nowhere',
    title: 'Ten per cent to a typo',
    secs: 100,
    focus: ['gw', 'web'],
    ask: 'An HTTPRoute sends 90% of visitors to `web` and 10% to `web-next`. At 0:30 someone commits it with a typo: `web-nxt`, a Service that does not exist. The API server accepts it. What happens?',
    scene: 'Weights in an HTTPRoute are shares of requests. They have nothing to do with how many pods each side has.',
    predict: {
      type: 'choice',
      options: [
        'The gateway ignores it: everyone goes to web',
        'One visitor in ten gets an error',
        'The whole route is invalid: everyone gets an error',
        'The gateway keeps the last version that worked',
      ],
      answer: 1,
    },
    scn: (k) => ({
      setup: [
        door(k.engine),
        { do: 'service', name: 'web-next', ready: k.next === 'typo' ? true : k.next !== 'unready' },
      ],
      events: [
        at(30, {
          do: 'merge',
          author: 'mira',
          msg: 'gateway: 10% to the new version',
          door: { weight: 10, next: k.next === 'typo' ? 'web-nxt' : 'web-next' },
        }),
      ],
    }),
    knobs: {
      next: {
        label: 'The second Service',
        of: ['typo', 'unready', 'fine'],
        say: (v) => ({ typo: 'does not exist', unready: 'exists, no pod is ready', fine: 'is fine' })[v],
      },
      engine: { label: 'The proxy', of: ['traefik', 'nginx'], say: (v) => PROXY[v] },
    },
    chart: {
      keys: [
        ['gw.500', '500'],
        ['gw.503', '503'],
      ],
      unit: '%',
      max: 0.2,
      label: 'visitors who get an error',
    },
    tell: (r) =>
      `${pc(r.at('gw.500', 80))} of visitors got a 500, from the gateway itself. No pod logged anything, because no pod was asked. The route has a condition that says so: \`ResolvedRefs: False\`, \`BackendNotFound\`. Nobody was watching it.`,
    why: [
      'This is written down in the Gateway API standard: a share that points nowhere **must** become that share of errors. If it quietly went to the healthy side, you would believe your canary was running fine with no canary at all.',
      'It is also why the same mistake behaves the same with NGINX, Traefik or a cloud load balancer underneath: the standard says what a mistake does. With Ingress annotations each controller had its own answer. After every change to a route, read its conditions.',
    ],
    real: [
      [
        'kubectl describe httproute www',
        'Conditions, at the bottom. `Accepted` means understood. `ResolvedRefs` means everything it names exists.',
      ],
      ['curl -I https://www.nightjar.example/', 'Try it a few times. One in ten is a poor way to find out.'],
    ],
    quiz: {
      q: 'web has 9 pods, web-next has 1. The weights are 50 and 50. How much does the one web-next pod get?',
      of: [
        [
          'Half of all requests',
          'Yes. Weights are shares of traffic, whatever stands behind them. That is what makes a 1% canary possible with two pods, and what crushes a single pod at 50%.',
        ],
        [
          'A tenth, as it is one pod of ten',
          'That is how one Service with ten pods would share. Here the weights share first, and only then the pods.',
        ],
        [
          'None, as the weights must add up to 100',
          'They do add up to 100 here, and they would not have to. Only their proportion counts.',
        ],
      ],
      a: 0,
    },
    expect: (r) => Math.abs(r.at('gw.500', 80) - 0.1) < 0.005 && r.at('gw.500', 25) === 0 && r.at('good', 80) > 0.88,
  },
  {
    id: 'clean-deploy',
    title: 'The price of a perfect deploy',
    secs: 170,
    focus: ['gw', 'web', 'git', 'argo'],
    ask: 'At 0:30 a new version of web rolls out. The code is fine, the probes are right, and old pods stop only after new ones are ready. Traefik is the proxy, with its defaults. How many requests fail during the whole deploy?',
    scene: 'About 300 visitors a second. Six pods are replaced, one after another.',
    predict: {
      type: 'number',
      min: 1,
      max: 10000,
      start: 5,
      unit: 'failed requests',
      log: true,
      whole: true,
      truth: (r) => Math.max(1, r.at('gw.count', 160)),
    },
    scn: (k) => ({
      setup: [door(k.engine, {}, { web: { preStop: k.pre } })],
      events: [
        at(30, { do: 'merge', author: 'ravi', msg: 'web 7.1.4: new footer', apps: { web: { image: '7.1.4' } } }),
      ],
    }),
    knobs: {
      pre: { label: 'An old pod waits before stopping', of: [0, 5], say: (v) => (v ? `${v} s` : 'not at all') },
      engine: { label: 'The proxy', of: ['traefik', 'nginx'], say: (v) => PROXY[v] },
    },
    versus: [{ label: 'waits 5 s before stopping', k: { pre: 5 } }],
    chart: { keys: [['bad', 'stops at once']], unit: '%', max: 0.25, label: 'failed requests' },
    tell: (r) =>
      `${Math.round(r.at('gw.count', 160))} requests failed, in small blips of about a second: one for each pod that left. With a pause of five seconds before stopping, ${Math.round(r.vs[0].at('gw.count', 160))}. The new version had nothing to do with it.`,
    why: [
      'When a pod is removed, Kubernetes does two things **at the same time**: it tells the pod to stop, and it tells everyone else that the pod is going. The pod hears it at once. The proxy hears it a moment later, by watching the API. In our lab that took the real Traefik 0.7 seconds. In between it sends visitors to a process that has already left.',
      'The fix is a line that looks like a joke: sleep for five seconds, then stop. Kubernetes has a `preStop` hook with a `sleep` action for exactly this. Our own shop does the same in its code: look for `SIGTERM` in `shop.mjs`. NGINX hides most of it by asking another pod. Try the second knob.',
    ],
    real: [
      ['edit apps/web/values.yaml lifecycle.preStopSleepSeconds=5', 'The pod keeps answering while the news travels.'],
      ['kubectl logs deploy/gateway --tail=30', '502s with an address that no longer exists.'],
    ],
    quiz: {
      q: 'Why not simply have Kubernetes tell the proxy first and stop the pod afterwards?',
      of: [
        [
          'It does not know who is still sending',
          'Yes. Proxies, meshes, DNS and cloud load balancers all watch in their own time. Kubernetes announces and moves on, so the one who can wait is the pod.',
        ],
        [
          'Every deploy would take much too long',
          'Some seconds per pod would be fine. Kubernetes just has nobody to wait for: it does not know who is watching.',
        ],
        [
          'It does that already, if there are probes',
          'Probes tell Kubernetes about the pod. They tell it nothing about who is still sending.',
        ],
      ],
      a: 0,
    },
    expect: (r) => r.at('gw.count', 160) > 100 && r.vs[0].at('gw.count', 160) < 1 && r.at('good', 160) > 0.98,
  },

  {
    id: 'dead-node',
    title: 'Who notices a dead machine?',
    secs: 180,
    focus: ['nodes', 'web'],
    ask: 'At 0:30 one of the three machines loses power. Every service has pods on the other two. Draw the share of requests that fail.',
    scene: 'Kubernetes is known for healing itself. It will. The question is what happens until it finds out.',
    predict: { type: 'draw', key: 'bad', unit: '%', max: 0.8, known: 30, label: 'requests that fail' },
    scn: (k) => ({
      setup: [cfg({ web: { retries: k.retries }, catalog: { retries: k.retries } })],
      events: [at(30, { do: 'killNode', i: 0 })],
    }),
    knobs: { retries: { label: 'Retries between services', of: [1, 0, 3], say: (v) => v } },
    chart: { keys: [['bad', 'failed requests']], unit: '%' },
    tell: (r) =>
      `${pc(r.at('bad', 45))} of requests failed at once, for ${r.span('bad', 30, 180).findIndex((v) => v < 0.3)} seconds, until the load balancer’s health checks gave up on the dead pods. Then ${pc(r.at('bad', 72))}, until Kubernetes declared the machine lost at 50 seconds. Then nothing.`,
    why: [
      'A dead machine cannot say it is dead. It just stops saying it is alive. The control plane waits **50 seconds** without a heartbeat before it believes that, and until then the dead pods stay on the list of places to send traffic.',
      'Starting replacements takes far longer: pods on an unreachable node are only given up after another 5 minutes, in case it comes back. You survive those minutes on the pods you already had, which is why you run spares.',
    ],
    real: [
      ['kubectl get nodes', '`NotReady` appears about 50 seconds after the fact.'],
      ['aws elbv2 describe-target-health', 'The load balancer keeps its own, separate opinion.'],
      ['kubectl get endpointslices', 'Where traffic goes right now.'],
    ],
    quiz: {
      q: 'A node dies. When do its pods start somewhere else, with default settings?',
      of: [
        [
          'After about 6 minutes',
          'Yes. 50 seconds until it is declared NotReady, then a 300 second toleration before the pods are evicted and replaced.',
        ],
        [
          'After about 50 seconds',
          'That is when the node is declared NotReady. Then the pods are tolerated there for another 300 seconds.',
        ],
        [
          'Within a few seconds',
          'Kubernetes cannot tell a dead node from a lost message, so it waits before it does something about it.',
        ],
      ],
      a: 0,
    },
    expect: (r) =>
      r.at('bad', 45) > 0.3 &&
      r.at('bad', 45) < 0.55 &&
      r.at('bad', 72) > 0.05 &&
      r.at('bad', 72) < 0.25 &&
      r.at('bad', 120) < 0.01,
  },
  {
    id: 'killer-probe',
    title: 'The health check that caused the outage',
    secs: 300,
    focus: ['catalog', 'checkout', 'db'],
    ask: 'Each pod’s liveness probe also checks the database, "so we know the pod really works". At 0:30 the database gets very slow for ninety seconds. Draw the share of good requests.',
    scene: 'Even with a slow database, 92% of event pages come from the cache and need no database at all.',
    predict: { type: 'draw', key: 'good', unit: '%', max: 1, known: 30, label: 'good requests' },
    scn: (k) => ({
      setup: [cfg({ catalog: { liveness: k.probe }, checkout: { liveness: k.probe } })],
      events: [at(30, set('db.slow', 8)), at(120, set('db.slow', 1))],
    }),
    knobs: {
      probe: {
        label: 'Liveness checks',
        of: ['deep', 'self'],
        say: (v) => (v === 'deep' ? 'pod and database' : 'the pod only'),
      },
    },
    versus: [{ label: 'checks the pod only', k: { probe: 'self' } }],
    chart: { keys: [['good', 'checks the database']], unit: '%', max: 1, label: 'good requests' },
    tell: (r) =>
      `With the thorough check, good requests fell to ${pc(Math.min(...r.span('good', 30, 200)))} and pods were restarted ${Math.round(r.at('restarts', 290))} times. With the simple check they never went below ${pc(Math.min(...r.vs[0].span('good', 30, 200)))}. The database did the same thing in both.`,
    why: [
      'Liveness answers one question: would **restarting this container** help? If the database is slow, it would not. But every pod shares that database, so every pod fails the check at the same moment, and Kubernetes faithfully restarts them all.',
      'A check that includes a shared dependency turns "one thing is slow" into "everything is gone". Keep liveness about the process alone. Readiness can be a little smarter, but the same trap is there.',
    ],
    real: [
      ['kubectl describe pod <name>', 'The probe’s path and what it checks. Look for `Liveness probe failed`.'],
      ['kubectl get pods', 'Restarts across every pod within seconds means a shared cause.'],
    ],
    quiz: {
      q: 'Which of these belongs in a liveness probe?',
      of: [
        ['Does my event loop still turn?', 'Yes. It is the only one of the three that a restart can fix.'],
        [
          'Can I reach the database?',
          'If not, a restart of this pod changes nothing, and all pods would be restarted at once.',
        ],
        ['Does the payment company answer?', 'It is not even your program. A restart cannot bring it back.'],
      ],
      a: 0,
    },
    expect: (r) =>
      Math.min(...r.span('good', 30, 200)) < 0.05 &&
      Math.min(...r.vs[0].span('good', 30, 200)) > 0.8 &&
      r.at('restarts', 290) >= 10,
  },
  {
    id: 'late-autoscaler',
    title: 'The autoscaler is always late',
    secs: 420,
    focus: ['web', 'catalog', 'nodes'],
    ask: 'A famous band goes on sale at 0:30 and traffic triples within ten seconds. Pods scale on CPU, and machines are added when pods do not fit. Draw the share of requests that fail.',
    scene:
      'Autoscaling is on and set up as most guides suggest: target 60% of the CPU that each pod requests, up to 20 pods per service, up to 8 machines.',
    predict: { type: 'draw', key: 'bad', unit: '%', max: 1, known: 30, label: 'requests that fail' },
    scn: (k) => ({
      setup: [
        cfg(
          {
            web: { hpaMin: k.min, hpaMax: 20, hpaTarget: 60, replicas: k.min },
            catalog: { hpaMin: k.min, hpaMax: 20, hpaTarget: 60, replicas: k.min },
          },
          { ...bigDb, node_autoscaling: true, node_max: 8, node_count: k.min > 6 ? 6 : 3 },
        ),
      ],
      events: [at(30, { do: 'surge', x: 3.3, ramp: 10 })],
    }),
    knobs: { min: { label: 'Pods before the sale', of: [6, 14], say: (v) => v } },
    versus: [{ label: 'scaled up beforehand', k: { min: 14 } }],
    chart: { keys: [['bad', 'autoscaler only']], unit: '%', max: 1, label: 'failed requests' },
    under: {
      keys: [
        ['web.n', 'web pods ready'],
        ['nodes', 'machines'],
      ],
      unit: '',
    },
    tell: (r) => {
      const s = r.span('bad', 30, 420);
      const last = s.length - [...s].reverse().findIndex((v) => v > 0.05);
      return `Most requests failed for about ${Math.round((last / 60) * 2) / 2} minutes. Pods were added quickly but had nowhere to run until new machines arrived. With 14 pods ready beforehand, the worst moment was ${pc(Math.max(...r.vs[0].span('bad', 30, 420)))}.`;
    },
    why: [
      'Add up the delays. Metrics lag by 15 to 30 seconds. The autoscaler looks every 15. A pod needs 15 to 20 seconds to start. If it does not fit, a new machine takes over a minute. A rush that arrives in ten seconds is over before any of that.',
      'Autoscaling follows **slow** change: mornings, seasons, growth. For a rush you know about, scale before it. For one you do not, keep headroom and turn some visitors away politely at the edge.',
    ],
    real: [
      ['kubectl get hpa', 'Current against target, and the ceiling.'],
      ['kubectl get pods | grep Pending', 'Pods waiting for a machine.'],
      ['edit apps/web/values.yaml autoscaling.minReplicas=14', 'Before the sale, not during it.'],
    ],
    quiz: {
      q: 'What does an autoscaling target of 60% CPU really buy you?',
      of: [
        [
          'Time, while new pods start',
          'Yes. The gap between target and 100% carries you through the delay. A 90% target scales just as fast and has nothing to live on meanwhile.',
        ],
        [
          'A lower bill at the end of the month',
          'It costs more: you pay for pods that are not fully used. What you buy is time.',
        ],
        [
          'Faster requests on a normal day',
          'A little, perhaps. What it is for is the minute in which new pods are on their way.',
        ],
      ],
      a: 0,
    },
    expect: (r) =>
      Math.max(...r.span('bad', 40, 200)) > 0.5 &&
      r.at('bad', 410) < 0.05 &&
      Math.max(...r.vs[0].span('bad', 30, 420)) < 0.35,
  },

  {
    id: 'undone',
    title: 'The fix that undid itself',
    secs: 60,
    focus: ['git', 'argo', 'web'],
    ask: 'Web is struggling, so at 0:15 you run `kubectl scale deploy/web --replicas=12`. Git says 6. Argo CD looks after the cluster, with self-heal on. Draw the number of web pods.',
    scene: 'Argo CD’s job is to make the cluster match git. It does not know that you are in a hurry.',
    predict: { type: 'draw', key: 'web.pods', unit: '', max: 14, known: 15, label: 'web pods' },
    scn: (k) => ({
      setup: k.how === 'manual' ? [{ do: 'argo', app: 'web', op: 'off' }] : [],
      events:
        k.how === 'git'
          ? [
              at(15, { do: 'edit', file: 'web', key: 'replicas', val: 12 }),
              at(15, { do: 'commit', msg: 'web: 12 replicas' }),
              at(15, { do: 'push' }),
            ]
          : [at(15, { do: 'set', app: 'web', patch: { replicas: 12 } })],
    }),
    knobs: {
      how: {
        label: 'You',
        of: ['kubectl', 'git', 'manual'],
        say: (v) => ({ kubectl: 'use kubectl', git: 'change git', manual: 'pause auto-sync, then kubectl' })[v],
      },
    },
    versus: [{ label: 'change git instead', k: { how: 'git' } }],
    chart: { keys: [['web.pods', 'kubectl scale']], unit: '', label: 'web pods', max: 14 },
    tell: (r) =>
      `Twelve pods, for ${r.span('web.pods', 15, 60).filter((v) => v > 6).length} seconds. Then Argo CD put it back to ${r.at('web.pods', 50)}. None of the new pods had even finished starting. Changing git took a few seconds longer, and stayed.`,
    why: [
      'With GitOps the cluster is an **output**. Editing it is like editing a compiled file: the next build wins. Self-heal acts after about 5 seconds, so your fix can vanish before you have looked away from the terminal.',
      'Two honest ways out: change git, which is usually under a minute, or pause auto-sync for that one app, fix it by hand, and put both back in step before you go home.',
    ],
    real: [
      ['argocd app diff web', 'What differs between git and the cluster.'],
      ['argocd app set web --sync-policy none', 'The emergency brake. Tell your team you pulled it.'],
      [
        'kubectl get events',
        '`SelfHeal` names every field it put back. That line is ours, to make it visible: the real Argo CD writes “Initiated automated sync” and shows the fields in its own page.',
      ],
    ],
    quiz: {
      q: 'You fixed an outage with kubectl and auto-sync off. It is calm now. What is left to do?',
      of: [
        [
          'Change Git, then turn sync back on',
          'Yes. Otherwise the next deploy, or the next colleague, silently brings the outage back.',
        ],
        [
          'Leave sync off, so that it stays fixed',
          'Then the next real release does not arrive either, and nobody knows why.',
        ],
        [
          'Turn sync back on, and it keeps the fix',
          'It would undo the fix within seconds, because Git still asks for the broken version.',
        ],
      ],
      a: 0,
    },
    expect: (r) =>
      Math.max(...r.span('web.pods', 15, 25)) === 12 && r.at('web.pods', 50) === 6 && r.vs[0].at('web.pods', 58) === 12,
  },
  {
    id: 'harmless-deploy',
    title: 'A deploy that changed nothing',
    secs: 120,
    focus: ['web', 'git', 'argo'],
    ask: 'At 0:20 a tiny change ships to web: a different memory limit, the same code. Web has no readiness probe, and a pod needs 20 seconds to start. Draw the share of failed requests.',
    scene: 'Kubernetes replaces pods a few at a time, and only removes an old one once enough new ones are ready.',
    predict: { type: 'draw', key: 'bad', unit: '%', max: 1, known: 20, label: 'requests that fail' },
    scn: (k) => ({
      setup: [cfg({ web: { readiness: k.probe, startup: 20 } })],
      events: [
        at(20, { do: 'merge', author: 'ravi', msg: 'web: memory limit 512 -> 600', apps: { web: { memLimit: 600 } } }),
      ],
    }),
    knobs: {
      probe: { label: 'Readiness probe', of: ['none', 'self'], say: (v) => (v === 'none' ? 'none' : 'checks the pod') },
    },
    versus: [{ label: 'with a readiness probe', k: { probe: 'self' } }],
    chart: { keys: [['bad', 'no readiness probe']], unit: '%', max: 1, label: 'failed requests' },
    tell: (r) =>
      `At the worst moment ${pc(Math.max(...r.span('bad', 20, 120)))} of requests failed. With a readiness probe: ${pc(Math.max(...r.vs[0].span('bad', 20, 120)))}. The change was harmless. The way it was rolled out was not.`,
    why: [
      '"Only removes an old pod once a new one is ready" depends on somebody saying what ready means. Without a readiness probe, a container counts as ready the moment its process exists. So Kubernetes sent traffic to six programs that were still loading, and deleted six that worked.',
      'A readiness probe is not monitoring. It is the brake on every deploy you will ever make.',
    ],
    real: [
      ['kubectl rollout status deploy/web', 'Says "successfully rolled out" here, too. It believes what you told it.'],
      ['kubectl describe deploy web', 'Look at the Readiness line.'],
      ['kubectl rollout undo deploy/web', 'Quick, but Argo CD will put git’s version back.'],
    ],
    quiz: {
      q: 'Your deploys cause a short burst of 502s even with a readiness probe. What is the usual second cause?',
      of: [
        [
          'Old pods stop too early',
          'Yes. Removing an endpoint takes a moment to reach every proxy. A short preStop pause and finishing open requests on SIGTERM closes that gap.',
        ],
        [
          'New pods start too slowly',
          'The readiness probe takes care of that. They get no traffic until they are ready.',
        ],
        [
          'The image takes too long to load',
          'Then the deploy takes longer. The old pods go on serving, so nobody sees a 502.',
        ],
      ],
      a: 0,
    },
    expect: (r) => Math.max(...r.span('bad', 20, 120)) > 0.9 && Math.max(...r.vs[0].span('bad', 20, 120)) < 0.05,
  },
  {
    id: 'one-in-ten',
    title: 'One pod in ten',
    secs: 640,
    focus: ['web', 'git', 'argo'],
    ask: 'A bad release makes 30% of requests fail. Team A ships it to everyone, gets paged, and has it rolled back ten minutes after the deploy. Team B ships it to one pod first and compares it with the others for a minute. How many times more damage does Team A do?',
    scene: 'Damage here means failed requests, which is the same as error budget spent.',
    predict: {
      type: 'number',
      unit: 'x',
      min: 1,
      max: 1000,
      log: true,
      start: 5,
      truth: (r) => r.at('spent', 630) / r.vs[0].at('spent', 630),
    },
    scn: (k) => ({
      setup: [cfg({ web: { canary: k.how === 'canary' } })],
      events: [
        at(20, { do: 'merge', author: 'dana', msg: 'New checkout button', apps: { web: { image: '7.2.0' } } }),
        ...(k.how === 'canary' ? [] : [at(620, { do: 'revert', n: 1 }), at(620, { do: 'push' })]),
      ],
    }),
    knobs: {
      how: {
        label: 'Rollout',
        of: ['all', 'canary'],
        say: (v) => (v === 'all' ? 'everyone at once' : 'canary, one pod'),
      },
    },
    versus: [{ label: 'canary', k: { how: 'canary' } }],
    chart: { keys: [['bad', 'everyone at once']], unit: '%', max: 0.5, label: 'failed requests' },
    tell: (r) =>
      `About ${Math.round(r.at('spent', 630) / r.vs[0].at('spent', 630))} times. Team A lost the equivalent of ${Math.round(r.at('spent', 630))} seconds of total outage. Team B lost ${r.vs[0].at('spent', 630).toFixed(1)}. And Team B’s rollback needed no human.`,
    why: [
      'Damage is **how many** people times **how badly** times **how long**. A canary shrinks the first by a factor of seven here, and the automatic comparison shrinks the last by ten. They multiply.',
      'It works because the canary is compared with the old pods at the same moment, under the same traffic. That is a far better test than "is the error rate high?", which has to guess what normal is.',
    ],
    real: [
      [
        'kubectl rollout status deploy/web',
        'Shows the canary, or why it was aborted. A plain Deployment cannot do this: on a real cluster you need a tool such as Argo Rollouts, and its command is `kubectl argo rollouts get rollout web`.',
      ],
      ['edit apps/web/values.yaml rollout.canary=true', 'Here: one pod, one minute, then a verdict.'],
    ],
    quiz: {
      q: 'Which change can a one-pod canary **not** protect you from?',
      of: [
        [
          'A database migration that it runs',
          'Yes. A canary limits who runs the new code. A migration changes the data everyone shares, however few pods run it.',
        ],
        [
          'A crash a few seconds after it starts',
          'Then one pod of ten crashes, and you stop there. That is what it is for.',
        ],
        [
          'A higher error rate on a rare page',
          'It needs more time to show, and still only one visitor in ten can meet it.',
        ],
      ],
      a: 0,
    },
    expect: (r) => {
      const x = r.at('spent', 630) / r.vs[0].at('spent', 630);
      return x > 25 && x < 200;
    },
  },

  {
    id: 'two-owners',
    title: 'Two owners of one number',
    secs: 180,
    focus: ['web', 'argo', 'git'],
    ask: 'Traffic grows to four times normal at 0:20. The autoscaler wants more web pods. But the Helm chart also writes `replicas: 6` into the Deployment, and Argo CD keeps the cluster equal to git. Draw the number of web pods.',
    scene: 'Autoscaling is on. The dashboard says so. Both robots are working exactly as designed.',
    predict: { type: 'draw', key: 'web.pods', unit: '', max: 16, known: 20, label: 'web pods' },
    scn: (k) => ({
      setup: [
        noBuying,
        cfg(
          {
            web: { hpaMin: 6, hpaMax: 16, hpaTarget: 60, pinReplicas: k.pin === 'yes' },
            catalog: { replicas: 16 },
            checkout: { replicas: 2 },
          },
          { ...bigDb, node_count: 6 },
        ),
      ],
      events: [at(20, { do: 'surge', x: 4, ramp: 20 })],
    }),
    knobs: { pin: { label: 'Chart writes replicas', of: ['yes', 'no'], say: (v) => v } },
    versus: [{ label: 'left out of the chart', k: { pin: 'no' } }],
    chart: { keys: [['web.pods', 'as it is']], unit: '', max: 17, label: 'web pods' },
    under: { keys: [['bad', 'failed or slow requests']], unit: '%', max: 1 },
    tell: (r) => {
      const s = r.span('web.pods', 20, 180);
      let saw = 0;
      for (let i = 1; i < s.length; i++) if (s[i] < s[i - 1] - 2) saw++;
      return `Up, and down again, ${saw} times. The autoscaler asked for more, and a few seconds later Argo CD took them away, before a single new pod had started. ${pc(avg(r.span('bad', 120, 180)))} of requests were bad. With the line left out of the chart: ${pc(avg(r.vs[0].span('bad', 120, 180)))}.`;
    },
    why: [
      'Every field in the cluster needs exactly **one** owner. Here two controllers compare the same number with two different truths, and each corrects the other for ever. Neither has a bug. Neither logs an error.',
      'The fix is one `if` in the chart: write `replicas` only when autoscaling is off. (Take the line out in a quiet hour: at that moment Kubernetes may fall back to a single pod until the autoscaler has counted again.) The same fight happens with anything that two tools both manage: a certificate, a label, a security group rule that Terraform and a person both edit.',
    ],
    real: [
      ['helm template web', 'What git really asks for. Is `replicas` in there?'],
      [
        'kubectl get events',
        'SuccessfulRescale and SelfHeal, taking turns. The second one is Wakeful’s own way to show what Argo CD does.',
      ],
      ['edit apps/web/values.yaml chart.alwaysSetReplicas=false', 'Leave the number to the autoscaler.'],
    ],
    quiz: {
      q: 'Autoscaling is on, `replicas: 6` is in the chart, and self-heal is **off**. When does it bite?',
      of: [
        [
          'At every deploy, busy day or not',
          'Yes. Without self-heal nobody corrects the number until the next sync. Then it is set to 6, whatever the traffic is doing.',
        ],
        [
          'Never, because self-heal is off',
          'That only stops it between deploys. The next sync writes all of the file again, and the 6 is in it.',
        ],
        [
          'Only when a machine dies',
          'Then Kubernetes replaces the pods that are missing. The number that is wanted stays as it was.',
        ],
      ],
      a: 0,
    },
    expect: (r) => {
      const s = r.span('web.pods', 20, 180);
      let saw = 0;
      for (let i = 1; i < s.length; i++) if (s[i] < s[i - 1] - 2) saw++;
      return saw >= 4 && avg(r.span('bad', 120, 180)) > 0.12 && avg(r.vs[0].span('bad', 120, 180)) < 0.02;
    },
  },
  {
    id: 'plan-surprise',
    title: 'The change nobody asked for',
    secs: 300,
    focus: ['git', 'nodes', 'web'],
    ask: 'Last month, in a hurry, someone raised the number of machines from 3 to 5 in the AWS console. Today a colleague changes the TTL of a DNS record in Terraform and applies it at 1:00. What happens?',
    scene: 'The pull request is one line long. It says `dns_ttl = 30`. Two people approved it.',
    predict: {
      type: 'choice',
      options: [
        'The TTL changes, and nothing else',
        'Terraform refuses, because someone changed things by hand',
        'The TTL changes, and two machines disappear',
      ],
      answer: 2,
    },
    scn: (k) => ({
      setup: [
        noBuying,
        cfg(
          {
            web: { replicas: 14, cpuRequest: 600 },
            catalog: { replicas: 14, cpuRequest: 600 },
            checkout: { replicas: 2 },
          },
          { ...bigDb, node_count: 5, node_max: 8 },
        ),
        { do: 'users', rps: 850 },
        { do: 'edit', file: 'infra', key: 'node_count', val: k.read === 'yes' ? 5 : 3 },
      ],
      events: [
        at(60, {
          do: 'merge',
          author: 'ravi',
          msg: 'dns: lower TTL before the move',
          infra: { dns_ttl: 30 },
          apply: true,
        }),
      ],
    }),
    knobs: {
      read: {
        label: 'Someone read the plan',
        of: ['no', 'yes'],
        say: (v) => (v === 'yes' ? 'yes, and put 5 in git first' : 'no'),
      },
    },
    versus: [{ label: 'plan was read, 5 put in git first', k: { read: 'yes' } }],
    chart: { keys: [['nodes', 'as it happened']], unit: '', max: 6, label: 'machines' },
    under: { keys: [['bad', 'failed or slow requests']], unit: '%', max: 1 },
    tell: (r) =>
      `The TTL changed, and the cluster went from ${r.at('nodes', 50)} machines to ${r.at('nodes', 100)}. ${Math.round(Math.max(...r.span('pending', 60, 300)))} pods had nowhere to run, and ${pc(avg(r.span('bad', 200, 300)))} of requests were bad at the end.`,
    why: [
      'Terraform does not apply your **change**. It makes the world equal to your **files**. Everything that was edited by hand since the last run is a difference, so it goes back, in the same apply, under the name of whoever happened to run it.',
      'The plan said so. It listed two resources to change, and the pull request mentioned one. So read the plan, not the diff. And after a quick fix in the console, the job is not done until the number is in git too.',
    ],
    real: [
      ['terraform plan', 'The difference between your files and the world. Read every line that you did not write.'],
      ['aws cloudtrail lookup-events', 'Who changed what, and whether it was a person in the console.'],
    ],
    quiz: {
      q: 'It is 3 in the morning and you must change something in the AWS console. What do you do before going back to bed?',
      of: [
        [
          'Write the same change into the files',
          'Yes. Two minutes now, or somebody’s next apply opens the hole again.',
        ],
        [
          'Run `terraform apply`, to save it',
          'That does the opposite of saving: it puts the old value back, because the files still say so.',
        ],
        [
          'Nothing, it can wait for the retrospective',
          'Until then, anybody who runs an apply undoes your change without knowing it.',
        ],
      ],
      a: 0,
    },
    expect: (r) =>
      r.at('nodes', 50) === 5 &&
      r.at('nodes', 150) === 3 &&
      avg(r.span('bad', 200, 300)) > 0.2 &&
      avg(r.vs[0].span('bad', 200, 300)) < 0.05 &&
      r.w.aws.dns_ttl === 30,
  },

  {
    id: 'median-asleep',
    title: 'The median did not notice',
    secs: 180,
    focus: ['db', 'catalog', 'redis'],
    ask: 'At 1:00 every database read becomes twelve times slower. Your dashboard shows the median time of a catalog request. Draw it.',
    scene: 'Catalog answers most requests from Redis and asks the database for the rest. The hit rate is 92%.',
    predict: { type: 'draw', key: 'catalog.p50', unit: 'ms', max: 60, known: 60, label: 'median catalog request' },
    scn: (k) => ({ setup: [cfg({}, bigDb), set('redis.max', k.hit)], events: [at(60, set('db.slow', 12))] }),
    knobs: { hit: { label: 'Cache hit rate', of: [0.92, 0.85], say: (v) => pc(v) } },
    versus: [{ label: 'slowest 1%', k: {}, key: 'catalog.p99' }],
    chart: { keys: [['catalog.p50', 'median']], unit: 'ms', label: 'catalog response time' },
    tell: (r) =>
      `The median went from ${r.at('catalog.p50', 50).toFixed(1)} ms to ${r.at('catalog.p50', 150).toFixed(1)} ms. Flat. The slowest 1% went from ${ms(r.at('catalog.p99', 50))} to ${ms(r.at('catalog.p99', 150))}.`,
    why: [
      'The median is the experience of the request in the middle, and the one in the middle was served from cache. You could unplug the database and the median would hold its breath for a while.',
      'Averages are worse: they move a little, so they look like they are telling you something. Watch the slow tail for pain, and the hit rate for warning. Never average percentiles from several pods; the result is not the percentile of anything.',
    ],
    real: [
      ['query service:latency_p50_ms:5m', 'Calm.'],
      ['query service:latency_p99_ms:5m', 'Not calm.'],
      ['redis-cli info', 'The hit ratio decides which of the two you see.'],
    ],
    quiz: {
      q: 'A page makes 20 calls to a service whose p99 is 1 s. Roughly how many page views hit at least one slow call?',
      of: [
        ['About 18%', 'Yes. 1 − 0.99^20 is about 18%. The more pieces a page has, the more ordinary the tail becomes.'],
        ['About 1%', 'That is the chance for one call. The page makes twenty of them.'],
        ['About 50%', 'It would take almost 70 calls to get there.'],
      ],
      a: 0,
    },
    expect: (r) =>
      Math.abs(r.at('catalog.p50', 150) - r.at('catalog.p50', 50)) < 1 &&
      r.at('catalog.p99', 150) > 5 * r.at('catalog.p99', 50),
  },
  {
    id: 'burn',
    title: 'How long is a month?',
    secs: 600,
    focus: ['web'],
    ask: 'You promise that 99.9% of requests are good, measured over 30 days. A release makes 1% of requests fail, and nobody notices. After how many days is the whole month’s allowance gone?',
    scene:
      'The allowance is called an error budget: 0.1% of the month’s requests may fail. That is 43 minutes of complete outage.',
    predict: {
      type: 'number',
      unit: 'days',
      min: 0.1,
      max: 30,
      log: true,
      start: 15,
      truth: (r) => 30 / ((r.at('spent', 590) - r.at('spent', 90)) / 500 / 0.001),
    },
    scn: (k) => ({ setup: [cfg({ web: { image: k.rel } })] }),
    knobs: {
      rel: {
        label: 'Failing',
        of: ['7.1.3', '7.2.0', '7.1.0'],
        say: (v) => ({ '7.1.3': '1%', '7.2.0': '30%', '7.1.0': 'nothing' })[v],
      },
    },
    chart: { keys: [['spent', 'seconds of full outage used up']], unit: 's', label: 'error budget spent' },
    tell: (r) => {
      const b = (r.at('spent', 590) - r.at('spent', 90)) / 500 / 0.001;
      return `About ${(30 / b).toFixed(1)} days. The run spent the budget ${b.toFixed(0)} times faster than planned. That multiple is called the **burn rate**.`;
    },
    why: [
      '1% failing against 0.1% allowed is ten times too fast, so a 30-day budget lasts 3 days. No single minute looks dramatic, which is exactly the problem with alerting on "error rate above 5%".',
      'Alert on burn rate instead. At 14.4x you lose 2% of the month in an hour: wake someone. At 1x to 3x: open a ticket. Same rule for every service, whatever its traffic.',
    ],
    real: [
      ['slo', 'Objective, burn rate and what is left.'],
      ['query slo:burn_rate:5m', '1 means exactly on budget.'],
    ],
    quiz: {
      q: 'Why check a long window (1 hour) **and** a short one (5 minutes) before paging?',
      of: [
        [
          'To know it is real, and still going on',
          'Yes. The long window proves it matters. The short one proves it is not already over, so you are not woken for history.',
        ],
        [
          'To be paged sooner than with one window',
          'Two conditions can only be slower than one. What they buy is fewer false alarms.',
        ],
        [
          'To see how the hour compares with a normal one',
          'Neither window knows what is normal. Both compare with the promise.',
        ],
      ],
      a: 0,
    },
    expect: (r) => {
      const b = (r.at('spent', 590) - r.at('spent', 90)) / 500 / 0.001;
      return b > 9 && b < 11.5;
    },
  },
  {
    id: 'all-green',
    title: 'All green, and no one got their ticket',
    secs: 900,
    focus: ['queue', 'worker'],
    ask: 'After a purchase, a background worker emails the ticket. At 0:30 three broken messages enter its queue, and each one crashes whichever worker picks it up. Which of your visitor-facing graphs shows it?',
    scene: 'The site measures good requests, response time and error rate for every page.',
    predict: {
      type: 'choice',
      options: ['Good requests', 'Response time', 'Error rate of checkout', 'None of them'],
      answer: 3,
    },
    scn: (k) => ({ setup: [cfg({}, { queue_max_receive_count: k.max })], events: [at(30, { do: 'poison', n: 3 })] }),
    knobs: { max: { label: 'Give up on a message after', of: [0, 5, 3], say: (v) => (v ? `${v} tries` : 'never') } },
    chart: { keys: [['queue.age', 'age of the oldest unsent email']], unit: 'dur', label: 'waiting for the email' },
    under: { keys: [['good', 'good requests']], unit: '%', max: 1, min: 0 },
    tell: (r) =>
      `None. Good requests stayed at ${pc(Math.min(...r.span('good', 30, 900)))} the whole time. Meanwhile ${Math.round(r.at('queue.depth', 890)).toLocaleString('en')} emails piled up and the oldest had waited ${Math.round(r.at('queue.age', 890) / 60)} minutes.`,
    why: [
      'A queue separates the promise from the work. The visitor hears "done" as soon as the message is stored, so everything that can go wrong afterwards is invisible from the front. Anything asynchronous needs its own promise, usually about **age**: "99% of tickets are emailed within 5 minutes".',
      'And three messages stopped thousands, because a crash returns a message to the queue. A limit on attempts, with a dead-letter queue behind it, turns a poison message into a small, visible problem.',
    ],
    real: [
      ['queue', 'Depth tells you how much. Age tells you how bad.'],
      ['kubectl logs deploy/worker --previous', 'What the last worker was holding when it died.'],
      ['edit infra/main.tfvars queue_max_receive_count=5', 'Five tries, then set it aside.'],
    ],
    quiz: {
      q: 'Queue depth is high but the oldest message is only 20 seconds old. What is going on?',
      of: [
        [
          'It is busy and keeping up',
          'Yes. Depth alone says nothing. A big, fast queue is healthy. A small one that is getting older is not.',
        ],
        [
          'The worker has stopped working',
          'Then the oldest message would get older every second. It is only 20 seconds old.',
        ],
        [
          'Messages are being lost on the way',
          'Then there would be few of them, not many. Lost messages do not make a queue longer.',
        ],
      ],
      a: 0,
    },
    expect: (r) => Math.min(...r.span('good', 30, 900)) > 0.99 && r.at('queue.age', 890) > 480,
  },
  {
    id: 'which-alarm',
    title: 'Which alarm goes off?',
    secs: 240,
    focus: ['db', 'web', 'checkout'],
    ask: 'A database migration takes a lock that every purchase and every uncached page has to wait for. You have four alarms. Which one goes off?',
    scene: 'All pods are running. All machines are up. Nobody deployed any code.',
    predict: {
      type: 'choice',
      options: ['Database CPU above 85%', 'Pod restarting', 'Memory almost full', 'Too many visitors get errors'],
      answer: 3,
    },
    scn: (k) => ({ events: [at(30, { do: 'lock', blocks: ['catalog', 'checkout'], table: 'events' })] }),
    knobs: {},
    chart: { keys: [['bad', 'bad requests']], unit: '%', max: 0.3 },
    under: { keys: [['db.util', 'database CPU']], unit: '%', max: 1 },
    tell: (r) =>
      `Only the last one. ${pc(r.at('bad', 200))} of requests failed, and database CPU **fell** from ${pc(r.at('db.util', 20))} to ${pc(r.at('db.util', 200))}: everyone was waiting, so nobody was working. By every machine graph it was the calmest hour of the week.`,
    why: [
      'Machine alarms describe causes you have already thought of. There are always more causes than alarms. An alarm on what visitors experience catches the ones you did not imagine, because every real problem ends up there.',
      'So page on symptoms, and keep the causes on a dashboard for when you are awake and looking. An alarm that cannot say who is hurt should not be able to wake anyone.',
    ],
    real: [
      ['alerts', 'What is firing, and whether it pages.'],
      ['psql "select * from pg_stat_activity"', '`wait_event_type = Lock` is the whole diagnosis.'],
      ['psql "select * from pg_locks"', 'Who is blocking whom.'],
    ],
    quiz: {
      q: 'CPU on every machine drops by half during an incident. What is that?',
      of: [
        [
          'Work no longer reaches the machines',
          'Yes, or everybody is waiting for one thing. A drop is as loud as a spike.',
        ],
        [
          'The incident is over, things are calmer',
          'Check that with your visitors. If they still see errors, the quiet means that their requests go nowhere.',
        ],
        [
          'The autoscaler has added new machines',
          'New machines share the work. They do not halve it on every machine in one step.',
        ],
      ],
      a: 0,
    },
    expect: (r) =>
      r.at('bad', 200) > 0.08 &&
      r.at('db.util', 200) < 0.1 &&
      r.at('db.util', 20) > 0.4 &&
      r.w.alerts.ErrorBudgetBurn?.firing != null &&
      !r.w.alerts.DatabaseCPUHigh &&
      !r.w.alerts.KubePodCrashLooping,
  },

  {
    id: 'three-tries',
    title: 'Three layers, three tries each',
    secs: 40,
    focus: ['web', 'catalog', 'db'],
    ask: 'The browser tries up to 3 times. So does web when it calls catalog. So does catalog when it calls the database. The database refuses everyone. How many queries does one visitor cause?',
    scene:
      'Each team added retries on its own, and each was right to, looking only at its own service. The cache is empty.',
    predict: {
      type: 'number',
      unit: 'queries',
      min: 1,
      max: 100,
      log: true,
      start: 3,
      whole: true,
      truth: (r) => r.w.edges['catalog>db'].sent / r.w.edges['users>web'].first,
    },
    scn: (k) => ({
      setup: [
        noBuying,
        set('redis.up', false),
        set('db.downUntil', 1e9),
        { do: 'users', rps: 20, retries: k.n - 1 },
        cfg({
          web: { retries: k.n - 1 },
          catalog: { retries: k.n - 1, retryBudget: k.budget },
          ...(k.budget ? { web: { retries: k.n - 1, retryBudget: k.budget } } : {}),
        }),
      ],
    }),
    knobs: {
      n: { label: 'Tries at each layer', of: [3, 2, 1], say: (v) => v },
      budget: { label: 'Retry budget inside', of: [0, 10], say: (v) => (v ? `${v}% extra` : 'none') },
    },
    chart: {
      keys: [['db.asked', 'queries sent to the database per second']],
      unit: '',
      label: 'queries per second, from 20 visitors per second',
    },
    tell: (r) => {
      const x = Math.round(r.w.edges['catalog>db'].sent / r.w.edges['users>web'].first);
      return `${x}. Three times three times three. Twenty visitors a second became ${Math.round(r.w.edges['catalog>db'].sent)} queries a second, aimed at a database that was already in trouble.`;
    },
    why: [
      'Retries multiply through layers. They are nearly free while things work, so you never see the number until the day it matters. Then your own services attack the weakest part of the system with 27 times the normal load.',
      'Retry in **one** layer, the one closest to the failure or closest to the user, and let the others pass the error on. Better still, use a retry budget: retries may add at most 10% extra traffic, however bad things get.',
    ],
    real: [
      ['helm get values web | grep RETR', 'What each service does when a call fails.'],
      ['edit apps/catalog/values.yaml env.RETRY_BUDGET_PERCENT=10', 'A cap that holds when everything fails at once.'],
    ],
    quiz: {
      q: 'With a 10% retry budget in every internal layer, what is the worst amplification from three layers?',
      of: [
        [
          'About 1.3 times',
          'Yes. 1.1 × 1.1 × 1.1 is about 1.33. Retries still cover the odd lost packet, and can no longer cover an outage in more traffic.',
        ],
        ['About 3.3 times', 'The layers multiply, and each only adds a tenth: 1.1 × 1.1 × 1.1.'],
        ['About 27 times', 'That is three tries in every layer without a budget. The budget is what prevents it.'],
      ],
      a: 0,
    },
    expect: (r) => Math.abs(r.w.edges['catalog>db'].sent / r.w.edges['users>web'].first - 27) < 1,
  },
  {
    id: 'outlives',
    title: 'The outage that outlived its cause',
    secs: 300,
    focus: ['db', 'catalog', 'web'],
    ask: 'At 0:20 the database gets twice as slow. Thirty seconds later, at 0:50, it is perfectly healthy again. Traffic never changes. Draw the share of purchases that succeed, to the end.',
    scene:
      'An ordinary evening: the database is two thirds busy. Each service retries up to three times when a call fails.',
    predict: { type: 'draw', key: 'buy', unit: '%', max: 1, known: 50, label: 'purchases that succeed' },
    scn: (k) => ({
      setup: [
        cfg({
          web: { retries: k.retries, retryBudget: k.budget },
          catalog: { retries: k.retries, retryBudget: k.budget },
          checkout: { retries: Math.min(k.retries, 2), retryBudget: k.budget },
        }),
        set('redis.max', 0.86),
        { do: 'users', rps: k.rps },
      ],
      events: [at(20, set('db.slow', 2)), at(20 + k.dur, set('db.slow', 1))],
    }),
    knobs: {
      retries: { label: 'Retries', of: [3, 1, 0], say: (v) => v },
      budget: { label: 'Retry budget', of: [0, 10], say: (v) => (v ? `${v}%` : 'none') },
      rps: { label: 'Traffic', of: [300, 210], say: (v) => (v === 300 ? 'normal' : '30% less') },
      dur: { label: 'Slow for', of: [30, 8, 6], say: (v) => `${v} s` },
    },
    versus: [{ label: 'no retries', k: { retries: 0 } }],
    chart: { keys: [['buy', 'three retries']], unit: '%', max: 1, label: 'purchases that succeed' },
    under: { keys: [['db.asked', 'queries sent to the database per second']], unit: '' },
    tell: (r) =>
      `The cause was gone at 0:50. The outage was not: four minutes later ${pc(r.at('buy', 290))} of purchases went through. The database was asked for ${Math.round(r.at('db.asked', 280))} queries a second instead of the usual ${Math.round(r.at('db.asked', 10))}. Without retries the same system recovered by itself.`,
    why: [
      'Two things kept it down. The slow half minute filled the queue in front of the database. Then every answer came later than the caller was willing to wait, so callers gave up and asked again, which kept the queue full. The database works flat out and most of what it produces is thrown away. This is called a **metastable failure**.',
      'Try the knobs. Slow for 6 seconds, it recovers. Slow for 8, it never does. With 30% less traffic it always recovers. That is how real ones behave, and why they are so confusing: the same trigger did nothing last week. In a study of 21 outages of this kind, retries were the loop in over half of them. A retry budget breaks it, because the extra load can no longer grow.',
    ],
    more: [
      'Metastable Failures in the Wild (OSDI ’22)',
      'https://www.usenix.org/publications/loginonline/metastable-failures-wild',
    ],
    real: [
      ['edgectl shed 50', 'Turn half the visitors away for one minute. Everyone gets the site back.'],
      ['query service:queue_length:1m', 'A queue that stays full after the cause is gone is the signature.'],
    ],
    quiz: {
      q: 'The slow database recovered ten minutes ago and the site is still down. What is the best next step?',
      of: [
        ['Cut incoming traffic, then let it back', 'Yes. Nothing is still broken except the loop.'],
        [
          'Keep looking for what is still broken',
          'Nothing is. The waiting visitors themselves are the load, and each failure makes them ask again.',
        ],
        ['Add more pods, to work through the rest', 'More pods add more callers to the same queue.'],
      ],
      a: 0,
    },
    expect: (r) =>
      r.at('buy', 290) < 0.1 && r.at('db.asked', 280) > 1.5 * r.at('db.asked', 10) && r.vs[0].at('buy', 290) > 0.98,
  },
  {
    id: 'cold-cache',
    title: 'An empty cache',
    secs: 300,
    focus: ['redis', 'db', 'catalog'],
    ask: 'At 0:30 someone empties the Redis cache to clear one wrong price. The cache refills itself from the database as visitors ask for pages. Draw the share of event pages that load.',
    scene: 'Normally the cache answers 92% of requests and the database is at 45%.',
    predict: { type: 'draw', key: 'browse', unit: '%', max: 1, known: 30, label: 'event pages that load' },
    scn: (k) => ({
      setup: [
        cfg({ catalog: { pool: k.pool }, checkout: { pool: k.pool } }, { db_instance_class: k.db }),
        ...(k.once === 'on' ? [{ do: 'flag', name: 'coalesce', on: true }] : []),
      ],
      events: [at(30, { do: 'flush' })],
    }),
    knobs: {
      once: { label: 'One read per missing page', of: ['off', 'on'], say: (v) => v },
      db: {
        label: 'Database',
        of: ['db.r7g.large', 'db.r7g.2xlarge'],
        say: (v) => (v.includes('2x') ? '8 cores' : '2 cores'),
      },
      pool: { label: 'Connections per pod', of: [10, 4], say: (v) => v },
    },
    versus: [{ label: 'one read per missing page', k: { once: 'on' } }],
    chart: { keys: [['browse', 'as it is today']], unit: '%', max: 1, label: 'event pages that load' },
    under: { keys: [['redis.hit', 'cache hit rate']], unit: '%', max: 1 },
    tell: (r) =>
      `It never came back: ${pc(r.at('browse', 290))} of pages loaded at the end, and the hit rate was still ${pc(r.at('redis.hit', 290))}. With one read per missing page, the hit rate was back at ${pc(r.vs[0].at('redis.hit', 290))}.`,
    why: [
      'At 92% the cache was not making the site faster. It was the only reason the site **worked**: without it there are twelve times as many reads, about three times what the database can do in all. Empty it, and all of that arrives at once.',
      'Then it locks. Pages can only be cached if their query finishes before the caller gives up. At this load almost none do, so nothing is cached, so the load stays. If a thousand visitors want the same page, one of them should ask the database and the rest should wait for that answer.',
    ],
    real: [
      ['redis-cli info', 'Hit ratio and number of keys. Know the number **before** you flush.'],
      ['flagctl set coalesce on', 'One read per missing page, also called single-flight.'],
      ['edgectl shed 95', 'Or let in a trickle, and raise it as the cache fills.'],
    ],
    quiz: {
      q: 'Your cache hit rate goes from 98% to 96%. How much does the load on the database change?',
      of: [
        ['It doubles', 'Yes. The database sees only misses. They went from 2% to 4%.'],
        ['It grows by 2%', 'Look at the misses: they went from 2 in a hundred to 4.'],
        ['It hardly changes', 'Two points sound small. For the database it is twice as much.'],
      ],
      a: 0,
    },
    expect: (r) => r.at('browse', 290) < 0.2 && r.vs[0].at('browse', 290) > 0.98 && r.vs[0].at('redis.hit', 290) > 0.8,
  },

  {
    id: 'spare-zone',
    title: 'What is a spare zone worth?',
    secs: 240,
    focus: ['nodes', 'web'],
    ask: 'Nightjar runs in three zones so that it can lose one. Each web pod is at a comfortable 60% CPU. At 0:30 a whole zone goes dark. A few minutes later, what are the remaining web pods running at?',
    scene: 'Traffic stays the same. The pods in the lost zone cannot be replaced yet.',
    predict: {
      type: 'number',
      unit: '%',
      min: 40,
      max: 130,
      start: 65,
      whole: true,
      truth: (r) => avg(r.span('web.util', 180, 240)) * 100,
    },
    scn: (k) => ({
      setup: [
        noBuying,
        cfg({ web: { replicas: k.pods }, catalog: { replicas: 9 }, checkout: { replicas: 2 } }, bigDb),
        { do: 'users', rps: 600 },
      ],
      events: [at(30, { do: 'loseAz', az: 'a' })],
    }),
    knobs: { pods: { label: 'Web pods before', of: [6, 9], say: (v) => v } },
    chart: { keys: [['web.util', 'web CPU']], unit: '%', max: 1.05 },
    under: { keys: [['user.p99', 'slowest 1%']], unit: 'ms' },
    tell: (r) =>
      `About ${pc(avg(r.span('web.util', 180, 240)))}. The slowest 1% went from ${ms(r.at('user.p99', 20))} to ${ms(avg(r.span('user.p99', 180, 240)))}. The site stayed up, on the steep part of the curve, with nothing left for the next surprise.`,
    why: [
      'Losing one zone of three means the other two carry one and a half times their load. 60% becomes 90%. You met 90% in "The knee".',
      'To survive a zone, normal load has to be under two thirds of what makes you comfortable: with a limit of 70%, that is about 47%. The spare capacity is not waste. It is the thing you are buying when you say "highly available". And count on having it already, because everyone else in that zone is asking for new machines at the same moment.',
    ],
    real: [
      ['kubectl get pods -o wide', 'Are they really spread? Three replicas on one node is one replica.'],
      ['kubectl top nodes', 'Would the other nodes survive with half as much again?'],
    ],
    quiz: {
      q: 'You move from three zones to two, with the same total capacity. How high may normal load be, to survive losing one at 80%?',
      of: [
        [
          '40%',
          'Yes. The survivor has to carry everything: 2 × 40% = 80%. Fewer, larger zones make redundancy more expensive.',
        ],
        ['53%', 'That is right for three zones, where two survive. Here only one is left.'],
        ['80%', 'Then the one that is left would need 160%.'],
      ],
      a: 0,
    },
    expect: (r) => {
      const u = avg(r.span('web.util', 180, 240));
      return u > 0.85 && u < 0.97 && Math.abs(r.at('web.util', 20) - 0.6) < 0.05;
    },
  },
  {
    id: 'first-move',
    title: 'The first move',
    secs: 420,
    focus: ['edge', 'db', 'catalog'],
    ask: 'It is the outage from "The outage that outlived its cause": the database was slow, is healthy again, and the site is stuck. You can do one thing at 2:00. Which ends it?',
    scene: 'You do not know the cause yet. Your manager would like to know the cause.',
    predict: {
      type: 'choice',
      options: [
        'Double the catalog pods',
        'Restart catalog',
        'Turn away half the visitors for 80 seconds',
        'Wait: the database is healthy',
      ],
      answer: 2,
    },
    scn: (k) => ({
      setup: [
        cfg({ web: { retries: 3 }, catalog: { retries: 3 } }),
        set('redis.max', 0.86),
        { do: 'argo', app: 'catalog', op: 'off' },
      ],
      events: [
        at(20, set('db.slow', 2)),
        at(50, set('db.slow', 1)),
        ...{
          shed: [at(120, { do: 'shed', pct: 50 }), at(200, { do: 'shed', pct: 0 })],
          scale: [at(120, { do: 'set', app: 'catalog', patch: { replicas: 12 } })],
          restart: [at(120, { do: 'restart', app: 'catalog' })],
          wait: [],
        }[k.move],
      ],
    }),
    knobs: {
      move: {
        label: 'At 2:00',
        of: ['shed', 'scale', 'restart', 'wait'],
        say: (v) => ({ shed: 'turn half away', scale: 'double pods', restart: 'restart', wait: 'wait' })[v],
      },
    },
    versus: [
      { label: 'double the pods', k: { move: 'scale' } },
      { label: 'wait', k: { move: 'wait' } },
    ],
    chart: { keys: [['buy', 'turn half away']], unit: '%', max: 1, label: 'purchases that succeed' },
    under: { keys: [['good', 'good requests, all kinds']], unit: '%', max: 1 },
    tell: (r) =>
      `Turning half away ended it. For 80 seconds the overall graph looked worse, with only ${pc(r.at('good', 160))} of visitors getting a page. Then everyone did, and ${pc(r.at('buy', 400))} of purchases went through. After doubling the pods: ${pc(r.vs[0].at('buy', 400))}. After waiting: ${pc(r.vs[1].at('buy', 400))}.`,
    why: [
      'In an incident there are two jobs: stop the harm, and find out why. They are different jobs, and the first one comes first. Shedding load, rolling back, failing over and switching a feature off all work **before** you understand anything.',
      'It takes nerve, because you make a graph worse on purpose. That is easier if you say it aloud first: "I am turning away half of traffic for a minute. If goodput has not recovered by 14:04, I will undo it." A prediction, an action, a time to check.',
    ],
    real: [
      ['edgectl shed 50', 'Fewer in, so that the ones who get in are served.'],
      ['git log', 'If something changed just before, undo that instead.'],
    ],
    quiz: {
      q: 'You are first to respond. A deploy went out 4 minutes before the alert. What do you do first?',
      of: [
        [
          'Roll it back, then read the diff',
          'Yes. If it was the deploy, you just ended the outage. If not, you ruled out the likeliest cause in a minute and lost nothing.',
        ],
        [
          'Read the diff, to be sure it is the cause',
          'Visitors wait while you read. Going back answers the same question, and faster.',
        ],
        ['Call the author, who knows it best', 'They may be asleep. You can undo a deploy without understanding it.'],
      ],
      a: 0,
    },
    expect: (r) =>
      r.at('buy', 400) > 0.98 &&
      r.at('good', 160) < 0.6 &&
      r.vs[0].at('buy', 400) < 0.1 &&
      r.vs[1].at('buy', 400) < 0.1,
  },
  {
    id: 'spend-it',
    title: 'Ship it on Friday?',
    secs: 240,
    focus: ['git', 'web'],
    ask: 'A week of the month is left and 60% of the error budget is unspent. A risky but valuable release is ready: a 1 in 4 chance that 30% of its requests fail. You have canary releases. What does the budget say?',
    scene:
      'The budget left is about 26 minutes of full outage. The run below shows what happens if the release turns out to be the bad one.',
    predict: {
      type: 'choice',
      options: [
        'Wait until next month, 25% is a big risk',
        'Ship it, through a canary',
        'Ship it to everyone, you can always roll back',
      ],
      answer: 1,
    },
    scn: (k) => ({
      setup: [cfg({ web: { canary: k.how === 'canary' } }), set('slo.spent', 0.4 * 0.001 * 30 * 86400)],
      events: [at(20, { do: 'merge', author: 'dana', msg: 'New checkout button', apps: { web: { image: '7.2.0' } } })],
    }),
    knobs: {
      how: { label: 'Rollout', of: ['canary', 'all'], say: (v) => (v === 'all' ? 'everyone at once' : 'canary') },
    },
    chart: { keys: [['spent', 'seconds of full outage used up']], unit: 's', label: 'budget spent if it goes wrong' },
    tell: (r) =>
      `The bad version costs ${r.at('spent', 230).toFixed(1)} seconds of the 1,560 you have left. You could fail like this hundreds of times. The question was never "is it risky?" but "what does the risk cost, and can we afford it?"`,
    why: [
      'An error budget is permission. If you finish every month with most of it left, you are more reliable than you promised, and paying for it in things you did not ship. If it is gone, the same number tells you to stop and repair, and nobody has to argue about it.',
      'That is the bargain that makes reliability engineering work between teams: product and operations look at **one** number they agreed on when everyone was calm.',
    ],
    real: [['slo', 'What is left. Read it before the release meeting, not after the outage.']],
    quiz: {
      q: 'The budget is used up with ten days to go. What should change?',
      of: [
        [
          'Only safe changes ship until it recovers',
          'Yes, and the work goes to reliability. A budget with no consequence is a graph. Agree on the consequence in advance, and let the number make the decision.',
        ],
        [
          'The target becomes lower, it was too strict',
          'Perhaps one day, if visitors are happy with less. Not because you missed it this month.',
        ],
        [
          'Nothing, a budget is there for guidance',
          'Then it was a graph. Agree in advance on what happens when it is used up.',
        ],
      ],
      a: 0,
    },
    expect: (r) => r.at('spent', 230) > 0.5 && r.at('spent', 230) < 6,
  },
];

shuffle(EXPERIMENTS.map((e) => e.quiz));

export const byId = (id) => EXPERIMENTS.find((e) => e.id === id);
export const defaults = (e) => Object.fromEntries(Object.entries(e.knobs || {}).map(([k, v]) => [k, v.of[0]]));
