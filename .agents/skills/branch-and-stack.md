---
title: Branch and landing
canonical: .agents/skills/branch-and-stack.md
self-maintaining: true
---

# Branch and landing

This skill is the one canonical home for the branch rule, the
ready definition and the branch-deletion rule. Every other
document references it; none restates it.

- One branch is one task: one related change, in atomic commits,
  each commit one coherent change that builds and can be reviewed
  on its own. Not a branch per row, theme, checkbox or
  micro-slice; follow-up commits for the same task go on the same
  branch. A branch normally binds one owning issue. The named
  exceptions bind many, each with a completed-vs-remaining
  checklist: a book PR (see [book-merge](book-merge.md)) and a
  governance or sweep PR whose owning issue enumerates the bound
  issues. A task spanning two issues is split or explicitly bound
  to both; two tasks in one issue are split into two issues.
- No native PR stacks. Dependent unfinished work is a draft
  branch off its parent branch, with no ready PR based on it;
  when it finishes it collapses into the book, never landing
  bottom-up as a stack layer. A ready PR's base is `dev`.
- **Finished** means contract complete: requirements and the
  owning issue's checklist match what the branch delivers, and
  remaining rows are named. Finished is the bar for entering a
  book; a finished branch's own CI need not be green, because
  the book runs CI once on the combined head.
- **Ready means ready to merge**, and is defined only here. A PR
  is ready when all of these hold on its exact head: contract
  complete (finished, above); CI green on the exact head for
  the checks its class triggers (docs-only PRs: the docs shard
  and aggregator; every other PR to `dev`: the full required
  set); mergeable and not behind base; code review complete;
  and, where UI changed, the canonical screenshots reviewed
  (`.dev/screenshots/<surface-id>.png`, see `.agents/AGENTS.md`
  § Verification). Anything else is not ready, whatever the
  GitHub draft flag says. The flag is set to ready-for-review
  only when contract, review and screenshots are complete, in
  order to run exact-head CI; bound issues move to In Review
  only when CI is green and the PR is truly ready, and a PR
  whose CI goes red or whose contract reopens returns to draft
  or is fixed on the same head until green. There is no
  separate "ready for review" state. Mechanical check:
  `.dev/scripts/pr-ready-gate.ts`. Issue status derivation from
  ready/draft bindings lives in
  [reconcile-issues](reconcile-issues.md).
- Landing is defined in [book-merge](book-merge.md): finished
  work reaches `dev` only through a PR to `dev` — the task's
  own PR, or one book PR folding many finished branches.
  Direct pushes to `dev`, integrator or land-queue direct-push
  batches, and per-branch rebase-and-CI rounds are not landing
  models. Named exceptions: `dev` -> `main` promotion PRs, and
  external contributions, which merge only with the
  maintainer's approval and are never auto-merged.
- Push every commit; a failed push is not done. Keep the working
  tree clean between changes.
- Branch deletion, one rule: a branch proven contained in
  `dev` or in a named landing vehicle (exact ancestry, or its
  constituent PR closed with commits verified in the vehicle)
  is deleted as routine hygiene under standing go, with exact
  counts before and after. A branch with unique commits —
  ahead of every landing vehicle — is never deleted without
  the maintainer's explicit go for that branch, however old it
  is. The same rule covers its clean worktree.
