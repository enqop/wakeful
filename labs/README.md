# Labs

The same ideas as in the simulator, with real processes, real sockets and a real kernel, on your own machine. If you do not believe a simulator, start here.

Each lab asks for a prediction first. `--yes` skips the question, `--json` prints the raw numbers.

| | What it shows | Needs | Takes |
|---|---|---|---|
| `node labs/knee.mjs` | A server at 95% makes people wait some forty times as long as at 50% | Node | 45 s |
| `node labs/retries.mjs` | An outage that goes on after its cause is gone, and the one line that ends it | Node | 20 s |
| `node labs/limits.mjs` | A CPU limit that hurts a half idle program, and a kernel that kills without a word | Docker | 30 s |
| [`labs/front-door`](front-door) | Break the same pod behind the real NGINX, the real Traefik and a real Gateway API controller | Docker | a few minutes |

They only listen on 127.0.0.1, and the containers of `limits.mjs` are removed when it ends.

Read the source as well. Each lab is one short file, and changing a number in it and guessing what happens is the best exercise here.

## The front door

```sh
cd labs/front-door
docker compose up -d --wait           # four small pods, NGINX on 9180, Traefik on 9280
node run.mjs                          # break things behind both, count what visitors get
node run.mjs fast slow                # only some of them

docker compose -f gateway/compose.yml up -d --wait     # a small Kubernetes with Gateway API and Traefik
node gateway.mjs                      # which rule wins, what happens to a weight without a service, …
node check-dialects.mjs               # give the configuration from the site to the real programs

docker compose down && docker compose -f gateway/compose.yml down
```
