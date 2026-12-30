// The incidents. SPOILERS: every answer is in this file.
//
// Each one is a starting state, something that goes wrong, and nothing else.
// The symptoms are whatever the simulator makes of it. `npm test` proves for
// each incident that doing nothing does not end it, that the reference
// commands do, and that the tempting wrong moves do not.

const cfg = (apps = {}, infra = {}) => ({ do: 'config', apps, infra });
const door = (engine, d = {}, apps = {}) => ({ do: 'config', door: { engine, ...d }, apps });
const set = (path, val) => ({ do: 'patch', path, val });
const at = (t, a) => ({ at: t, ...a });
const bigDb = { db_instance_class: 'db.r7g.2xlarge' };

/** Answers to choose from when you state what you think is going on. */
export const PLACES = [
  ['edge', 'The edge: DNS, CDN, certificate'],
  ['gw', 'The gateway'],
  ['web', 'web'],
  ['catalog', 'catalog'],
  ['checkout', 'checkout'],
  ['worker', 'worker and its queue'],
  ['redis', 'Redis'],
  ['db', 'The database'],
  ['pay', 'The payment company'],
  ['nodes', 'The machines'],
  ['git', 'Git, Argo CD or Terraform'],
];
export const CAUSES = [
  ['release', 'A new release'],
  ['config', 'A configuration change'],
  ['traffic', 'More traffic than usual'],
  ['limit', 'A fixed limit was reached'],
  ['expired', 'Something expired'],
  ['hardware', 'Hardware or a zone failed'],
  ['stuck', 'Something is blocking everything behind it'],
  ['loop', 'A failure that keeps itself going'],
  ['probe', 'A health check doing harm'],
  ['one', 'One bad copy among good ones'],
];

export const INCIDENTS = [
  {
    id: 'nobody-can-buy',
    level: 1,
    title: 'Nobody can buy a ticket',
    minutes: 8,
    where: ['catalog'],
    cause: ['release'],
    page: 'Error budget burning fast. Checkout is failing.',
    brief: 'Tuesday afternoon. Quiet traffic, two small merges, and then your phone.',
    scn: {
      events: [
        at(15, {
          do: 'merge',
          author: 'ravi',
          msg: 'web: raise memory limit to 600',
          apps: { web: { memLimit: 600 } },
        }),
        at(70, {
          do: 'merge',
          author: 'dana',
          msg: 'catalog 4.3.0: show seat availability on event pages',
          apps: { catalog: { image: '4.3.0' } },
        }),
        at(130, {
          do: 'merge',
          author: 'mei',
          msg: 'checkout: allow 6 pods on busy days',
          apps: { checkout: { hpaMin: 4, hpaMax: 6 } },
        }),
      ],
    },
    fix: [
      [60, 'git revert {sha:catalog 4.3.0}'],
      [62, 'git push'],
    ],
    wrong: [
      {
        say: 'Restart checkout, because checkout is what fails',
        cmds: [[60, 'kubectl rollout restart deploy/checkout']],
      },
      {
        say: 'Roll catalog back with kubectl only. Argo CD puts the bad version back',
        cmds: [[60, 'kubectl rollout undo deploy/catalog']],
      },
    ],
    hints: [
      'Checkout is where it hurts. What does checkout share with other services?',
      'Look at what the database is spending its time on, not only at how busy it is.',
      'Three things were merged. Which one could change what the database is asked?',
    ],
    what: 'A new catalog release made one query for every section of the venue, forty per page, instead of one. The cache hid it: most event pages never reached the database. The few that did used up its two cores, and checkout, which needs the database for every order, got nothing.',
    tell: 'Checkout’s logs said the database timed out. `pg_stat_statements` showed a query on `seats` that belongs to catalog. Browsing looked nearly fine, and that was the misleading part.',
    prevent: [
      'A canary that compares **database time per request**, not only errors.',
      'Separate connection pools, or a statement timeout per service, so that catalog cannot starve checkout.',
      'Count queries per request in tests. An N+1 is invisible with one row of test data.',
    ],
    lesson: 'The service that fails is often not the service that changed. Follow what they share.',
    next: ['one-in-ten', 'median-asleep'],
  },
  {
    id: 'provider-says-fixed',
    level: 2,
    title: 'The provider says it is fixed',
    minutes: 12,
    where: ['checkout', 'pay'],
    cause: ['loop'],
    page: 'Checkout is failing. The payment company’s status page: "Resolved. All systems operational."',
    brief: 'Your payment company had a slow quarter of an hour. They have fixed it. You are still down.',
    scn: {
      setup: [cfg({ checkout: { retries: 4, timeout: 1000 } }), { do: 'pay', limit: 60 }],
      events: [at(20, { do: 'pay', slow: 14 }), at(200, { do: 'pay', slow: 1 })],
    },
    warmTo: 210,
    fix: [
      [60, 'edit apps/checkout/values.yaml env.UPSTREAM_RETRIES=0'],
      [62, 'git commit -m "checkout: stop retrying payments"'],
      [64, 'git push'],
    ],
    also: [
      {
        say: 'Take orders now and charge later, which stops the calls for a while',
        cmds: [
          [60, 'flagctl set payLater on'],
          [150, 'flagctl set payLater off'],
        ],
      },
    ],
    wrong: [
      {
        say: 'Double the checkout pods',
        cmds: [
          [60, 'edit apps/checkout/values.yaml replicas=8'],
          [62, 'git commit -m "more checkout"'],
          [64, 'git push'],
        ],
      },
      { say: 'Restart checkout', cmds: [[60, 'kubectl rollout restart deploy/checkout']] },
    ],
    hints: [
      'Believe them for a moment. If payments work, what does your side do that keeps it broken?',
      'Compare how many payments are attempted per second with how many tickets people are trying to buy.',
      'Read the 429 message to the end. What counts towards the limit?',
    ],
    what: 'While payments were slow, checkout’s calls timed out and were tried again, up to five times. When the provider recovered, that flood went over its limit of 60 requests a second. The limiter counts the requests it refuses, so every retry of a refusal kept checkout over the limit. The trigger was theirs. The loop was yours.',
    tell: '`kubectl logs deploy/checkout` changed from "no response" to `429 Too Many Requests` at the moment the provider recovered. A new error after a recovery is a new problem.',
    prevent: [
      'A retry **budget** in every layer: retries may add at most 10%. In checkout alone it would not have been enough, because web tries twice as well: 30 x 2 x 1.1 is 66 a second, and the limit is 60.',
      'Never retry a 429 before the time in `Retry-After`.',
      'A circuit breaker on payments, and a way to accept orders without them.',
    ],
    lesson: 'When the cause is gone and the outage is not, look for the loop.',
    more: [
      'Metastable Failures in the Wild, OSDI ’22',
      'https://www.usenix.org/publications/loginonline/metastable-failures-wild',
    ],
    next: ['outlives', 'three-tries'],
  },
  {
    id: 'half-migrated',
    level: 2,
    title: 'The rules are the same',
    minutes: 10,
    where: ['gw', 'git'],
    cause: ['config'],
    page: 'Error budget burning fast. Almost one visitor in five gets an error page.',
    brief:
      'ingress-nginx is retired, so this afternoon you moved to Gateway API. Everyone checked it: the same rules, line by line.',
    scn: {
      setup: [
        door('nginx', {
          loose: true,
          'route.site': 'Exact /',
          'route.events': 'PathPrefix /events',
          'route.orders': 'PathPrefix /orders',
          'route.ticket': 'PathPrefix /ticket',
        }),
        {
          do: 'users',
          paths: [
            ['/', 0.16],
            ['/events/1041', 0.58],
            ['/Events/1041', 0.1],
            ['/tickets/1041', 0.08],
            ['/orders', 0.08, 'POST'],
          ],
        },
      ],
      events: [
        at(20, {
          do: 'merge',
          author: 'mira',
          msg: 'gateway: from ingress-nginx to Gateway API, same rules',
          door: {
            engine: 'traefik',
            loose: null,
            'route.site': 'Exact /',
            'route.events': 'PathPrefix /events',
            'route.orders': 'PathPrefix /orders',
            'route.ticket': 'PathPrefix /ticket',
          },
        }),
        at(45, { do: 'merge', author: 'ravi', msg: 'web 7.1.4: new footer', apps: { web: { image: '7.1.4' } } }),
      ],
    },
    fix: [
      [60, 'edit gateway/values.yaml route.events-old="PathPrefix /Events" route.tickets="PathPrefix /tickets"'],
      [62, 'git commit -m "gateway: the paths people really use"'],
      [64, 'git push'],
    ],
    also: [
      {
        say: 'Go back to ingress-nginx for tonight, and compare the paths tomorrow',
        cmds: [
          [60, 'git revert {sha:gateway: from}'],
          [62, 'git push'],
        ],
      },
    ],
    wrong: [
      {
        say: 'Swap Traefik for NGINX. The same HTTPRoute, read by another engine, gives the same 404s',
        cmds: [
          [60, 'edit gateway/values.yaml gatewayClassName=nginx'],
          [62, 'git commit -m "gateway: nginx"'],
          [64, 'git push'],
        ],
      },
      {
        say: 'Roll back web, which was also deployed',
        cmds: [
          [60, 'git revert {sha:web 7.1.4}'],
          [62, 'git push'],
        ],
      },
    ],
    hints: [
      'Which error is it, exactly? And which of your pods is saying it?',
      '`kubectl logs deploy/gateway`: look at the **paths** of the requests that fail, letter by letter.',
      '`git show` the migration (`git log` has its number). One line disappeared that is not a rule. What did it do to all the others?',
    ],
    what: 'The old Ingress had the annotation `use-regex`. It turned every path on that host into a pattern: capital letters did not matter, and `/ticket` also matched `/tickets/88`. Nobody had asked for that, and for years links on posters (`/Events/…`) and in emails (`/tickets/…`) had depended on it. Gateway API matches whole path segments and exact letters. The same rules, read strictly, answered 404.',
    tell: 'The 404s came from the gateway, with no pod beside them in the log. Web had never seen those requests. And all of them had one of two shapes.',
    prevent: [
      'Collect a week of real paths from the old access log and replay them against the new gateway before you switch.',
      'Run both side by side and move visitors over with weighted DNS, a few per cent at a time.',
      'Put 404s on a graph. Most alerts only count 5xx, and a 404 from the front door is an outage for the person holding that link.',
    ],
    lesson: 'A migration copies what you wrote. Your visitors depend on what it did.',
    more: [
      'Before you migrate: five surprising ingress-nginx behaviours',
      'https://kubernetes.io/blog/2026/02/27/ingress-nginx-before-you-migrate/',
    ],
    next: ['ten-percent-nowhere', 'undone'],
  },
  {
    id: 'every-ship',
    level: 2,
    title: 'Every time we ship',
    minutes: 12,
    where: ['web', 'gw'],
    cause: ['release', 'config'],
    page: 'Not a page. A message from Dana: "Every time we deploy, a few hundred people get an error. For ten seconds. The code is fine, I promise."',
    brief:
      'The team ships many times a day and is proud of it. Another deploy goes out about every two minutes. Nobody has found a bug in any of them.',
    scn: {
      setup: [door('traefik')],
      events: Array.from({ length: 15 }, (_, i) =>
        at(20 + i * 120, {
          do: 'merge',
          author: ['ravi', 'dana', 'mei', 'ravi'][i % 4],
          msg: `web 7.1.${4 + (i % 4)}: ${['new footer', 'softer colours', 'fix a typo', 'faster fonts'][i % 4]}`,
          apps: { web: { image: `7.1.${4 + (i % 4)}` } },
        }),
      ),
    },
    calm: true,
    pageAt: 170,
    fix: [
      [30, 'edit apps/web/values.yaml lifecycle.preStopSleepSeconds=5'],
      [32, 'git commit -m "web: keep answering for 5 s while the news travels"'],
      [34, 'git push'],
    ],
    also: [
      {
        say: 'Let the gateway ask another pod when one refuses',
        cmds: [
          [30, 'edit gateway/values.yaml retry.attempts=3'],
          [32, 'git commit -m "gateway: try another pod"'],
          [34, 'git push'],
        ],
      },
    ],
    wrong: [
      {
        say: 'Run more web pods. More pods to replace means more blips',
        cmds: [
          [30, 'edit apps/web/values.yaml replicas=9'],
          [32, 'git commit -m "web: 9 pods"'],
          [34, 'git push'],
        ],
      },
      { say: 'Roll back the last release', cmds: [[30, 'kubectl rollout undo deploy/web']] },
    ],
    healed: (w) =>
      w.t > 420 &&
      w.series['gw.502'].slice(-150).reduce((a, b) => a + b, 0) < 0.05 &&
      w.series.bad.slice(-60).every((v) => v < 0.02),
    over: 'A whole deploy went out, and nobody noticed.',
    hints: [
      'The new pods are healthy before the old ones leave. So look at the ones that leave.',
      'In `kubectl logs deploy/gateway | grep 502`, pick a line and note its address. Then look for that pod.',
      'Two parties are told that a pod is going away. Which one hears it first?',
    ],
    what: 'Kubernetes tells an old pod to stop and tells the gateway to forget it at the same moment. The pod obeyed within milliseconds. The gateway found out about a second later. In between it sent visitors to an address where nobody was listening, once for every pod, at every deploy.',
    tell: 'Each 502 in the gateway’s log had the address of a pod that `kubectl get pods` no longer knew. No web pod had logged an error, because no web pod had been there.',
    prevent: [
      'A `preStop` sleep of a few seconds on everything that takes traffic, as part of the shared chart.',
      'A gateway that asks another pod when a connection is refused. Nothing was sent yet, so it is always safe.',
      'Count errors per deploy in the pipeline. "A few hundred, every time" had been invisible as a daily average.',
    ],
    lesson: 'Starting well is half a deploy. The other half is leaving politely.',
    next: ['clean-deploy', 'harmless-deploy'],
  },
  {
    id: 'five-are-fine',
    level: 3,
    title: 'Six pods, all healthy',
    minutes: 14,
    where: ['web', 'gw'],
    cause: ['one', 'config'],
    page: 'Error budget burning at the maximum rate. More than half of all requests fail.',
    brief: 'All web pods are Running and Ready. CPU is lower than yesterday. The site has never been this fast.',
    scn: {
      setup: [door('nginx')],
      events: [
        at(10, {
          do: 'say',
          reason: 'Rotated',
          obj: 'secret/session-key',
          msg: 'Signing key replaced: 2026-11 -> 2026-12',
        }),
        at(12, { do: 'ill', kind: 'fail', i: 4 }),
        at(40, {
          do: 'merge',
          author: 'mira',
          msg: 'gateway: send visitors to the least busy pod',
          door: { lb: 'least' },
        }),
        at(55, {
          do: 'merge',
          author: 'dana',
          msg: 'catalog: 5 minute cache for venue maps',
          apps: { catalog: { memLimit: 520 } },
        }),
      ],
    },
    warmTo: 70,
    fix: [[60, 'kubectl delete pod {sick:web}']],
    also: [
      {
        say: 'Restart all of web. It works, and destroys the evidence',
        cmds: [[60, 'kubectl rollout restart deploy/web']],
      },
      {
        say: 'Let a 500 mean "ask another pod", then remove the bad pod in peace',
        cmds: [
          [60, 'edit gateway/values.yaml retry.on5xx=true retry.nonIdempotent=true'],
          [62, 'git commit -m "gateway: a 500 counts as a failure"'],
          [64, 'git push'],
        ],
      },
    ],
    wrong: [
      {
        say: 'Undo the gateway change. One in six is better than two in three, and still an outage',
        cmds: [
          [60, 'git revert {sha:gateway: send}'],
          [62, 'git push'],
        ],
      },
      {
        say: 'Scale web up',
        cmds: [
          [60, 'edit apps/web/values.yaml replicas=12'],
          [62, 'git commit -m "more web"'],
          [64, 'git push'],
        ],
      },
      { say: 'Restart checkout', cmds: [[60, 'kubectl rollout restart deploy/checkout']] },
    ],
    hints: [
      'Faster and more broken at the same time. What kind of work is very fast?',
      'Six pods are "web" in every graph. Look at them one by one: `kubectl top pods -l app=web`, or the addresses in the gateway’s log.',
      'Why would one pod receive far more than a sixth of the visitors? `git log` knows what changed about the way they are handed out.',
    ],
    what: 'The session key was rotated and one web pod failed to load the new one. It answered every request with a 500 in under a millisecond, while its health check, which only asks whether the process is alive, said yes. That alone was one visitor in six. Then the gateway was told to prefer the least busy pod. A pod that fails at once is never busy.',
    tell: 'One address beside nearly every 500 in `kubectl logs deploy/gateway`. In `kubectl top pods` the pod with most of the visitors used almost no CPU.',
    prevent: [
      'A readiness check that asks for a real page, so that a pod which cannot serve is not Ready.',
      'Let the gateway count a 500 as a failure and rest that pod for a while.',
      'Graph errors **per pod**. An average over six hides the one.',
    ],
    lesson: 'The average pod does not exist. When a group looks healthy and its visitors do not, look at the members.',
    next: ['fastest-is-broken', 'quiet-rescue'],
  },
  {
    id: 'one-wrong-price',
    level: 2,
    title: 'One wrong price',
    minutes: 10,
    where: ['redis', 'db'],
    cause: ['loop', 'config'],
    page: 'Error budget burning fast. Most event pages are failing.',
    brief: 'Support reported one wrong price on one event. A colleague helped. They mean well.',
    scn: {
      events: [
        at(20, {
          do: 'say',
          reason: 'Audit',
          obj: 'pod/toolbox',
          msg: 'sam ran: redis-cli flushall  (ticket NJ-2210: wrong price on event 1041)',
        }),
        at(20, { do: 'flush' }),
      ],
    },
    slowly: true,
    fix: [
      [60, 'edgectl shed 95'],
      [150, 'edgectl shed 60'],
      [210, 'edgectl shed 30'],
      [270, 'edgectl shed 0'],
    ],
    also: [
      { say: 'Turn on one database read per missing page', cmds: [[60, 'flagctl set coalesce on']] },
      {
        say: 'Let fewer queries in at once, so the ones inside finish in time',
        cmds: [
          [60, 'edit apps/catalog/values.yaml env.DB_POOL_SIZE=3'],
          [62, 'git commit -m "catalog: smaller pool"'],
          [64, 'git push'],
        ],
      },
    ],
    wrong: [
      {
        say: 'Add catalog pods',
        cmds: [
          [60, 'edit apps/catalog/values.yaml replicas=9'],
          [62, 'git commit -m "more catalog"'],
          [64, 'git push'],
        ],
      },
      {
        say: 'Give catalog more database connections',
        cmds: [
          [60, 'edit apps/catalog/values.yaml env.DB_POOL_SIZE=20'],
          [62, 'git commit -m "bigger pool"'],
          [64, 'git push'],
        ],
      },
    ],
    hints: [
      'No code changed and traffic is normal. So what is different about each request?',
      'Where do event pages come from on a normal day? Check that place.',
      'The database is asked for far more than it can answer in time. What would let some answers through?',
    ],
    what: 'Emptying the cache sent every event page to the database at once, twelve times its normal reads. Queries took longer than catalog was willing to wait, so almost none of them finished in time, so nothing was put back in the cache.',
    tell: '`redis-cli info` showed a hit ratio near zero and very few keys, on a cache that normally answers 92%. The audit line in `kubectl get events` said why.',
    prevent: [
      'Delete **one key**, not all of them. Give people a safe command for it.',
      'One read per missing page (single-flight) in catalog.',
      'Test a cold start before you need one. If the site cannot start with an empty cache, the cache is not a cache, it is a database without backups.',
    ],
    lesson: 'Know what your system does with an empty cache before someone finds out for you.',
    next: ['cold-cache', 'bigger-pool'],
  },
  {
    id: 'more-pods',
    level: 2,
    title: 'More pods, more problems',
    minutes: 12,
    where: ['db', 'catalog'],
    cause: ['limit'],
    page: 'Error budget burning. Checkout errors, and the email queue is growing.',
    brief: 'A popular show went on sale. Autoscaling is on, and it is working. That is what worries you.',
    scn: {
      setup: [
        cfg(
          {
            catalog: { hpaMin: 6, hpaMax: 24, hpaTarget: 50, pool: 20, retries: 0 },
            checkout: { retries: 0 },
            web: { replicas: 14 },
          },
          { ...bigDb, db_max_connections: 200, node_autoscaling: true, node_count: 5, node_max: 9 },
        ),
      ],
      events: [at(20, { do: 'surge', x: 2.8, ramp: 60 })],
    },
    fix: [[60, 'pgbouncer on']],
    also: [
      {
        say: 'Smaller pools per pod, through git',
        cmds: [
          [60, 'edit apps/catalog/values.yaml env.DB_POOL_SIZE=4'],
          [62, 'git commit -m "catalog: smaller pool"'],
          [64, 'git push'],
        ],
      },
      {
        say: 'Raise max_connections, at the price of a restart',
        cmds: [
          [60, 'edit infra/main.tfvars db_max_connections=400'],
          [62, 'git commit -m "db: more connections"'],
          [64, 'terraform apply'],
        ],
      },
    ],
    wrong: [
      {
        say: 'Let catalog scale further',
        cmds: [
          [60, 'edit apps/catalog/values.yaml autoscaling.maxReplicas=40'],
          [62, 'git commit -m "more"'],
          [64, 'git push'],
        ],
      },
      { say: 'Restart checkout', cmds: [[60, 'kubectl rollout restart deploy/checkout']] },
    ],
    hints: [
      'The error text from checkout is unusually specific. Take it literally.',
      'What grows every time a catalog pod is added, besides CPU?',
      'pods x connections per pod, against `psql "show max_connections"`.',
    ],
    what: 'Every catalog pod opens 20 database connections and keeps them, used or not. The autoscaler added catalog pods for a CPU problem, and together they asked for more connections than the database allows. The database itself was bored. New connections were refused, and checkout and the email worker were refused along with everyone else.',
    tell: '`FATAL: sorry, too many clients already`, with the database at a third of its CPU.',
    prevent: [
      'A connection pooler such as PgBouncer between pods and database.',
      'Write the sum down: maximum pods x pool size must stay below max_connections, for **all** services together.',
      'Alert at 80% of max_connections. It is a cliff, not a slope.',
    ],
    lesson: 'Scaling one layer moves the load to the next one. Know the fixed limits behind every autoscaler.',
    next: ['bigger-pool', 'late-autoscaler'],
  },
  {
    id: 'restarting-everything',
    level: 2,
    title: 'Everything keeps restarting',
    minutes: 10,
    where: ['catalog', 'checkout', 'db'],
    cause: ['probe'],
    page: 'The site goes down completely, comes back, and goes down again.',
    brief: 'Pods are restarting all over the cluster. Nobody deployed anything today.',
    scn: {
      setup: [cfg({ catalog: { liveness: 'deep' }, checkout: { liveness: 'deep' } })],
      events: [at(20, { do: 'heavy', cores: 1.75, since: 20 })],
    },
    fix: [[60, 'psql "select pg_terminate_backend(3901)"']],
    also: [
      {
        say: 'Fix the probes first. The site comes back at reduced quality, then stop the report',
        cmds: [
          [60, 'edit apps/catalog/values.yaml probes.liveness=self'],
          [61, 'edit apps/checkout/values.yaml probes.liveness=self'],
          [62, 'git commit -m "liveness: only check the pod"'],
          [64, 'git push'],
          [120, 'psql "select pg_terminate_backend(3901)"'],
        ],
      },
    ],
    wrong: [
      {
        say: 'Add pods',
        cmds: [
          [60, 'edit apps/catalog/values.yaml replicas=10'],
          [62, 'git commit -m "more"'],
          [64, 'git push'],
        ],
      },
      { say: 'Roll catalog restarts once more by hand', cmds: [[60, 'kubectl rollout restart deploy/catalog']] },
    ],
    hints: [
      'Restarts happen to many pods in the same second. What do those pods have in common?',
      'Who restarts a container, and why? `kubectl describe pod` says it in the events.',
      'The probe fails because of something else. Look at who else is using the database.',
    ],
    what: 'An analytics report took most of the database’s CPU. That alone would have made the site slow. But the liveness probes of catalog and checkout query the database, so they failed on every pod at once, and Kubernetes restarted them all. Again and again.',
    tell: '`Liveness probe failed: 503 database check failed`, on every pod in the same ten seconds. In `pg_stat_activity`, one query from `metabase` had been running since the trouble began.',
    prevent: [
      'Liveness checks the process, nothing else.',
      'Give reports their own read replica, or at least a statement timeout.',
      'Alert on "many pods restarted together", which almost always has a shared cause.',
    ],
    lesson: 'Ask of every automatic reaction: what if everything needs it at once?',
    next: ['killer-probe', 'which-alarm'],
  },
  {
    id: 'very-quiet',
    level: 1,
    title: 'It went very quiet',
    minutes: 8,
    where: ['edge'],
    cause: ['expired'],
    page: 'Error budget burning at the maximum rate. 100% of requests are bad.',
    brief: 'Sunday, 14:01. Every dashboard inside the cluster is green. CPU is close to zero.',
    scn: { setup: [set('cert.expiresAt', 60), set('cert.solverOk', false)] },
    fix: [
      [60, 'aws iam attach-role-policy'],
      [66, 'cmctl renew nightjar-example'],
    ],
    wrong: [
      { say: 'Renew without fixing why it could not renew', cmds: [[60, 'cmctl renew nightjar-example']] },
      { say: 'Restart web', cmds: [[60, 'kubectl rollout restart deploy/web']] },
    ],
    hints: [
      'Zero errors in web’s logs. How many requests does web get?',
      'If they do not reach web, where do they stop? Be a visitor: `curl -v https://www.nightjar.example`.',
      'It should have renewed by itself. `kubectl describe certificate nightjar-example`.',
    ],
    what: 'The TLS certificate expired. It renews itself 30 days before the end, but a clean-up of IAM policies had removed the permission cert-manager needs to prove it owns the domain. It failed quietly 744 times. Then every browser refused to connect, and the servers had nothing to do.',
    tell: 'Web’s request rate fell to zero while visitors failed at 100%. Errors with no traffic behind them happen **before** your servers.',
    prevent: [
      'Alert on days left: 21 days is a ticket, 7 days is a page. The ticket had been open for two weeks.',
      'Test the site from outside, with a real TLS handshake.',
      'Alert when a renewal fails, not only when a certificate is old.',
    ],
    lesson: 'Silence is a signal. A graph that drops to zero deserves the same attention as one that spikes.',
    next: ['which-alarm', 'dns-move'],
  },
  {
    id: 'not-refused',
    level: 2,
    title: 'Not refused, not answered',
    minutes: 10,
    where: ['db', 'git'],
    cause: ['config'],
    page: 'Checkout is failing. Uncached event pages time out.',
    brief: 'The database team says: "The database is fine. It is actually unusually quiet."',
    scn: {
      events: [
        at(20, {
          do: 'merge',
          author: 'bot',
          msg: 'infra: remove unused security group rules (#418)',
          infra: { db_allow_from_nodes: false },
          apply: true,
        }),
      ],
    },
    fix: [
      [60, 'aws ec2 authorize-security-group-ingress'],
      [70, 'git revert {sha:infra: remove}'],
      [72, 'git push'],
    ],
    also: [
      {
        say: 'Properly, through Terraform',
        cmds: [
          [60, 'git revert {sha:infra: remove}'],
          [62, 'git push'],
          [64, 'terraform apply'],
        ],
      },
    ],
    wrong: [
      { say: 'Reboot the database', cmds: [[60, 'aws rds reboot-db-instance']] },
      {
        say: 'Revert in git, and forget that Terraform has to be applied',
        cmds: [
          [60, 'git revert {sha:infra: remove}'],
          [62, 'git push'],
        ],
      },
    ],
    hints: [
      'Read the exact error. Is it "refused" or "timeout"? What is the difference?',
      'Something between the pods and the database eats packets. What sits between them?',
      '`aws cloudtrail lookup-events` lists changes to infrastructure, including those made by robots.',
    ],
    what: 'A tidy-up of "unused" firewall rules removed the one that let the cluster reach the database. Packets were dropped, not refused, so every connection attempt hung until its timeout and held a worker meanwhile.',
    tell: '`dial tcp 10.0.20.15:5432: i/o timeout`. A database that has crashed says "refused". Only a path that drops packets says nothing.',
    prevent: [
      'Have a person read every `terraform plan` that removes something.',
      'Decide "unused" from VPC flow logs, not from reading code.',
      'A fix in the console is drift. The next `terraform apply` would have closed the door again, which is why the revert mattered.',
    ],
    lesson: 'Refused means the machine is there. Silence means something is in the way.',
    next: ['refused-or-silent', 'undone'],
  },
  {
    id: 'hopping',
    level: 3,
    title: 'The failure that hops',
    minutes: 20,
    where: ['catalog', 'nodes'],
    cause: ['config'],
    page: 'A node evicted all its pods. A second node is about to.',
    brief: 'First one machine, then another. The machines are identical and three weeks old. Bad batch?',
    scn: {
      setup: [set('nodes.0.disk', 81), set('nodes.1.disk', 62), set('nodes.2.disk', 54)],
      events: [
        at(-60, {
          do: 'merge',
          author: 'mei',
          msg: 'catalog: debug logging while I chase NJ-2196',
          apps: { catalog: { logLevel: 'debug' } },
        }),
      ],
    },
    pageAt: 95,
    fix: [
      [60, 'edit apps/catalog/values.yaml env.LOG_LEVEL=info'],
      [62, 'git commit -m "catalog: logging back to info"'],
      [64, 'git push'],
      [66, 'edit infra/main.tfvars node_count=4'],
      [68, 'git commit -m "room for the rollout"'],
      [70, 'terraform apply'],
    ],
    also: [
      {
        say: 'Buy time by deleting the files on the fullest disk, then fix the cause',
        cmds: [
          [60, 'ssh {node:fullest} rm -rf /var/lib/containerd/tmp/dumps'],
          [62, 'edit apps/catalog/values.yaml env.LOG_LEVEL=info'],
          [64, 'git commit -m "catalog: logging back to info"'],
          [66, 'git push'],
          [240, 'ssh {node:fullest} rm -rf /var/lib/containerd/tmp/dumps'],
        ],
      },
    ],
    healed: (w) =>
      w.series.good.slice(-45).every((v) => v > 0.99) &&
      !w.pods.some(
        (p) => p.app === 'catalog' && w.rollout.catalog.history.find((h) => h.rev === p.rev)?.spec.logLevel === 'debug',
      ),
    wrong: [
      { say: 'Drain the sick machine', cmds: [[60, 'kubectl drain {node:pressure} --ignore-daemonsets']] },
      {
        say: 'Add machines and carry on',
        cmds: [
          [60, 'edit infra/main.tfvars node_count=4'],
          [62, 'git commit -m "one more node"'],
          [64, 'terraform apply'],
        ],
      },
    ],
    hints: [
      'Suppose the machines are fine. What moved from the first to the second?',
      '`ssh` into the next node and see what fills its disk: `df -h`, then `du`.',
      'Who is writing, since when, and what was merged then?',
    ],
    what: 'Catalog was left in debug mode, where it writes a file for every request. A disk passed 85%, Kubernetes evicted everything on that machine, and the catalog pods moved to the others and kept writing. Fewer machines, more pods on each, faster every time.',
    tell: '`du` on the node showed gigabytes under catalog’s `/tmp/dumps`. The first commit of the afternoon was "debug logging while I chase NJ-2196".',
    prevent: [
      'Set `ephemeral-storage` limits, so that only the guilty pod is evicted.',
      'Give debug mode an end time.',
      'Alert on how fast a disk fills: "full in 4 hours" is more useful than "80%".',
    ],
    lesson: 'A bad machine fails alone. A bad workload brings its failure along.',
    next: ['moving-disk', 'dead-node'],
  },
  {
    id: 'will-not-stick',
    level: 2,
    title: 'The fix that will not stick',
    minutes: 10,
    where: ['web', 'git'],
    cause: ['traffic'],
    page: 'p99 is over 3 seconds and getting worse.',
    brief: 'A festival announced its line-up. The first responder wrote: "Scaled web to 14. Did not help??"',
    scn: {
      setup: [cfg({ web: { replicas: 6 }, catalog: { replicas: 12 } }, { ...bigDb, node_count: 5, node_max: 8 })],
      events: [at(10, { do: 'surge', x: 3.9, ramp: 40 }), at(75, { do: 'set', app: 'web', patch: { replicas: 14 } })],
    },
    fix: [
      [60, 'edit apps/web/values.yaml replicas=14'],
      [62, 'git commit -m "web: 14 pods for the festival"'],
      [64, 'git push'],
    ],
    also: [
      {
        say: 'Pause auto-sync, then scale',
        cmds: [
          [60, 'argocd app set web --sync-policy none'],
          [62, 'kubectl scale deploy/web --replicas=14'],
        ],
      },
    ],
    wrong: [
      { say: 'Scale with kubectl again', cmds: [[60, 'kubectl scale deploy/web --replicas=14']] },
      {
        say: 'Make the database bigger',
        cmds: [
          [60, 'edit infra/main.tfvars db_instance_class=db.r7g.4xlarge'],
          [62, 'git commit -m "bigger db"'],
          [64, 'terraform apply'],
        ],
      },
    ],
    hints: [
      'Check the claim. How many web pods are there now?',
      'Somebody else is editing the same field. `kubectl get events`.',
      'Where is the number of pods really decided?',
    ],
    what: 'The first fix was right and lasted five seconds. Argo CD saw that the cluster no longer matched git and put 6 pods back. The responder looked at the error graph instead of the pod count, and concluded that scaling did not help.',
    tell: '`SelfHeal: Restored replicas 14 -> 6` in the events. `kubectl get deploy web` showed 6.',
    prevent: [
      'Let an autoscaler own the number of pods, and leave `replicas` out of git.',
      'After every action, check that the **action** happened before judging its effect.',
      'Write "how to change things in a hurry" in the runbook, with the exact commands.',
    ],
    lesson: 'Verify the change, then the effect. Otherwise you cross the right answer off the list.',
    next: ['undone', 'late-autoscaler'],
  },
  {
    id: 'a-third-gone',
    level: 3,
    title: 'A third of everything',
    minutes: 14,
    where: ['nodes', 'catalog'],
    cause: ['hardware'],
    page: 'A node stopped reporting. Event pages are failing.',
    brief: 'You run in three zones exactly so that this would not matter.',
    scn: {
      setup: [cfg({ catalog: { spread: false, replicas: 6 }, checkout: { spread: false } })],
      events: [at(20, { do: 'loseAz', az: 'a' })],
    },
    fix: [
      [60, 'aws autoscaling set-desired-capacity --desired-capacity 4'],
      [62, 'kubectl delete pod {dead:catalog}'],
      [63, 'kubectl delete pod {dead:catalog}'],
      [64, 'kubectl delete pod {dead:catalog}'],
      [65, 'kubectl delete pod {dead:catalog}'],
      [66, 'kubectl delete pod {dead:catalog}'],
      [67, 'kubectl delete pod {dead:web}'],
    ],
    slowly: true,
    wrong: [{ say: 'Restart web', cmds: [[60, 'kubectl rollout restart deploy/web']] }],
    hints: [
      'Losing one of three zones should cost a third. How much did you lose, and of what?',
      '`kubectl get pods -o wide`: where were the catalog pods?',
      'The dead pods still count as existing. What makes Kubernetes start new ones sooner, and is there room for them?',
    ],
    what: 'Zone a lost power. Web lost a third of its pods, as planned. Catalog lost nearly all of them, because it had no spread rule and the scheduler had packed its pods onto one machine. The pods on the dead machine still counted, so for five more minutes Kubernetes did not start new ones.',
    tell: '`kubectl get pods -o wide` showed almost every catalog pod on the same node.',
    prevent: [
      'Topology spread constraints on every service, and a test that fails without them.',
      'Turn off a zone on purpose, on a weekday, once a quarter.',
      'Keep room for one zone’s worth of pods in the other two.',
    ],
    lesson: 'Redundancy you have not tested is a diagram.',
    next: ['spare-zone', 'dead-node'],
  },
  {
    id: 'where-is-my-ticket',
    level: 2,
    title: 'Where is my ticket?',
    minutes: 12,
    where: ['worker'],
    cause: ['stuck', 'release'],
    page: 'Not a page. A message from support: "40 people say they paid and never got an email."',
    brief: 'No alert, no errors, every graph green. Support is polite about it, for now.',
    scn: { setup: [cfg({}, { queue_max_receive_count: 0 })], events: [at(15, { do: 'poison', n: 3 })] },
    calm: true,
    pageAt: 420,
    metric: ['queue.age', 'age of the oldest unsent email', 'dur'],
    fix: [[60, 'aws sqs delete-message']],
    also: [
      {
        say: 'Set a limit on attempts, through Terraform',
        cmds: [
          [60, 'edit infra/main.tfvars queue_max_receive_count=5'],
          [62, 'git commit -m "queue: dead-letter after 5 tries"'],
          [64, 'terraform apply'],
        ],
      },
    ],
    wrong: [
      {
        say: 'Add workers',
        cmds: [
          [60, 'edit apps/worker/values.yaml replicas=6'],
          [62, 'git commit -m "more workers"'],
          [64, 'git push'],
        ],
      },
      { say: 'Restart the workers', cmds: [[60, 'kubectl rollout restart deploy/worker']] },
    ],
    hints: [
      'The purchase works. What happens after it, and where?',
      '`queue`, then `kubectl get pods`. What are the workers doing?',
      'The workers die on something. What were they holding? `kubectl logs deploy/worker` and `aws sqs receive-message`.',
    ],
    what: 'Three orders without tickets in them crash the email worker. A crash returns the message to the queue, so another worker picks it up and crashes as well. With no limit on attempts, three messages stopped every email.',
    tell: 'The panic in the worker’s log names a message id, and the same ids come back every 30 seconds with a growing receive count.',
    prevent: [
      'A maximum number of attempts, with a dead-letter queue and an alert on it.',
      'A promise for the invisible part: "99% of tickets are emailed within 5 minutes".',
      'Workers that catch an error, set the message aside and carry on.',
    ],
    lesson: 'If work happens later, someone has to watch later.',
    healed: (w) => w.queue.poison.length === 0 && w.queue.age < 60,
    next: ['all-green', 'which-alarm'],
  },
  {
    id: 'small-migration',
    level: 3,
    title: 'Just a small migration',
    minutes: 12,
    where: ['db'],
    cause: ['stuck'],
    page: 'Checkout is failing and uncached pages time out. Database CPU has dropped to zero.',
    brief: 'Someone added a column. It takes 20 milliseconds. They tested it.',
    scn: {
      events: [
        at(20, {
          do: 'say',
          reason: 'JobStarted',
          obj: 'job/migrate-2214',
          msg: 'ALTER TABLE events ADD COLUMN presale_at timestamptz',
        }),
        at(20, {
          do: 'lock',
          blocks: ['catalog', 'checkout'],
          table: 'events',
          holder: 'SELECT count(*) FROM events, orders …',
          sql: 'ALTER TABLE events ADD COLUMN presale_at timestamptz',
        }),
      ],
    },
    fix: [[60, 'psql "select pg_terminate_backend(4117)"']],
    also: [
      {
        say: 'Stop the migration instead, and try again tonight',
        cmds: [[60, 'psql "select pg_terminate_backend(4388)"']],
      },
    ],
    wrong: [
      { say: 'Restart checkout', cmds: [[60, 'kubectl rollout restart deploy/checkout']] },
      { say: 'Empty the cache', cmds: [[60, 'redis-cli flushall']] },
    ],
    hints: [
      'Zero CPU and a hundred active connections. What are they all doing?',
      '`pg_stat_activity` has a column for what each one waits on.',
      '`pg_locks`: follow the chain to the one who is not waiting for anybody.',
    ],
    what: 'Adding a column needs an exclusive lock for a moment. A reporting tool had opened a transaction 25 minutes earlier, read from `events`, and gone to lunch without closing it. The migration had to wait for it. And every query that came after had to wait behind the migration, because locks are given out in order.',
    tell: 'Database CPU at zero with over a hundred active connections, all with `wait_event_type = Lock`. At the end of the chain sat a session that was `idle in transaction`.',
    prevent: [
      "`SET lock_timeout = '2s'` in every migration. Let the migration fail, not the site.",
      '`idle_in_transaction_session_timeout`, so that forgotten transactions end themselves.',
      'Test migrations with traffic running. Alone, everything takes 20 milliseconds.',
    ],
    lesson: 'It was not slow. It was waiting, and everyone else was waiting behind it.',
    next: ['which-alarm', 'slow-or-down'],
  },
];

export const incident = (id) => INCIDENTS.find((i) => i.id === id);
