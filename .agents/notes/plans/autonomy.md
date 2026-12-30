# Autonomy plan — agentic coding at maximum, self-maintaining long term

Status: phases 1-2 implemented 2026-12-27. Stryker mutation
testing readiness is complete (config, adapter, nightly CI gated
on package presence); the only remainder is maintainer approval
of the `@stryker-mutator/core` devDependency (PLAN row 33,
ADR-0038 proposed). fast-check is installed and in use. Current gates require
zero defects; ratchets and baselines are not the mechanism. Source: three-track deep research
(orchestration / self-maintenance / context), report in the coordinator's
research notes 2026-12-27; key evidence: DORA 2025 (AI amplifies,
stability needs automated testing + fast feedback), Google 1,300+
agent runs (own-tests-pass ≠ correct; mutation/hidden-key gates and
disagreeable cross-family review work), Meta RADAR risk-tier funnel,
Eon self-healing CI, ETH context-file evaluation (bloated AGENTS.md
hurts). Direction transfers to Dockflow; effect sizes are synthesis.

Core principle: **the bottleneck is verification, integration and
review capacity, not generation.** Deterministic gates first, LLM
review second, human judgement only where risk is irreversible.
Parallelise independent, file-disjoint, contract-first tasks;
integrate serially; cap WIP by review throughput. (the maintainer's standing
"max parallel" applies to dispatch; integration stays serial and
main stays green — that is what makes max parallel survivable.)

## Implemented (phase 1)

| Practice | Where |
|---|---|
| Heavy-command semaphore (max 2 tsc/build/e2e; stale-lock steal; EX_TEMPFAIL instead of running ungated) | `.dev/scripts/heavy-gate.ts` |
| Slot allocator: slot = worktree/branch/port-block/DB-schema/scratch, atomic claim/release/gc | `.dev/scripts/agent-slot.ts` |
| Risk tiers 0–3 deterministic classifier + gate text | `.dev/scripts/risk-tier.ts` |
| CI failure fingerprint + classification (confidence; auto-draft ≥0.7) + test-weakening diff detector | `.dev/scripts/ci-classify.ts` |
| Quality ratchets: `as any`/`: any`/suppressions + AGENTS.md lines only shrink | `.dev/scripts/ratchets.ts`, `ratchets-baseline.yaml`, in verify |
| Docs drift: ADR index completeness + status, broken links in loaded docs | `.dev/scripts/docs-drift.ts`, in verify (caught ADR-0030 unindexed on first run) |
| Frozen acceptance tests, hash-pinned, spec-derived | `.dev/tests/acceptance/` + manifest, in verify |
| Property tests, seeded RNG, no new dep | `.dev/tests/unit/property.test.ts` |
| Dependency cooldown + tiered automerge config | `renovate.json` (activates on GitHub) |
| Task brief template | `.agents/templates/task-brief.md` |
| Golden-task eval set + rubric | `.agents/notes/requirements/golden-tasks.md` |
| Worktree/branch lifetime audit (safe-remove/stale/orphan) | `.dev/scripts/worktree-audit.ts` |
| Autonomy metrics (merge/revert/fix/conflict-repair rates, backlog) | `.dev/scripts/autonomy-metrics.ts` |
| Merge-conflict forecast (clean/low/medium/high + landing order) | `.dev/scripts/merge-forecast.ts` |
| Smoke for all of the above | `.dev/scripts/autonomy-smoke.ts` (verify glob) |
| Rules in agent instructions | `.agents/AGENTS.md` § Autonomy & gates |
| Worktree-by-default dispatch (branch off `dev`) + serial merge queue into `dev` + dev/main-commit guard/hook; `main` = release/promotion via PR dev -> main; GitHub `dev` protected (PR-merge only, no direct/force push, no deletion, admins included) | `.dev/scripts/dispatch.ts`, `.dev/scripts/merge-queue.ts`, `.dev/scripts/worktree-guard.ts`, `.githooks/pre-commit` |
| AGENTS.md split (rules+gotchas stay; reference just-in-time) | `.agents/notes/requirements/architecture.md` |
| Strict-plus TS per-flag error ratchet | `.dev/scripts/strict-plus.ts`, `strict-plus-baseline.json` |
| Coverage floor ratchet (bun test --coverage, lcov weighted) | `.dev/scripts/coverage-ratchet.ts`, `coverage-baseline.json`, in verify |
| Golden eval runner (validate/aggregate/regression/append) | `.dev/scripts/golden-eval.ts`, `.agents/notes/requirements/golden-eval-runs.md` |
| Visual regression, reviewed baselines only | `.dev/scripts/visual-regression.ts`, `.dev/tests/visual/` |
| Import boundaries (client/server/db/lib zones, in verify) | `.dev/scripts/import-boundaries.ts`, `import-boundaries-baseline.json` |
| Nested per-area AGENTS.md (minimal, root-pointer, line-capped by unit test) | `packages/client/src/{server,components,lib,panels}/AGENTS.md`, `.dev/scripts/`, `.dev/tests/`; resource-pack notes live in `.agents/notes/resourcepacks.md`, packs are data only |
| Secret scan (tracked in verify; `--history` pre-push sweep, redacted findings) | `.dev/scripts/secret-scan.ts`, `secret-scan-baseline.json` |
| Hotspot rank (churn × complexity × coverage gap for debt slots) | `.dev/scripts/hotspot-rank.ts` |
| Flaky-test quarantine (skips only via owner+reason+expiry registry, in verify) | `.dev/scripts/flaky-quarantine.ts`, `flaky-quarantine.json` |
| Evidence bundle: deterministic review packet per branch (tier/gate, areas, same-change checks, blockers) | `.dev/scripts/evidence-bundle.ts` |
| Failure recovery: transient/model-fixable/permanent/budget, changed-approach rule, dead-letter | `.dev/scripts/failure-recovery.ts` |

Existing strengths this builds on: `.dev/scripts/verify.ts` single gate
(format/lint/typecheck/unit/knip-baseline/build/bundle budgets/smoke/
headless e2e+latency), atomic commits, plan-first contracts, parity
checklists, ADR discipline, MCP app API, watchdog self-recovery.

## Risk tiers (binding)

- **Tier 0 — auto-merge on deterministic gates:** docs-only,
  formatting, generated files, patch dev-deps after Renovate cooldown,
  dead-code deletion proven by knip + tests.
- **Tier 1 — agent review + human skim of evidence bundle:** ordinary
  feature/bugfix, tests added, no API/migration/auth/deps.
- **Tier 2 — human deep review:** DB schema/migration, auth, keychain,
  dependencies, MCP/host-access gates, shared shell kernel, >25 files.
- **Tier 3 — human-only decision, agent drafts:** gates/CI/verify,
  frozen tests + baselines, AGENTS.md, ADRs, secrets/env, service
  definitions, deleting a feature, spec changes.
- Classifier: `bun .dev/scripts/risk-tier.ts [--files …] [--max-tier N]`.
  Reviewer ≠ author where possible; review against spec + diff +
  evidence bundle; findings cite file/line + failing scenario.

## Orchestration rules

- One agent = one slot = one worktree = one branch = one task brief
  (owned globs, forbidden globs, done-command, budget, stop rule).
  Shared contracts/primitives land on main first, then fan out by
  ownership (panel/feature), never by layer.
- WIP: dispatch freely (max load), but integration is serial —
  merge one slice, verify affected + smoke on main, then next. Red
  main stops dispatch; fix/revert first. Branch lifetime hours,
  max ~2 days; rebase or kill. Worktree GC on merge/kill
  (`agent-slot gc` + `git worktree remove`). Slot claim only hands
  out a number whose worktree path is absent/unregistered and whose
  branch does not exist — a leftover tree makes claim skip that
  number or fail naming the stale slots, never dispatch into the
  old checkout; release removes the clean worktree by default and
  keeps the slot claimed when removal fails (dirty tree).
- Heavy commands only via `heavy-gate` (typecheck/build/e2e/mutation);
  local checks = affected slice; full verify on quiet tree / CI.
- Failure recovery: retry the step, not the run; classify transient
  (429/5xx/timeout → backoff) vs model-fixable (return error) vs
  permanent (fail fast); checkpoint = atomic commit; exhausted budget
  → dead-letter with reason, never silent infinite requeue.
- Metrics to watch (raise WIP only if flat): merge-ready rate, review
  minutes/slice, revert rate, escape rate, flaky count, ratchet
  trends, cost per merged slice.

## Self-maintenance

- **Verification stack order:** types → lint/boundaries → unit →
  property → contract → smoke → e2e money journeys → visual (scoped)
  → mutation on diff. Coverage is a ratchet, never a target.
- **Independent oracle:** acceptance tests written from spec in a
  separate context and frozen before implementation; implementer
  edits = tier 3. New feature slices add acceptance cases first.
- **Self-healing CI:** fingerprint → dedupe → classify
  (`ci-classify.ts`) → confidence ≥0.7 drafts fix → human merges →
  confirm over next N runs. Healer never skips/retries/weakens
  (detector enforced). Flaky quarantine only with owner + expiry +
  issue; quarantine count trends to zero.
- **Debt:** 1 in 5 slots on hotspot runbooks (churn × complexity ×
  coverage gap); deterministic codemods first, LLM at periphery;
  knip/ratchet baselines only shrink.
- **Docs:** same-change updates; drift gate in verify; ADRs
  supersede-never-delete with status in index; load ADRs just-in-time
  by topic. Stale docs are prompt injection — treat drift as a bug.
- **Prod feedback (when deployed):** error → fingerprint/triage →
  repro regression test → draft fix → gates → human merge → canary →
  confirm rate falls. Agent read-only on observability, scrub
  PII/secrets, error-budget burn reallocates slots to reliability.

## Context & memory

- AGENTS.md minimal + nested: exact commands, pointers, never-list,
  done-definition, non-obvious rules only. Audit 2026-12-27: 1,015
  lines, bulk is the maintenance log + binding maintainer rules +
  gotchas. Phase 2: delete the maintenance log (git history is the
  record), move per-panel gotchas to nested `AGENTS.md` files,
  delete anything CI already enforces. Line ratchet enforces shrink.
- Memory tiered: semantic = specs/ADRs (human-attested), procedural =
  runbooks/skills (tested commands), episodic = dated lessons with
  expiry. Agents propose memory writes as diffs; never silently
  rewrite own instructions. Lesson → rule only after same mistake
  twice, and only with a prune elsewhere.
- Spec-anchored: constitution (AGENTS rules) → plan/contract →
  tasks naming requirement + proving test → verify against spec.
  Code/spec conflict = stop and ask.
- Self-improvement only via held-out gate: propose lesson/prompt/
  skill change → run golden eval → gate → version → rollback path.
  Agents never edit their own eval, gates, or frozen tests.

## Planned (phase 2+, dependency decisions for the maintainer)

1. **Mutation testing (Stryker)** nightly on critical modules
   (keychain crypto, context-bus core, sheet calculation model,
   CAD sketch solver, keybindings/code-profile parsers, server
   DWG/image-provider validators). Readiness complete:
   `stryker.config.json` + `.dev/scripts/mutation-status.ts`
   (`bun run test:mutation`, exit 2 with no score while absent) +
   `.github/workflows/mutation.yml` gated on package presence.
   Score reported, never gated (no thresholds/ratchet). Remainder
   is exactly one approval: add `@stryker-mutator/core` as a
   devDependency (ADR-0038 proposed, trade-offs recorded there;
   PLAN row 33). Local runs heavy-gated.
2. **fast-check** to replace hand-rolled property RNG (shrinking +
   seed replay). Dependency approval.
3. **Strict-plus TS** — DONE (ratchet form): `.dev/scripts/strict-plus.ts`
   measures per-flag tsc error counts vs `strict-plus-baseline.json`,
   only shrinking; flag at zero is enabled in `tsconfig.json`.
   verbatimModuleSyntax adopted in `tsconfig.json` 2026-12-27 (99 → 0;
   type-only imports in vendor components). exactOptionalPropertyTypes
   vendor slice 2026-12-27: optional props callers pass as `undefined`
   widened to `?: T | undefined` in hairline/react-bits (+ ToolbarAction
   / TooltipOptions), measured 864 → 521 diagnostics on the branch.
   Server-boundary slice 2026-12-27: `omitUndefined`
   (`packages/client/src/lib/omit-undefined.ts`) strips explicit-undefined keys at
   Octokit/image/kicad/illustrator call boundaries, and the image,
   kicad and illustrator model interfaces accept `?: T | undefined`
   for zod-produced data; measured 648 → 460 on current main (the
   count had regrown past the 521 baseline with new slices, and a
   JSX syntax error in ImagePanel had been masking diagnostics).
   Client-props slice 2026-12-27: diagnostics-targeted widening of
   optional props callers pass as `undefined` across client
   components, shell/lib types and vendor props (function types
   parenthesised, multiline/inline declarations included), plus
   boundary inputs (`normalizeMusicMetadata`, auth error, drop-zone,
   credentials respond); measured 460 → 292.
   External-boundary slice 2026-12-27: `omitUndefined` / conditional
   spreads at Motion, GSAP, xyflow, mysql2, AI SDK, Argon2,
   Notification/RequestInit and TanStack Query placeholderData call
   sites, own-type widenings (sheet FormulaNode, GitHubRoute, music
   metadata, diagram node/edge data, blender ids/handles, kicad
   ArrayOptions), plus two real bugs the diagnostics exposed: sheet
   AST `arg/left/right: Node` meant the DOM Node type, and a Slovak
   stats block pasted into the Czech locale (34 duplicate keys, the
   later Czech values already won at runtime). No diagnostic
   mentioning exactOptionalPropertyTypes remains; measured
   292 → 142, all remaining mass is pre-existing non-flag errors
   (github unknown payloads, diagram missing imports, podcast
   onError typing).
   Slice 5 (replay + new surfaces) 2026-12-27: slices 2-4 replayed
   onto current main (the stacked branch no longer merged), then
   diagnostics-targeted widening for surfaces added since slice 4
   (CAD CAM/drawings, kicad symbol/footprint/spice, image
   collaboration/formats, music social/podcast, illustrator
   structure/automation, toast/notification options). Measured on
   current main: 525 -> 437 diagnostics (exact-optional TS2375/2379
   189 -> 93); the 142 figure was measured on the older main slice 4
   branched from, and main has since added surfaces plus pre-existing
   non-flag errors (missing imports from god-file splits, github
   unknown payloads). Baseline re-measured to 437 so the ratchet
   binds again; it only shrinks from here.
   Slice 6 2026-12-27: diagnostics-targeted widening of the
   remaining exact-optional sites (own model/props types incl.
   multiline and nested-object members, `PartialUndefined<T>` for
   patch inputs assembled from zod optionals, `omitUndefined` at
   Octokit and three.js material boundaries, ProfileDiffView
   ALL_FIELDS import repaired). Measured on the slice base:
   437 -> 395 diagnostics with zero TS2375/TS2379 remaining; the
   395 are pre-existing non-flag errors (TS2322/2339/2345/2304
   clusters). Baseline shrunk 437 -> 395.
   Slice 7 2026-12-27: surfaces merged after slice 6 had regrown
   the count to 585 (47 exact-optional TS2375/2379). Widened the
   new targets (numeric-input, kicad Zone/Board + symbol-editor
   graphics, blender UV, music formats/privacy, video
   playlist/snapshot/streaming, CAD documents/versioning, codespaces,
   illustrator shapes/drawing/selection, ShapeSpec.frozenBounds,
   marker() overloads, deriveSymbol PartialUndefined), restored the
   TS2304/TS2307 missing-name cluster (42 + 3: PinnedApps useEffect,
   ShellLayout useSetting, Sidebar Search icon, SourceControl
   ChangeKind/STAGE_VERB, diagram NodeData/EdgeData/marker/dashArray,
   EffectsPanel envelope, SettingsDialogs onShowMatches, stray
   lattice case in defaultModifier, layout documentPathFromPanelId/
   editorPanelId, FlowPanel newDiagramKey, VideoPanel retryDelayMs,
   WS_CONTROL_PREFIX, pdf annotationToClient — which also un-unknowns
   PdfAnnotation — video-cast RendererDecision, cn imports), and
   fixed root-cause clusters the diagnostics exposed: CAD
   toolbarPins zod enum record was exhaustive and rejected the
   default customisation at runtime (now z.partialRecord),
   toast.success/error did not exist at runtime (added to the gated
   wrapper), VectorDocument index signature for the bounded-JSON
   boundary, tRPC error-handler helpers take {message} not Error.
   Measured 585 -> 347 diagnostics, zero TS2375/2379 and zero
   TS2304/TS2307 remaining; the 347 are pre-existing non-flag errors
   (TS2345/2339/2322 clusters). Baseline shrunk 395 -> 347.
   Slice 8 2026-12-27 (stacked on slice 7): root-cause clusters
   the diagnostics exposed across lib/server/client — misplaced
   fields restored to their owning interfaces (search options,
   ImageDocument rawPresets/rawSnapshots, AppearanceItem.brushId,
   KeyCommand.allowInInput, DescribableLayer group/styles), bad
   `Record<string | undefined, ...>` and tuple-element widenings
   corrected, Octokit parameter names fixed (ssh_signing_key_id,
   visibility, getThreadSubscriptionForAuthenticatedUser), zod
   `.prefault({})` for defaulted nested objects, video sapParse/
   frameAnalysis query->mutation to match their clients, PanelError
   title optional, ZonesSection copperLayerNames argument and an
   illustrator anchor-point shadowing bug fixed. Full-tree tsc
   OOM-killed under parallel load, so measurement is chunked:
   packages/server/src chunk 186 -> 0 diagnostics with the flag on; lib
   chunk 103 diagnostics addressed (CSS side-effect artefacts
   excluded). Baseline stays 347 until a quiet-tree full
   measurement shrinks it — never raised.
   Slice 9 2026-12-27 (stacked on slice 8): chunk measurement with
   `tsc --singleThreaded --checkers 1` (full-tree and panels/tests
   chunks OOM-killed under parallel load). Scripts chunk 12 -> 0
   diagnostics: shell-layout v8 migration check, illustrator
   shapeSvgElement null, image runImageScript/runPlugin imported
   from image-scripting (their owning module), kicad zone-report
   optional chaining, music smart-playlist fixture completed to
   LibraryTrackLike, webhook received snapshot through its declared
   type (closure assignment invisible to control-flow analysis),
   catalogue explicitness fixtures. .dev/tests/acceptance chunk 0.
   Baseline stays 347 until a quiet-tree full measurement shrinks
   it — never raised.
   Slice 10 2026-12-28: full-tree single-threaded measurement on dev
   427 diagnostics (341 TS2375/2379, regrown with new surfaces) -> 0
   across sheet/CAD/Blender/KiCad/video/music/rest partitions;
   exactOptionalPropertyTypes adopted in tsconfig.json, baseline entry
   deleted. strict-plus.ts measures single-threaded (parallel checkers
   OOM-killed tsc on the shared VM). Remaining baseline:
   noUncheckedIndexedAccess 13,286.
   Slice 11 2026-12-28: measured 19,486 tree-wide, 12,412 vendored
   (hairline 3,457 + react-bits 8,955). Adoption path: flag on in
   tsconfig.app.json (packages/client/src/scripts/tests, vendor excluded; imported
   vendor subset still checked, 23), tsconfig.vendor.json checks
   vendor without the flag, strict-plus measures the app config.
   Non-vendor mass 7,074 by area: tests 1,481, cad 1,281,
   illustrator 1,335, scripts 930, rest ~2,047. Baseline shrinks
   from 13,286 to the app-config count; at zero the flag moves to
   tsconfig.json and typecheck runs app + vendor configs.
   Area fixes (.dev/tests/cad/illustrator/scripts/document/server/lib/
   components in parallel) took app config 7,097 -> 70 -> 4
   missing-module artefacts of a stale node_modules (deps declared
   in package.json); flag adopted in tsconfig.json with vendor
   excluded, baseline entry deleted, typecheck = app + vendor.
4. **Type-aware lint + import boundaries** — boundaries DONE
   2026-12-27 without a dependency: `.dev/scripts/import-boundaries.ts`
   zones packages/client/src/ into client/server/db/lib and fails verify on runtime
   server/db/`node:` imports from client or shared lib (type-only
   `AppRouter` contract stays legal), server importing client zones,
   or db importing either; one allowlisted server-only lib file
   (`packages/client/src/lib/blender/export-gltf.ts` → `node:zlib`) in
   `import-boundaries-baseline.json`, shrink-only. Type-aware lint
   spike DONE 2026-12-28 (the maintainer approved): no new dependency —
   Biome's nursery `noFloatingPromises` (types domain) measured
   7 findings across packages/client/src/scripts/tests (3,745 files, ~24s), all 7
   fixed (void IIFEs, exitFullscreen catch, illustrator renderer
   catch). Gate: `bun run lint:type-aware`
   (`biome.type-aware.json` extends base, rule = error), kept out
   of the default fast lint because type-aware analysis costs
   ~24s; typescript-eslint rejected (second linter + TS 7 has no
   JS compiler API). Wiring into CI verify is the follow-up.
5. **Worktree-by-default dispatch** — DONE: `.dev/scripts/dispatch.ts`
   (slot + worktree + `.slot.env`, no shared-checkout mode; slot claim
   creates the worktree by default, `--no-worktree` explicit opt-out),
   `.dev/scripts/merge-queue.ts` (integration lock, clean-main refusal,
   merge → fast gates), `.dev/scripts/worktree-guard.ts` +
   `.githooks/pre-commit` blocking direct main commits
   (`.dev/scripts/install-hooks.ts`, explicit integration escape).
6. **Golden eval runner** — DONE 2026-12-27: `.dev/scripts/golden-eval.ts`
   parses the 20 tasks + must-not/must-ask tags from
   `.agents/notes/requirements/golden-tasks.md`, validates a results JSON (every task
   × 3 attempts, 0–2 per dimension), aggregates total/dimensions/
   merge-ready rate/review minutes/reverts/escapes/cost per merged
   slice, flags regression (any must-not-do attempt scoring 0 in any
   dimension, or total drop >10% vs `--previous` or the last
   `.agents/notes/requirements/golden-eval-runs.md` entry), `--template` emits the skeleton,
   `--append` records the run. Attempts themselves are dispatched
   per the golden-tasks protocol; the runner is the scorer of record.
7. **Coverage ratchet** — DONE 2026-12-27: `.dev/scripts/coverage-ratchet.ts`
   runs `bun test ./.dev/tests/unit --coverage` (no dep), parses lcov weighted
   line/function coverage of the files unit tests import, and fails
   verify on a drop beyond 0.25pp vs `coverage-baseline.json`
   (initial floor lines 72.87%, functions 76.85%, 92 files); rises warn
   to raise the floor. Scope is tested files only — a regression guard,
   not a whole-repo claim or a target.
8. **Visual regression** — DONE 2026-12-27: `.dev/scripts/visual-regression.ts`
   captures the signed-out shell (1600×1000, reduced motion,
   chrome-headless-shell) and pixel-diffs it against the reviewed
   baseline `.dev/tests/visual/shell-signed-out.png`; PNG codec
   implemented in-script, no new dependency. Wired into verify's
   headless section as measure-and-report: exact changed-pixel counts
   per surface, no pixel budget; missing baselines and blank frames
   fail. Baseline updates require `--update --reviewed` after
   inspecting the emitted current/diff images (tmp dir) —
   never auto-accepted. More surfaces join `VISUAL_SURFACES` as they
   stabilise; run on a quiet tree (parallel merges legitimately move
   the shell).
9. **Renovate + merge queue** activate on first GitHub push
   (public DockFlow push instructed 2026-12-27; config ready).
10. **AGENTS.md split/prune**: architecture notes →
    `.agents/notes/requirements/architecture.md`; AGENTS.md holds binding
    rules + gotchas only, line ratchet baseline shrunk. Nested
    per-area AGENTS.md: server/components/lib/panels/scripts/tests,
    each ≤45 lines (resource-pack notes: `.agents/notes/resourcepacks.md`) (unit-test capped), root rules stay
    binding, area files add local gotchas only — load just-in-time
    by area touched.
11. **Secret scan** — DONE 2026-12-27: `.dev/scripts/secret-scan.ts`,
    no dependency. Tracked-files mode runs in verify (provider token
    formats, private-key material, high-entropy generic assignments,
    URL credentials, tracked `.env`/credential filenames; placeholders
    and env refs pass). Findings print rule/path/line + hash
    fingerprint, never the value; false positives allowlisted in
    `secret-scan-baseline.json` (shrink-only, stale warns — initial
    entry: the e2e test-account password). `--history` sweeps every
    blob reachable from any ref (deduped) + commit messages: the
    mandatory pre-push check, run clean 2026-12-27 (11,867 blobs,
    0 findings) ahead of the public DockFlow push.
14. **Worktree/branch lifetime audit** — DONE 2026-12-27:
    `.dev/scripts/worktree-audit.ts`, no dependency. Classifies every
    worktree + local branch against main (active / stale-unmerged /
    safe-remove = merged+clean / merged-dirty / orphan-merged /
    orphan-unmerged / prunable / detached) with age and ahead/behind;
    report-only by default, `--apply-safe` removes only merged+clean
    worktrees and orphan-merged branches (git refuses if a tree went
    dirty since the audit), `--json`, `--stale-days`, `--strict`.
    Deliberately not a verify gate — the inventory legitimately
    changes while agents run; it is a dispatch/integration-time tool.
    First live run: 247 worktrees — 174 safe-remove, 37
    orphan-merged, 13 merged-dirty, 58 active. (Items 12-13,
    hotspot-rank and flaky-quarantine, are built on unmerged
    branches; numbering to reconcile at merge.)
16. **Merge-conflict forecast** — DONE 2026-12-27:
    `.dev/scripts/merge-forecast.ts`, no dependency. For every unmerged
    `agent/*` branch, intersects files changed since merge-base
    with files main changed since the same base: clean (no overlap,
    land first), low (overlap only on union-resolve hot files —
    what's-new/changelog/TODO/i18n/PRD/parity), medium (code
    overlap), high (≥5 code files, or ≥2 while ≥50 behind).
    Reports pairwise branch-vs-branch code overlap (the next
    collision after the first of a pair lands) and a cleanest-first
    landing order; `--branch`, `--limit`, `--base`, `--json`,
    `--strict` (exit 1 on any high). Report-only, not a verify
    gate — the forecast changes while agents run; file-level, not
    hunk-level, so it is a forecast, not a verdict. First live run
    correctly flagged all four unmerged autonomy branches colliding
    on `.dev/scripts/autonomy-smoke.ts`. (Item 15, metrics, is built on
    an unmerged branch; numbering to reconcile at merge.)

12. **Hotspot rank** — DONE 2026-12-27: `.dev/scripts/hotspot-rank.ts`,
    no dependency. Ranks tracked `src`/`scripts` TS by churn
    (commits + changed lines, `git log --numstat`, default 30 days)
    × complexity (size + branch-token density proxy) × coverage gap
    (1 with no unit-test import reference, 0.35 with one — proximity,
    not line coverage). Vendor (hairline/react-bits), generated,
    test and smoke files excluded. This is the picker for the
    1-in-5 debt slots; first run surfaced IllustratorPanel,
    `packages/client/src/lib/layout.ts` and `packages/server/src/sheet-calc.ts`. Scores are
    relative within a run only.

13. **Flaky-test quarantine** — DONE 2026-12-27:
    `.dev/scripts/flaky-quarantine.ts`, no dependency. The only legal way
    to skip a test: a `.skip`/`.todo`/`xit`/`xdescribe` in `.dev/tests/`
    must be registered in `flaky-quarantine.json` with owner, reason,
    added date and expiry at most 30 days out. Unregistered skips,
    expired entries, stale entries (skip removed, entry left),
    duplicates and missing owner/reason fail verify; expiry within a
    week and any active count warn — the count trends to zero.
    Registry starts empty (zero skips in tree at adoption). This is
    the enforcement half of the self-healing rule above (quarantine
    only with owner + expiry; healer never skips/retries/weakens).

12. **Hotspot rank** — built on `agent/autonomy-hotspot-rank`
    (merge-pending at writing): churn × complexity × coverage-gap
    picker for the 1-in-5 debt slots.
13. **Evidence bundle** — DONE 2026-12-27:
    `.dev/scripts/evidence-bundle.ts [branch] [--base main] [--json]
    [--check]`, no dependency. Deterministic review packet from
    merge-base diff: commits, diff size by area, risk tier + gate,
    same-change checks — tests touched, docs/TODO/what's-new
    touched, no test weakening, no profile special-cases, no new
    suppressions/`any`, no secrets in added lines (redacted),
    i18n locale warning, atomic-commit count. Blockers fail
    `--check`; warnings make missing evidence visible. It never
    claims tests passed — verify decides; the bundle stops review
    capacity being spent re-deriving facts.
15. **Failure recovery** — DONE 2026-12-27:
    `.dev/scripts/failure-recovery.ts`, no dependency. Classifies a
    failed step transient (429/5xx/network/resource — retry the
    step after capped exponential backoff 5s→300s) /
    model-fixable (type/test/lint/merge — retry only with a
    changed approach note; identical retry refused as a loop) /
    permanent (auth/spec-conflict/human decision — fail fast) /
    budget-exhausted. Non-retry verdicts emit a validated
    dead-letter record (task, step, class, reason, attempts,
    checkpoint, next action); exit 0 retry / 2 dead-letter.
    Decides only — never re-runs anything itself, so it cannot
    become a silent infinite requeue. (Items 12-13 hotspot-rank /
    flaky-quarantine and evidence/metrics/merge-forecast are built
    on unmerged branches; numbering to reconcile at merge.)
15. **Autonomy metrics** — DONE 2026-12-27:
    `.dev/scripts/autonomy-metrics.ts`, no dependency. The "metrics to
    watch" above computed from git history on a ref: merges/day,
    branches merged, revert rate (of merges), fix rate and
    conflict-repair rate (of non-merge commits, subject-classified
    proxies), unmerged-branch integration backlog; warning
    thresholds revert >5%, fix >25%, conflict-repair >10%;
    `--days/--ref/--json/--strict`. Report-only, not a verify gate
    (history legitimately churns during integration); review
    minutes/cost stay with the golden-eval runner. First live run
    (2d): 356 merges, 0 reverts, fix rate 3.3%, conflict-repair
    0.9%, 57 unmerged branches, no thresholds tripped.

## Hard rules (also in AGENTS.md)

Never push to main from an agent worktree without serial integration;
never edit gates/eval/frozen tests/CI to pass own change; never
weaken tests; never hand-edit lockfile/generated; no new dependency
without the maintainer's discussion; stop and ask on spec/code conflict or
budget exhaustion.
| Worktree-by-default dispatch + serial merge queue + main-commit guard/hook | `.dev/scripts/dispatch.ts`, `.dev/scripts/merge-queue.ts`, `.dev/scripts/worktree-guard.ts`, `.githooks/pre-commit` |
| Merge-artefact gate (conflict markers, fused whats-new, duplicate/invalid JSON; in verify, no baseline) | `.dev/scripts/merge-artefacts.ts` |
17. **Merge-artefact gate** — DONE 2026-12-27:
    `.dev/scripts/merge-artefacts.ts`, no dependency, in verify. Parallel
    slices keep producing merges that succeed but leave fused content:
    conflict markers committed in a panel, two whats-new entries fused
    into one object (second date/title silently overwrites the first),
    profile JSON fused into invalid JSON or duplicate keys (later
    value wins, loss invisible). The gate scans tracked text files for
    all three; `--staged` for pre-commit/merge-queue use, named paths
    and `--json` supported. Deliberately no baseline/allowlist — a
    merge artefact is never intentional; split/union it properly.
    First run caught a live artefact on main: `profiles/macos/color.json`
    was invalid JSON (missing comma from a fused merge), repaired in
    the same change. (Items 12-16 — hotspot-rank, flaky-quarantine,
    evidence-bundle, autonomy-metrics, failure-recovery,
    merge-forecast — are built on unmerged branches; numbering
    reconciles at merge, this slice takes 17 to stay clear of them.)
