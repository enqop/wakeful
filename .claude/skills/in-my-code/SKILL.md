---
name: in-my-code
description: Look for the failures practised in OutageMedic in a repository of the person's own. Use when they ask whether this could happen to them, or want to check their own services, manifests, Terraform or proxy configuration.
argument-hint: <path to a repository> [topic]
allowed-tools: Bash(node bin/outagemedic.mjs *) Read Grep Glob
---

Look at: $ARGUMENTS

This is the bridge from a simulator to their work. Read only, unless they ask for a change.

Take the ideas they have already met (`node bin/outagemedic.mjs log --json`), or the topic they named, and look for the same shape in real files. For example: retries at more than one layer, a caller that gives up later than its own caller, a liveness probe that asks a dependency, a CPU limit on something that has to be quick, a pool times the maximum number of pods against what the database accepts, an autoscaler and Git that both own `replicas`, a proxy that repeats a POST, a certificate that nothing watches.

Follow the numbers through the files until you can do the arithmetic, and show it. A finding is a sentence like "at 12 pods, this asks for 240 connections and `max_connections` is 200", with both places as `file:line`. Without the arithmetic it is a suspicion, and you say so. Look for what already protects them before you report that nothing does.

Bring at most three, the one that would hurt most first. Before you say what each would do, ask them. Then, if it can be modelled, run it with their numbers: `node bin/outagemedic.mjs sim -` (`docs/scenarios.md`), and say what the model leaves out.

If you find nothing worth their time, that is a good result. Say where you looked.
