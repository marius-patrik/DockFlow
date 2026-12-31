---
title: Issue planning
canonical: .agents/skills/issue-planning.md
self-maintaining: true
---

# Issue planning

GitHub issues are the work list. One issue is one task.

- Open or reuse the owning issue before work starts. The issue holds
  the full plan, the acceptance criteria, the non-goals and the
  current progress, and it is updated as progress changes, not only
  at the end.
- Write acceptance so it can be checked: each criterion names how it
  will be proven, by test, command, screenshot or live view.
- Name unknowns as unknowns and label proposals as proposals. Never
  present an unapproved proposal as decided, and never invent scope
  to fill a gap.
- A PR binds its owning issue in its body and updates the issue's
  progress in the same change. A PR without an owning issue is not
  ready for review.
- When a task turns out to be several tasks, split it into one issue
  per task and link them; do not grow one issue into a programme.
- Close an issue only when its acceptance is met and verified, or
  when the maintainer decides to drop it, with the reason recorded.
- Plan against the canonical-definition and fix-the-root rules in
  `.agents/AGENTS.md` (Binding rules): a plan that adds a parallel
  definition, or process compensating for structure, is wrong at
  planning time, not discovered later.
