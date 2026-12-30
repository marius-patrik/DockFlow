---
title: Quality and CI requirements
status: implemented
updated: 2026-12-30
---

# Quality and CI

Status: implemented. The verify gate, CI sharding, landing rules, and
zero-defect standards below are live (AGENTS.md § Verification,
§ Landing, § Autonomy & gates); TODO holds everything except editor
parity checklist work, which lives in BACKLOG.

## Purpose

Production commercial grade, proven automatically: error hunting is
automated so human testing is judgement and input. A feature or parity
box is done only when implemented and verified end to end, and status
numbers are measured, timestamped, and reconciled before quoting.

## Behaviour and interfaces

- `bun run verify` (`.dev/scripts/verify.ts`; `--quick` skips build and
  headless) runs docs presence, requirements checkbox counts, format,
  lint, typecheck, unit tests, build, dead-code check (knip; zero
  dead files/deps/exports), smoke tests (`.dev/scripts/*-smoke.ts` on the
  host locally; in CI exactly once inside the app image, below), and
  headless screenshot/DOM plus flow
  tests when Chrome and a dev server are available. Exit 1 on any
  failure; failures are reported honestly and skips always carry a
  reason.
- `bun run preflight` checks changed-files format/lint against
  `origin/dev` before every push, enforced by git hooks and the push
  script; typecheck is sharded and incremental locally with the same
  coverage, single-program in CI.
- CI shards the verify sections across parallel docs/static-tests/
  build/headless jobs plus named Typecheck/Lint/Format/Dead code jobs
  running the identical package scripts. The smoke suite runs
  exactly once in CI, inside the app image built from the root
  `Dockerfile` (the `smoke-container` job,
  `.dev/scripts/smoke-container.ts`, against a Postgres service;
  `client-smoke` stays in the headless shard); the build shard only
  builds and measures the bundle. The `Verify` aggregator
  (`.dev/scripts/verify-aggregator.ts`, unit-tested) needs every
  shard, named job and `smoke-container`: a container smoke failure,
  skip or missing result on a full run fails Verify, while
  docs-only/behind-base runs accept the heavy jobs skipped by
  design. Full CI runs on `dev`/`main` push,
  `workflow_dispatch`, promotion PRs, and batch PRs; per-slice PRs
  skip CI, with local preflight and targeted tests proving the slice
  and the `dev` push proving the tree. Docs-only changes run the
  dependency-free docs shard plus aggregator. Checks are added in
  `.dev/scripts/verify.ts`, never in workflow YAML.
- Landing: `dev` is the direct-push integration branch; `main` is
  promotion-only by PR with strict up-to-date and full required
  checks. Slices are worktree commits off `dev`, one agent per
  slot/worktree/branch; the integrator batch-merges locally, verifies
  once per batch, and pushes `dev` directly — no vendor merge queue.
  External PRs are never auto-merged; the owner approves any outside
  PR. Done means merged to `dev`, pushed, CI green on the `dev` push,
  cleaned up, and verified live on the client; merged branches and
  worktrees are deleted and local branches always match GitHub.
- UI changes carry headless screenshots of the changed surfaces,
  captured as the e2e test account; screenshot automation plans
  surfaces from the diff and names any omitted, on PRs (inline
  comment) and on every direct `dev` landing push (step summary,
  images under `dev-<short-sha>/` on the screenshots branch), so a
  landed batch carries its visual evidence without a PR.

## Data and persistence

The work list is `.agents/PLAN.md` (TODO/BACKLOG/DECISIONS tables,
one row one task, sequential numbering, done rows removed), updated
in the same change as every completion, merge, request, or decision.
Product requirements live in `.agents/PRD.md`, binding rules in
`.agents/AGENTS.md`, decisions in `.agents/notes/decisions/`, requirements
checklists in `.agents/notes/requirements/`, contracts in
`.agents/notes/requirements/`, and detailed slice contracts in
`.agents/notes/plans/`. Artefacts are positive-only and current; git
history is the record of the past.

## Configuration

Risk tiers (`bun .dev/scripts/risk-tier.ts`) scale review: 0 docs-only,
1 ordinary, 2 schema/auth/deps/large, 3 gates/CI/secrets/rules.
Capacity is load-aware with a landing WIP cap — max load means max
landed, not max started — and heavy commands run through the
semaphore. Desktop self-hosted runners serve named checks when online
for non-fork heads, with hosted fallback.

## Invariants and security

- Zero defects in CI: ratcheted defect counts (any/as/suppressions,
  silent-disabled submits, raw inputs, profile-identity branches,
  styling literals, contrast failures) are zero, never baselined;
  arbitrary-number gates (file size, coverage %, bundle/latency
  budgets) do not exist — size limits warn only, one function per
  file is enforced, and performance is measured and reported.
- Tests prove what the app does: positive behaviour through the real
  API, exact results for filtering/redaction/rejection, a regression
  test with every bug fix. Gates check mechanism (parse, types,
  counts, links, registry sync, behaviour); semantic rules are
  judgement, briefed, reviewed on the diff, and audited by reading —
  never hardcoded string pins.
- Gates, CI, and acceptance tests are never edited to make a change
  pass. Dependency choices are discussed before adding. Secrets and
  personal data stay out of artefacts, chat, and screenshots.

## Verification

This contract verifies itself: a settled green full-CI run on the
`dev` push, the live client signed in across all panels with a clean
console, and reconciled counts (running/queued/planned/stale summing
to the total) in every status report.

## Links

- Product: [PRD §3, §9–§10](../../PRD.md); rules:
  [AGENTS.md](../../AGENTS.md); work list: [PLAN.md](../../PLAN.md)
- Decisions: [ADR-0022 parity checklists](../decisions/0022-parity-checklists.md),
  [ADR-0034 text-safe foregrounds](../decisions/0034-verify-gate-text-safe-foregrounds.md),
  [ADR-0035 CI verify environment](../decisions/0035-ci-verify-environment-and-icon-resolution.md),
  [ADR-0036 CI desktop pool](../decisions/0036-ci-desktop-pool-stack-child-queue.md),
  [ADR-0037 DIY batch train](../decisions/0037-merge-queue-diy-batch-train.md)
- Plans: [test-floor](../requirements/test-floor.md),
  [ci-up-to-date-branches](../plans/ci-up-to-date-branches.md),
  [autonomy](../plans/autonomy.md),
  [release-assets](../requirements/release-assets.md)
- Requirements: [database.md](database.md),
  [github.md](github.md),
  [vscode.md](vscode.md)
- Sibling contracts: [shell.md](shell.md),
  [native-updates.md](native-updates.md)
