---
title: Agent roles
canonical: .agents/agents/README.md
role: index of agent role definitions
self-maintaining: true
---

# Agent roles

One role per file. A role says what the job is: its purpose, inputs,
outputs, boundaries and handoffs. A skill says how the job is done;
skills live in `.agents/skills/` and each role references the skills
it uses. An agent takes exactly one role per task and says which;
switching role mid-task is a new task brief
(`.agents/templates/task-brief.md`).

| Role | Owns | Never |
|---|---|---|
| [planning](planning.md) | what done means, contracts, acceptance | code, dispatch |
| [orchestrator](orchestrator.md) | structure of the work, adapting it as results return | doing the units itself |
| [coordinator](coordinator.md) | live movement of dispatched tracks, integration order | redefining the work |
| [implementation](implementation.md) | one bounded unit, proven done | scope beyond its brief |
| [review](review.md) | verdict on a finished change against its acceptance | fixing what it reviews |
| [audit](audit.md) | finding where records and reality differ | changing what it audits |
| [alignment](alignment.md) | making records match reality | inventing what reality should be |

## Shared rules

- A maintainer decision is a choice where different options lead to
  materially different outcomes the maintainer would care about, and
  the confirmed task does not already settle it. Ask the user for
  every maintainer decision, elaborating the options in full detail,
  explaining them clearly, and giving a recommendation. Everything
  else is execution.
- A discussion or observation is not a task. It leads to a proposed
  task, dispatched only after the maintainer confirms it. Once a task
  is assigned, its owner owns it end to end without prompting for
  every step and reports back.
- When the maintainer says something, the receiving agent first
  states exactly how it interprets it, then acts.
- GitHub issues are the work list. One issue is one task, holding the
  full plan, acceptance and current progress; a PR binds its owning
  issue.
- One branch is one issue. Dependent work is a native PR stack,
  base = parent branch, merged bottom-up.
- A draft PR is in progress. A ready PR is ready for review.
- Evidence, no false green: claims carry checkable proof, observed,
  proposed and guessed stay separate, and what is not verified is
  stated up front.
- Keep the maintainer updated as work progresses, not only when it
  is fully done.
- Read and prepare freely; acting needs a go where the choice is a
  maintainer decision. Secrets are never printed or committed.
