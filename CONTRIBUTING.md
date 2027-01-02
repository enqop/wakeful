# Taking part

Three things are especially welcome:

- **An incident that happened to you.** With everything that identifies people or companies taken out.
- **Proof that the simulator is wrong.** Something you measured that behaves differently. Attach the numbers, and if you can, a small lab that makes them.
- **A sentence that was hard to understand.** If it lost you, it will lose others.

## Running it

```sh
npm test          # under a minute, needs nothing installed

npm install       # for the site
npm run dev       # shows changes as you make them
npm start         # builds it and opens it on http://127.0.0.1:4173
npm run types     # TypeScript
npm run design    # the rules of the design system
```

The simulator, the content, the command line and the tests run on Node 20 or newer as they are, without dependencies. Building the site takes Node 22. `npx prettier@3 --write .` formats it.

## How the pieces fit

```
src/engine    the simulated system. Knows nothing about lessons, pages or terminals
src/shell     turns the world into what kubectl, git, aws and the others would print
src/content   the path and its lessons, experiments, incidents, and the logic around them (judging, replaying, the logbook)
src/ui        the site, in React
  pages       one file per page
  kit         what several pages share. design.ts is the only door to the design system
  components  Livery's components, copied in with shadcn. Do not edit them here, an update would undo it
  draw        the live board, the charts, the pictures and the terminal. Plain DOM, no React
  styles      the page and the drawings
src/cli       the command line
shop          the small real shop whose files the lessons are about
labs          the same ideas with real processes
.claude       skills, an examiner and the seal on running incidents, for Claude Code
```

The first page loads only the names of the lessons, experiments and incidents (`src/content/names.js`, `src/ui/kit/content.ts`). What is in them comes with the page that shows it (`src/ui/kit/course.ts`).

Three rules hold it together:

1. **The same input gives the same world.** The engine has no clock and no `Math.random`; noise comes from `noise(seed, name, t)`. That is what makes "what if I had not done that?" a fair question, and what lets the terminal look into the browser's incident.
2. **Every change goes through an action** in `src/engine/index.js`, whoever makes it.
3. **Every claim is checked.** Lessons are written from the numbers of the run (`tell`), and `expect` says what must be true for the text to make sense. If a test fails after you changed the engine, one of the two is wrong. Find out which. Loosening the check is not an answer.

## Changing how it looks

Buttons, switches, tabs, tables and everything else that is not a drawing come from [Livery](https://github.com/enqop/livery), a design system you copy instead of install. Look there first, use its colours by name, and write your own CSS last. `npx shadcn@latest add enqop/livery/dialog` copies one more component into `src/ui/components`; give it a line in `src/ui/kit/design.ts`. The same command with `--diff` shows what is new in one you have, and with `--overwrite` takes it. `npm run design` checks the rules. The theme is Livery's own Onyx, unchanged. Only the drawings are ours, and they take every colour from the theme too: `src/ui/styles/index.css` lists which one is used for what. Try a change at 390 pixels and with the keyboard, in light and in dark.

## Updates

Renovate opens pull requests for new versions (`renovate.json`). What is in `shop` and `labs` waits for a tick on its dashboard first, because lessons show those files line by line: update the file, the lesson and the measurement together. Livery's copied components are not a package, so they are updated with the command above.

## Adding or changing a lesson

The lessons are in `src/content/path/`, one file per stage, and `src/content/path.js` puts them in order. Copy the one that is most like yours. Its parts, in the order a reader meets them:

| Field | What it is |
|---|---|
| `problem` | A situation somebody is really in. No tool is named yet |
| `short` | The whole lesson in a sentence or two, for its end |
| `is` | What the tool is, in two or three sentences, and how it solves that |
| `like` | A comparison from ordinary life. Say where it stops being true |
| `fig` | A picture to play with: `state`, `acts` that change it, and `show`, which draws it |
| `inside` | How it works, step by step. One step should ask what comes next |
| `bench` | A real file, in versions (`rungs`) from short to solid, with `notes` for the lines and knobs that change the picture |
| `spot` | A file with one mistake in it |
| `hands` | Three to five commands in the simulated terminal |
| `mix` | What people confuse it with |
| `check` | Questions about new situations, not about definitions. Every wrong answer gets its own reply |
| `explain` | A question to answer in your own words, the points a good answer has, and one way to say it |
| `own` | The same on a real computer. Run every command yourself before you write it down |
| `words` | New words. They live in `src/content/words.js` |

Not every lesson needs all of them. `npm test` checks that nothing is missing or broken, that files said to be in `shop/` are the same there, and that the commands work.

Give it to somebody who has never met the tool and watch without helping. Where they stop, the lesson is wrong, not they.

## Adding an incident

Build it as JSON first, following [docs/scenarios.md](docs/scenarios.md), or with `/forge-incident` in Claude Code.

```sh
node bin/wakeful.mjs check my-incident.json     # fair?
node bin/wakeful.mjs page my-incident.json      # any good?
```

Watch somebody play it who does not know the answer. That tells you more than anything else. Then move it to `src/content/incidents.js`, where the tests check it in the same way, and give it a stage in `src/content/path.js`.

Good ones have one cause, one honest clue, and a tempting first move that does not help.

## Adding an experiment

`src/content/experiments.js` begins with a description of the fields. Before you write, answer this: what would most people get wrong, and what do they believe that makes them get it wrong? If most would get it right, it is a fact, not an experiment. Then give it a place on the path in `src/content/path.js`, after the lessons it builds on.

## Writing

Short sentences, ordinary words, in the present tense. Say what happens before you say what it is called. No exclamation marks, no jokes at the expense of somebody who does not know something yet. If a number appears, it comes from a run.
