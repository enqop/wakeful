// The words of the "front door" page. Its pictures are drawn in src/ui/pages/door.tsx,
// its configuration comes from dialects.js, and its numbers from
// labs/front-door, where the real programs were measured.

import { PROXIES } from '../engine/door.js';

/** Things you might want from a front door, and what each changes in the settings. */
export const INTENTS = {
  path: { say: 'Send /artists to another service', spec: { 'route.artists': 'PathPrefix /artists -> artists' } },
  split: { say: 'Give the new version 10% of visitors', spec: { weight: 10 } },
  testers: {
    say: 'Let our own testers see it first',
    spec: { 'route.testers': 'PathPrefix / x-tester=yes -> web-next' },
  },
  least: { say: 'Prefer the pod that is least busy', spec: { lb: 'least' } },
  timeout: { say: 'Give up after 2 seconds', spec: { timeout: 2 } },
  retry: { say: 'If one pod fails, ask another', spec: { on5xx: true, tries: 2 } },
};
export const specFor = (picked, engine = 'nginx') =>
  Object.assign(
    { next: 'web-next', weight: 0, 'route.site': 'PathPrefix /', ...PROXIES[engine] },
    ...picked.map((k) => INTENTS[k].spec),
  );

/** What you can write, and who can carry it out. The page draws the piece in between. */
export const WRITTEN = {
  gateway: { name: 'HTTPRoute', sub: 'Gateway API' },
  ingress: { name: 'Ingress', sub: 'the older way' },
  nginx: { name: 'nginx.conf', sub: 'a file' },
  traefik: { name: 'Traefik rules', sub: 'a file, labels' },
};
export const ENGINES = { nginx: { name: 'NGINX' }, traefik: { name: 'Traefik' }, aws: { name: 'AWS load balancer' } };
/** [who reads it, is that a separate program?, what it is like]. A missing pair cannot be done. */
export const PAIRS = {
  'gateway+nginx': [
    'NGINX Gateway Fabric',
    true,
    'A controller watches the Kubernetes API, writes an NGINX configuration from what it finds, and has NGINX load it. If the controller stops, NGINX carries on with the last one.',
  ],
  'gateway+traefik': [
    'Traefik itself',
    false,
    'Traefik watches the Kubernetes API from inside the proxy. One program to run, and no reload: it changes its mind between two requests.',
  ],
  'gateway+aws': [
    'AWS Load Balancer Controller',
    true,
    'The controller calls the AWS API. The proxy that does the work is not in your cluster at all, so you cannot read its configuration, and you do not have to run it.',
  ],
  'ingress+nginx': [
    'ingress-nginx, retired',
    true,
    'For ten years the usual way in. The community version was retired in March 2026 and gets no more security fixes. F5 has an Ingress controller of its own, with different annotations.',
  ],
  'ingress+traefik': [
    'Traefik itself',
    false,
    'Works, and Traefik even understands many of the old ingress-nginx annotations. A good first step if you cannot rewrite everything at once.',
  ],
  'ingress+aws': [
    'AWS Load Balancer Controller',
    true,
    'Works, with AWS’s own set of annotations. They mean nothing to any other controller.',
  ],
  'nginx+nginx': [
    null,
    false,
    'No Kubernetes needed. NGINX reads its file when it starts, and again when you run `nginx -s reload`. It finishes the requests it has under way and starts new workers for the rest.',
  ],
  'traefik+traefik': [
    null,
    false,
    'No Kubernetes needed. Traefik watches the file, or the labels on your Docker containers, and follows changes by itself.',
  ],
};
export const IMPOSSIBLE = (what, engine) =>
  ({
    nginx: `nginx.conf is NGINX’s own language. ${ENGINES[engine].name} cannot read a word of it.`,
    traefik: `These rules are Traefik’s own language. ${ENGINES[engine].name} cannot read a word of them.`,
  })[what] + ' Change the proxy and you rewrite the rules. That is the problem Gateway API was made for.';

/** Accidents, each one done to the real programs. `test/door.test.mjs` compares these numbers with measured.json. */
export const ACCIDENTS = [
  {
    id: 'down',
    say: 'One pod of four has crashed. Its machine refuses the connection.',
    of: 'visitors get an error',
    better: 'nginx',
    rows: [
      ['NGINX', 0, ['down', 'NGINX, GET']],
      ['Traefik', 0.25, ['down', 'Traefik, GET', 'Traefik, POST']],
      ['Traefik with retry', 0, ['down', 'Traefik with retry, GET']],
    ],
    why: 'NGINX asks the next pod when one refuses, without being told to. Traefik does the same once you add its `retry` middleware.',
    learn: 'quiet-rescue',
  },
  {
    id: 'reset',
    say: 'One pod takes the request, and then dies without answering.',
    of: 'visitors get an error',
    better: 'nginx',
    rows: [
      ['NGINX', 0, ['reset', 'NGINX, GET']],
      ['Traefik', 0.25, ['reset', 'Traefik, GET']],
      ['Traefik with retry', 0.25, ['reset', 'Traefik with retry, GET']],
    ],
    why: 'Traefik’s retry covers connections that could not be made. Here the connection was fine. NGINX tries again if the request was a GET. For a POST neither does, and they are right: the order may already exist.',
    learn: 'three-tries',
  },
  {
    id: 'silent',
    say: 'The machine under one pod loses power. Nobody answers at all.',
    of: 'visitors wait until they give up',
    better: 'same',
    rows: [
      ['NGINX', 0.25, ['silent', 'NGINX, GET']],
      ['Traefik', 0.25, ['silent', 'Traefik, GET']],
    ],
    why: 'Both wait far longer than a person does: 60 seconds and 30 seconds, just to connect. NGINX would try another pod, if anyone were still there to see it. Set the time to connect to one second.',
    learn: 'sixty-seconds',
  },
  {
    id: 'slow',
    say: 'One pod takes 0.9 seconds instead of 0.04. Both are told to prefer the least busy pod.',
    of: 'visitors get the slow pod',
    better: 'same',
    rows: [
      ['NGINX, least_conn', 0.02, ['slow', 'NGINX, least_conn']],
      ['Traefik, p2c', 0.024, ['slow', 'Traefik, p2c']],
      ['Either one, in turn', 0.25, ['slow', 'NGINX, in turn']],
    ],
    why: 'A slow pod is always busy, so both leave it alone. NGINX compares all pods. Traefik compares two picked at random, which is nearly as good and much cheaper with thousands of pods.',
    learn: 'fastest-is-broken',
  },
  {
    id: 'fast',
    say: 'One pod answers everything with an error, in a millisecond. Both still prefer the least busy pod.',
    of: 'visitors get an error',
    better: 'traefik',
    rows: [
      ['NGINX, least_conn', 0.777, ['fast', 'NGINX, least_conn']],
      ['Traefik, p2c', 0.465, ['fast', 'Traefik, p2c']],
      ['Either one, in turn', 0.25, ['fast', 'NGINX, in turn']],
      ['NGINX, a 500 counts as a failure', 0, ['fast', 'NGINX, a 500 also means "try another"']],
    ],
    why: 'The broken pod is never busy, so it wins every comparison. Traefik does less harm only because the broken pod is not always among the two it looks at.',
    learn: 'fastest-is-broken',
  },
];

/** For the route tester. */
export const RULES = {
  shop: 'PathPrefix /',
  events: 'PathPrefix /events',
  testers: 'PathPrefix /events x-tester=yes -> web-next',
  vip: 'Exact /events/9 -> vip',
  orders: 'PathPrefix /orders POST -> checkout',
};
export const TRY = [
  ['/events/7'],
  ['/events/7', 'GET', true],
  ['/events/9'],
  ['/eventsale'],
  ['/Events/7'],
  ['/orders', 'POST'],
  ['/orders'],
  ['/'],
];

/**
 * The same HTTPRoute, three programs that carry it out. From their own lists, December 2026:
 * docs.f5.com/nginx-gateway-fabric, traefik/traefik features.go, aws-load-balancer-controller l7gateway.md
 */
export const OBEYS = {
  who: ['NGINX Gateway Fabric', 'Traefik 3.8', 'AWS load balancer'],
  what: [
    ['Weights, such as 90 and 10', true, true, true],
    ['Match on a header', true, true, true],
    ['`timeouts`', false, true, false],
    ['`retry`', false, true, false],
  ],
};
export const WHICH = [
  [
    'One server, a few sites',
    'NGINX and a file. It has not surprised anyone in years, which is what you want from it.',
  ],
  [
    'Containers on one machine, changing often',
    'Traefik with labels. A container brings its own rule, and the rule leaves with it.',
  ],
  [
    'Kubernetes, starting now',
    'Write HTTPRoutes. Then choose the engine for its behaviour, not for its syntax: what it retries, how long it waits, what it shows you. You can change it later and keep the routes.',
  ],
  [
    'Kubernetes on AWS, simple rules',
    'HTTPRoutes and the AWS load balancer. One less thing to run and to be paged for.',
  ],
  [
    'ingress-nginx, today',
    'Plan the move. `ingress2gateway` translates the objects. Replay a week of real paths against the result before you switch, because it is the paths nobody wrote down that break.',
  ],
  ['One service, no rules', 'None of this. A Service of type LoadBalancer is a front door too.'],
];
export const CHAPTER = [
  'one-connection',
  'fifty-two-or-four',
  'quiet-rescue',
  'sixty-seconds',
  'fastest-is-broken',
  'ten-percent-nowhere',
  'clean-deploy',
];
