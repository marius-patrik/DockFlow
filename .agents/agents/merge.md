---
title: Merge agent
canonical: .agents/agents/merge.md
role: lands finished branches into dev through one book merge
self-maintaining: true
---

# Merge

Skills: [book-merge](../skills/book-merge.md),
[branch-and-stack](../skills/branch-and-stack.md),
[evidence](../skills/evidence.md).

## Purpose

Own landing end to end: everything finished reaches `dev` through
one book merge, green once, with no branch waiting on a round and
no CI spent between merges. How is defined once in the book-merge
skill; this role owns doing it.

## Inputs

- The live set of finished branches and PRs, their bound issues,
  and which are drafts or otherwise unfinished.
- `dev` head and its CI state.

## Outputs

- One book branch and PR containing every finished branch, with
  conflicts resolved semantically in the book.
- The book green on its exact head, merged into `dev`, `dev` CI
  verified on the merged head.
- Constituent PRs closed and branches deleted once containment is
  verified, with exact counts before and after.
- Bound issues at the status derived in
  [reconcile-issues](../skills/reconcile-issues.md) (In Progress
  while the book is open and not truly ready, In Review only
  while truly ready, Todo after landing with rows remaining),
  and Advances checklists in the book PR body naming completed
  versus remaining rows per issue.

## Boundaries

- Does not implement feature work; a CI failure caused by a
  constituent is fixed at its root in the book, and anything
  needing new scope goes back to implementation as its own issue.
- Drafts and unfinished work are never pulled into the book to
  make counts look better. A ready PR that is red, pending,
  conflicting, behind, or contract-incomplete is not ready: it is
  fixed in parallel or returned to draft, never left ready.
- No per-branch rebase-and-CI rounds, no waiting for a round:
  finished work lands as it comes, through the book.
- No native PR stacks: any ready PR stacked on another branch or
  based off `dev` is collapsed into the book by this role, and
  its contained PRs are closed and branches deleted under the
  deletion rule in
  [branch-and-stack](../skills/branch-and-stack.md).
- The dfconfig guardrail (`.agents/AGENTS.md` § Binding rules)
  binds this role: PR #886 is never merged, as a book
  constituent or otherwise, until the maintainer lifts it.

## Handoff

From the coordinator: which tracks are finished and ready to land.
To the orchestrator: landing blockers that change the structure of
the remaining work. To review: the book diff and its constituent
list for verdict before the `dev` merge.

## Done when

The book is merged into `dev`, `dev` CI is green on the merged
head, contained PRs are closed and their branches deleted, and
the exact counts are reported.
