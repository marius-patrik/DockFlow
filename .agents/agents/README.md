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

Generated from this directory by `bun run docs:index` (checked
in verify's docs shard); do not hand-edit between the markers.

<!-- generated-index:start -->

| Role | Title | Owns | Skills |
|---|---|---|---|
| [alignment](alignment.md) | Alignment agent | makes records match reality | [alignment](../skills/alignment.md), [memory-hygiene](../skills/memory-hygiene.md), [evidence](../skills/evidence.md) |
| [audit](audit.md) | Audit agent | finds where records and reality differ | [audit](../skills/audit.md), [evidence](../skills/evidence.md) |
| [coordinator](coordinator.md) | Coordinator agent | runs dispatched tracks live and lands them in order | [coordination](../skills/coordination.md), [branch-and-stack](../skills/branch-and-stack.md), [decision-asking](../skills/decision-asking.md), [book-merge](../skills/book-merge.md) |
| [implementation](implementation.md) | Implementation agent | builds one bounded unit and proves it done | [implementation](../skills/implementation.md), [configurability](../skills/configurability.md), [performance](../skills/performance.md), [evidence](../skills/evidence.md) |
| [merge](merge.md) | Merge agent | lands finished branches into dev through one book merge | [book-merge](../skills/book-merge.md), [branch-and-stack](../skills/branch-and-stack.md), [evidence](../skills/evidence.md) |
| [orchestrator](orchestrator.md) | Orchestrator agent | designs and adapts the structure of the work | [orchestration](../skills/orchestration.md), [branch-and-stack](../skills/branch-and-stack.md), [decision-asking](../skills/decision-asking.md), [book-merge](../skills/book-merge.md) |
| [planning](planning.md) | Planning agent | defines what done means before work starts | [issue-planning](../skills/issue-planning.md), [decision-asking](../skills/decision-asking.md), [interpretation](../skills/interpretation.md), [record-requests](../skills/record-requests.md) |
| [review](review.md) | Review agent | verdict on a finished change against its acceptance | [review](../skills/review.md), [evidence](../skills/evidence.md), [book-merge](../skills/book-merge.md) |

<!-- generated-index:end -->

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
