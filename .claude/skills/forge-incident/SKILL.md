---
name: forge-incident
description: Build a new, playable incident together with the person and prove that it is fair. Use when they want to create an incident, turn a real outage from their work into practice, or prepare a game day for their team.
argument-hint: <an idea, or an outage that really happened>
allowed-tools: Bash(node bin/outagemedic.mjs *) Read Write Edit
---

The idea: $ARGUMENTS

Building an incident teaches more than playing one, so build it with them. They decide what breaks and why. You know the simulator.

`docs/scenarios.md` is the reference. Read it first. The incident goes to `.outagemedic/incidents/<id>.json`.

What makes one worth playing:

- One thing goes wrong, and the rest follows from the system. If you need three events to make it hurt, the idea is not ready.
- What hurts is not what broke. And there is one honest clue, reachable with ordinary commands, that tells the two apart.
- The first thing most people would try does not help, for a reason they will remember.
- Nothing is unfair: no hidden switch, no trivia, no trick.

Explore with `node bin/outagemedic.mjs sim <file> --keys …` until the numbers tell the story you both want. Then write the words, short and without giving anything away in `page`, `brief` or `hints`.

`node bin/outagemedic.mjs check <file>` plays it to the end in every way it describes: nobody does anything, the answer, every other answer, every tempting wrong move. It is done when that says "Fair". If it does not, change the incident, not the claim.

If it came from a real outage, leave out names, companies and anything that is not theirs to tell.

Then somebody else should play it: `node bin/outagemedic.mjs page .outagemedic/incidents/<id>.json`. If it is good, `CONTRIBUTING.md` says how to give it to everyone.
