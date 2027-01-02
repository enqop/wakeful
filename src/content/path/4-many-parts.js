// Stage 4. A shop of many parts: several programs, a cache and a queue.

const ok = (t) => ({ t, s: 'ok' });
const down = (t) => ({ t, s: 'crash' });

export const FOUR = [
  {
    id: 'services',
    name: 'Services',
    title: 'Why is one shop made of four programs?',
    problem:
      'The shop has grown to forty people. A mistake in the ticket emails takes down the whole site, because it is all one program.',
    short:
      'Small services can be changed and repaired alone. The price is a network between them that can be slow or gone.',
    is: [
      'So it is cut into pieces that run on their own. At Nightjar there are four: **web** builds pages, **catalog** knows the events, **checkout** sells, **worker** sends the emails. This style is called **microservices**.',
      'Each can be changed, copied and repaired alone. The price: what used to be a call inside one program is now a request over the network, and a network can be slow or gone.',
    ],
    like: 'One person who does everything, or four with one job each. Four get more done and can stand in for less. And they have to talk to each other, which is where most misunderstandings happen.',
    words: ['microservices', 'dependency', 'worker', 'grpc', 'timeout'],
    fig: {
      at: { v: [0, 0], web: [1, 0], cat: [2, 0], co: [2, 1], wo: [3, 1] },
      tall: { v: [0, 0], web: [0, 1], cat: [0, 2], co: [1, 2], wo: [1, 3] },
      wires: ['v>web', 'web>cat', 'web>co', 'co>wo'],
      min: 150,
      state: { split: false, bug: false },
      acts: [
        [(s) => (s.bug ? 'Repair the emails' : 'Break the emails'), (s) => ({ bug: !s.bug })],
        [(s) => (s.split ? 'Make it one program again' : 'Cut it into four'), (s) => ({ split: !s.split })],
      ],
      show: (s) => ({
        boxes: [
          {
            id: 'v',
            name: 'Visitors',
            out: true,
            bad: s.bug && !s.split,
            note: s.bug ? (s.split ? 'look and buy; the email is late' : 'get an error on every page') : 'look and buy',
          },
          ...(s.split
            ? [
                { id: 'web', name: 'web', chips: [ok('pages')] },
                { id: 'cat', name: 'catalog', chips: [ok('events')] },
                { id: 'co', name: 'checkout', chips: [ok('selling')] },
                { id: 'wo', name: 'worker', chips: [s.bug ? down('emails') : ok('emails')], bad: s.bug },
              ]
            : [
                {
                  id: 'web',
                  name: 'The shop',
                  bad: s.bug,
                  chips: ['pages', 'events', 'selling', 'emails'].map((x) => (s.bug ? down(x) : ok(x))),
                },
              ]),
        ],
        go: s.split
          ? [['v>web'], ['web>cat'], ['web>co'], ['co>wo', s.bug ? 'waits' : '', s.bug ? 'bad' : null]]
          : [['v>web']],
        count: false,
        say: s.bug
          ? s.split
            ? 'The emails are broken, and people still buy tickets. The damage stays where it began.'
            : 'The email code crashed, and it lives in the same program as everything else.'
          : s.split
            ? 'Four programs. More to look after, and more that can fail alone.'
            : 'One program that does everything. Simple, until something breaks.',
      }),
    },
    inside: {
      title: 'Somebody buys a ticket',
      min: 150,
      at: { v: [0, 0], web: [1, 0], co: [2, 0], db: [3, 0], pay: [2, 1], q: [3, 1], wo: [3, 2] },
      tall: { v: [0, 0], web: [0, 1], co: [0, 2], db: [1, 2], pay: [0, 3], q: [1, 3], wo: [1, 4] },
      wires: ['v>web', 'web>co', 'co>db', 'co>pay', 'co>q', 'q>wo'],
      nodes: {
        v: { name: 'Visitor', out: true, note: 'presses buy' },
        web: { name: 'web', note: '' },
        co: { name: 'checkout', note: '' },
        db: { name: 'Database', note: '' },
        pay: { name: 'Payment company', out: true, note: 'not yours' },
        q: { name: 'Queue', note: 'empty' },
        wo: { name: 'worker', note: 'waiting' },
      },
      steps: [
        { say: 'One click. Watch how many programs it touches.', hot: ['v'] },
        {
          say: '**web** knows nothing about selling. It asks **checkout**, and waits.',
          go: [
            ['v>web', 'buy'],
            ['web>co', 'an order'],
          ],
          set: { web: { note: 'waiting' } },
        },
        {
          say: '**checkout** writes the order into the database, as “not paid yet”.',
          go: [['co>db', 'new order']],
          set: { co: { note: 'waiting' }, db: { note: 'order 9551: open' } },
        },
        {
          say: 'Then it asks another company to charge the card. This takes the longest, and you control none of it.',
          go: [['co>pay', 'charge 40 €']],
          ask: {
            q: 'The payment company takes 30 seconds today instead of 0.2. Who is waiting?',
            of: [
              'Only the payment company',
              'checkout, web and the visitor, all three',
              'Nobody, computers do not wait',
            ],
            a: 1,
            why: 'Each of them has one worker standing still for those 30 seconds. With enough buyers, all workers of web are waiting, and nobody is left to show a simple page. A slow neighbour can stop programs that never talk to it.',
          },
        },
        {
          say: 'Paid. The order is marked as paid, and a note goes into a **queue**: “email this ticket”. checkout does not wait for the email.',
          go: [['co>q', 'please email']],
          set: { db: { note: 'order 9551: paid' }, q: { chips: [ok('email 9551')], note: '' }, co: { note: 'done' } },
        },
        {
          say: 'The visitor sees “thank you”. The email has not been sent yet, and that is fine.',
          go: [['web>v', 'thank you']],
          set: { web: { note: 'done' }, v: { note: 'happy' } },
        },
        {
          say: '**worker** takes the note when it has time, and sends the email. If it is broken for an hour, the notes wait.',
          go: [['q>wo', 'next one']],
          set: { q: { chips: [], note: 'empty' }, wo: { note: 'email sent' } },
        },
      ],
    },
    hands: {
      title: 'Follow one purchase through the system',
      intro: 'A **trace** writes down every step of one request, with times. Longer bars took longer.',
      focus: ['web', 'catalog', 'checkout', 'db', 'redis', 'pay'],
      tasks: [
        {
          say: 'Somebody looks at an event.',
          cmd: 'trace browse',
          ok: /^trace browse/,
          then: 'web asks catalog, catalog asks Redis. About 25 thousandths of a second in all.',
        },
        {
          say: 'Somebody buys.',
          cmd: 'trace buy',
          ok: /^trace buy/,
          then: 'Find the longest bar. It belongs to a company that is not yours.',
        },
        {
          say: 'Who has which address inside the cluster?',
          cmd: 'kubectl get svc',
          ok: /^kubectl get (svc|serv)/,
          then: 'Each program has a Service, a lasting name. web simply asks for `catalog`.',
        },
      ],
    },
    mix: [
      [
        'Is this always better?',
        'No. A small team is usually faster with one program. Cut it when parts need different care, not because it is fashionable.',
      ],
      [
        'Service or service?',
        'In Kubernetes, a Service is a name and address for pods. In everyday speech, a service is one of these programs. Both are used in the same sentence, sadly.',
      ],
    ],
    check: [
      {
        q: 'catalog is down. Which of these still works?',
        of: [
          [
            'Whatever does not need catalog',
            'Yes. Emails that wait in the queue are sent as usual, for example. So draw the map of who needs whom before you need it.',
          ],
          [
            'Everything else, since they are separate programs',
            'They are separate, and they ask each other. web needs catalog for every event page.',
          ],
          [
            'Nothing at all, since they are one shop',
            'Some parts never ask catalog. The worker goes on sending emails, for example.',
          ],
        ],
        a: 0,
      },
      {
        q: 'Four programs in a row are needed for one page. Each works 99.9% of the time. And the page?',
        of: [
          [
            'A little worse, about 99.6%',
            'Yes. Every program that is needed adds its own bad moments. More pieces means more to go wrong.',
          ],
          ['The same, 99.9%, as each has it', 'Only if all four always failed at the same moment.'],
          [
            'Better, as the work is shared',
            'Shared work helps when they can replace each other. Here all four are needed.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'What do you gain by cutting a program into four, and what do you pay?',
      points: [
        'A failure stays smaller',
        'Each part can be released and copied alone',
        'Calls go over the network, which can be slow or gone',
        'More to run and to watch',
      ],
      model:
        'A broken part no longer takes the others down, and each can be changed and copied alone. In return, the parts talk over a network that can fail, and there are four things to look after instead of one.',
    },
  },
  {
    id: 'cache',
    name: 'Cache',
    title: 'What is a cache?',
    problem:
      'Three hundred people a second look at the same concert. Each time, the database works out the same answer again. It is getting tired.',
    short:
      'A cache answers most questions, so the database only has to be big enough for the rest. Until the cache is empty.',
    is: [
      'A **cache** remembers answers for a short while. Ask it first. If it knows, the database is left in peace. If not, ask the database and tell the cache.',
      'It is fast because it is forgetful: everything lives in memory, and may be gone or out of date at any moment. **Redis** is a program that is often used for this.',
    ],
    like: 'Like the note on your fridge with the opening hours. Faster than calling the shop. Wrong if they change. And if you lose it, you call again.',
    words: ['cache', 'redis', 'hitrate', 'ttl', 'latency'],
    fig: {
      at: { v: [0, 0], c: [1, 0], r: [2, 0], db: [2, 1] },
      tall: { v: [0, 0], c: [0, 1], r: [0, 2], db: [1, 2] },
      wires: ['v>c', 'c>r', 'c>db'],
      state: { hit: 92 },
      acts: [{ slide: 'hit', label: 'Questions the cache can answer', min: 0, max: 99, say: (v) => `${v}%` }],
      show: (s) => {
        const q = Math.round((300 * (100 - s.hit)) / 100);
        const use = q / 60;
        return {
          boxes: [
            { id: 'v', name: 'Visitors', out: true, note: '300 questions a second', bad: use > 1 },
            { id: 'c', name: 'catalog' },
            { id: 'r', name: 'Redis', note: `answers ${300 - q}, each in under 1 ms` },
            { id: 'db', name: 'Database', meter: use, note: `gets ${q}. It can do 60`, bad: use > 1 },
          ],
          go: [
            ['v>c', '300/s'],
            ...(s.hit ? [['c>r', `${300 - q}/s`]] : []),
            ['c>db', `${q}/s`, use > 1 ? 'bad' : null],
          ],
          count: false,
          say:
            use > 1
              ? 'More than the database can do. Pages fail, although the cache still answers most of them.'
              : s.hit >= 90
                ? 'Move it slowly from 96 to 92 to 84. A few per cent less in the cache is **twice** the work for the database.'
                : 'The database is close to its limit. From here, small changes hurt.',
        };
      },
    },
    bench: {
      title: 'The code that asks the cache first',
      lead: 'Ten lines that you will find in almost every company. The first version of them has two holes, and both show up only when it is busy.',
      file: 'catalog.mjs',
      at: { v: [0, 0], c: [1, 0], r: [2, 0], db: [2, 1] },
      tall: { v: [0, 0], c: [0, 1], r: [0, 2], db: [1, 2] },
      wires: ['v>c', 'c>r', 'c>db'],
      rungs: [
        {
          name: 'No cache',
          why: 'Every visitor costs the database one query.',
          text: `export async function event(id) {
  return db.query('select * from events where id = $1', [id]);
}
`,
        },
        {
          name: 'Ask the cache first',
          why: 'The usual pattern. It has a name: cache-aside.',
          text: `export async function event(id) {
  const known = await cache.get(\`event:\${id}\`);
  if (known) return JSON.parse(known);

  const fresh = await db.query('select * from events where id = $1', [id]);
  await cache.set(\`event:\${id}\`, JSON.stringify(fresh), { EX: 300 });
  return fresh;
}
`,
        },
        {
          name: 'And when it is busy',
          why: 'If a thousand people want the same missing answer, only one question goes to the database. And if the cache is broken, the site is slower, not down.',
          text: `const asking = new Map();

export async function event(id) {
  const known = await cache.get(\`event:\${id}\`).catch(() => null);
  if (known) return JSON.parse(known);

  if (!asking.has(id)) {
    asking.set(id, load(id).finally(() => asking.delete(id)));
  }
  return asking.get(id);
}

async function load(id) {
  const fresh = await db.query('select * from events where id = $1', [id]);
  const seconds = 270 + Math.round(Math.random() * 60);
  cache.set(\`event:\${id}\`, JSON.stringify(fresh), { EX: seconds }).catch(() => {});
  return fresh;
}
`,
        },
      ],
      notes: [
        ['const asking', 'Remembers which questions are on their way to the database right now.'],
        ['.catch(() => null)', 'If the cache does not answer, act as if it did not know.'],
        ['cache.get', 'Ask the cache first. It usually knows.'],
        ['if (known)', 'It knew. The database never hears about this visitor.'],
        ['if (!asking.has', 'Is somebody already asking this? Then do not ask a second time.'],
        ['asking.set(id', 'I am the first. The others will wait for my answer. When it is there, forget about it.'],
        ['return asking.get', 'Everybody gets the same answer.'],
        ['const fresh', 'It did not know. Ask the one who does.'],
        [
          '270 +',
          'Between 270 and 330 seconds. With exactly 300 for all, a thousand answers that were stored together would also run out together.',
        ],
        [
          'cache.set',
          'Tell the cache, and let it forget after about five minutes. `EX` is the TTL in seconds. That is also how long a changed price can stay wrong.',
        ],
        ['export async', 'Called once for every visitor who looks at an event.'],
      ],
      state: { ev: 'calm' },
      acts: [
        ['1,000 people open the same event', () => ({ ev: 'rush' })],
        ['The same, a second later', () => ({ ev: 'again' })],
        ['Switch the cache off', () => ({ ev: 'off' })],
      ],
      show: (s) => {
        const r = s.rung;
        const q =
          s.ev === 'calm'
            ? 0
            : r === 0
              ? 1000
              : s.ev === 'off'
                ? r === 1
                  ? 0
                  : 1
                : s.ev === 'again'
                  ? 0
                  : r === 1
                    ? 1000
                    : 1;
        const err = s.ev === 'off' && r === 1;
        return {
          boxes: [
            {
              id: 'v',
              name: 'Visitors',
              out: true,
              note:
                s.ev === 'calm'
                  ? 'about to arrive'
                  : err
                    ? 'all get an error'
                    : q > 100
                      ? 'most give up'
                      : 'get the page',
              bad: err || q > 100,
            },
            { id: 'c', name: 'catalog', note: err ? 'cannot reach the cache, and gives up' : '', bad: err },
            {
              id: 'r',
              name: 'Redis',
              dim: r === 0,
              bad: s.ev === 'off' && r > 0,
              note:
                r === 0
                  ? 'not used'
                  : s.ev === 'off'
                    ? 'off'
                    : s.ev === 'again'
                      ? 'knows the answer'
                      : s.ev === 'rush'
                        ? 'does not know it yet'
                        : 'empty',
            },
            {
              id: 'db',
              name: 'Database',
              note: `${q.toLocaleString('en')} ${q === 1 ? 'query' : 'queries'}`,
              meter: q > 100 ? 1 : q ? 0.05 : 0,
              bad: q > 100,
            },
          ],
          go:
            s.ev === 'calm'
              ? []
              : [
                  ['v>c', '1,000'],
                  ...(q
                    ? [['c>db', q.toLocaleString('en'), q > 100 ? 'bad' : null]]
                    : r && !err
                      ? [['c>r', 'all of them']]
                      : []),
                ],
          count: false,
          say:
            s.ev === 'calm'
              ? 'A show has just been announced. Nobody has asked for it yet.'
              : err
                ? 'The cache was meant to help. Now the shop cannot live without it: `await cache.get` fails, and nobody catches it.'
                : s.ev === 'off' && r === 2
                  ? 'Without the cache, each copy of catalog still asks only once at a time. Slower, and it works.'
                  : q > 100
                    ? r
                      ? 'All thousand looked in the cache in the same instant, and it was empty for all of them. This is called a **stampede**.'
                      : 'One query for each.'
                    : q === 1
                      ? 'One asked, 999 waited for the same answer.'
                      : 'Nobody disturbed the database.',
        };
      },
      goals: [
        ['Make a thousand visitors cost nothing at all.', (s) => s.rung > 0 && s.ev === 'again'],
        ['Cause a stampede, although there is a cache.', (s) => s.rung === 1 && s.ev === 'rush'],
        ['Survive without the cache.', (s) => s.rung === 2 && s.ev === 'off'],
      ],
    },
    mix: [
      [
        'Cache or database?',
        'The database is the truth. The cache is a copy that may be old or gone. If losing it would lose data, it is not a cache.',
      ],
      [
        'Why not cache everything for a day?',
        'Then a wrong price stays wrong for a day. How old may this answer be? That is a question about your business, not about computers.',
      ],
    ],
    check: [
      {
        q: 'The hit rate falls from 95% to 90%. What does the database feel?',
        of: [
          [
            'Twice the work',
            'Yes. Misses went from 5 in a hundred to 10 in a hundred, and only misses reach the database.',
          ],
          ['About 5% more work', 'Look at what misses, not at what hits. The misses went from 5 in a hundred to 10.'],
          [
            'Nothing, 90% is still a good rate',
            'It is a good rate, and still every miss is a query. There are now twice as many of them.',
          ],
        ],
        a: 0,
      },
      {
        q: 'Somebody wants to empty the cache at noon to correct one wrong price. What do you say?',
        of: [
          [
            '“Delete only that one entry”',
            'Yes. The next visitor fetches the right price, and all other pages still come from the cache.',
          ],
          [
            '“Fine, it fills itself again in a minute”',
            'It does, from the database, with every visitor at once. That minute can bring the database down.',
          ],
          [
            '“Fine, but restart the database first”',
            'Then both are empty, and the database starts with the hardest minute of its day.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'Why can a cache make a system both faster and more fragile?',
      points: [
        'Most questions never reach the database',
        'So the database is sized for the few that do',
        'If the cache is empty, all of them arrive at once',
      ],
      model:
        'The cache keeps nine in ten questions away from the database, so nobody notices that the database could not handle all ten. When the cache is suddenly empty, all ten arrive, and the database falls over.',
    },
  },
  {
    id: 'queue',
    name: 'Queue',
    title: 'What is a queue?',
    problem:
      'After each purchase the shop sends an email. The email company is slow today, and every buyer stares at a spinning wheel.',
    short: 'A queue turns a rush into a longer line instead of an error. Nobody sees that line unless you watch it.',
    is: [
      'Not everything has to be done while somebody waits. checkout writes a note, “email this ticket”, puts it in a **queue**, and says thank you. A **worker** takes the notes one by one.',
      'The two no longer have to work at the same time or at the same speed. A sudden rush becomes a longer line instead of an error.',
    ],
    like: 'Like order slips in a kitchen. The waiter pins one up and goes back to the guests. But a line can also grow without anybody in the dining room noticing.',
    words: ['queue', 'message', 'worker', 'saturation'],
    fig: {
      at: { co: [0, 0], q: [1, 0], w: [2, 0], m: [2, 1] },
      tall: { co: [0, 0], q: [0, 1], w: [0, 2], m: [0, 3] },
      wires: ['co>q', 'q>w', 'w>m'],
      state: { n: 0, w: 1, on: true },
      acts: [
        [
          'Sell 6 tickets',
          (s) => ({ n: Math.min(24, s.n + 6) }),
          (s) => (s.on ? { n: Math.max(0, s.n - 2 * s.w) } : {}),
        ],
        ['Wait a moment', (s) => (s.on ? { n: Math.max(0, s.n - 2 * s.w) } : { waited: true })],
        [(s) => (s.on ? 'Stop the worker' : 'Start the worker'), (s) => ({ on: !s.on, waited: false })],
        [(s) => (s.w === 1 ? 'Three workers' : 'One worker'), (s) => ({ w: s.w === 1 ? 3 : 1 })],
      ],
      show: (s) => ({
        boxes: [
          { id: 'co', name: 'checkout', note: 'says thank you at once' },
          {
            id: 'q',
            name: 'Queue',
            read: `${s.n} waiting`,
            chips: Array.from({ length: s.n }, () => ({ t: '', s: 'start' })),
            warn: s.n > 11,
            bad: s.n > 17,
            note: s.n ? '' : 'empty',
          },
          {
            id: 'w',
            name: s.w > 1 ? 'Workers' : 'Worker',
            chips: Array.from({ length: s.w }, () => (s.on ? ok('') : down(''))),
            note: s.on ? `${2 * s.w} at a time` : 'stopped',
            bad: !s.on,
          },
          {
            id: 'm',
            name: 'Buyers',
            out: true,
            note: s.n > 11 ? 'where is my ticket?' : 'get their email',
            bad: s.n > 11,
          },
        ],
        go: [
          ['co>q', 'a note'],
          ...(s.on && s.n
            ? [
                ['q>w', 'next'],
                ['w>m', 'email'],
              ]
            : []),
        ],
        count: false,
        say: !s.on
          ? s.n
            ? 'The shop looks perfect: pages are fast, no errors. And nobody gets a ticket. **Watch how old the oldest note is.** Nothing else will tell you.'
            : 'The worker has stopped. Sell something, and look for an error.'
          : s.n > 11
            ? 'The line grows faster than it is worked off. Nothing is lost, everything is late.'
            : s.n
              ? 'A few are waiting. They will be done in a moment.'
              : 'All done. The worker is waiting for the next note.',
      }),
    },
    bench: {
      title: 'The worker, and the moment it dies',
      lead: 'Taking a note, doing the work, throwing the note away: three steps, and a crash can fall between any two of them. The order decides whether you lose a ticket or send it twice.',
      file: 'worker.mjs',
      at: { q: [0, 0], w: [1, 0], m: [2, 0] },
      wires: ['q>w', 'w>m'],
      rungs: [
        {
          name: 'Throw away first',
          why: 'Looks tidy. A crash after the first line loses the ticket.',
          text: `while (true) {
  const message = await queue.receive();
  await queue.delete(message);
  await email(message.order);
}
`,
        },
        {
          name: 'Throw away last',
          why: 'Now nothing gets lost. The queue hides the note while you work, and shows it again if you never come back. But the same note may arrive twice.',
          text: `while (true) {
  const message = await queue.receive();
  await email(message.order);
  await queue.delete(message);
}
`,
        },
        {
          name: 'Twice does no harm',
          why: 'You cannot promise “exactly once”. You can make sure that a second time changes nothing. And a note that always fails is set aside, so that the rest can go on.',
          text: `while (true) {
  const message = await queue.receive();
  if (message.tries > 5) {
    await deadLetters.send(message);
  } else {
    await email(message.order, { idempotencyKey: message.order.id });
  }
  await queue.delete(message);
}
`,
        },
      ],
      notes: [
        ['while (true)', 'For ever: take one, do it, take the next.'],
        [
          'queue.receive',
          'Takes the next note, or waits for one. The queue does not throw it away yet. It hides it from others for a while.',
        ],
        [
          'idempotencyKey',
          'The order’s number goes with it. If the email company sees the same number again, it does nothing. Something you can safely do twice is called **idempotent**.',
        ],
        ['await email', 'The actual work. It can take a while, and it can fail.'],
        ['queue.delete', 'Done. The queue may forget it.'],
        ['tries > 5', 'This one has failed five times. It will fail a sixth time.'],
        [
          'deadLetters',
          'Put it aside, in a queue for problems. A person looks at it later. Watch the length of that one, too.',
        ],
      ],
      state: { ev: 'none' },
      acts: [
        ['Crash after the first step', () => ({ ev: 'mid' })],
        ['Crash after the second step', () => ({ ev: 'late' })],
        ['A note that always crashes it', () => ({ ev: 'poison' })],
        ['No crash', () => ({ ev: 'none' })],
      ],
      show: (s) => {
        const r = s.rung;
        const lost = s.ev === 'late' && r === 0;
        const twice = s.ev === 'late' && r === 1;
        const stuck = s.ev === 'poison' && r === 1;
        const gone = s.ev === 'poison' && r === 0;
        return {
          boxes: [
            {
              id: 'q',
              name: 'Queue',
              bad: stuck,
              chips: stuck ? [down('broken note'), { t: 'Ana', s: 'start' }, { t: 'Ben', s: 'start' }] : [],
              note: stuck
                ? 'the broken one comes back again and again'
                : s.ev === 'poison' && r === 2
                  ? 'empty; the broken one was set aside'
                  : lost || gone
                    ? 'empty'
                    : s.ev === 'none'
                      ? 'empty'
                      : 'showed the note again, now empty',
            },
            {
              id: 'w',
              name: 'worker',
              bad: stuck,
              note:
                s.ev === 'none' ? 'sent 1 email' : stuck ? 'crashes, starts, crashes' : 'crashed, and started again',
            },
            {
              id: 'm',
              name: 'Ana',
              out: true,
              bad: lost || stuck,
              warn: twice,
              note: lost
                ? 'never gets her ticket'
                : twice
                  ? 'gets it twice'
                  : stuck
                    ? 'is still waiting'
                    : 'has her ticket',
            },
          ],
          go:
            lost || stuck
              ? [['q>w', '', 'bad']]
              : [
                  ['q>w', 'note'],
                  ['w>m', 'ticket'],
                ],
          count: false,
          say: lost
            ? 'The note was already thrown away when the worker died. Nobody will ever know, except Ana.'
            : twice
              ? 'The email was sent, then the worker died before it could throw the note away. So the note came back. Annoying for an email. For a payment, much worse.'
              : stuck
                ? 'Without a limit, one broken note stops everybody behind it, because each worker that picks it up dies.'
                : gone
                  ? 'The broken note was thrown away before anybody looked at it. The queue moves on, and one ticket is missing.'
                  : s.ev === 'poison'
                    ? 'Five tries, then aside. The others were served, and somebody can look at the broken one tomorrow.'
                    : s.ev === 'mid'
                      ? r === 0
                        ? 'It died right after taking the note, before throwing it away. The note came back. This time you were lucky. Try the other moment.'
                        : 'It had taken the note and done nothing yet. The queue showed it again to the next worker.'
                      : s.ev === 'late'
                        ? 'The note came back and was sent again, with the same number. The email company recognised it. One ticket.'
                        : 'Everything went well. That proves nothing about the code.',
        };
      },
      goals: [
        ['Lose Ana’s ticket.', (s) => s.rung === 0 && s.ev === 'late'],
        ['Send it twice.', (s) => s.rung === 1 && s.ev === 'late'],
        ['Survive all three accidents.', (s) => s.rung === 2 && s.ev === 'poison'],
      ],
    },
    mix: [
      [
        'Cache or queue?',
        'A cache is for reading: it saves you asking again. A queue is for doing: it lets you do it later.',
      ],
    ],
    check: [
      {
        q: 'Which of these belongs in a queue?',
        of: [
          ['Making a PDF of the ticket', 'Yes. It takes a while, and nobody has to watch.'],
          ['Checking whether the seat is still free', 'The visitor needs to know that right now, before they pay.'],
          ['Showing the front page', 'Somebody is looking at an empty screen until it is there.'],
        ],
        a: 0,
      },
      {
        q: 'All pages are fast, there are no errors, and customers write that they have no ticket. Where do you look?',
        of: [
          [
            'At the age of the oldest message',
            'Yes, in the queue. Work in the background fails in silence: no page is slow, and no visitor sees an error.',
          ],
          [
            'At the load balancer in front of the shop',
            'It is doing fine, as the fast pages show. The ticket is sent later, by a program behind the queue.',
          ],
          ['At the CPU of the web pods', 'web finished its part long ago: it put a message in the queue and answered.'],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'What does a queue change about failure?',
      points: [
        'The sender does not wait and does not fail',
        'Work is late instead of lost',
        'Nobody sees the problem unless you watch the queue',
      ],
      model:
        'If the worker is broken, checkout does not notice and people can go on buying. The work waits instead of failing. The danger is that nobody notices, because no visitor gets an error. So you have to watch how old the oldest message is.',
    },
  },
];
