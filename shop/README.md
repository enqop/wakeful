# The shop

A small ticket shop: one program, one database, and every file it takes to run it properly. These are the files from the lessons, finished. Each of them was run against the real tool, and [`measured.json`](measured.json) says what came out.

Work through it from top to bottom. Each step needs one tool more than the step before.

## 1. The program

Needs [Node.js](https://nodejs.org) 20 or newer.

```sh
npm install
npm start                               # then open http://localhost:8080
curl -X POST localhost:8080/buy         # buys a ticket
```

Without a database it counts the seats in memory. Stop it with Ctrl+C, start it again, and look at the number of seats. That is why it needs a database.

`npm test` starts it, buys tickets, and stops it again.

## 2. With a real database

Needs [Docker](https://docs.docker.com/get-started/get-docker/).

```sh
docker compose up -d --build
curl localhost:8080
docker compose exec db psql -U shop -c "select * from shows"
docker compose restart shop             # this time the seats are remembered
docker compose down                     # add -v to throw away the data as well
```

**Try:** before you stop everything, stop only the database with `docker compose stop db`. Nobody can buy, and `/livez` and `/readyz` both still say that all is well. That is on purpose. What would Kubernetes do to all copies at once if they said no?

## 3. On Kubernetes

Needs [kind](https://kind.sigs.k8s.io/docs/user/quick-start/) and [kubectl](https://kubernetes.io/docs/tasks/tools/). kind builds a cluster out of containers, so it costs nothing and is easy to throw away.

```sh
kind create cluster --config k8s/kind.yaml
docker build -t shop:1.0.0 .
kind load docker-image shop:1.0.0 --name shop
kubectl apply -f k8s/practice-db.yaml -f k8s/shop.yaml -f k8s/service.yaml
kubectl get pods -w                     # Ctrl+C when all are Running and 1/1
kubectl port-forward svc/shop 8080:80   # then open http://localhost:8080
```

**Try:** `kubectl delete pod -l app=shop` in a second terminal. Then `kubectl rollout restart deploy/shop`. In which case do visitors notice?

`k8s/safety.yaml` and `k8s/route.yaml` need something more in the cluster: a metrics server, and a Gateway controller. Each file says so in its first line.

`kind delete cluster --name shop` removes everything.

## 4. The same, filled in from a form

Needs [Helm](https://helm.sh/docs/intro/install/).

```sh
helm template shop chart                                        # for trying things out
helm template shop chart -f chart/values-production.yaml        # for production
```

Neither sends anything anywhere. Compare the two: what differs is exactly what is in `values-production.yaml`. [`argocd/shop.yaml`](argocd/shop.yaml) is the order that tells Argo CD to keep a cluster equal to this folder.

## 5. The computers underneath

Needs [Terraform](https://developer.hashicorp.com/terraform/install). No AWS account.

```sh
cd infra/practice && terraform init && terraform apply    # makes a few files on your computer
cd .. && terraform init -backend=false && terraform test  # tests the real thing against a pretend AWS
```

Do not run `terraform apply` in `infra/` itself unless you want an AWS bill. A load balancer, a database with a standby and three machines cost real money every hour.

## 6. Seeing it

```sh
cd monitoring
docker run --rm -v "$PWD:/m:ro" -w /m --entrypoint promtool prom/prometheus test rules alerts.test.yml
```

This plays an outage to the alarm rules and checks which of them ring. **Try:** in `alerts.yml`, change `14.4` to `1` and run it again. Which promise is broken?

## Which file is explained where

| File | Lesson |
|---|---|
| `shop.mjs`, `test/` | What do they say to each other? |
| `db/schema.sql`, `store.mjs` | Where does the shop remember things? |
| `Dockerfile` | What is Docker? |
| `compose.yaml` | What is inside a container? |
| `nginx/nginx.conf` | How do several copies share the work? |
| `k8s/shop.yaml` | What is Kubernetes? and How does Kubernetes know that a copy works? |
| `k8s/route.yaml` | NGINX, Traefik, Gateway API: what is what? |
| `k8s/safety.yaml` | Why does it get slow long before it is full? |
| `infra/` | What is Terraform? |
| `.github/workflows/deliver.yml` | How does a change get from your keyboard to production? |
| `chart/`, `argocd/` | What are Helm and Argo CD? |
| `monitoring/` | What is monitoring? and How good is good enough, and when do you wake somebody? |

`.github/workflows/deliver.yml` does nothing while it lies in this folder. GitHub only runs workflows from the top of a repository. Copy the shop into one of your own and it comes alive.
