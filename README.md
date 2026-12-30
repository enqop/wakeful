<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/home-dark.png">
  <img alt="OutageMedic: a control-room wall showing visitors flowing through an edge, a load balancer, web, catalog, checkout, a cache, a database and a queue, with red buttons to break things" src="docs/img/home-light.png">
</picture>

# OutageMedic

Learn how real systems work, from "what is a server?" to being on call, on a production system you are allowed to break.

Nightjar sells concert tickets. It has four services on Kubernetes, a database, a cache, a queue and a payment company it depends on, with Git, Argo CD and Terraform behind it. All of it runs in one browser tab, one second at a time. Nothing is scripted. Fill a queue and it overflows. Add retries and they pile up. Break one thing and watch it reach the others.

```sh
git clone https://github.com/enqop/outagemedic
cd outagemedic
npm install
npm start            # Node 22 or newer. No account, no key, no cloud.
```

## Start from zero

![The lesson about Kubernetes: a short explanation, three computers with running copies, and buttons to crash one](docs/img/lesson.png)

You need no experience. One path leads through 30 short lessons in 11 stages. Every lesson starts with a problem somebody really has, and only then names the tool that solves it.

| | | |
|---|---|---|
| 1 | **One computer** | What a website is. Linux, DNS, HTTP, databases |
| 2 | **Containers** | Packing a program so that it runs the same everywhere. Docker |
| 3 | **Many copies** | Running ten of them without losing sleep over any. Load balancing, Kubernetes |
| 4 | **Many parts** | Programs that need each other. Services, caches, queues |
| 5 | **The cloud** | Renting computers and describing them in files. AWS, Terraform |
| 6 | **Change** | Most outages begin with an improvement. Git, CI/CD, Helm, Argo CD |
| 7 | **Seeing** | Knowing what goes on inside. Prometheus, percentiles, logs, SLOs |
| 8 | **On call** | It is broken and your phone rings. The first one is guided |
| 9 | **The front door** | NGINX, Traefik and the Kubernetes Gateway API |
| 10 | **Overload** | Failures that feed themselves, and how to break the circle |
| 11 | **On your own** | Hard incidents, a real cluster, your own code |

Already know a stage? Take its check and skip the lessons. A word you do not know has a thin line under it: press it. And **The map** in the menu shows how the 21 parts hang together, with four ways to walk through it.

## Real files, and what happens when you change them

![A Terraform file on the left, the system it builds on the right, and buttons that try to rob it](docs/img/file.png)

A Dockerfile, a Kubernetes manifest, an NGINX configuration, a Terraform file, a pipeline, an alarm rule. You meet each in two or three versions: the shortest one that works, and then the one you could defend in production, with every added line marked. Press a line and it tells you what it is for. Change a value and the picture next to it reacts. Then break it on purpose, and find a mistake that somebody else left in one.

They are not samples made up for a course. [`shop/`](shop) is a small ticket shop that runs, and the lessons quote its files. A test compares them. Each lesson ends with the commands for your own computer, and [its README](shop/README.md) leads from `npm start` to a cluster of your own, without an account or a bill.

## Say what will happen. Then run it.

![A curve is drawn by hand on chart paper, predicting that sales recover. Then the experiment runs, and they do not.](docs/img/predict.gif)

Between the lessons there are 35 experiments. Each asks you to commit first: draw the curve, pick an answer, give a number, and say how sure you are. Then it runs, and you see how far off you were. Turn the knobs and run it again.

The logbook remembers what you predicted and how sure you were, keeps what you explained in your own words, shows you whether you know what you know, and brings questions back just as they start to fade.

## Then your phone goes off

![An incident: alarms, the live board with checkout in red, a terminal with kubectl and git output, and charts](docs/img/incident.png)

Fifteen incidents, from a certificate nobody renewed to an outage that keeps itself alive. You get a terminal that speaks `kubectl`, `git`, `argocd`, `terraform`, `aws`, `psql` and more. There is no list of right commands. Whatever you do, the system responds to it.

Afterwards the whole incident is replayed without each of your moves, one at a time. So the look back does not say what the textbook would have done. It says that deleting that one pod saved 37 seconds of outage, and that the restart you were so sure about made no difference.

## NGINX, Traefik, Gateway API: which one do you need?

![The front door: an HTTPRoute is read by a controller, which configures NGINX, which carries the visitors to web](docs/img/front-door.png)

They are often compared as if you had to choose one of three. NGINX and Traefik are programs that handle requests. Gateway API is a way of writing down what you want from such a program. The front door page lets you say one thing and read it in all four languages, stop the controller and see who notices, and guess what each program does when a pod dies in the middle of an answer. Every configuration on it was accepted by the real thing, and every number was measured on the real thing.

## In your terminal

This part needs only Node, without `npm install`.

```sh
node bin/outagemedic.mjs list              # the path, and where you are on it
node bin/outagemedic.mjs learn docker      # a lesson, as plain text
node bin/outagemedic.mjs page              # get paged, with a running clock
node bin/outagemedic.mjs try three-tries   # an experiment
node bin/outagemedic.mjs log               # were you right when you were sure?
node bin/outagemedic.mjs sim my.json       # any scenario you can think of
node bin/outagemedic.mjs lab retries       # the same idea with real processes and sockets
```

If an incident is open in the browser, `outagemedic look` shows the same one. `npm link` gives you `outagemedic` without the rest.

## With Claude Code

Open the repository in [Claude Code](https://code.claude.com/docs) and you have somebody to practise with.

| | |
|---|---|
| `/page-me` | runs an incident with you, and plays the rest of the company |
| `/mentor` | reads your logbook, picks up where you are, and works on what you were surest about, and wrong |
| `/explain-back` | you teach it; it builds the case where your explanation breaks |
| `/postmortem` | reviews your write-up the way a careful senior would |
| `/in-my-code` | looks for the same failures in a repository of your own |
| `/forge-incident` | builds a new incident with you, and proves that it is fair |

It does not hold the answer key. While an incident is running, [a hook](.claude/hooks/sealed.mjs) keeps the file with the answers closed, for it as much as for you. It has the same terminal, the same evidence, and it can be wrong. When it wants to know what would happen, it runs the simulator. The instructions are short, on purpose: they say what matters and give it good tools, and leave the rest to its judgement.

None of it is needed. Everything else works without an AI and without a network.

## Why it works like this

- **The problem before the tool.** Every tool in this field is an answer. Without the question it is only a list of commands.
- **Predicting first.** In physics lectures, students who watched a demonstration understood it hardly better than those who never saw it. Those who first had to predict the outcome did clearly better ([Crouch et al., 2004](https://doi.org/10.1119/1.1707018)).
- **An AI that does not just answer.** Among almost a thousand students, a plain chatbot raised practice scores by 48% and lowered exam scores by 17% once it was taken away. A version that gave hints instead of answers largely avoided the harm ([Bastani et al., 2025](https://knowledge.wharton.upenn.edu/article/without-guardrails-generative-ai-can-harm-education/)).
- **Failures that feed themselves.** Large outages often go on long after their trigger is gone ([Metastable Failures in the Wild](https://www.usenix.org/publications/loginonline/metastable-failures-wild)). You cannot see that in a command reference, and it is dangerous to try in production.

[How honest is the simulator?](docs/how-honest.md) lists what was checked against real programs, and what is left out.

## What it is not

It will not teach your fingers a real cluster. For that, use a real one: [iximiuz Labs](https://labs.iximiuz.com), [Killercoda](https://killercoda.com) and [KodeKloud](https://kodekloud.com) give you machines in the browser, and [SadServers](https://sadservers.com) gives you broken ones. OutageMedic is for what those cannot show you in an afternoon: how a whole system behaves, over minutes, when several things that were each reasonable meet.

## Taking part

The best contributions are a sentence that lost you, an incident that happened to you, and an experiment that proves the simulator wrong. [CONTRIBUTING.md](CONTRIBUTING.md) explains how. The simulator, the lessons and the command line have no dependencies, the site is built with React and [Enqop UI](https://github.com/enqop/ui), and every claim in every lesson is checked by `npm test`.

[MIT licence](LICENSE). The fonts, Special Gothic and Commit Mono, are under the SIL Open Font License.
