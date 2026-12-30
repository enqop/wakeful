// The voice next to the board: what is going on, in one or two sentences.
// Never used during an incident, where working that out is the whole point.

import { ms, pct } from '../shell/format.js';

const n = (x) => Math.round(x).toLocaleString('en');

export function narrate(w, f) {
  const bad = 1 - f.good;
  const failing = bad > 0.01 ? ` ${pct(bad)} of requests are failing.` : ' Visitors do not notice.';
  if (f.edge.cert <= 0)
    return 'The certificate has expired. Every browser refuses to connect, and the servers have nothing to do.';
  if (f.gw) {
    const g = f.gw;
    const name = { nginx: 'NGINX', traefik: 'Traefik' }[g.engine];
    const [most, how] = g.deal.reduce((a, b) => (b[0] > a[0] ? b : a), [0, 'ok']);
    if (g.code === '404')
      return `${pct(g.lost)} of visitors ask for a path that no rule covers. ${name} answers 404 by itself, and no pod ever hears of it.`;
    if (g.code === '500' && g.byPod < 0.001)
      return `A share of the visitors is sent to a Service that does not exist. ${name} answers 500 for ${pct(g.lost)} of them. The pods are fine and know nothing about it.`;
    if (g.code === '500' && how === 'bad' && most > 0.25)
      return `One pod fails at once, so it is never busy, so it looks like the best choice. It gets ${pct(most)} of all visitors.`;
    if (g.code === '503')
      return `Every web pod has been taken off the list. ${name} has nobody to ask, and says so: 503.`;
    if (g.code === '502')
      return `A pod that is still on the list does not answer. ${name} tells ${pct(g.lost)} of visitors 502.${g.engine === 'traefik' ? ' It would try another pod if somebody had asked it to.' : ''}`;
    if (g.code === 'none')
      return `A pod says nothing at all. ${name} waits for it longer than any visitor does, and ${pct(g.lost)} of them leave.`;
    if (g.saved > 0.001)
      return `One pod is broken and nobody notices. ${name} asked it, got no answer and tried another, for ${pct(g.saved)} of visitors.`;
  }
  const dead = w.nodes.filter((x) => x.deadAt !== null);
  const fresh = dead.find((x) => !x.notReady);
  if (fresh) {
    const s = w.t - fresh.deadAt;
    if (s < 30)
      return `The machine in zone ${fresh.az} lost power ${s} s ago, and nobody has noticed.${failing} The load balancer is still sending visitors to pods that no longer exist.`;
    return `The load balancer has given up on the dead pods. Kubernetes has not: it waits 50 seconds for a sign of life before it believes a machine is gone.${failing}`;
  }
  if (!f.db.open)
    return `The firewall drops every packet to the database. Nobody is told "no", so everybody waits.${failing}`;
  if (w.db.lock) return `Every query is waiting for one lock. Database CPU: ${pct(f.db.cpu)}.${failing}`;
  if (f.redis.hit < 0.6 && f.db.q > 20)
    return `The cache is only ${pct(f.redis.hit)} full, so almost every page needs the database. It is asked for ${n(f.pipe['catalog>db'][0])} reads a second and can manage about 100. Callers give up before their answer arrives, so nothing gets cached.${failing}`;
  if (f.pay.down)
    return `The payment company refuses every call. Checkout fails fast, and the rest of the site is fine.${failing}`;
  if (f.pay.ms > 1000)
    return `Payments take ${ms(f.pay.ms)}. Every purchase holds a checkout worker for that long: ${pct(f.app.checkout.busy)} of them are taken.${f.app.checkout.q > 5 ? ` ${n(f.app.checkout.q)} buyers are waiting in line.` : ''}${failing}`;
  const pend = Object.values(f.pend).reduce((a, b) => a + b, 0);
  if (pend)
    return `${pend} pod${pend > 1 ? 's have' : ' has'} nowhere to run. The machines that are left are full.${failing}`;
  if (f.app.web.cpu > 0.97 && bad > 0.02)
    return `${n(f.rps)} visitors a second, and the web pods are out of CPU. The line grows until people are turned away.${failing}`;
  if (f.db.q > 20)
    return `${n(f.db.q)} queries are waiting for the database. Whatever started it, the retries keep it going.${failing}`;
  if (dead.length)
    return `Kubernetes knows the machine in zone ${dead[0].az} is gone and has stopped sending traffic there. It will wait five minutes before starting its pods somewhere else.${failing}`;
  if (f.queue.age > 60)
    return `Emails are ${n(f.queue.age / 60)} minutes late. The site looks perfect, and that is the problem.`;
  if (f.edge.shed)
    return `You are turning away ${n(f.edge.shed)}% of visitors at the door, so that the rest are served.`;
  if (f.rps > 500)
    return `${n(f.rps)} visitors a second. The web pods are at ${pct(f.app.web.cpu)} CPU.${f.app.web.cpu > 0.8 ? ' That is past the comfortable part of the curve.' : ''}${bad > 0.01 ? failing : ''}`;
  if (bad > 0.01) return `Something is wrong.${failing}`;
  return `All quiet. ${n(f.rps)} people a second get their page in about ${ms(f.p50)}.`;
}
