---
title: Branch and stack
canonical: .agents/skills/branch-and-stack.md
self-maintaining: true
---

# Branch and stack

- One branch is one issue. The branch carries that issue's work and
  nothing else, in atomic commits: each commit is one coherent
  change that builds and can be reviewed on its own.
- Dependent work is a native PR stack: each PR's base is its parent
  branch, not `dev`, so every diff shows only its own issue. Merge
  bottom-up; when a root merges, its children retarget and the next
  layer becomes the root.
- A draft PR is in progress. A ready PR is ready for review. Mark a
  PR ready when the work is finished and proven, not when merging is
  wanted; merging is a maintainer decision.
- Push every commit; a failed push is not done. Keep the working
  tree clean between changes.
- Branch and worktree deletion happens only with the maintainer's
  explicit go, after the work is verified on the remote.
