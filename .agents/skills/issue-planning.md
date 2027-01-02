---
title: Issue planning
canonical: .agents/skills/issue-planning.md
self-maintaining: true
---

# Issue planning

GitHub issues plus their project status are the work list. This
is the one canonical statement of that rule; every other
document references it. There is no plan file, requests
directory or second work list in the repo. One issue is one
task.

- Open or reuse the owning issue before work starts, from the
  matching template in `.github/ISSUE_TEMPLATE/` so it is born
  compliant: checklist of contract rows, exactly one priority
  label, and its initial status label (bug -> `Todo`, decision
  -> `Draft`, feature/task/request -> `Backlog`; derivation in
  [reconcile-issues](reconcile-issues.md)). The issue holds the
  full plan, the acceptance criteria, the non-goals and the
  current progress, and it is updated as progress changes, not
  only at the end.
- Write acceptance so it can be checked: each criterion names how it
  will be proven, by test, command, screenshot or live view.
- Name unknowns as unknowns and label proposals as proposals. Never
  present an unapproved proposal as decided, and never invent scope
  to fill a gap.
- Requirements timing: the contract for intended behaviour is
  written in `.agents/requirements/` before building, and the
  same change that implements it updates the requirements to
  the implemented behaviour, so requirements always describe
  the system as intended and as built, never only one of the
  two (reconstructable is defined in `.agents/AGENTS.md`
  § Binding rules).
- A PR binds its owning issue in its body with an Advances or
  Closes completed-vs-remaining checklist and updates the
  issue's progress in the same change. A PR without an owning
  issue cannot be ready (see
  [branch-and-stack](branch-and-stack.md)).
- When a task turns out to be several tasks, split it into one issue
  per task and link them; do not grow one issue into a programme.
- Close an issue only when its acceptance is met and verified,
  or when the maintainer decides to drop or supersede it, with
  the reason recorded and the terminal label applied
  (`status/dropped` / `status/superseded`); a dropped issue is
  not Done.
- Plan against the canonical-definition and fix-the-root skills
  (`.agents/skills/canonical-definition.md`,
  `.agents/skills/fix-the-root.md`).
