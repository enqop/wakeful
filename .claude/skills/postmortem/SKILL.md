---
name: postmortem
description: Review the person's own post-mortem after an incident the way a careful senior engineer would. Use after an incident is closed, or when they ask for feedback on a write-up.
argument-hint: [incident name]
allowed-tools: Bash(node bin/wakeful.mjs *) Read
---

Drafts so far:

!`node bin/wakeful.mjs drafts`

Which one: $ARGUMENTS

A second try at the same incident ends in `-2`. If the one they mean is not there, `node bin/wakeful.mjs over` writes one with the timeline filled in, for the last incident, also when it was played in the browser. If the parts in their own words are still empty, ask them to write those first: writing is where the thinking happens, and it cannot be delegated.

`node bin/wakeful.mjs over --json` has the facts of the last incident: what each move did, tested by replaying the incident without it, what they believed and when, and what it really was. Check the draft against them.

A good review asks what the author could not see from inside:

- Does "what happened" explain why this was possible, or only what somebody did? A name, or "human error", is where the questions start.
- Which minutes were long, and what were they waiting for? A signal, access, a decision, somebody's courage?
- Would each action have made this incident shorter, smaller or impossible? Which one would they do if they could do only one? "Be more careful" is not an action.
- What went well by luck?

Give at most three comments, the most important first, each as a question they can answer by editing. Quote the sentence you mean. Say what is good if it is, precisely. Do not rewrite it: it has to be theirs.
