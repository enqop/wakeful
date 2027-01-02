// What a setting may be, whoever changes it: `edit`, `kubectl set` or `kubectl scale`.
// The words are the ones that Kubernetes uses.

import { APPS, DB_CLASSES, defaultInfra, defaultValues, LABEL } from '../engine/index.js';

const whole = (min, max, more) => ({ type: 'whole', min, max, ...more });
const yesNo = { type: 'yes or no' };
const one = (...of) => ({ type: 'one of', of });
const cpu = (min) => ({ type: 'cpu', min, max: 64000 });
const memory = { type: 'memory', min: 1, max: 1048576 };

const APP = {
  __proto__: null,
  image: { type: 'tag' },
  replicas: whole(0, 60),
  cpuRequest: cpu(1),
  cpuLimit: cpu(0), // 0 is no limit
  memRequest: memory,
  memLimit: memory,
  workers: whole(1, 10000),
  queueMax: whole(0, 1e6),
  pool: whole(0, 1000),
  timeout: whole(1, 600000),
  retries: whole(0, 20),
  backoff: yesNo,
  retryBudget: whole(0, 1000),
  breaker: yesNo,
  readiness: one('none', 'self', 'deep'),
  liveness: one('none', 'self', 'shared', 'deep'),
  startup: whole(0, 3600),
  hpaMin: whole(0, 60),
  hpaMax: whole(0, 60),
  hpaTarget: whole(1, 1000),
  canary: yesNo,
  spread: yesNo,
  logLevel: one('debug', 'info', 'warn', 'error'),
  preStop: whole(0, 600),
  grpc: yesNo,
  pinReplicas: yesNo,
};
const INFRA = {
  __proto__: null,
  db_instance_class: one(...Object.keys(DB_CLASSES)),
  db_max_connections: whole(10, 10000),
  db_allow_from_nodes: yesNo,
  node_count: whole(1, 10),
  node_max: whole(1, 10),
  node_autoscaling: yesNo,
  queue_max_receive_count: whole(0, 1000),
  dns_ttl: whole(0, 604800),
};
export const LIMITS = { apps: APP, infra: INFRA };

/** Where Kubernetes would say that the mistake is. */
const field = (key) =>
  ({
    replicas: 'spec.replicas',
    image: 'spec.template.spec.containers[0].image',
    cpuLimit: 'spec.template.spec.containers[0].resources.limits[cpu]',
    memLimit: 'spec.template.spec.containers[0].resources.limits[memory]',
    cpuRequest: 'spec.template.spec.containers[0].resources.requests[cpu]',
    memRequest: 'spec.template.spec.containers[0].resources.requests[memory]',
  })[key] ||
  LABEL[key] ||
  key;

const NUMBER = /^[+-]?\d+(\.\d+)?$/;
const MiB = { Ki: 1 / 1024, Mi: 1, Gi: 1024, k: 1e3 / 1048576, M: 1e6 / 1048576, G: 1e9 / 1048576 };
/** The number behind "500m" or "1Gi", in millicores or MiB. `cores` says that a bare 2 means two CPUs. */
function quantity(type, raw, cores) {
  const [, n, unit] = raw.match(/^([+-]?\d+(?:\.\d+)?)([A-Za-z]*)$/) || [];
  if (n === undefined) return Number.NaN;
  if (type === 'cpu') return unit === 'm' ? +n : unit ? Number.NaN : +n * (cores ? 1000 : 1);
  if (!unit) return cores ? +n / 1048576 : +n;
  return MiB[unit] ? Math.round(+n * MiB[unit]) : Number.NaN;
}

/**
 * Turns what was typed into the value of a setting, or throws what is wrong with it.
 * @param key a key of `LIMITS[kind]`
 * @param o { kind: 'apps' | 'infra', cores: numbers without a unit are whole CPUs and bytes, as in kubectl }
 */
export function setting(key, raw, { kind = 'apps', cores = false } = {}) {
  const L = LIMITS[kind][key];
  const text = String(raw).trim();
  const bad = (why, shown = text) => new Error(`${field(key)}: Invalid value: ${shown || '""'}: ${why}`);
  const quoted = JSON.stringify(text);
  if (L.type === 'yes or no') {
    if (!/^(true|false)$/.test(text)) throw bad('must be true or false', quoted);
    return text === 'true';
  }
  if (L.type === 'one of') {
    if (!L.of.includes(text)) throw bad(`must be one of ${L.of.join(', ')}`, quoted);
    return text;
  }
  if (L.type === 'tag') {
    if (!/^[\w][\w.-]{0,127}$/.test(text)) throw bad('is not a tag, for example 7.1.0', quoted);
    return text;
  }
  if (L.type === 'whole') {
    // Older notes write 5s or 70%, and that is clear enough.
    const n = Number(text.replace(/(?<=\d)(s|ms|%)$/, ''));
    if (!NUMBER.test(text.replace(/(?<=\d)(s|ms|%)$/, ''))) throw bad('must be a whole number', quoted);
    if (n < L.min) throw bad(`must be greater than or equal to ${L.min}`);
    if (n > L.max) throw bad(`must be less than or equal to ${L.max}${L.max === 60 ? ' in this simulation' : ''}`);
    if (!Number.isInteger(n)) throw bad('must be a whole number');
    return n;
  }
  if (L.type === 'cpu' && !cores && /^[1-9](\.\d+)?$/.test(text))
    throw bad(`these are thousandths of a CPU. Write ${text * 1000}m for ${text}`);
  const n = quantity(L.type, text, cores);
  if (Number.isNaN(n))
    throw bad(`must be ${L.type === 'cpu' ? 'CPU, for example 500m' : 'memory, for example 512Mi'}`, quoted);
  if (n < 0) throw bad('must be greater than or equal to 0', quoted);
  if (n < L.min)
    throw bad(L.type === 'memory' && cores ? 'that is only some bytes. Write 512Mi' : 'must be greater than 0', quoted);
  if (n > L.max) throw bad(`must be less than or equal to ${L.max}${L.type === 'cpu' ? 'm' : 'Mi'}`, quoted);
  return n;
}

/** Kubernetes refuses a pod that asks for more than it may use. */
export function fits(spec) {
  for (const [name, ask, may, unit] of [
    ['cpu', 'cpuRequest', 'cpuLimit', 'm'],
    ['memory', 'memRequest', 'memLimit', 'Mi'],
  ])
    if (spec[may] && spec[ask] > spec[may])
      throw new Error(
        `${field(ask)}: Invalid value: "${spec[ask]}${unit}": must be less than or equal to ${name} limit of ${spec[may]}${unit}`,
      );
}

/** For the test: every setting there is has a line in the table. */
export const missing = () => [
  ...Object.keys(defaultValues()[APPS[0]]).filter((k) => !APP[k]),
  ...Object.keys(defaultInfra()).filter((k) => !INFRA[k]),
];
