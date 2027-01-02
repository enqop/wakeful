// The terminal: commands read the world, and only ever return actions.

import test from 'node:test';
import assert from 'node:assert/strict';
import { start, tick, run, act } from '../src/engine/index.js';
import { exec, trace, complete, COMMANDS } from '../src/shell/index.js';
import { missing } from '../src/shell/limits.js';

const w = start({});
for (let i = 0; i < 30; i++) tick(w);
const x = (line, sh = {}) => exec(w, line, sh);

test('looking changes nothing', () => {
  const before = JSON.stringify(w);
  const pod = w.pods[0].name;
  const node = w.nodes[0].name;
  const sha = w.git.commits[0].sha;
  for (const line of [
    'kubectl get pods -o wide',
    'kubectl get deploy',
    'kubectl get nodes',
    'kubectl get hpa',
    'kubectl get events',
    'kubectl get endpointslices',
    'kubectl get httproutes',
    'kubectl get gateways',
    'kubectl get certificates',
    'kubectl get rs',
    `kubectl describe pod ${pod}`,
    'kubectl describe deploy web',
    `kubectl describe node ${node}`,
    'kubectl describe certificate nightjar-example',
    'kubectl logs deploy/checkout',
    'kubectl logs -l app=web --tail=5',
    `kubectl logs ${pod}`,
    'kubectl top pods',
    'kubectl top nodes',
    'kubectl rollout status deploy/web',
    'kubectl rollout history deploy/web',
    'kubectl exec deploy/web -- cat /etc/resolv.conf',
    'git log',
    'git status',
    `git show ${sha}`,
    'git diff',
    'argocd app list',
    'argocd app get web',
    'argocd app diff web',
    'helm list',
    'helm template web',
    'helm get values web',
    'terraform plan',
    'terraform state list',
    'aws rds describe-db-instances',
    'aws ec2 describe-security-groups',
    'aws cloudtrail lookup-events',
    'aws sqs get-queue-attributes',
    'aws sqs receive-message',
    'aws elbv2 describe-target-health',
    'aws autoscaling describe',
    'aws health describe-events',
    'aws route53 list',
    'aws iam get-role',
    'psql',
    'psql "select * from pg_stat_activity"',
    'psql "select * from pg_locks"',
    'psql "select * from pg_stat_statements"',
    'psql "show max_connections"',
    'redis-cli info',
    'query',
    'query service:error_ratio:5m',
    'query slo:burn_rate:5m',
    'alerts',
    'slo',
    'trace browse',
    'trace buy --slow',
    'queue',
    'dig www.nightjar.example',
    'dig catalog',
    'curl https://www.nightjar.example/',
    'curl https://api.payments.example/',
    'nc -zv db 5432',
    'openssl s_client -connect www.nightjar.example:443',
    `ssh ${node} df -h`,
    `ssh ${node} top`,
    `ssh ${node} dmesg`,
    `ssh ${node} free -m`,
    `ssh ${node} uptime`,
    'cat apps/web/values.yaml',
    'edit infra/main.tfvars',
    'ls',
    'flagctl',
    'edgectl',
    'cmctl',
    'help',
  ]) {
    const r = x(line);
    assert.ok(!r.bad, `${line}: ${r.out}`);
    assert.equal(r.acts.length, 0, line);
    assert.ok(typeof r.out === 'string' && !/undefined|NaN|\[object/.test(r.out), `${line}: ${r.out}`);
  }
  assert.equal(JSON.stringify(w), before);
});

test('mistakes get an answer, not a crash', () => {
  for (const line of [
    'kubectl',
    'kubectl get',
    'kubectl get unicorns',
    'kubectl describe',
    'kubectl logs',
    'kubectl logs nope',
    'kubectl scale deploy/web',
    'kubectl scale deploy/nope --replicas=2',
    'kubectl set image',
    'kubectl delete',
    'kubectl delete pod',
    'kubectl drain',
    'kubectl rollout',
    'kubectl exec',
    'git',
    'git revert',
    'git show zzz',
    'git commit -m "x"',
    'argocd',
    'argocd app',
    'argocd app rollback web',
    'helm rollback web',
    'terraform',
    'aws',
    'aws s3 ls',
    'edit',
    'edit nowhere',
    'edit apps/web/values.yaml nope=1',
    'edit apps/web/values.yaml replicas=many',
    'edit infra/main.tfvars db_instance_class=huge',
    'query up{',
    'query service:nope:5m',
    'ssh',
    'ssh nowhere',
    'flagctl set x',
    'edgectl shed lots',
    'vimtutor',
    'rm -rf /',
    'cat',
    'df -h',
    '|',
    '| grep x',
    'kubectl get pods | jq',
  ]) {
    const r = x(line);
    assert.ok(typeof r.out === 'string' && r.out.length > 0, line);
    assert.equal(r.acts.length, 0, line);
  }
});

test('every documented command is known', () => {
  for (const c of COMMANDS) if (c !== 'clear') assert.ok(!/command not found/.test(x(c).out), c);
});

test('pipes filter', () => {
  assert.equal(x('kubectl get pods | grep web | wc -l').out.trim(), '6');
  assert.equal(x('kubectl get pods | head -3').out.split('\n').length, 3);
});

test('a change through git reaches the cluster', () => {
  const v = start({});
  const sh = {};
  for (const line of ['edit apps/web/values.yaml replicas=8', 'git commit -m "web: 8"', 'git push']) {
    const r = exec(v, line, sh);
    assert.ok(!r.bad, r.out);
    for (const a of r.acts) act(v, a);
  }
  for (let i = 0; i < 40; i++) tick(v);
  assert.equal(v.pods.filter((p) => p.app === 'web' && p.ready).length, 8);
  assert.match(exec(v, 'argocd app get web').out, /Synced/);
});

test('ssh opens a session on the node and exit leaves it', () => {
  const sh = {};
  x(`ssh ${w.nodes[1].name}`, sh);
  assert.equal(sh.host, w.nodes[1].name);
  assert.match(x('df -h', sh).out, /nvme0n1p1/);
  x('exit', sh);
  assert.equal(sh.host, null);
});

test('completion finishes words and lists choices', () => {
  assert.equal(complete(w, 'kub').line, 'kubectl ');
  assert.ok(complete(w, 'kubectl describe pod web').hits.length > 1);
});

test('a trace adds up, in health and in trouble', () => {
  const worlds = [
    w,
    run({ events: [{ at: 5, do: 'pay', slow: 30 }] }, [], 60),
    run({ events: [{ at: 5, do: 'lock', blocks: ['catalog', 'checkout'] }] }, [], 60),
    run({ setup: [{ do: 'patch', path: 'redis.up', val: false }] }, [], 60),
  ];
  for (const v of worlds)
    for (const kind of ['browse', 'buy'])
      for (const slow of [false, true]) {
        const s = trace(v, kind, slow);
        assert.ok(s.length > 5 && s.every((p) => Number.isFinite(p.dur) && p.dur >= 0 && Number.isFinite(p.start)));
        for (const p of s) assert.ok(p.start + p.dur <= s[0].dur + 1e-6 || p.depth === 0, `${kind} ${p.name}`);
      }
});

test('words that every object knows are not kinds, keys or metrics', () => {
  for (const line of ['kubectl get constructor', 'query constructor', 'edit web constructor=1'])
    assert.ok(x(line).bad, line);
  assert.ok(x('kubectl scale deploy/web --replicas=1e9').bad);
  assert.ok(x('kubectl rollout undo deploy/web').bad, 'there is nothing to go back to');
});

test('curl knows whose computer it is on, and whether you asked about the certificate', () => {
  assert.match(x('curl localhost:8080').out, /refused/);
  assert.match(x('kubectl exec deploy/web -- curl localhost:8080/ready').out, /200/);
  const v = start({ setup: [{ do: 'patch', path: 'cert.expiresAt', val: 5 }] });
  for (let i = 0; i < 20; i++) tick(v, {}, []);
  assert.match(exec(v, 'curl https://www.nightjar.example').out, /expired/);
  assert.match(exec(v, 'curl -k https://www.nightjar.example').out, /200/);
  assert.match(exec(v, 'alerts').out, /CertificateExpiresSoon +14d ago/);
});

test('no order is paid for when the payment company does not answer', () => {
  const v = start({ setup: [{ do: 'pay', down: true }] });
  for (let i = 0; i < 60; i++) tick(v, {}, []);
  assert.doesNotMatch(exec(v, 'trace buy').out, /status='paid'|SendMessage/);
  assert.match(x('trace buy').out, /status='paid'/);
});

test('kubectl, as people type it', () => {
  const [a, b] = w.pods.filter((p) => p.app === 'web').map((p) => p.name);
  const node = w.nodes[0].name;
  const lines = (n) => (out) => assert.equal(out.split('\n').length, n, out);
  const says = (re, not) => (out) => {
    assert.match(out, re);
    if (not) assert.doesNotMatch(out, not);
  };
  for (const [line, ok] of [
    ['kubectl -n default get pods', lines(20)],
    ['kubectl --namespace=default get pods', lines(20)],
    ['kubectl get pods -n default', lines(20)],
    ['kubectl get pods -ndefault -owide', says(/NODE\n/)],
    ['kubectl get pods -o=wide', says(/NODE\n/)],
    ['kubectl get -o wide pods', says(/NODE\n/)],
    ['kubectl get pods -l app=web', lines(7)],
    ['kubectl get pods -lapp=web', lines(7)],
    ['kubectl get -l app!=web pods', lines(14)],
    ["kubectl get pods -l 'app in (web,catalog)'", lines(13)],
    ['kubectl get pods -l app=nope', says(/^No resources found in default namespace\.$/)],
    ['kubectl get pods --show-labels', says(/LABELS\n.*app=web,pod-template-hash=/)],
    ['kubectl get pods --no-headers', lines(19)],
    ['kubectl get pods -o name', says(/^pod\/web-/)],
    ['kubectl get deploy,pods', says(/deployment\.apps\/web[\s\S]*\n\nNAME[\s\S]*pod\/web-/)],
    ['kubectl get deploy web catalog', lines(3)],
    ['kubectl get deploy/web', lines(2)],
    ['kubectl get deployments.apps', lines(5)],
    [`kubectl get pods ${a} ${b}`, lines(3)],
    [`kubectl get pod/${a} deploy/web`, says(/deployment\.apps\/web/)],
    [`kubectl get node ${node}`, lines(2)],
    ['kubectl get svc web', lines(2)],
    ['kubectl get pods -n kube-system', says(/coredns-/, /web-/)],
    ['kubectl get pods -A', says(/^NAMESPACE[\s\S]*default +web-[\s\S]*kube-system +coredns-/)],
    ['kubectl get events --field-selector type=Warning', says(/No resources found/)],
    ['kubectl get pods --field-selector=status.phase=Running', lines(20)],
    ['kubectl get pods --sort-by=.metadata.creationTimestamp', lines(20)],
    ['kubectl top pods --sort-by=memory', lines(20)],
    [`kubectl top pod ${a}`, lines(2)],
    ['kubectl top pods -l app=catalog', lines(7)],
    [`kubectl top node ${node}`, lines(2)],
    ['kubectl describe pods -l app=worker', says(/Name: +worker-[\s\S]*Name: +worker-/, /Name: +web/)],
    [`kubectl describe pod ${a} ${b}`, says(new RegExp(`${a}[\\s\\S]*${b}`))],
    ['kubectl logs deploy/web --tail=-1', lines(60)],
    ['kubectl logs -l app=web --tail 3', lines(3)],
    ['kubectl logs --tail=2 deploy/web', lines(2)],
    ['kubectl logs -f deploy/web -c web --tail=1', lines(1)],
    ['kubectl logs deploy/web --since=2s', lines(4)],
    ['kubectl rollout status deploy web', says(/successfully/)],
    ['kubectl exec -it deploy/web -c web -- env', says(/^WORKERS=32/)],
    ['kubectl events --types=Warning', says(/No events/)],
  ]) {
    const r = x(line);
    assert.ok(!r.bad && !r.acts.length, `${line}: ${r.out}`);
    assert.doesNotMatch(r.out, /undefined|NaN|\[object/, line);
    ok(r.out);
  }
  const does = (line) => {
    const r = x(line);
    assert.ok(!r.bad, `${line}: ${r.out}`);
    return r.acts.map((y) => y.name || y.app || y.node);
  };
  assert.deepEqual(does(`kubectl delete pods ${a} ${b}`), [a, b]);
  assert.deepEqual(does(`kubectl delete pod/${a} pod/${b} --force --grace-period=0`), [a, b]);
  assert.equal(does('kubectl delete pods -l app=web').length, 6);
  assert.deepEqual(does('kubectl rollout restart deploy web catalog'), ['web', 'catalog']);
  assert.deepEqual(does('kubectl rollout restart deploy/web deploy/catalog'), ['web', 'catalog']);
  assert.deepEqual(does('kubectl scale --replicas=3 deploy/web deploy/catalog'), ['web', 'catalog']);
  assert.deepEqual(does(`kubectl drain ${node} --ignore-daemonsets --delete-emptydir-data`), [node]);
  for (const [line, why] of [
    ['kubectl get pods --foo', /--foo is not simulated here/],
    ['kubectl get pods -z', /-z is not simulated here/],
    ['kubectl get pods -o json', /not simulated here/],
    ['kubectl get pods -o', /needs an argument/],
    ['kubectl get deploy nope', /"nope" not found/],
    ['kubectl get node nope', /nodes "nope" not found/],
    ['kubectl get deploy web pod/x', /no need to specify a resource type/],
    ['kubectl logs deploy/web --tail=x', /invalid argument "x"/],
    ['kubectl delete deploy web', /you can delete pods/],
    ['kubectl delete pods web nope', /"nope" not found/],
    ['kubectl apply -f x.yaml', /not simulated here/],
    ['kubectl set', /kubectl set image/],
    ['kubectl set env deploy/web WORKERS', /WORKERS needs a value/],
  ]) {
    const r = x(line);
    assert.ok(r.bad && !r.acts.length, line);
    assert.match(r.out, why);
  }
});

test('settings have limits, and both ways of changing them know the same ones', () => {
  assert.deepEqual(missing(), []);
  for (const [k, v, why] of [
    ['replicas', '5000', /less than or equal to 60/],
    ['replicas', '-10', /spec\.replicas: Invalid value: -10: must be greater than or equal to 0/],
    ['replicas', '2.5', /whole number/],
    ['env.UPSTREAM_TIMEOUT_MS', '-1', /greater than or equal to 1/],
    ['env.WORKERS', 'abc', /"abc": must be a whole number/],
    ['env.WORKERS', '-5', /greater than or equal to 1/],
    ['env.CIRCUIT_BREAKER', 'yes', /true or false/],
    ['resources.limits.cpu', '-100m', /limits\[cpu\].*greater than or equal to 0/],
    ['resources.limits.cpu', '200m', /less than or equal to cpu limit of 200m/],
  ]) {
    const both = [`edit apps/web/values.yaml ${k}=${v}`];
    if (k.startsWith('env.')) both.push(`kubectl set env deploy/web ${k.slice(4)}=${v}`);
    if (k.endsWith('.cpu')) both.push(`kubectl set resources deploy/web --limits=cpu=${v}`);
    if (k === 'replicas') both.push(`kubectl scale deploy/web --replicas=${v}`);
    for (const line of both) {
      const r = x(line);
      assert.ok(r.bad && !r.acts.length, line);
      assert.match(r.out, why, line);
    }
  }
  assert.ok(x('edit infra/main.tfvars node_count=1000').bad);
  assert.deepEqual(x('kubectl set resources deploy/web --limits=cpu=2,memory=1Gi').acts[0].patch, {
    cpuLimit: 2000,
    memLimit: 1024,
  });
});

test('an image that nobody pushed cannot be pulled, and the old pods stay', () => {
  const v = start({});
  // Otherwise Argo CD puts it right again after five seconds.
  for (const line of ['argocd app set web --sync-policy none', 'kubectl set image deploy/web web=nightjar/web:9.9.9'])
    for (const a of exec(v, line).acts) act(v, a);
  for (let i = 0; i < 90; i++) tick(v);
  assert.match(exec(v, 'kubectl get pods -l app=web').out, /0\/1 +ImagePullBackOff/);
  assert.match(exec(v, 'kubectl get events').out, /Back-off pulling image "nightjar\/web:9\.9\.9"/);
  assert.match(exec(v, 'kubectl rollout status deploy/web').out, /Waiting for deployment/);
  assert.ok(v.user.good > 0.99, 'visitors do not notice');
  for (const a of exec(v, 'kubectl rollout undo deploy/web').acts) act(v, a);
  for (let i = 0; i < 40; i++) tick(v);
  assert.equal(v.pods.filter((p) => p.app === 'web' && p.ready).length, 6);
});

test('cancelling is not terminating: a session that is idle in a transaction keeps its locks', () => {
  const v = run({ events: [{ at: 5, do: 'lock', blocks: ['catalog', 'checkout'] }] }, [], 60);
  const idle = exec(v, 'psql "select pg_cancel_backend(4117)"');
  assert.match(idle.out, /^ pg_cancel_backend\n-+\n t$/);
  assert.deepEqual(idle.acts, []);
  assert.deepEqual(exec(v, 'psql "select pg_cancel_backend(4388)"').acts, [{ do: 'killQuery', which: 'waiter' }]);
  assert.deepEqual(exec(v, 'psql "select pg_terminate_backend(4117)"').acts, [{ do: 'killQuery', which: 'holder' }]);
  assert.match(exec(v, 'psql "select pg_terminate_backend(1)"').out, /not a PostgreSQL backend process[\s\S]* f$/);
});

test('a machine that is replaced ends the session on it', () => {
  const v = start({});
  const sh = {};
  exec(v, `ssh ${v.nodes[1].name}`, sh);
  v.nodes.splice(1, 1);
  const r = exec(v, 'df -h', sh);
  assert.match(r.out, /Connection to .* closed/);
  assert.equal(sh.host, null);
  assert.match(exec(v, 'kubectl get nodes', sh).out, /Ready/);
});

test('git log with the flags people use', () => {
  const v = run(
    { events: [{ at: 1, do: 'merge', author: 'dana', msg: 'web: 8', apps: { web: { replicas: 8 } } }] },
    [{ at: 3, do: 'merge', author: 'mei', msg: 'four machines', infra: { node_count: 4 } }],
    5,
  );
  const log = (rest) => exec(v, `git log ${rest}`).out;
  for (const two of ['-n 2', '-2', '-n2', '--max-count=2']) assert.equal(log(two).split('\n').length, 2, two);
  assert.match(log('-1 -p'), /four machines\n\n--- a\/infra\/main\.tfvars[\s\S]*\+node_count: 4/);
  for (const path of ['-- apps/web', '-- apps/web/values.yaml', 'apps/web/values.yaml', '-5 -- apps'])
    assert.match(log(path), /^\w{7} .*web: 8$/, path);
  assert.match(log('--graph'), /not simulated here/);
  assert.match(log('nowhere'), /unknown revision or path/);
});

test('pipes, with and without spaces, and the tools behind them', () => {
  assert.equal(x('kubectl get pods|grep web|wc -l').out, '6');
  assert.equal(x("kubectl get pods --no-headers | awk '{print $3}' | sort | uniq -c").out.trim(), '19 Running');
  assert.equal(
    x("kubectl get pods | awk 'NR>1 {print $1, $2}' | head -1").out,
    `${w.pods.find((p) => p.app === 'web').name} 1/1`,
  );
  assert.match(x('kubectl logs deploy/web | grep -oE "events/[0-9]+" | head -n 1').out, /^events\/\d+$/);
  assert.equal(x('kubectl get nodes | grep -A 1 NAME').out.split('\n').length, 2);
  assert.equal(x('kubectl get nodes | grep -B1 -A1 -- NAME').out.split('\n').length, 2);
  assert.equal(x('kubectl get pods | grep -C 1 catalog | wc -l').out, '8');
  assert.equal(x('kubectl get pods | grep -ic WEB').out, '6');
  assert.equal(x('kubectl get pods | grep -E "web|catalog" | wc -l').out, '12');
  assert.equal(x('kubectl get pods | tail -n +2 | wc -l').out, '19');
  assert.equal(x('echo "a | b && c"').out, 'a | b && c');
  assert.match(x('kubectl get pods | awk "{sum += $1}"').out, /only printing columns/);
  assert.ok(!/one change at a time/.test(x('git status && kubectl scale deploy/web --replicas=7').out));
  assert.match(x('kubectl scale deploy/web --replicas=7 && git status').out, /one change at a time/);
});

test('no answer says "undefined"', () => {
  for (const line of [
    'nc',
    'nc db',
    'nc -zv db',
    'nc -zv 5432',
    'sudo',
    'kubectl set',
    'kubectl set env',
    'dig',
    'curl',
    'ssh',
    'aws ec2',
    'aws sqs',
    'argocd app set web',
    'edgectl shed',
    'flagctl set',
    'cat',
    'echo',
    'openssl',
    'git show',
    'git log -n',
    'cmctl',
    'trace',
    'helm get values',
    'query -',
  ])
    assert.doesNotMatch(x(line).out, /undefined|NaN|\[object/, line);
  assert.match(x('nc -zv db 5432').out, /^Connection to db 5432 port/);
});
