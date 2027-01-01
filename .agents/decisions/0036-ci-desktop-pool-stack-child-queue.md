# ADR-0036: CI desktop runner pool and stack-child queue guard

- Status: Accepted 2026-12-28
- Date: 2026-12-28

## Context

Landing queue saturated 2026-12-28: 100 runs queued
(59 CI + 40 Up-to-date + 1 hygiene), 5 in progress hosted, desktop
runner online idle. 93/100 queued runs were stack children
(base = parent branch) that cannot merge to `dev` until retargeted,
starving dev-root PRs including landing batch #714.

## Decision

- The desktop runs three runner instances sharing label
  `dockflow-desktop` (services `dockflow-ci-runner{,-2,-3}`,
  fork-gate job-started hook on each).
- Typecheck/Lint/Format/Dead code route to the desktop pool when
  the Changes probe sees a runner online, the variable is true and
  the head is non-fork; ubuntu fallback otherwise. Heavy shards
  (postgres services, linux tools, headless) stay ubuntu.
- CI and Up-to-date trigger only for base `dev`/`main`. Retargeting
  a stack child fires `edited`, running full CI on the exact tree
  that would land; no stale-head green can merge.

## Consequences

Cancelling queued stack-child runs drained the queue 100 → 3.
Desktop named jobs measured 19–41s on PR #817. Stack children get
their first CI at retarget, so defects surface later in exchange
for roots landing first; batch landing remains the drain path.

## Amendment (2026-12-29)

Desktop runner pool is kept. `dev` is direct-push (branch-protection future deferred, PLAN DECISIONS); full CI runs on dev/main push, promotion and batch PRs.

## Amendment (2027-01-01, governance #1973)

Stack-child queue guard and fixed desktop pool are superseded: no stacked PRs (2026-12-31, dependent work collapses into the book PR) and CI capacity is dynamic per queued jobs across GitHub-hosted (first priority), desktop, Mac and VM (#1733). The historical measurement above stands as evidence, not as current policy.
