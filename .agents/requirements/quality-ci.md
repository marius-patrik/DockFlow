---
title: Quality and CI requirements
status: implemented
updated: 2026-12-30
# req:quality-ci-0001
---

# Quality and CI <!-- req:quality-ci-0002 -->

Status: implemented. The verify gate, CI sharding, landing rules, and <!-- req:quality-ci-0003 -->
zero-defect standards below are live (AGENTS.md § Verification,
§ Landing, § Gates); TODO holds everything except editor
parity checklist work, which lives in BACKLOG.

## Purpose <!-- req:quality-ci-0004 -->

Production commercial grade, proven automatically: error hunting is <!-- req:quality-ci-0005 -->
automated so human testing is judgement and input. A feature or parity
box is done only when implemented and verified end to end, and status
numbers are measured, timestamped, and reconciled before quoting.

## Behaviour and interfaces <!-- req:quality-ci-0006 -->

- `bun run verify` (`.dev/scripts/verify.ts`; `--quick` skips build and <!-- req:quality-ci-0007 -->
  headless) runs docs presence, requirements checkbox counts, format,
  lint, typecheck, unit tests, build, dead-code check (knip; zero
  dead files/deps/exports), smoke tests (`.dev/scripts/*-smoke.ts` on the
  host locally; in CI exactly once inside the app image, below), and
  headless screenshot/DOM plus flow
  tests when Chrome and a dev server are available. Exit 1 on any
  failure; failures are reported honestly and skips always carry a
  reason.
- `bun run preflight` checks changed-files format/lint against <!-- req:quality-ci-0008 -->
  `origin/dev` before every push, enforced by git hooks and the push
  script; typecheck is sharded and incremental locally with the same
  coverage, single-program in CI.
- CI shards the verify sections across parallel docs/static-tests/ <!-- req:quality-ci-0009 -->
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
- Landing: `dev` is the integration branch, landed only by PR <!-- req:quality-ci-0010 -->
  (the task's own PR or one book PR, .agents/skills/book-merge.md);
  `main` is promotion-only by PR with strict up-to-date and full
  required checks. Tasks are worktree branches off `dev`, one
  branch one task; no direct pushes, no integrator or land-queue
  direct-push batches, no vendor merge queue.
  External PRs are never auto-merged; the owner approves any outside
  PR. Done means merged to `dev`, pushed, CI green on the `dev` push,
  cleaned up, and verified live on the client; merged branches and
  worktrees are deleted and local branches always match GitHub.
- UI changes carry headless screenshots of the changed surfaces, <!-- req:quality-ci-0011 -->
  captured as the e2e test account; screenshot automation plans
  surfaces from the diff and names any omitted, on PRs (inline
  comment) and on every direct `dev` landing push (step summary),
  so a landed batch carries its visual evidence without a PR.
  Exactly one canonical screenshot per surface lives in the repo at
  `.dev/screenshots/<surface-id>.png`, replaced in place by the
  automation on the PR branch / `dev` and gated for exact naming
  and completeness; there is no separate screenshots branch and no
  per-PR/per-landing archive.

## Data and persistence <!-- req:quality-ci-0012 -->

The work list is GitHub issues (one task per issue, full plan, <!-- req:quality-ci-0013 -->
acceptance and progress on the issue), updated
in the same change as every completion, merge, request, or decision.
Product requirements live in `.agents/PRD.md`, binding rules in
`.agents/AGENTS.md`, decisions in `.agents/decisions/`, requirements
checklists in `.agents/requirements/`, contracts in
`.agents/requirements/`, and detailed slice contracts in
`.agents/requirements/`. Artefacts are positive-only and current; git
history is the record of the past.

## Configuration <!-- req:quality-ci-0014 -->

Risk tiers (`bun .dev/scripts/risk-tier.ts`) scale review: 0 docs-only, <!-- req:quality-ci-0015 -->
1 ordinary, 2 schema/auth/deps/large, 3 gates/CI/secrets/rules.
Heavy commands run through the semaphore. Desktop self-hosted runners
serve named checks when online for non-fork heads, with hosted fallback.

## Invariants and security <!-- req:quality-ci-0016 -->

- Zero defects in CI: ratcheted defect counts (any/as/suppressions, <!-- req:quality-ci-0017 -->
  silent-disabled submits, raw inputs, profile-identity branches,
  styling literals, contrast failures) are zero, never baselined;
  arbitrary-number gates (file size, coverage %, bundle/latency
  budgets) do not exist — size limits warn only, one function per
  file is enforced, and performance is measured and reported.
- Tests prove what the app does: positive behaviour through the real <!-- req:quality-ci-0018 -->
  API, exact results for filtering/redaction/rejection, a regression
  test with every bug fix. Gates check mechanism (parse, types,
  counts, links, registry sync, behaviour); semantic rules are
  judgement, briefed, reviewed on the diff, and audited by reading —
  never hardcoded string pins.
- Gates, CI, and acceptance tests are never edited to make a change <!-- req:quality-ci-0019 -->
  pass. Dependency choices are discussed before adding. Secrets and
  personal data stay out of artefacts, chat, and screenshots.

## Verification <!-- req:quality-ci-0020 -->

This contract verifies itself: a settled green full-CI run on the <!-- req:quality-ci-0021 -->
`dev` push, the live client signed in across all panels with a clean
console, and reconciled counts (running/queued/planned/stale summing
to the total) in every status report.

## Links <!-- req:quality-ci-0022 -->

- Product: [PRD §3, §9–§10](../PRD.md); rules: <!-- req:quality-ci-0023 -->
  [AGENTS.md](../AGENTS.md); work list: GitHub issues
- Decisions: [ADR-0022 parity checklists](../decisions/0022-parity-checklists.md), <!-- req:quality-ci-0024 -->
  [ADR-0034 text-safe foregrounds](../decisions/0034-verify-gate-text-safe-foregrounds.md),
  [ADR-0035 CI verify environment](../decisions/0035-ci-verify-environment-and-icon-resolution.md),
  [ADR-0036 CI desktop pool](../decisions/0036-ci-desktop-pool-stack-child-queue.md),
  [ADR-0037 DIY batch train](../decisions/0037-merge-queue-diy-batch-train.md)
- Contracts: [test-floor](../requirements/test-floor.md), <!-- req:quality-ci-0025 -->
  [ci-up-to-date-branches](ci-up-to-date-branches.md),
  [autonomy](autonomy.md),
  [release-assets](../requirements/release-assets.md)
- Requirements: [database.md](database.md), <!-- req:quality-ci-0026 -->
  [github.md](github.md),
  [vscode.md](vscode.md)
- Sibling contracts: [shell.md](shell.md), <!-- req:quality-ci-0027 -->
  [native-updates.md](native-updates.md)

## Plan-converted requirements (2026-12-30) <!-- req:quality-ci-0028 -->

Converted from former plan `ci-up-to-date-branches.md` <!-- req:quality-ci-0029 -->
(implemented; issues #334, #352 closed) and the process contract in
[autonomy.md](autonomy.md). Landing rules above; below is the
up-to-date-branch contract residue. Note the current landing model:
`dev` is direct-push integration and `main` is promotion-only, so
strict up-to-date + required checks bind `main`; the workflows below
serve PRs targeting `dev`/`main`.

- [x] Contract: PRs to `dev`/`main` merge only when the head contains <!-- req:quality-ci-0030 -->
  the current tip of the base and every required check succeeded.
  No skipped required checks: every non-draft PR runs full CI.
- [x] Branch protection on `main`: PR required, Verify + <!-- req:quality-ci-0031 -->
  Typecheck/Lint/Format/Dead code + Up-to-date required, strict
  up-to-date, no direct push. Repo settings `allow_update_branch:
  true` (Update branch button) and `allow_auto_merge: true`.
- [x] Workflow `Up to date` (`.github/workflows/up-to-date.yml`, PRs <!-- req:quality-ci-0032 -->
  only, seconds): compare API ancestor check; failure message names
  the fix (Update branch button / single-PR Update PR branches dispatch).
- [x] Easy updating (`.github/workflows/update-branches.yml`): <!-- req:quality-ci-0033 -->
  manual dispatch for a single PR only — no push trigger, no mass
  sweep (root fix 2027-01-01: rebasing every PR on every `dev` push
  reset every head via `GITHUB_TOKEN` pushes that retrigger no
  workflows, so exact-head CI never ran and landing could not
  serialize). The dispatched PR, when behind its base, is rebased
  onto the base tip by
  `github-actions[bot]` (`.dev/scripts/update-pr-branches.ts`,
  conflict-free only, pushed `--force-with-lease` guarded by the
  listed head SHA — never a merge commit). Biome formatting of the
  files the PR changes is bot-committed in the same push
  (`style: biome format (bot)`); up-to-date PRs still get the
  formatting pass. Opt out per PR with the `no-auto-update` label;
  drafts are skipped. Conflicts abort clean, get the `needs-rebase`
  label + one comment, and the label clears on the next successful
  rebase.
- [x] Manual dispatch takes a single PR number (required); landing <!-- req:quality-ci-0034 -->
  serializes — update the PR about to land, its exact-head CI runs,
  it merges, then the next PR is updated. One update per PR at a
  time (per-PR concurrency group, never cancelled mid-run); the
  script's `--base` mode is available locally/manually;
  the workflow does not expose it.
- [x] Promotion PR (`dev` to `main`) is never auto-updated by merging <!-- req:quality-ci-0035 -->
  `main` into `dev` directly (dev is PR-only for that direction):
  the workflow skips head=`dev` and the back-merge goes through its
  own PR (`main` to `dev`).
- Costs/caveats: only the dispatched PR's head moves; bot pushes <!-- req:quality-ci-0036 -->
  use `GITHUB_TOKEN`, which does not retrigger workflows, so the
  updated head is proved when the PR is marked ready / edited or
  CI is dispatched on it; drafts and `no-auto-update` are the per-PR
  opt-outs; there is no issue_comment trigger (it fired a skipped
  run on every comment); stacked PRs whose base is another PR head
  are not targeted (only `dev`/`main` bases), and the lease guard
  refuses to overwrite a head that moved since listing.
