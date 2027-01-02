// Stage 8. On call: what to do when it breaks, and what to write afterwards.

/** The guided incident. Its cause is a release that fails for three visitors in ten. */
export const TOGETHER = {
  events: [
    {
      at: 20,
      do: 'merge',
      author: 'mei',
      msg: 'checkout: a little more memory',
      apps: { checkout: { memLimit: 600 } },
    },
    { at: 80, do: 'merge', author: 'dana', msg: 'web 7.2.0: new checkout button', apps: { web: { image: '7.2.0' } } },
  ],
};

export const EIGHT = [
  {
    id: 'incident',
    name: 'Incidents',
    title: 'Your phone rings. What do you do first?',
    problem:
      'It is 14:02. Your phone says that visitors get errors. Your heart beats faster, and your fingers want to restart something.',
    short: 'See, stop, find, repair. End the harm first, and look for the cause afterwards.',
    is: [
      'An **incident** means: users are affected, and people are working on it. There is an order that works, and it is nearly always the same: **see, stop, find, repair**.',
      'See: who is affected, and since when? Stop: end the harm, even if you do not know the cause yet. Usually by taking back the last change. Only then find out why. The order matters because visitors do not need an explanation. They need a page.',
    ],
    like: 'When a tap has burst, you turn off the main valve first. Afterwards you look for the hole. Nobody stands in the water and studies the pipe.',
    words: ['incident', 'oncall', 'mitigate', 'rollback', 'alert'],
    fig: {
      state: { how: 'none' },
      acts: [
        ['Take back the change, then look', () => ({ how: 'stop' })],
        ['Find the cause, then repair it', () => ({ how: 'find' })],
        ['Restart things until it helps', () => ({ how: 'try' })],
      ],
      show: (s) => {
        const B = {
          none: [['', 0, 0]],
          stop: [
            ['looking', 0, 0.08, 'warn'],
            ['taking back', 0.08, 0.16, 'warn'],
            ['visitors fine', 0.16, 1, 'ok'],
            ['finding out why', 0.2, 0.6, null],
          ],
          find: [
            ['looking', 0, 0.08, 'warn'],
            ['finding out why', 0.08, 0.5, 'bad'],
            ['repairing', 0.5, 0.78, 'bad'],
            ['visitors fine', 0.78, 1, 'ok'],
          ],
          try: [
            ['restart web', 0, 0.2, 'bad'],
            ['restart database', 0.2, 0.5, 'bad'],
            ['restart all', 0.5, 0.9, 'bad'],
            ['what was it?', 0.9, 1, 'bad'],
          ],
        }[s.how];
        return {
          boxes: [
            { name: 'The next hour', bars: B, note: s.how === 'none' ? 'visitors get errors' : '' },
            {
              name: 'Visitors without a page',
              note: { none: '?', stop: 'about 10 minutes', find: 'about 47 minutes', try: 'an hour, and counting' }[
                s.how
              ],
              bad: ['find', 'try'].includes(s.how),
            },
          ],
          say: {
            none: 'Three ways to spend the next hour. A made-up example, but a typical one.',
            stop: 'You still find out why. You only do it while everything is working again, and with a calmer head.',
            find: 'Good detective work, and everybody is waiting for you.',
            try: 'Sometimes it helps. Then you know nothing, and it comes back on Thursday. And a restart destroys the evidence.',
          }[s.how],
        };
      },
    },
    hands: {
      title: 'Your first incident, together',
      intro:
        'It is real in here: the clock is running and visitors are getting errors. I tell you what to look at and why. Take your time, it will not get worse.',
      together: true,
      focus: ['web', 'catalog', 'checkout', 'db', 'git', 'argo'],
      tasks: [
        {
          say: '**See.** What exactly is the alarm saying?',
          cmd: 'alerts',
          ok: /^alerts/,
          then: 'It is about visitors, not about a machine. And it says since when: a little after 14:02.',
        },
        {
          say: '**See.** Who is affected: people who look, people who buy, or both?',
          cmd: 'slo',
          ok: /^slo/,
          then: 'Both, and about equally. So it is not the payment company, or only checkout would suffer. Look at something that everybody passes through: **web**.',
        },
        {
          say: 'How is web? Compare its AGE with that of catalog.',
          cmd: 'kubectl get pods',
          ok: /^kubectl get po/,
          then: 'All are `Running`. But web is about a minute old and catalog more than a day. **web is new.** That is the most important thing on this screen, and nothing marks it in red.',
        },
        {
          say: 'What does web itself write?',
          cmd: 'kubectl logs deploy/web',
          ok: /^kubectl logs/,
          then: 'Between the good lines: `TypeError … at CheckoutButton`. An error in the program. Do you need to understand it now? No.',
        },
        {
          say: '**What changed?** The best question of all.',
          cmd: 'git log',
          ok: /^git log/,
          then: 'Two changes. One is about checkout. The other is about web, from just before the alarm, and it speaks of a new button. Time, place and content fit.',
        },
        {
          say: '**Stop.** Take it back. You do not have to be certain: if you are wrong, you can take back the taking back.',
          cmd: 'git revert {sha:web 7.2.0}',
          ok: /^git revert/,
          then: 'A new commit that undoes Dana’s. Nothing has happened to the visitors yet. Do you remember what is missing?',
        },
        {
          say: 'Send it.',
          cmd: 'git push',
          ok: /^git push/,
          then: 'Argo CD has seen it. New copies with the old version are starting. This takes about a minute. Look at the board, and go on when it is green.',
        },
        {
          say: '**Is it really over?** Do not believe the colour. Ask.',
          cmd: 'slo',
          ok: /^slo/,
          when: (w) => w.t > 0,
          then: 'The numbers are rising. The “last minute” still contains some bad seconds, so ask twice. When both are close to 100%, you may breathe out.',
        },
      ],
      end: 'You have closed your first incident. You saw who was affected, asked what had changed, took it back and made sure. You never found out what was wrong with the button. That is for Dana, tomorrow, in daylight.',
    },
    mix: [
      [
        'What if nothing has changed?',
        'Then ask what changed outside: more visitors, a certificate, a partner, a disk that has been filling up for weeks. Something always did.',
      ],
      [
        'When do I call for help?',
        'Sooner than you want to. After ten minutes without a plan, at the latest. Nobody has ever been angry because someone called too early.',
      ],
    ],
    check: [
      {
        q: 'Errors began at 14:02. At 14:01 a harmless-looking change went out. You do not see how it could be the cause. What do you do?',
        of: [
          [
            'Take it back, and look at the numbers',
            'Yes. It costs a minute, and either it helps or you have ruled something out.',
          ],
          [
            'Leave it, and look for something that fits better',
            'In most outages, somebody has said this sentence about the change that did it.',
          ],
          [
            'Ask its author to explain it before you touch it',
            'Do ask, afterwards. Visitors are waiting for that explanation.',
          ],
        ],
        a: 0,
      },
      {
        q: 'You restarted a pod, and the errors are gone. Is the incident over?',
        of: [
          [
            'Not yet. Watch the numbers, and find out why it helped',
            'Yes. What goes away by itself comes back by itself.',
          ],
          [
            'Yes. The errors are gone, and that is what was wrong',
            'Perhaps it was only one minute of luck. You do not know what the restart changed.',
          ],
          ['Not before the manager has said that it is over', 'The visitors decide, and you can measure them.'],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'Why stop the harm before you know the cause?',
      points: [
        'Visitors are affected in every minute you search',
        'Most outages begin with a change, and taking it back is quick',
        'You can search calmly afterwards, if you keep the evidence',
      ],
      model:
        'Every minute of searching is a minute without service. Taking back the last change is quick and usually helps, even when I do not know why. The graphs will still be there afterwards, and so will the logs, if they are collected somewhere outside the pods.',
    },
    more: ['Google’s SRE book: managing incidents', 'https://sre.google/sre-book/managing-incidents/'],
  },
  {
    id: 'postmortem',
    name: 'Postmortems',
    title: 'It is over. How do you keep it from coming back?',
    problem: 'Three months later the same thing happens again. Somebody says: “Didn’t we have this before?”',
    short: 'Do not ask who made the mistake. Ask why the system let it become an outage, and change that.',
    is: [
      'After an incident you write down what happened: a **postmortem**. Not to find a guilty person. To find out why it made sense at the time, and what you will change in the **system**.',
      '“Dana made a mistake” leads nowhere: the next person will make it too. “A broken button could reach all visitors at once, and nothing stopped it” leads to a canary.',
    ],
    like: 'In aviation, near misses are reported without punishment. That is one of the reasons why flying is so safe. People who are afraid of punishment hide the interesting part.',
    words: ['postmortem', 'incident', 'canary'],
    inside: {
      title: 'Keep asking until you arrive at something you can change',
      min: 200,
      at: { q: [0, 0], a: [1, 0] },
      wires: ['q>a'],
      nodes: {
        q: { name: 'Question', note: 'Why did visitors get errors?' },
        a: { name: 'Answer', note: 'The new button crashed for some of them.' },
      },
      steps: [
        {
          say: 'The first answer is nearly always true, and nearly always useless: “then do not write bugs”.',
          go: [['q>a']],
        },
        {
          say: 'So ask again.',
          set: {
            q: { note: 'Why did the tests not find it?' },
            a: { note: 'It only crashed for events without a seating plan. No test had one.' },
          },
          go: [['q>a']],
        },
        {
          say: 'Better. There is something to do: a test. But the next bug will be a different one.',
          set: {
            q: { note: 'Why did it hit everybody at once?' },
            a: { note: 'We always release to all copies within a minute.' },
          },
          go: [['q>a']],
        },
        {
          say: 'Now it gets interesting.',
          set: {
            q: { note: 'Why did it take four minutes until somebody took it back?' },
            a: { note: 'A person had to be called, look for the change, and undo it.' },
          },
          go: [['q>a']],
          ask: {
            q: 'Which measure would have helped most, even against bugs that nobody can imagine yet?',
            of: [
              'Tell Dana to be more careful',
              'A test for events without a seating plan',
              'Release to one copy first, and go back automatically if it does worse',
            ],
            a: 2,
            why: 'The test prevents this one bug. The canary makes every future bug smaller, including those nobody has thought of. Do both. But know which of them is the lever.',
          },
        },
      ],
    },
    spot: {
      q: 'A draft of the postmortem. One line will make the next one worse. Which?',
      file: 'postmortem.md',
      text: `# 14 March: errors for 30% of visitors, 4 minutes
Who was affected: 3 in 10 visits, both looking and buying.
14:01  web 7.2.0 is released to all copies.
14:02  Alert. On call looks for recent changes.
14:06  Release taken back. Numbers normal.
Cause: Dana did not test her button properly.
What went well: the alert came within a minute or two.
To do: canary for web. Owner: Mei. By 28 March.
`,
      line: 6,
      hint: 'That line is useful. Which one makes people hide things next time?',
      why: 'It names a person where a system should stand. Dana will not write down anything honest again, and neither will anybody who reads it. Better: “The button failed for events without a seating plan. No test covers those, and releases go to all copies at once.” The last line is a good one, by the way: one action, one name, one date.',
    },
    check: [
      {
        q: 'Which “to do” is most likely to happen?',
        of: [
          ['“Canary for web. Mei. By 28 March”', 'Yes. One thing, one person, one date.'],
          ['“Everybody should be more careful with releases”', 'Nobody can finish that, and nobody will.'],
          ['“Improve the quality of our releases this year”', 'How will you know when it is done, and who does it?'],
        ],
        a: 0,
      },
      {
        q: 'An incident was over after three minutes and hardly anybody noticed. Is it worth writing about?',
        of: [
          ['Yes, half a page is enough', 'Yes. Near misses teach the same lesson for much less money.'],
          ['No, nobody lost anything', 'Nobody did, this time. The same cause can last an hour next month.'],
          [
            'Only if the boss asks for it',
            'The boss may never hear of it. The people who would learn from it are your own team.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'Why is “human error” not a cause?',
      points: [
        'People always make mistakes',
        'The question is why the system let a mistake become an outage',
        'Blame makes people silent',
      ],
      model:
        'Because people will always make mistakes, and you cannot change that. What you can change is what happens then: whether a test finds it, whether it hits one visitor or all of them, and how quickly it can be undone. And if people get blamed, they stop telling you.',
    },
    more: ['Google’s SRE book: postmortem culture', 'https://sre.google/sre-book/postmortem-culture/'],
  },
];
