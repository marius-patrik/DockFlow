---
title: Skills
canonical: .agents/skills/README.md
self-maintaining: true
---

# Skills

A skill says how a job is done. A role in `.agents/agents/` says
what the job is and references the skills it uses. One skill per
file, how only: no role boundaries, no task state, no personal
facts.

Generated from this directory by `bun run docs:index` (checked
in verify's docs shard); do not hand-edit between the markers.

<!-- generated-index:start -->

| Skill | Title | How |
|---|---|---|
| [alignment](alignment.md) | Alignment | Repair records so they match reality, from audit findings or a directly observed difference. |
| [audit](audit.md) | Audit | Compare records with reality and report every difference with evidence. |
| [book-merge](book-merge.md) | Book merge | Landing many finished branches is one book merge, never a sequence of per-branch landings each gated on CI. |
| [branch-and-stack](branch-and-stack.md) | Branch and landing | This skill is the one canonical home for the branch rule, the ready definition and the branch-deletion rule. |
| [branch-check](branch-check.md) | Branch check | Audit every remote branch, clean up only proven superseded branches, and keep every surviving work branch owned by an open PR with a bound issue. |
| [canonical-definition](canonical-definition.md) | Canonical definition | Define once, canonically, in a form everything else derives from, including copies. |
| [configurability](configurability.md) | Configurability | Everything is configurable. |
| [coordination](coordination.md) | Coordination | Move dispatched tracks live without collisions and without redefining the work. |
| [decision-asking](decision-asking.md) | Decision asking | A maintainer decision is a choice where different options lead to materially different outcomes the maintainer would care about, and the confirmed task does not already settle it. |
| [evidence](evidence.md) | Evidence | Every claim carries checkable proof. |
| [fix-the-root](fix-the-root.md) | Fix the root | Do not compensate, fix the root. |
| [implementation](implementation.md) | Implementation | Build one bounded unit against its contract and prove it done. |
| [interpretation](interpretation.md) | Interpretation | When the maintainer says something, first state exactly how it is interpreted, then act on that interpretation. |
| [issue-planning](issue-planning.md) | Issue planning | GitHub issues plus their project status are the work list. |
| [memory-hygiene](memory-hygiene.md) | Memory hygiene | Keep the written record one canonical, current, deduplicated source of truth. |
| [orchestration](orchestration.md) | Orchestration | Decompose a confirmed task into bounded units and adapt the structure as results return. |
| [performance](performance.md) | Performance | Performance is an architectural property, not a finishing step. |
| [reconcile-issues](reconcile-issues.md) | Reconcile issues | Reconcile every issue in DockFlow and DarkFactory against reality: canonical status derived once, labels and project boards matching it, PR bindings real, fix issues in Todo, staleness, gaps and contradictions named with exact counts. |
| [record-requests](record-requests.md) | Record requests | Requests are GitHub issues, not files. |
| [review](review.md) | Review | Check a finished change against its owning issue's acceptance and give a verdict with reasons. |

<!-- generated-index:end -->
