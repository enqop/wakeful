# How honest is the simulator?

You are asked to change your mind because of what it shows. So it is fair to ask how far to trust it.

## What it is

One simulated second at a time, it moves requests through queues, workers, connection pools, timeouts, retries, a cache and a database, on pods that are placed on machines, by controllers that take as long as the real ones take by default. There is no line in it that says "now the site goes down". Outages are what comes out when more goes in than fits.

It is a model. A model is a list of things somebody decided to leave out, so here is the list, after what was checked.

## What was checked against real programs

Real processes on one machine, and the same situation in the simulator. The measurements are in [`labs/measured.json`](../labs/measured.json) and [`labs/front-door/measured.json`](../labs/front-door/measured.json), and `npm test` fails if the simulator drifts away from them. You can measure again yourself: [`labs/`](../labs).

| | Real | Wakeful |
|---|---|---|
| Waiting for a free worker, server 70% busy | 1.4 ms | 1.2 ms |
| The same at 88% | 5.6 ms | 6.6 ms |
| The same at 95% | 22 ms | 21 ms |
| Payments are slow for a while, five tries, no retry budget: sales two seconds after they are healthy again | 0% | 0% |
| The same with a retry budget of 10% | 100% | 100% |
| CPU limit at about twice the average use: how much longer the slowest 1% take | 10.7 times | 2.8 times |
| One of four pods crashed, behind NGINX: failed requests | 0% | 0% |
| The same behind Traefik, before Kubernetes notices | 25% | 25% |
| One of four answers 500 at once, NGINX with `least_conn`: visitors who get it | 78% | 76% |
| The same with Traefik choosing the better of two | 47% | 50% |
| One machine goes silent, default timeouts: visitors who never get an answer | 25% | 25% |

The configuration on the front door page, in all four languages and 92 versions, was given to the real NGINX, the real Traefik and a real Kubernetes API, and all of it was accepted.

The CPU row is the least exact, and it is worth knowing why. How much a limit hurts depends on how bunched the work is. The lab sends ten requests at the same instant; the simulator assumes milder bunching. The direction is right and the size is not a prediction for your service.

## What is taken from documentation, not measured

How long things take in Kubernetes, Argo CD, Prometheus and AWS: when a dead machine is noticed, how long its pods stay, how often probes and the autoscaler run, how long a database is away during a resize. Defaults differ between versions and clouds. Look yours up; that is often the most useful hour you can spend.

## What is left out

- **Individual requests.** The simulator works with rates and distributions for each second. A real system has a story for every request.
- **Averages within a service.** Pods of one service share its load evenly, except behind the gateway, where a sick pod is followed on its own.
- **Long alert windows.** The usual rule for a fast-burning budget looks at one hour and five minutes. An incident here lasts minutes, so the simulator looks at five minutes and one. The files in [`shop/monitoring`](../shop/monitoring) have the real windows.
- **The network, mostly.** Packets are not lost, bandwidth is not limited, zones are not further away from each other.
- **Your code.** Garbage collection, slow start of a warm cache inside a process, thread pools within thread pools.
- **Databases in depth.** Queries cost time and connections. There are no plans, no indexes, no replicas, no vacuum.
- **Security, cost and people.** Three of the biggest parts of the job.
- **Events that are ours.** `SelfHeal` in the events is not a real one. The real Argo CD shows this in its own page. And a canary inside a plain Deployment stands for a tool such as Argo Rollouts.
- **Commands.** The terminal knows the commands you need for these systems and prints what they print. It is not a shell, and it does not know every flag.

## What to do with that

Trust it for shapes: what grows faster than you expect, what keeps going after its cause is gone, what hides behind an average. Do not take its numbers to work. Measure there, and if what you find contradicts something here, [open an issue](../CONTRIBUTING.md). That is the best kind.
