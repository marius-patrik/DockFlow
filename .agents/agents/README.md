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
| [alignment](alignment.md) | Alignment agent | makes records match reality | [alignment](../skills/alignment.md), [memory-hygiene](../skills/memory-hygiene.md), [evidence](../skills/evidence.md), [reconcile-issues](../skills/reconcile-issues.md) |
| [audit](audit.md) | Audit agent | finds where records and reality differ | [audit](../skills/audit.md), [evidence](../skills/evidence.md) |
| [coordinator](coordinator.md) | Coordinator agent | runs dispatched tracks live, prevents collisions, sequences finished work into the book | [coordination](../skills/coordination.md), [branch-and-stack](../skills/branch-and-stack.md), [decision-asking](../skills/decision-asking.md), [book-merge](../skills/book-merge.md), [reconcile-issues](../skills/reconcile-issues.md), [branch-check](../skills/branch-check.md) |
| [implementation](implementation.md) | Implementation agent | builds one bounded unit and proves it done | [implementation](../skills/implementation.md), [configurability](../skills/configurability.md), [performance](../skills/performance.md), [evidence](../skills/evidence.md), [branch-and-stack](../skills/branch-and-stack.md) |
| [merge](merge.md) | Merge agent | lands finished branches into dev through one book merge | [book-merge](../skills/book-merge.md), [branch-and-stack](../skills/branch-and-stack.md), [evidence](../skills/evidence.md) |
| [orchestrator](orchestrator.md) | Orchestrator agent | designs and adapts the structure of the work | [orchestration](../skills/orchestration.md), [branch-and-stack](../skills/branch-and-stack.md), [decision-asking](../skills/decision-asking.md), [book-merge](../skills/book-merge.md), [canonical-definition](../skills/canonical-definition.md), [fix-the-root](../skills/fix-the-root.md) |
| [planning](planning.md) | Planning agent | defines what done means before work starts | [issue-planning](../skills/issue-planning.md), [decision-asking](../skills/decision-asking.md), [interpretation](../skills/interpretation.md), [record-requests](../skills/record-requests.md) |
| [review](review.md) | Review agent | verdict on a finished change against its acceptance | [review](../skills/review.md), [evidence](../skills/evidence.md), [book-merge](../skills/book-merge.md) |

<!-- generated-index:end -->

## Shared rules

Canonical in the skills, each rule in exactly one home:
[issue-planning](../skills/issue-planning.md) (work list),
[branch-and-stack](../skills/branch-and-stack.md) (branch,
ready, deletion), [book-merge](../skills/book-merge.md)
(landing), [reconcile-issues](../skills/reconcile-issues.md)
(status), [branch-check](../skills/branch-check.md),
[decision-asking](../skills/decision-asking.md),
[record-requests](../skills/record-requests.md),
[canonical-definition](../skills/canonical-definition.md),
[fix-the-root](../skills/fix-the-root.md),
[interpretation](../skills/interpretation.md),
[evidence](../skills/evidence.md),
[coordination](../skills/coordination.md) and
[memory-hygiene](../skills/memory-hygiene.md). Ownership, one
owner each: dispatch inside a confirmed structure —
coordinator; structure and re-cutting — orchestrator; landing
— merge; record repair — alignment; issue status and branch
state — coordinator (reconcile-issues, branch-check);
maintainer decisions — the maintainer, asked under
decision-asking. Judgement with no skill
home stays here: an assigned task's owner owns it end to end without
prompting for every step and reports back; read and prepare freely,
acting needs a go where the choice is a maintainer decision; keep
the maintainer updated as work progresses, not only when it is done.
