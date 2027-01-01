---
title: Book merge
canonical: .agents/skills/book-merge.md
self-maintaining: true
---

# Book merge

Landing many finished branches is one book merge, never a sequence
of per-branch landings each gated on CI.

This skill is the one canonical landing model. Finished work
(definition in [branch-and-stack](branch-and-stack.md)) reaches
`dev` only through a PR to `dev`: a single finished task lands
as its own PR, and many finished branches land together as one
book PR. There is no direct-push, integrator or land-queue
landing path.

- Merge every finished branch into one book branch
  (`agent/book-<slug>`), PR against `dev`, draft while
  assembling. Between merges, fix conflicts only: resolve each
  conflict semantically once, in the book, keeping both sides'
  intent. No CI runs between merges, and no constituent branch
  is rebased onto `dev` or onto the book to be re-proven on
  its own. Unfinished and draft work stays out of the book
  until finished; a finished branch that conflicts is resolved
  in the book, not sent back for a rebase round.
- When everything finished is in the book, mark the book PR
  ready-for-review to trigger CI once on the book head (the
  ready definition, including when bound issues may move to
  In Review, is in [branch-and-stack](branch-and-stack.md)).
  Fix every failure in the book, at its root, until the book
  is green on its exact head. Auto-merge is armed only once
  the book is truly ready on that exact head; it never
  substitutes for the ready check, and any new commit restarts
  the exact-head proof.
- Exact CI failures are read from the PR, not the Actions UI: the
  CI failure comment workflow
  (`.github/workflows/ci-failure-comment.yml`, mechanism in
  `.dev/scripts/ci-failure-comment.ts`) keeps one comment per head
  naming the failed job, failed step, root files, failing tests and
  log excerpt, updated in place on reruns. Fix from that comment.
- Merge the green book into `dev` once. Verify `dev` CI on the
  merged head; a red `dev` is fixed forward in the book's follow-up,
  not by unmerging.
- The book PR body binds every constituent issue with an
  Advances or Closes checklist naming exactly which rows the
  book completed and which remain; an Advances binding that
  does not advance is not a binding. Issue status while the
  book is open, and after it lands with rows remaining, is
  derived in [reconcile-issues](reconcile-issues.md).
- Once a constituent PR's commits are verified contained in the
  book, close that PR and delete its branch under the deletion
  rule in [branch-and-stack](branch-and-stack.md); the commits
  live in the book. Exact counts before and after, never "about".
- No native PR stacks. A ready PR whose base is not `dev`, or
  whose branch contains another ready PR's branch, collapses
  into the book the same way. Dependent unfinished work stays
  a draft branch off its parent until finished, then collapses
  into the book, never landing bottom-up.
- The dfconfig guardrail (`.agents/AGENTS.md` § Binding rules)
  binds landing too: PR #886 is never merged as a book
  constituent or otherwise.
