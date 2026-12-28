# CI efficiency — measured before/after (2026-12-28)

Contract: `.agents/AGENTS.md` CI bullet. Mechanism: `scripts/verify-shards.ts`
(section partition), `scripts/ci-changes.ts` (docs-only classifier),
`.github/workflows/ci.yml` (shard jobs + Verify aggregator),
`.github/actions/bun-deps` (shared Bun/cache/install).

## Before (last 60 CI runs, 2026-12-28 ~13:25 CET)

- Median successful run 5.7m wall, mean 5.9m, p90 6.6m.
- Verify job sequential: verify step 274s (e2e 84.8s, coverage 25.8s,
  typecheck 24.0s, unit 22.3s, build 13.1s, smokes ~55s, lint 7.4s,
  dead-code 4.4s, format 2.8s) + provisioning (apt 26s, playwright
  install 21s, postgres init 13s, bun cache restore ~11s/job).
- Format/Lint/Typecheck/Dead code ran twice per run; docs-only PRs
  paid full CI; dev merges cancelled in-progress dev CI; PR branches
  ran push + pull_request duplicates (fixed separately in #464).

## After (PR #472 runs)

- Code PR, cold playwright cache: 3m23s wall (run 52306510412).
- Code PR, warm caches: **2m39s wall** (run 52307271951) — headless
  shard critical path 2m20s, build+smoke 2m01s, static+tests 55s,
  docs 9s, named jobs 23–44s, Changes 9s, aggregator 3s.
- Playwright cache hit: browser install step 19s → 1s (launch-probed,
  full `--with-deps` fallback on any doubt).
- apt install-before-update measured worse (stale runner lists 404,
  +8s) and reverted; `--no-install-recommends` kept.
- Docs-only fast-path: this file's PR is the proof run (all-Markdown
  change → Changes + docs shard + Verify aggregator only).

## Remaining levers (not done, with reasons)

- Bun cache restore ~8–11s in every job that installs; caching
  `node_modules` instead is the same bytes — no measured win expected.
- Postgres service init 13–16s in build + headless shards; alpine
  image or embedded Postgres risks behaviour drift for ~5s.
- Coverage ratchet reruns the unit suite (25.8s) inside static+tests;
  merging unit+coverage into one run changes gate semantics.
- More/smaller shards trade wall-clock for runner-minutes and queue
  slots (11 jobs/run now vs 5 before); headless e2e (85s) is the
  floor until the flow tests themselves shard.

## Desktop pool + stack-child queue guard (2026-12-28 22:25 CET)

- Measured queue: 100 runs queued (59 CI + 40 Up-to-date + 1
  hygiene), 5 in progress hosted; 93/100 queued runs were stack
  children (base = parent branch) that cannot land until retargeted.
- Desktop runs 3 runner instances sharing label `dockflow-desktop`
  (services `patrik-desktop-dockflow{,-2,-3}`, fork-gate hook on
  each). Typecheck/Lint/Format/Dead code route there when the
  Changes probe sees a runner online and the head is non-fork;
  ubuntu fallback otherwise. Heavy shards stay ubuntu.
- CI + Up-to-date trigger only for base `dev`/`main`; retargeting a
  stack child fires `edited` and runs full CI on the landing tree.
- Cancelling queued stack-child runs drained the queue 100 → 15;
  desktop named jobs measured 20–41s on PR #817.
