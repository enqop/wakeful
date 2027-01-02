// Stage 5. Rented computers: AWS, its network, and Terraform.

const ok = (t) => ({ t, s: 'ok' });
const down = (t) => ({ t, s: 'crash' });
const wait = (t) => ({ t, s: 'start' });

export const FIVE = [
  {
    id: 'cloud',
    name: 'AWS',
    title: 'What is AWS?',
    problem:
      'A famous band announces a tour. You need three more computers today and none next week. Buying them takes a month.',
    short:
      'In the cloud you rent computers and services for minutes or years, and you choose how much of the work you keep.',
    is: [
      '**AWS**, Amazon Web Services, rents out computers, databases, storage and networks in its data centres. You ask through a web page or a command, have it in minutes, and pay for as long as you use it. This is called **the cloud**. Google Cloud and Microsoft Azure do the same.',
      'You can rent at different depths. A bare computer, and you do the rest. Or a database that is already installed, backed up and repaired by somebody else.',
    ],
    like: 'Like the difference between buying a car, renting one, and taking a taxi. The less you do yourself, the more you pay per kilometre, and the less you can change.',
    words: ['cloud', 'aws', 'ec2', 'rds', 'eks', 's3'],
    fig: {
      state: { rent: false, n: 1, wait: false },
      acts: [
        [
          (s) => (s.rent ? 'Buy computers instead' : 'Rent from AWS instead'),
          (s) => ({ rent: !s.rent, n: 1, wait: false, stuck: false }),
        ],
        [
          'Get another computer',
          (s) => (s.n < 4 ? { wait: true, stuck: false } : {}),
          (s) => (s.rent && s.wait ? { n: s.n + 1, wait: false } : {}),
        ],
        ['Give one back', (s) => (s.rent && s.n > 1 ? { n: s.n - 1, wait: false } : { stuck: true })],
      ],
      show: (s) => ({
        boxes: [
          ...Array.from({ length: s.n }, () => ({
            name: s.rent ? 'EC2' : 'Your own',
            chips: [ok('shop')],
            note: s.rent ? 'paid by the second' : 'paid for, whatever happens',
          })),
          ...(s.wait
            ? [
                {
                  name: s.rent ? 'Starting' : 'Ordered',
                  out: true,
                  note: s.rent ? 'about a minute' : 'arrives in four weeks',
                  warn: !s.rent,
                },
              ]
            : []),
        ],
        say: s.rent
          ? s.wait
            ? 'Asked for, and nearly there.'
            : s.stuck
              ? 'You keep at least one, or the shop is closed.'
              : s.n >= 4
                ? 'Enough for the tour. When it is over, give them back.'
                : 'Computers you can have for an afternoon.'
          : s.wait
            ? 'The tickets will be sold out before the lorry comes.'
            : s.stuck
              ? 'You cannot give back what you bought.'
              : 'One computer in your own cupboard. Try to get another.',
      }),
    },
    inside: {
      title: 'What you still have to do yourself',
      min: 150,
      at: { own: [0, 0], ec2: [1, 0], eks: [2, 0], rds: [3, 0] },
      nodes: {
        own: {
          name: 'Your own',
          stack: [
            ['your data', 'you'],
            ['the program', 'you'],
            ['Linux', 'you'],
            ['the computer', 'you'],
            ['power, building', 'you'],
          ],
        },
        ec2: {
          name: 'EC2',
          note: 'a computer',
          stack: [
            ['your data', 'you'],
            ['the program', 'you'],
            ['Linux', 'you'],
            ['the computer', 'aws'],
            ['power, building', 'aws'],
          ],
        },
        eks: {
          name: 'EKS',
          note: 'Kubernetes',
          dim: true,
          stack: [
            ['your data', 'you'],
            ['your containers', 'you'],
            ['Linux', 'you'],
            ['Kubernetes’ brain', 'aws'],
            ['the computer', 'aws'],
            ['power, building', 'aws'],
          ],
        },
        rds: {
          name: 'RDS',
          note: 'a database',
          dim: true,
          stack: [
            ['your data', 'you'],
            ['the database', 'aws'],
            ['Linux', 'aws'],
            ['the computer', 'aws'],
            ['power, building', 'aws'],
          ],
        },
      },
      steps: [
        {
          say: 'Everything a program stands on, from the building up to your data. Blue is your job. With your own computer, all of it is.',
        },
        {
          say: 'With **EC2** you rent the computer. Broken disks and power cuts are now Amazon’s problem. Installing updates on Linux is still yours.',
          hot: ['ec2'],
        },
        {
          say: '**EKS** is Kubernetes with the control plane looked after for you. You bring containers. Updating Linux on the machines is still your job, unless you choose Auto Mode.',
          set: { eks: { dim: false } },
          hot: ['eks'],
        },
        {
          say: '**RDS** is a database you never install. Backups, updates and a replacement after a failure are part of the price.',
          set: { rds: { dim: false } },
          hot: ['rds'],
          ask: {
            q: 'A colleague deletes the wrong table in your RDS database. Whose job is it to get it back?',
            of: [
              'Amazon’s, they run the database',
              'Yours: it is your data, and you must know how to use the backups',
              'Nobody’s, it is gone',
            ],
            a: 1,
            why: 'Amazon makes the backups if you asked for them. But it cannot know that you deleted something by mistake. Your data and who may touch it always stay your job. AWS calls this the shared responsibility model.',
          },
        },
      ],
    },
    hands: {
      title: 'What does Nightjar rent?',
      intro: 'The `aws` command asks AWS what you have. These are the same commands as on a real account.',
      focus: ['web', 'db'],
      tasks: [
        {
          say: 'The computers.',
          cmd: 'aws ec2 describe-instance-status',
          ok: /^aws ec2 describe-instance/,
          then: 'Three EC2 machines, each in another **zone**. They are the nodes you saw in Kubernetes: Kubernetes runs on top of what AWS rents out.',
        },
        {
          say: 'The database.',
          cmd: 'aws rds describe-db-instances',
          ok: /^aws rds describe/,
          then: '`db.r7g.large` is the size: 2 CPU cores. A larger size is one setting away, and costs twice as much.',
        },
        {
          say: 'Who did what in this account?',
          cmd: 'aws cloudtrail lookup-events',
          ok: /^aws cloudtrail/,
          then: 'CloudTrail writes down every change with a name. It answers “who touched this?”',
        },
      ],
    },
    mix: [
      [
        'AWS or Kubernetes?',
        'AWS rents out computers. Kubernetes runs containers on computers, rented or your own. At Nightjar, Kubernetes runs on computers from AWS.',
      ],
      ['AWS or Docker?', 'They never compete. A Docker image is what you run. AWS is where.'],
    ],
    check: [
      {
        q: 'How do AWS, Kubernetes and Docker fit together?',
        of: [
          [
            'Docker packs, Kubernetes runs, AWS rents out computers',
            'Yes. That sentence explains most job adverts in this field.',
          ],
          [
            'They do the same job, and a company chooses one of the three',
            'Each does a different one, and most companies use all three together.',
          ],
          [
            'Docker runs AWS, and AWS runs Kubernetes for you',
            'AWS does run Kubernetes for you if you ask. But the computers come first, and Docker’s packages run on top.',
          ],
        ],
        a: 0,
      },
      {
        q: 'You started 40 machines for a test on Friday and forgot them. What happens?',
        of: [
          ['You pay for them all weekend', 'Yes. Everybody does this once. Set a budget alarm on your first day.'],
          ['AWS stops them when nobody uses them', 'It cannot know whether you need them, so it leaves them on.'],
          [
            'You pay only for the hours of the test',
            'You pay for the hours they are switched on, whether they work or not.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'A friend says: “The cloud is just somebody else’s computer.” What is right about that, and what is missing?',
      points: [
        'Right: they are real computers in real buildings',
        'Missing: you get and return them in minutes',
        'Missing: some of the work is done for you',
        'Your data and your settings stay your responsibility',
      ],
      model:
        'They are indeed computers in a building. But you can have them in a minute and give them back, and for databases or Kubernetes somebody else does part of the work. What you put on them, and who may touch it, is still your business.',
    },
    more: ['What is AWS?', 'https://aws.amazon.com/what-is-aws/'],
  },
  {
    id: 'aws-network',
    name: 'Zones and networks',
    title: 'Where do the computers stand, and who can reach them?',
    problem:
      'You rented a database and three computers. On the first night, somebody from the internet tries 40,000 passwords on the database.',
    short: 'Spread the copies over several zones, and let nobody in who has no reason to come.',
    is: [
      'AWS has **regions** all over the world. Each region has several **zones**: separate data centres, close to each other, with their own power. Spread over zones, and one of them can burn down.',
      'Inside a region you get your own private network, a **VPC**. You decide which parts can be reached from the internet. A **security group** is a list on each door: who may come in, at which port. **IAM** decides which people and programs may change any of this.',
    ],
    like: 'A region is a city, zones are buildings in different streets, the VPC is the fence around your buildings, security groups are the guest lists on each door, and IAM is who may write those lists.',
    words: ['region', 'zone', 'vpc', 'subnet', 'securitygroup', 'iam', 'firewall'],
    fig: {
      min: 150,
      at: { net: [0, 0], lb: [1, 0], a: [2, 0], b: [2, 1], c: [2, 2], db: [1, 2], db2: [1, 3] },
      tall: { net: [0, 0], lb: [0, 1], a: [0, 2], b: [0, 3], c: [0, 4], db: [1, 2], db2: [1, 3] },
      groups: [{ name: 'Your VPC', of: ['lb', 'a', 'b', 'c', 'db', 'db2'] }],
      wires: ['net>lb', 'lb>a', 'lb>b', 'lb>c', 'a>db', 'net>db'],
      state: { open: true, dark: false, multi: false },
      acts: [
        [
          (s) => (s.open ? 'Close the database to the internet' : 'Open the database to the internet'),
          (s) => ({ open: !s.open }),
        ],
        [(s) => (s.dark ? 'Zone a is back' : 'Zone a loses power'), (s) => ({ dark: !s.dark })],
        [
          (s) => (s.multi ? 'Remove the second database' : 'Keep a second database in zone b'),
          (s) => ({ multi: !s.multi }),
        ],
      ],
      show: (s) => {
        const noDb = s.dark && !s.multi;
        return {
          boxes: [
            { id: 'net', name: 'The internet', out: true, note: 'visitors, and others' },
            { id: 'lb', name: 'Load balancer', note: 'open to everybody, port 443' },
            {
              id: 'a',
              name: 'Zone a',
              chips: s.dark ? [down('machine')] : [ok('machine')],
              bad: s.dark,
              note: s.dark ? 'dark' : 'private',
            },
            { id: 'b', name: 'Zone b', chips: [ok('machine')], note: 'private' },
            { id: 'c', name: 'Zone c', chips: [ok('machine')], note: 'private' },
            {
              id: 'db',
              name: 'Database',
              read: 'zone a',
              bad: s.dark || s.open,
              note: s.dark ? 'dark' : s.open ? 'everybody may knock' : 'only for your machines',
            },
            ...(s.multi
              ? [
                  {
                    id: 'db2',
                    name: s.dark ? 'Database' : 'Its double',
                    read: 'zone b',
                    note: s.dark ? 'took over in about a minute' : 'always up to date, waiting',
                  },
                ]
              : []),
          ],
          go: [['net>lb', 'visitors'], ...(s.open && !s.dark ? [['net>db', '40,000 passwords', 'bad']] : [])],
          count: false,
          say: noDb
            ? 'Two machines are fine, and still nobody can buy: the only database was in the dark zone. Spreading the machines alone is not enough.'
            : s.dark
              ? 'One zone is dark. Two machines and the second database carry on.'
              : s.open
                ? 'The database answers anybody who knocks. It takes only minutes until somebody does.'
                : s.multi
                  ? 'Closed to strangers, and ready to lose a zone.'
                  : 'Better. Now take the power away in zone a.',
        };
      },
    },
    inside: {
      title: 'One request, three guest lists',
      at: { v: [0, 0], lb: [1, 0], m: [2, 0], db: [3, 0], bad: [0, 1] },
      tall: { v: [0, 0], bad: [1, 0], lb: [0, 1], m: [0, 2], db: [0, 3] },
      min: 150,
      wires: ['v>lb', 'lb>m', 'm>db', 'bad>m'],
      nodes: {
        v: { name: 'Visitor', out: true },
        bad: { name: 'Somebody curious', out: true },
        lb: { name: 'Load balancer', lines: ['from: anywhere', 'port: 443'] },
        m: { name: 'Machine', lines: ['from: load balancer', 'port: 8080'] },
        db: { name: 'Database', lines: ['from: machines', 'port: 5432'] },
      },
      steps: [
        {
          say: 'Each of the three has its own security group: a list of who may connect, and at which port. Everything that is not on the list is dropped.',
        },
        { say: 'A visitor knocks at the load balancer. “Anywhere, 443” fits.', go: [['v>lb', '443']] },
        {
          say: 'The load balancer passes the request to a machine. The list there says: only from the load balancer.',
          go: [['lb>m', '8080']],
        },
        {
          say: 'And the machine asks the database. Again, the list names a **group**, not an address. New machines are allowed at once, because they belong to the group.',
          go: [['m>db', '5432']],
        },
        {
          say: 'Now somebody curious tries a machine directly.',
          go: [['bad>m', '8080 ?', 'bad']],
          ask: {
            q: 'What do they see?',
            of: ['“Connection refused”', 'Nothing, until they give up', 'A login page'],
            a: 1,
            why: 'Security groups drop what is not allowed, without a word. You met this in the network lesson: silence means firewall. It works the same when you are the one who was forgotten on the list, and it is one of the most common riddles on AWS.',
          },
        },
      ],
    },
    hands: {
      title: 'Close the wrong door',
      intro: 'You will lock your own programs out of the database, and recognise it by the silence.',
      focus: ['web', 'checkout', 'db'],
      tasks: [
        {
          say: 'Can a program reach the database? Port 5432 is PostgreSQL.',
          cmd: 'nc -zv nightjar-db 5432',
          ok: /^nc /,
          then: 'Succeeded: address, door and guest list are all fine.',
        },
        {
          say: 'Read the list.',
          cmd: 'aws ec2 describe-security-groups',
          ok: /^aws ec2 describe-sec/,
          then: 'Port 5432 is open for the machines, and for nobody else.',
        },
        {
          say: 'Take your machines off the list.',
          cmd: 'aws ec2 revoke-security-group-ingress',
          ok: /^aws ec2 revoke/,
          then: 'Watch the board for a few seconds. The database is healthy. Nobody can reach it. On real AWS, connections that are open may go on for a while, and only new ones fail. That makes it harder to find.',
        },
        {
          say: 'Try the door again.',
          cmd: 'nc -zv nightjar-db 5432',
          ok: /^nc /,
          then: 'It timed out. Not refused: **timed out**. Remember what that means.',
        },
        {
          say: 'Put them back on the list.',
          cmd: 'aws ec2 authorize-security-group-ingress',
          ok: /^aws ec2 authorize/,
          then: 'It recovers by itself. In the next lesson you will see how to avoid such changes by hand.',
        },
      ],
    },
    mix: [
      [
        'Region or zone?',
        'Zones are close together, so programs in different zones can work as one. Regions are far apart. You use a second region against very large disasters, or to be closer to other visitors.',
      ],
      [
        'Security group or IAM?',
        'Security groups: which computer may talk to which. IAM: which person or program may change things in AWS.',
      ],
    ],
    check: [
      {
        q: 'Your three machines run in one zone. What have you protected yourself against?',
        of: [
          [
            'The loss of a machine',
            'Yes, and not the loss of the zone. Spreading them over three zones costs almost nothing.',
          ],
          ['The loss of a zone', 'All three stand in it. When it goes, all three go.'],
          ['Both, a machine or a zone', 'Only if they stood in different zones.'],
        ],
        a: 0,
      },
      {
        q: 'A new program cannot reach the database. It does not get an error, it just hangs. What do you check first?',
        of: [
          [
            'The database’s security group',
            'Yes. Silence means that somebody dropped the packets, and in AWS that is usually a security group that does not know the new program.',
          ],
          ['The password that the new program uses', 'A wrong password gives a clear error, at once.'],
          [
            'Whether the database is running at all',
            'A machine without the program would refuse you at once. And if it were stopped, others would complain too.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'What has to be true before a zone can fail without visitors noticing?',
      points: [
        'Copies of the shop in at least two zones',
        'A database that can take over in another zone',
        'The remaining machines have enough room for all the work',
        'The load balancer stops sending people there',
      ],
      model:
        'There must be copies in other zones, a second database that takes over, and a load balancer that notices. And the machines that are left must be able to do all of the work, so they cannot be full on a normal day.',
    },
    more: [
      'Regions and zones, from AWS',
      'https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/using-regions-availability-zones.html',
    ],
  },
  {
    id: 'terraform',
    name: 'Terraform',
    title: 'What is Terraform?',
    problem:
      'Somebody clicked your AWS setup together a year ago and has left. Nobody knows exactly what is there, or how to build it again.',
    short:
      'You write down what should exist. Terraform shows the difference to what does exist, and changes it when you agree.',
    is: [
      'With **Terraform** you write in files which computers, databases and networks you want. It compares the files with what exists, shows you the difference, and changes it when you agree.',
      'You know this idea already. Kubernetes keeps comparing all the time. Terraform compares when you ask it to. The files can be read, reviewed and used again: **infrastructure as code**.',
    ],
    like: 'Like an architect’s drawing that can build. You change the drawing, and only the difference is built. But if somebody moves a wall by hand, the drawing does not know until you look.',
    words: ['iac', 'plan', 'tfstate', 'drift', 'desired'],
    fig: {
      at: { f: [0, 0], t: [1, 0], w: [2, 0] },
      wires: ['f>t', 't>w'],
      state: { file: 3, real: 3, plan: false },
      acts: [
        ['Write one more in the file', (s) => ({ file: Math.min(6, s.file + 1), plan: false, did: false })],
        ['Remove one by clicking in AWS', (s) => ({ real: Math.max(1, s.real - 1), plan: false, did: false })],
        ['terraform plan', () => ({ plan: true, did: false })],
        ['terraform apply', (s) => ({ real: s.file, plan: false, did: true })],
      ],
      show: (s) => ({
        boxes: [
          { id: 'f', name: 'main.tf', paper: true, lines: ['node_count', `  = ${s.file}`] },
          {
            id: 't',
            name: 'Terraform',
            lines: s.plan
              ? [
                  s.file === s.real ? 'No changes.' : `Plan: ${Math.max(0, s.file - s.real)} to add,`,
                  ...(s.file === s.real ? [] : [`${Math.max(0, s.real - s.file)} to destroy`]),
                ]
              : ['(not asked)'],
            hot: s.plan,
          },
          {
            id: 'w',
            name: 'AWS',
            read: `${s.real} running`,
            chips: Array.from({ length: s.real }, () => ok('EC2')),
            warn: s.file !== s.real,
          },
        ],
        go: s.plan
          ? [
              ['f>t', 'wanted'],
              ['w>t', 'there'],
            ]
          : s.did
            ? [['t>w', 'change']]
            : [],
        count: false,
        say:
          s.file === s.real
            ? s.plan
              ? 'Plan: **no changes**. The world matches the file.'
              : 'The file and the world agree. Change one of them.'
            : s.plan
              ? 'It has only looked. Nothing has happened yet. Apply, if that is what you want.'
              : 'They no longer agree, and nobody has noticed. Ask for a plan.',
      }),
    },
    bench: {
      title: 'A database, from dangerous to dependable',
      lead: 'All three versions build a working database, and all three pass a quick test. The difference shows on a bad day. Try the bad days.',
      file: 'shop/infra/database.tf',
      at: { net: [0, 0], m: [0, 1], db: [1, 0], two: [1, 1] },
      wires: ['net>db', 'm>db', 'db>two'],
      rungs: [
        {
          name: 'It exists',
          why: 'Two short blocks, and you have a PostgreSQL. Read them once more and look for what a stranger would like about them.',
          text: `resource "aws_db_instance" "tickets" {
  identifier             = "tickets"
  engine                 = "postgres"
  engine_version         = "18"
  instance_class         = "db.t4g.medium"
  allocated_storage      = 20
  username               = "shop"
  password               = "tickets123"
  publicly_accessible    = true
  vpc_security_group_ids = [aws_security_group.database.id]
  skip_final_snapshot    = true
}

resource "aws_security_group" "database" {
  name = "shop-database"

  ingress {
    from_port   = 5432
    to_port     = 5432
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
}
`,
        },
        {
          name: 'It is private',
          why: 'Only your own machines can reach it, and the password is no longer in the file.',
          text: `resource "aws_db_instance" "tickets" {
  identifier        = "tickets"
  engine            = "postgres"
  engine_version    = "18"
  instance_class    = "db.t4g.medium"
  allocated_storage = 20
  db_name           = "shop"
  username          = "shop"

  manage_master_user_password = true
  storage_encrypted           = true
  skip_final_snapshot         = true

  db_subnet_group_name   = aws_db_subnet_group.private.name
  vpc_security_group_ids = [aws_security_group.database.id]
}

resource "aws_security_group" "database" {
  name   = "shop-database"
  vpc_id = aws_vpc.main.id

  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.machines.id]
  }
}

resource "aws_db_subnet_group" "private" {
  name       = "shop-private"
  subnet_ids = aws_subnet.private[*].id
}
`,
        },
        {
          name: 'You can sleep',
          why: 'A double in another zone, a week of backups, and a lock against deleting it by accident. Try what happens when you change the framed values.',
          text: `resource "aws_db_instance" "tickets" {
  identifier        = "tickets"
  engine            = "postgres"
  engine_version    = "18"
  instance_class    = "db.t4g.medium"
  allocated_storage = 20
  db_name           = "shop"
  username          = "shop"

  manage_master_user_password = true
  storage_encrypted           = true
  multi_az                    = ⟦multi⟧
  backup_retention_period     = ⟦days⟧
  deletion_protection         = ⟦safe⟧
  final_snapshot_identifier   = "tickets-final"

  enabled_cloudwatch_logs_exports = ["postgresql"]

  db_subnet_group_name   = aws_db_subnet_group.private.name
  vpc_security_group_ids = [aws_security_group.database.id]
}

resource "aws_security_group" "database" {
  name   = "shop-database"
  vpc_id = aws_vpc.main.id

  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.machines.id]
  }
}

resource "aws_db_subnet_group" "private" {
  name       = "shop-private"
  subnet_ids = aws_subnet.private[*].id
}
`,
        },
      ],
      knobs: {
        multi: { of: [true, false], label: 'A double in another zone' },
        days: { of: [7, 0, 35], label: 'Days of backups' },
        safe: { of: [true, false], label: 'Protected against deletion' },
      },
      notes: [
        [
          'resource "aws_db_instance"',
          '“There shall be a database.” The first word in quotes is the kind of thing, the second is the name you use for it in these files.',
        ],
        ['identifier', 'The name that AWS shows.'],
        [
          'engine_version',
          'Version 18. Small updates come by themselves. A new large version comes only when you change this line and add `allow_major_version_upgrade = true`.',
        ],
        ['engine ', 'Which database: PostgreSQL.'],
        ['instance_class', 'The size: how much CPU and memory. The main part of the bill.'],
        ['allocated_storage', 'Disk space in gigabytes.'],
        ['db_name', 'Creates an empty database with this name.'],
        ['username', 'The name of the first user.'],
        [
          'password               =',
          'A password in a file that everybody in the company can read, and that Git remembers for ever. If this ever happens to you: change the password. Deleting the line is not enough.',
        ],
        [
          'publicly_accessible',
          'It gets an address on the internet. There is almost never a good reason for this line.',
        ],
        ['skip_final_snapshot', 'If you delete the database, delete it without a last copy.'],
        [
          'manage_master',
          'AWS makes up a password, keeps it in its own safe, and changes it every seven days. So programs have to read it from the safe, and not from a copy.',
        ],
        ['storage_encrypted', 'What lies on the disk cannot be read by whoever finds the disk.'],
        [
          'multi_az',
          'A second copy in another zone, always up to date. If the first fails, AWS switches over within a minute or two. It costs twice as much.',
        ],
        [
          'backup_retention',
          'Backups for this many days. With them, you can go back to any second in that time. `0` means: no backups.',
        ],
        ['deletion_protection', 'Nobody can delete it, not even Terraform, until this is switched off first.'],
        ['final_snapshot', 'And if it is deleted one day, a last copy is kept under this name.'],
        [
          'enabled_cloudwatch_logs_exports',
          'Keeps what the database writes about itself, such as errors, in CloudWatch, where AWS collects logs. When something goes wrong, you can read what happened.',
        ],
        ['db_subnet_group_name', 'Put it into the private networks. See the last block.'],
        [
          'vpc_security_group_ids',
          'Put this guest list on its door. `aws_security_group.database.id` points to the block below. From such pointers Terraform knows what to build first.',
        ],
        ['resource "aws_security_group"', 'The guest list itself.'],
        [
          '0.0.0.0/0',
          'Every address on the internet. This line and `publicly_accessible` together open the door to everybody.',
        ],
        ['ingress', 'Who may come in.'],
        ['from_port', 'Port 5432, the door of PostgreSQL. From and to are the same, so just this one.'],
        ['security_groups = [', 'Not an address, but a group: every machine that belongs to the shop.'],
        ['resource "aws_db_subnet_group"', 'In which networks it may stand: the private ones, one in each zone.'],
        ['aws_subnet.private[*]', '`[*]` means: all of them. They are described in `network.tf`.'],
      ],
      state: { ev: 'none' },
      touched: () => ({ ev: 'none' }),
      acts: [
        ['A stranger finds it', () => ({ ev: 'stranger' })],
        ['Its zone loses power', () => ({ ev: 'zone' })],
        ['A colleague deletes a table', () => ({ ev: 'table' })],
        ['terraform destroy, by mistake', () => ({ ev: 'destroy' })],
      ],
      show: (s) => {
        const last = s.rung === 2;
        const multi = last && s.multi;
        const days = last ? s.days : 0;
        const safe = last && s.safe;
        const open = s.rung === 0;
        const bad =
          (s.ev === 'stranger' && open) ||
          (s.ev === 'zone' && !multi) ||
          (s.ev === 'table' && !days) ||
          (s.ev === 'destroy' && !safe && !last);
        const text = {
          none: ['Running.', last ? 'Now make each bad day happen.' : 'It works. Every version works on a good day.'],
          stranger: open
            ? [
                'reachable by everybody',
                'It has an address on the internet and a password from the top hundred. This is how customer data ends up for sale.',
              ]
            : [
                'cannot be reached from outside',
                'They get no answer. The guest list has one entry, and it is your machines.',
              ],
          zone: multi
            ? [
                'switches over in a minute or two',
                'The double takes over under the same name. The shop sees errors for a minute, then goes on.',
              ]
            : [
                'dark',
                'You wait until the zone is back. Hours, perhaps. The shop is closed, however many machines are healthy.',
              ],
          table: !days
            ? [
                'the table is gone',
                last
                  ? 'No backups. That was one number in this file.'
                  : 'There are no backups. Nobody asked for any, and Terraform does not make them unless you do.',
              ]
            : [
                'restored to one minute before',
                `Go back to just before the mistake, into a second database, and copy the table over. You can go back ${days} days.`,
              ],
          destroy: safe
            ? ['refuses', '`Error: Cannot delete protected DB Instance`. The most beautiful error message of the year.']
            : last
              ? ['gone, one last copy kept', 'Painful, but there is a final snapshot. Somebody will work late today.']
              : ['gone, with everything in it', '`skip_final_snapshot` meant exactly what it says.'],
        }[s.ev];
        return {
          boxes: [
            { id: 'net', name: 'The internet', out: true },
            {
              id: 'm',
              name: 'Your machines',
              note: bad && s.ev !== 'stranger' ? 'have no database' : 'use the database',
              bad: bad && s.ev !== 'stranger',
            },
            { id: 'db', name: 'tickets', read: 'PostgreSQL', bad, note: text[0], dim: s.ev === 'destroy' && !safe },
            ...(multi
              ? [
                  {
                    id: 'two',
                    name: 'Its double',
                    read: 'other zone',
                    note: s.ev === 'zone' ? 'now the main one' : 'waiting',
                    hot: s.ev === 'zone',
                  },
                ]
              : []),
          ],
          go: [
            ...(s.ev === 'stranger' ? [['net>db', open ? 'tickets123' : 'dropped', open ? 'bad' : null]] : []),
            ...(s.ev === 'none' ? [['m>db', '5432']] : []),
          ],
          say: text[1],
        };
      },
      goals: [
        ['Get robbed.', (s) => s.rung === 0 && s.ev === 'stranger'],
        [
          'Survive all four bad days with one version.',
          (s) => s.rung === 2 && s.multi && s.days > 0 && s.safe && s.ev === 'destroy',
        ],
        ['Now break your own safety: lose a table for good.', (s) => s.rung === 2 && s.days === 0 && s.ev === 'table'],
      ],
    },
    hands: {
      title: 'Somebody clicked',
      intro: 'You will change something by hand, as people do in a hurry, and let Terraform find it.',
      focus: ['web', 'db', 'git'],
      tasks: [
        {
          say: 'Does the world match the files?',
          cmd: 'terraform plan',
          ok: /^(terraform|tf) plan/,
          then: 'No changes. The best answer there is.',
        },
        {
          say: 'Now the hurry: remove a firewall rule by hand.',
          cmd: 'aws ec2 revoke-security-group-ingress',
          ok: /^aws ec2 revoke/,
          then: 'The board turns red. Nobody wrote this down anywhere.',
        },
        {
          say: 'Ask again.',
          cmd: 'terraform plan',
          ok: /^(terraform|tf) plan/,
          then: 'It found the change, although nobody told it. This is **drift**, and the plan shows how to undo it. In an outage, a plan can be a detective.',
        },
        {
          say: 'Make the world match the file again.',
          cmd: 'terraform apply',
          ok: /^(terraform|tf) apply/,
          then: 'Repaired from the file, without searching for the right button.',
        },
      ],
    },
    mix: [
      [
        'Terraform or Kubernetes?',
        'Terraform builds what stands still for a long time: networks, databases, the cluster itself. Kubernetes looks after what moves: containers. Terraform acts when you ask. Kubernetes acts all the time.',
      ],
      [
        'Plan or apply?',
        'Plan only looks. Apply changes. Between the two is a person who reads. Look for the word **destroy**.',
      ],
      [
        'Terraform or OpenTofu?',
        'OpenTofu is a free offshoot of Terraform with nearly the same language. What you learn here works in both.',
      ],
    ],
    check: [
      {
        q: 'You wanted to change one tag. The plan says “1 to add, 1 to destroy”, and the thing to destroy is the database. What do you do?',
        of: [
          [
            'Stop, and find the line that causes it',
            'Yes. Some settings cannot be changed on a running thing, so Terraform would build a new, empty one. The plan marks that line with “forces replacement”.',
          ],
          [
            'Apply it, since only a tag was changed in the file',
            'Then the plan would say “1 to change”. It says “destroy”, and that takes the data with it.',
          ],
          [
            'Apply it, since the new one gets the old one’s data',
            'Terraform does not carry data over. The new database is empty.',
          ],
        ],
        a: 0,
      },
      {
        q: 'Where does Terraform remember what it has built?',
        of: [
          [
            'In its state file',
            'Yes. Lose it, and Terraform thinks that nothing exists. So teams keep it in a shared, locked place.',
          ],
          ['In the `.tf` files', 'There you write what you want. They do not say what is there.'],
          [
            'Nowhere, it asks AWS each time',
            'It asks AWS about the things it knows. Which ones those are stands in the state.',
          ],
        ],
        a: 0,
      },
    ],
    explain: {
      q: 'Why write your infrastructure in files, when clicking is faster?',
      points: [
        'You can see what is there, and why',
        'Somebody can check a change before it happens',
        'You can build it again',
        'You notice when somebody changes it by hand',
      ],
      model:
        'Clicking is faster once. A file tells everyone what exists, a colleague can read a change before it happens, and you can build the same thing again. And if somebody changes something by hand, the next plan shows it.',
    },
    own: {
      needs:
        'Terraform, and this repository. No AWS account and no money: the first part makes files on your own computer.',
      cmds: [
        ['cd shop/infra/practice && terraform init', 'Fetches what it needs.'],
        ['terraform apply', 'Read the plan, then type yes. Look into the folder `machines`.'],
        [
          'rm machines/machine-2.txt && terraform plan',
          'You have made drift. It wants to make exactly one file again.',
        ],
        ['terraform apply -var node_count=5', 'Two more. The others are left alone.'],
        [
          'cd .. && terraform init -backend=false && terraform test',
          'Tests the real files of the shop against a pretend AWS.',
        ],
      ],
    },
    more: ['What is Terraform?', 'https://developer.hashicorp.com/terraform/intro'],
  },
];
