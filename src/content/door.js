// The words of the "front door" page. Its pictures are drawn in src/ui/door.js,
// its configuration comes from dialects.js, and its numbers from
// labs/front-door, where the real programs were measured.

import { PROXIES } from '../engine/door.js';

/** Things you might want from a front door, and what each changes in the settings. */
export const INTENTS = {
  path: { say: 'Send /artists to another service', spec: { 'route.artists': 'PathPrefix /artists -> artists' } },
  split: { say: 'Give the new version 10% of visitors', spec: { weight: 10 } },
  testers: { say: 'Let our own testers see it first', spec: { 'route.testers': 'PathPrefix / x-tester=yes -> web-next' } },
  least: { say: 'Prefer the pod that is least busy', spec: { lb: 'least' } },
  timeout: { say: 'Give up after 2 seconds', spec: { timeout: 2 } },
  retry: { say: 'If one pod fails, ask another', spec: { on5xx: true, tries: 2 } },
};
export const specFor = (picked, engine = 'nginx') => Object.assign({ next: 'web-next', weight: 0, 'route.site': 'PathPrefix /', ...PROXIES[engine] }, ...picked.map((k) => INTENTS[k].spec));
