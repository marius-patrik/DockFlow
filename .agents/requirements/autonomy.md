---
title: Autonomy requirements
status: implemented phases 1-2; Stryker dependency approval outstanding
updated: 2026-12-30
# req:autonomy-0001
---

# Autonomy <!-- req:autonomy-0002 -->

Converted 2026-12-30 from former plan `autonomy.md` (issue #1587). <!-- req:autonomy-0003 -->
The bottleneck is verification, integration and review capacity, not
generation: deterministic gates first, LLM review second, human
judgement only where risk is irreversible. Parallelise independent,
file-disjoint, contract-first tasks; integrate serially; cap WIP by
review throughput. Dispatch is maximal; integration stays serial and
`dev` stays green. Quality/CI gate mechanics live in
[quality-ci.md](quality-ci.md); this file holds the agent-process
contract not stated there.

## Implemented practices (phase 1-2) <!-- req:autonomy-0004 -->

- [x] Heavy-command semaphore: max 2 concurrent tsc/build/e2e, <!-- req:autonomy-0005 -->
  stale-lock steal, EX_TEMPFAIL instead of running ungated
  (`.dev/scripts/heavy-gate.ts`).
- [x] Slot allocator: slot = worktree/branch/port-block/DB-schema/ <!-- req:autonomy-0006 -->
  scratch, atomic claim/release/gc (`.dev/scripts/agent-slot.ts`).
  Claim only hands out a number whose worktree path is absent/
  unregistered and whose branch does not exist; release removes the
  clean worktree by default and keeps the slot claimed when removal
  fails (dirty tree).
- [x] Risk tiers 0-3 deterministic classifier + gate text <!-- req:autonomy-0007 -->
  (`.dev/scripts/risk-tier.ts`, `--files`, `--max-tier`).
- [x] CI failure fingerprint + classification (confidence; auto-draft <!-- req:autonomy-0008 -->
  at >=0.7) + test-weakening diff detector
  (`.dev/scripts/ci-classify.ts`).
- [x] Quality ratchets only shrink: `as any`/`: any`/suppressions and <!-- req:autonomy-0009 -->
  AGENTS.md lines (`.dev/scripts/ratchets.ts`, in verify); current
  gates require zero defects — ratchets/baselines are not the
  mechanism for new defects.
- [x] Docs drift gate: ADR index completeness + status, broken links <!-- req:autonomy-0010 -->
  in loaded docs (, in verify).
- [x] Frozen acceptance tests, hash-pinned, spec-derived <!-- req:autonomy-0011 -->
  (`.dev/tests/acceptance/` + manifest, in verify). Implementer edits
  to frozen tests are tier 3.
- [x] Property tests with seeded RNG; fast-check is installed and in <!-- req:autonomy-0012 -->
  use.
- [x] Dependency cooldown + tiered automerge config (`renovate.json`). <!-- req:autonomy-0013 -->
- [x] Task brief template (`.agents/templates/task-brief.md`): <!-- req:autonomy-0014 -->
  owned globs, forbidden globs, done-command, budget, stop rule.
- [x] Golden-task eval set + rubric ([golden-tasks.md](golden-tasks.md)) <!-- req:autonomy-0015 -->
  and golden eval runner (validate/aggregate/regression/append,
  `.dev/scripts/golden-eval.ts`, [golden-eval-runs.md](golden-eval-runs.md)):
  every task x 3 attempts, 0-2 per dimension; regression = any
  must-not-do attempt scoring 0 in any dimension, or total drop >10%
  vs previous. The runner is the scorer of record; attempts are
  dispatched per the golden-tasks protocol.
- [x] Worktree/branch lifetime audit: active / stale-unmerged / <!-- req:autonomy-0016 -->
  safe-remove (merged+clean) / merged-dirty / orphan classes;
  report-only by default, `--apply-safe` removes only merged+clean
  worktrees and orphan-merged branches; deliberately not a verify
  gate (`.dev/scripts/worktree-audit.ts`).
- [x] Autonomy metrics from git history: merges/day, revert rate, <!-- req:autonomy-0017 -->
  fix rate, conflict-repair rate, unmerged backlog; warning
  thresholds revert >5%, fix >25%, conflict-repair >10%;
  report-only (`.dev/scripts/autonomy-metrics.ts`).
- [x] Merge-conflict forecast: per unmerged branch, clean / low <!-- req:autonomy-0018 -->
  (union-resolve hot files only) / medium (code overlap) / high
  (>=5 code files, or >=2 while >=50 behind), pairwise branch
  overlap, cleanest-first landing order; report-only, file-level
  (`.dev/scripts/merge-forecast.ts`).
- [x] Hotspot rank for debt slots: churn x complexity x coverage gap <!-- req:autonomy-0019 -->
  (1 with no unit-test import reference, 0.35 with one); vendor,
  generated, test and smoke files excluded; scores relative within
  a run only (`.dev/scripts/hotspot-rank.ts`).
- [x] Flaky-test quarantine is the only legal way to skip a test: a <!-- req:autonomy-0020 -->
  `.skip`/`.todo`/`xit`/`xdescribe` in `.dev/tests/` must be
  registered with owner, reason, added date and expiry at most 30
  days out; unregistered/expired/stale/duplicate entries and
  missing owner/reason fail verify; the count trends to zero.
- [x] Evidence bundle per branch: deterministic review packet (tier/ <!-- req:autonomy-0021 -->
  gate, areas, same-change checks, blockers); `--check` fails on
  blockers; it never claims tests passed
  (`.dev/scripts/evidence-bundle.ts`).
- [x] Failure recovery classification: transient (429/5xx/network/ <!-- req:autonomy-0022 -->
  resource — retry the step after capped exponential backoff
  5s-300s) / model-fixable (retry only with a changed-approach
  note; identical retry refused as a loop) / permanent (fail fast)
  / budget-exhausted; non-retry verdicts emit a validated
  dead-letter record; decides only, never re-runs anything itself
  (`.dev/scripts/failure-recovery.ts`).
- [x] Merge-artefact gate in verify, no baseline: conflict markers, <!-- req:autonomy-0023 -->
  fused whats-new entries, duplicate/invalid JSON in tracked text
  files fail (`.dev/scripts/merge-artefacts.ts`).
- [x] Worktree-by-default dispatch (branch off `dev`, no <!-- req:autonomy-0024 -->
  shared-checkout mode; `--no-worktree` explicit opt-out), serial
  merge queue into `dev`, dev/main-commit guard/hook; `main` is
  release/promotion via PR dev -> main; `dev` is protected
  (PR-merge only, no direct/force push, no deletion, admins
  included).
- [x] AGENTS.md split: rules + gotchas stay, reference is <!-- req:autonomy-0025 -->
  just-in-time ([architecture.md](architecture.md)); nested per-area
  AGENTS.md files are minimal, root-pointer, line-capped by unit
  test; resource-pack notes live in `.agents/notes/resourcepacks.md`.
- [x] Strict-plus TS per-flag error ratchet, only shrinking; a flag <!-- req:autonomy-0026 -->
  at zero is enabled in `tsconfig.json`
  (`.dev/scripts/strict-plus.ts`). `verbatimModuleSyntax`,
  `exactOptionalPropertyTypes` and `noUncheckedIndexedAccess`
  (app config, vendor excluded) are adopted.
- [x] Coverage floor ratchet (bun test --coverage, lcov weighted): <!-- req:autonomy-0027 -->
  fails verify on a drop beyond 0.25pp vs baseline; scope is tested
  files only — a regression guard, never a target.
- [x] Visual regression with reviewed baselines only: exact <!-- req:autonomy-0028 -->
  changed-pixel counts, no pixel budget; missing baselines and
  blank frames fail; baseline updates require `--update --reviewed`
  after inspecting current/diff images, never auto-accepted.
- [x] Import boundaries (client/server/db/lib zones, in verify): <!-- req:autonomy-0029 -->
  runtime server/db/`node:` imports from client or shared lib fail
  (type-only `AppRouter` contract stays legal), as do server
  importing client zones and db importing either; allowlist is
  shrink-only.
- [x] Type-aware lint without a new dependency: Biome nursery <!-- req:autonomy-0030 -->
  `noFloatingPromises` as error via `bun run lint:type-aware`, kept
  out of the default fast lint (~24s cost); typescript-eslint
  rejected (second linter).
- [x] Secret scan: tracked-files mode in verify (provider token <!-- req:autonomy-0031 -->
  formats, private-key material, high-entropy assignments, URL
  credentials, tracked credential filenames); findings print
  rule/path/line + hash fingerprint, never the value; allowlist
  shrink-only; `--history` sweeps every reachable blob + commit
  messages as the mandatory pre-push check.
- [x] Mutation-testing readiness: `stryker.config.json`, <!-- req:autonomy-0032 -->
  `.dev/scripts/mutation-status.ts` (`bun run test:mutation`, exit 2
  with no score while absent), nightly CI gated on package
  presence; score reported, never gated; local runs heavy-gated.
- [ ] Stryker mutation testing actually running nightly on critical <!-- req:autonomy-0033 -->
  modules (keychain crypto, context-bus core, sheet calculation,
  CAD sketch solver, keybindings/code-profile parsers, server
  DWG/image-provider validators) — blocked only on maintainer
  approval of the `@stryker-mutator/core` devDependency (#327,
  ADR-0038 proposed). Remainder, not converted as done.

## Risk tiers (binding) <!-- req:autonomy-0034 -->

- Tier 0 — auto-merge on deterministic gates: docs-only, formatting, <!-- req:autonomy-0035 -->
  generated files, patch dev-deps after Renovate cooldown, dead-code
  deletion proven by knip + tests.
- Tier 1 — agent review + human skim of evidence bundle: ordinary <!-- req:autonomy-0036 -->
  feature/bugfix, tests added, no API/migration/auth/deps.
- Tier 2 — human deep review: DB schema/migration, auth, keychain, <!-- req:autonomy-0037 -->
  dependencies, MCP/host-access gates, shared shell kernel, >25
  files.
- Tier 3 — human-only decision, agent drafts: gates/CI/verify, <!-- req:autonomy-0038 -->
  frozen tests + baselines, AGENTS.md, ADRs, secrets/env, service
  definitions, deleting a feature, spec changes.
- Reviewer is not the author where possible; review is against spec <!-- req:autonomy-0039 -->
  + diff + evidence bundle; findings cite file/line + failing <!-- req:autonomy-0040 -->
  scenario. <!-- req:autonomy-0041 -->

## Orchestration rules <!-- req:autonomy-0042 -->

- One agent = one slot = one worktree = one branch = one task brief. <!-- req:autonomy-0043 -->
  Shared contracts/primitives land first, then fan out by ownership
  (panel/feature), never by layer.
- Dispatch freely, integrate serially: merge one slice, verify <!-- req:autonomy-0044 -->
  affected + smoke, then next. Red integration branch stops dispatch;
  fix/revert first. Branch lifetime hours, max ~2 days; rebase or
  kill. Worktree GC on merge/kill.
- Heavy commands only via `heavy-gate`; local checks are the <!-- req:autonomy-0045 -->
  affected slice; full verify on a quiet tree / CI.
- Retry the step, not the run; checkpoint = atomic commit; exhausted <!-- req:autonomy-0046 -->
  budget = dead-letter with reason, never silent infinite requeue.
- Metrics to watch (raise WIP only if flat): merge-ready rate, <!-- req:autonomy-0047 -->
  review minutes/slice, revert rate, escape rate, flaky count,
  ratchet trends, cost per merged slice.

## Self-maintenance <!-- req:autonomy-0048 -->

- Verification stack order: types, lint/boundaries, unit, property, <!-- req:autonomy-0049 -->
  contract, smoke, e2e money journeys, visual (scoped), mutation on
  diff. Coverage is a ratchet, never a target.
- Independent oracle: acceptance tests are written from spec in a <!-- req:autonomy-0050 -->
  separate context and frozen before implementation; new feature
  slices add acceptance cases first.
- Self-healing CI: fingerprint, dedupe, classify, confidence >=0.7 <!-- req:autonomy-0051 -->
  drafts a fix, human merges, confirm over next N runs. The healer
  never skips/retries/weakens (detector enforced).
- Debt: 1 in 5 slots on hotspot runbooks; deterministic codemods <!-- req:autonomy-0052 -->
  first, LLM at periphery; knip/ratchet baselines only shrink.
- Docs update in the same change; drift gate in verify; ADRs <!-- req:autonomy-0053 -->
  supersede-never-delete with status in the index, loaded
  just-in-time by topic. Stale docs are treated as a bug.
- Production feedback (when deployed): error to fingerprint/triage <!-- req:autonomy-0054 -->
  to repro regression test to draft fix to gates to human merge to
  canary to confirm rate falls. Agent read-only on observability,
  PII/secrets scrubbed, error-budget burn reallocates slots to
  reliability.

## Context and memory <!-- req:autonomy-0055 -->

- AGENTS.md stays minimal + nested: exact commands, pointers, <!-- req:autonomy-0056 -->
  never-list, done-definition, non-obvious rules only; anything CI
  already enforces is deleted from prose. The line ratchet enforces
  shrink.
- Memory is tiered: semantic = specs/ADRs (human-attested), <!-- req:autonomy-0057 -->
  procedural = runbooks/skills (tested commands), episodic = dated
  lessons with expiry. Agents propose memory writes as diffs, never
  silently rewrite their own instructions. A lesson becomes a rule
  only after the same mistake twice, and only with a prune elsewhere.
- Spec-anchored: constitution (AGENTS rules), plan/contract, tasks <!-- req:autonomy-0058 -->
  naming requirement + proving test, verify against spec. Code/spec
  conflict = stop and ask.
- Self-improvement only via a held-out gate: propose, run golden <!-- req:autonomy-0059 -->
  eval, gate, version, rollback path. Agents never edit their own
  eval, gates, or frozen tests.

## Hard rules <!-- req:autonomy-0060 -->

Never push to `main` from an agent worktree without serial <!-- req:autonomy-0061 -->
integration; never edit gates/eval/frozen tests/CI to pass an own
change; never weaken tests; never hand-edit lockfile/generated
files; no new dependency without the maintainer's discussion; stop
and ask on spec/code conflict or budget exhaustion.

## Links <!-- req:autonomy-0062 -->

- Issue #1587 (proper migrated issue), remainder #327 (Stryker) <!-- req:autonomy-0063 -->
- [quality-ci.md](quality-ci.md), [golden-tasks.md](golden-tasks.md), <!-- req:autonomy-0064 -->
  [golden-eval-runs.md](golden-eval-runs.md),
  [architecture.md](architecture.md), [code-quality.md](code-quality.md),
  [test-floor.md](test-floor.md)

## Contract detail behind the rows (former plan: autonomy.md; disposition: converted) <!-- req:autonomy-0065 -->

This file is a converted checklist, not a verbatim preservation of <!-- req:autonomy-0066 -->
the former plan: the rows above summarise it, this section keeps
detail they do not carry, and the former plan text itself survives
in git history from before the plans directory was deleted.

testing is installed (`@stryker-mutator/core` devDependency, <!-- req:autonomy-0067 -->
config, adapter, nightly CI; ADR-0038 accepted 2026-12-30).
fast-check is installed and in use. Current gates require

<!-- req:autonomy-0068 -->

| Rules in agent instructions | `.agents/AGENTS.md` § Gates |

   DWG/image-provider validators). Installed: <!-- req:autonomy-0069 -->
   `@stryker-mutator/core` devDependency + `stryker.config.json` +
   `.dev/scripts/mutation-status.ts` (`bun run test:mutation`,
   extra args forward to Stryker; exit 2 with no score if the
   dependency is ever removed) + `.github/workflows/mutation.yml`
   nightly with a package-presence fail-closed guard. Score
   reported, never gated (no thresholds/ratchet). ADR-0038
   accepted 2026-12-30. Local runs heavy-gated.

   (`packages/lib/src/omit-undefined.ts`) strips explicit-undefined keys at <!-- req:autonomy-0070 -->
