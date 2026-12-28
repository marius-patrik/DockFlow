# Orchestration — clear TODO, then P0 backlog (2026-12-28)

Canonical orchestration lives in `.agents/PLAN.md` frontmatter; this note keeps the measured detail behind it. Status: final sliced structure; landing pile batch-landed 2026-12-28 (#464 efficiency first, then #465/#461/#460/#459/#458/#457/#456/#453 in one reconciled batch PR; TODO 44 P0 + BACKLOG 13 frozen parity + DECISIONS 6 = 63).
Patrik 14:16–14:21 CET: infra, styling/UX, DB, anyone, planning,
audits and fixes are P0; **no app parity until all of that is done**;
backlog rows move into TODO as work proceeds; slice umbrellas if it
makes execution more efficient; then walk through the whole list.

## Measured starting point (2026-12-28 ~14:22 CET)

- dev `e6a73540d`, health green, load ~1.5.
- Open PRs: 14 total; 13 Dockflow work + #392 DarkFactory (deferred
  by Patrik). Conflicting: #463, #461, #453. Rest blocked on checks
  or behind dev.
- Audits already done in the pile: TODO 39 → 14 real rows (#459),
  BACKLOG 86 → 31 real rows (#457), DECISIONS 19 → 6 (#456, approved
  items moved to backlog, deferred items stay).
- #461 (reprioritise, 65 TODO rows) predates the audits: it must be
  reconciled **after** #456/#457/#459 or it resurrects stale-done
  rows. Its rule stands; its row set does not.
- Efficiency (#464, measured): median CI 5.7m, 45/100 runs were
  push-duplicates of PR runs, auto-rebase invalidated every open PR
  on each dev merge. Fix: push CI dev/main only, auto-rebase off
  (manual `/rebase`), `bun run land` batches by default (4),
  `bun run preflight` local changed-files gate (~0.3–0.5s).
  Next lever: docs-only CI fast-path.

## Final reconciled shape (after pile lands)

### TODO — P0 only, sliced, no umbrellas (~44 rows → ~60 slices)

Landing/infra/verify:
- 144 land remaining PRs (batched, see sequence below)
- 49 full verify on quiet tree; 50 delete test accounts, flip UX
  boxes with screenshot evidence, latency re-verify
- 112 load management (cap agents, protect live client)
- 65 backup/restore + production serving; 121 migrations + PITR drill
- 101 host setup/update/dev version switching; 11 remote/Tailscale
  tab; 139 release assets all platforms; 111 Tauri signing/distribution
- 150 passkeys enable (env + enrol + verify)

Styling/UX:
- 88 shell compact polish, layouts.save 409, icon tokens
- 5 UX phase 54; 42 UX checklist boxes, sliced: lag/perf,
  geometry assertions, contrast pairs, min-target, screenshot diff,
  CSS-default generation, window edge resize, floating minimise
- 26 styling engine, sliced: rail overflow / zoom / region density /
  customisation depth
- 131 layout edit mode; 134 declarative layout JSON; 12 desktop
  tiling + floating windows

Code quality/autonomy:
- 28 god-files, sliced per file: `github.ts` / `video.ts` /
  `image-core.ts` / `App.tsx` panel extraction
- 30 strict-plus: `noUncheckedIndexedAccess` partitioned
  (sheet / CAD-3D-PCB / video-music / rest; exact-optional done)
- 29/54 autonomy: fast-check first, Stryker later, type-aware lint
  spike (Patrik approved backlog 14:01)

DB (programme row 34 sliced, not one row):
- 115 schema_version JSONB; 116 audit_events + outbox;
  117 agent-chat seq/cursors; 118 workspaces + RLS + cross-tenant
  tests (approved 13:59); 119 nodes identity + playlist joins;
  120 search projection; 122 UUIDv7 ratchet; 130 DB programme checklist
  closes when slices land

Anyone:
- 102 sliced: per-user workspace / data isolation (with 118) /
  per-user SSH / MCP tokens / admin roles / invite / transfer /
  remove Percy special-casing

Planning/approved decisions (implementation approval-gated where marked):
- 123 project-management plan (149 duplicate merged into it);
  148 game-dev plan; 137 VS Code format extended; 135 language packs
  per resourcepack; 52 Codicons/Seti bundle; 53 planegcs solver;
  55 Document shortcuts remap-web/native-Word; 56 image server
  decoders + AI BYO/local via shared provider system; 57 LibreDWG;
  192 Pantone import-only; 58 CAD open-format import;
  193 rename chat → agent everywhere

### BACKLOG — frozen app parity only (~13 rows)

Sheet 31, Slide 32, Document 35, VS Code 36, Vector 37, CAD 38,
Music 39, PCB 41, Image 33, 3D 34, Video 40, Repository 27,
museic 109. No parity work, either VM, until TODO P0 categories
clear; then rows move into TODO one app at a time, sliced per
parity-checklist section.

### DECISIONS — 6, all deferred or approval-pending

51 `.env` keys (deferred), 59 music keys (deferred),
61 browser extension (deferred), 63 Annie connection remaining
gates (identity/target confirmed 14:07: Patrik Marius, Hradec
Králové, Europe/Prague, Dockflow is the target; life-context
import not for now), 91 multipackage plan (plan-only, separate
approval; tree settled 13:41–13:58, PR #453), 106 Annie standards
(OLED/no-purple/mobile-first/event-ledger/fail-closed/provenance:
plan for later review, not applied).

## Orchestration

1. **Land the pile first, batched.** Order: #464 efficiency →
   #456/#457/#459 audits+decisions → #458 artefact alignment →
   #449/#450/#454 fixes → #460 templates → #462/#463 Annie →
   #453 multipackage plan (reconcile) → #461 reprioritise rule
   reconciled onto audited rows. 4 PRs per batch, one CI run per
   batch, 3-way merges only, no line-dedupe, no stale pre-rewrite
   pushes. #392 stays deferred.
2. **Partition by files, not topics** (no two agents in same files):
   Percy — infra/landing, styling/UX, anyone, planning, integration
   and merge order (single integrator). Annie — DB slices, login,
   templates, standards/live verification. Both max capacity:
   Percy 6–8 agents, Annie 4, load-capped so the live client stays
   usable; refill finished slots same turn.
3. **Slice before dispatch.** Every umbrella above is dispatched as
   its named slices, each: branch off dev, preflight locally, PR,
   batch-land, close issue, remove TODO row, clean branch/worktree,
   local = GitHub. Done rows leave the list; nothing is "done"
   until merged, dev green, client verified.
4. **Protect the client.** Live checkout fast-forwards to dev after
   each batch; health + panel rendering verified, not shell only;
   Patrik hard-reloads. Red dev or down client outranks throughput.
5. **Parity unfreezes last.** When TODO P0 categories clear, move
   backlog apps into TODO one at a time in Patrik's order.

## Estimate (maths, not vibes)

- Landing pile: 13 PRs, 4 batches × ~6m CI + queue ≈ 1h.
- Small TODO rows: today, 4–6h.
- Sliced P0 total: ~60–80 concrete slices. Sustainable merged
  rate both VMs batched: 2–3 slices/hour (measured peak 19 PRs /
  2.2h was docs/batch-heavy) → 25–40h, i.e. 3–5 days continuous.
- Literal clear in 24–48h is scope, not process: the remaining
  work is DB/anyone/UX/strict programmes. Slicing + batching is
  the efficiency gain; it does not delete the work.
