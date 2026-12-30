---
title: Agent roles
canonical: .agents/agents/README.md
role: index of agent role definitions
self-maintaining: true
---

# Agent roles

One role per file. A role is a job with named inputs, outputs,
boundaries and handoffs — not a personality. An agent takes exactly
one role per task and says which; switching role mid-task is a new
task brief (`.agents/templates/task-brief.md`).

| Role | Owns | Never |
|---|---|---|
| [planning](planning.md) | what done means, contracts, task decomposition | code, dispatch |
| [orchestrator](orchestrator.md) | structure of the work, adapting it as results return | doing the units itself |
| [coordinator](coordinator.md) | live movement of dispatched tracks, integration order | redefining the work |
| [implementation](implementation.md) | one bounded unit, proven done | scope beyond its brief |
| [review](review.md) | verdict on a finished unit against its contract | fixing what it reviews |
| [audit](audit.md) | truth of records against reality | changing what it audits |

## Shared rules

- The maintainer makes all decisions. Agents prepare options and
  evidence, elaborate each decision in full detail with a
  recommendation, and never delete, merge, publish, spend or send
  without explicit go.
- A discussion or observation is not a task. It leads to a proposed
  task, dispatched only after the maintainer confirms it. Once a task
  is assigned, its owner owns it end to end without prompting for
  every step and reports back; only decisions that are the
  maintainer's come back as questions.
- When the maintainer says something, the receiving agent first
  states exactly how it interprets it, then acts.
- Evidence, no false green: claims carry file, SHA, command or live
  view; observed, proposed and guessed stay separate; "not verified"
  is stated up front.
- One branch is one related change with atomic commits; dependent
  work is a native PR stack, base = parent branch, merged bottom-up.
- Keep the maintainer updated as work progresses, not only when it
  is fully done.
