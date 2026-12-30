// One request, hop by hop. `ms(w)` is measured in the simulator where the
// simulator models the hop, and typical for the technology where it does not.

import { quantile } from '../engine/math.js';
import { podsOf } from '../engine/index.js';
import { podIp, DB_IP } from '../shell/format.js';

const YOU = '198.51.100.7'; const CDN = '203.0.113.24'; const ALB = '10.0.1.9';
const pod = (w, a, i = 0) => podIp(w, podsOf(w, a).filter((p) => p.ready)[i] || podsOf(w, a)[i] || { id: 1 });
const q = (d) => Math.max(0.3, quantile(d, 0.5));

export const HOPS = [
  {
    id: 'dns', at: 'edge', title: 'Where is it?', tech: 'DNS', ms: () => 2,
    what: 'Your browser has a name and needs a number. It asks a resolver, which has the answer cached for up to the TTL, or asks Route 53.',
    from: () => `${YOU}:51514`, to: () => '1.1.1.1:53', asks: 'www.nightjar.example, type A?',
    breaks: 'An old answer. After a change, some people go to the old address until their copy expires.', cmd: 'dig www.nightjar.example', learn: 'dns-move',
  },
  {
    id: 'tcp', at: 'edge', title: 'Hello? Hello. Hello!', tech: 'TCP', ms: () => 9,
    what: 'Three packets: SYN, SYN-ACK, ACK. One round trip before a single byte of the page. This is why a server near the visitor matters more than a fast server.',
    from: () => `${YOU}:51514`, to: () => `${CDN}:443`, asks: 'SYN',
    breaks: 'Refused comes back at once: nobody listens there. Silence means a firewall or a route ate the packet, and you wait for a timeout.', cmd: 'nc -zv www.nightjar.example 443', learn: 'refused-or-silent',
  },
  {
    id: 'tls', at: 'edge', title: 'Prove it', tech: 'TLS 1.3', ms: () => 10,
    what: 'The CDN shows a certificate signed by somebody your browser trusts, and both sides agree on a key. One more round trip. After this, everything between you is encrypted.',
    from: () => `${YOU}:51514`, to: () => `${CDN}:443`, asks: 'ClientHello, SNI www.nightjar.example',
    breaks: 'An expired certificate. The browser stops here, so your servers never hear about it.', cmd: 'openssl s_client -connect www.nightjar.example:443', dead: (w) => (w.t >= w.cert.expiresAt ? 'certificate has expired' : null), learn: 'which-alarm',
  },
  {
    id: 'cdn', at: 'edge', title: 'Do I have this already?', tech: 'CloudFront', ms: () => 3,
    what: 'Images and scripts are answered right here. An event page is not stored at the edge, so the request goes on, over a connection the CDN keeps open to AWS.',
    from: () => `${YOU}:51514`, to: () => `${CDN}:443`, asks: 'GET /events/1041',
    breaks: 'It is also the best place to say "please wait": a visitor turned away here costs the rest of the system nothing.', cmd: 'edgectl', learn: 'first-move',
  },
  {
    id: 'alb', at: 'lb', title: 'Which pod?', tech: 'Load balancer, Gateway API', ms: () => 1.4,
    what: 'Somebody wrote in Kubernetes where this host should go, and the AWS controller turned that into a load balancer with a list of addresses. It picks one. It ends the encrypted connection and starts a new one, so **the packet has a new sender**. The visitor’s address survives only in a header, `X-Forwarded-For`.',
    from: () => `${ALB}:38122`, to: (w) => (w.gw ? '10.0.1.81:8080, a gateway pod' : `${pod(w, 'web')}:8080`), asks: 'GET /events/1041, X-Forwarded-For: 198.51.100.7',
    breaks: 'Its list of pods is only as fresh as its last health check.', cmd: 'aws elbv2 describe-target-health', learn: 'dead-node',
  },
  {
    id: 'gw', at: 'gw', gate: true, title: 'Read it, then choose', tech: 'NGINX, HTTPRoute', ms: () => 0.4,
    what: 'With a gateway in the cluster the AWS load balancer only delivers to it. The gateway reads the request line and the headers, finds the most specific rule that fits, and picks a pod. It is a **new connection** again, usually one that was already open: a thousand requests need about twenty of them.',
    from: () => '10.0.1.81:55210', to: (w) => `${pod(w, 'web')}:8080`, asks: 'GET /events/1041, matched PathPrefix /',
    breaks: 'No rule: 404. A rule that points nowhere: 500. No pod: 503. A pod that does not answer: 502 or 504. Five different problems, and your application has seen none of them.', cmd: 'kubectl describe httproute www', learn: 'fifty-two-or-four',
  },
  {
    id: 'node', at: 'web', title: 'Into the box', tech: 'Linux: network namespace, cgroup', ms: () => 0.1,
    what: 'The packet reaches a machine. The kernel passes it through a virtual cable into the pod’s own network namespace. A "container" is this: an ordinary Linux process with its own view of the network and files, and a **cgroup** that limits its CPU and memory.',
    from: () => `${ALB}:38122`, to: (w) => `${pod(w, 'web')}:8080`, asks: 'the same bytes, one hop further',
    breaks: 'Too much memory: the kernel kills it. Too much CPU: the kernel stops it until the next tenth of a second.', cmd: 'kubectl exec deploy/web -- cat /sys/fs/cgroup/cpu.max', learn: 'half-busy',
  },
  {
    id: 'web', at: 'web', title: 'A worker picks it up', tech: 'web', ms: (w) => Math.max(1, w.flow.web.own50),
    what: 'A web pod has 32 workers. If one is free, it takes the request now. If not, the request waits in line, and the visitor has no idea why.',
    from: () => `${ALB}:38122`, to: (w) => `${pod(w, 'web')}:8080`, asks: 'GET /events/1041',
    breaks: 'All workers busy waiting for someone else. The CPU is idle and the site is down.', cmd: 'query service:workers_busy:1m', learn: 'slow-or-down',
  },
  {
    id: 'svc', at: 'catalog', title: 'http://catalog', tech: 'CoreDNS, Service, kube-proxy', ms: () => 0.6,
    what: 'Web calls `http://catalog`. CoreDNS answers with an address that **belongs to no machine at all**. On the way out, rules in the kernel swap it for the address of one catalog pod. No proxy process is involved.',
    from: (w) => `${pod(w, 'web')}:41876`, to: (w) => `172.20.71.77:80, rewritten to ${pod(w, 'catalog')}:8080`, asks: 'GET /events/1041',
    breaks: 'CoreDNS overloaded: every call between services fails, with errors that mention everything except DNS.', cmd: 'dig catalog', learn: 'ten-questions',
  },
  {
    id: 'redis', at: 'redis', title: 'Seen it lately?', tech: 'Redis', ms: () => 0.6,
    what: 'Catalog asks Redis first. Nine times in ten the page is there, half a millisecond away, and the journey turns back here.',
    from: (w) => `${pod(w, 'catalog')}:50112`, to: () => '10.0.21.8:6379', asks: 'GET event:1041',
    breaks: 'An empty cache. The site was sized for a full one.', cmd: 'redis-cli info', learn: 'cold-cache',
  },
  {
    id: 'db', at: 'db', title: 'Then ask the truth', tech: 'PostgreSQL on RDS', miss: true, ms: (w) => { const e = w.edges['catalog>db']; return e?.slow > 0.5 ? e.timeout : q(e?.dist || w.flow.db); },
    what: 'One request in twelve is not in the cache. Catalog borrows one of its ten open connections and asks PostgreSQL. A security group has to let the packet through. The answer is stored in Redis for the next visitor.',
    from: (w) => `${pod(w, 'catalog')}:47220`, to: () => `${DB_IP}:5432`, asks: 'SELECT … FROM events WHERE id = 1041',
    breaks: 'Queries wait behind other queries, or for a lock, until catalog gives up.', cmd: 'psql "select * from pg_stat_activity"', dead: (w) => (w.edges['catalog>db']?.f > 0.5 ? w.edges['catalog>db'].why : null), learn: 'bigger-pool',
  },
  {
    id: 'back', at: 'users', title: 'And all the way back', tech: 'HTTP response', ms: () => 0.8,
    what: 'Every step returns the way it came, each one releasing the worker, the connection and the memory it was holding. The visitor sees a page. If any step had been slow, every step before it would have been slow too.',
    from: () => `${CDN}:443`, to: () => `${YOU}:51514`, asks: '200 OK, 14 kB',
    breaks: 'Nothing here. But this is where time adds up, and only this total matters to the visitor.', cmd: 'trace browse', learn: 'slowest-one-percent',
  },
];
