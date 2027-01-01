---
title: Reconcile issues
canonical: .agents/skills/reconcile-issues.md
self-maintaining: true
---

# Reconcile issues

Reconcile every issue in DockFlow and DarkFactory against reality:
canonical status derived once, labels and project boards matching it,
PR bindings real, fix issues in Todo, staleness, gaps and
contradictions named with exact counts. Fix what is clear in the
same run; name what needs a maintainer decision instead of guessing.

## Canonical status, derived not stored twice

Derive each issue's one canonical status from live facts, in
this precedence order — the first matching rule wins:

1. Closed issue: **Done**, unless it was closed as dropped or
   superseded, which keeps its terminal label (`status/dropped`,
   `status/superseded`) and is never rewritten to Done.
2. Open human-decision issue awaiting the maintainer's decision
   (label `decision`, created from the decision template):
   **Draft**. Draft here is a project status for issues, not a
   draft PR. It wins over every rule below: a decision issue
   that is also a fix, or is bound by a PR, stays Draft while
   the decision is pending, because the work cannot proceed
   past it. It clears when the decision is recorded (see
   [decision-asking](decision-asking.md)); the issue is then
   closed or converted to a task and its status re-derived.
3. Open issue bound by a truly ready PR: **In Review**. Ready
   is defined once in [branch-and-stack](branch-and-stack.md);
   a non-draft flag alone never makes an issue In Review.
4. Open issue bound by a PR that is not truly ready (draft, or
   ready-flagged with CI pending or red): **In Progress**. A
   truly-ready binding wins over a not-ready binding.
5. Open unbound fix issue, or open issue whose bound work has
   landed with rows remaining (an Advances binding merged, the
   remaining checklist rows still open, no open PR bound):
   **Todo**. Landed-with-remaining is Todo, not Backlog and
   not Done: the next slice is unbound work on a known issue.
6. Any other open issue: **Backlog**.

Parity work and explicitly-later work are expressed by labels
and priority, never by status: a parity issue bound by a draft
PR is In Progress, an unbound parity feature is Backlog, and a
parity fix unbound is Todo, exactly like any other issue.

A PR marked ready with unfinished contract rows is a
contradiction: finish the rows or return it to draft.

## Labels and project boards match the derivation

- Every issue carries exactly one status label, equal to its
  canonical status: `Draft`, `Backlog`, `Todo`, `In Progress`,
  `In Review`, or `Done` (plus named terminal exceptions
  above). Zero or two status labels is a defect; fix it in the
  run. Every open issue also carries exactly one priority
  label (`priority/p0`..`priority/p3`) and a checklist; missing
  priority or checklist is a gap to fix or name, not a state.
- Every project board the issue sits on shows the same status:
  DockFlow project, DarkFactory project, and the Global project.
  Issue state, label, and every board agreeing is the bar; one
  surface disagreeing (for example label `Backlog`, board
  `In Progress`) is a mismatch to fix, not a nuance.
- Spelling is canonical everywhere: `Todo`, not `ToDo`. A board
  whose Status field lacks an option (`Draft` or `In Review`
  missing, `ToDo` enforced by automation) cannot hold the
  canonical status: fix
  the taxonomy in the owning code/config, never by repeated live
  edits that automation reverts and that clear item values. Until
  the taxonomy lands, report the board as blocked with the owning
  issue named, and keep labels canonical.
- Closed issues with null board status are a known automation gap:
  count them, do not bulk-force thousands of values automation
  will fight; the taxonomy fix owns restoring them.

## Fix issues and Todo

- A fix issue is a bug, defect, regression, broken behaviour, or
  pipeline failure with a concrete wrong behaviour to repair.
  Features, tasks, and programme/parent issues are not fixes,
  however urgent.
- Classify from title, body, and labels together; a `[Bug]` title
  without the `bug` label is still a fix, and a programme issue
  carrying `bug` is mislabelled: remove the label. Only fix issues
  carry `bug` (or the repo's pipeline-failure label).
- Unbound fix issues are **Todo** (status and label), so the fix
  queue is enumerable at a glance, as are landed-with-remaining
  issues under rule 5 above. Bound fixes follow their PR:
  truly-ready-bound In Review, otherwise In Progress; a fix
  awaiting a maintainer decision is Draft (rule 2). Closed
  fixes are Done. Todo is never a parking lot for features or
  tasks that have not landed anything.

## PR bindings

- Every open PR binds at least one open issue with `Advances #n`
  or `Closes #n` and a completed-vs-remaining checklist naming
  exactly which rows the PR completes and which remain. `Refs #n`
  does not bind. An Advances binding must actually advance the
  issue; a Closes binding must complete it.
- Defects to fix or name: PR with no bound issue; binding to a
  closed issue while work remains; duplicate binding lines;
  checklist absent or with no remaining rows named; all issue
  boxes checked but bound Advances instead of Closes; checked
  rows carrying an open remainder ("Remaining: ...") without a
  split open row.
- Never invent a binding to a programme issue that explicitly
  does not own the work. If no genuine owning issue exists, the
  PR stays draft and the missing binding is the named blocker,
  or the maintainer decides the binding.

## Cross-repo precedence

This derivation is canonical for DockFlow and DarkFactory
status vocabulary. Repo-specific exceptions (terminal labels,
board names) live in the table in this skill; where DarkFactory
governance states a different status rule, this derivation
wins for status and the conflict is named as a finding in the
repo that diverges, never resolved by silently following both.

## Staleness, gaps, contradictions

Audit and count, per repo:

- Staleness: open issues by age; last-update time is not proof of
  progress because bulk status touches mask it. Pipeline-failure
  issues: verify the failure is still live or close as stale with
  evidence. Duplicate titles and duplicate/contradicting issue
  pairs covering the same work.
- Gaps: open issues with no checklist rows, no priority, no
  comments; requirements rows with no owning issue; advertised
  behaviour with no requirement row. Programme-level rows may be
  accepted gaps only when named as such.
- Contradictions: status label vs board vs issue state; multiple
  status labels; `bug` on non-fixes or missing on fixes; ready PR
  with open contract rows; draft PR with contract complete;
  checked requirement rows contradicted by code; bindings that
  disagree with the bound issue's own text.

## Procedure

1. Enumerate live, paginated, never from memory: all issues
   (state, labels, created/updated, checklist rows), all open PRs
   (draft/ready, body bindings, checks), all project board items
   with Status values, for both repos.
2. Derive canonical status per issue; classify fixes; compute
   mismatches, binding defects, staleness, gaps, contradictions
   with exact counts before changing anything.
3. Fix clear cases in the same run: status labels, board values
   the taxonomy can hold, wrong `bug` labels, duplicate labels,
   binding text that already has a genuine owner. Batch API calls
   and respect rate limits; a rate-limited re-verification is
   reported as not verified, never as clean.
4. Name decisions instead of guessing: taxonomy changes, binding
   choices with no genuine owner, duplicate pairs where either
   could own the work, pipeline failures of unknown liveness,
   priority/checklist gaps that may be accepted programme rows.
5. Re-enumerate after acting and verify: every open issue exactly
   one status label equal to canonical, boards matching where the
   taxonomy allows, zero unbound PRs, zero stale bindings. Report
   exact counts per repo: total, open, closed, per canonical
   status, fixes and Todo, mismatches before and after, gaps,
   contradictions, decisions needed. Zero is a valid result;
   unverified is stated up front.
