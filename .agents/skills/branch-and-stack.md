---
title: Branch and stack
canonical: .agents/skills/branch-and-stack.md
self-maintaining: true
---

# Branch and stack

- One branch is one issue. The branch carries that issue's work and
  nothing else, in atomic commits: each commit is one coherent
  change that builds and can be reviewed on its own.
- No native PR stacks. Dependent unfinished work is a draft branch
  off its parent branch; ready work collapses into the book merge
  (see [book-merge](book-merge.md)), never a stack of ready PRs
  landing bottom-up.
- A draft PR is in progress. Ready means ready to merge (Patrik,
  2026-12-31): the contract is complete — requirements and the
  owning issue's checklist match what the PR delivers, remaining
  rows named — and CI is green on the exact head, mergeable and
  not behind base. Anything else stays draft: red, pending,
  conflicting, behind, or contract-incomplete work is never marked
  ready, and a ready PR that stops meeting this goes back to draft
  or is fixed until it does. Bound issues carry project status
  In Review only while their PR is truly ready; otherwise
  In Progress. Mechanical check:
  `.dev/scripts/pr-ready-gate.ts`.
- Push every commit; a failed push is not done. Keep the working
  tree clean between changes.
- Branch and worktree deletion happens only with the maintainer's
  explicit go, after the work is verified on the remote.
