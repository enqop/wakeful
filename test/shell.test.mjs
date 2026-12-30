// The terminal: commands read the world, and only ever return actions.

import test from 'node:test';
import assert from 'node:assert/strict';
import { start, tick, run, act } from '../src/engine/index.js';
import { exec, trace, complete, COMMANDS } from '../src/shell/index.js';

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
