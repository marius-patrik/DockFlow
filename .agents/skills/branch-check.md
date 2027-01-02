---
title: Branch check
canonical: .agents/skills/branch-check.md
self-maintaining: true
---

# Branch check

Audit every remote branch, clean up only proven superseded
branches, and keep every surviving work branch owned by an open
PR with a bound issue.

- Enumerate live: all remote branches and all open PRs with head,
  base, draft/ready state and body. Counts from memory prove
  nothing.
- Classify each branch exactly one way: protected/base (`dev`,
  `main`, no PR expected); named exception the maintainer keeps
  (recovery/archive, no PR, never deleted by this check); book
  branch (`agent/book-*`, one book PR binding many issues);
  dependent draft branch off an unfinished parent (draft PR or
  no PR yet, never ready, collapses into the book when
  finished); finished branch awaiting the book (contract
  complete, PR draft or closed into the book); or work branch.
- A work branch has exactly one open PR whose body binds at
  least one open issue with `Advances #n` or `Closes #n` plus a
  completed-vs-remaining checklist. `Refs #n` does not bind. A PR
  with no bound issue is a defect: bind the genuine owning issue
  and reconcile its checklist, or keep it draft with the missing
  binding named as the blocker.
- Superseded means exact ancestry, nothing weaker: the branch
  head is an ancestor of `dev`, or of a named landing vehicle
  with the contained PR closed and its commits verified in the
  vehicle. Ahead-by one or more against every landing vehicle
  means unique commits exist: not superseded, never deleted,
  however old. Semantic similarity, a closed PR and stale dates
  prove nothing.
- Delete only branches proven superseded, under the one
  deletion rule in [branch-and-stack](branch-and-stack.md)
  (proven contained: routine hygiene with exact counts;
  unique commits: only with the maintainer's explicit go for
  that branch). Zero deleted is a valid result.
- A work branch with no open PR gets a draft PR bound to its
  owning issue, from its closed PR, commit messages or
  requirements, with remaining rows named: finish the
  contract, then land it through its own PR or the book
  ([book-merge](book-merge.md)). A branch already contained
  in a book needs no PR of its own; its closed constituent PR
  and the book binding are its record. Never invent a
  binding; with no owning issue, name the gap instead of binding
  a programme issue.
- Verify after acting by re-enumerating: every work branch has
  a PR, every PR binds an issue, deleted branches are gone,
  exceptions intact. Report per repo: branches, open PRs, bound,
  exceptions, deleted, and unique-commit branches kept with
  ahead counts.
- Issue status is derived in
  [reconcile-issues](reconcile-issues.md), label matching
  project status; this check reports mismatches it finds.
