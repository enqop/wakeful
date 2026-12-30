// One card for each thing on the board: what it is, what it leans on, how it
// usually fails, and how to look at it. Click a station to read its card.

export const PARTS = {
  users: {
    name: 'Visitors',
    is: 'About 300 people a second. Nine in ten look at an event, one in ten buys a ticket. A request is **good** if it succeeds within one second.',
    leans: 'Everything to their right.',
    fails: ['They press reload. When a page is slow, some people become two people.'],
    look: ['slo', 'curl https://www.nightjar.example/'],
  },
  edge: {
    name: 'The edge',
    is: 'Where a visitor meets Nightjar: a DNS name, a TLS certificate and a CDN that serves images and can turn people away before they cost anything.',
    leans: 'A DNS record, and a certificate that renews every 60 days by itself, until it does not.',
    fails: [
      'An expired certificate: every browser refuses, and your servers see no traffic and no errors.',
      'A changed DNS record that half the internet has not heard about yet.',
    ],
    look: ['dig www.nightjar.example', 'openssl s_client -connect www.nightjar.example:443', 'edgectl shed 0'],
  },
  lb: {
    name: 'Load balancer',
    is: 'Takes each request and hands it to one of the web pods. It checks each pod every ten seconds and stops using the ones that do not answer.',
    leans: 'Health checks. It only knows what they tell it.',
    fails: [
      'For up to 30 seconds it keeps sending people to a machine that has just died.',
      'If every pod fails its check at once, there is nowhere left to send anyone.',
    ],
    look: ['aws elbv2 describe-target-health', 'kubectl get endpointslices'],
  },
  gw: {
    name: 'The gateway',
    is: 'A reverse proxy inside the cluster: NGINX or Traefik. It reads each request, finds the rule that fits it, picks a pod and passes it on. The rules come from an HTTPRoute, whichever of the two is running.',
    leans: 'The list of ready pods, which it hears about a moment late, and defaults that somebody else chose.',
    fails: [
      'Its answers are about the path, not about your code. 502: the pod did not answer properly. 503: there is no pod to ask. 504: the pod took too long.',
      'A retry hides a broken pod so well that nobody fixes it.',
      'A timeout longer than a visitor’s patience, which is most defaults.',
    ],
    look: ['kubectl logs deploy/gateway', 'kubectl describe httproute www', 'cat gateway/values.yaml'],
  },
  web: {
    name: 'web',
    is: 'Builds the pages. It knows nothing itself: it asks catalog about events and checkout about orders.',
    leans: 'catalog for every page, checkout for every purchase.',
    fails: [
      'Its workers all wait for a slow neighbour, and there is nobody left to serve a simple page. CPU looks idle.',
      'Its retries turn one problem into three times the traffic.',
    ],
    look: ['kubectl logs deploy/web', 'query service:workers_busy:1m', 'kubectl describe deploy web'],
  },
  catalog: {
    name: 'catalog',
    is: 'Knows every event. It answers 92% of questions from Redis and asks the database for the rest.',
    leans: 'Redis for speed, the database for the truth.',
    fails: [
      'The cache empties and the full load lands on the database.',
      'A release that asks forty small questions instead of one. The cache hides it from everyone but the database.',
    ],
    look: ['kubectl logs deploy/catalog', 'helm get values catalog', 'trace browse --slow'],
  },
  checkout: {
    name: 'checkout',
    is: 'Sells the ticket: writes the order, charges the card, marks it as paid, and leaves a message for the email worker.',
    leans: 'The database, and a payment company you do not control.',
    fails: [
      'Payments get slow and hold on to every worker.',
      'It fails when catalog has used up the database. The victim is not the culprit.',
    ],
    look: ['kubectl logs deploy/checkout', 'trace buy', 'kubectl describe deploy checkout'],
  },
  worker: {
    name: 'worker',
    is: 'Takes messages from the queue and emails the tickets. No visitor ever waits for it.',
    leans: 'The queue and the database.',
    fails: [
      'One broken message crashes it, goes back to the queue, and crashes it again.',
      'It falls behind, and not one of your page graphs shows it.',
    ],
    look: ['kubectl logs deploy/worker', 'queue'],
  },
  redis: {
    name: 'Redis',
    is: 'A cache in memory. It holds copies of the event pages people have asked for in the last five minutes.',
    leans: 'Nothing. Everything leans on it.',
    fails: [
      'It empties, by accident or by a well-meant `flushall`. The site was sized for a full cache.',
      'The hit rate slips from 98% to 96% and the database gets twice the work.',
    ],
    look: ['redis-cli info'],
  },
  db: {
    name: 'The database',
    is: 'PostgreSQL on RDS. The one place where an order really exists. Two CPU cores, and room for 200 connections.',
    leans: 'A security group that lets the cluster in, a disk with free space, and everyone’s good manners.',
    fails: [
      'Too many queries: they queue, callers give up, and the work is thrown away.',
      'Too many connections: pods times pool size passes the limit.',
      'A lock: CPU falls to zero while everybody waits.',
    ],
    look: [
      'psql "select * from pg_stat_activity"',
      'psql "select * from pg_stat_statements"',
      'aws rds describe-db-instances',
    ],
  },
  pay: {
    name: 'The payment company',
    is: 'Somebody else’s computer. Every purchase waits for it, about 180 ms on a good day.',
    leans: 'You cannot know. Assume it will be slow, and that it will count your retries.',
    fails: [
      'Slow is worse than down: down gives your workers back.',
      'A rate limit, which you usually meet during someone else’s outage.',
    ],
    look: ['curl https://api.payments.example/', 'flagctl set payLater on'],
  },
  queue: {
    name: 'The queue',
    is: 'A list of emails to send. It lets a purchase finish without waiting for an email.',
    leans: 'A worker that keeps up.',
    fails: [
      'It grows quietly. The number to watch is the **age** of the oldest message, not how many there are.',
      'Without a limit on attempts, a bad message is retried for ever.',
    ],
    look: ['queue', 'aws sqs receive-message'],
  },
  git: {
    name: 'Git',
    is: 'The written version of how production should be: images, sizes, limits, and the AWS settings.',
    leans: 'People telling the truth in it.',
    fails: ['A one-line change with a large effect. Most outages start here, so it is the first place to look.'],
    look: ['git log', 'git show HEAD'],
  },
  argo: {
    name: 'Argo CD',
    is: 'Compares the cluster with git and makes the cluster match, within seconds of a push. With self-heal it also undoes changes made by hand.',
    leans: 'Helm to turn values into Kubernetes objects, and git being right.',
    fails: [
      'It puts back what you just fixed with kubectl.',
      'Two owners: it and the autoscaler correct the same number for ever.',
    ],
    look: ['argocd app list', 'argocd app diff web', 'argocd app set web --sync-policy none'],
  },
  terraform: {
    name: 'Terraform',
    is: 'The same idea for AWS: machines, database size, firewall rules, DNS. It acts only when someone runs it.',
    leans: 'Files that match the world. Changes made in the console are differences, and it removes differences.',
    fails: ['It undoes last month’s emergency fix, as part of somebody’s unrelated change.'],
    look: ['terraform plan', 'aws cloudtrail lookup-events'],
  },
};
