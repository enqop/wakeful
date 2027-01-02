// A scenario somebody wrote by hand: what is wrong with it, in a sentence, before it runs.

import { ACTIONS, defaultInfra, defaultValues } from '../engine/index.js';

const APPS = defaultValues();
const APP = (v) => Object.hasOwn(APPS, v) || `one of ${Object.keys(APPS).join(', ')}`;
const NUM = (v) => (Number.isFinite(v) && v >= 0) || 'a number, not below 0';
const TEXT = (v) => (typeof v === 'string' && v !== '') || 'text';
const FLAG = (v) => typeof v === 'boolean' || 'true or false';
const ANY = (v) => v !== undefined || 'given';
const SOME = (v) => (!!v && typeof v === 'object' && !Array.isArray(v)) || 'an object, { … }';
const of =
  (...xs) =>
  (v) =>
    xs.includes(v) || `one of ${xs.join(', ')}`;

// The fields that have to be there end in "!". The others are checked if they are.
const FIELDS = {
  surge: { 'x!': NUM, ramp: NUM, dur: NUM },
  users: { rps: NUM, checkoutShare: NUM, retries: NUM, timeout: NUM },
  pay: { slow: NUM, err: NUM, limit: NUM, down: FLAG },
  killNode: { i: NUM, az: of('a', 'b', 'c') },
  loseAz: { 'az!': of('a', 'b', 'c') },
  ill: { app: APP, i: NUM, 'kind!': of('down', 'hang', 'fail', 'slow', 'reset'), slowMs: NUM },
  well: { app: APP },
  heavy: { 'cores!': NUM, since: NUM, until: NUM },
  lock: { 'blocks!': (v) => (Array.isArray(v) && v.every((x) => APP(x) === true)) || 'a list of apps', until: NUM },
  poison: { n: NUM },
  stress: { i: of(0, 1, 2), 'cpu!': NUM },
  dns: { ttl: NUM },
  shed: { 'pct!': NUM },
  set: { 'app!': APP, 'patch!': SOME },
  resize: { 'app!': APP, 'patch!': SOME },
  restart: { 'app!': APP },
  undo: { 'app!': APP },
  crashPod: { 'app!': APP },
  argo: { 'app!': APP, 'op!': of('off', 'on', 'sync', 'selfheal-off', 'selfheal-on') },
  aws: { 'key!': TEXT, 'val!': ANY },
  flag: { 'name!': TEXT, 'on!': FLAG },
  merge: { 'author!': TEXT, 'msg!': TEXT, apps: SOME, infra: SOME, door: SOME },
  config: { apps: SOME, infra: SOME, door: SOME },
  patch: { 'path!': TEXT, 'val!': ANY },
  say: { 'reason!': TEXT, 'obj!': TEXT, 'msg!': TEXT },
};

/** Settings of an app or of AWS: do they exist, and is the value of the right kind? */
function settings(where, patch, known) {
  return Object.entries(patch).flatMap(([k, v]) => {
    if (!Object.hasOwn(known, k)) return [`${where} has no setting "${k}"`];
    const kind = typeof known[k];
    if (known[k] === null || v === null || typeof v === kind) return [];
    return [`${where}.${k} has to be ${{ number: 'a number', string: 'text', boolean: 'true or false' }[kind]}`];
  });
}

/** Every mistake in a list of things that happen, or an empty list. */
export function mistakes(scn) {
  if (SOME(scn) !== true) return ['A scenario is an object: { "setup": [ … ], "events": [ … ] }'];
  const out = [];
  for (const part of ['setup', 'events']) {
    if (scn[part] === undefined) continue;
    if (!Array.isArray(scn[part])) {
      out.push(`"${part}" is a list: [ … ]`);
      continue;
    }
    scn[part].forEach((a, i) => {
      const at = `${part}, number ${i + 1}`;
      if (SOME(a) !== true) return out.push(`${at}: this is not an object, { "do": … }`);
      if (!ACTIONS.includes(a.do))
        return out.push(`${at}: "${a.do}" is not something that can happen here. One of: ${ACTIONS.join(', ')}`);
      const name = `${at}, "${a.do}"`;
      if (part === 'events' && !Number.isInteger(a.at)) out.push(`${name}: "at" has to be a whole number of seconds`);
      for (const [key, test] of Object.entries(FIELDS[a.do] ?? {})) {
        const k = key.replace('!', '');
        if (a[k] === undefined && k === key) continue;
        const ok = test(a[k]);
        if (ok !== true) out.push(`${name}: "${k}" has to be ${ok}`);
      }
      const apps = a.patch && APP(a.app) === true ? { [a.app]: a.patch } : SOME(a.apps) === true ? a.apps : {};
      for (const [app, patch] of Object.entries(apps))
        if (APP(app) !== true) out.push(`${name}: there is no app "${app}"`);
        else if (SOME(patch) === true) out.push(...settings(app, patch, APPS[app]).map((x) => `${name}: ${x}`));
      if (SOME(a.infra) === true) out.push(...settings('infra', a.infra, defaultInfra()).map((x) => `${name}: ${x}`));
    });
  }
  return out;
}
