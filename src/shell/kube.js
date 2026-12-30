import { podsOf, nodeOf, specOf, requested, NODE, APPS, LABEL, drift, GRACE } from '../engine/index.js';
import { doorKubectl } from './door.js';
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
export const parseVal = (v) =>
  v === 'true'
    ? true
    : v === 'false'
      ? false
      : /^-?\d+(\.\d+)?(m|Mi|s|ms|%)?$/.test(v)
        ? parseFloat(v)
        : v.replace(/^["']|["']$/g, '');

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
  rs: 'replicasets',
  replicasets: 'replicasets',
  httproute: 'httproutes',
  httproutes: 'httproutes',
  gateway: 'gateways',
  gateways: 'gateways',
  pdb: 'pdb',
  poddisruptionbudget: 'pdb',
  poddisruptionbudgets: 'pdb',
};

const flagOf = (args, ...names) => {
  for (const n of names) {
    const i = args.findIndex((a) => a === n || a.startsWith(`${n}=`));
    if (i >= 0) {
      const v = args[i].includes('=') ? args[i].slice(args[i].indexOf('=') + 1) : args[i + 1];
      args.splice(i, args[i].includes('=') ? 1 : 2);
      return v;
    }
  }
  return undefined;
};
const has = (args, ...names) => {
  const i = args.findIndex((a) => names.includes(a));
  if (i >= 0) {
    args.splice(i, 1);
    return true;
  }
  return false;
};
const target = (x) => {
  if (!x) return [];
  return x.includes('/') ? x.split('/') : [null, x];
};

const status = (w, p) => {
  if (p.node === null) return 'Pending';
  if (p.phase === 'Creating') return 'ContainerCreating';
  if (p.phase === 'CrashLoopBackOff') return 'CrashLoopBackOff';
  if (p.phase === 'Restarting') return p.last?.reason === 'OOMKilled' ? 'OOMKilled' : 'Error';
  return 'Running';
};
const restarts = (w, p) => (p.restarts ? `${p.restarts} (${age(w.t - p.last.t)} ago)` : '0');
const appOf = (w, name) => {
  const a = target(name)[1];
  if (!APPS.includes(a)) throw new Error(`Error from server (NotFound): deployments.apps "${a}" not found`);
  return a;
};
const findPod = (w, name) => {
  if (!name) throw new Error('error: which pod? See: kubectl get pods');
  const p = w.pods.find((x) => x.name === name) || w.pods.find((x) => x.name.startsWith(name));
  if (!p) throw new Error(`Error from server (NotFound): pods "${name}" not found`);
  return p;
};
const findNode = (w, name) => {
  if (!name) throw new Error('error: which node? See: kubectl get nodes');
  const n = w.nodes.find((x) => x.name === name || x.name.startsWith(name));
  if (!n) throw new Error(`Error from server (NotFound): nodes "${name}" not found`);
  return n;
};
const events = (w, match) => {
  const ev = w.events.filter(match).slice(-14);
  return ev.length
    ? table(
        ['LAST SEEN', 'TYPE', 'REASON', 'OBJECT', 'MESSAGE'],
        ev.map((e) => [age(w.t - e.t), e.kind, e.reason, e.obj, e.msg + (e.n > 1 ? ` (x${e.n})` : '')]),
      )
    : 'No events found in default namespace.';
};
const nodeStatus = (n) =>
  `${n.notReady ? 'NotReady' : n.ready ? 'Ready' : 'NotReady'}${n.cordoned ? ',SchedulingDisabled' : ''}`;

function get(w, args) {
  const form = flagOf(args, '-o', '--output');
  const wide = form === 'wide';
  const sel = flagOf(args, '-l', '--selector');
  has(args, '-A', '--all-namespaces');
  has(args, '-w', '--watch');
  flagOf(args, '--sort-by');
  flagOf(args, '-n', '--namespace');
  let [kind, name] = args;
  if (kind?.includes('/')) [kind, name] = kind.split('/');
  if (kind === 'all')
    return ['pods', 'services', 'deployments', 'hpa']
      .map((x) => get(w, [x]))
      .filter((x) => !x.startsWith('No resources'))
      .join('\n\n');
  const k = KIND[kind];
  if (/yaml|json/.test(form || '')) {
    if (k !== 'deployments' || !name)
      throw new Error('Here -o yaml works for one deployment: kubectl get deploy web -o yaml');
    return manifest(appOf(w, name), w.live[appOf(w, name)]);
  }
  // Nightjar has none, so a drain takes all pods of a machine at once.
  if (k === 'pdb') return 'No resources found in default namespace.';
  if (!k)
    throw new Error(
      kind
        ? `error: the server doesn't have a resource type "${kind}"`
        : 'You must specify the type of resource to get. Try: pods, deployments, nodes, hpa, events, endpointslices, certificates',
    );
  if (k === 'pods') {
    let ps = w.pods.slice().sort((a, b) => APPS.indexOf(a.app) - APPS.indexOf(b.app) || a.id - b.id);
    if (sel) ps = ps.filter((p) => p.app === sel.split('=')[1]);
    if (name) ps = [findPod(w, name)];
    if (!ps.length) return 'No resources found in default namespace.';
    const rows = ps.map((p) => [
      p.name,
      `${p.ready ? 1 : 0}/1`,
      status(w, p),
      restarts(w, p),
      age(w.t - p.born),
      ...(wide ? [podIp(w, p), nodeOf(w, p)?.name || '<none>'] : []),
    ]);
    return table(['NAME', 'READY', 'STATUS', 'RESTARTS', 'AGE', ...(wide ? ['IP', 'NODE'] : [])], rows);
  }
  if (k === 'deployments') {
    return table(
      ['NAME', 'READY', 'UP-TO-DATE', 'AVAILABLE', 'AGE', ...(wide ? ['IMAGE'] : [])],
      (name ? [appOf(w, name)] : APPS).map((a) => {
        const ps = podsOf(w, a);
        const r = ps.filter((p) => p.ready).length;
        return [
          a,
          `${r}/${w.live[a].replicas}`,
          ps.filter((p) => p.rev === w.rollout[a].rev).length,
          r,
          '312d',
          ...(wide ? [`nightjar/${a}:${w.live[a].image}`] : []),
        ];
      }),
    );
  }
  if (k === 'replicasets')
    return table(
      ['NAME', 'DESIRED', 'READY', 'IMAGE'],
      APPS.flatMap((a) =>
        [...new Set(podsOf(w, a).map((p) => p.rev))].map((r) => {
          const ps = podsOf(w, a).filter((p) => p.rev === r);
          return [
            ps[0].name.split('-').slice(0, 2).join('-'),
            ps.length,
            ps.filter((p) => p.ready).length,
            `${a}:${specOf(w, ps[0]).image}`,
          ];
        }),
      ),
    );
  if (k === 'nodes')
    return table(
      ['NAME', 'STATUS', 'AGE', 'VERSION', 'ZONE', ...(wide ? ['INSTANCE'] : [])],
      w.nodes.map((n) => [
        n.name,
        nodeStatus(n),
        age(w.t - n.born),
        'v1.38.0',
        `us-east-1${n.az}`,
        ...(wide ? [NODE.type] : []),
      ]),
    );
  if (k === 'hpa') {
    const on = APPS.filter((a) => w.live[a].hpaMax);
    return on.length
      ? table(
          ['NAME', 'REFERENCE', 'TARGETS', 'MINPODS', 'MAXPODS', 'REPLICAS'],
          on.map((a) => {
            const s = w.live[a];
            const n = Math.max(1, podsOf(w, a).filter((p) => p.ready).length);
            return [
              a,
              `Deployment/${a}`,
              `cpu: ${Math.round((((w.rollout[a].cpuSeen || 0) * 1000) / n / s.cpuRequest) * 100)}%/${s.hpaTarget}%`,
              s.hpaMin,
              s.hpaMax,
              s.replicas,
            ];
          }),
        )
      : 'No resources found in default namespace.';
  }
  if (k === 'events') return events(w, () => true);
  if (k === 'services')
    return table(
      ['NAME', 'TYPE', 'CLUSTER-IP', 'PORT(S)'],
      APPS.slice(0, 3)
        .map((a, i) => [a, 'ClusterIP', `172.20.${40 + i * 31}.${17 + i * 60}`, '80/TCP'])
        .concat(Object.keys(w.services).map((n, i) => [n, 'ClusterIP', `172.20.9.${40 + i}`, '80/TCP'])),
    );
  if (k === 'endpointslices')
    return table(
      ['NAME', 'ADDRESSTYPE', 'PORTS', 'ENDPOINTS'],
      APPS.slice(0, 3)
        .filter((a) => !name || name.startsWith(a))
        .map((a) => {
          const ps = podsOf(w, a)
            .filter((p) => p.ready)
            .map((p) => podIp(w, p));
          return [
            `${a}-7x4kq`,
            'IPv4',
            '8080',
            ps.length ? ps.slice(0, 4).join(',') + (ps.length > 4 ? ` + ${ps.length - 4} more...` : '') : '<unset>',
          ];
        }),
    );
  if (k === 'certificates') {
    const left = w.cert.expiresAt - w.t;
    return table(
      ['NAME', 'READY', 'SECRET', 'EXPIRES'],
      [
        [
          'nightjar-example',
          left > 0 ? 'True' : 'False',
          'nightjar-example-tls',
          left > 0 ? `in ${age(left)}` : `${age(-left)} ago`,
        ],
      ],
    );
  }
  if (k === 'gateways')
    return table(
      ['NAME', 'CLASS', 'ADDRESS', 'PROGRAMMED'],
      [['public', 'amazon-alb', 'k8s-public-6f1c.us-east-1.elb.amazonaws.com', 'True']],
    );
  return table(
    ['NAME', 'HOSTNAMES', 'PARENT', 'BACKEND'],
    [['www', '["www.nightjar.example"]', 'Gateway/public', 'Service/web:80']],
  );
}

function describe(w, args) {
  let [kind, name] = args;
  if (kind?.includes('/')) [kind, name] = kind.split('/');
  const k = KIND[kind];
  if (k === 'pods') {
    const p = findPod(w, name || '');
    const s = specOf(w, p);
    const n = nodeOf(w, p);
    const lines = [
      `Name:             ${p.name}`,
      `Node:             ${n ? `${n.name} (us-east-1${n.az})` : '<none>'}`,
      `Status:           ${p.node === null ? 'Pending' : 'Running'}`,
      `IP:               ${podIp(w, p)}`,
      'Containers:',
      `  ${p.app}:`,
      `    Image:          nightjar/${p.app}:${s.image}`,
      `    State:          ${p.started !== null ? 'Running' : p.phase === 'CrashLoopBackOff' ? 'Waiting (CrashLoopBackOff)' : 'Waiting'}`,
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
    const a = appOf(w, name);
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
  if (k === 'hpa') return `${get(w, ['hpa'])}\nEvents:\n${events(w, (e) => e.obj.startsWith('hpa/'))}`;
  throw new Error('Try: kubectl describe pod|deploy|node|hpa|certificate <name>');
}
const probe = (kind, path) =>
  ({
    none: '<none>',
    self: `http-get ${path} (own process only) delay=0s timeout=1s period=10s #failure=3`,
    shared: `http-get ${path} (served by the request workers) timeout=1s period=10s #failure=3`,
    deep: `http-get ${path} (also checks the database) timeout=1s period=10s #failure=3`,
  })[kind];

export function kubectl(w, args) {
  const cmd = args.shift();
  flagOf(args, '-n', '--namespace');
  const atDoor = doorKubectl(w, cmd, args);
  if (atDoor !== null) return atDoor;
  if (cmd === 'get') return get(w, args);
  if (cmd === 'describe') return describe(w, args);
  if (cmd === 'events') return events(w, () => true);
  if (cmd === 'top') {
    const k = KIND[args[0]];
    if (k === 'nodes')
      return table(
        ['NAME', 'CPU(cores)', 'CPU%', 'MEMORY(bytes)', 'MEMORY%'],
        w.nodes
          .filter((n) => !n.notReady)
          .map((n) => {
            const mem = 1900 + w.pods.filter((p) => p.node === n.id).reduce((s, p) => s + p.mem, 0);
            return [
              n.name,
              `${Math.round(n.cpu * NODE.allocCpu)}m`,
              pct(n.cpu),
              `${Math.round(mem)}Mi`,
              pct(mem / NODE.allocMem),
            ];
          }),
      );
    const sel = flagOf(args, '-l', '--selector')?.split('=')[1];
    return table(
      ['NAME', 'CPU(cores)', 'MEMORY(bytes)'],
      w.pods
        .filter((p) => p.started !== null && (!sel || p.app === sel))
        .map((p) => {
          const f = w.flow[p.app];
          const one = f.each?.find((x) => x[0] === p.id);
          return [
            p.name,
            `${Math.round(p.ill && p.ill !== 'slow' ? 4 : one ? one[2] * w.live[p.app].cpuRequest * 2 : p.ready && f.n ? (f.cpu * 1000) / f.n : 3)}m`,
            `${Math.round(p.mem)}Mi`,
          ];
        }),
    );
  }
  if (cmd === 'logs') {
    const prev = has(args, '--previous', '-p');
    const n = parseInt(flagOf(args, '--tail') || '14', 10);
    has(args, '-f', '--follow');
    flagOf(args, '--since');
    const sel = flagOf(args, '-l', '--selector')?.split('=')[1];
    const [kind, nm] = target(args[0] || '');
    let app = sel;
    let pod = null;
    if (!app) {
      if (kind && KIND[kind] === 'deployments') app = appOf(w, nm);
      else {
        pod = findPod(w, nm || '');
        app = pod.app;
      }
    }
    if (!APPS.includes(app)) throw new Error('error: expected a pod, deploy/<name> or -l app=<name>');
    if (pod && (prev || pod.started === null))
      return pod.last
        ? `${clock(pod.last.t)} ${pod.last.msg}`
        : `Error from server (BadRequest): ${prev ? `previous terminated container "${app}" not found` : `container "${app}" is waiting to start`}`;
    const broken = podsOf(w, app).filter((p) => p.last && w.t - p.last.t < 120);
    const lines = w.flow[app].n ? logs(w, app, Math.min(60, n), null, pod) : [];
    return (
      [...broken.slice(0, 3).map((p) => `${clock(p.last.t)}.000Z FATAL ${p.last.msg}`), ...lines]
        .sort((x, y) => (x.slice(0, 12) < y.slice(0, 12) ? -1 : 1))
        .slice(-Math.max(1, n))
        .join('\n') || '(no output: no running container)'
    );
  }
  if (cmd === 'scale') {
    const n = Number(flagOf(args, '--replicas') ?? Number.NaN);
    const a = appOf(w, KIND[args[0]] ? args[1] : args[0]);
    if (!(Number.isInteger(n) && n >= 0 && n <= 60)) throw new Error('error: --replicas must be between 0 and 60');
    return { out: `deployment.apps/${a} scaled`, acts: [{ do: 'set', app: a, patch: { replicas: n } }] };
  }
  if (cmd === 'rollout') {
    const sub = args.shift();
    const rev = parseInt(flagOf(args, '--to-revision') || '0', 10);
    const a = appOf(w, KIND[args[0]] ? args[1] : args[0]);
    const ro = w.rollout[a];
    if (sub === 'undo' && !ro.history.some((h) => (rev ? h.rev === rev : h.rev !== ro.rev)))
      throw new Error(
        rev
          ? `error: unable to find specified revision ${rev} in history`
          : `error: no rollout history found for deployment "${a}"`,
      );
    if (sub === 'undo') return { out: `deployment.apps/${a} rolled back`, acts: [{ do: 'undo', app: a, rev }] };
    if (sub === 'restart') return { out: `deployment.apps/${a} restarted`, acts: [{ do: 'restart', app: a }] };
    if (sub === 'history')
      return `deployment.apps/${a}\n${table(
        ['REVISION', 'STARTED', 'IMAGE'],
        ro.history.map((h) => [h.rev, `${age(w.t - h.t)} ago`, `${a}:${h.spec.image}`]),
      )}`;
    if (sub === 'status') {
      const ps = podsOf(w, a);
      const cur = ps.filter((p) => p.rev === ro.rev);
      if (ro.canary)
        return ro.canary.aborted
          ? `Rollout aborted: ${ro.canary.reason}`
          : `Canary: ${cur.length} pod(s) on ${w.live[a].image}, analysis running`;
      return ps.length === cur.length && cur.filter((p) => p.ready).length >= w.live[a].replicas
        ? `deployment "${a}" successfully rolled out`
        : `Waiting for deployment "${a}" rollout to finish: ${cur.filter((p) => p.ready).length} of ${w.live[a].replicas} updated replicas are available...`;
    }
    throw new Error('Try: kubectl rollout status|history|undo|restart deploy/<name>');
  }
  if (cmd === 'set') {
    const sub = args.shift();
    const patch = {};
    const lim = flagOf(args, '--limits');
    const req = flagOf(args, '--requests');
    const a = appOf(w, KIND[args[0]] ? args.splice(0, 2)[1] : args.shift());
    if (sub === 'image') {
      const tag = args[0]?.split(':').at(-1).split('=').at(-1);
      if (!tag) throw new Error('error: expected <container>=nightjar/<name>:<tag>');
      patch.image = tag;
    } else if (sub === 'resources') {
      const read = (s, c, m) =>
        (s || '')
          .split(',')
          .filter(Boolean)
          .forEach((x) => {
            const [k, v] = x.split('=');
            const num =
              /^\d+(\.\d+)?$/.test(v) && k === 'cpu'
                ? parseFloat(v) * 1000
                : /Gi$/.test(v)
                  ? parseFloat(v) * 1024
                  : parseFloat(v);
            patch[k === 'cpu' ? c : m] = num;
          });
      read(lim, 'cpuLimit', 'memLimit');
      read(req, 'cpuRequest', 'memRequest');
    } else if (sub === 'env')
      for (const x of args) {
        const [k, v] = x.split('=');
        if (!ENV[k]) throw new Error(`error: ${a} does not read ${k}. It reads: ${Object.keys(ENV).join(', ')}`);
        patch[ENV[k]] = parseVal(v);
      }
    if (!Object.keys(patch).length || Object.values(patch).some((v) => typeof v === 'number' && Number.isNaN(v)))
      throw new Error('Try: kubectl set image|resources|env deploy/<name> …');
    return { out: `deployment.apps/${a} ${sub === 'env' ? 'env' : sub} updated`, acts: [{ do: 'set', app: a, patch }] };
  }
  if (cmd === 'delete') {
    if (KIND[args[0]] !== 'pods') throw new Error('Here you can delete pods: kubectl delete pod <name>');
    const p = findPod(w, args[1] || '');
    return { out: `pod "${p.name}" deleted`, acts: [{ do: 'deletePod', name: p.name }] };
  }
  if (cmd === 'cordon' || cmd === 'uncordon' || cmd === 'drain') {
    const n = findNode(w, args.find((x) => !x.startsWith('-')) || '');
    if (cmd === 'drain' && !args.includes('--ignore-daemonsets'))
      throw new Error(
        `node/${n.name} cordoned\nerror: unable to drain node "${n.name}" due to error: cannot delete DaemonSet-managed Pods (use --ignore-daemonsets to ignore): kube-system/aws-node, kube-system/kube-proxy`,
      );
    if (cmd === 'drain')
      return {
        out: `node/${n.name} cordoned\n${w.pods
          .filter((p) => p.node === n.id)
          .map((p) => `evicting pod default/${p.name}`)
          .join('\n')}\nnode/${n.name} drained`,
        acts: [{ do: 'drain', node: n.name }],
      };
    return { out: `node/${n.name} ${cmd}ed`, acts: [{ do: 'cordon', node: n.name, on: cmd === 'cordon' }] };
  }
  if (cmd === 'exec') {
    has(args, '-it', '-ti');
    const i = args.indexOf('--');
    const inner = args.slice(i + 1).join(' ');
    const [kind, nm] = target(args[0] || '');
    const p = kind ? podsOf(w, appOf(w, nm)).find((x) => x.started !== null) : findPod(w, nm || '');
    if (!p) throw new Error('error: no running pod');
    const f = w.flow[p.app];
    const s = specOf(w, p);
    if (/cpu\.stat/.test(inner)) {
      const n = 86400;
      const th = Math.round(n * (f.thr || 0));
      return `usage_usec ${Math.round((f.cpu / Math.max(1, f.n)) * 1e6 * 60)}\nnr_periods ${n}\nnr_throttled ${th}\nthrottled_usec ${th * 41000}`;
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
  throw new Error(
    `error: unknown command "${cmd ?? ''}" for "kubectl". Try: get, describe, logs, top, events, scale, rollout, set, exec, delete, cordon, drain`,
  );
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
    const p = flagOf(args, '--sync-policy');
    const heal = args.find((x) => x.startsWith('--self-heal'));
    const acts = [];
    if (p) acts.push({ do: 'argo', app: a, op: /none|manual/.test(p) ? 'off' : 'on' });
    if (heal) acts.push({ do: 'argo', app: a, op: heal.endsWith('false') ? 'selfheal-off' : 'selfheal-on' });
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
export { flagOf, has, GRACE };
