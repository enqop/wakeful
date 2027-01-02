# Writing a scenario

A scenario is a starting state and a list of things that happen. It is plain JSON, and nothing in it says what the result should be. That is the simulator's job.

```json
{
  "scn": {
    "setup": [{ "do": "config", "apps": { "checkout": { "retries": 4 } } }],
    "events": [
      { "at": 30, "do": "pay", "slow": 10 },
      { "at": 90, "do": "pay", "slow": 1 }
    ]
  },
  "commands": [[120, "kubectl logs deploy/checkout --tail=3"]],
  "secs": 240
}
```

```sh
node bin/wakeful.mjs sim my.json --keys buy,pay.arr --every 20
node bin/wakeful.mjs sim - < my.json
node bin/wakeful.mjs sim knee --set pods=10      # an experiment, with a knob turned (--set again for another one)
node bin/wakeful.mjs sim                   # everything that can happen, everything that can be read
```

`setup` happens before the system settles, so it has "always been like that". `events` happen at a second of your choice. `commands` are typed at that second, exactly as in the terminal. The same scenario always gives the same result, to the last digit.

## The system you start from

300 visitors a second. One in ten buys a ticket.

| | Pods | CPU request / limit | Workers per pod | Calls | Gives up after | Extra tries |
|---|---|---|---|---|---|---|
| `web` | 6 | 500m / 1000m | 32 | catalog, checkout | 2000 ms | 1 |
| `catalog` | 6 | 500m / 1000m | 32 | Redis, database | 1000 ms | 1 |
| `checkout` | 4 | 500m / 1000m | 16 | database, payments, queue | 1500 ms | 2 |
| `worker` | 3 | 250m / 1000m | 8 | queue, database | 5000 ms | 0 |

Three machines in three zones, a database with two cores and room for 200 connections, a cache that answers 92% of what catalog asks, and a payment company that takes 180 ms on a normal day.

## What can happen

### Settings, as if they had always been so

`{ "do": "config", "apps": { "web": { … } }, "infra": { … }, "door": { … } }`, normally in `setup`.

**`apps.<name>`**: `image`, `replicas`, `cpuRequest`, `cpuLimit` (0 is no limit), `memRequest`, `memLimit`, `workers`, `queueMax`, `pool` (database connections per pod), `timeout` (ms), `retries`, `backoff`, `retryBudget` (percent), `breaker`, `readiness` and `liveness` (`none`, `self`, `shared`, `deep`), `startup` (s), `hpaMin`, `hpaMax`, `hpaTarget`, `pinReplicas` (Git also sets `replicas`), `canary`, `spread` (over zones), `preStop` (s), `logLevel` (`info`, `debug`), `grpc`.

**`infra`**: `db_instance_class` (`db.r7g.large`, `.xlarge`, `.2xlarge`), `db_max_connections`, `db_allow_from_nodes`, `node_count`, `node_max`, `node_autoscaling`, `queue_max_receive_count`, `dns_ttl`.

**`door`** puts a gateway in front of web: `engine` (`nginx`, `traefik`), `lb` (`turn`, `least`, `two`), `tries`, `on5xx`, `posts` (repeat a POST too), `eject` (s), `connect`, `timeout` (s), `weight` (percent to `next`), and rules such as `"route.artists": "PathPrefix /artists -> artists"`. Leave a setting out to get that program's default.

### People change things

| | |
|---|---|
| `merge` | `author`, `msg`, and `apps`, `infra` or `door`. Argo CD picks it up a few seconds later. `"apply": true` also runs Terraform. |
| `set` | `app`, `patch`. Straight to the cluster, behind Git's back. |
| `aws` | `key`, `val`, `who`. Straight in the AWS console, behind Terraform's back. |
| `restart`, `undo` | `app` |
| `argo` | `app`, `op`: `off`, `on`, `sync` |
| `flag` | `name`: `coalesce` or `payLater`, `on` |

Releases that behave differently: web `7.1.3` (1% errors) and `7.2.0` (30%), catalog `4.3.0` (forty queries per page), `4.4.0` (leaks memory), `4.5.0` (five times the CPU), checkout `2.9.0` (35% errors) and `2.9.1` (does not start). web `7.1.4` to `7.1.7` behave like the current one. Nobody ever pushed any other tag, so its new pods end in `ImagePullBackOff`.

### The world changes

| | |
|---|---|
| `surge` | `x` times the visitors, `ramp` seconds to get there, `dur` seconds long |
| `users` | `rps`, `checkoutShare`, `retries` (visitors who press reload), `timeout` |
| `pay` | `slow` (times), `down`, `err` (share), `limit` (requests per second, 0 is none) |
| `killNode` | `az` or `i` |
| `loseAz`, `healAz` | `az`: `a`, `b`, `c` |
| `ill` | One pod goes wrong by itself. `app`, `i`, `kind`: `down`, `hang`, `fail`, `slow` (with `slowMs`), `reset`. `"all": true` for every pod. `well` ends it. |
| `heavy` | A report runs in the database: `cores`, `since`, `until` |
| `lock` | A table is locked: `blocks` (apps), `table`, `holder`, `sql`, `until` |
| `poison` | `n` messages that kill whoever reads them |
| `flush` | The cache is emptied |
| `stress` | Something else on machine `i` uses `cpu` |
| `dns` | The address moves. `ttl` |
| `say` | An event in `kubectl get events`: `reason`, `obj`, `msg` |
| `patch` | Any other number, by path: `{ "do": "patch", "path": "db.slow", "val": 2 }`. Useful ones: `db.slow`, `db.downUntil`, `db.diskPct`, `redis.up`, `redis.max`, `cert.expiresAt`, `cert.solverOk`, `coredns.up`, `coredns.ndots` |

## What can be read

`good`, `browse`, `buy` (shares of visitors), `rps`, `user.p50`, `user.p99`. For each of `web`, `catalog`, `checkout`, `worker`, `db`: `.arr`, `.done`, `.fail`, `.p50`, `.p99`, `.util` (CPU), `.busy` (workers), `.q` (waiting). For the apps also `.n` (ready pods), `.pods`, `.mem`, `.thr` (throttled slices). `db.conns`, `db.want`, `redis.hit`, `pay.arr`, `pay.fail`, `queue.depth`, `queue.age`, `restarts`, `pending`, `gw.502`, `gw.504`, `gw.none` (never answered). The full list is `wakeful sim`.

## An incident is a scenario with words

Add these and it can be played by somebody else:

```jsonc
{
  "id": "friday-export",
  "level": 2,
  "minutes": 10,
  "title": "Only shown after the page is taken",
  "page": "What the pager says. Symptoms, never the cause.",
  "brief": "Two sentences of scene.",
  "scn": { "setup": [], "events": [] },
  "where": ["db"],            // one or more of: edge gw web catalog checkout worker redis db pay nodes git
  "cause": ["limit"],         // release config traffic limit expired hardware stuck loop probe one
  "fix": [[60, "git revert {sha:the commit message}"], [62, "git push"]],
  "also": [{ "say": "Another way that works", "cmds": [[60, "…"]] }],
  "wrong": [{ "say": "What most people try first, and why it fails", "cmds": [[60, "…"]] }],
  "hints": ["Where to look.", "What to compare.", "Nearly the answer, still as a question."],
  "what": "What it was.",
  "tell": "The clue that was there all along.",
  "prevent": ["What would have made it impossible, or small."],
  "lesson": "One sentence worth remembering.",
  "next": ["one-in-ten"]      // experiments behind it
}
```

Times in `fix` are seconds after the page. Names that only exist at run time go in braces: `{sha:part of a commit message}`, `{sick:web}`, `{dead:web}` (a pod on a dead machine), `{node:fullest}`. If nothing pages anyone, set `pageAt`. If what suffers is the queue, add `"metric": ["queue.age", "age of the oldest email", "dur"]`.

`node bin/wakeful.mjs check my-incident.json` plays all of it and tells you what is not true.
