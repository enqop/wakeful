// Stage 1. One computer: what a server is, how a visitor reaches it, what runs
// on it, and where it remembers things.

const ok = (t) => ({ t, s: 'ok' });
const down = (t) => ({ t, s: 'crash' });

export const ONE = [
  {
    id: 'server',
    name: 'Server',
    title: 'What is a server?',
    problem: 'You want to sell concert tickets online. Somebody’s phone asks for a page, and something has to answer.',
    short: 'A website is a program on a computer that stays switched on, waits for requests and answers them.',
    is: [
      'A **server** is a computer that waits for questions and answers them. The question is called a **request**, the answer a **response**. The program that answers is often called a server too.',
      'There is nothing magic about it. Your laptop could do it, as long as it stayed switched on.',
    ],
    like: 'Like a ticket counter: it is open, people come with a question, and each one leaves with an answer. Unlike a counter, thousands of people can come at the same time.',
    words: ['request', 'response', 'client', 'production'],
    fig: {
      at: { you: [0, 0], pc: [1, 0] },
      wires: ['you>pc'],
      state: { on: true },
      acts: [[(s) => (s.on ? 'Switch the computer off' : 'Switch it on again'), (s) => ({ on: !s.on })]],
      show: (s) => ({
        boxes: [
          { id: 'you', name: 'Visitors', out: true, bad: !s.on, note: s.on ? 'get their page' : 'get an error' },
          {
            id: 'pc',
            name: 'Your computer',
            bad: !s.on,
            chips: s.on ? [ok('ticket shop')] : [],
            note: s.on ? 'answers requests' : 'off',
          },
        ],
        go: s.on ? [['you>pc', 'requests']] : [['you>pc', 'no answer', 'bad']],
        say: s.on
          ? 'One computer, one program, happy visitors.'
          : 'One computer was off, so the whole shop was closed. Most of what you will learn here exists because of this moment.',
      }),
    },
    inside: {
      title: 'One question and its answer',
      at: { phone: [0, 0], shop: [1, 0], mem: [2, 0] },
      wires: ['phone>shop', 'shop>mem'],
      nodes: {
        phone: { name: 'A phone', out: true, note: 'somebody taps a link' },
        shop: { name: 'Ticket shop', note: 'waiting' },
        mem: { name: 'What it knows', lines: ['The Night Herons', 'tonight', '120 seats left'] },
      },
      steps: [
        { say: 'A program on your computer is running. It does nothing yet. It waits.', hot: ['shop'] },
        {
          say: 'Somebody taps a link. Their phone sends a request over the internet. It is only text: what they want, and from whom.',
          go: [['phone>shop', 'GET /  please']],
        },
        {
          say: 'The program reads the text and looks up what it needs to answer.',
          set: { shop: { note: 'reading the question' } },
          go: [['shop>mem', 'how many seats?']],
        },
        {
          say: 'It writes the answer and sends it back. The phone turns that text into a page.',
          set: { shop: { note: 'answered in 2 ms' }, phone: { note: 'shows the page' } },
          go: [['shop>phone', '120 seats left']],
          ask: {
            q: 'The answer has been sent. What does the program do now?',
            of: [
              'It stops, because its work is done',
              'It waits for the next request',
              'It stays connected to that phone for ever',
            ],
            a: 1,
            why: 'A server is a loop: wait, answer, wait. It should run for months. Keeping it running is a large part of the job you are learning.',
          },
        },
      ],
    },
    check: [
      {
        q: 'Which of these is a server?',
        of: [
          [
            'A program on your laptop that answers your phone',
            'Yes. Size does not matter, and neither does where it stands. It waits and it answers, so it is a server.',
          ],
          [
            'The browser on your phone, because it shows the page',
            'The browser asks. That makes it the client. Showing what came back is still the client’s part.',
          ],
          [
            'The cable between them, because everything passes through it',
            'The cable only carries the question and the answer. It does not answer anything itself.',
          ],
        ],
        a: 0,
      },
      {
        q: 'Your shop runs on one computer. You restart that computer to install an update. What do visitors notice?',
        of: [
          [
            'The shop is closed until it is back',
            'Yes. While it restarts, no program is there to answer. This is why later you will run more than one copy.',
          ],
          [
            'Nothing, because updates happen in the background',
            'Downloading one can. A restart cannot: every program on the computer stops, the shop too.',
          ],
          [
            'Pages are slower for a minute, but they still arrive',
            'Slower would need somebody to answer. For that minute nobody does.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'A friend asks: “Where is a website when I am not looking at it?” What do you say?',
      points: [
        'It is a program that is running on some computer',
        'It waits for requests and answers each one',
        'If that computer is off, there is no website',
      ],
      model:
        'It is a program running on a computer somewhere, waiting. When you open the page, your phone asks that program a question and it sends the page back. If the computer is off, nobody answers, and the site is down.',
    },
  },
  {
    id: 'network',
    name: 'Network',
    title: 'How does a request find your computer?',
    problem:
      'A visitor in Lisbon types `shop.example`. There are billions of computers. How does the question reach yours?',
    short:
      'DNS turns the name into a number, a port picks the program, and TLS proves who answers. Only then the request is sent.',
    is: [
      'Every computer on a network has a number, its **IP address**. People remember names, computers need numbers, so there is a phone book in between: **DNS**.',
      'One computer runs many programs, so the address alone is not enough. Each program listens at a numbered door, a **port**. Websites use port 443.',
    ],
    like: 'The IP address is the building, the port is the door inside it, and DNS is the phone book. Unlike a printed phone book, an answer from DNS says how long you may remember it. That is its **TTL**.',
    words: ['dns', 'ttl', 'ip', 'port', 'tcp', 'tls', 'firewall', 'refused'],
    fig: {
      at: { you: [0, 0], dns: [1, 0], fw: [1, 1], shop: [2, 1] },
      wires: ['you>dns', 'you>fw', 'fw>shop'],
      state: { name: true, open: true, runs: true },
      acts: [
        [(s) => (s.name ? 'Delete the DNS entry' : 'Restore the DNS entry'), (s) => ({ name: !s.name })],
        [(s) => (s.open ? 'Close the firewall' : 'Open the firewall'), (s) => ({ open: !s.open })],
        [(s) => (s.runs ? 'Stop the program' : 'Start the program'), (s) => ({ runs: !s.runs })],
      ],
      show: (s) => ({
        boxes: [
          {
            id: 'you',
            name: 'Visitor',
            out: true,
            bad: !(s.name && s.open && s.runs),
            note: !s.name
              ? 'could not resolve host'
              : !s.open
                ? 'waits… and gives up'
                : !s.runs
                  ? 'connection refused'
                  : 'gets the page',
          },
          {
            id: 'dns',
            name: 'DNS',
            bad: !s.name,
            lines: [s.name ? 'shop.example\n→ 203.0.113.24' : 'shop.example\n→ ?'],
          },
          { id: 'fw', name: 'Firewall', bad: !s.open, note: s.open ? 'port 443 is open' : 'drops everything' },
          {
            id: 'shop',
            name: '203.0.113.24',
            bad: !s.runs,
            chips: s.runs ? [ok('shop, port 443')] : [],
            note: s.runs ? '' : 'the computer is on, the program is not',
          },
        ],
        go: !s.name
          ? [['you>dns', 'where is it?', 'bad']]
          : !s.open
            ? [['you>fw', 'no answer at all', 'bad']]
            : !s.runs
              ? [['you>fw'], ['fw>shop', 'refused, at once', 'bad']]
              : [['you>fw'], ['fw>shop', 'port 443']],
        count: false,
        say: !s.name
          ? 'No number for that name. The visitor’s computer does not even try to connect.'
          : !s.open
            ? 'The firewall throws the question away and says nothing. The visitor waits until they give up. **Silence usually means a firewall or a dead machine.**'
            : !s.runs
              ? 'The computer answers for itself: nobody listens at that door. **Refused, at once, means the machine is fine and the program is not.**'
              : 'Name, address, door, program. All four have to work. Break them one at a time and compare the errors.',
      }),
    },
    inside: {
      title: 'What happens in the first 50 milliseconds',
      at: { you: [0, 0], dns: [1, 0], shop: [2, 0], tl: [0, 1] },
      tall: { you: [0, 0], dns: [0, 1], shop: [0, 2], tl: [0, 3] },
      wires: ['you>dns', 'you>shop'],
      nodes: {
        you: { name: 'Browser', out: true, note: 'knows only a name' },
        dns: { name: 'DNS', note: 'knows the number' },
        shop: { name: 'The shop', read: 'port 443', note: 'waiting' },
        tl: { name: 'Time used', bars: [['so far', 0, 0.01]] },
      },
      steps: [
        { say: 'You press Enter. The browser has a name and needs a number.', hot: ['you'] },
        {
          say: '**DNS.** It asks, gets a number, and keeps it for as long as the TTL says. The next page on the same site skips this step.',
          go: [['you>dns', 'shop.example?']],
          set: { you: { note: 'has 203.0.113.24, for 60 s' }, tl: { bars: [['DNS', 0, 0.2]] } },
        },
        {
          say: '**TCP.** The two computers agree to talk: hello, hello back, good. From now on everything arrives in order and nothing gets lost unnoticed.',
          go: [['you>shop', 'hello?']],
          set: {
            shop: { note: 'connected' },
            tl: {
              bars: [
                ['DNS', 0, 0.2],
                ['TCP', 0.2, 0.42],
              ],
            },
          },
        },
        {
          say: '**TLS.** The shop shows its certificate, a signed proof of its name, and both agree on a secret. This is the lock next to the address.',
          go: [['shop>you', 'certificate']],
          set: {
            shop: { note: 'connected, encrypted' },
            tl: {
              bars: [
                ['DNS', 0, 0.2],
                ['TCP', 0.2, 0.42],
                ['TLS', 0.42, 0.66],
              ],
            },
          },
          ask: {
            q: 'The certificate ran out last night. The shop itself is healthy. What do visitors see?',
            of: [
              'The page, a little slower',
              'A full-page warning from their browser',
              'An error page made by the shop',
            ],
            a: 1,
            why: 'The browser refuses before it has asked the shop anything. So the shop’s own logs show no error at all. They show nothing. Remember that: silence in the logs is a clue.',
          },
        },
        {
          say: '**HTTP.** Only now does the browser ask for the page. Three of the four steps happened before your program heard a word.',
          go: [['you>shop', 'GET /']],
          set: {
            tl: {
              bars: [
                ['DNS', 0, 0.2],
                ['TCP', 0.2, 0.42],
                ['TLS', 0.42, 0.66],
                ['your program', 0.66, 1, 'ok'],
              ],
            },
          },
        },
      ],
    },
    mix: [
      [
        'Refused or timed out?',
        'Refused: somebody answered “no”. The machine is reachable, the program is not listening. Timed out: nobody answered. Think of a firewall, a wrong address or a machine without power.',
      ],
      [
        'DNS or IP address?',
        'The name can stay the same for years while the number behind it changes. That is how you move a site to another computer.',
      ],
    ],
    check: [
      {
        q: '`curl https://shop.example` says “connection refused” immediately. Where do you look first?',
        of: [
          [
            'At the program on that computer',
            'Yes. The machine answered, and nobody listens at that port. The program has stopped, or it listens somewhere else.',
          ],
          [
            'At the DNS entry, which may point to the wrong place',
            'DNS gave you a number, and a computer at that number answered. Without a number there would have been nobody to refuse you.',
          ],
          [
            'At the firewall, which may be blocking the port',
            'Most firewalls say nothing at all. You would be waiting, not refused.',
          ],
        ],
        a: 0,
      },
      {
        q: 'You move the shop to a new computer and change the DNS entry. Its TTL was one day. What happens?',
        of: [
          [
            'For up to a day, some visitors go to the old computer',
            'Yes. They remember the old answer until its time is up. So lower the TTL a day before you move, and keep the old computer running for a while.',
          ],
          [
            'Everybody goes to the new computer as soon as you save',
            'Nobody tells their computers that the answer changed. They use what they remember, for up to a day.',
          ],
          [
            'For a day the name does not work, until the change is known',
            'The name works all the time. Some people just get the old number.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'Explain what happens between typing an address and the shop’s program hearing about it.',
      points: [
        'DNS turns the name into a number',
        'A connection is opened to that address and a port',
        'TLS proves who it is and encrypts',
        'Only then the request is sent',
      ],
      model:
        'The browser asks DNS for the number behind the name. It opens a connection to that address, at port 443. The two sides agree on encryption, and the shop proves who it is with its certificate. Then the browser sends its request.',
    },
    own: {
      needs: 'Any computer. On Windows, use WSL or Git Bash.',
      cmds: [
        [
          'curl -v https://example.com/ -o /dev/null',
          'Read it from the top: the address it found, the connection, the certificate, then the request (lines with >) and the answer (lines with <).',
        ],
        ['curl http://localhost:9', 'Refused, at once. Your own computer says that nobody listens there.'],
        ['curl -m 5 http://10.255.255.1', 'Silence. After five seconds curl gives up.'],
      ],
    },
    more: [
      'MDN: how the web works',
      'https://developer.mozilla.org/en-US/docs/Learn_web_development/Getting_started/Web_standards/How_the_web_works',
    ],
  },
  {
    id: 'http',
    name: 'HTTP',
    title: 'What do they say to each other?',
    problem: 'The connection is open. Now both sides need a common language, so that any browser can talk to any shop.',
    short: 'Every answer starts with a status code. It says whether it worked, and whose side the problem is on.',
    is: [
      '**HTTP** is that language, and you can read it as plain text. (Newer versions pack the same words more tightly.) A request says what to do and with what: `GET /` means “show me the front page”, `POST /buy` means “do something: buy”.',
      'The answer starts with a **status code**. It is the first thing to look at when something is wrong, because it says whose problem it is.',
    ],
    like: 'Like a form with fixed fields. The first number of the code is the short version: **2** fine, **3** look over there, **4** you asked wrongly, **5** I broke.',
    words: ['http', 'status', 'api', 'latency', 'log'],
    bench: {
      title: 'The shop’s program',
      lead: 'This is the whole ticket shop. Send it requests and see which line answers. Then compare the three versions.',
      file: 'shop/shop.mjs',
      at: { you: [0, 0], shop: [1, 0], out: [1, 1] },
      wires: ['you>shop', 'shop>out'],
      rungs: [
        {
          name: 'It answers',
          why: 'Five lines are enough to be a server. It gives the same answer to every question, even to nonsense.',
          text: `import { createServer } from 'node:http';

createServer((request, response) => {
  response.end('The Night Herons, tonight.\\n');
}).listen(8080);
`,
        },
        {
          name: 'It listens',
          why: 'Now it reads what is asked, sells tickets, and says so when it has no such page. The marked lines are new.',
          text: `import { createServer } from 'node:http';

let seats = 120;

createServer((request, response) => {
  const what = \`\${request.method} \${request.url}\`;
  if (what === 'GET /') {
    response.end(\`The Night Herons, tonight. \${seats} seats left.\\n\`);
  } else if (what === 'POST /buy') {
    seats = seats - 1;
    response.writeHead(201).end('One ticket for you.\\n');
  } else {
    response.writeHead(404).end('There is no such page.\\n');
  }
}).listen(8080);
`,
        },
        {
          name: 'You can run it for years',
          why: 'You do not need to read all of this yet. Press the lines you are curious about. What was added sells no ticket. It is there for whoever looks after the shop: is it well, what is it doing, and how does it stop without dropping anybody?',
          text: `import { createServer } from 'node:http';
import { openStore } from './store.mjs';

const { PORT = 8080, DATABASE_URL, VERSION = 'dev' } = process.env;
const store = await openStore(DATABASE_URL);
const answers = {}; // how many of each kind, for /metrics
let closing = false;

const log = (line) => console.log(JSON.stringify({ at: new Date(), version: VERSION, ...line }));

async function answer(what) {
  if (what === 'GET /') return [200, \`The Night Herons, tonight. \${await store.left()} seats left.\\n\`];
  if (what === 'POST /buy') return (await store.sell()) ? [201, 'One ticket for you.\\n'] : [409, 'Sold out.\\n'];
  if (what === 'GET /livez') return [200, 'alive\\n'];
  if (what === 'GET /readyz') return closing ? [503, 'closing\\n'] : [200, 'ready\\n'];
  if (what === 'GET /metrics') return [200, metrics()];
  return [404, 'There is no such page.\\n'];
}

const metrics = () =>
  ['# TYPE http_requests_total counter']
    .concat(Object.entries(answers).map(([code, n]) => \`http_requests_total{code="\${code}"} \${n}\`))
    .join('\\n') + '\\n';

const server = createServer(async (request, response) => {
  const began = performance.now();
  const what = \`\${request.method} \${request.url}\`;
  let code = 500;
  let text = 'Something broke on our side.\\n';
  try {
    [code, text] = await answer(what);
  } catch (error) {
    log({ level: 'error', what, error: error.message });
  }
  response.writeHead(code, { 'content-type': 'text/plain' }).end(text);
  if (/livez|readyz|metrics/.test(what)) return; // robots, not visitors
  answers[code] = (answers[code] ?? 0) + 1;
  log({ level: 'info', what, code, ms: Math.round(performance.now() - began) });
});

server.listen(PORT, () => log({ level: 'info', what: \`listening on \${PORT}\` }));

process.on('SIGTERM', () => {
  closing = true; // say "not ready", so that no new visitors are sent here
  setTimeout(() => server.close(() => store.close()), 5000); // then finish the ones we have
});
`,
        },
      ],
      notes: [
        ["from 'node:http'", 'Borrows the part of Node.js that speaks HTTP. You do not have to write that yourself.'],
        [
          'openStore',
          'Where the seats are counted. In the last version that is no longer the program’s own memory. The database lesson shows why.',
        ],
        [
          'process.env',
          'Settings come from outside the program. So the same program can run on your laptop and in production.',
        ],
        ['const answers', 'Counts answers by status code. Monitoring reads this later.'],
        ['let closing', 'Remembers whether this copy is about to stop.'],
        ['const log', 'Writes one line for each thing that happened, in a form that other programs can search.'],
        [
          'let seats',
          'The number of seats lives in the program’s memory. Think about what happens to it when the program restarts.',
        ],
        [
          'const what =',
          'Puts the two important parts of the request together: what to do, and with what. For example `GET /`.',
        ],
        ["=== 'GET /')", 'Somebody wants to look. Looking changes nothing.'],
        [
          "=== 'POST /buy')",
          'Somebody wants to buy. This changes something, so it is a POST and not a GET. `409` in the last version means: a good question, but there are no seats left.',
        ],
        ['seats = seats - 1', 'One seat fewer. Nothing stops this from going below zero. The last version fixes that.'],
        ['writeHead(201)', '`201` means: done, and something new was made.'],
        ['404', '`404` means: you asked for something that is not here. The mistake is on the asker’s side.'],
        ['livez', 'For machines, not people: “are you alive?” Kubernetes asks this every ten seconds.'],
        [
          'readyz',
          '“Can you take visitors right now?” It says no while it is closing, and visitors are sent elsewhere.',
        ],
        ['/metrics', 'Shows the counters to the monitoring.'],
        ['let code = 500', '`500` means: it is our fault. This is the answer unless everything below goes well.'],
        [
          'catch (error)',
          'If the database does not answer, the visitor gets a clear error, and the log says what really happened. The program itself goes on.',
        ],
        ['response.end(', 'Sends the answer and hangs up.'],
        ['.listen(', 'Opens the door: port 8080. From here on the program waits.'],
        [
          'SIGTERM',
          'Linux, Docker and Kubernetes all ask a program to stop by sending SIGTERM. Without these lines, whoever is in the middle of buying is cut off.',
        ],
        ['createServer', 'Runs the lines below once for each request.'],
      ],
      state: { ask: 'GET /', seats: 120, n: 0 },
      acts: [
        ['GET /', (s) => ({ ask: 'GET /', n: s.n + 1 })],
        [
          'POST /buy',
          (s) => {
            const out = s.rung === 2 && s.seats === 0;
            return { ask: 'POST /buy', n: s.n + 1, out, seats: s.rung && !out ? s.seats - 1 : s.seats };
          },
        ],
        ['GET /cheese', (s) => ({ ask: 'GET /cheese', n: s.n + 1 })],
        [
          'Sell all but one seat',
          (s) => (s.rung ? { seats: 1, ask: 'GET /', n: s.n + 1 } : { ask: 'GET /', n: s.n + 1 }),
        ],
      ],
      show: (s) => {
        const last = s.rung === 2;
        const [code, text] = !s.rung
          ? [200, 'The Night Herons, tonight.']
          : s.ask === 'GET /'
            ? [200, `The Night Herons, tonight. ${s.seats} seats left.`]
            : s.ask === 'POST /buy'
              ? s.out
                ? [409, 'Sold out.']
                : [201, 'One ticket for you.']
              : [404, 'There is no such page.'];
        return {
          boxes: [
            { id: 'you', name: 'You', out: true, lines: s.n ? [`< ${code}`, `< ${text}`] : ['nothing asked yet'] },
            {
              id: 'shop',
              name: 'shop.mjs',
              read: 'port 8080',
              note: s.rung ? `${s.seats} seats in its count` : '',
              warn: s.seats < 0,
            },
            {
              id: 'out',
              name: 'What you can see of it',
              paper: true,
              lines: last
                ? s.n
                  ? [`{"level":"info","what":"${s.ask}","code":${code},"ms":2}`]
                  : ['{"level":"info","what":"listening on 8080"}']
                : ['(nothing)'],
            },
          ],
          go: s.n ? [['you>shop', s.ask]] : [],
          say: !s.n
            ? 'Send it a request.'
            : s.seats < 0
              ? 'It sold a seat that does not exist. The third version checks first.'
              : !s.rung
                ? 'The same answer for everything. It does not even look at what you asked.'
                : code === 409
                  ? '**409**: sold out. Nothing is broken, and the visitor knows why.'
                  : code === 404
                    ? '**404**: the shop is fine, the question was not.'
                    : code === 201
                      ? '**201**: something was made. Ask for the front page again and count the seats.'
                      : '**200**: here you are.',
        };
      },
      goals: [
        ['Get a **404** from the shop.', (s) => s.rung > 0 && s.n > 0 && s.ask === 'GET /cheese'],
        ['Sell a seat that does not exist.', (s) => s.seats < 0],
      ],
    },
    mix: [
      [
        '4xx or 5xx?',
        '4xx: the asker made a mistake, and asking again will not help. 5xx: the server did, and it is what an SRE counts.',
      ],
      [
        'Slow or broken?',
        'A page that takes ten seconds may still be a 200. The code says whether it worked, not whether anybody was still waiting.',
      ],
    ],
    check: [
      {
        q: 'Since noon, one in ten answers is a 500. Whose problem is it?',
        of: [
          [
            'Ours. The program fails on some requests',
            'Yes. A 500 is the server saying “something went wrong in me”. Look in its log for lines with “error” since noon, and ask what changed at noon.',
          ],
          [
            'The visitors’. They type addresses that do not exist',
            'That would be 404. Codes that start with 4 say that the request was wrong, and codes that start with 5 say that the server failed.',
          ],
          [
            'The network’s. Some answers get lost on the way',
            'If an answer were lost, no code would arrive at all. A 500 has arrived, so the network did its work.',
          ],
        ],
        a: 0,
      },
      {
        q: 'Why does buying use POST and not GET?',
        of: [
          [
            'A GET may be repeated freely',
            'Yes. Browsers and proxies repeat a GET without asking, because it only reads. You do not want to buy twice because somebody pressed reload.',
          ],
          [
            'A POST is faster, because it sends less',
            'It is not faster, and it often sends more. The difference is what each of them is allowed to do.',
          ],
          [
            'A GET cannot carry a price or a name',
            'It could carry them, in the address. The reason is what happens when the same request is sent twice.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'What can you learn from a status code before you look at anything else?',
      points: [
        'Something answered at all',
        'Whether it worked',
        'Whether the mistake is on the asker’s side (4xx) or ours (5xx)',
      ],
      model:
        'That there is a status code at all means that the network works and some program answered. The first digit says whether it went well, and if not, who should fix it: 4 the asker, 5 the server.',
    },
    own: {
      needs: 'Node.js 20 or newer, and this repository.',
      cmds: [
        [
          'cd shop && npm install && npm start',
          'The real shop, on your computer. Leave it running and open a second terminal.',
        ],
        ['curl -i localhost:8080', 'The first line is the status code.'],
        [
          'curl -i -X POST localhost:8080/buy',
          'You bought a ticket. Look at the first terminal: it wrote a line about you.',
        ],
      ],
    },
    more: ['MDN: an overview of HTTP', 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Overview'],
  },
  {
    id: 'linux',
    name: 'Linux',
    title: 'What is Linux, and what does it do all day?',
    problem:
      'Several programs run on your server: the shop, a nightly report, a backup. They all want the same processor and the same memory.',
    short: 'A full CPU makes everybody slower. Full memory ends somebody.',
    is: [
      '**Linux** is an operating system, like Windows or macOS. Most servers run it. Its heart, the **kernel**, starts programs and decides who may use what.',
      'Two things run out in very different ways. When the **CPU** is full, everybody gets slower. When the **memory** is full, somebody is ended.',
    ],
    like: 'CPU is like a cook in a kitchen: with more orders, each one takes longer. Memory is like the table: when it is full, something has to go before anything else fits.',
    words: ['os', 'kernel', 'process', 'cpu', 'core', 'memory', 'disk', 'oom'],
    fig: {
      state: { mem: 1 },
      acts: [
        [
          (s) => (s.mem < 4 ? 'Let the report use more memory' : 'Start the report again'),
          (s) => ({ mem: s.mem < 4 ? s.mem + 1 : 1 }),
        ],
      ],
      show: (s) => ({
        boxes: [
          {
            name: 'Linux server',
            read: `${s.mem < 4 ? s.mem + 1 : 1} of 4 GB used`,
            meter: (s.mem < 4 ? s.mem + 1 : 1) / 4,
            chips: [ok('ticket shop, 1 GB'), s.mem < 4 ? ok(`report, ${s.mem} GB`) : down('report, killed')],
            note: s.mem === 3 ? 'memory is full' : s.mem < 4 ? 'room to spare' : 'memory is free again',
            warn: s.mem === 3,
          },
        ],
        say:
          s.mem < 3
            ? 'Two programs share one computer. Linux gives each what it asks for, while there is some left.'
            : s.mem === 3
              ? 'Nothing is left. What happens if the report asks for one more?'
              : 'Linux killed the report to save the rest. It is called an out-of-memory kill, or **OOM kill**. The report had no chance to say goodbye, so its log simply stops.',
      }),
    },
    inside: {
      title: 'How two programs share one CPU',
      min: 230,
      at: { cpu: [0, 0], who: [1, 0] },
      nodes: {
        cpu: { name: 'One CPU core, 100 ms', bars: [['shop', 0, 0.2, 'ok']], note: 'idle most of the time' },
        who: { name: 'The visitor', out: true, note: 'page in 20 ms' },
      },
      steps: [
        { say: 'A page needs 20 ms of work. The core is free, so it is done in 20 ms.' },
        {
          say: 'The report starts and never pauses. The core can only do one thing at a time. The kernel lets each run for a moment, then switches, many times a second.',
          set: {
            cpu: {
              bars: [
                ['shop', 0, 0.05, 'ok'],
                ['report', 0.05, 0.1, 'warn'],
                ['shop', 0.1, 0.15, 'ok'],
                ['report', 0.15, 0.2, 'warn'],
                ['shop', 0.2, 0.25, 'ok'],
                ['report', 0.25, 0.3, 'warn'],
                ['shop', 0.3, 0.35, 'ok'],
                ['report', 0.35, 1, 'warn'],
              ],
              note: 'always busy',
              warn: true,
            },
            who: { note: 'page in 35 ms' },
          },
          ask: {
            q: 'The page still needs 20 ms of work. Now there are nine other busy programs. How long does it take?',
            of: ['Still 20 ms', 'About 200 ms', 'It fails'],
            a: 1,
            why: 'With ten programs taking turns, each gets about a tenth of the core. Nothing fails and no error appears. It just takes ten times as long. **A full CPU looks like slowness, not like an error.**',
          },
        },
        {
          say: 'So “how busy is the CPU?” is one of the first questions about a slow server. `top` answers it. A second core lets two programs run at the same moment, and does nothing for a single program that can only use one.',
          set: { cpu: { note: '10 programs, always busy', bad: true }, who: { note: 'page in 200 ms', bad: true } },
        },
      ],
    },
    mix: [
      [
        'Memory or disk?',
        'Memory is fast and empty again after a restart. The disk is slower and remembers. “Out of memory” and “disk full” are different problems with different fixes.',
      ],
    ],
    check: [
      {
        q: 'A server is slow. No errors, no program has died. Which is the better first guess?',
        of: [
          ['The CPU is full', 'Yes. Waiting for a turn makes everything slower and breaks nothing.'],
          ['The disk is full', 'Then every program that writes a file would report errors.'],
          ['The memory is full', 'Then something would usually have been killed, and here no program has died.'],
        ],
        a: 0,
      },
      {
        q: 'A program’s log ends in the middle of a sentence, and the program is gone. What do you suspect?',
        of: [
          [
            'Something outside killed it',
            'Yes, most likely for memory. A killed program cannot write a last word. The kernel’s own log, `dmesg`, says what happened.',
          ],
          ['It finished its work and stopped', 'Then it would at least have finished the sentence.'],
          [
            'Its log file grew too long to continue',
            'A full disk shows as an error, and it does not usually end a program in the middle of a word.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'What is the difference between running out of CPU and running out of memory?',
      points: [
        'CPU can be shared by taking turns, so everything gets slower',
        'Memory cannot be shared like that, so a program is killed',
        'One looks like slowness, the other like a sudden death',
      ],
      model:
        'CPU is time, and time can be divided: with too much to do, everybody waits longer. Memory is space. When it is full there is nothing to divide, so Linux ends a program to get some back.',
    },
    own: {
      needs: 'Docker. It gives you a Linux to try things in, on any computer.',
      cmds: [
        [
          'docker run -it --rm --memory 64m node:26-alpine sh',
          'You are inside a small Linux that may use 64 MB. Type `exit` to leave.',
        ],
        [
          'node -e "const a=[]; while(true) a.push(Buffer.alloc(1e6,1))"',
          'It fills the memory until Linux ends it. One word: Killed.',
        ],
        [
          'echo $?',
          '137. That is 128 + 9, where 9 is the signal that nobody can refuse. You will see this number again in Kubernetes.',
        ],
      ],
    },
  },
  {
    id: 'terminal',
    name: 'Terminal',
    title: 'How do you talk to a server?',
    problem: 'The server stands in a data centre. It has no screen, no mouse, and it is misbehaving.',
    short: 'A command can be read, repeated and shared, and that is why people who run servers still type.',
    is: [
      'You type. A **terminal** is a window in which you write a **command**, press Enter, and read what it prints. It looks old-fashioned, and it has one great advantage: a command can be copied, written down, repeated and put in a script.',
      'A command has a name, then what you want from it: `df -h` means “disk free, in a form for **h**umans”.',
    ],
    words: ['terminal', 'command', 'flag'],
    hands: {
      title: 'Your first five minutes on a server',
      intro:
        'This terminal belongs to Nightjar, the made-up company in Wakeful that sells concert tickets. Nothing you type can break anything real. Type the commands or press them.',
      tasks: [
        {
          say: 'Nightjar has three computers. Go into the first one: `ssh` opens a terminal on another computer, and after it comes the computer’s name.',
          cmd: 'ssh ip-10-0-1-45',
          ok: /^ssh ip-/,
          then: 'See the start of the line? It changed. You are on the server now, and commands run there.',
        },
        {
          say: 'How busy is its CPU, and with what?',
          cmd: 'top',
          ok: /^top/,
          then: '`id` is idle: the share of the CPU that has nothing to do. Below it, the programs that use the most.',
        },
        {
          say: 'How much memory is left?',
          cmd: 'free -h',
          ok: /^free/,
          then: 'The last column counts: what is still **available**.',
        },
        {
          say: 'And how full is the disk?',
          cmd: 'df -h',
          ok: /^df/,
          then: '`/` is the main disk. Above about 85% you should start to worry.',
        },
        {
          say: 'Come back.',
          cmd: 'exit',
          ok: /^(exit|logout)/,
          then: 'You have just done what an SRE does in the first minute with a slow server: CPU, memory, disk.',
        },
      ],
    },
    mix: [
      [
        'Do I have to learn commands by heart?',
        'No. Learn the questions: how busy, how much memory, how full, what is running, what does the log say? The commands you can look up. Everybody does.',
      ],
    ],
    check: [
      {
        q: 'In `df -h`, what is `-h`?',
        of: [
          ['An option that changes the output', 'Yes, a flag. Here it prints 36G instead of a very long number.'],
          [
            'The name of the disk you ask about',
            'Disks are listed in the answer. You did not name one, so you got all of them.',
          ],
          [
            'A request for help with the command',
            'Often `--help` is. For `df`, `-h` stands for human-readable. Flags mean different things in different commands.',
          ],
        ],
        a: 0,
      },
      {
        q: 'You have 60 seconds with a slow server. Which three questions come first?',
        of: [
          ['CPU, memory, disk', 'Yes. They are quick to answer, and they rule out a lot.'],
          [
            'Its address, its name and its age',
            'You are already on it, so you know the first two, and none of them makes a server slow today.',
          ],
          [
            'Who built it, when, and for what',
            'Good questions for tomorrow. They do not tell you what is full right now.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'Why do people still type commands when there are web pages with buttons?',
      points: [
        'A command can be repeated exactly',
        'It can be written down, shared and automated',
        'It works on machines without a screen',
      ],
      model:
        'Because a command is text. You can send it to a colleague, put it in a script, or look up afterwards exactly what was done. And a server has no screen to click on.',
    },
  },
  {
    id: 'database',
    name: 'Database',
    title: 'Where does the shop remember things?',
    problem: 'You restart the shop. It says 120 seats are left. An hour ago it said 85.',
    short: 'What must not be forgotten lives in the database. Everything else can be stopped, copied and replaced.',
    is: [
      'The shop kept the number in its own memory, and memory is empty after a restart. What must not be forgotten belongs in a **database**: a program whose only job is to remember, safely, even when many people change things at once.',
      'This splits your system in two. Programs without a memory of their own can be stopped, copied and replaced at any time. The database cannot. **Almost everything later depends on this difference.**',
    ],
    like: 'The shop is the person at the counter, the database is the book they write in. You can change the person at any time, if everybody uses the same book.',
    words: ['database', 'postgres', 'sql', 'query', 'transaction', 'lock', 'state', 'pool'],
    fig: {
      at: { v: [0, 0], a: [1, 0], b: [1, 1], db: [2, 0] },
      tall: { v: [0, 0], a: [0, 1], b: [1, 1], db: [0, 2] },
      wires: ['v>a', 'v>b', 'a>db', 'b>db'],
      state: { db: false, two: false, a: 120, b: 120, n: 120 },
      acts: [
        [
          'Sell 10 tickets',
          (s) =>
            s.db
              ? { n: Math.max(0, s.n - 10) }
              : s.two
                ? { a: Math.max(0, s.a - 5), b: Math.max(0, s.b - 5) }
                : { a: Math.max(0, s.a - 10) },
        ],
        ['Restart the shop', (s) => ({ a: 120, b: 120, restarted: true, n: s.n })],
        [
          (s) => (s.two ? 'Use one copy' : 'Run a second copy'),
          (s) => ({ two: !s.two, a: 120, b: 120, restarted: false }),
        ],
        [
          (s) => (s.db ? 'Take the database away' : 'Add a database'),
          (s) => ({ db: !s.db, a: 120, b: 120, n: 120, restarted: false }),
        ],
      ],
      show: (s) => ({
        boxes: [
          { id: 'v', name: 'Visitors', out: true, note: 'buying' },
          {
            id: 'a',
            name: 'Shop',
            note: s.db ? 'remembers nothing' : `${s.a} seats, in its memory`,
            warn: !s.db && s.restarted,
          },
          ...(s.two
            ? [
                {
                  id: 'b',
                  name: 'Shop, copy 2',
                  note: s.db ? 'remembers nothing' : `${s.b} seats, in its memory`,
                  warn: !s.db && s.a !== 120,
                },
              ]
            : []),
          ...(s.db ? [{ id: 'db', name: 'Database', lines: ['shows', `Night Herons | ${s.n}`] }] : []),
        ],
        say: s.db
          ? s.two
            ? 'Two copies, one truth. Restart them, add more: the count stays right.'
            : 'The number lives in the database now. Restart the shop and look.'
          : s.two
            ? s.a === 120
              ? 'Each copy has its own count. Sell some tickets.'
              : 'Together they would sell 240 seats in a hall with 120. Each copy believes its own number.'
            : s.restarted
              ? 'All forgotten. The people who bought tickets have not forgotten.'
              : 'It works, as long as there is one copy and it never restarts.',
      }),
    },
    bench: {
      title: 'Two people, one last seat',
      lead: 'Two visitors press “buy” in the same moment, and one seat is left. Whether both get it depends on how you write the question to the database.',
      file: 'sell.sql',
      at: { a: [0, 0], b: [0, 1], db: [1, 0] },
      tall: { a: [0, 0], b: [1, 0], db: [0, 1] },
      wires: ['a>db', 'b>db'],
      rungs: [
        {
          name: 'Look, then write',
          why: 'Reads well, and is wrong. Between looking and writing there is a gap, and somebody else fits in it.',
          text: `select seats from shows where name = 'The Night Herons';
-- the program checks: is it more than 0?
update shows set seats = seats - 1
 where name = 'The Night Herons';
`,
        },
        {
          name: 'In one step',
          why: 'The check and the change are one command now. The database does one after the other, however many arrive together.',
          text: `update shows set seats = seats - 1
 where name = 'The Night Herons'
   and seats > 0;
-- the program checks: was a row changed?
`,
        },
        {
          name: 'And written down',
          why: 'Taking the seat and writing the order belong together. If the power fails in between, neither has happened.',
          text: `begin;

update shows set seats = seats - 1
 where name = 'The Night Herons'
   and seats > 0;
-- no row changed? then: rollback;

insert into orders (visitor, show)
values ('ana@example.com', 'The Night Herons');

commit;
`,
        },
      ],
      notes: [
        ['select seats', 'Reads a number. By the time you use it, it may be out of date.'],
        [
          'is it more than 0?',
          'This happens in the shop’s program, far away from the database. Both visitors can get here with the same “1”.',
        ],
        ['begin;', 'From here on, everything belongs together. This is a **transaction**.'],
        [
          'update shows',
          'Changes a row. While one visitor’s change is being made, the other has to wait: the row is **locked** for a moment.',
        ],
        ['and seats > 0', 'The rule is now part of the change. With no seats left, no row fits, and nothing happens.'],
        ['was a row changed?', 'The database says how many rows it changed. One: sold. None: sold out.'],
        ['rollback', 'If the hall was full, stop here and undo everything since `begin`.'],
        ['insert into orders', 'Writes down who bought it.'],
        ['commit;', 'Now it counts, all of it at once. Before this line, nobody else sees any of it.'],
        ['where name =', 'Which row. Forget this line and you change every concert in the table.'],
      ],
      state: { ran: 0 },
      acts: [
        ['Both press buy', () => ({ ran: 1 })],
        ['The same, with a power cut halfway', () => ({ ran: 2 })],
        ['Start again', () => ({ ran: 0 })],
      ],
      show: (s) => {
        const over = s.rung === 0 && s.ran === 1;
        const cut = s.ran === 2;
        const seats = s.ran === 0 ? 1 : over ? -1 : cut ? (s.rung === 2 ? 1 : 0) : 0;
        const lost = cut && s.rung < 2;
        return {
          boxes: [
            {
              id: 'a',
              name: 'Ana',
              out: true,
              note: !s.ran ? 'wants the last seat' : cut ? 'sees an error' : 'has a ticket',
              bad: cut,
            },
            {
              id: 'b',
              name: 'Ben',
              out: true,
              note: !s.ran
                ? 'wants it too'
                : cut
                  ? 'sees an error'
                  : over
                    ? 'has a ticket for the same seat'
                    : 'is told it is sold out',
              bad: over || cut,
            },
            {
              id: 'db',
              name: 'Database',
              lines: [
                'shows',
                `Night Herons | ${seats}`,
                ...(s.rung === 2 ? ['', 'orders', s.ran === 1 ? 'ana@example.com' : '(none)'] : []),
              ],
              bad: over || lost,
            },
          ],
          go: s.ran ? [['a>db'], ['b>db']] : [],
          count: false,
          say: !s.ran
            ? 'One seat is left.'
            : over
              ? 'Both looked, both saw 1, both wrote. The hall has one person too many. It happens only when two people are fast, so your tests never show it.'
              : cut
                ? s.rung === 2
                  ? 'The power failed before `commit`, so nothing happened. The seat is still for sale.'
                  : 'The seat is gone, and nobody knows whose it is. Nothing was written down before the power failed.'
                : 'One of them was first. The other gets a clear answer.',
        };
      },
      goals: [
        ['Sell the same seat twice.', (s) => s.rung === 0 && s.ran === 1],
        ['Lose a seat in a power cut.', (s) => s.rung < 2 && s.ran === 2],
        ['Survive the power cut without losing anything.', (s) => s.rung === 2 && s.ran === 2],
      ],
    },
    mix: [
      [
        'Why not keep it in a file?',
        'For one program on one computer, a file is fine. With two copies writing at the same time you would have to solve locks, half-written files and backups. A database is that solution.',
      ],
    ],
    check: [
      {
        q: 'You want to be able to stop and start the shop at any time. What does that require?',
        of: [
          [
            'That it keeps nothing important in memory',
            'Yes. This is called stateless. Whatever must survive goes to the database, and any copy can be stopped at any time. Containers and Kubernetes are built on it.',
          ],
          [
            'That the computer is fast enough to start at once',
            'It would only forget faster. What was in memory is gone, however fast it comes back.',
          ],
          [
            'That nobody is buying at the moment you restart it',
            'You cannot arrange that with your visitors, and what they put in the cart before would still be lost.',
          ],
        ],
        a: 0,
      },
      {
        q: 'Which part of the system needs the most careful backups?',
        of: [
          ['The database', 'Yes. Everything else can be built again from files. What people bought cannot.'],
          ['The shop’s program', 'You can install it again in a minute. Its files are in Git.'],
          ['The operating system', 'It is the same on a million computers. You can download it again.'],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'Why is it easy to run ten copies of the shop, and hard to run ten copies of the database?',
      points: [
        'The shop keeps no state, so all copies are the same',
        'The database holds the truth, and copies of it would have to agree at every moment',
        'Shared data needs one place that decides the order',
      ],
      model:
        'The copies of the shop remember nothing, so it does not matter which one you talk to. The database is the memory. Ten of them would have to agree on every sold seat, all the time, and agreeing takes time and can fail.',
    },
    own: {
      needs: 'Docker, and this repository.',
      cmds: [
        ['cd shop && docker compose up -d --build', 'The shop and a real PostgreSQL.'],
        ['curl -X POST localhost:8080/buy && curl localhost:8080', '119 seats left.'],
        [
          'docker compose restart shop && sleep 2 && curl localhost:8080',
          'Still 119. The shop forgot, the database did not.',
        ],
        [
          'docker compose exec db psql -U shop -c "select * from shows"',
          'The same number, straight from the database.',
        ],
        ['docker compose down', 'Stops both. The data stays, in a volume. With `down -v` it is gone as well.'],
      ],
    },
    more: ['PostgreSQL’s own tutorial', 'https://www.postgresql.org/docs/current/tutorial.html'],
  },
];
