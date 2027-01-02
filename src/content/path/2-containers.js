// Stage 2. Containers: the same program, running the same way everywhere.

const ok = (t) => ({ t, s: 'ok' });
const down = (t) => ({ t, s: 'crash' });

export const TWO = [
  {
    id: 'docker',
    name: 'Docker',
    title: 'What is Docker?',
    problem:
      'The shop works on your laptop. You copy it to the server and it does not start. The server has an older Node.js.',
    short:
      'An image is a program with everything it needs. A container is a running copy of it, the same on every computer.',
    is: [
      '**Docker** packs a program together with everything it needs: the right language, the right libraries, the right files. The package is called an **image**. A running copy of it is a **container**.',
      'The image is the same on every computer, so “it works on my machine” becomes “it works”.',
    ],
    like: 'An image is like a frozen meal: cooked once, the same in every kitchen. A container is that meal on a plate. You can serve many from one recipe, and throwing one away does not hurt the others.',
    words: ['image', 'container', 'dockerfile', 'layer', 'registry', 'tag'],
    fig: {
      at: { mine: [0, 0], srv: [1, 0] },
      wires: ['mine>srv'],
      state: { packed: false, ran: false },
      acts: [
        [(s) => (s.packed ? 'Unpack it again' : 'Pack it with Docker'), (s) => ({ packed: !s.packed, ran: false })],
        ['Run it on the server', () => ({ ran: true })],
      ],
      show: (s) => ({
        boxes: [
          {
            id: 'mine',
            name: 'Your laptop',
            read: 'Node 26',
            chips: [ok(s.packed ? 'image: shop + Node 26' : 'shop')],
            note: 'works here',
          },
          {
            id: 'srv',
            name: 'The server',
            read: 'Node 16',
            chips: s.ran ? [s.packed ? ok('container: shop + Node 26') : down('shop')] : [],
            bad: s.ran && !s.packed,
            note: !s.ran ? 'empty' : s.packed ? 'works here too' : 'error: this needs a newer Node',
          },
        ],
        go: s.ran ? [['mine>srv', s.packed ? 'the image' : 'a copy of the files', s.packed ? null : 'bad']] : [],
        say: !s.ran
          ? s.packed
            ? 'The package now holds the right Node as well. Run it on the server.'
            : 'Try to run it on the server as it is.'
          : s.packed
            ? 'The server still has the wrong Node, and it no longer matters. The container brought its own.'
            : 'It fails, although nobody changed the shop. The computer around it is different.',
      }),
    },
    inside: {
      title: 'From a recipe to a running copy',
      at: { file: [0, 0], image: [1, 0], reg: [2, 0], s1: [3, 0], s2: [3, 1] },
      tall: { file: [0, 0], image: [1, 0], reg: [1, 1], s1: [0, 2], s2: [1, 2] },
      wires: ['file>image', 'image>reg', 'reg>s1', 'reg>s2'],
      nodes: {
        file: {
          name: 'Dockerfile',
          paper: true,
          lines: ['FROM node:26-alpine', 'COPY shop.mjs ./', 'CMD ["node", …]'],
        },
        image: { name: 'Image', note: 'not built yet', dim: true },
        reg: { name: 'Registry', note: 'empty', dim: true },
        s1: { name: 'Server 1', note: '' },
        s2: { name: 'Server 2', note: '' },
      },
      steps: [
        {
          say: 'It begins with a recipe, the **Dockerfile**. It is an ordinary text file and lives next to your program.',
          hot: ['file'],
        },
        {
          say: '`docker build` follows the recipe, line by line, and writes down the result: the image. From now on it never changes. A change means a new image.',
          go: [['file>image', 'docker build']],
          set: {
            image: {
              dim: false,
              note: 'shop:1.0.0',
              stack: [
                ['shop.mjs', 'new'],
                ['Node 26', 'new'],
                ['a tiny Linux', 'new'],
              ],
            },
          },
        },
        {
          say: '`docker push` puts it in a **registry**, a store for images. Docker Hub is a public one, and companies have their own.',
          go: [['image>reg', 'docker push']],
          set: { reg: { dim: false, note: 'has shop:1.0.0' } },
        },
        {
          say: 'Any computer can now `docker run` it. If it does not have the image yet, it pulls it first.',
          go: [['reg>s1', 'pull, run']],
          set: { s1: { chips: [ok('container')], note: 'shop:1.0.0' } },
        },
        {
          say: 'And again on another one. Two containers, one image.',
          go: [['reg>s2', 'pull, run']],
          set: { s2: { chips: [ok('container')], note: 'shop:1.0.0' } },
          ask: {
            q: 'Somebody logs in to the container on server 1 and edits a file inside. Then the container is replaced. What happens to the edit?',
            of: ['It is saved in the image', 'It is gone', 'Server 2 gets it as well'],
            a: 1,
            why: 'The image did not change, and the new container starts from the image. So nobody repairs containers by hand. You change the recipe and build a new image. This feels strict at first, and it is the reason why you can trust what is running.',
          },
        },
      ],
    },
    bench: {
      title: 'The shop’s Dockerfile',
      lead: 'Three versions that all work. What differs is how long you wait, how much you ship, and what an attacker finds inside.',
      file: 'shop/Dockerfile',
      at: { img: [0, 0], who: [1, 0] },
      rungs: [
        {
          name: 'It works',
          why: 'The shortest one that runs. Change one letter of your program and build again: Docker has to install every library again.',
          text: `FROM node:26
WORKDIR /app
COPY . .
RUN npm install
CMD ["node", "shop.mjs"]
`,
        },
        {
          name: 'It is quick to build',
          why: 'Only the order changed. What rarely changes comes first, what changes every day comes last. Docker uses everything above the first change again.',
          text: `FROM node:26
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
CMD ["node", "shop.mjs"]
`,
        },
        {
          name: 'You can ship it',
          why: 'A small base, only what production needs, and no administrator rights. This is the file in the repository.',
          text: `FROM node:26-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY shop.mjs store.mjs ./
USER node
EXPOSE 8080
CMD ["node", "shop.mjs"]
`,
        },
      ],
      notes: [
        [
          'FROM node:26-alpine',
          'The same Node.js on a very small Linux. When we measured it: 253 MB instead of 1.81 GB. Less to download, and fewer programs that could have a security hole.',
        ],
        [
          'FROM',
          'Every image is built on another one. This one already contains Linux and Node.js 26. Never write `node:latest`: it means something else next month.',
        ],
        ['WORKDIR', 'The folder in which everything below happens.'],
        [
          'COPY package',
          'Only the list of libraries, without the program. This line changes rarely, and that is the trick.',
        ],
        [
          'RUN npm ci --omit=dev',
          'Installs exactly the versions in the lock file, and leaves out what only developers need.',
        ],
        ['RUN npm ci', 'Installs exactly the versions in the lock file. The same tomorrow as today.'],
        ['RUN npm install', 'Installs the libraries. It may pick newer versions than last time.'],
        [
          'COPY . .',
          'Copies everything in this folder into the image. Everything: your notes and passwords too, unless `.dockerignore` says otherwise.',
        ],
        ['COPY shop.mjs', 'Names the files it needs. Nothing else gets in by accident.'],
        [
          'USER node',
          'Until here the program ran as `root`, who may do everything. If somebody breaks into your shop, this line decides how far they get.',
        ],
        ['EXPOSE', 'A note to the reader: the program listens at 8080. It opens nothing by itself.'],
        ['CMD', 'What runs when a container starts. When this program ends, the container ends.'],
      ],
      state: { did: 'none', evil: false },
      acts: [
        ['Build', () => ({ did: 'all', evil: false })],
        ['Change shop.mjs, build again', () => ({ did: 'app', evil: false })],
        ['Add a library, build again', () => ({ did: 'lib', evil: false })],
        ['Somebody breaks in', () => ({ evil: true })],
      ],
      show: (s) => {
        const good = s.rung > 0;
        const fresh = (layer) =>
          s.did === 'none'
            ? null
            : s.did === 'all'
              ? 'new'
              : s.did === 'app'
                ? (good ? layer === 'app' : layer !== 'base')
                  ? 'new'
                  : 'kept'
                : layer === 'base'
                  ? 'kept'
                  : 'new';
        const word = (l) => ({ new: 'done again', kept: 'used again', null: '' })[fresh(l)];
        const small = s.rung === 2;
        const redo = s.did === 'all' || s.did === 'lib' || !good;
        return {
          boxes: [
            {
              id: 'img',
              name: 'Image, layer by layer',
              read: small ? '253 MB' : '1.8 GB',
              stack: [
                ['your program', fresh('app'), word('app')],
                ['the libraries', fresh('lib'), word('lib')],
                [small ? 'Node 26 on Alpine' : 'Node 26 on Debian', fresh('base'), word('base')],
              ],
              note: 'the first line of the file is at the bottom',
            },
            {
              id: 'who',
              name: s.evil ? 'The intruder' : 'Inside the container',
              bad: s.evil && !small,
              lines: [`$ whoami`, small ? 'node' : 'root'],
              note: s.evil
                ? small
                  ? 'cannot install anything or change the program'
                  : 'can change everything in the container'
                : '',
            },
          ],
          say: s.evil
            ? small
              ? 'Still bad, but contained. A normal user in an almost empty Linux has little to work with.'
              : 'The program had a hole, and it was running as administrator. Look for the line in the third version that changes this.'
            : s.did === 'none'
              ? 'Each line that adds something makes one layer. Build it.'
              : s.did === 'all'
                ? 'The first build does everything.'
                : redo
                  ? s.did === 'app'
                    ? 'You changed one file, and all libraries were installed again. `COPY . .` stands above the installation, and everything after a change is done again.'
                    : 'The list of libraries changed, so they have to be installed again. That is right.'
                  : 'Only the last layer was made again. With a large program this is the difference between minutes and a second, for everybody, on every change.',
        };
      },
      goals: [
        ['Change the program without installing the libraries again.', (s) => s.rung > 0 && s.did === 'app'],
        ['Make the intruder’s life hard.', (s) => s.rung === 2 && s.evil],
      ],
    },
    mix: [
      [
        'Image or container?',
        'The image is the package and never changes. The container is a running copy. One image, many containers.',
      ],
      [
        'Is it a virtual machine?',
        'No. A virtual machine brings a whole operating system and takes a minute to start. Containers share the Linux they run on and start in a moment. The next lesson looks inside.',
      ],
      [
        'Docker or Kubernetes?',
        'Docker makes the package and runs it on one computer. Kubernetes runs such packages on many computers and keeps them running.',
      ],
    ],
    check: [
      {
        q: 'You fixed a bug in the shop. How does the fix get into production?',
        of: [
          [
            'Build a new image, start new containers',
            'Yes. The old image stays as it was, so you can also go back to it.',
          ],
          [
            'Open the running container and edit the file there',
            'It would be gone with the next restart, and the other copies would never get it.',
          ],
          [
            'Restart the containers, so that they load the fix',
            'They start from the same image, with the same bug. The fix has to get into an image first.',
          ],
        ],
        a: 0,
      },
      {
        q: 'Every build takes six minutes, although you only change text. What do you look at in the Dockerfile?',
        of: [
          [
            'The order of the lines',
            'Yes. Something that changes often stands above something slow, so the slow part is done again every time.',
          ],
          [
            'The number of lines',
            'A few more lines cost nothing. What counts is how many of them have to be done again.',
          ],
          ['The last line, `CMD`', 'It only says what to start. It does nothing during a build.'],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'Explain Docker to somebody who has never programmed.',
      points: [
        'A program is packed together with everything it needs',
        'So it runs the same on every computer',
        'One package can be started many times',
      ],
      model:
        'A program needs other things around it, like a certain version of a language. On another computer these may be missing or different. Docker puts the program and all of that into one package. Any computer with Docker can start the package, as often as you like, and it behaves the same everywhere.',
    },
    own: {
      needs: 'Docker Desktop, or Docker on Linux, and this repository.',
      cmds: [
        ['cd shop && docker build -t shop:1.0.0 .', 'Read the numbered steps. They are the lines of the Dockerfile.'],
        [
          'docker run -d --name shop -p 8080:8080 shop:1.0.0',
          'Starts a container in the background. `-p` connects port 8080 of your computer with port 8080 inside.',
        ],
        ['curl localhost:8080', 'The shop answers, from inside the container.'],
        ['docker build -t shop:1.0.0 .', 'Again, with nothing changed: every step says CACHED.'],
        ['docker logs shop && docker stop shop && docker rm shop', 'What it wrote, then stop it and clean up.'],
      ],
    },
    more: ['Docker’s own overview', 'https://docs.docker.com/get-started/docker-overview/'],
  },
  {
    id: 'container',
    name: 'Inside a container',
    title: 'What is inside a container?',
    problem: 'One container on your server has a memory leak. Will it take the others down with it?',
    short: 'A container is an ordinary Linux program with its own view of the system and a limit on what it may use.',
    is: [
      'A container is not a small computer. It is an ordinary Linux program that the kernel treats in a special way, in two respects.',
      '**What it can see.** It gets its own files, its own list of programs, its own network. Linux calls these **namespaces**. **What it can use.** So much CPU, so much memory, and no more. Linux calls that a **cgroup**.',
    ],
    like: 'Like a hotel room: your own door, bathroom and key, and a fuse that blows only for your room. But it is one building with one foundation. All containers share one kernel.',
    words: ['namespace', 'cgroup', 'limit', 'throttled', 'volume', 'oom'],
    fig: {
      state: { see: false, use: false, hog: false },
      acts: [
        [(s) => (s.hog ? 'Stop the greedy program' : 'Let the report take everything'), (s) => ({ hog: !s.hog })],
        [(s) => (s.see ? 'Take the walls away' : 'Add walls (namespaces)'), (s) => ({ see: !s.see })],
        [(s) => (s.use ? 'Take the limits away' : 'Add limits (cgroups)'), (s) => ({ use: !s.use })],
      ],
      show: (s) => {
        const hurt = s.hog && !s.use;
        return {
          boxes: [
            {
              name: 'shop',
              bad: hurt,
              lines: ['$ ps', 'shop', ...(s.see ? [] : ['report', 'backup'])],
              note: hurt ? 'very slow' : 'fine',
            },
            {
              name: 'report',
              warn: s.hog,
              lines: ['$ ps', 'report', ...(s.see ? [] : ['shop', 'backup'])],
              meter: s.hog ? 1 : 0.2,
              note: s.hog ? (s.use ? 'at its limit' : 'uses the whole machine') : 'does its work',
            },
          ],
          say: hurt
            ? s.see
              ? 'They cannot see each other, and one can still starve the other. Walls are not limits.'
              : 'One program took everything, and the shop has nothing left.'
            : s.see && s.use
              ? 'Walls and limits: that is a container. Those are the two main ingredients.'
              : s.see
                ? 'Each now sees only itself, as if it were alone on the machine.'
                : s.use
                  ? 'Each can only use its share. But they still see each other’s programs and files.'
                  : 'Two ordinary programs on one Linux. They see each other, and share everything.',
        };
      },
    },
    inside: {
      title: 'What the limits do, the moment they are reached',
      min: 230,
      at: { cpu: [0, 0], mem: [1, 0] },
      nodes: {
        cpu: { name: 'CPU, limit: half a core', bars: [['running', 0, 0.3, 'ok']], note: 'one tenth of a second' },
        mem: { name: 'Memory, limit: 128 MB', meter: 0.5, note: '64 MB used' },
      },
      steps: [
        { say: 'A container with two limits. Everything is fine: it needs less than it may use.' },
        {
          say: '**CPU.** The kernel counts in slices of 100 ms. Half a core means 50 ms of work per slice. A burst of visitors uses that up at once, and the container then stands still until the next slice begins.',
          set: {
            cpu: {
              bars: [
                ['running', 0, 0.5, 'ok'],
                ['made to wait', 0.5, 1, 'bad'],
              ],
              warn: true,
              note: 'throttled',
            },
          },
          ask: {
            q: 'A graph shows this container at “50% CPU used”, on average over a minute. Can it still be throttled?',
            of: ['No, it has half left', 'Yes, if the work comes in bursts'],
            a: 1,
            why: 'Visitors do not come evenly. One slice is over the limit, the next is empty, and the average looks calm. You can test this yourself in the experiment after this stage.',
          },
        },
        {
          say: '**Memory.** There are no slices here. The program asks for one byte too many, and the kernel ends it. Exit code 137.',
          set: {
            cpu: { bars: [['running', 0, 0.3, 'ok']], warn: false, note: 'fine again' },
            mem: { meter: 1, bad: true, note: 'killed' },
          },
        },
        {
          say: 'So the two limits mean different things. Too little CPU makes a program **slow**. Too little memory makes it **die**. And in both cases the other containers on this machine notice nothing.',
          set: { mem: { meter: 0.2, bad: false, note: 'a new copy, starting small' } },
        },
      ],
    },
    bench: {
      title: 'Two containers that belong together',
      lead: 'A `compose.yaml` describes several containers on one computer: here the shop and its database. Break things and see which line saves you.',
      file: 'shop/compose.yaml',
      at: { you: [0, 0], shop: [1, 0], db: [2, 0], vol: [2, 1] },
      wires: ['you>shop', 'shop>db', 'db>vol'],
      groups: [{ name: 'your computer', of: ['shop', 'db', 'vol'] }],
      rungs: [
        {
          name: 'It starts',
          why: 'Two containers, one command: `docker compose up`. They find each other by name. The shop simply connects to `db`.',
          text: `services:
  shop:
    build: .
    ports: ["8080:8080"]
    environment:
      DATABASE_URL: postgres://shop:practice-only@db:5432/shop

  db:
    image: postgres:18-alpine
    environment:
      POSTGRES_USER: shop
      POSTGRES_PASSWORD: practice-only
    volumes:
      - ./db/schema.sql:/docker-entrypoint-initdb.d/schema.sql:ro
`,
        },
        {
          name: 'It keeps the data',
          why: 'A container is thrown away with everything in it. For a database that will not do. A **volume** is a folder outside of it.',
          text: `services:
  shop:
    build: .
    ports: ["8080:8080"]
    environment:
      DATABASE_URL: postgres://shop:practice-only@db:5432/shop

  db:
    image: postgres:18-alpine
    environment:
      POSTGRES_USER: shop
      POSTGRES_PASSWORD: practice-only
    volumes:
      - tickets:/var/lib/postgresql
      - ./db/schema.sql:/docker-entrypoint-initdb.d/schema.sql:ro

volumes:
  tickets:
`,
        },
        {
          name: 'It looks after itself',
          why: 'It waits until the database can answer, starts again after a crash, and cannot eat the whole computer.',
          text: `services:
  shop:
    build: .
    ports: ["8080:8080"]
    environment:
      DATABASE_URL: postgres://shop:practice-only@db:5432/shop
    depends_on:
      db:
        condition: service_healthy
    restart: unless-stopped
    mem_limit: 128m

  db:
    image: postgres:18-alpine
    environment:
      POSTGRES_USER: shop
      POSTGRES_PASSWORD: practice-only
    volumes:
      - tickets:/var/lib/postgresql
      - ./db/schema.sql:/docker-entrypoint-initdb.d/schema.sql:ro
    healthcheck:
      test: ["CMD", "pg_isready", "-U", "shop", "-h", "127.0.0.1"]
      interval: 2s
      retries: 15

volumes:
  tickets:
`,
        },
      ],
      notes: [
        ['services:', 'A list of containers. Each has a name, and the others can reach it by that name.'],
        ['build: .', 'Build the image from the Dockerfile in this folder.'],
        [
          'ports:',
          'Left: the port on your computer. Right: the port inside. The database has no such line, so nobody outside can reach it.',
        ],
        [
          'DATABASE_URL',
          'Where the database is, and the password. `@db` is the name of the other container. A password in a file is fine for practice and nowhere else.',
        ],
        ['depends_on', 'Start the database first…'],
        ['service_healthy', '…and wait until it says that it can answer, not merely until it has started.'],
        [
          'restart:',
          'If the program ends, start it again. This is the smallest version of what Kubernetes will do for you.',
        ],
        ['mem_limit', 'At most 128 MB. This is the cgroup from above.'],
        ['image: postgres', 'Not built by you. It comes from the public registry, ready to use.'],
        ['POSTGRES_', 'Settings that the PostgreSQL image reads when it starts for the first time.'],
        ['tickets:/var', 'Keep this folder outside the container, under the name “tickets”.'],
        [
          'schema.sql',
          'A file of ours, placed inside the container. PostgreSQL runs it once, when the data folder is still empty.',
        ],
        ['healthcheck', 'A question asked every two seconds: can you answer?'],
        [
          'pg_isready',
          'Asked over the network, at `127.0.0.1`. The first time, PostgreSQL sets itself up without listening there, so it does not say yes too early.',
        ],
        ['volumes:', 'Folders that outlive containers.'],
      ],
      state: { shop: 'up', seats: 85, leak: false },
      acts: [
        ['Crash the shop', () => ({ shop: 'down' }), (s) => (s.rung === 2 ? { shop: 'up' } : {})],
        ['Remove the containers and start again (down, up)', (s) => ({ seats: s.rung ? s.seats : 120, swapped: true })],
        [(s) => (s.leak ? 'Stop the leak' : 'Give the shop a memory leak'), (s) => ({ leak: !s.leak, shop: 'up' })],
      ],
      show: (s) => {
        const eats = s.leak && s.rung < 2;
        return {
          boxes: [
            {
              id: 'you',
              name: 'You',
              out: true,
              note: s.shop === 'up' ? (eats ? 'everything is slow' : 'get the page') : 'get nothing',
              bad: s.shop !== 'up' || eats,
            },
            {
              id: 'shop',
              name: 'shop',
              chips: [s.shop === 'up' ? ok('running') : down('ended')],
              meter: s.leak ? 1 : 0.4,
              note: s.leak
                ? s.rung === 2
                  ? 'killed at 128 MB, and started again'
                  : 'uses all memory of the computer'
                : '',
              bad: s.shop !== 'up' || eats,
            },
            { id: 'db', name: 'db', lines: [`${s.seats} seats left`], bad: s.swapped && !s.rung, warn: eats },
            ...(s.rung ? [{ id: 'vol', name: 'volume: tickets', note: 'stays when db goes' }] : []),
          ],
          go:
            s.shop === 'up'
              ? [
                  ['you>shop', '8080'],
                  ['shop>db', '5432'],
                ]
              : [],
          count: false,
          say:
            s.shop !== 'up'
              ? s.rung === 2
                ? 'It ended. `restart` is starting it again…'
                : 'It ended, and it stays that way until you come back.'
              : eats
                ? 'No limit, so the leak is everybody’s problem.'
                : s.leak
                  ? 'The leak is still there. But only the shop pays for it, with a short restart now and then.'
                  : s.swapped && !s.rung
                    ? 'A fresh container, a fresh database: 120 seats. 35 people have a ticket that nobody remembers.'
                    : s.swapped
                      ? 'A fresh container with the old data. Now you can update PostgreSQL without fear.'
                      : 'Both are running. 35 tickets have been sold.',
        };
      },
      goals: [
        ['Lose all sales by taking the containers down and up again.', (s) => !s.rung && s.swapped],
        ['Survive a crash without doing anything.', (s) => s.rung === 2 && s.shop === 'down'],
        ['Keep a leak from hurting its neighbours.', (s) => s.rung === 2 && s.leak],
      ],
    },
    spot: {
      q: 'After every `docker compose down` and `up`, a colleague’s shop starts with an empty database. Which line is wrong?',
      file: 'compose.yaml',
      text: `services:
  shop:
    image: shop:1.0.0
    restart: unless-stopped
  db:
    image: postgres:18-alpine
    volumes:
      - tickets:/tmp/data
volumes:
  tickets:
`,
      line: 8,
      hint: 'There is a volume. Does PostgreSQL write into it?',
      why: 'The volume exists, but it is mounted at `/tmp/data`, and PostgreSQL 18 keeps its files under `/var/lib/postgresql`. So the real data is in a nameless volume, and the next container does not get that one. Nothing reports an error, which is why you try a restore before you need one.',
    },
    check: [
      {
        q: 'Two containers run on one machine. One is hacked, and the attacker finds a hole in the Linux kernel. What about the other container?',
        of: [
          [
            'It is in danger too',
            'Yes. Both use the same kernel, and the kernel is what makes the walls between them. This is why kernels are updated quickly, and why strangers’ code gets its own virtual machine.',
          ],
          [
            'It is safe, because each container is a computer of its own',
            'They look like separate computers, and they are not. They share one kernel, and the hole is in exactly that part.',
          ],
          [
            'It is stopped by Docker before anything can happen to it',
            'Docker does not notice an attack, and it stops nothing by itself.',
          ],
        ],
        a: 0,
      },
      {
        q: 'A container is slow. Its log shows no errors and it never restarts. Which limit do you check first?',
        of: [
          ['CPU', 'Yes. The CPU limit makes a program wait. It leaves no error behind.'],
          ['Memory', 'At the memory limit it would be killed, and you would see restarts.'],
          ['Disk', 'A full disk causes errors, not slowness.'],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'Why does a container start in a moment, while a virtual machine takes much longer?',
      points: [
        'A container is just a program that is started',
        'It uses the Linux that is already running',
        'A virtual machine has to start a whole operating system first',
      ],
      model:
        'Starting a container means starting one program, with walls and limits around it. The operating system is already running. A virtual machine is a pretend computer, so it first has to boot an operating system of its own.',
    },
    own: {
      needs:
        'Docker, and this repository. No repository? The first two commands work anywhere. On a phone? Skip this, nothing later needs it.',
      cmds: [
        ['docker run --rm node:26-alpine ps', 'Inside the container there is only one program: `ps` itself.'],
        [
          'docker run -d --name greedy --cpus 0.5 node:26-alpine node -e "while(true);" && docker stats --no-stream greedy',
          'A program that never rests, held at about 50% of one core.',
        ],
        ['docker rm -f greedy', 'Clean up.'],
        ['node bin/wakeful.mjs lab limits', 'The same with measurements: half busy, and already waiting.'],
      ],
    },
  },
];
