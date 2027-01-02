// Stage 6. Change: Git, the pipeline, and how a new version reaches visitors.

const ok = (t) => ({ t, s: 'ok' });
const down = (t) => ({ t, s: 'crash' });
const wait = (t) => ({ t, s: 'start' });

export const SIX = [
  {
    id: 'git',
    name: 'Git',
    title: 'What is Git?',
    problem:
      'Yesterday it worked. Since then four people have changed something. Which of the changes broke it, and how do you get yesterday back?',
    short: 'Git keeps every version, with who changed it, when and why. So you can always look back, and go back.',
    is: [
      '**Git** keeps every version of your files. Each saved change is a **commit**: what changed, who did it, when, and a sentence about why. You can go back to any of them.',
      'Everybody has the whole history on their own computer. **GitHub** and GitLab are websites where a team brings these histories together and talks about changes before they count.',
    ],
    like: 'Like saving a game before every difficult part. And like a diary at the same time: later you can read not only what happened, but why.',
    words: ['commit', 'repository', 'branch', 'pullrequest', 'merge', 'revert'],
    inside: {
      title: 'A change, a mistake, and the way back',
      at: { you: [0, 0], pr: [1, 0], main: [2, 0] },
      wires: ['you>pr', 'pr>main'],
      nodes: {
        you: { name: 'Your computer', stack: [['A  first version', 'kept']], note: 'the same as main' },
        pr: { name: 'Pull request', note: 'none', dim: true },
        main: { name: 'main', read: 'the version that counts', stack: [['A  first version', 'kept']] },
      },
      steps: [
        { say: 'One version so far. **main** is the line of history that everybody agrees on.' },
        {
          say: 'You try something on a **branch**, a side line. You make two commits. Nobody else is affected.',
          set: {
            you: {
              note: 'branch: new-prices',
              stack: [
                ['C  round the prices', 'new'],
                ['B  new prices', 'new'],
                ['A  first version', 'kept'],
              ],
            },
          },
        },
        {
          say: 'You open a **pull request**: please add my two commits. A robot runs the tests, and a colleague reads the difference.',
          go: [['you>pr', 'git push']],
          set: {
            pr: {
              dim: false,
              stack: [
                ['+ price: 40', 'new'],
                ['- price: 35', 'bad'],
              ],
              note: 'tests: passed. Mei: looks good',
            },
          },
        },
        {
          say: '**Merged.** Now it is part of main.',
          go: [['pr>main', 'merge']],
          set: {
            pr: { dim: true, note: 'done', stack: [] },
            main: {
              stack: [
                ['C  round the prices', 'new'],
                ['B  new prices', 'new'],
                ['A  first version', 'kept'],
              ],
            },
          },
        },
        {
          say: 'An hour later it turns out that rounding was a mistake.',
          hot: ['main'],
          ask: {
            q: 'You undo it with `git revert C`. What does the history look like afterwards?',
            of: ['A, B', 'A, B, C, and a new one that takes C back', 'Only A'],
            a: 1,
            why: 'Revert does not erase anything. It adds a commit that does the opposite. The mistake stays visible, and so does the repair. In a shared history, that is worth more than looking tidy.',
          },
        },
        {
          say: 'The prices are right again, and next week everybody can still see what happened.',
          set: {
            main: {
              stack: [
                ['D  takes back C', 'new'],
                ['C  round the prices', 'kept'],
                ['B  new prices', 'kept'],
                ['A  first version', 'kept'],
              ],
            },
          },
        },
      ],
    },
    hands: {
      title: 'Read the diary',
      intro: 'Nightjar keeps the settings of the whole company in Git. Look around, then make a change of your own.',
      focus: ['web', 'git', 'argo'],
      tasks: [
        {
          say: 'What happened lately?',
          cmd: 'git log',
          ok: /^git log/,
          then: 'From the left: a short name for the commit, when, who, and why. “Why” is the part people forget to write.',
        },
        {
          say: 'Which settings are there for web?',
          cmd: 'cat apps/web/values.yaml',
          ok: /^cat apps/,
          then: 'Six copies, half a CPU each, and so on. All plain text.',
        },
        {
          say: 'Change one: eight copies.',
          cmd: 'edit apps/web/values.yaml replicas=8',
          ok: /^(edit|vim?|nano|code) apps/,
          then: 'You changed a file on your computer. Nothing else has happened.',
        },
        {
          say: 'What exactly is different?',
          cmd: 'git diff',
          ok: /^git diff/,
          then: 'A minus is the old line, a plus the new one. This is what a colleague reads in a pull request.',
        },
        {
          say: 'Save it with a reason.',
          cmd: 'git commit -am "web: 8 copies for the big sale"',
          ok: /^git commit/,
          then: 'Now it is in your history. Still only on your computer.',
        },
        {
          say: 'Share it.',
          cmd: 'git push',
          ok: /^git push/,
          then: 'Look at the board: two more copies appear. Something is watching Git and acting on it. That is the last lesson of this stage.',
        },
      ],
    },
    mix: [
      [
        'Git or GitHub?',
        'Git is the tool on your computer. GitHub is one of several websites that store Git histories and add pull requests.',
      ],
      [
        'Revert or reset?',
        '`revert` adds a commit that undoes another. `reset` makes your history forget. Use revert for everything that others have already seen.',
      ],
    ],
    check: [
      {
        q: 'The shop has been slow since 14:00. How does Git help you?',
        of: [
          [
            'It shows what changed just before 14:00',
            'Yes, and by whom. “What changed?” is the most useful question in an outage.',
          ],
          [
            'It measures since when the shop is slow, and how much',
            'That is monitoring. Git knows about files, not about visitors.',
          ],
          [
            'It goes back to the last version that was fast',
            'It can take you back. Which version that is, and whether to do it, is up to you.',
          ],
        ],
        a: 0,
      },
      {
        q: 'Which commit message helps you most a year from now?',
        of: [
          [
            '“wait 60 s for the payment company, it needs 45 on Fridays”',
            'Yes. It says why, and only a person can write that down.',
          ],
          [
            '“changed the timeout from 30 to 60 in config.yaml, as discussed”',
            'The difference already shows the numbers. In a year nobody remembers the discussion.',
          ],
          [
            '“fix for the problem from this morning, please review soon”',
            'Which problem, and which morning? In a year this says nothing.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'Why do teams keep not only programs but also server settings in Git?',
      points: ['You see who changed what, when and why', 'You can go back', 'Others can check it before it counts'],
      model:
        'Because most outages begin with a change. If every setting is in Git, you can see what changed just before the trouble, who did it and why, and you can take it back. And a colleague can look at it before it becomes real.',
    },
    own: {
      needs: 'Git.',
      cmds: [
        ['mkdir try && cd try && git init', 'A new history, still empty.'],
        [
          'echo "price: 35" > shop.yaml && git add . && git commit -m "First price"',
          'Your first commit. If Git asks for your name first, do what it says.',
        ],
        ['echo "price: 3500" > shop.yaml && git diff', 'Oh. Two zeros too many. Good that you looked.'],
        [
          'git commit -am "New price" && git revert --no-edit HEAD && cat shop.yaml',
          'Committed, then taken back. 35 again.',
        ],
        ['git log --oneline', 'Three commits. Nothing is hidden.'],
      ],
    },
    more: ['Pro Git, a free book', 'https://git-scm.com/book/en/v2'],
  },
  {
    id: 'pipeline',
    name: 'CI/CD',
    title: 'How does a change get from your keyboard to production?',
    problem: 'Releasing is a list of 14 steps in a document. On Friday somebody forgets number nine.',
    short: 'A robot tests, builds and ships every change in the same way, and stops at the first step that fails.',
    is: [
      'So a robot does it, the same way each time. **CI**, continuous integration, tests every change. **CD**, continuous delivery, builds the image and gets it ready to run. Together: a **pipeline**.',
      'It has one rule: if a step fails, nothing after it happens. A broken change stops at the robot, and not at your visitors.',
    ],
    like: 'Like the checks at an airport. Every passenger goes through every one, in the same order, on a quiet Tuesday as well as in a hurry. That is boring, and boring is the aim.',
    words: ['ci', 'pipeline', 'deploy', 'release', 'registry'],
    bench: {
      title: 'The shop’s pipeline',
      lead: 'GitHub reads this file and does what it says after each push. Push different changes and see where they stop.',
      file: 'shop/.github/workflows/deliver.yml',
      at: { you: [0, 0], test: [1, 0], img: [2, 0], prod: [3, 0] },
      min: 150,
      wires: ['you>test', 'test>img', 'img>prod'],
      rungs: [
        {
          name: 'It tests',
          why: 'Each change runs through the tests on a fresh computer. This alone is worth the hour it takes to set up.',
          text: `name: Deliver
on:
  push:

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 26
      - run: npm ci
      - run: npm test
`,
        },
        {
          name: 'It tests, then builds',
          why: 'After a change to main, it also builds the image and puts it in the registry. But only if the tests have passed.',
          text: `name: Deliver
on:
  pull_request:
  push:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 26
      - run: npm ci
      - run: npm test

  image:
    needs: test
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    permissions:
      packages: write
      contents: read
    steps:
      - uses: actions/checkout@v7
      - uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: \${{ github.actor }}
          password: \${{ secrets.GITHUB_TOKEN }}
      - uses: docker/build-push-action@v7
        with:
          push: true
          tags: ghcr.io/nightjar/shop:latest
`,
        },
        {
          name: 'You can trust it',
          why: 'Each image carries the name of the commit it was made from. The robot may do only what each job needs. And it reuses what it built before.',
          text: `# An example. GitHub only runs workflows from the top folder of a repository.
name: Deliver
on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 26
          cache: npm
      - run: npm ci
      - run: npm test

  image:
    needs: test
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-24.04-arm
    permissions:
      contents: read
      packages: write
    steps:
      - uses: actions/checkout@v7
      - uses: docker/setup-buildx-action@v4
      - uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: \${{ github.actor }}
          password: \${{ secrets.GITHUB_TOKEN }}
      - uses: docker/build-push-action@v7
        with:
          push: true
          tags: ghcr.io/nightjar/shop:\${{ github.sha }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
`,
        },
      ],
      notes: [
        ['name: Deliver', 'What this is called on GitHub’s page.'],
        ['on:', 'When should it run?'],
        [
          'ubuntu-24.04-arm',
          'An image is built for one kind of processor. The machines in `machines.tf` have ARM processors, so this job runs on one too.',
        ],
        ['pull_request', 'For every proposed change, before it is added.'],
        ['push:', 'And after something has been pushed.'],
        ['branches:', 'Only the line that counts.'],
        [
          'permissions:',
          'What the robot may do. Reading the code is enough for tests. Somebody who sneaks a bad library into your project gets these same rights, so keep them small.',
        ],
        ['jobs:', 'The parts of the work. Each runs on its own computer.'],
        [
          'runs-on',
          'A fresh, empty Linux that GitHub lends you. It is thrown away afterwards, so nothing is left over from last time.',
        ],
        ['actions/checkout', 'Fetch the code. `uses` means: somebody has already written this step.'],
        ['setup-node', 'Install Node.js.'],
        ['node-version', 'The same version as in the Dockerfile. Otherwise you test something else than you ship.'],
        ['cache: npm', 'Keep downloaded libraries for next time.'],
        ['npm ci', 'Install the libraries, exactly those in the lock file.'],
        ['npm test', 'Run the tests. If one fails, everything stops here.'],
        ['needs: test', 'This is the gate. No image without passed tests.'],
        ['if: github.ref', 'Only for main. A proposal is tested, but not shipped.'],
        ['packages: write', 'This job may put images in the registry. The other one may not.'],
        ['setup-buildx', 'A builder that can remember layers from earlier runs.'],
        ['login-action', 'Log in to the registry…'],
        [
          'secrets.',
          '…with a password that GitHub creates for this one run and then forgets. No password in the file.',
        ],
        ['build-push', 'Build the image from the Dockerfile and push it.'],
        [
          'shop:latest',
          'Always the same label. Which code is in it? Nobody can say. And going back is impossible, because the old one no longer has a name.',
        ],
        [
          'github.sha',
          'The label is the commit. From a running container you can find the exact line of code, and going back means naming the one before.',
        ],
        ['cache-', 'Layers that did not change are not built again. You know this from the Dockerfile.'],
      ],
      state: { what: 'none' },
      acts: [
        ['Push a good change', () => ({ what: 'good' })],
        ['Push a change that fails a test', () => ({ what: 'fail' })],
        ['Push a bug that no test looks for', () => ({ what: 'bug' })],
        ['Go back to yesterday’s version', () => ({ what: 'back' })],
      ],
      show: (s) => {
        const w = s.what;
        const r = s.rung;
        const past = w === 'good' || w === 'bug';
        const tag = r === 2 ? (w === 'back' ? 'shop:9f31c2e' : 'shop:b7d04aa') : 'shop:latest';
        const live = r > 0 && past;
        const lost = w === 'back' && r < 2;
        return {
          boxes: [
            {
              id: 'you',
              name: 'You',
              note: {
                none: 'about to push',
                good: 'pushed',
                fail: 'pushed',
                bug: 'pushed',
                back: 'want yesterday back',
              }[w],
            },
            {
              id: 'test',
              name: 'Tests',
              chips: w === 'none' || w === 'back' ? [] : [w === 'fail' ? down('1 failed') : ok('passed')],
              bad: w === 'fail',
              note: w === 'fail' ? 'everything stops here' : '',
            },
            {
              id: 'img',
              name: 'Image',
              dim: r === 0,
              chips: live ? [ok(tag)] : w === 'back' && r === 2 ? [ok(tag)] : [],
              note: r === 0 ? 'you build it yourself' : live ? 'in the registry' : lost ? 'which one was it?' : '',
              bad: lost && r === 1,
            },
            {
              id: 'prod',
              name: 'Ready to run',
              dim: r === 0,
              chips: live
                ? [w === 'bug' ? down('with a bug') : ok('new version')]
                : w === 'back' && r === 2
                  ? [ok('yesterday’s')]
                  : [],
              bad: live && w === 'bug',
            },
          ],
          go:
            w === 'none'
              ? []
              : w === 'fail'
                ? [['you>test', '', 'bad']]
                : w === 'back'
                  ? r === 2
                    ? [['img>prod', 'the old label']]
                    : []
                  : [['you>test'], ...(r ? [['test>img'], ['img>prod']] : [])],
          count: false,
          say: {
            none: 'Four kinds of days. Try them all in each version of the file.',
            good: r
              ? 'Tested, built, stored. Nobody had to remember fourteen steps.'
              : 'Tested. The rest is still work for you.',
            fail: 'It stops at the first gate. This is the pipeline doing its job, even if it feels like the opposite.',
            bug: r
              ? 'All green, and wrong. **Tests find only what somebody thought of.** That is why the next lesson is about reaching visitors carefully, and the next stage about watching.'
              : 'The tests pass. They cannot know about a mistake that nobody imagined.',
            back:
              r === 2
                ? 'Yesterday’s image still has its own name. Going back takes seconds.'
                : r
                  ? '`latest` has been overwritten. Yesterday’s version has no name any more.'
                  : 'There is no image to go back to.',
          }[w],
        };
      },
      goals: [
        ['Get a bug past all the tests.', (s) => s.what === 'bug'],
        ['Go back to yesterday within seconds.', (s) => s.rung === 2 && s.what === 'back'],
      ],
    },
    spot: {
      q: 'Tests failed yesterday evening. The image was built and shipped anyway. Which line is wrong?',
      file: 'deliver.yml',
      text: `jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: npm ci
      - run: npm test || true
  image:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: ./build-and-push.sh
`,
      line: 7,
      hint: 'The gate `needs: test` is there. So why did it open?',
      why: '`|| true` means: “and if that fails, say it went well”. Somebody added it on a stressful day to get past a test that failed at random. Since then the robot has reported success whatever happens. A gate that is always open looks exactly like a gate.',
    },
    mix: [
      ['CI or CD?', 'CI asks: is this change all right? CD asks: how does it get there?'],
      [
        'Deploy or release?',
        'Often the same. Strictly: a deploy brings the code to the servers, a release shows it to visitors. With a switch in the code you can do one today and the other on Monday.',
      ],
    ],
    check: [
      {
        q: 'Why does the robot start on an empty computer every time?',
        of: [
          [
            'So that nothing is left over from last time',
            'Yes. A leftover file could make a test pass or fail by accident. “It works on my machine” must not become “it works on the robot’s machine”.',
          ],
          [
            'So that it costs less than a computer that is always on',
            'Sometimes it does. That is not the reason: starting empty makes every run a little slower.',
          ],
          [
            'So that several people can use the robot at once',
            'They can. Even so, each run would need a clean place of its own.',
          ],
        ],
        a: 0,
      },
      {
        q: 'The image in production is called `shop:b7d04aa`. What does that tell you?',
        of: [
          [
            'Which commit it was made from',
            'Yes. You can read exactly this code, and what changed since the one before.',
          ],
          ['How many versions there were before', '`b7d04aa` is not a counter. It is the short name of a commit.'],
          [
            'On which day it was built and tested',
            'The registry knows the day. The name tells you something better: the exact code.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'A colleague says: “I tested it on my laptop, let me skip the pipeline, it is urgent.” What do you answer?',
      points: [
        'The laptop is not production',
        'In a hurry people forget steps',
        'If the pipeline is too slow for an emergency, make it faster instead of going around it',
      ],
      model:
        'Exactly when it is urgent, we forget things. The pipeline tests what will really run, on a clean machine, in minutes. If those minutes are too long in an emergency, we should make it faster, because the next emergency will come.',
    },
    more: ['GitHub: understanding Actions', 'https://docs.github.com/en/actions/get-started/understand-github-actions'],
  },
  {
    id: 'gitops',
    name: 'Helm and Argo CD',
    title: 'What are Helm and Argo CD?',
    problem:
      'The image is ready. Now somebody has to tell Kubernetes, for four programs, in a test cluster and in production. By hand, on a Friday?',
    short: 'Git says what should run, and Argo CD makes the cluster match it. A change by hand is put back.',
    is: [
      'Two tools share this work. **Helm** writes the long Kubernetes files for you from a short list of settings. One form, filled in differently for test and for production.',
      '**Argo CD** watches Git and makes the cluster match it. You never tell the cluster anything. You change a file in Git, and it follows. To go back, you take back the change. This way of working is called **GitOps**.',
    ],
    like: 'Helm is a form letter with blanks. Argo CD is a caretaker with the floor plan in hand, who walks through the building all day and puts every chair back where the plan says.',
    words: ['helm', 'argocd', 'gitops', 'selfheal', 'rollback', 'canary', 'drift'],
    fig: {
      at: { g: [0, 0], a: [1, 0], k: [2, 0] },
      wires: ['g>a', 'a>k'],
      state: { git: 1, run: 1 },
      acts: [
        ['Commit version 2', () => ({ git: 2 }), (s) => ({ run: s.git })],
        ['Undo that commit', () => ({ git: 1 }), (s) => ({ run: s.git })],
      ],
      show: (s) => ({
        boxes: [
          { id: 'g', name: 'Git', paper: true, lines: [`shop: version ${s.git}`] },
          {
            id: 'a',
            name: 'Argo CD',
            note: s.git === s.run ? 'nothing to do' : 'sees a difference',
            warn: s.git !== s.run,
          },
          {
            id: 'k',
            name: 'Kubernetes',
            chips: [1, 2, 3].map(() => (s.run === 2 ? down('version 2') : ok('version 1'))),
            bad: s.run === 2,
            note: s.run === 2 ? 'version 2 has a bug' : 'running well',
          },
        ],
        go:
          s.git !== s.run
            ? [
                ['g>a', 'changed'],
                ['a>k', 'follow'],
              ]
            : [],
        count: false,
        say:
          s.git !== s.run
            ? 'Git changed. Argo CD is bringing Kubernetes into line…'
            : s.run === 2
              ? 'It is live, and it is broken. You know exactly which change did it. Undo it.'
              : 'Kubernetes runs what Git says.',
      }),
    },
    bench: [
      {
        title: 'Helm: one form, two places',
        lead: 'Left is the form. Right is what comes out. Render it for test and for production, and look at the double curly brackets.',
        file: 'shop/chart/templates/deployment.yaml',
        at: { v: [0, 0], o: [1, 0] },
        wires: ['v>o'],
        rungs: [
          {
            name: 'A copy for each place',
            why: 'Without Helm: one file for test, one for production. They start out the same. A year later nobody knows which differences are on purpose.',
            text: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: shop
spec:
  replicas: 6
  selector:
    matchLabels: { app: shop }
  template:
    metadata:
      labels: { app: shop }
    spec:
      containers:
        - name: shop
          image: ghcr.io/nightjar/shop:b7d04aa
`,
          },
          {
            name: 'One form with blanks',
            why: 'Everything that differs is a blank. The answers stand in short files of their own, next to this one: `values.yaml` and `values-production.yaml`.',
            text: `apiVersion: apps/v1
kind: Deployment
metadata:
  name: {{ .Release.Name }}
spec:
  replicas: {{ .Values.replicas }}
  selector:
    matchLabels: { app: {{ .Release.Name }} }
  template:
    metadata:
      labels: { app: {{ .Release.Name }} }
    spec:
      containers:
        - name: shop
          image: {{ .Values.image.repository }}:{{ .Values.image.tag }}
          ports:
            - containerPort: 8080
          env:
            - name: DATABASE_URL
              valueFrom:
                secretKeyRef: { name: {{ .Values.databaseSecret }}, key: database-url }
          readinessProbe:
            httpGet: { path: /readyz, port: 8080 }
          resources:
            requests: { cpu: 100m, memory: {{ .Values.memory }} }
            limits: { memory: {{ .Values.memory }} }
`,
          },
        ],
        notes: [
          ['{{ .Values.replicas', 'A blank. Helm looks up `replicas` in the values file and puts it here.'],
          [
            'name: {{ .Release.Name',
            'The name you give when you install it. So the same form can be used twice in one cluster.',
          ],
          [
            'matchLabels: { app: {{',
            'The label has to be the same in three places. With a blank, it cannot be different by accident.',
          ],
          ['labels: { app: {{', 'And here is the third of them.'],
          [
            'image: {{',
            'Which image, and which version. In practice this is the line that changes with every release.',
          ],
          ['secretKeyRef', 'Even the name of the Secret is a blank, because test uses another database.'],
          [
            'memory: {{',
            'The same number twice: it asks for what it may use. So it is never surprised by a neighbour.',
          ],
          [
            'replicas: 6',
            'Six in production. In the copy for test this says 1. Which other lines differ? You would have to compare.',
          ],
          ['image: ghcr', 'The version, written by hand, in every copy.'],
          ['kind: Deployment', 'The same kind of file you know from the Kubernetes stage.'],
        ],
        state: { where: 'test' },
        acts: [
          ['Render for test', () => ({ where: 'test' })],
          ['Render for production', () => ({ where: 'production' })],
        ],
        show: (s) => {
          const p = s.where === 'production';
          return {
            boxes: s.rung
              ? [
                  {
                    id: 'v',
                    name: p ? 'values-production.yaml' : 'values.yaml',
                    paper: true,
                    lines: p
                      ? ['image:', '  repository: ghcr.io/nightjar/shop', '  tag: b7d04aa', 'replicas: 6']
                      : [
                          'image:',
                          '  repository: shop',
                          '  tag: 1.0.0',
                          'replicas: 1',
                          'memory: 192Mi',
                          'databaseSecret: shop',
                        ],
                    note: p ? 'only what is different' : 'what you get if you say nothing',
                  },
                  {
                    id: 'o',
                    name: 'What Kubernetes gets',
                    paper: true,
                    lines: [
                      'kind: Deployment',
                      'metadata:',
                      '  name: shop',
                      'spec:',
                      `  replicas: ${p ? 6 : 1}`,
                      `  image: ${p ? 'ghcr.io/nightjar/shop:b7d04aa' : 'shop:1.0.0'}`,
                      '  memory: 192Mi',
                    ],
                  },
                ]
              : [
                  {
                    id: 'v',
                    name: p ? 'production/shop.yaml' : 'test/shop.yaml',
                    paper: true,
                    lines: [
                      `replicas: ${p ? 6 : 1}`,
                      `image: shop:${p ? '1.0.0' : '1.1.0'}`,
                      p ? '(no probe)' : 'readinessProbe: …',
                    ],
                    warn: true,
                    note: p ? 'somebody forgot to copy the probe' : 'has a probe since March',
                  },
                ],
            go: s.rung ? [['v>o', 'helm template']] : [],
            say: s.rung
              ? p
                ? 'Six copies, and `memory` comes from the general file, because production does not say anything about it.'
                : 'One copy, from your own computer. The same form.'
              : 'Two copies of the same file have grown apart. In test everything works.',
          };
        },
      },
      {
        title: 'Argo CD: who wins?',
        lead: 'This small file tells Argo CD what to watch and how strict to be. Change the framed values, then change the cluster behind its back.',
        file: 'shop/argocd/shop.yaml',
        at: { g: [0, 0], a: [1, 0], k: [2, 0], y: [2, 1] },
        tall: { g: [0, 0], a: [0, 1], k: [0, 2], y: [0, 3] },
        wires: ['g>a', 'a>k', 'y>k'],
        rungs: [
          {
            name: 'The shop, watched',
            why: '`selfHeal` and `prune` are switched off unless you ask for them. Many teams find out during an outage which of the two they have.',
            text: `apiVersion: argoproj.io/v1alpha1
kind: Application
metadata:
  name: shop
  namespace: argocd
spec:
  project: default
  source:
    repoURL: https://github.com/nightjar/platform.git
    targetRevision: main
    path: chart
    helm:
      valueFiles: [values-production.yaml]
  destination:
    server: https://kubernetes.default.svc
    namespace: shop
  syncPolicy:
    automated:
      selfHeal: ⟦heal⟧
      prune: ⟦prune⟧
    syncOptions: [CreateNamespace=true]
`,
          },
        ],
        knobs: { heal: { of: [true, false], label: 'Self-heal' }, prune: { of: [true, false], label: 'Prune' } },
        notes: [
          [
            'kind: Application',
            '“Watch this, and bring it there.” Kubernetes learned this word when Argo CD was installed.',
          ],
          ['source:', 'Where the truth is…'],
          ['repoURL', '…in this Git repository…'],
          ['targetRevision', '…on the line called main…'],
          ['path:', '…in this folder. It finds a Helm chart there and fills it in by itself.'],
          ['valueFiles', 'With the answers for production.'],
          ['destination', 'And where it should be brought.'],
          ['kubernetes.default.svc', 'The cluster that Argo CD itself runs in.'],
          ['automated:', 'Do not wait for somebody to press a button. Follow Git by yourself.'],
          ['selfHeal', 'If somebody changes the cluster by hand, put it back.'],
          [
            'prune',
            'If a file disappears from Git, remove the thing from the cluster as well. Useful, and worth being careful with.',
          ],
          ['syncOptions', 'Create the namespace if it is not there yet.'],
        ],
        state: { git: 6, run: 6, ev: 'none', old: true, file: true },
        touched: () => ({ ev: 'none' }),
        acts: [
          ['Change Git to 8 copies', () => ({ git: 8, ev: 'git' }), (s) => ({ run: s.git, ev: 'synced' })],
          [
            'kubectl scale to 12, by hand',
            () => ({ run: 12, ev: 'hand' }),
            (s) => (s.heal ? { run: s.git, ev: 'healed' } : { ev: 'stays' }),
          ],
          [
            'Delete a file from Git',
            () => ({ file: false, ev: 'del' }),
            (s) => (s.prune ? { old: false, ev: 'pruned' } : { ev: 'left' }),
          ],
          ['Start again', () => ({ git: 6, run: 6, ev: 'none', old: true, file: true })],
        ],
        show: (s) => ({
          boxes: [
            { id: 'g', name: 'Git', paper: true, lines: [`replicas: ${s.git}`, s.file ? 'old-job.yaml' : ''] },
            {
              id: 'a',
              name: 'Argo CD',
              note: s.git === s.run && s.file === s.old ? 'Synced' : 'OutOfSync',
              warn: s.git !== s.run || s.file !== s.old,
            },
            { id: 'k', name: 'Kubernetes', lines: [`${s.run} copies`, s.old ? 'old-job' : ''], hot: s.ev === 'hand' },
            { id: 'y', name: 'You, in a hurry', out: true, note: s.ev === 'hand' ? 'scaled to 12' : '' },
          ],
          go:
            {
              git: [
                ['g>a', '8'],
                ['a>k', ''],
              ],
              synced: [['a>k', '8']],
              hand: [['y>k', '12']],
              healed: [['a>k', 'back to Git']],
              del: [['g>a', 'one file fewer']],
              pruned: [['a>k', 'removed']],
            }[s.ev] || [],
          count: false,
          say: {
            none: 'Git says six, and six are running.',
            git: 'Git has changed. Within a few minutes, or at once if Git calls it…',
            synced: '…the cluster has followed.',
            hand: 'More copies, right now. That feels good…',
            healed:
              '…for a moment. Argo CD saw a difference to Git and put it back. In an outage this is maddening, until you remember: **change Git.**',
            stays:
              'It stays, because self-heal is off. Argo CD shows “OutOfSync”. The next change in Git will silently undo what you did.',
            del: 'The file is gone from Git…',
            pruned: '…and so the thing itself has gone from the cluster.',
            left: '…but it is still running. Nobody will remember why it is there.',
          }[s.ev],
        }),
        goals: [
          ['Win against Argo CD.', (s) => s.ev === 'stays'],
          ['Lose against it.', (s) => s.ev === 'healed'],
          ['Leave something running that nobody owns.', (s) => s.ev === 'left'],
        ],
      },
    ],
    mix: [
      [
        'Helm or Argo CD?',
        'Helm fills in the form. Argo CD delivers it and keeps watch. Argo CD uses Helm for the first part.',
      ],
      [
        'Argo CD or the pipeline?',
        'The pipeline makes the image. Then its new label is written into Git, by a person or a robot. Argo CD sees that change and takes over. The pipeline needs no key to your cluster, and that is safer.',
      ],
      [
        'Argo CD or Terraform?',
        'Both compare files with reality. Terraform does it for the cloud, when you ask. Argo CD does it inside Kubernetes, all the time.',
      ],
    ],
    check: [
      {
        q: 'A release is broken, and Argo CD with self-heal looks after the cluster. What is the way back?',
        of: [
          ['`git revert` and push', 'Yes. Change what is wanted, and the cluster follows.'],
          ['`kubectl rollout undo`', 'Argo CD would bring the broken version back, because Git still asks for it.'],
          ['Delete the broken pods', 'New ones would come, with the same broken version.'],
        ],
        a: 0,
      },
      {
        q: 'A new version works in every test. How can you still keep a hidden bug from hitting everybody?',
        of: [
          [
            'Give it to one copy first',
            'Yes, a **canary**. Compare it with the others, then go on. If one copy in ten is bad, nine in ten visitors never see it. An experiment after this lesson shows how much that is worth.',
          ],
          ['Release it at night, when few people are there', 'Then it hits everybody at night, and you are asleep.'],
          [
            'Test it for a week longer before you release it',
            'Good, and it will not find what nobody thinks of. Real visitors do things that no test does.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'You are in an outage and scale up by hand. It works, and a moment later it is undone. Explain to your colleague what happened.',
      points: [
        'Git still says the old number',
        'Argo CD compares the cluster with Git',
        'It put your change back',
        'Change Git, or pause Argo CD on purpose',
      ],
      model:
        'The cluster is supposed to look like Git. I changed the cluster, not Git, so Argo CD saw a difference and removed it. If we want more copies, we change the number in Git. Or we pause Argo CD and write down that we did.',
    },
    own: {
      needs: 'Helm, and this repository. For the last command also the kind cluster.',
      cmds: [
        ['cd shop && helm template shop chart', 'The form, filled in for test. Nothing is sent anywhere.'],
        [
          'helm template shop chart -f chart/values-production.yaml | grep -E "replicas|image:"',
          'The same form with the answers for production.',
        ],
        [
          'helm install trial chart && helm upgrade trial chart --set replicas=2 && helm rollback trial 1',
          'Install, change, go back. `helm history trial` shows all three.',
        ],
      ],
    },
    more: ['Argo CD’s documentation', 'https://argo-cd.readthedocs.io/en/stable/'],
  },
];
