// A terminal onto the simulated system. Commands either read the world or
// return actions; they never change anything themselves.

import {
  APPS,
  LABEL,
  plan,
  TF_ADDR,
  avg,
  burn,
  podsOf,
  nodeOf,
  specOf,
  NODE,
  DB_CLASSES,
  traits,
  RULES,
  defaultInfra,
} from '../engine/index.js';
import { quantile, noise } from '../engine/math.js';
import { age, table, clock, pct, ms, DB_HOST, DB_IP, podIp, errorLine } from './format.js';
import { FILE, showDoor, doorDiff, doorEdit, doorCurl } from './door.js';
import { kubectl, argocd, helm, KEY_OF, parseVal, flagOf, has } from './kube.js';

export { clock, age, pct, ms, errorLine } from './format.js';

const files = (w) => [
  'infra/main.tfvars',
  ...APPS.map((a) => `apps/${a}/values.yaml`),
  ...(w.git.work.door ? [FILE] : []),
];
const show = (w, f) => {
  if (f === 'infra/main.tfvars')
    return Object.entries(w.git.work.infra)
      .map(([k, v]) => `${k.padEnd(24)} = ${typeof v === 'string' ? `"${v}"` : v}`)
      .join('\n');
  if (f === FILE) return showDoor(w.git.work.door);
  const a = f.split('/')[1];
  return Object.entries(LABEL)
    .map(([k, v]) => `${v}: ${w.git.work.apps[a][k]}`)
    .join('\n');
};
const diffOf = (p, c) => {
  const out = [];
  for (const a of APPS)
    for (const k of Object.keys(LABEL))
      if (p.apps[a][k] !== c.apps[a][k]) out.push([`apps/${a}/values.yaml`, LABEL[k], p.apps[a][k], c.apps[a][k]]);
  for (const k of Object.keys(c.infra))
    if (p.infra[k] !== c.infra[k]) out.push(['infra/main.tfvars', k, p.infra[k], c.infra[k]]);
  return [...out, ...doorDiff(p.door, c.door)];
};
const fmtDiff = (d) => {
  let last = '';
  return d
    .map(([f, k, a, b]) => {
      const h = f === last ? '' : `--- a/${f}\n+++ b/${f}\n`;
      last = f;
      return `${h}-${k}: ${a}\n+${k}: ${b}`;
    })
    .join('\n');
};

/** HEAD, HEAD~2, HEAD^^ or the start of a commit's name. */
function revision(g, a) {
  const back = a.match(/^HEAD(?:~(\d+)|(\^*))$/);
  return back ? g.commits.at(-1 - (back[1] ? +back[1] : back[2].length)) : g.commits.find((x) => x.sha.startsWith(a));
}

function git(w, args) {
  const sub = args.shift();
  const g = w.git;
  const head = g.commits.at(-1);
  if (sub === 'status') {
    const d = diffOf(head, g.work);
    return [
      `On branch main`,
      g.unpushed
        ? `Your branch is ahead of 'origin/main' by ${g.unpushed} commit(s).`
        : "Your branch is up to date with 'origin/main'.",
      d.length
        ? `Changes not yet committed:\n${[...new Set(d.map((x) => x[0]))].map((f) => `        modified:   ${f}`).join('\n')}`
        : 'nothing to commit, working tree clean',
    ].join('\n');
  }
  if (sub === 'log') {
    const n = parseInt((args.find((a) => /^-n?\d+$/.test(a)) || '-10').replace(/\D/g, ''), 10);
    return g.commits
      .slice()
      .reverse()
      .slice(0, n)
      .map(
        (c, i) =>
          `${c.sha} ${clock(c.t, false)} ${c.t < -43200 ? `(${age(w.t - c.t)} ago) ` : ''}${c.author.padEnd(6)} ${c.msg}${i === g.unpushed && g.unpushed ? '  (origin/main)' : ''}`,
      )
      .join('\n');
  }
  if (sub === 'show') {
    const c = args[0] ? revision(g, args[0]) : head;
    if (!c) throw new Error(`fatal: ambiguous argument '${args[0]}'`);
    const d = c.n ? diffOf(g.commits[c.n - 1], c) : [];
    return `commit ${c.sha}\nAuthor: ${c.author}\nDate:   ${clock(c.t)}\n\n    ${c.msg}\n\n${fmtDiff(d) || '(no configuration changes)'}`;
  }
  if (sub === 'diff') {
    const named = args.filter((a) => !a.startsWith('-')).flatMap((a) => a.split('..'));
    const [from = head, to = g.work] = named.map((a) => {
      const c = revision(g, a);
      if (!c) throw new Error(`fatal: ambiguous argument '${a}': unknown revision`);
      return c;
    });
    return fmtDiff(diffOf(from, to)) || '(no changes)';
  }
  if (sub === 'add') return '';
  if (sub === 'commit') {
    const msg = flagOf(args, '-m', '-am', '--message');
    if (!diffOf(head, g.work).length) throw new Error('nothing to commit, working tree clean');
    return {
      out: `[main] ${msg || 'Update configuration'}`,
      acts: [{ do: 'commit', msg: msg || 'Update configuration' }],
    };
  }
  if (sub === 'push')
    return g.unpushed
      ? {
          out: 'To github.com:nightjar/platform.git\n   main -> main\nWebhook delivered to Argo CD.',
          acts: [{ do: 'push' }],
        }
      : 'Everything up-to-date';
  if (sub === 'revert') {
    const c = args
      .filter((a) => !a.startsWith('-'))
      .map((a) => revision(g, a))
      .find(Boolean);
    if (!c || !c.n) throw new Error(`fatal: bad revision '${args.join(' ')}'`);
    return { out: `[main] Revert "${c.msg}"\nNot pushed yet: run git push`, acts: [{ do: 'revert', n: c.n }] };
  }
  if (sub === 'pull') return 'Already up to date.';
  throw new Error('Try: git status|log|show|diff|commit -m "…"|push|revert <sha>');
}

function edit(w, args) {
  const f = args.shift();
  const file = files(w).find(
    (x) =>
      x === f || x.split('/')[1] === f || (f === 'infra' && x.startsWith('infra')) || (f === 'gateway' && x === FILE),
  );
  if (!file) throw new Error(`Which file? ${files(w).join('  ')}`);
  if (!args.length) return `${show(w, file)}\n\nChange a value with: edit ${file} key=value`;
  const infra = file.startsWith('infra');
  const acts = [];
  const out = [];
  if (file === FILE) {
    for (const pair of args) {
      const i = pair.indexOf('=');
      if (i < 1)
        throw new Error(
          `Write it as one word, with quotes around the value: edit ${FILE} route.artists="PathPrefix /artists"`,
        );
      const [key, val, was] = doorEdit(w, pair.slice(0, i), pair.slice(i + 1).replace(/^["']|["']$/g, ''));
      acts.push({ do: 'edit', file: 'gateway', key, val });
      out.push(`${pair.slice(0, i)}: ${was} -> ${val === '' ? '(removed)' : val}`);
    }
    return {
      out: `${file}\n${out.map((x) => `  ${x}`).join('\n')}\nSaved, not committed. Next: git commit -m "…" and git push.`,
      acts,
    };
  }
  for (const pair of args.join(' ').split(/\s+(?=[\w.]+=)/)) {
    const [k, ...r] = pair.split('=');
    const v = parseVal(r.join('='));
    const key = infra
      ? Object.hasOwn(defaultInfra(), k)
        ? k
        : null
      : KEY_OF[k.toLowerCase()] || (Object.hasOwn(LABEL, k) ? k : null);
    if (!key) throw new Error(`No key "${k}" in ${file}. See: cat ${file}`);
    const now = infra ? w.git.work.infra[key] : w.git.work.apps[file.split('/')[1]][key];
    if (typeof now !== typeof v) throw new Error(`${k} is a ${typeof now}, for example ${now}`);
    if (key === 'db_instance_class' && !DB_CLASSES[v])
      throw new Error(`Instance classes here: ${Object.keys(DB_CLASSES).join(', ')}`);
    acts.push({ do: 'edit', file: infra ? 'infra' : file.split('/')[1], key, val: v });
    out.push(`${k}: ${now} -> ${v}`);
  }
  return {
    out: `${file}\n${out.map((x) => `  ${x}`).join('\n')}\nSaved, not committed. ${infra ? 'Next: git commit, then terraform plan.' : 'Next: git commit -m "…" and git push.'}`,
    acts,
  };
}

function terraform(w, args) {
  const sub = args[0];
  const p = plan(w);
  const body = p
    .map(
      (c) =>
        `  # ${c.addr} will be updated in-place\n  ~ ${c.key} = ${JSON.stringify(c.from)} -> ${JSON.stringify(c.to)}${c.key === 'db_instance_class' ? '\n    # note: a Multi-AZ failover, about 60 s without a database' : c.key === 'db_max_connections' ? '\n    # note: static parameter, the database restarts' : ''}`,
    )
    .join('\n\n');
  const n = new Set(p.map((c) => c.addr)).size;
  if (sub === 'plan')
    return p.length
      ? `Terraform compared the real infrastructure with infra/main.tfvars:\n\n${body}\n\nPlan: 0 to add, ${n} to change, 0 to destroy.`
      : 'No changes. Your infrastructure matches the configuration.';
  if (sub === 'apply')
    return p.length
      ? {
          out: `${body}\n\n${[...new Set(p.map((c) => c.addr))].map((a) => `${a}: Modifying...`).join('\n')}\nApply started: ${n} to change.`,
          acts: [{ do: 'tf', who: 'you' }],
        }
      : 'No changes. Your infrastructure matches the configuration.';
  if (sub === 'state')
    return Object.values(TF_ADDR)
      .filter((x, i, a) => a.indexOf(x) === i)
      .join('\n');
  throw new Error('Try: terraform plan|apply|state list');
}

function aws(w, args) {
  const [svc, op] = args;
  const sgId = 'sg-0db41f';
  if (svc === 'rds') {
    if (op === 'describe-db-instances')
      return table(
        ['DBInstanceIdentifier', 'Class', 'vCPU', 'Status', 'CPU', 'Connections', 'FreeStorage'],
        [
          [
            'nightjar-db',
            w.aws.db_instance_class,
            DB_CLASSES[w.aws.db_instance_class].vcpu,
            w.t < w.db.downUntil
              ? 'rebooting'
              : w.tfOps.some((o) => o.key.startsWith('db_'))
                ? 'modifying'
                : 'available',
            pct(w.flow.db.util),
            w.db.conns,
            pct(1 - w.db.diskPct / 100),
          ],
        ],
      );
    if (op === 'reboot-db-instance') return { out: 'nightjar-db: rebooting', acts: [{ do: 'reboot' }] };
  }
  if (svc === 'ec2') {
    if (op === 'describe-security-groups')
      return `GroupId: ${sgId}  (nightjar-db)\nIngress:\n${w.aws.db_allow_from_nodes ? '  tcp 5432  from sg-0nodes  "EKS nodes"' : '  (no rules)'}\nEgress:\n  all`;
    if (op === 'authorize-security-group-ingress')
      return {
        out: '{ "Return": true, "SecurityGroupRules": [{ "FromPort": 5432, "ReferencedGroupId": "sg-0nodes" }] }',
        acts: [{ do: 'aws', key: 'db_allow_from_nodes', val: true }],
      };
    if (op === 'revoke-security-group-ingress')
      return { out: '{ "Return": true }', acts: [{ do: 'aws', key: 'db_allow_from_nodes', val: false }] };
    if (op === 'describe-instance-status')
      return table(
        ['InstanceId', 'Zone', 'State', 'SystemStatus', 'InstanceStatus'],
        w.nodes.map((n) => [
          n.name,
          `us-east-1${n.az}`,
          'running',
          n.deadAt !== null ? 'impaired' : 'ok',
          n.deadAt !== null ? 'impaired' : 'ok',
        ]),
      );
  }
  if (svc === 'health')
    return w.lostAz
      ? `us-east-1${w.lostAz}: INCREASED_ERROR_RATES  "We are investigating a loss of power in a single Availability Zone."`
      : 'No open events in us-east-1.';
  if (svc === 'cloudtrail')
    return w.trail.length
      ? table(
          ['TIME', 'WHO', 'VIA', 'CHANGE'],
          w.trail.map((x) => [clock(x.t), x.who, x.via, x.what]),
        )
      : 'No infrastructure changes recorded today.';
  if (svc === 'sqs') {
    if (op === 'get-queue-attributes')
      return `QueueUrl:                      …/nightjar-emails\nApproximateNumberOfMessages:   ${Math.round(w.queue.depth)}\nApproximateAgeOfOldestMessage: ${age(w.queue.age)}\nmaxReceiveCount:               ${w.aws.queue_max_receive_count || 'not set (messages are retried forever)'}\nDead-letter queue:             ${w.queue.dlq} message(s)`;
    if (op === 'purge-queue')
      return { out: `Purged. ${Math.round(w.queue.depth)} unsent emails deleted for good.`, acts: [{ do: 'purge' }] };
    if (op === 'delete-message')
      return { out: 'Moved the failing messages to the dead-letter queue.', acts: [{ do: 'dropPoison' }] };
    if (op === 'receive-message')
      return w.queue.poison.length
        ? w.queue.poison
            .map(
              (m) => `${m.id}  ApproximateReceiveCount=${m.seen}  body={"order":"ord_${m.id.slice(2)}","tickets":[]}`,
            )
            .join('\n')
        : 'm-4410  ApproximateReceiveCount=1  body={"order":"ord_4410","tickets":["A12","A13"]}';
  }
  if (svc === 'elbv2' && w.gw)
    return table(
      ['Target', 'Zone', 'State', 'What it is'],
      [
        ['10.0.1.81', 'us-east-1a', 'healthy', 'gateway pod'],
        ['10.0.2.64', 'us-east-1b', 'healthy', 'gateway pod'],
      ],
    );
  if (svc === 'elbv2')
    return table(
      ['Target', 'Zone', 'State', 'Reason'],
      podsOf(w, 'web').map((p) => {
        const n = nodeOf(w, p);
        return [
          podIp(w, p),
          n ? `us-east-1${n.az}` : '-',
          p.ready ? 'healthy' : n?.deadAt != null ? 'unhealthy' : 'initial',
          p.ready ? '' : n?.deadAt != null ? 'Target.Timeout' : 'Target.HealthChecks',
        ];
      }),
    );
  if (svc === 'autoscaling' || svc === 'eks') {
    if (/rebalance|suspend|update/.test(op || '') || op === 'set-desired-capacity') {
      const n = parseInt(flagOf(args, '--desired-capacity') || '0', 10);
      if (n > 0 && n <= 10)
        return {
          out: `Desired capacity set to ${n}`,
          acts: [{ do: 'aws', key: 'node_count', val: n }, { do: 'rebalance' }],
        };
      throw new Error('Try: aws autoscaling set-desired-capacity --desired-capacity 4');
    }
    return table(
      ['NodeGroup', 'Desired', 'Max', 'Running', 'Autoscaling'],
      [
        [
          'main',
          w.aws.node_count,
          w.aws.node_max,
          w.nodes.filter((n) => n.ready && n.deadAt === null).length,
          w.aws.node_autoscaling,
        ],
      ],
    );
  }
  if (svc === 'route53')
    return table(
      ['Name', 'Type', 'TTL', 'Value'],
      [
        ['www.nightjar.example', 'A (alias)', w.dns.ttl, 'd1nj4r.cloudfront.net'],
        ['_acme-challenge.www', 'TXT', 60, w.cert.solverOk ? '"kTq…"' : '(missing)'],
      ],
    );
  if (svc === 'iam') {
    if (op === 'attach-role-policy' || op === 'put-role-policy')
      return {
        out: 'cert-manager may change records in the nightjar.example zone again.',
        acts: [{ do: 'fixSolver' }],
      };
    return `Role: cert-manager\nPolicies: ${w.cert.solverOk ? 'AcmeDns01 (route53:ChangeResourceRecordSets on nightjar.example)' : '(none attached)'}`;
  }
  throw new Error(
    'Try: aws rds describe-db-instances | ec2 describe-security-groups | cloudtrail lookup-events | sqs get-queue-attributes | elbv2 describe-target-health | autoscaling describe | health describe-events',
  );
}

function psql(w, args) {
  const q = args
    .filter((a) => a !== '-c')
    .join(' ')
    .trim();
  const s = q.toLowerCase();
  const D = w.db;
  const f = w.flow.db;
  if (!w.aws.db_allow_from_nodes)
    throw new Error(
      `psql: error: connection to server at "${DB_HOST}" (${DB_IP}), port 5432 failed: Operation timed out\n        Is the server running on that host and accepting TCP/IP connections?`,
    );
  if (w.t < D.downUntil)
    throw new Error(
      `psql: error: connection to server at "${DB_HOST}" (${DB_IP}), port 5432 failed: Connection refused`,
    );
  if (!q)
    return `Queries worth knowing:\n  psql "select * from pg_stat_activity"        who is connected, and what are they waiting for\n  psql "select * from pg_locks"                who is blocking whom\n  psql "select * from pg_stat_statements"      which queries use the CPU\n  psql "show max_connections"\n  psql "select pg_terminate_backend(<pid>)"`;
  if (s.includes('pg_terminate_backend') || s.includes('pg_cancel_backend')) {
    const pid = parseInt((s.match(/\((\d+)\)/) || [])[1], 10);
    const which =
      pid === 4117 && D.lock ? 'holder' : pid === 4388 && D.lock ? 'waiter' : pid === 3901 && D.heavy ? 'heavy' : null;
    return which
      ? { out: ` pg_terminate_backend\n----------------------\n t`, acts: [{ do: 'killQuery', which }] }
      : ' pg_terminate_backend\n----------------------\n f\nWARNING:  PID is not a PostgreSQL backend process';
  }
  if (s.includes('pg_stat_activity')) {
    const act = Math.round(f.active || 0);
    const rows = [];
    if (D.lock) {
      rows.push([
        4117,
        'metabase',
        'idle in transaction',
        'Client',
        age(w.t - D.lock.since + 1500),
        D.lock.holder || 'SELECT count(*) FROM events, orders …',
      ]);
      rows.push([
        4388,
        'migrate',
        'active',
        'Lock',
        age(w.t - D.lock.since),
        D.lock.sql || 'ALTER TABLE events ADD COLUMN …',
      ]);
    }
    if (D.heavy)
      rows.push([
        3901,
        'metabase',
        'active',
        '-',
        age(w.t - (D.heavy.since ?? 0) + 60),
        'SELECT date_trunc(…), sum(…) FROM orders JOIN events …',
      ]);
    const blocked = D.lock ? Math.max(0, Math.round(D.lock.waiting)) : 0;
    const n = Math.max(1, act - blocked);
    if (blocked)
      rows.push([
        `(${blocked} rows)`,
        'catalog/checkout',
        'active',
        'Lock',
        'up to 1s',
        'SELECT … FROM events WHERE id = $1',
      ]);
    if (n > 1 || !D.lock)
      rows.push([
        `(${n} rows)`,
        'catalog/checkout',
        'active',
        n > 20 ? 'CPU (runnable)' : '-',
        ms(f.p50),
        podsOf(w, 'catalog').some((p) => traits('catalog', specOf(w, p).image).queries)
          ? 'SELECT seats.* FROM seats WHERE section_id = $1'
          : 'SELECT … FROM events WHERE id = $1',
      ]);
    rows.push([
      `(${Math.max(0, Math.round(D.conns - act))} rows)`,
      'catalog/checkout/worker',
      'idle',
      'Client',
      '-',
      '',
    ]);
    return table(['pid', 'application', 'state', 'wait_event_type', 'running for', 'query'], rows);
  }
  if (s.includes('pg_locks') || s.includes('pg_blocking'))
    return D.lock
      ? table(
          ['blocked', 'waits for', 'blocked by', 'which is'],
          [
            [
              4388,
              `AccessExclusiveLock on ${D.lock.table || 'events'}`,
              4117,
              'idle in transaction, holds AccessShareLock',
            ],
            [
              `(${Math.round(D.lock.waiting)} rows)`,
              `AccessShareLock on ${D.lock.table || 'events'}`,
              4388,
              'waiting itself, but ahead of them in the lock queue',
            ],
          ],
        )
      : '(0 rows)  nobody is blocked';
  if (s.includes('pg_stat_statements')) {
    const reads = w.edges['catalog>db']?.sent || 0;
    const wr = (w.edges['checkout>db']?.sent || 0) + (w.edges['worker>db']?.sent || 0);
    const extra = podsOf(w, 'catalog').some((p) => traits('catalog', specOf(w, p).image).queries);
    const qn = extra ? 40 : 0;
    const rows = [
      ['SELECT … FROM events WHERE id = $1', reads, 20 * D.slow],
      ['INSERT INTO orders …', wr, 5],
    ];
    if (qn) rows.unshift(['SELECT seats.* FROM seats WHERE section_id = $1', reads * qn, 2.5]);
    if (D.heavy) rows.unshift(['SELECT date_trunc(…), sum(…) FROM orders JOIN events …', 0.01, 480000]);
    const tot = rows.reduce((x, r) => x + r[1] * r[2], 0) || 1;
    return table(
      ['query', 'calls/s', 'mean', 'share of time'],
      rows
        .sort((a, b) => b[1] * b[2] - a[1] * a[2])
        .map((r) => [r[0], r[1].toFixed(r[1] < 1 ? 2 : 0), ms(r[2]), pct((r[1] * r[2]) / tot)]),
    );
  }
  if (s.includes('max_connections'))
    return ` max_connections\n-----------------\n ${D.maxConn}\n\n in use: ${D.conns}${D.pooler ? ' (through PgBouncer)' : ''}, wanted by the pods: ${D.wantConns}`;
  return 'This terminal knows a few catalogue queries. Type psql on its own to see them.';
}

const METRICS = {
  __proto__: null,
  request_rate: ['requests per second arriving', (w, a, s) => avg(w, `${a}.arr`, s)],
  goodput: ['requests per second answered', (w, a, s) => avg(w, `${a}.done`, s)],
  error_ratio: ['share of requests that fail', (w, a, s) => avg(w, `${a}.fail`, s)],
  latency_p50_ms: ['', (w, a, s) => avg(w, `${a}.p50`, s)],
  latency_p99_ms: ['', (w, a, s) => avg(w, `${a}.p99`, s)],
  cpu_utilisation: ['CPU used, as a share of the limit', (w, a, s) => avg(w, `${a}.util`, s)],
  cpu_throttled_ratio: [
    'share of 100 ms slices that hit the CPU limit',
    (w, a, s) => (a === 'db' ? 0 : avg(w, `${a}.thr`, s)),
  ],
  workers_busy: ['share of request workers in use', (w, a, s) => (a === 'db' ? 0 : avg(w, `${a}.busy`, s))],
  queue_length: ['requests waiting', (w, a, s) => avg(w, `${a}.q`, s)],
};
function promtool(w, args) {
  const q = args.filter((a) => !['query', 'instant', 'http://prometheus:9090'].includes(a)).join('');
  if (!q)
    return `Metrics, as service:<name>:<window>. Example:\n  query 'service:error_ratio:5m{service="checkout"}'\n\n${table(['NAME', 'MEANING'], [...Object.entries(METRICS).map(([k, v]) => [k, v[0]]), ['slo:burn_rate', '1 = spending the error budget exactly on schedule'], ['slo:good_ratio', 'share of visitor requests that are good']])}`;
  const m = q.match(/^(?:service:)?([a-z_0-9]+|slo:[a-z_]+)(?::(\d+)(s|m|h))?(?:\{(.*)\})?$/);
  if (!m)
    throw new Error(
      `parse error: this small Prometheus reads one metric at a time, not whole expressions.\nFor example:  query 'service:error_ratio:5m{service="checkout"}'   or   query slo:burn_rate:1h\nType query on its own for the list.`,
    );
  const secs = m[2] ? parseInt(m[2], 10) * { s: 1, m: 60, h: 3600 }[m[3]] : 60;
  if (m[1] === 'slo:burn_rate') return `{} => ${burn(w, secs).toFixed(2)}`;
  if (m[1] === 'slo:good_ratio') return `{} => ${avg(w, 'good', secs).toFixed(5)}`;
  if (!METRICS[m[1]]) throw new Error(`unknown metric "${m[1]}". Type query on its own for the list`);
  const only = (m[4] || '').match(/service="?([a-z]+)/)?.[1];
  return ['web', 'catalog', 'checkout', 'worker', 'db']
    .filter((a) => !only || a === only)
    .map((a) => `{service="${a}"} => ${METRICS[m[1]][1](w, a, secs).toFixed(3)}`)
    .join('\n');
}

/** One representative request, cut into spans. Also used by the "Follow a request" page. */
export function trace(w, kind = 'browse', slow = false) {
  const F = w.flow;
  const p = slow ? 0.95 : 0.5;
  const spans = [];
  let at = 0;
  const q = (d) => Math.max(0.3, quantile(d, p));
  const add = (depth, svc, name, start, dur, err) => {
    spans.push({ depth, svc, name, start, dur, err });
    return start + dur;
  };
  const T = w.live;
  const cap = (e, d) => {
    const s = e.slow > 0.5;
    return [s ? e.timeout : Math.min(q(d), e.timeout), s || e.fast > 0.5 || e.err > 0.5 ? e.why : null];
  };
  const root = spans.length;
  add(0, 'edge', `${kind === 'buy' ? 'POST /orders' : 'GET /events/1041'}`, 0, 0);
  at = add(1, 'edge', 'CloudFront: TLS and cache lookup', 0, 6 + noise(w.seed, 'e', w.t) * 4);
  at = add(1, 'alb', w.gw ? 'Load balancer picks a gateway pod' : 'Load balancer picks a web pod', at, 1.4);
  if (w.gw) at = add(1, 'gateway', `${w.gw.spec.engine}: match a rule, pick a web pod`, at, 0.4);
  const web0 = at;
  const webI = spans.length;
  add(1, 'web', 'web: handle request', at, 0);
  if (F.web.wait > 5) at = add(2, 'web', 'wait for a free worker', at, F.web.wait);
  at = add(2, 'web', 'render', at, F.web.cpu ? T.web && F.web.own50 - F.web.wait : 6);
  if (kind !== 'buy') {
    const e = w.edges['web>catalog'];
    const catI = spans.length;
    const c0 = at;
    add(2, 'catalog', 'GET catalog/events/1041', at, 0);
    if (F.catalog.wait > 5) at = add(3, 'catalog', 'wait for a free worker', at, F.catalog.wait);
    at = add(3, 'catalog', 'parse', at, 2);
    at = add(3, 'redis', 'GET event:1041', at, 0.6 + (slow ? 0.8 : 0));
    if (slow || w.redis.hit < 0.5) {
      const d = w.edges['catalog>db'];
      const [ms1, er] = cap(d, d.dist);
      for (let i = 0; i < (er ? Math.min(3, T.catalog.retries + 1) : 1); i++)
        at = add(3, 'db', `SELECT … FROM events${i ? ` (retry ${i})` : ''}`, at, ms1, er);
      if (!er) at = add(3, 'redis', 'SET event:1041 EX 300', at, 0.6);
    }
    at = add(3, 'catalog', 'encode JSON', at, 2);
    spans[catI].dur = at - c0;
    if (e.f > 0.5) spans[catI].err = e.why;
    at = giveUp(spans, catI, T.web.timeout, T.web.retries + 1) || at;
  } else {
    const c0 = at;
    const ci = spans.length;
    const e = w.edges['web>checkout'];
    add(2, 'checkout', 'POST checkout/orders', at, 0);
    if (F.checkout.wait > 5) at = add(3, 'checkout', 'wait for a free worker', at, F.checkout.wait);
    const d = w.edges['checkout>db'];
    const [d1, er] = cap(d, d.dist);
    let paid = true;
    at = add(3, 'db', 'INSERT INTO orders …', at, d1, er);
    if (!er && !w.flags.payLater) {
      const k = w.edges['checkout>pay'];
      const [k1, e2] = cap(k, F.pay);
      paid = !e2;
      for (let i = 0; i < (e2 ? T.checkout.retries + 1 : 1); i++)
        at = add(
          3,
          'pay',
          `POST api.payments.example/charges${i ? ` (retry ${i})` : ''}`,
          at,
          k.fast > 0.5 ? 4 : k1,
          e2,
        );
    }
    // No money, no ticket: without an answer from the payment company it stops here.
    if (!er && paid) {
      at = add(3, 'db', "UPDATE orders SET status='paid'", at, d1);
      at = add(3, 'queue', 'SendMessage emails', at, 8);
    }
    spans[ci].dur = at - c0;
    if (e.final > 0.5) spans[ci].err = e.why;
    at = giveUp(spans, ci, T.web.timeout, T.web.retries + 1) || at;
  }
  at = add(2, 'web', 'write response', at, 0.8);
  spans[webI].dur = at - web0;
  spans[root].dur = at + 2;
  spans[root].err = spans.find((s) => s.err)?.err || null;
  return spans;
}
/** A caller that gives up stops waiting: cut its child span at the timeout, and show the retries. */
function giveUp(spans, i, timeout, tries) {
  const s = spans[i];
  if (s.dur <= timeout * 1.02) return 0;
  const cut = s.start + timeout;
  for (let k = spans.length - 1; k > i; k--) {
    if (spans[k].start >= cut) spans.splice(k, 1);
    else if (spans[k].start + spans[k].dur > cut) spans[k].dur = cut - spans[k].start;
  }
  s.dur = timeout;
  s.err = 'timeout';
  for (let r = 1; r < tries; r++)
    spans.push({
      depth: s.depth,
      svc: s.svc,
      name: `${s.name} (retry ${r})`,
      start: s.start + timeout * r,
      dur: timeout,
      err: 'timeout',
    });
  return s.start + timeout * tries;
}
const drawTrace = (spans) => {
  const total = spans[0].dur;
  const W = 34;
  return table(
    ['SPAN', 'DURATION', ''],
    spans.map((s) => {
      const a = Math.round((s.start / total) * W);
      const b = Math.max(1, Math.round((s.dur / total) * W));
      return [
        '  '.repeat(s.depth) + `${s.svc}  ${s.name}`,
        ms(s.dur),
        `${' '.repeat(a)}${'='.repeat(Math.min(b, W - a + 1))}${s.err ? `  ! ${s.err}` : ''}`,
      ];
    }),
  );
};

function onHost(w, host, line) {
  const n = w.nodes.find((x) => x.name === host);
  const ps = w.pods.filter((p) => p.node === n.id);
  if (n.deadAt !== null) throw new Error(`ssh: connect to host ${host} port 22: Operation timed out`);
  const [c, ...a] = line.split(/\s+/);
  const used = n.cpu * 100;
  if (c === 'df')
    return table(
      ['Filesystem', 'Size', 'Used', 'Avail', 'Use%', 'Mounted on'],
      [
        [
          '/dev/nvme0n1p1',
          '80G',
          `${(n.disk * 0.8).toFixed(0)}G`,
          `${(80 - n.disk * 0.8).toFixed(0)}G`,
          `${Math.round(n.disk)}%`,
          '/',
        ],
        ['tmpfs', '7.8G', '1.2M', '7.8G', '1%', '/run'],
      ],
    );
  if (c === 'du')
    return ps
      .map(
        (p) =>
          `${specOf(w, p).logLevel === 'debug' ? `${((n.disk * 0.8 * 0.4) / Math.max(1, ps.filter((x) => specOf(w, x).logLevel === 'debug').length)).toFixed(1)}G` : '12M'}\t/var/lib/containerd/…/${p.name}/tmp`,
      )
      .concat('9.1G\t/var/lib/containerd (images)')
      .join('\n');
  if (c === 'free') {
    const m = 1900 + ps.reduce((s, p) => s + p.mem, 0);
    return table(['', 'total', 'used', 'available'], [['Mem:', '15872', Math.round(m), Math.round(15872 - m)]]);
  }
  if (c === 'uptime')
    return `${clock(w.t)} up ${age(w.t - n.born)}, load average: ${(n.cpu * 4).toFixed(2)}, ${(n.cpu * 4 * 0.97).toFixed(2)}, ${(n.cpu * 4 * 0.93).toFixed(2)}   (4 cores)`;
  if (c === 'top' || c === 'ps')
    return `%Cpu(s): ${used.toFixed(1)} us,  ${(100 - used).toFixed(1)} id\n${table(['PID', 'COMMAND', '%CPU', 'RES'], [...(n.stress ? [[901, 'batch-report (no CPU limit)', ((n.stress / 1000) * 100).toFixed(0), '640M']] : []), ...ps.filter((p) => p.started !== null).map((p, i) => [2100 + i * 37, p.app, ((w.flow[p.app].cpu / Math.max(1, w.flow[p.app].n || 1)) * 100).toFixed(0), `${Math.round(p.mem)}M`])])}`;
  if (c === 'dmesg' || c === 'journalctl') {
    const ev = w.events
      .filter((e) => ps.some((p) => e.obj === `pod/${p.name}`) || e.obj === `node/${n.name}`)
      .slice(-10);
    return ev.length
      ? ev
          .map(
            (e) =>
              `${clock(e.t)} ${c === 'dmesg' && e.reason === 'OOMKilling' ? 'Memory cgroup out of memory: Killed process' : `kubelet: ${e.reason}:`} ${e.msg}`,
          )
          .join('\n')
      : '-- No entries --';
  }
  if (c === 'ss')
    return `TCP: ${Math.round(ps.length * 24 + (w.flow.web.conc || 0))} (estab ${Math.round(ps.length * 18 + (w.flow.web.conc || 0) / 3)}, timewait ${Math.round(w.user.rps / 3)})`;
  if (c === 'rm') return { out: 'removed request dumps from /tmp', acts: [{ do: 'cleanDisk', node: n.name }] };
  if (c === 'kill' || c === 'pkill')
    return n.stress
      ? { out: '', acts: [{ do: 'patch', path: `nodes.${w.nodes.indexOf(n)}.stress`, val: 0 }] }
      : 'no process found';
  throw new Error(`${c}: on a node you can use df, du, free, top, ps, uptime, dmesg, journalctl, ss, rm, exit`);
}

function network(w, c, args, inPod) {
  const host = args.find((a) => !a.startsWith('-') && !a.startsWith('+') && a.length > 3) || '';
  if (c === 'dig') {
    const only = args.includes('+short');
    const kind = args.find((a) => /^(ns|mx|txt|aaaa|cname)$/i.test(a))?.toUpperCase();
    if (/nightjar\.example/.test(host) && kind)
      return kind === 'NS'
        ? 'nightjar.example.  172800  IN  NS  ns-412.awsdns-51.com.\nnightjar.example.  172800  IN  NS  ns-1180.awsdns-19.org.'
        : `;; no ${kind} records for ${host}`;
    if (/nightjar\.example/.test(host) && only) return '203.0.113.24';
    if (/rds|db/.test(host) && only) return DB_IP;
    if (/nightjar\.example/.test(host))
      return `;; ANSWER SECTION:\nwww.nightjar.example.  ${w.dns.ttl}  IN  A  203.0.113.24\n;; Query time: 2 msec`;
    if (/rds|db/.test(host)) return `;; ANSWER SECTION:\n${DB_HOST}.  5  IN  A  ${DB_IP}\n;; Query time: 1 msec`;
    const a = APPS.find((x) => host.startsWith(x));
    return a
      ? `;; ANSWER SECTION:\n${a}.default.svc.cluster.local.  5  IN  A  172.20.${40 + APPS.indexOf(a) * 31}.${17 + APPS.indexOf(a) * 60}`
      : `;; status: NXDOMAIN`;
  }
  if (c === 'nc') {
    const db = /rds|db|10\.0\.20/.test(args.join(' '));
    if (db && !w.aws.db_allow_from_nodes)
      throw new Error(`nc: connect to ${DB_IP} port 5432 (tcp) timed out: Operation now in progress`);
    if (db && w.t < w.db.downUntil)
      throw new Error(`nc: connect to ${DB_IP} port 5432 (tcp) failed: Connection refused`);
    return `Connection to ${args.at(-2)} ${args.at(-1)} port [tcp/*] succeeded!`;
  }
  if (c === 'openssl') {
    const left = w.cert.expiresAt - w.t;
    return `subject=CN = www.nightjar.example\nissuer=C = US, O = Let's Encrypt, CN = E7\nnotAfter=${left > 0 ? `in ${age(left)}` : `${age(-left)} ago`}\nVerify return code: ${left > 0 ? '0 (ok)' : '10 (certificate has expired)'}`;
  }
  if (c === 'curl') {
    if (/^(https?:\/\/)?(localhost|127\.0\.0\.1)/.test(host)) {
      if (inPod) return 'HTTP/1.1 200 OK\n\nok';
      const port = host.match(/:(\d+)/)?.[1] ?? '80';
      throw new Error(
        `curl: (7) Failed to connect to localhost port ${port}: Connection refused\n(localhost is your own laptop. Nightjar runs elsewhere: curl https://www.nightjar.example)`,
      );
    }
    if (/payments/.test(host)) {
      const P = w.pay;
      if (P.down) throw new Error('curl: (7) Failed to connect to api.payments.example port 443: Connection refused');
      return `HTTP/2 ${P.over ? '429' : '200'}${P.over ? `\nretry-after: 10\nx-ratelimit-limit: ${P.limit} per second (rejected requests count)` : ''}\ntime_total: ${((P.p50 * P.slow) / 1000).toFixed(3)}s`;
    }
    const blind = args.some((a) => a === '--insecure' || /^-[a-zA-Z]*k/.test(a));
    if (w.t >= w.cert.expiresAt && !blind)
      throw new Error('curl: (60) SSL certificate problem: certificate has expired');
    let rule = '';
    if (w.gw) {
      const m = args.indexOf('-X');
      const hs = args.flatMap((a, i) => (a === '-H' && args[i + 1]?.includes(':') ? [args[i + 1].split(/:\s*/)] : []));
      const url = args.find((a) => /nightjar|^\//.test(a)) || '/';
      const path = url.replace(/^(https?:\/\/)?[^/]*/, '') || '/';
      const d = doorCurl(w, path, m >= 0 ? args[m + 1] : /order/.test(path) ? 'POST' : 'GET', Object.fromEntries(hs));
      if (d.code) return `HTTP/2 ${d.code}\nserver: ${w.gw.spec.engine === 'nginx' ? 'nginx' : 'traefik'}\n\n${d.why}.`;
      rule = `\nmatched rule: ${d.rule}`;
    }
    const buy = /order|checkout/.test(host);
    const ok = buy ? w.user.buy : w.user.browse;
    // Without the check of the certificate, the request reaches servers that are fine.
    const bad = noise(w.seed, 'curl', w.t) > (blind && w.t >= w.cert.expiresAt ? 1 : ok);
    return `HTTP/2 ${bad ? (w.flow.web.n ? 500 : 503) : 200}\nserver: CloudFront\ntime_namelookup: 0.002s  time_connect: 0.011s  time_appconnect: 0.024s  time_total: ${((bad ? w.user.p99 : w.user.p50) / 1000 + 0.02).toFixed(3)}s${rule}`;
  }
  return '';
}

export const HELP = `Look
  kubectl get pods|deploy|nodes|hpa|events     kubectl describe pod|deploy|node <name>
  kubectl logs deploy/<app>                    kubectl top pods|nodes
  alerts · slo · trace browse|buy [--slow] · query · psql · redis-cli info · queue
  dig · curl · nc · openssl s_client           ssh <node>  then  df -h, top, dmesg
  With a gateway in the cluster: kubectl logs deploy/gateway · kubectl describe httproute www

What changed?
  git log · git show <sha> · argocd app diff <app> · terraform plan · aws cloudtrail lookup-events

Act, quickly (the cluster)
  kubectl scale|rollout undo|set|delete pod|cordon|drain
  edgectl shed <percent> · flagctl set <flag> on|off · argocd app set <app> --sync-policy none

Act, properly (git)
  edit apps/<app>/values.yaml key=value · edit infra/main.tfvars key=value · edit gateway/values.yaml key=value
  git commit -m "…" · git push · git revert <sha> · terraform apply

Pipes work: | grep, head, tail, wc -l`;

export const COMMANDS = [
  'kubectl',
  'git',
  'argocd',
  'terraform',
  'aws',
  'psql',
  'redis-cli',
  'helm',
  'edit',
  'cat',
  'ls',
  'alerts',
  'slo',
  'trace',
  'query',
  'queue',
  'dig',
  'curl',
  'nc',
  'openssl',
  'ssh',
  'edgectl',
  'flagctl',
  'cmctl',
  'help',
  'clear',
];

function one(w, line, sh) {
  const args = (line.match(/[^\s"'=]+=(?:"[^"]*"|'[^']*')|"[^"]*"|'[^']*'|\S+/g) || []).map((x) =>
    /^["'].*["']$/.test(x) ? x.slice(1, -1) : x,
  );
  if (!args.length) return '';
  if (sh.host) {
    if (args[0] === 'exit' || args[0] === 'logout') {
      sh.host = null;
      return 'Connection closed.';
    }
    return onHost(w, sh.host, line);
  }
  let c = args.shift();
  if (c === 'k') c = 'kubectl';
  if (c === 'tf') c = 'terraform';
  if (c === 'sudo') c = args.shift();
  switch (c) {
    case 'help':
    case '?':
      return HELP;
    case 'kubectl': {
      const r = kubectl(w, args);
      return r?.shell !== undefined ? one(w, r.shell, { pod: true }) : r;
    }
    case 'argocd':
      return argocd(w, args);
    case 'helm':
      return helm(w, args);
    case 'git':
      return git(w, args);
    case 'edit':
    case 'vim':
    case 'vi':
    case 'nano':
    case 'code':
      return edit(w, args);
    case 'cat': {
      const f = files(w).find((x) => x === args[0] || x.endsWith(args[0] || '?'));
      if (!f) throw new Error(`cat: ${args[0] || ''}: No such file. Files: ${files(w).join('  ')}`);
      return show(w, f);
    }
    case 'ls':
      return files(w).join('\n');
    case 'terraform':
      return terraform(w, args);
    case 'aws':
      return aws(w, args);
    case 'psql':
      return psql(w, args);
    case 'redis-cli': {
      if (/flushall|flushdb/i.test(args[0] || '')) return { out: 'OK', acts: [{ do: 'flush' }] };
      const f = w.flow.catalog.done;
      return `# Stats\nkeyspace_hits_per_sec:${Math.round(f * w.redis.hit)}\nkeyspace_misses_per_sec:${Math.round(f * (1 - w.redis.hit))}\nhit_ratio:${w.redis.hit.toFixed(3)}\n# Keyspace\ndb0:keys=${Math.round(184000 * w.redis.warm)},avg_ttl=300`;
    }
    case 'query':
    case 'promtool':
      return promtool(w, args);
    case 'alerts':
    case 'amtool': {
      const a = Object.values(w.alerts).filter((x) => x.firing !== null);
      return a.length
        ? table(
            ['ALERT', 'SINCE', 'WHO', 'SUMMARY'],
            a
              .sort((x, y) => x.firing - y.firing)
              .map((x) => [
                x.name,
                w.t - x.firing > 43200 ? `${age(w.t - x.firing)} ago` : clock(x.firing),
                x.page ? 'pages you' : 'ticket',
                x.say,
              ]),
          )
        : `No alerts firing. ${RULES.length} rules loaded.`;
    }
    case 'slo':
      return `Objective      99.9% of visitor requests answered without error in under 1 s, over 30 days\nLast minute    ${pct(avg(w, 'good', 60), 2)} good   (browse ${pct(w.user.browse, 1)}, buy ${pct(w.user.buy, 1)})\nBurn rate      1m ${burn(w, 60).toFixed(1)}x   5m ${burn(w, 300).toFixed(1)}x   (1x lasts exactly 30 days)\nBudget         43m 12s of full outage per 30 days, ${pct(Math.max(0, 1 - w.slo.spent / w.slo.budget))} left`;
    case 'trace':
      return drawTrace(trace(w, args.includes('buy') ? 'buy' : 'browse', args.includes('--slow')));
    case 'queue':
      return aws(w, ['sqs', 'get-queue-attributes']);
    case 'cmctl':
      if (args[0] === 'renew')
        return { out: 'Manually triggered issuance of Certificate default/nightjar-example', acts: [{ do: 'renew' }] };
      return kubectl(w, ['describe', 'certificate', 'nightjar-example']);
    case 'edgectl': {
      if (args[0] === 'shed') {
        const n = parseFloat(args[1]);
        if (!(n >= 0 && n <= 100))
          throw new Error('Usage: edgectl shed <0-100>   turn away this percentage of visitors at the edge');
        return {
          out: `CloudFront now answers ${n}% of visitors with a "please wait" page.`,
          acts: [{ do: 'shed', pct: n }],
        };
      }
      return `Shedding ${w.edge.shed}% of visitors at the edge.\nUsage: edgectl shed <0-100>`;
    }
    case 'flagctl': {
      const F = {
        coalesce: 'One database read per missing page, however many visitors ask for it',
        payLater: 'Accept orders now, charge the card from a background job',
      };
      if (args[0] === 'set') {
        const k = Object.keys(F).find((x) => x.toLowerCase() === (args[1] || '').toLowerCase());
        if (!k || !/^(on|off)$/.test(args[2] || ''))
          throw new Error(`Usage: flagctl set ${Object.keys(F).join('|')} on|off`);
        return { out: `${k} is now ${args[2]}`, acts: [{ do: 'flag', name: k, on: args[2] === 'on' }] };
      }
      return `${table(
        ['FLAG', 'STATE', 'WHAT IT DOES'],
        Object.entries(F).map(([k, v]) => [k, w.flags[k] ? 'on' : 'off', v]),
      )}`;
    }
    case 'pgbouncer':
      return {
        out:
          args[0] === 'off'
            ? 'Pods connect to the database directly again.'
            : 'Pods now share 60 database connections through PgBouncer.',
        acts: [{ do: 'pooler', on: args[0] !== 'off' }],
      };
    case 'dig':
    case 'curl':
    case 'nc':
    case 'openssl':
      return network(w, c, args, sh.pod);
    case 'ssh': {
      const n = w.nodes.find((x) => args[0] && x.name.startsWith(args[0].split('@').at(-1)));
      if (!n) throw new Error(`Which node? ${w.nodes.map((x) => x.name).join('  ')}`);
      if (n.deadAt !== null) throw new Error(`ssh: connect to host ${n.name} port 22: Operation timed out`);
      if (args.length > 1) return onHost(w, n.name, args.slice(1).join(' '));
      sh.host = n.name;
      return `Amazon Linux 2023 on ${NODE.type}, us-east-1${n.az}\nType exit to come back.`;
    }
    case 'echo':
      return args.join(' ');
    case 'whoami':
      return 'on-call';
    case 'date':
      return clock(w.t);
    case 'exit':
      return '';
    case 'pwd':
      return '/home/oncall/platform';
    case 'df':
    case 'top':
    case 'free':
    case 'dmesg':
    case 'journalctl':
      return `This terminal is your laptop. ssh into a node first: ssh ${w.nodes[0].name}`;
    default:
      throw new Error(`${c}: command not found. Type help to see what is here.`);
  }
}

function pipe(w, text, seg) {
  const [c, ...a] = seg.trim().split(/\s+/);
  if (c === 'openssl') return a[0] === 'x509' ? text : network(w, c, a);
  const L = text.split('\n');
  if (c === 'grep') {
    const inv = has(a, '-v');
    const ci = has(a, '-i') || a[0]?.startsWith('-');
    const cnt = has(a, '-c');
    let re;
    try {
      re = new RegExp(
        a
          .filter((x) => !x.startsWith('-'))
          .join(' ')
          .replace(/^["']|["']$/g, ''),
        ci ? 'i' : '',
      );
    } catch {
      throw new Error('grep: invalid pattern');
    }
    const r = L.filter((l) => re.test(l) !== inv);
    return cnt ? String(r.length) : r.join('\n');
  }
  if (c === 'head') return L.slice(0, parseInt((a.join('').match(/\d+/) || ['10'])[0], 10)).join('\n');
  if (c === 'tail') return L.slice(-parseInt((a.join('').match(/\d+/) || ['10'])[0], 10)).join('\n');
  if (c === 'wc') return String(L.filter(Boolean).length);
  if (c === 'sort') return L.sort().join('\n');
  if (c === 'less' || c === 'cat') return text;
  throw new Error(`${c}: not available here. Pipes: grep, head, tail, wc, sort`);
}

/**
 * Run one line. Returns { out, acts, bad }.
 * `sh` holds what the terminal remembers between lines (which host you are on).
 */
export function exec(w, line, sh = {}) {
  const text = line.trim();
  if (!text || text.startsWith('#')) return { out: '', acts: [] };
  try {
    const acts = [];
    const outs = [];
    for (const part of text.split(/\s*&&\s*/)) {
      const segs = part.split(/\s\|\s/);
      const r = one(w, segs[0], sh);
      let out = typeof r === 'string' ? r : r.out;
      for (const s of segs.slice(1)) out = pipe(w, out, s);
      if (r.acts) acts.push(...r.acts);
      if (r.acts && text.includes('&&'))
        return { out: `${out}\n(one change at a time here: run the rest as its own command)`, acts };
      outs.push(out);
    }
    return { out: outs.filter(Boolean).join('\n'), acts };
  } catch (e) {
    if (!(e instanceof Error) || e instanceof TypeError || e instanceof ReferenceError) throw e;
    return { out: e.message, acts: [], bad: true };
  }
}

/** Tab completion: enough to be pleasant, not enough to do the thinking. */
export function complete(w, line) {
  const parts = line.split(/\s+/);
  const last = parts.at(-1);
  const c = parts[0];
  let pool = COMMANDS;
  if (parts.length > 1) {
    const pods = w.pods.map((p) => p.name);
    const nodes = w.nodes.map((n) => n.name);
    pool =
      {
        kubectl: [
          'get',
          'describe',
          'logs',
          'top',
          'events',
          'scale',
          'rollout',
          'set',
          'exec',
          'delete',
          'cordon',
          'uncordon',
          'drain',
          'pods',
          'deploy',
          'nodes',
          'hpa',
          'events',
          'pod',
          'node',
          'endpointslices',
          'certificates',
          'httproute',
          'gateway',
          'deploy/gateway',
          'undo',
          'history',
          'status',
          'restart',
          ...APPS.map((a) => `deploy/${a}`),
          ...pods,
          ...nodes,
          '--replicas=',
          '-o',
          'wide',
          '--previous',
        ],
        git: ['log', 'show', 'status', 'diff', 'commit', 'push', 'revert', ...w.git.commits.map((x) => x.sha)],
        argocd: [
          'app',
          'list',
          'get',
          'diff',
          'sync',
          'set',
          'rollback',
          '--sync-policy',
          'none',
          'automated',
          ...APPS,
        ],
        terraform: ['plan', 'apply', 'state'],
        aws: [
          'rds',
          'describe-db-instances',
          'ec2',
          'describe-security-groups',
          'authorize-security-group-ingress',
          'cloudtrail',
          'lookup-events',
          'sqs',
          'get-queue-attributes',
          'receive-message',
          'elbv2',
          'describe-target-health',
          'autoscaling',
          'set-desired-capacity',
          'health',
          'describe-events',
          'route53',
          'iam',
        ],
        edit: [
          ...files(w),
          ...Object.values(LABEL).map((x) => `${x}=`),
          ...Object.keys(w.git.work.infra).map((x) => `${x}=`),
        ],
        cat: files(w),
        ssh: nodes,
        trace: ['browse', 'buy', '--slow'],
        flagctl: ['list', 'set', 'coalesce', 'payLater', 'on', 'off'],
        edgectl: ['shed'],
        helm: ['list', 'get', 'values', 'template', ...APPS],
      }[c] || [];
  }
  const hits = [...new Set(pool.filter((x) => x.startsWith(last) && x !== last))];
  if (!hits.length) return { line, hits };
  let common = hits[0];
  for (const h of hits) while (!h.startsWith(common)) common = common.slice(0, -1);
  const done = hits.length === 1 && !common.endsWith('=');
  return {
    line: [...parts.slice(0, -1), common].join(' ') + (done ? ' ' : ''),
    hits: hits.length > 1 ? hits.slice(0, 24) : [],
  };
}
