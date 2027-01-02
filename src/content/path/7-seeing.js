// Stage 7. Seeing: numbers, the unlucky one in a hundred, notes, and promises.

const ok = (t) => ({ t, s: 'ok' });

const wave = (n, f) => Array.from({ length: n }, (_, i) => f(i));

export const SEVEN = [
  {
    id: 'metrics',
    name: 'Metrics',
    title: 'What is monitoring?',
    problem: 'A customer writes that the shop has been slow since yesterday. You had no idea.',
    short: 'Measure what visitors get: how many requests, how many failed, how long they took.',
    is: [
      '**Monitoring** collects numbers from everything that runs, all the time. How many requests? How many failed? How long did they take? Such a number over time is called a **metric**.',
      '**Prometheus** is a common program for this. Every 15 seconds it visits each program, reads its counters and writes them down. **Grafana** draws them.',
    ],
    like: 'Like the instruments in a car. You do not look at the engine to know how fast you are going. And the light for the oil comes on before the engine stops.',
    words: ['metric', 'prometheus', 'grafana', 'dashboard'],
    fig: {
      at: { v: [0, 0], s: [1, 0], y: [2, 0] },
      wires: ['v>s', 's>y'],
      state: { watch: false, slow: false },
      acts: [
        [(s) => (s.slow ? 'Repair the shop' : 'Make the shop slow'), (s) => ({ slow: !s.slow })],
        [(s) => (s.watch ? 'Take monitoring away' : 'Add monitoring'), (s) => ({ watch: !s.watch })],
      ],
      show: (s) => ({
        boxes: [
          {
            id: 'v',
            name: 'Visitors',
            out: true,
            bad: s.slow,
            note: s.slow ? 'wait 8 seconds' : 'get their page at once',
          },
          { id: 's', name: 'The shop', chips: [ok('running')], note: 'says that it is fine' },
          s.watch
            ? {
                id: 'y',
                name: 'You',
                bad: s.slow,
                spark: s.slow
                  ? wave(30, (i) => (i < 18 ? 0.1 + (i % 3) * 0.02 : 0.8))
                  : wave(30, (i) => 0.1 + (i % 3) * 0.02),
                note: s.slow ? 'pages take 8 s, since 14:05' : 'graphs look normal',
              }
            : { id: 'y', name: 'You', note: 'know nothing' },
        ],
        go: [['v>s'], ...(s.watch ? [['s>y', 'numbers']] : [])],
        count: false,
        say: s.slow
          ? s.watch
            ? 'You know before the first customer writes, and you know since when. “Since when?” leads to “what changed?”'
            : 'The program is running, so everything looks fine to you. Only the visitors know.'
          : 'All is well. Make it slow, with and without monitoring.',
      }),
    },
    inside: {
      title: 'From a counter to a graph',
      at: { shop: [0, 0], prom: [1, 0], graf: [2, 0] },
      wires: ['shop>prom', 'prom>graf'],
      nodes: {
        shop: {
          name: 'shop /metrics',
          paper: true,
          lines: ['http_requests_total', '  {code="200"} 1000', '  {code="500"} 2'],
        },
        prom: { name: 'Prometheus', lines: ['14:00:00  1000'] },
        graf: { name: 'Graph', note: 'empty' },
      },
      steps: [
        {
          say: 'The shop counts its answers. The counter only ever goes up. You saw the code for this in `shop.mjs`: one line that adds one.',
          hot: ['shop'],
        },
        {
          say: 'Every 15 seconds Prometheus asks for the page `/metrics` and writes down what it says, with the time.',
          go: [['prom>shop', 'and now?']],
          set: {
            shop: { lines: ['http_requests_total', '  {code="200"} 1750', '  {code="500"} 2'] },
            prom: { lines: ['14:00:00  1000', '14:00:15  1750'] },
          },
        },
        {
          say: '“1,750 since it was started” is of no use to anybody. You want to know how many there are **per second**.',
          ask: {
            q: 'From 1,000 to 1,750 in 15 seconds. How many requests per second is that?',
            of: ['1,750', '750', '50'],
            a: 2,
            why: '750 more, divided by 15 seconds. That is what `rate()` does in Prometheus: `rate(http_requests_total[5m])` means “how fast has this counter been rising, over the last five minutes?”',
          },
        },
        {
          say: 'Grafana asks Prometheus for that number for every moment of the last hour, and draws a line.',
          go: [['prom>graf', 'rate(…[5m])']],
          set: { graf: { note: 'requests per second', spark: wave(40, (i) => 0.45 + 0.1 * Math.sin(i / 4)) } },
        },
        {
          say: 'The shop restarts. Its counter begins at zero again.',
          set: {
            shop: { lines: ['http_requests_total', '  {code="200"} 0'] },
            prom: { lines: ['14:00:15  1750', '14:00:30     0'] },
          },
          ask: {
            q: 'Does the graph now fall to minus 117 requests per second?',
            of: ['Yes, that is how you recognise a restart', 'No, rate() knows that counters only go up'],
            a: 1,
            why: 'A counter that has become smaller must have been restarted, and `rate()` takes that into account. That is why programs offer simple counters and leave the arithmetic to Prometheus.',
          },
        },
      ],
    },
    hands: {
      title: 'Ask the numbers',
      intro: 'This terminal can ask Nightjar’s Prometheus.',
      focus: ['web', 'db'],
      tasks: [
        {
          say: 'What can be asked?',
          cmd: 'query',
          ok: /^query\s*$/,
          then: 'Names of metrics, each followed by a time span.',
        },
        {
          say: 'Which share of requests has been good?',
          cmd: 'query slo:good_ratio',
          ok: /^query slo/,
          then: '1.00000 means all of them.',
        },
        {
          say: 'The most used resources, pod by pod.',
          cmd: 'kubectl top pods',
          ok: /^kubectl top/,
          then: 'The same kind of numbers, collected by Kubernetes itself. `300m` is 0.3 of a CPU core.',
        },
        {
          say: 'Is anything alarming right now?',
          cmd: 'alerts',
          ok: /^alerts/,
          then: 'Eleven rules are watching. Not one has a reason to call you.',
        },
      ],
    },
    mix: [
      [
        'Which numbers do I need?',
        'Start with four, for everything visitors touch: how many requests, how many fail, how long they take, and how full it is. They are called the four golden signals. Most dashboards have forty more, and nobody looks at them.',
      ],
    ],
    check: [
      {
        q: 'A program is running. Does that mean visitors are happy?',
        of: [
          [
            'No, it may still be slow or wrong',
            'Yes. So measure what visitors experience, not whether something is switched on.',
          ],
          [
            'Yes, if it runs, it answers them',
            'It can run and answer with errors, or after ten seconds, or not at all.',
          ],
          [
            'Yes, as long as it does not restart',
            'A program that is stuck does not restart either, and nobody gets a page.',
          ],
        ],
        a: 0,
      },
      {
        q: 'Prometheus fetches the numbers itself instead of waiting for them. What does it notice for free?',
        of: [
          [
            'That a program no longer answers',
            'Yes. If it does not get an answer, that is news in itself. It has a metric for it: `up`.',
          ],
          [
            'That a visitor is waiting too long for a page',
            'Only if the shop measures that and offers the number. Prometheus fetches what is there.',
          ],
          [
            'That a disk will be full in three hours',
            'Only if somebody measures the disk. Then it can work that out, from the numbers it fetched.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'Why is “the program is running” a poor sign of health?',
      points: [
        'A running program can be slow, wrong or unreachable',
        'Visitors care about answers',
        'So measure answers: how many, how many failed, how long',
      ],
      model:
        'Because nobody visits a website to find out whether a program is running. It can be running and take ten seconds, or show an error to everyone. What counts is what visitors get, so I measure how many answers were good and how long they took.',
    },
    own: {
      needs: 'Docker, and this repository.',
      cmds: [
        [
          'cd shop && docker compose up -d --build && curl localhost:8080 && curl localhost:8080/metrics',
          'The counters of the real shop.',
        ],
        [
          'docker run -d --name prom --network shop_default -p 9090:9090 -v "$PWD/monitoring:/etc/prometheus:ro" prom/prometheus',
          'A real Prometheus that visits it every 15 seconds.',
        ],
        [
          'open http://localhost:9090 and ask: rate(http_requests_total[1m])',
          'Load the shop’s page a few times, and look again.',
        ],
        ['docker rm -f prom && docker compose down', 'Clean up.'],
      ],
    },
    more: ['Prometheus overview', 'https://prometheus.io/docs/introduction/overview/'],
  },
  {
    id: 'percentiles',
    name: 'Percentiles',
    title: 'Why is the average not enough?',
    problem:
      'Your dashboard says that a page takes 90 milliseconds on average. Support has thirty emails about pages that take ten seconds.',
    short: 'An average hides the people who have a bad time. Percentiles count them.',
    is: [
      'Both are true. The average mixes a great many fast visits with a few terrible ones, and the result describes neither.',
      'So line up all visits from the fastest to the slowest, and look at certain places in the line. In the middle stands the **median**. Of 100 visitors, the 99th has a worse time than almost everybody. Their time is the **99th percentile**, or p99.',
    ],
    like: 'Ten people sit in a café. A billionaire comes in. On average, everyone is now a millionaire. The median has not moved.',
    words: ['percentile', 'median', 'latency'],
    fig: {
      state: { slow: 4, how: 6 },
      acts: [
        { slide: 'slow', label: 'Unlucky visitors, out of 100', min: 0, max: 60 },
        { slide: 'how', label: 'How long they wait', min: 1, max: 10, say: (v) => `${v} s` },
      ],
      show: (s) => {
        const v = wave(100, (i) =>
          i < 100 - s.slow ? 40 + i * 0.5 : s.how * 1000 * (0.85 + (0.3 * (i - (100 - s.slow))) / Math.max(1, s.slow)),
        );
        const avg = v.reduce((a, b) => a + b, 0) / 100;
        const say = (x) => (x < 1000 ? `${Math.round(x)} ms` : `${(x / 1000).toFixed(1)} s`);
        return {
          boxes: [
            { name: '100 visitors, from fast to slow', hist: { v, max: 11500, marks: { 49: 'median', 98: 'p99' } } },
            {
              name: 'What your dashboard shows',
              stack: [
                ['average', avg > 500 ? 'bad' : 'kept', say(avg)],
                ['median, p50', v[49] > 500 ? 'bad' : 'kept', say(v[49])],
                ['p99', v[98] > 500 ? 'bad' : 'kept', say(v[98])],
              ],
            },
          ],
          say:
            s.slow === 0
              ? 'Everyone is happy. Make some visitors unlucky.'
              : s.slow === 1
                ? 'One in a hundred. Even p99 has not noticed yet: it is the 99th, and the unlucky one is the 100th.'
                : s.slow <= 50
                  ? `${s.slow} in a hundred have a terrible day. The median says that nothing has happened. p99 tells you.`
                  : 'Only now does the median notice. More than half of your visitors are waiting.',
        };
      },
    },
    inside: {
      title: 'Who are the one in a hundred?',
      at: { v: [0, 0], p: [1, 0] },
      min: 220,
      nodes: {
        v: { name: 'One visitor', out: true, note: 'opens a page' },
        p: { name: 'The page', note: 'needs 1 answer from catalog', chips: [ok('1')] },
      },
      steps: [
        { say: 'One request in a hundred is slow. That sounds rare. A visitor opens a page that needs one answer.' },
        {
          say: 'But real pages need many: prices, pictures, seats, reviews. This one needs 50, and is ready when the last has arrived.',
          set: { p: { note: 'needs 50 answers', chips: wave(50, () => ({ t: '', s: 'ok' })) } },
          ask: {
            q: 'Each of the 50 is slow in one of a hundred cases. How many visitors get a slow page?',
            of: ['1 in 100', 'About 1 in 10', 'About 4 in 10'],
            a: 2,
            why: 'The chance that all 50 are fast is 0.99 multiplied by itself 50 times: 0.61. So four in ten wait for at least one slow answer. **The rare case is everyday life for somebody who asks often.** And it is your best customers who ask often.',
          },
        },
        {
          say: 'This is why SREs look at p99 and not at the median. It is not about one odd person. It is about almost everybody, sooner or later.',
          set: {
            p: {
              chips: wave(50, (i) => ({ t: '', s: i === 31 ? 'crash' : 'ok' })),
              note: 'waits for one of them',
              bad: true,
            },
            v: { note: 'waits as well', bad: true },
          },
        },
      ],
    },
    mix: [
      [
        'p99 or maximum?',
        'The maximum is a single visit, perhaps somebody in a tunnel. p99 is one in a hundred: enough people to matter, and not ruled by one accident.',
      ],
    ],
    check: [
      {
        q: 'p50 is 40 ms and p99 is 9 seconds. What do you know?',
        of: [
          [
            'A few visits take very long',
            'Yes, and most are fine. Now find out what those few have in common: one page, one pod, one country?',
          ],
          ['The site is slow for everybody', 'Half of all visits are done in 40 ms.'],
          [
            'The measurement must be wrong',
            'It is a very common picture. A few visits do something slow that the others do not.',
          ],
        ],
        a: 0,
      },
      {
        q: 'You have the p99 of each of ten pods. Can you take the average to get the p99 of all?',
        of: [
          [
            'No, that number means nothing',
            'Yes. You have to put all visits into one line first. This is why Prometheus collects histograms: counts of how many visits took how long. Those can be added up.',
          ],
          [
            'Yes, if all ten pods get the same share',
            'Even then it is wrong. If one pod is bad, all the slow visits are there, and an average hides it.',
          ],
          [
            'Yes, that is what an average is for',
            'It gives you a number. It is not the time that 99 of 100 visits stay under.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'Your manager asks why you do not report the average response time. What do you say?',
      points: [
        'A few terrible visits disappear in it',
        'It describes no real visitor',
        'Percentiles say how many people have a bad time',
      ],
      model:
        'Because it can look fine while hundreds of people have a terrible time. A percentile says something about people: 99 of 100 visits were faster than this. If that number is good, almost everybody is fine.',
    },
  },
  {
    id: 'logs',
    name: 'Logs and traces',
    title: 'The graph says “broken”. Now what?',
    problem: 'You can see that one request in ten fails since 14:02. A number cannot tell you why.',
    short: 'Metrics say that something is wrong, traces say where, and logs say what exactly.',
    is: [
      'There are three ways to look, and each answers another question. **Metrics**: is something wrong, and since when? **Traces**: where, in which of the programs? **Logs**: what exactly happened?',
      'Together they are often called **observability**. The skill lies in the order: from the large picture to a single line.',
    ],
    like: 'A doctor does the same. The thermometer says that something is wrong. The X-ray shows where. The laboratory says what it is. Nobody begins with the laboratory.',
    words: ['log', 'trace', 'metric'],
    inside: {
      title: 'One slow purchase, seen in three ways',
      at: { m: [0, 0], t: [1, 0], l: [2, 0] },
      min: 220,
      nodes: {
        m: { name: 'Metrics', spark: wave(40, (i) => (i < 25 ? 0.05 : 0.5)), note: 'failed purchases' },
        t: { name: 'Trace', dim: true, note: '' },
        l: { name: 'Log', dim: true, note: '' },
      },
      steps: [
        {
          say: '**Metrics.** Since 14:02, one purchase in ten fails. So it is real, it is new, and it has a beginning. Purchases only: looking at events is fine.',
          hot: ['m'],
        },
        {
          say: '**Trace.** Take one failed purchase and look at where its time went.',
          set: {
            t: {
              dim: false,
              bars: [
                ['web', 0, 1, 'ok'],
                ['checkout', 0.05, 0.98, 'ok'],
                ['database', 0.08, 0.12, 'ok'],
                ['payments', 0.14, 0.96, 'bad'],
              ],
            },
          },
          hot: ['t'],
          ask: {
            q: 'Which log do you read next?',
            of: [
              'web’s, because the visitor sees the error there',
              'checkout’s, because it is the one talking to the payment company',
              'The database’s',
            ],
            a: 1,
            why: 'The time was lost between checkout and the payment company. The payment company will not show you its logs. So read what checkout wrote about it.',
          },
        },
        {
          say: '**Log.** “card declined: unknown currency XTS”. Now you know what it is, and who can repair it. Three looks, less than a minute.',
          set: {
            l: { dim: false, lines: ['14:09:12 ERROR', 'POST /charges 422', 'unknown currency: XTS', 'order=9551'] },
          },
          hot: ['l'],
        },
      ],
    },
    hands: {
      title: 'Read the notes',
      intro: 'Something is wrong with checkout here, on purpose. Go from the large picture to the single line.',
      focus: ['web', 'checkout', 'db', 'pay'],
      scn: { setup: [{ do: 'pay', slow: 25 }] },
      warm: 60,
      tasks: [
        {
          say: 'The large picture first: which kind of visit is worse?',
          cmd: 'slo',
          ok: /^slo/,
          then: 'Compare “browse” and “buy”. Looking works, buying is in trouble. That rules out half of the system.',
        },
        {
          say: 'Where does the time go when somebody buys?',
          cmd: 'trace buy',
          ok: /^trace buy/,
          then: 'One bar is far longer than the rest.',
        },
        {
          say: 'What does the program that is waiting have to say?',
          cmd: 'kubectl logs deploy/checkout',
          ok: /^kubectl logs/,
          then: 'Look at how long each call took, at the end of the line. Slow, and not refused: this is another problem than the one in the picture above. The payment company is slow today. It is not your bug, and it is still your problem.',
        },
      ],
    },
    mix: [
      [
        'Why not only logs?',
        'With 300 visitors a second you get millions of lines an hour. Without knowing where and when, you search for a needle in a haystack.',
      ],
      ['Why not only metrics?', 'They say that and when. They do not say why.'],
    ],
    check: [
      {
        q: '“Is it better since we went back to the old version?” Where do you look?',
        of: [
          ['At a metric', 'Yes. A line that falls answers this at a glance.'],
          ['In the log', 'You would have to count lines, before and after. A metric has counted already.'],
          ['At a trace', 'One trace shows one visit. It does not show a trend.'],
        ],
        a: 0,
      },
      {
        q: 'What should a log line contain, so that it helps at three in the morning?',
        of: [
          [
            'When, what, which order, what came of it',
            'Yes. And in the same form each time, so that a program can search it.',
          ],
          [
            '“Error!”, in capitals, so that it is easy to find',
            'Which one? For whom? You would find a thousand of these and know nothing.',
          ],
          [
            'Everything the visitor sent, with the password',
            'Never. Logs are read by many people and kept for a long time.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'In which order do you use metrics, traces and logs, and why?',
      points: [
        'Metrics: is it real, since when, for whom',
        'Traces: where',
        'Logs: what exactly',
        'Each step makes the haystack smaller',
      ],
      model:
        'First the metrics, to see whether it is real, when it started and who is affected. Then a trace, to find the program where the time or the error comes from. Then the log of that one program for that one minute. Each step tells me where to look next.',
    },
  },
  {
    id: 'slo',
    name: 'SLOs and alerts',
    title: 'How good is good enough, and when do you wake somebody?',
    problem:
      'Your phone rang 14 times last night. Not once was a visitor affected. On the fifteenth, you will not look.',
    short: 'Agree on how good is good enough. Then wake somebody only when the rest is being used up quickly.',
    is: [
      'First agree on a promise: “99.9% of requests are good, over 30 days”. That is an **SLO**. The other 0.1% is not a failure. It is your **error budget**: you may spend it on risks, on releases, on experiments.',
      'Then wake a person only if that budget is being used up quickly. Not because a computer is busy. This way of thinking has a name: **site reliability engineering**, SRE.',
    ],
    like: 'Like money for the month. Some of it may be spent. You do not call a family meeting about one coffee. You do when half of the money is gone on the third.',
    words: ['slo', 'errorbudget', 'burnrate', 'alert', 'sre', 'oncall'],
    fig: {
      state: { nines: 1 },
      acts: [
        ['Promise more', (s) => ({ nines: Math.min(3, s.nines + 1) })],
        ['Promise less', (s) => ({ nines: Math.max(0, s.nines - 1) })],
      ],
      show: (s) => {
        const [goal, may, share, say] = [
          ['99%', '7 hours', 1, 'Easy to keep. Would you buy tickets there?'],
          ['99.9%', '43 minutes', 0.3, 'Enough time for a person to wake up and repair one thing.'],
          ['99.99%', '4 minutes', 0.06, 'Too short for a person. The system has to repair itself.'],
          [
            '99.999%',
            '26 seconds',
            0.015,
            'Very expensive, and few visitors could tell the difference: their own internet fails more often than that.',
          ],
        ][s.nines];
        return {
          boxes: [
            { name: 'You promise', note: `${goal} of requests are good` },
            { name: 'So in 30 days it may be down for', note: may, meter: share * 0.79 },
          ],
          say,
        };
      },
    },
    bench: {
      title: 'The rule that may wake you',
      lead: 'Three alerts for the same shop. Send them through four kinds of nights and count how often you get up for nothing.',
      file: 'shop/monitoring/alerts.yml',
      at: { g: [0, 0], a: [1, 0], y: [2, 0] },
      wires: ['g>a', 'a>y'],
      rungs: [
        {
          name: 'The computer is busy',
          why: 'The alert that almost everyone writes first. It watches a machine. It knows nothing about visitors.',
          text: `groups:
  - name: shop
    rules:
      - alert: HighCpu
        expr: avg(rate(node_cpu_seconds_total{mode!="idle"}[5m])) > 0.8
        labels:
          severity: page
        annotations:
          summary: CPU is above 80%
`,
        },
        {
          name: 'Visitors get errors',
          why: 'Now it asks the right question. But one bad minute is enough, and by the time you have found your glasses it is over.',
          text: `groups:
  - name: shop
    rules:
      - alert: ShopErrors
        expr: |
          sum(rate(http_requests_total{code=~"5.."}[5m]))
            / sum(rate(http_requests_total[5m])) > 0.01
        labels:
          severity: page
        annotations:
          summary: More than 1% of visitors get an error
`,
        },
        {
          name: 'The promise is in danger',
          why: 'It asks how fast the budget is being used up, over an hour **and** over the last five minutes. The hour makes it calm. The five minutes make it stop when the trouble is over.',
          text: `groups:
  - name: shop
    rules:
      - record: shop:errors:ratio_5m
        expr: |
          sum(rate(http_requests_total{code=~"5.."}[5m]))
            / sum(rate(http_requests_total[5m]))
      - record: shop:errors:ratio_1h
        expr: |
          sum(rate(http_requests_total{code=~"5.."}[1h]))
            / sum(rate(http_requests_total[1h]))

      # The promise is 99.9%. This speed would use up a month of it in two days.
      - alert: ShopLosingVisitors
        expr: shop:errors:ratio_5m > 14.4 * 0.001 and shop:errors:ratio_1h > 14.4 * 0.001
        labels:
          severity: page
        annotations:
          summary: "{{ $value | humanizePercentage }} of visitors get an error"
          runbook: https://runbooks.example/shop-losing-visitors
`,
        },
      ],
      notes: [
        ['groups:', 'Rules that are checked together, once a minute or so.'],
        [
          'node_cpu',
          'How much of the CPU is not idle, over five minutes. Is that bad? It depends. A computer you pay for may well be busy.',
        ],
        ['summary: CPU', 'Imagine reading this at three in the morning. What would you do?'],
        ['alert:', 'The name that will stand on your phone.'],
        [
          'record: shop:errors:ratio_5m',
          'Calculates a number and keeps it under a name, so that the rule below is easy to read.',
        ],
        ['record: shop:errors:ratio_1h', 'The same over an hour. A short hiccup hardly shows here.'],
        [
          'code=~"5.."}[5m]))',
          'How many requests per second ended with 500 or something like it. `=~` means: matches this pattern.',
        ],
        ['code=~"5.."}[1h]))', 'The same, over an hour.'],
        [
          '/ sum(rate(',
          'Divided by all requests. Ten errors a second is little for a large shop and everything for a small one. A share is always comparable.',
        ],
        [
          '14.4',
          '`0.001` is what the promise allows: one in a thousand. `14.4` times that speed uses up the whole month in about two days. That is worth getting up for. Below it, tomorrow is soon enough. The same rule fits every busy service. With only a handful of requests an hour, a single failure would wake you.',
        ],
        ['severity', 'Who should hear about it. `page` wakes somebody. `ticket` can wait until morning.'],
        ['summary: More', 'Already better: it is about people.'],
        [
          'humanizePercentage',
          'Puts the number into the message: “5% of visitors get an error”. It is the one on the left of `and`, so the last five minutes: how bad it is now.',
        ],
        ['runbook', 'Where it says what to do first. Written on a calm day, for a tired reader.'],
      ],
      state: { night: 'none' },
      acts: [
        ['Backup makes the CPU busy', () => ({ night: 'cpu' })],
        ['One bad minute', () => ({ night: 'blip' })],
        ['5% errors, and it does not stop', () => ({ night: 'real' })],
        ['A tiny leak: 0.2% errors for days', () => ({ night: 'leak' })],
      ],
      show: (s) => {
        const n = s.night;
        const r = s.rung;
        const rings = { cpu: r === 0, blip: r === 1, real: r > 0, leak: false }[n];
        const should = n === 'real';
        const lines = {
          none: wave(48, () => 0.02),
          cpu: wave(48, (i) => (r === 0 ? (i > 14 && i < 36 ? 0.92 : 0.35) : 0.02)),
          blip: wave(48, (i) => (r === 0 ? 0.4 : i === 24 || i === 25 ? 0.9 : 0.02)),
          real: wave(48, (i) => (r === 0 ? 0.4 : i > 18 ? 0.6 : 0.02)),
          leak: wave(48, (i) => (r === 0 ? 0.4 : i > 6 ? 0.1 : 0.02)),
        };
        return {
          boxes: [
            { id: 'g', name: r === 0 ? 'CPU' : 'Share of errors', spark: lines[n] },
            {
              id: 'a',
              name: 'The rule',
              note: n === 'none' ? 'watching' : rings ? 'fires' : 'stays quiet',
              warn: rings,
            },
            {
              id: 'y',
              name: 'You',
              bad: n !== 'none' && rings !== should,
              note:
                n === 'none'
                  ? 'asleep'
                  : rings
                    ? should
                      ? 'awake, and needed'
                      : 'awake for nothing'
                    : should
                      ? 'asleep, and needed'
                      : 'asleep',
            },
          ],
          go: rings ? [['g>a'], ['a>y', 'rings', should ? null : 'bad']] : [],
          count: false,
          say: {
            none: 'Choose a night.',
            cpu:
              r === 0
                ? 'The backup runs every night at three. No visitor noticed. You did.'
                : 'The CPU was busy, visitors were fine, and nobody was woken.',
            blip:
              r === 1
                ? 'A minute of errors, long over when you sit at the computer. Tomorrow you raise the limit, and next month you miss a real one.'
                : r === 2
                  ? 'Even if one in five requests fails for a minute, that is a third of a per cent over an hour. It costs a little of the budget, and nobody has to get up.'
                  : 'It did not notice anything at all.',
            real:
              r === 0
                ? 'Every twentieth visitor gets an error, all night. The CPU is relaxed, because failing is easy work. So nobody calls you.'
                : r === 1
                  ? 'It rings, and rightly so, after about a minute.'
                  : 'It rings after about a quarter of an hour. If that is too slow for you, add a second, faster rule. Everything has a price.',
            leak:
              r === 0
                ? 'Nothing. It cannot see it.'
                : 'Too little to wake anybody, and rightly so. But at this speed the month’s budget is gone after 15 days. That is a **ticket** for tomorrow, from a slower rule.',
          }[n],
        };
      },
      goals: [
        ['Sleep through a real outage.', (s) => s.rung === 0 && s.night === 'real'],
        ['Get up for nothing with a good question.', (s) => s.rung === 1 && s.night === 'blip'],
        ['Be woken only when it counts.', (s) => s.rung === 2 && s.night === 'real'],
      ],
    },
    mix: [
      [
        'SLO or SLA?',
        'An SLO is a goal you set for yourself. An SLA is a contract with a customer, with money if you break it. Your own goal should be the stricter one.',
      ],
      [
        'Alert or dashboard?',
        'An alert says: a person must do something now. Everything else belongs on a dashboard, where it can wait until somebody looks.',
      ],
    ],
    check: [
      {
        q: 'It is the 20th, and 90% of the error budget is left. What does that suggest?',
        of: [
          [
            'You can afford more risk',
            'Yes, more frequent releases, for example. The budget works both ways: it tells you when to slow down, and when you may go faster.',
          ],
          ['Well done, so change nothing', 'Perhaps you are too careful. Unused budget is speed you did not use.'],
          ['Raise the promise to 100%', '100% would forbid every change for ever, because every change can fail.'],
        ],
        a: 0,
      },
      {
        q: 'Which of these should wake somebody?',
        of: [
          [
            'One visitor in ten cannot buy, for ten minutes now',
            'Yes. People are affected, it goes on, and somebody can do something about it.',
          ],
          [
            'One of six pods has restarted twice since midnight',
            'Kubernetes has already dealt with it. Look at it in the morning.',
          ],
          ['A disk is 70% full, and it was 60% last week', 'That is work for a weekday. There are weeks left.'],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'Explain to somebody in sales why you do not promise 100%.',
      points: [
        'Every further nine costs many times more',
        '100% would leave no room for any change',
        'Visitors’ own connections fail more often than that',
        'A budget lets us decide together how much risk to take',
      ],
      model:
        'Nobody can keep 100%, and trying would mean never changing anything again. Our visitors’ own phones drop out more often than we do. So we promise 99.9%, and use the small rest on purpose: for new features. If it runs out, we repair first.',
    },
    own: {
      needs: 'Docker, and this repository.',
      cmds: [
        [
          'cd shop/monitoring && docker run --rm -v "$PWD:/m:ro" -w /m --entrypoint promtool prom/prometheus test rules alerts.test.yml',
          'Alerts can be tested like programs. Open `alerts.test.yml`: two nights are written down there, and what should happen in each.',
        ],
        ['Change 14.4 to 1 and run it again', 'Which night fails now, and why?'],
      ],
    },
    more: [
      'Where 14.4 comes from: alerting on SLOs, in Google’s SRE Workbook',
      'https://sre.google/workbook/alerting-on-slos/',
    ],
  },
];
