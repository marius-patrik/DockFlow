# ADR-0037: Merge queue = DIY batch train, policy-encoded triggers

- Status: Superseded 2027-01-02 by the book-PR landing model
  (.agents/skills/book-merge.md, issue #1973); the DIY batch train
  scripts are retired. Body kept as historical record.
- Date: 2026-12-28

## Context

Strict dev (PR head must contain current dev tip) makes serial
landing quadratic: every merge invalidates every other open PR and
each re-runs full CI (median 5.7m; 2026-12-28 measured 51-93 open
PRs into dev, 87 auto-merge armed, 68% of runner-minutes on
DIRTY/BEHIND heads). Queue options researched 2026-12-28:

- GitHub native merge queue: unavailable on a personal-account
  repository (organization-owned repos only). Not an option until
  the repo moves to an org.
- Self-hosted batching queues (MergeLoop, merge-steward): young
  projects; speculative merging multiplies CI runs per speculation,
  which is the cost strict dev already imposes — adopting one adds
  a service to operate for negative expected CI savings today.
- Kodiak: mature but serial-only; serial is the failure mode.
- DIY batch train (already built): `.dev/scripts/land-all.ts`
  size-balanced batches off dev, union conflict resolution,
  split-on-fail bisect, auto-merge armed, fail-fast on required
  checks; branch hygiene caps armed auto-merge to batch PRs +
  oldest landable PR. Measured working through the 2026-12-28 pile.

The remaining cost was coordinator judgement: when to batch, when
to freeze new production, when serial is allowed. That is now a
trigger table, not a call.

## Decision

- The DIY batch train is the merge queue. Revisit native queue if
  the repo moves to an organization; revisit self-hosted batching
  only if batch-train CI waste is measured above its operating cost.
- Trigger table in `.dev/scripts/landing-policy.ts` (unit-tested),
  consumed by dispatch/merge-queue/land defaults:
  ready PRs into dev <= 4 serial oldest-first; 5-12 batch train
  (`bun run land`); >= 13 mega batch (`bun run land --batches 8`)
  and production admission frozen in `.dev/scripts/dispatch.ts`
  (integration slugs exempt) until the pile drops below 13.
  `.dev/scripts/merge-queue.ts` refuses serial merges in mega mode
  (`--force-serial` override, recorded in TODO).
- Admission caps stay: WIP limit 24 unlanded tips + dirty
  worktrees (dispatch), auto-merge cap batch PRs + oldest
  (branch hygiene), one tip per stack.
- Local typecheck is sharded + incremental with identical options
  and coverage (`.dev/scripts/typecheck.ts`); CI keeps the single
  full-program gate. Preflight is enforced on push
  (`.githooks/pre-push`, `.dev/scripts/github-push.ts` gate), explicit
  skip only.

## Consequences

Landing throughput no longer depends on a coordinator noticing the
pile: dispatch stops production at mega size, merge-queue refuses
the serial path that invalidates the pile, and the batch command
is named by the refusing script. Thresholds change in one module
with tests, not in chat.

## Amendment (2026-12-29)

Superseded in part (2026-12-29): `dev` is direct-push — strict PR protection / up-to-date invalidation above is historical, and the WIP cap number is deferred (production is capped by landing rate). The DIY batch train remains the landing mechanism for batches; external PRs are never auto-merged and need the maintainer's approval.

## Amendment (2027-01-01, governance #1973)

The DIY batch train as merge queue is superseded by the book model: finished branches fold conflicts-only into one book PR, CI once on the book head, fix in the book, merge the book to dev; no direct-push land queue and no stacked PRs (2026-12-31). Trigger table and land-all machinery are historical unless re-adopted under that model.
