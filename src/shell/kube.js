import { podsOf, nodeOf, specOf, requested, NODE, APPS, LABEL, drift, GRACE } from '../engine/index.js';
import { noise } from '../engine/math.js';
import { duration, fields, integer, parse, selector as match } from './args.js';
import { doorKubectl } from './door.js';
import { fits, setting } from './limits.js';
import { age, table, clock, podIp, logs, pct } from './format.js';

// No prototypes: "constructor" is a word somebody can type.
export const KEY_OF = {
  __proto__: null,
  ...Object.fromEntries(Object.entries(LABEL).map(([k, v]) => [v.toLowerCase(), k])),
};
const ENV = {
  __proto__: null,
  WORKERS: 'workers',
  MAX_QUEUE: 'queueMax',
  DB_POOL_SIZE: 'pool',
  UPSTREAM_TIMEOUT_MS: 'timeout',
  UPSTREAM_RETRIES: 'retries',
  RETRY_BACKOFF: 'backoff',
  RETRY_BUDGET_PERCENT: 'retryBudget',
  CIRCUIT_BREAKER: 'breaker',
  LOG_LEVEL: 'logLevel',
  CATALOG_GRPC: 'grpc',
};
const KIND = {
  __proto__: null,
  po: 'pods',
  pod: 'pods',
  pods: 'pods',
  deploy: 'deployments',
  deployment: 'deployments',
  deployments: 'deployments',
  no: 'nodes',
  node: 'nodes',
  nodes: 'nodes',
  hpa: 'hpa',
  horizontalpodautoscaler: 'hpa',
  horizontalpodautoscalers: 'hpa',
  ev: 'events',
  event: 'events',
  events: 'events',
  svc: 'services',
  service: 'services',
  services: 'services',
  endpointslices: 'endpointslices',
  endpointslice: 'endpointslices',
  endpoints: 'endpointslices',
  ep: 'endpointslices',
  certificate: 'certificates',
  certificates: 'certificates',
  cert: 'certificates',
  certs: 'certificates',
  rs: 'replicasets',
  replicaset: 'replicasets',
  replicasets: 'replicasets',
  httproute: 'httproutes',
  httproutes: 'httproutes',
  gateway: 'gateways',
  gateways: 'gateways',
  gtw: 'gateways',
  pdb: 'pdb',
  poddisruptionbudget: 'pdb',
  poddisruptionbudgets: 'pdb',
  ns: 'namespaces',
  namespace: 'namespaces',
  namespaces: 'namespaces',
};
/** How a name is written when several kinds are listed at once, and what the kind is called in errors. */
const FULL = {
  pods: ['pod', 'pods'],
  deployments: ['deployment.apps', 'deployments.apps'],
  nodes: ['node', 'nodes'],
  hpa: ['horizontalpodautoscaler.autoscaling', 'horizontalpodautoscalers.autoscaling'],
  events: ['event', 'events'],
  services: ['service', 'services'],
  endpointslices: ['endpointslice.discovery.k8s.io', 'endpointslices.discovery.k8s.io'],
  certificates: ['certificate.cert-manager.io', 'certificates.cert-manager.io'],
  replicasets: ['replicaset.apps', 'replicasets.apps'],
  httproutes: ['httproute.gateway.networking.k8s.io', 'httproutes.gateway.networking.k8s.io'],
  gateways: ['gateway.gateway.networking.k8s.io', 'gateways.gateway.networking.k8s.io'],
  pdb: ['poddisruptionbudget.policy', 'poddisruptionbudgets.policy'],
  namespaces: ['namespace', 'namespaces'],
};
/** "deployments.apps" and "deployment.v1.apps" are deployments too. */
const kindOf = (x) => KIND[(x || '').toLowerCase().split('.')[0]];

const missing = (k, name) => new Error(`Error from server (NotFound): ${FULL[k][1]} "${name}" not found`);
/**
 * What a command is about: `deploy web catalog`, `deploy/web svc/web` or `deploy,svc`.
 * With `alone`, a name without a kind is one of those.
 */
function targets(pos, alone = null) {
  if (!pos.length) return [];
  if (pos.some((x) => x.includes('/'))) {
    if (pos.some((x) => !x.includes('/')))
      throw new Error(
        `error: there is no need to specify a resource type as a separate argument when passing arguments in resource/name form (e.g. 'kubectl get resource/<resource_name>' instead of 'kubectl get resource resource/<resource_name>')`,
      );
    return pos.map((x) => {
      const [kind, name] = x.split('/');
      if (!kindOf(kind)) throw new Error(`error: the server doesn't have a resource type "${kind}"`);
      if (!name) throw new Error(`error: arguments in resource/name form must have a single resource and name`);
      return [kindOf(kind), name];
    });
  }
  const kinds = pos[0].split(',').filter(Boolean);
  if (kinds.every(kindOf)) {
    const names = pos.slice(1);
    return kinds.flatMap((k) => (names.length ? names.map((n) => [kindOf(k), n]) : [[kindOf(k), null]]));
  }
  if (alone) return pos.map((n) => [alone, n]);
  throw new Error(`error: the server doesn't have a resource type "${kinds.find((k) => !kindOf(k))}"`);
}
const apps = (pos, what) => {
  const xs = targets(pos, 'deployments');
  if (!xs.length) throw new Error(`error: which deployment? For example: kubectl ${what} deploy/web`);
  return xs.map(([k, name]) => {
    if (k !== 'deployments') throw new Error(`Here this works for deployments: kubectl ${what} deploy/web`);
    if (!name) throw new Error(`error: which deployment? For example: kubectl ${what} deploy/web`);
    return appOf(name);
  });
};

const status = (p) => {
  if (p.node === null) return 'Pending';
  if (p.phase === 'Creating') return 'ContainerCreating';
  if (p.phase === 'Restarting') return p.last?.reason === 'OOMKilled' ? 'OOMKilled' : 'Error';
  if (['CrashLoopBackOff', 'ErrImagePull', 'ImagePullBackOff'].includes(p.phase)) return p.phase;
  return 'Running';
};
const restarts = (w, p) => (p.restarts ? `${p.restarts} (${age(w.t - p.last.t)} ago)` : '0');
const appOf = (a) => {
  if (!APPS.includes(a)) throw missing('deployments', a ?? '');
  return a;
};
const findPod = (w, name) => {
  if (!name) throw new Error('error: which pod? See: kubectl get pods');
  const p = w.pods.find((x) => x.name === name) || w.pods.find((x) => x.name.startsWith(name));
  if (!p) throw missing('pods', name);
  return p;
};
const findNode = (w, name) => {
  if (!name) throw new Error('error: which node? See: kubectl get nodes');
  const n = w.nodes.find((x) => x.name === name || x.name.startsWith(name));
  if (!n) throw missing('nodes', name);
  return n;
};
const EVENTS = ['LAST SEEN', 'TYPE', 'REASON', 'OBJECT', 'MESSAGE'];
const eventRow = (w, e) => [age(w.t - e.t), e.kind, e.reason, e.obj, e.msg + (e.n > 1 ? ` (x${e.n})` : '')];
const events = (w, match) => {
  const ev = w.events.filter(match).slice(-14);
  return ev.length
    ? table(
        EVENTS,
        ev.map((e) => eventRow(w, e)),
      )
    : 'No events found in default namespace.';
};
const nodeStatus = (n) =>
  `${n.notReady ? 'NotReady' : n.ready ? 'Ready' : 'NotReady'}${n.cordoned ? ',SchedulingDisabled' : ''}`;
const part = (w, name, n) =>
  Array.from({ length: n }, (_, i) => 'bcdfghjklmnpqrstvwxz2456789'[Math.floor(noise(w.seed, name + i, i) * 27)]).join(
    '',
  );

/** The pods that are not Nightjar's own. */
function others(w, ns) {
  const pod = (name, node, days) => [name, '1/1', 'Running', '0', `${days}d`, '<none>', node];
  const [a, b] = w.nodes.filter((n) => n.deadAt === null);
  if (ns === 'gateway' && w.gw)
    return [a, b || a]
      .filter(Boolean)
      .map((n, i) => pod(`gateway-${part(w, 'gw', 9)}-${part(w, `gw${i}`, 5)}`, n.name, 40));
  if (ns !== 'kube-system') return [];
  return [
    ...w.nodes.map((n) => pod(`aws-node-${part(w, `cni${n.id}`, 5)}`, n.name, Math.floor((w.t - n.born) / 86400))),
    ...[a, b || a]
      .filter(Boolean)
      .map((n, i) => pod(`coredns-${part(w, 'dns', 9)}-${part(w, `dns${i}`, 5)}`, n.name, 40)),
    ...w.nodes.map((n) => pod(`kube-proxy-${part(w, `kp${n.id}`, 5)}`, n.name, Math.floor((w.t - n.born) / 86400))),
  ];
}

const POD_HEAD = ['NAME', 'READY', 'STATUS', 'RESTARTS', 'AGE', '+IP', '+NODE'];
const TIME = ['.metadata.creationtimestamp', '.status.starttime'];
/**
 * One list of things: its columns (those with a + only in -o wide), and for each thing its name,
 * its cells, its labels, the fields it can be chosen by, and what it can be sorted by.
 */
const LISTS = {
  pods: (w) => ({
    head: POD_HEAD,
    rows: w.pods
      .slice()
      .sort((a, b) => APPS.indexOf(a.app) - APPS.indexOf(b.app) || a.id - b.id)
      .map((p) => ({
        name: p.name,
        cells: [
          p.name,
          `${p.ready ? 1 : 0}/1`,
          status(p),
          restarts(w, p),
          age(w.t - p.born),
          podIp(w, p),
          nodeOf(w, p)?.name || '<none>',
        ],
        labels: { app: p.app, 'pod-template-hash': p.name.split('-').at(-2) },
        fields: {
          'metadata.name': p.name,
          'spec.nodeName': nodeOf(w, p)?.name || '',
          'status.phase': p.node === null || (p.started === null && !p.restarts) ? 'Pending' : 'Running',
        },
        sort: { [TIME[0]]: p.born, [TIME[1]]: p.born, '.status.containerstatuses[0].restartcount': p.restarts },
      })),
  }),
  deployments: (w) => ({
    head: ['NAME', 'READY', 'UP-TO-DATE', 'AVAILABLE', 'AGE', '+IMAGE'],
    rows: APPS.map((a) => {
      const ps = podsOf(w, a);
      const r = ps.filter((p) => p.ready).length;
      return {
        name: a,
        cells: [
          a,
          `${r}/${w.live[a].replicas}`,
          ps.filter((p) => p.rev === w.rollout[a].rev).length,
          r,
          '312d',
          `nightjar/${a}:${w.live[a].image}`,
        ],
        labels: { app: a, 'argocd.argoproj.io/instance': a },
        sort: { '.spec.replicas': w.live[a].replicas, '.status.readyreplicas': r },
      };
    }),
  }),
  replicasets: (w) => ({
    head: ['NAME', 'DESIRED', 'READY', 'IMAGE'],
    rows: APPS.flatMap((a) =>
      [...new Set(podsOf(w, a).map((p) => p.rev))].map((r) => {
        const ps = podsOf(w, a).filter((p) => p.rev === r);
        const name = ps[0].name.split('-').slice(0, 2).join('-');
        return {
          name,
          cells: [name, ps.length, ps.filter((p) => p.ready).length, `${a}:${specOf(w, ps[0]).image}`],
          labels: { app: a, 'pod-template-hash': name.split('-')[1] },
        };
      }),
    ),
  }),
  nodes: (w) => ({
    head: ['NAME', 'STATUS', 'AGE', 'VERSION', 'ZONE', '+INSTANCE'],
    rows: w.nodes.map((n) => ({
      name: n.name,
      cells: [n.name, nodeStatus(n), age(w.t - n.born), 'v1.38.0', `us-east-1${n.az}`, NODE.type],
      labels: {
        'kubernetes.io/hostname': n.name,
        'node.kubernetes.io/instance-type': NODE.type,
        'topology.kubernetes.io/zone': `us-east-1${n.az}`,
      },
      fields: { 'metadata.name': n.name, 'spec.unschedulable': String(n.cordoned) },
      sort: { [TIME[0]]: n.born },
    })),
  }),
  hpa: (w) => ({
    head: ['NAME', 'REFERENCE', 'TARGETS', 'MINPODS', 'MAXPODS', 'REPLICAS'],
    rows: APPS.filter((a) => w.live[a].hpaMax).map((a) => {
      const s = w.live[a];
      const n = Math.max(1, podsOf(w, a).filter((p) => p.ready).length);
      return {
        name: a,
        cells: [
          a,
          `Deployment/${a}`,
          `cpu: ${Math.round((((w.rollout[a].cpuSeen || 0) * 1000) / n / s.cpuRequest) * 100)}%/${s.hpaTarget}%`,
          s.hpaMin,
          s.hpaMax,
          s.replicas,
        ],
        labels: { app: a },
      };
    }),
  }),
  events: (w) => ({
    head: EVENTS,
    last: 14,
    rows: w.events.map((e) => ({
      name: e.obj,
      cells: eventRow(w, e),
      labels: {},
      fields: {
        type: e.kind,
        reason: e.reason,
        'involvedObject.kind': e.obj.split('/')[0].replace(/^./, (x) => x.toUpperCase()),
        'involvedObject.name': e.obj.split('/').slice(1).join('/'),
      },
      sort: {
        [TIME[0]]: e.t,
        '.lasttimestamp': e.t,
        '.firsttimestamp': e.t,
        '.eventtime': e.t,
        '.count': e.n,
      },
    })),
  }),
  services: (w) => ({
    head: ['NAME', 'TYPE', 'CLUSTER-IP', 'PORT(S)', '+SELECTOR'],
    rows: [
      ...APPS.slice(0, 3).map((a, i) => [a, `172.20.${40 + i * 31}.${17 + i * 60}`]),
      ...Object.keys(w.services).map((n, i) => [n, `172.20.9.${40 + i}`]),
    ].map(([a, at]) => ({ name: a, cells: [a, 'ClusterIP', at, '80/TCP', `app=${a}`], labels: { app: a } })),
  }),
  endpointslices: (w) => ({
    head: ['NAME', 'ADDRESSTYPE', 'PORTS', 'ENDPOINTS'],
    loose: true, // people type the name of the Service
    rows: APPS.slice(0, 3).map((a) => {
      const ps = podsOf(w, a)
        .filter((p) => p.ready)
        .map((p) => podIp(w, p));
      return {
        name: `${a}-7x4kq`,
        cells: [
          `${a}-7x4kq`,
          'IPv4',
          '8080',
          ps.length ? ps.slice(0, 4).join(',') + (ps.length > 4 ? ` + ${ps.length - 4} more...` : '') : '<unset>',
        ],
        labels: { app: a, 'kubernetes.io/service-name': a },
      };
    }),
  }),
  certificates: (w) => {
    const left = w.cert.expiresAt - w.t;
    const name = 'nightjar-example';
    return {
      head: ['NAME', 'READY', 'SECRET', 'EXPIRES'],
      rows: [
        {
          name,
          cells: [name, left > 0 ? 'True' : 'False', `${name}-tls`, left > 0 ? `in ${age(left)}` : `${age(-left)} ago`],
          labels: {},
        },
      ],
    };
  },
  gateways: () => ({
    head: ['NAME', 'CLASS', 'ADDRESS', 'PROGRAMMED'],
    rows: [
      {
        name: 'public',
        cells: ['public', 'amazon-alb', 'k8s-public-6f1c.us-east-1.elb.amazonaws.com', 'True'],
        labels: {},
      },
    ],
  }),
  httproutes: () => ({
    head: ['NAME', 'HOSTNAMES', 'PARENT', 'BACKEND'],
    rows: [{ name: 'www', cells: ['www', '["www.nightjar.example"]', 'Gateway/public', 'Service/web:80'], labels: {} }],
  }),
  // Nightjar has none, so a drain takes all pods of a machine at once.
  pdb: () => ({ head: ['NAME'], rows: [] }),
  namespaces: (w) => ({
    head: ['NAME', 'STATUS', 'AGE'],
    rows: ['argocd', 'cert-manager', 'default', ...(w.gw ? ['gateway'] : []), 'kube-system', 'monitoring'].map((n) => ({
      name: n,
      cells: [n, 'Active', '312d'],
      labels: { 'kubernetes.io/metadata.name': n },
    })),
  }),
};
const CLUSTER = ['nodes', 'namespaces']; // these belong to no namespace

/** The rows of one kind that were asked for, as a table. */
function listed(w, k, names, f, prefix) {
  const L = LISTS[k](w);
  let rows = L.rows;
  if (names.length)
    rows = names.map((n) => {
      const r =
        k === 'pods'
          ? rows.find((x) => x.name === findPod(w, n).name)
          : rows.find((x) => x.name === n) ||
            (L.loose || k === 'nodes' ? rows.find((x) => x.name.startsWith(n)) : null);
      if (!r) throw missing(k, n);
      return r;
    });
  if (f.selector !== undefined) {
    if (names.length) throw new Error('error: name cannot be provided when a selector is specified');
    rows = rows.filter((r) => match(f.selector)(r.labels));
  }
  if (f['field-selector'] !== undefined) {
    const ok = fields(f['field-selector']);
    rows = rows.filter((r) => ok(r.fields || { 'metadata.name': r.name }));
  }
  if (f['sort-by'] !== undefined) {
    const by = f['sort-by']
      .replace(/^\{(.*)\}$/, '$1')
      .replace(/^(?!\.)/, '.')
      .toLowerCase();
    const can = { '.metadata.name': '', ...L.rows[0]?.sort };
    if (L.rows.length && !(by in can))
      throw new Error(
        `error: --sort-by=${f['sort-by']} is not simulated here. For ${k}: ${Object.keys(can).join(', ')}`,
      );
    const of = (r) => (by === '.metadata.name' ? r.name : r.sort[by]);
    rows = rows.slice().sort((a, b) => (of(a) < of(b) ? -1 : of(a) > of(b) ? 1 : 0));
  }
  if (L.last && !names.length) rows = rows.slice(-L.last);
  const all = f['all-namespaces'] && !CLUSTER.includes(k);
  const extra =
    all && k === 'pods' && f.selector === undefined && f['field-selector'] === undefined && !names.length
      ? ['gateway', 'kube-system'].flatMap((ns) =>
          others(w, ns).map((cells) => ({ ns, name: cells[0], cells, labels: {} })),
        )
      : [];
  if (!rows.length && !extra.length) return null;
  const wide = f.output === 'wide';
  const show = L.head.map((c, i) => (c[0] !== '+' || wide ? i : -1)).filter((i) => i >= 0);
  const full = (name) => (prefix && k !== 'events' ? `${FULL[k][0]}/${name}` : name);
  if (f.output === 'name') return [...rows, ...extra].map((r) => `${FULL[k][0]}/${r.name}`).join('\n');
  const head = [
    ...(all ? ['NAMESPACE'] : []),
    ...show.map((i) => L.head[i].replace('+', '')),
    ...(f['show-labels'] ? ['LABELS'] : []),
  ];
  const text = table(
    head,
    [...rows, ...extra].map((r) => [
      ...(all ? [r.ns || 'default'] : []),
      ...show.map((i) => (i === 0 && k !== 'events' ? full(r.cells[0]) : r.cells[i])),
      ...(f['show-labels']
        ? [
            Object.entries(r.labels)
              .map(([a, b]) => `${a}=${b}`)
              .join(',') || '<none>',
          ]
        : []),
    ]),
  );
  return f['no-headers'] ? text.split('\n').slice(1).join('\n') : text;
}

function get(w, pos, f) {
  const form = f.output;
  if (!pos.length)
    throw new Error(
      'You must specify the type of resource to get. Try: pods, deployments, nodes, hpa, events, endpointslices, certificates',
    );
  const all = pos[0] === 'all' && pos.length === 1;
  const xs = targets(all ? ['pods,services,deployments,replicasets,hpa'] : pos);
  if (form !== undefined && !['wide', 'name', 'yaml'].includes(form)) {
    if (form === 'json' || /^(jsonpath|custom-columns|go-template)/.test(form))
      throw new Error(`error: -o ${form.split('=')[0]} is not simulated here. There is -o wide, -o name and -o yaml`);
    throw new Error(
      `error: unable to match a printer suitable for the output format "${form}", allowed formats are: name,wide,yaml`,
    );
  }
  if (form === 'yaml') {
    if (xs.some(([k, name]) => k !== 'deployments' || !name))
      throw new Error('Here -o yaml works for a deployment: kubectl get deploy web -o yaml');
    return xs.map(([, name]) => manifest(appOf(name), w.live[appOf(name)])).join('\n---\n');
  }
  const kinds = [...new Set(xs.map(([k]) => k))];
  const ns = f['all-namespaces'] ? 'default' : (f.namespace ?? 'default');
  const out = kinds.map((k) => {
    const names = xs.filter((x) => x[0] === k && x[1]).map((x) => x[1]);
    if (ns !== 'default' && !CLUSTER.includes(k)) {
      const rows = k === 'pods' ? others(w, ns) : [];
      if (['argocd', 'cert-manager', 'monitoring'].includes(ns))
        throw new Error(`What runs in ${ns} is not simulated here. There is default and kube-system.`);
      if (k !== 'pods' && ns === 'kube-system') throw new Error('Of kube-system only the pods are simulated here.');
      if (names.length) throw missing(k, names[0]);
      if (!rows.length || f.selector !== undefined) return null;
      if (form === 'name') return rows.map((r) => `pod/${r[0]}`).join('\n');
      const text = table(
        POD_HEAD.slice(0, form === 'wide' ? 7 : 5).map((c) => c.replace('+', '')),
        rows.map((r) => r.slice(0, form === 'wide' ? 7 : 5)),
      );
      return f['no-headers'] ? text.split('\n').slice(1).join('\n') : text;
    }
    return listed(w, k, names, f, kinds.length > 1);
  });
  const text = out.filter((x) => x !== null).join(form === 'name' ? '\n' : '\n\n');
  if (!text) return f['all-namespaces'] ? 'No resources found' : `No resources found in ${ns} namespace.`;
  return f.watch ? `${text}\n(--watch does not go on here. Type it again to look again.)` : text;
}

function describe(w, pos, f) {
  if (!pos.length)
    throw new Error(
      'error: You must specify the type of resource to describe. For example: kubectl describe pod <name>',
    );
  let xs = targets(pos);
  if (f.selector !== undefined)
    xs = xs.flatMap(([k]) =>
      LISTS[k](w)
        .rows.filter((r) => match(f.selector)(r.labels))
        .map((r) => [k, r.name]),
    );
  else xs = xs.flatMap(([k, name]) => (name || k === 'hpa' ? [[k, name]] : LISTS[k](w).rows.map((r) => [k, r.name])));
  if (!xs.length) return 'No resources found in default namespace.';
  return xs.map(([k, name]) => about(w, k, name)).join('\n\n\n');
}

/** Everything about one thing. */
function about(w, k, name) {
  if (k === 'pods') {
    const p = findPod(w, name || '');
    const s = specOf(w, p);
    const n = nodeOf(w, p);
    const lines = [
      `Name:             ${p.name}`,
      `Node:             ${n ? `${n.name} (us-east-1${n.az})` : '<none>'}`,
      `Status:           ${p.node === null || (p.started === null && !p.restarts) ? 'Pending' : 'Running'}`,
      `IP:               ${podIp(w, p)}`,
      'Containers:',
      `  ${p.app}:`,
      `    Image:          nightjar/${p.app}:${s.image}`,
      `    State:          ${p.started !== null ? 'Running' : /BackOff|ImagePull/.test(p.phase) ? `Waiting (${p.phase})` : 'Waiting'}`,
      ...(p.last
        ? [
            `    Last State:     Terminated: ${p.last.reason} at ${clock(p.last.t)}`,
            `      Message:      ${p.last.msg}`,
          ]
        : []),
      `    Ready:          ${p.ready ? 'True' : 'False'}`,
      `    Restart Count:  ${p.restarts}`,
      `    Limits:         cpu: ${s.cpuLimit ? `${s.cpuLimit}m` : '<none>'}, memory: ${s.memLimit}Mi`,
      `    Requests:       cpu: ${s.cpuRequest}m, memory: ${s.memRequest}Mi`,
      `    Liveness:       ${probe(s.liveness, '/healthz')}`,
      `    Readiness:      ${probe(s.readiness, '/ready')}`,
      `    Environment:    DB_POOL_SIZE=${s.pool} UPSTREAM_TIMEOUT_MS=${s.timeout} UPSTREAM_RETRIES=${s.retries}`,
    ];
    return `${lines.join('\n')}\nEvents:\n${events(w, (e) => e.obj === `pod/${p.name}`)}`;
  }
  if (k === 'deployments') {
    const a = appOf(name);
    const s = w.live[a];
    const ps = podsOf(w, a);
    const g = w.argo[a];
    return [
      `Name:                   ${a}`,
      `Labels:                 app=${a}, argocd.argoproj.io/instance=${a}`,
      `Replicas:               ${s.replicas} desired | ${ps.filter((p) => p.rev === w.rollout[a].rev).length} updated | ${ps.length} total | ${ps.filter((p) => p.ready).length} available`,
      'StrategyType:           ' +
        (s.canary ? 'Canary (10%, analysis 60s)' : 'RollingUpdate (25% max unavailable, 25% max surge)'),
      `Image:                  nightjar/${a}:${s.image}`,
      `Limits:                 cpu: ${s.cpuLimit ? `${s.cpuLimit}m` : '<none>'}, memory: ${s.memLimit}Mi`,
      `Requests:               cpu: ${s.cpuRequest}m, memory: ${s.memRequest}Mi`,
      `Liveness:               ${probe(s.liveness, '/healthz')}`,
      `Readiness:              ${probe(s.readiness, '/ready')}`,
      `Environment:            ${Object.entries(ENV)
        .map(([e, key]) => `${e}=${s[key]}`)
        .join(' ')}`,
      `Topology spread:        ${s.spread ? 'topology.kubernetes.io/zone, maxSkew 1' : '<none>'}`,
      `Managed by:             Argo CD (auto-sync ${g.auto ? 'on' : 'off'}, self-heal ${g.selfHeal ? 'on' : 'off'})`,
      'Events:',
      events(w, (e) => e.obj.endsWith(`/${a}`)),
    ].join('\n');
  }
  if (k === 'nodes') {
    const n = findNode(w, name || '');
    const u = requested(w, n);
    const ps = w.pods.filter((p) => p.node === n.id);
    return [
      `Name:               ${n.name}`,
      `Zone:               us-east-1${n.az}`,
      `Unschedulable:      ${n.cordoned}`,
      `Taints:             ${n.pressure ? 'node.kubernetes.io/disk-pressure:NoSchedule' : n.notReady ? 'node.kubernetes.io/unreachable:NoExecute' : '<none>'}`,
      'Conditions:',
      `  DiskPressure     ${n.pressure ? 'True    KubeletHasDiskPressure' : 'False   KubeletHasNoDiskPressure'}`,
      `  Ready            ${n.notReady ? 'Unknown NodeStatusUnknown: Kubelet stopped posting node status.' : 'True    KubeletReady'}`,
      `Allocatable:        cpu: ${NODE.allocCpu}m, memory: ${NODE.allocMem}Mi`,
      `Allocated requests: cpu: ${u.cpu}m (${pct(u.cpu / NODE.allocCpu)}), memory: ${u.mem}Mi (${pct(u.mem / NODE.allocMem)})`,
      `Pods (${ps.length}):`,
      ...ps.map((p) => `  ${p.name}`),
      'Events:',
      events(w, (e) => e.obj === `node/${n.name}`),
    ].join('\n');
  }
  if (k === 'certificates') {
    const left = w.cert.expiresAt - w.t;
    return [
      `Name:         nightjar-example`,
      'Dns Names:    www.nightjar.example',
      `Issuer:       letsencrypt (DNS-01 via Route 53)`,
      `Not After:    ${left > 0 ? `in ${age(left)}` : `${age(-left)} ago (EXPIRED)`}`,
      `Renewal:      ${w.cert.solverOk ? 'ok' : 'failing for 31 days'}`,
      'Events:',
      w.cert.solverOk
        ? events(w, (e) => e.obj.includes('nightjar-example'))
        : `Warning  Failed  challenge/nightjar-example  DNS-01 challenge failed: AccessDenied: role cert-manager is not authorized to perform route53:ChangeResourceRecordSets (x744)`,
    ].join('\n');
  }
  if (k === 'hpa')
    return `${get(w, name ? ['hpa', name] : ['hpa'], {})}\nEvents:\n${events(w, (e) => e.obj.startsWith('hpa/'))}`;
  throw new Error('Try: kubectl describe pod|deploy|node|hpa|certificate <name>');
}
const probe = (kind, path) =>
  ({
    none: '<none>',
    self: `http-get ${path} (own process only) delay=0s timeout=1s period=10s #failure=3`,
    shared: `http-get ${path} (served by the request workers) timeout=1s period=10s #failure=3`,
    deep: `http-get ${path} (also checks the database) timeout=1s period=10s #failure=3`,
  })[kind];

/** What each command understands. Everybody understands a namespace. */
const FLAGS = {
  __proto__: null,
  get: {
    output: 'value',
    selector: 'value',
    'field-selector': 'value',
    'sort-by': 'value',
    'all-namespaces': 'switch',
    watch: 'switch',
    'show-labels': 'switch',
    'no-headers': 'switch',
  },
  describe: { selector: 'value' },
  events: { for: 'value', types: 'value', 'all-namespaces': 'switch', watch: 'switch' },
  top: { selector: 'value', 'sort-by': 'value', 'no-headers': 'switch', 'all-namespaces': 'switch' },
  logs: {
    selector: 'value',
    tail: 'value',
    since: 'value',
    container: 'value',
    previous: 'switch',
    follow: 'switch',
    timestamps: 'switch',
    'all-containers': 'switch',
    prefix: 'switch',
  },
  scale: { replicas: 'value' },
  rollout: { 'to-revision': 'value', watch: 'switch', timeout: 'value' },
  set: { limits: 'value', requests: 'value', container: 'value', list: 'switch' },
  delete: { selector: 'value', all: 'switch', now: 'switch', force: 'switch', wait: 'switch', 'grace-period': 'value' },
  cordon: {},
  uncordon: {},
  drain: {
    'ignore-daemonsets': 'switch',
    'delete-emptydir-data': 'switch',
    force: 'switch',
    'grace-period': 'value',
    timeout: 'value',
  },
  exec: { container: 'value', stdin: 'switch', tty: 'switch' },
};
const SHORT = {
  n: 'namespace',
  o: 'output',
  l: 'selector',
  A: 'all-namespaces',
  w: 'watch',
  p: 'previous',
  f: 'follow',
  c: 'container',
  i: 'stdin',
  t: 'tty',
};
// Real commands that this terminal leaves out, so that nobody thinks they made them up.
const ELSEWHERE = {
  __proto__: null,
  edit: 'Change the file instead: edit apps/web/values.yaml replicas=8',
  apply: 'Changes come from git: edit a file, git commit, git push',
  create: 'Changes come from git: edit a file, git commit, git push',
  replace: 'Changes come from git: edit a file, git commit, git push',
  patch: 'There is kubectl set, and there is edit apps/web/values.yaml',
  autoscale: 'The autoscaler is in git: edit apps/web/values.yaml autoscaling.maxReplicas=12',
  'port-forward': 'There is kubectl exec and curl',
  debug: 'There is kubectl exec',
};
for (const x of [
  'run',
  'expose',
  'explain',
  'attach',
  'cp',
  'label',
  'annotate',
  'taint',
  'wait',
  'diff',
  'config',
  'auth',
  'version',
  'cluster-info',
  'api-resources',
  'api-versions',
  'proxy',
  'certificate',
  'kustomize',
  'plugin',
  'options',
  'completion',
])
  ELSEWHERE[x] = '';
const CHANGES = ['scale', 'rollout', 'set', 'delete', 'cordon', 'uncordon', 'drain', 'exec', 'logs', 'describe', 'top'];

export function kubectl(w, args) {
  // Flags may come before the command: kubectl -n default get pods
  let i = 0;
  const lead = [];
  while (i < args.length && args[i].startsWith('-') && args[i] !== '--') {
    lead.push(args[i]);
    if (/^(-n|--namespace)$/.test(args[i]) && i + 1 < args.length) lead.push(args[++i]);
    i++;
  }
  const cmd = args[i];
  const known = 'get, describe, logs, top, events, scale, rollout, set, exec, delete, cordon, drain';
  if (!FLAGS[cmd]) {
    if (cmd in ELSEWHERE)
      throw new Error(`error: kubectl ${cmd} is not simulated here. ${ELSEWHERE[cmd] || `There is: ${known}`}`);
    throw new Error(`error: unknown command "${cmd ?? ''}" for "kubectl". Try: ${known}`);
  }
  const {
    pos,
    flags: f,
    rest,
  } = parse([...lead, ...args.slice(i + 1)], { namespace: 'value', ...FLAGS[cmd] }, `kubectl ${cmd}`, SHORT);
  const atDoor = doorKubectl(w, cmd, pos, f.tail);
  if (atDoor !== null) return atDoor;
  if (f.namespace !== undefined && f.namespace !== 'default' && CHANGES.includes(cmd))
    throw new Error(`Only the namespace default is simulated for kubectl ${cmd}. Of kube-system you can see the pods.`);
  return RUN[cmd](w, pos, f, rest);
}

/** The deployments a selector finds. */
const chosen = (w, text) => APPS.filter((a) => match(text)({ app: a }));
const many = (xs) => ({ out: xs.map((x) => x[0]).join('\n'), acts: xs.map((x) => x[1]) });

const RUN = {
  get,
  describe,
  events(w, pos, f) {
    if (pos.length)
      throw new Error(`error: unknown command "${pos[0]}". To see those of one thing: kubectl events --for pod/<name>`);
    if (f.for !== undefined && !/^\w+\/[\w-]+$/.test(f.for))
      throw new Error('error: --for must be in resource/name form, for example --for pod/<name>');
    const [kind, name] = (f.for || '').split('/');
    const one = kind && kindOf(kind);
    if (kind && !one) throw new Error(`error: the server doesn't have a resource type "${kind}"`);
    const obj = { pods: 'pod/', deployments: 'deployment/', nodes: 'node/', hpa: 'hpa/', certificates: 'certificate/' }[
      one
    ];
    return events(
      w,
      (e) =>
        (!kind || e.obj === `${obj}${name}`) &&
        (!f.types || f.types.split(',').some((t) => t.toLowerCase() === e.kind.toLowerCase())),
    );
  },
  top(w, pos, f) {
    const by = f['sort-by'];
    if (by !== undefined && !/^(cpu|memory)$/.test(by)) throw new Error('error: --sort-by accepts only cpu or memory');
    const xs = targets(pos, null);
    if (!xs.length) throw new Error('error: top of what? kubectl top pods, or kubectl top nodes');
    const [k] = xs[0];
    if (!['pods', 'nodes'].includes(k))
      throw new Error(`error: there is kubectl top pods and kubectl top nodes, not "${pos[0]}"`);
    const names = xs.map((x) => x[1]).filter(Boolean);
    const order = (rows) => (by ? rows.sort((a, b) => (by === 'cpu' ? b.cpu - a.cpu : b.mem - a.mem)) : rows);
    const cut = (text) => (f['no-headers'] ? text.split('\n').slice(1).join('\n') : text);
    if (k === 'nodes') {
      const pick = names.map((n) => findNode(w, n));
      const rows = w.nodes
        .filter((n) => !n.notReady && (!pick.length || pick.includes(n)))
        .map((n) => {
          const mem = 1900 + w.pods.filter((p) => p.node === n.id).reduce((s, p) => s + p.mem, 0);
          return { n, cpu: n.cpu * NODE.allocCpu, mem };
        });
      if (!rows.length) throw new Error(`error: metrics not available yet`);
      return cut(
        table(
          ['NAME', 'CPU(cores)', 'CPU%', 'MEMORY(bytes)', 'MEMORY%'],
          order(rows).map(({ n, cpu, mem }) => [
            n.name,
            `${Math.round(cpu)}m`,
            pct(n.cpu),
            `${Math.round(mem)}Mi`,
            pct(mem / NODE.allocMem),
          ]),
        ),
      );
    }
    const pick = names.map((n) => findPod(w, n));
    const rows = w.pods
      .filter((p) => p.started !== null && (!pick.length || pick.includes(p)))
      .filter((p) => f.selector === undefined || match(f.selector)({ app: p.app }))
      .map((p) => {
        const F = w.flow[p.app];
        const one = F.each?.find((x) => x[0] === p.id);
        const cpu =
          p.ill && p.ill !== 'slow'
            ? 4
            : one
              ? one[2] * w.live[p.app].cpuRequest * 2
              : p.ready && F.n
                ? (F.cpu * 1000) / F.n
                : 3;
        return { p, cpu, mem: p.mem };
      });
    if (!rows.length)
      return pick.length ? 'error: metrics not available yet' : 'No resources found in default namespace.';
    return cut(
      table(
        ['NAME', 'CPU(cores)', 'MEMORY(bytes)'],
        order(rows).map(({ p, cpu, mem }) => [p.name, `${Math.round(cpu)}m`, `${Math.round(mem)}Mi`]),
      ),
    );
  },
  logs(w, pos, f) {
    let n = f.tail === undefined ? 14 : integer('tail', f.tail);
    if (n < 0) n = 60; // -1 means everything there is
    if (f.since !== undefined) {
      const secs = duration(f.since);
      n = Math.min(f.tail === undefined ? 60 : n, secs * 2);
    }
    if (n === 0) return '';
    if (f.selector !== undefined) {
      if (pos.length) throw new Error('error: only a selector (-l) or a POD name is allowed');
      const found = chosen(w, f.selector);
      if (!found.length) return 'No resources found in default namespace.';
      return found.map((a) => logged(w, a, null, n, f.previous)).join('\n');
    }
    if (!pos.length)
      throw new Error(
        "error: expected 'logs [-f] [-p] (POD | TYPE/NAME) [-c CONTAINER]'. For example: kubectl logs deploy/web",
      );
    const [kind, name] = pos[0].includes('/')
      ? targets([pos[0]])[0]
      : ['pods', kindOf(pos[0]) && pos[1] ? pos[1] : pos[0]];
    if (kind === 'pods' && kindOf(pos[0]) === 'deployments' && pos[1])
      throw new Error(`error: write it with a slash: kubectl logs deploy/${pos[1]}`);
    if (!['pods', 'deployments'].includes(kind))
      throw new Error('error: expected a pod, deploy/<name> or -l app=<name>');
    const pod = kind === 'pods' ? findPod(w, name) : null;
    const app = pod ? pod.app : appOf(name);
    if (f.container !== undefined && f.container !== app)
      throw new Error(`error: container ${f.container} is not valid for pod ${pod?.name || app}. There is one: ${app}`);
    return logged(w, app, pod, n, f.previous);
  },
  scale(w, pos, f) {
    if (f.replicas === undefined)
      throw new Error('error: required flag(s) "replicas" not set. For example: kubectl scale deploy/web --replicas=8');
    const xs = apps(pos, 'scale');
    const replicas = setting('replicas', f.replicas);
    return many(xs.map((a) => [`deployment.apps/${a} scaled`, { do: 'set', app: a, patch: { replicas } }]));
  },
  rollout(w, pos, f) {
    const [sub, ...what] = pos;
    if (!['undo', 'restart', 'history', 'status'].includes(sub))
      throw new Error(
        ['pause', 'resume'].includes(sub)
          ? `error: kubectl rollout ${sub} is not simulated here. There is: status, history, undo, restart`
          : 'Try: kubectl rollout status|history|undo|restart deploy/<name>',
      );
    const xs = apps(what, `rollout ${sub}`);
    if (sub === 'restart') return many(xs.map((a) => [`deployment.apps/${a} restarted`, { do: 'restart', app: a }]));
    if (sub === 'undo') {
      const rev = f['to-revision'] === undefined ? 0 : integer('to-revision', f['to-revision']);
      return many(
        xs.map((a) => {
          const ro = w.rollout[a];
          if (!ro.history.some((h) => (rev ? h.rev === rev : h.rev !== ro.rev)))
            throw new Error(
              rev
                ? `error: unable to find specified revision ${rev} in history`
                : `error: no rollout history found for deployment "${a}"`,
            );
          return [`deployment.apps/${a} rolled back`, { do: 'undo', app: a, rev }];
        }),
      );
    }
    return xs
      .map((a) => {
        const ro = w.rollout[a];
        if (sub === 'history')
          return `deployment.apps/${a}\n${table(
            ['REVISION', 'STARTED', 'IMAGE'],
            ro.history.map((h) => [h.rev, `${age(w.t - h.t)} ago`, `${a}:${h.spec.image}`]),
          )}`;
        const ps = podsOf(w, a);
        const cur = ps.filter((p) => p.rev === ro.rev);
        if (ro.canary)
          return ro.canary.aborted
            ? `Rollout aborted: ${ro.canary.reason}`
            : `Canary: ${cur.length} pod(s) on ${w.live[a].image}, analysis running`;
        return ps.length === cur.length && cur.filter((p) => p.ready).length >= w.live[a].replicas
          ? `deployment "${a}" successfully rolled out`
          : `Waiting for deployment "${a}" rollout to finish: ${cur.filter((p) => p.ready).length} of ${w.live[a].replicas} updated replicas are available...`;
      })
      .join('\n');
  },
  set(w, pos, f) {
    const [sub, ...more] = pos;
    if (!['image', 'resources', 'env'].includes(sub))
      throw new Error('Try: kubectl set image|resources|env deploy/<name> …');
    // The settings are the words with a = in them, the rest says which deployments.
    const pairs = more.filter((x) => /[=-]$|=/.test(x) && !kindOf(x));
    const what = more.filter((x) => !pairs.includes(x));
    if (!what.length) throw new Error(`error: which deployment? For example: kubectl set ${sub} deploy/web …`);
    const bare = sub === 'env' ? what.find((x) => ENV[x]) : null;
    if (bare) throw new Error(`error: ${bare} needs a value, for example: kubectl set env ${what[0]} ${bare}=32`);
    const xs = apps(what, `set ${sub}`);
    if (sub === 'env' && f.list)
      return xs
        .map(
          (a) =>
            `# Deployment ${a}, container ${a}\n${Object.entries(ENV)
              .map(([e, k]) => `${e}=${w.live[a][k]}`)
              .join('\n')}`,
        )
        .join('\n');
    const patch = {};
    if (sub === 'image') {
      if (pairs.length !== 1)
        throw new Error('error: expected <container>=nightjar/<name>:<tag>, for example web=nightjar/web:7.1.0');
      const [box, image] = [pairs[0].slice(0, pairs[0].indexOf('=')), pairs[0].slice(pairs[0].indexOf('=') + 1)];
      const wrong = box !== '*' && xs.find((a) => a !== box);
      if (wrong)
        throw new Error(`error: unable to find container named "${box}". The one in ${wrong} is called ${wrong}`);
      const [, repo, tag] = image.match(/^(?:(.*?):)?([^:/]*)$/) || [];
      if (!tag)
        throw new Error(`error: ${image || 'the image'} has no tag. For example: ${box}=nightjar/${xs[0]}:7.1.0`);
      if (repo && !xs.every((a) => [`nightjar/${a}`, a].includes(repo)))
        throw new Error(`error: here ${xs[0]} runs images of nightjar/${xs[0]}, so only the tag can change`);
      patch.image = setting('image', tag);
    } else if (sub === 'resources') {
      const read = (text, c, m) => {
        for (const x of (text || '').split(',').filter(Boolean)) {
          const [k, v = ''] = x.split('=');
          const key = { cpu: c, memory: m }[k];
          if (!key)
            throw new Error(
              `error: "${k}" is not simulated here. There is cpu and memory, for example --limits=cpu=1,memory=512Mi`,
            );
          patch[key] = setting(key, v, { cores: true });
        }
      };
      read(f.limits, 'cpuLimit', 'memLimit');
      read(f.requests, 'cpuRequest', 'memRequest');
      if (!Object.keys(patch).length)
        throw new Error(
          'error: you must specify an update to requests or limits, for example --limits=cpu=1,memory=512Mi',
        );
      for (const a of xs) fits({ ...w.live[a], ...patch });
    } else {
      if (!pairs.length)
        throw new Error('error: at least one environment variable must be provided, for example WORKERS=32');
      for (const x of pairs) {
        const [k, ...v] = x.split('=');
        if (!v.length && k.endsWith('-')) throw new Error(`error: taking a variable away (${x}) is not simulated here`);
        if (!ENV[k]) throw new Error(`error: ${xs[0]} does not read ${k}. It reads: ${Object.keys(ENV).join(', ')}`);
        patch[ENV[k]] = setting(ENV[k], v.join('=').replace(/^["']|["']$/g, ''));
      }
    }
    return many(
      xs.map((a) => [
        `deployment.apps/${a} ${sub === 'resources' ? 'resource requirements' : sub} updated`,
        { do: 'set', app: a, patch: { ...patch } },
      ]),
    );
  },
  delete(w, pos, f) {
    const xs = targets(pos);
    if (!xs.length || xs.some(([k]) => k !== 'pods'))
      throw new Error('Here you can delete pods: kubectl delete pod <name>');
    let names = xs.map((x) => x[1]).filter(Boolean);
    if (f.selector !== undefined || f.all) {
      if (names.length) throw new Error('error: name cannot be provided when a selector is specified');
      names = w.pods.filter((p) => f.all || match(f.selector)({ app: p.app })).map((p) => p.name);
      if (!names.length) return 'No resources found';
    }
    if (!names.length)
      throw new Error('error: resource(s) were provided, but no name was specified. See: kubectl get pods');
    const ps = [...new Set(names.map((n) => findPod(w, n)))];
    return many(ps.map((p) => [`pod "${p.name}" deleted`, { do: 'deletePod', name: p.name }]));
  },
  cordon: (w, pos) => cordon(w, pos, true),
  uncordon: (w, pos) => cordon(w, pos, false),
  drain(w, pos, f) {
    const ns = nodesOf(w, pos);
    if (!f['ignore-daemonsets'])
      throw new Error(
        `node/${ns[0].name} cordoned\nerror: unable to drain node "${ns[0].name}" due to error: cannot delete DaemonSet-managed Pods (use --ignore-daemonsets to ignore): kube-system/aws-node, kube-system/kube-proxy`,
      );
    return many(
      ns.map((n) => [
        [
          `node/${n.name} cordoned`,
          ...w.pods.filter((p) => p.node === n.id).map((p) => `evicting pod default/${p.name}`),
          `node/${n.name} drained`,
        ].join('\n'),
        { do: 'drain', node: n.name },
      ]),
    );
  },
  exec(w, pos, f, rest) {
    if (!pos.length)
      throw new Error(
        'error: pod, type/name or --filename must be specified. For example: kubectl exec deploy/web -- env',
      );
    if (rest === null && pos.length > 1)
      throw new Error('error: exec [POD] [COMMAND] is not supported anymore. Use exec [POD] -- [COMMAND] instead');
    const [kind, name] = pos[0].includes('/') ? targets([pos[0]])[0] : ['pods', pos[0]];
    if (!['pods', 'deployments'].includes(kind)) throw new Error('error: expected a pod or deploy/<name>');
    const p = kind === 'deployments' ? podsOf(w, appOf(name)).find((x) => x.started !== null) : findPod(w, name);
    if (!p) throw new Error('error: no running pod');
    if (p.started === null) throw new Error(`error: unable to upgrade connection: container not found ("${p.app}")`);
    if (!rest?.length) throw new Error('error: you must specify at least one command for the container');
    return inside(w, p, rest.join(' '));
  },
};

function nodesOf(w, pos) {
  if (!pos.length) return [findNode(w, '')];
  return [...new Set(pos.map((x) => findNode(w, x.replace(/^nodes?\//, ''))))];
}
const cordon = (w, pos, on) =>
  many(
    nodesOf(w, pos).map((n) => [
      `node/${n.name} ${n.cordoned === on ? 'already ' : ''}${on ? '' : 'un'}cordoned`,
      { do: 'cordon', node: n.name, on },
    ]),
  );

/** The log of one app, or of one of its pods. */
function logged(w, app, pod, n, prev) {
  if (pod && (prev || pod.started === null)) {
    if (pod.last) return `${clock(pod.last.t)} ${pod.last.msg}`;
    throw new Error(
      `Error from server (BadRequest): ${prev ? `previous terminated container "${app}" in pod "${pod.name}" not found` : `container "${app}" in pod "${pod.name}" is waiting to start: ${/ImagePull/.test(pod.phase) ? 'trying and failing to pull image' : 'ContainerCreating'}`}`,
    );
  }
  const broken = podsOf(w, app).filter((p) => p.last && w.t - p.last.t < 120);
  const lines = w.flow[app].n ? logs(w, app, Math.min(60, n), null, pod) : [];
  return (
    [...broken.slice(0, 3).map((p) => `${clock(p.last.t)}.000Z FATAL ${p.last.msg}`), ...lines]
      .sort((x, y) => (x.slice(0, 12) < y.slice(0, 12) ? -1 : 1))
      .slice(-n)
      .join('\n') || '(no output: no running container)'
  );
}

/** A command inside a container. */
function inside(w, p, inner) {
  const F = w.flow[p.app];
  const s = specOf(w, p);
  if (/cpu\.stat/.test(inner)) {
    const n = 86400;
    const th = Math.round(n * (F.thr || 0));
    return `usage_usec ${Math.round((F.cpu / Math.max(1, F.n)) * 1e6 * 60)}\nnr_periods ${n}\nnr_throttled ${th}\nthrottled_usec ${th * 41000}`;
  }
  if (/cpu\.max/.test(inner)) return s.cpuLimit ? `${s.cpuLimit * 100} 100000` : 'max 100000';
  if (/memory\.(max|current)/.test(inner))
    return String(Math.round((inner.includes('max') ? s.memLimit : p.mem) * 1048576));
  if (/resolv\.conf/.test(inner))
    return `search default.svc.cluster.local svc.cluster.local cluster.local ec2.internal\nnameserver 172.20.0.10\noptions ndots:${w.coredns.ndots}`;
  if (/^env|printenv/.test(inner))
    return Object.entries(ENV)
      .map(([e, k]) => `${e}=${s[k]}`)
      .join('\n');
  if (/^(du|ls).*tmp/.test(inner))
    return s.logLevel === 'debug' ? `${(2.1 + (w.t - p.started) / 90).toFixed(1)}G\t/tmp/dumps` : '4.0K\t/tmp';
  return { shell: inner };
}

export function argocd(w, args) {
  if (args.shift() !== 'app') throw new Error('Try: argocd app list|get|diff|sync|set|rollback <app>');
  const sub = args.shift();
  const st = (a) => {
    const d = drift(w, a, w.git.commits[w.git.commits.length - 1 - w.git.unpushed]);
    const ps = podsOf(w, a);
    const ready = ps.filter((p) => p.ready).length;
    const c = w.rollout[a].canary;
    return {
      d,
      sync: d.length || c?.aborted ? 'OutOfSync' : 'Synced',
      health: c?.aborted
        ? 'Degraded'
        : ready < w.live[a].replicas || ps.some((p) => p.rev !== w.rollout[a].rev)
          ? ps.some((p) => p.phase === 'CrashLoopBackOff')
            ? 'Degraded'
            : 'Progressing'
          : 'Healthy',
    };
  };
  const policy = (a) => (w.argo[a].auto ? `Auto${w.argo[a].selfHeal ? '-SelfHeal' : ''}` : 'Manual');
  if (sub === 'list')
    return table(
      ['NAME', 'STATUS', 'HEALTH', 'SYNCPOLICY', 'PATH', 'TARGET'],
      APPS.map((a) => {
        const s = st(a);
        return [a, s.sync, s.health, policy(a), `apps/${a}`, 'main'];
      }),
    );
  const a = args.find((x) => APPS.includes(x));
  if (!a) throw new Error(`Which app? ${APPS.join(', ')}`);
  if (sub === 'get') {
    const s = st(a);
    const c = w.git.commits[w.argo[a].synced];
    return [
      `Name:            ${a}`,
      `Repo:            github.com/nightjar/platform  (apps/${a})`,
      `Sync Policy:     ${policy(a)}`,
      `Sync Status:     ${s.sync} (${c.sha} "${c.msg}")`,
      `Health Status:   ${s.health}${w.rollout[a].canary?.aborted ? `: rollout aborted, ${w.rollout[a].canary.reason}` : ''}`,
      `Self-heals:      ${w.argo[a].heals || 0}`,
      s.d.length ? `\n${s.d.map((x) => `OutOfSync  ${LABEL[x.key]}: live ${x.have}, git ${x.want}`).join('\n')}` : '',
    ]
      .join('\n')
      .trim();
  }
  if (sub === 'diff') {
    const s = st(a);
    return s.d.length
      ? s.d.map((x) => `< ${LABEL[x.key]}: ${x.have}   (live)\n> ${LABEL[x.key]}: ${x.want}   (git)`).join('\n')
      : '(no differences)';
  }
  if (sub === 'sync')
    return { out: `Syncing application '${a}' to main…\nPhase: Succeeded`, acts: [{ do: 'argo', app: a, op: 'sync' }] };
  if (sub === 'set') {
    const { flags } = parse(args, { 'sync-policy': 'value', 'self-heal': 'switch' }, 'argocd app set');
    const p = flags['sync-policy'];
    const heal = flags['self-heal'];
    const acts = [];
    if (p !== undefined && !/^(none|manual|auto|automated|automatic)$/.test(p))
      throw new Error(`FATA invalid sync policy: ${p}. It is none or automated`);
    if (p) acts.push({ do: 'argo', app: a, op: /none|manual/.test(p) ? 'off' : 'on' });
    if (heal !== undefined) acts.push({ do: 'argo', app: a, op: heal ? 'selfheal-on' : 'selfheal-off' });
    if (!acts.length) throw new Error('Try: argocd app set <app> --sync-policy none|automated  or  --self-heal=false');
    return { out: `application '${a}' updated`, acts };
  }
  if (sub === 'rollback') {
    if (w.argo[a].auto) throw new Error('FATA rpc error: rollback cannot be performed when auto-sync is enabled');
    return { out: `Rolled back '${a}' to the previous revision`, acts: [{ do: 'undo', app: a }] };
  }
  throw new Error('Try: argocd app list|get|diff|sync|set|rollback <app>');
}

/** A Deployment, written out. */
function manifest(a, s) {
  return `apiVersion: apps/v1\nkind: Deployment\nmetadata: { name: ${a}, labels: { app: ${a} } }\nspec:\n${s.hpaMax && !s.pinReplicas ? '  # replicas is left out: the HorizontalPodAutoscaler owns it' : `  replicas: ${s.replicas}`}\n  selector: { matchLabels: { app: ${a} } }\n  template:\n    spec:\n      containers:\n        - name: ${a}\n          image: nightjar/${a}:${s.image}\n          resources:\n            requests: { cpu: ${s.cpuRequest}m, memory: ${s.memRequest}Mi }\n            limits: { ${s.cpuLimit ? `cpu: ${s.cpuLimit}m, ` : ''}memory: ${s.memLimit}Mi }`;
}

export function helm(w, args) {
  const sub = args.shift();
  const a = args.find((x) => APPS.includes(x));
  if (sub === 'list' || sub === 'ls')
    return table(
      ['NAME', 'NAMESPACE', 'CHART', 'APP VERSION'],
      APPS.map((x) => [x, 'default', 'nightjar-service-3.4.0', w.live[x].image]),
    );
  if (!a) throw new Error('Try: helm list | helm get values <app> | helm template <app>');
  if (sub === 'get')
    return Object.entries(LABEL)
      .map(([k, v]) => `${v}: ${w.live[a][k]}`)
      .join('\n');
  if (sub === 'template') {
    return manifest(a, w.git.work.apps[a]);
  }
  if (sub === 'rollback' || sub === 'upgrade')
    throw new Error(
      'Error: this release is rendered by Argo CD, which only uses Helm as a template engine.\nHelm has no release history here. Change apps/' +
        a +
        '/values.yaml and push, or use argocd.',
    );
  throw new Error('Try: helm list | helm get values <app> | helm template <app>');
}
export { GRACE };
