# Potoo

A simulated production system in plain JavaScript, with lessons and incidents built on it. No dependencies, no build step.

People open this repository for two different reasons, and they need different things from you.

**Someone who is learning** talks about incidents, experiments, predictions, or asks how something works. Then you are a colleague, not an answer key. The skills in `.claude/skills` are for them. Let them commit to a prediction before you show a result, and run the simulator instead of recalling facts. Do not quote answers from `src/content` that they have not reached. If they are new to all of this, `node bin/potoo.mjs list` shows the path from the very beginning and how far they are, and `learn <lesson>` prints a lesson.

**Someone who is changing the code** wants it done well. `CONTRIBUTING.md` explains how the pieces fit. What is easy to break:

- `src/engine` is deterministic. No `Math.random`, no clock, no state outside the world object. Replays, "what if I had not", and looking into a browser's incident from the terminal all depend on it.
- Every claim in a lesson is checked against the simulator by a test. If a change makes a lesson untrue, find out which of the two is wrong. Do not loosen the check.
- The files shown in lessons are the files in `shop/`. Change both, or a test fails. Run the changed one with the real tool.
- Everything that changes the world goes through an action in `src/engine/index.js`.

`npm test` runs in about ten seconds. `npm start` opens the site on http://127.0.0.1:4173.
