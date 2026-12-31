---
title: Book merge
canonical: .agents/skills/book-merge.md
self-maintaining: true
---

# Book merge

Landing many finished branches is one book merge, never a sequence
of per-branch landings each gated on CI.

- Merge every finished branch into one book branch. Between merges,
  fix conflicts only: resolve each conflict semantically once, in
  the book, keeping both sides' intent. No CI runs between merges,
  and no branch is rebased onto `dev` or onto the book to be
  re-proven on its own.
- When everything finished is in the book, run CI once on the book
  head. Fix every failure in the book, at its root, until the book
  is green on its exact head.
- Exact CI failures are read from the PR, not the Actions UI: the
  CI failure comment workflow
  (`.github/workflows/ci-failure-comment.yml`, mechanism in
  `.dev/scripts/ci-failure-comment.ts`) keeps one comment per head
  naming the failed job, failed step, root files, failing tests and
  log excerpt, updated in place on reruns. Fix from that comment.
- Merge the green book into `dev` once. Verify `dev` CI on the
  merged head; a red `dev` is fixed forward in the book's follow-up,
  not by unmerging.
- Drafts and unfinished work stay out of the book until finished:
  a constituent is finished only when its contract is complete
  (ready definition in [branch-and-stack](branch-and-stack.md));
  its own CI need not be green, because the book runs CI once.
  The book PR itself is ready only when that CI is green on its
  exact head — until then it is a draft in everything but the
  auto-merge armed on it, and its bound issues stay In Progress,
  moving to In Review only when the book is truly ready.
  A finished branch that conflicts is resolved in the book, not
  sent back for a rebase round.
- Every issue bound to a constituent PR carries project status
  In Progress while the book is open and not yet green, In Review
  only once the book is ready to merge. The book PR body binds every
  constituent issue with an Advances or Closes checklist naming
  exactly which rows the book completed and which remain; an
  Advances binding that does not advance is not a binding.
- Once a constituent PR's commits are verified contained in the
  book, close that PR and delete its branch; the commits live in
  the book. Exact counts before and after, never "about".
- No native PR stacks. Ready work is never stacked: a ready PR
  whose base is not `dev`, or whose branch contains another ready
  PR's branch, collapses into the book — merge the containing
  branch into the book fixing conflicts only, no CI between, then
  close every contained PR and delete its branch with exact
  counts. Dependent unfinished work stays a draft branch off its
  parent; when it is ready it collapses into the book the same
  way, never as a stack layer landing bottom-up.
