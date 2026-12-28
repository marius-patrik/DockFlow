---
title: Dockflow PLAN
canonical: .agents/PLAN.md
symlink: PLAN.md
sections: [TODO, BACKLOG, DECISIONS]
self-maintaining: true
rows: 207
updated: 2026-12-29
---

# PLAN — Dockflow

`.agents/PLAN.md` is the canonical work list, symlinked as `PLAN.md` at the repo root. TODO, BACKLOG and DECISIONS are sections in this one file; each section contains only its table. All rules, context and orchestration live in this frontmatter, the first section of the file. Product requirements live in `.agents/PRD.md`; rules and conventions live in `.agents/AGENTS.md`.

**Self-maintaining:** every slice/agent completion, merge, new request, decision and orchestration change updates this file in the same change — row status/counts/branch, section placement, and this frontmatter when rules or orchestration change.

**Orchestration:** Fixes first, nothing new started (Patrik 2026-12-28 17:06–17:09 CET): every planned fix, audit, infra/landing/verification item and completion/repair of already-implemented surfaces gets done, then Patrik tests the client. TODO holds exactly that work; everything else — new implementation, new apps/parity, new features, plans for new things — is BACKLOG and does not start until TODO is zero (freeze until TODO zero, Patrik 2026-12-29 00:03 CET) and Patrik has tested the client. DECISIONS holds approval-gated rows only. Client exit criteria: desktop up, health green, sign-in works, panels render signed in, console clean, default layout/Appearance/Preferences/omnibar/sidebar correct. Active: yes only on TODO fix rows with a live branch/agent. Work partitions by files across agents/VMs with a single integrator for merge order; landing batches through `bun run land` speculative by default; done means merged to `dev`, dev green, live client verified panel by panel, PLAN row updated/removed, branch/worktree cleaned, local branches matching GitHub. Efficiency: local `bun run preflight` before push, batch landing, duplicate-CI and auto-rebase churn off (PR #464). Release: `main` promotion with green CI, semver parts sum to total commit count, major on main promotion, minor/patch by PR tag, no resets. Decisions 2026-12-28 23:55–23:58 CET: dev protection future deferred (direct-push dev meanwhile), WIP cap number deferred, Cordis and multipackage plans reviewed with approval deferred, GitHub sign-in supports all options (own OAuth public client_id, PAT, gh device flow), self-hosting is primary and the server runs anywhere, a hosted instance is BACKLOG future work and not a primary target. Decisions 2026-12-28 23:59–2026-12-29 00:06 CET: Project Management and game-dev deferred; language packs approved as runtime-editable files (no compile step), BACKLOG, not implemented yet; deep links plan under review; Google/Apple sign-in deferred; unsigned releases fine; dev-to-main promotion on demand for now; freeze until TODO zero; anyone invites not approved — rethink mechanism, host login is the gate, invite links may work as well; DB wiring after TODO zero; parity deferred; desktop CI runner pool kept; passkey enrolment is not TODO, optional BACKLOG. Decisions 2026-12-29 00:06–00:11 CET: life/school context import never; Annie and Percy are both coordinators, subagents build, Percy integrates dev; museic is completely unrelated to Dockflow; merge queue is our own self-hosted batcher/integrator, no vendor queue; smoke tests run the app in a container in CI; screenshots for anything that changes UI; ratchets dropped — CI requires defect counts at zero, no baselines; bundle and latency budgets dropped; principle: budgets are wrong for everything, do our best, not reach an arbitrary number — measure and report real numbers. Decisions 2026-12-29 00:11–00:16 CET: docs-freshness gate dropped; size limits warn only, one function per file enforced; version semver parts sum to commit count (6347 = 3.6340.4), major = main promotion, dev merges minor/patch by PR tag, no resets; AGPL-3.0 now, dual licence later; repo public stays; external PRs allowed, never auto-merge, Patrik approves any outside PR. Decisions 2026-12-29 00:19–00:22 CET: Annie standards applied selectively — fail-closed with no silent no-ops, honest not-done and live-verified, dead settings are bugs, positive tests, code merges 3-way (union append-only only), server-authoritative human/agent parity, keyboard-dense, commercial polish, plain PostgreSQL, at most three adjustable icon sizes, every UI value adjustable, canonical source projections as a principle; OLED grayscale/no-purple and mobile-first are rejected as standards — theme and responsive layout are user/design choices, desktop-style app with responsive behaviour. Decisions 2026-12-29 00:22–00:24 CET: MIDI full parity later; companion browser extension later; host update plan under review; secrets: per-user API keys live in Keychain encrypted per user, `.env` holds server secrets only.

**Answering:** a todo/backlog/decisions answer reads the complete PLAN file and presents the relevant section or sections in full.

**Format:** one row is one task.  Item (number merged in, `1. Name`) | Priority | Active | Branch | Files | Status/counts. Priority is P0 critical/blocking now, P1 high, P2 normal, P3 later/deferred. Active is yes only with live evidence: Branch names an existing branch/worktree carrying the item, or Status/counts links its open PR; otherwise Active is no and Branch is — (gate-enforced, Patrik 2026-12-28 17:05 CET). Row numbers are sequential position 1..N in file order across TODO, BACKLOG and DECISIONS (Patrik 2026-12-28 15:54 CET); every add/remove/move/reorder renumbers in the same change (`bun run plan:renumber`), and the merge-artefacts gate enforces 1..N. Parity counts are checked/open from the checklists.

**Sections:** TODO = fixes, audits, infra, landing, verification, completing/repairing already-implemented surfaces, client fully working. BACKLOG = new implementation, new apps/parity, new features and plans for new things; a new-implementation row carries the explicit marker `New implementation — BACKLOG until TODO fixes clear` in Status/counts, Active: no, and the merge-artefacts gate enforces BACKLOG placement mechanically (Patrik 2026-12-28 17:09 CET). When TODO clears and Patrik has tested the client, BACKLOG rows move into TODO one programme at a time and the marker comes off in the same change. DECISIONS = approval-gated rows only; a decided row moves to TODO or BACKLOG, or leaves the file, in the same change.

**Planning:** planning and research are P1 unless a P0 category above applies. Planning is active TODO work only while the plan is being written; once the plan is written and the remaining step is Patrik's approval, the row carries the explicit marker `Needs Patrik approval — do not implement until approved` in Status/counts, moves to DECISIONS with Active: no (priority preserved), and the merge-artefacts gate enforces that placement mechanically (Patrik 2026-12-28 16:58 CET). Approved direction for new implementation carries the BACKLOG marker above; on approval the approval marker comes off and the row moves to BACKLOG (or TODO if it is a fix) in the same change.

**Issues:** every open row has a GitHub issue labelled `backlog` + `section/*` + `priority/*`, linked in Status/counts.

**Updates:** every slice/agent completion, merge, new request and decision updates the owning PLAN row in the same change. The merge driver (`scripts/todo-merge-driver.ts`, `.gitattributes`) merges rows by item and renumbers 1..N, and the merge-artefacts gate enforces section placement and sequential numbers.

**Counts (2026-12-29):** 207 open rows = 49 TODO + 125 BACKLOG + 33 DECISIONS. One row is one task (Patrik 2026-12-28 21:21 CET): no umbrella rows, no programme rows, no consolidated rows — a row names one deliverable one agent can finish and verify; anything bigger explodes into its constituent tasks in the same change. Item titles are one short task name (gate: at most 72 characters, no semicolon list); detail lives in Status/counts.

## TODO

| Item | Priority | Active | Branch | Files | Status/counts |
|---|---|---|---|---|---|
| 1. Verify desktop health and root on current dev | P0 | no | — | https://desktop.taildbbf82.ts.net:8443, `ops/host/` | Desktop back 2026-12-28 21:14 CET; health + root 200 on current dev · Issue #598 |
| 2. Verify desktop sign-in works | P0 | no | — | https://desktop.taildbbf82.ts.net:8443, `ops/host/` | Signed-in session on desktop client · Issue #598 |
| 3. Verify every implemented panel renders signed in | P0 | no | — | https://desktop.taildbbf82.ts.net:8443, `ops/host/` | Panel by panel on desktop, screenshot evidence · Issue #598 |
| 4. Fix every desktop console blocker | P0 | no | — | https://desktop.taildbbf82.ts.net:8443, `ops/host/` | Console clean signed in; blockers fixed same-change · Issue #598 |
| 5. Verify default layout on desktop | P0 | no | — | https://desktop.taildbbf82.ts.net:8443, `ops/host/` | Default layout correct signed in · Issue #314 |
| 6. Verify Appearance panel on desktop | P0 | no | — | https://desktop.taildbbf82.ts.net:8443, `ops/host/` | Appearance reachable and correct; #576 merged · Issue #314 |
| 7. Verify Preferences panel on desktop | P0 | no | — | https://desktop.taildbbf82.ts.net:8443, `ops/host/` | Preferences correct, no Appearance duplication · Issue #314 |
| 8. Verify omnibar on desktop | P0 | no | — | https://desktop.taildbbf82.ts.net:8443, `ops/host/` | Omnibar correct signed in · Issue #314 |
| 9. Verify sidebar behaviour on desktop | P0 | no | — | https://desktop.taildbbf82.ts.net:8443, `ops/host/` | Collapse modes correct, chevrons decorative only · Issue #314 |
| 10. Measure client latency and report numbers | P0 | no | — | https://desktop.taildbbf82.ts.net:8443, `scripts/latency-check.ts` | Report medians/frame gaps/CLS, no budget · Issue #336 |
| 11. Observe client load under normal use | P0 | no | — | https://desktop.taildbbf82.ts.net:8443, `ops/host/` | No laggy client under load · Issue #336 |
| 12. Delete measured test accounts | P0 | no | — | https://desktop.taildbbf82.ts.net:8443, `ops/host/` | 41 test accounts dry-run measured, 2 real preserved · Issue #598 |
| 13. Hand client to Patrik for testing | P0 | no | — | https://desktop.taildbbf82.ts.net:8443, `ops/host/` | Exit gate: rows above green, then Patrik tests; no new implementation before · Issue #598 |
| 14. Close superseded constituent PRs | P0 | no | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | Superseded constituents of merged batches #644/#645/#649 closed, not re-landed · Issue #307 |
| 15. Clean merged branches and worktrees | P0 | no | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | Local branches match GitHub after cleanup · Issue #279 |
| 16. Close UX checklist section: production-grade bar | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 8 open boxes, screenshot evidence per flip · Issue #206 |
| 17. Close UX checklist section: first run onboarding | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 2 open boxes, screenshot evidence per flip · Issue #206 |
| 18. Close UX checklist section: information architecture discoverability | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 2 open boxes, screenshot evidence per flip · Issue #206 |
| 19. Close UX checklist section: empty loading error states | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 20. Close UX checklist section: microcopy voice | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 7 open boxes, screenshot evidence per flip · Issue #206 |
| 21. Close UX checklist section: spacing layout consistency | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 7 open boxes, screenshot evidence per flip · Issue #206 |
| 22. Close UX checklist section: colour contrast theming | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 5 open boxes, screenshot evidence per flip · Issue #206 |
| 23. Close UX checklist section: focus keyboard accessibility | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 7 open boxes, screenshot evidence per flip · Issue #206 |
| 24. Close UX checklist section: motion micro-interactions | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 3 open boxes, screenshot evidence per flip · Issue #206 |
| 25. Close UX checklist section: performance perception | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 5 open boxes, screenshot evidence per flip · Issue #206 |
| 26. Close UX checklist section: responsive window behaviour | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 5 open boxes, screenshot evidence per flip · Issue #206 |
| 27. Close UX checklist section: data-loss prevention undo trust | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 8 open boxes, screenshot evidence per flip · Issue #206 |
| 28. Close UX checklist section: notifications feedback | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 1 open boxes, screenshot evidence per flip · Issue #206 |
| 29. Close UX checklist section: delight craft details | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 2 open boxes, screenshot evidence per flip · Issue #206 |
| 30. Close UX checklist section: settings UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 2 open boxes, screenshot evidence per flip · Issue #206 |
| 31. Close UX checklist section: help docs in-app | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 2 open boxes, screenshot evidence per flip · Issue #206 |
| 32. Close UX checklist section: auth account UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 3 open boxes, screenshot evidence per flip · Issue #206 |
| 33. Close UX checklist section: forms input craft | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 34. Close UX checklist section: i18n localisation polish | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 35. Close UX checklist section: Files panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 3 open boxes, screenshot evidence per flip · Issue #206 |
| 36. Close UX checklist section: Code editor panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 1 open boxes, screenshot evidence per flip · Issue #206 |
| 37. Close UX checklist section: Source Control panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 38. Close UX checklist section: GitHub panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 1 open boxes, screenshot evidence per flip · Issue #206 |
| 39. Close UX checklist section: Terminal panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 2 open boxes, screenshot evidence per flip · Issue #206 |
| 40. Close UX checklist section: Database panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 3 open boxes, screenshot evidence per flip · Issue #206 |
| 41. Close UX checklist section: Diagram panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 2 open boxes, screenshot evidence per flip · Issue #206 |
| 42. Close UX checklist section: Agent panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 43. Close UX checklist section: Browser panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 44. Close UX checklist section: Keychain panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 2 open boxes, screenshot evidence per flip · Issue #206 |
| 45. Close UX checklist section: Document panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 46. Run full verify on quiet tree | P0 | no | — | `scripts/verify.ts` | Verify/Typecheck/Lint/Format/Dead code green on dev · Issue #310 |
| 47. Drive biome-ignore suppressions to zero | P0 | no | — | `scripts/ratchets.ts` | 86 remain measured 2026-12-29, zero required in CI · Issue #206 |
| 48. Drive hardcoded styling literals to zero | P0 | no | — | `scripts/styling-ratchet.ts` | textArbitraryPx 314, iconStrokeWidthNumeric 40, leadingNonToken 22, cssFontSizeLiteral 22, inlineFontSizeNumeric 16, rest under 10 each, zero required in CI · Issue #206 |
| 49. Wire type-aware lint into CI | P0 | no | — | `biome.type-aware.json`, `.github/workflows/ci.yml` | Gate exists locally; CI wiring remains · Issue #310 |

## BACKLOG

| Item | Priority | Active | Branch | Files | Status/counts |
|---|---|---|---|---|---|
| 50. DB checklist: schema design principles | P1 | no | — | `.agents/notes/parity/database.md` | 25 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 51. DB checklist: multi-tenancy isolation | P1 | no | — | `.agents/notes/parity/database.md` | 7 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 52. DB checklist: JSONB versus normalized | P1 | no | — | `.agents/notes/parity/database.md` | 6 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 53. DB checklist: event sourcing versus CRUD | P1 | no | — | `.agents/notes/parity/database.md` | 3 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 54. DB checklist: indexing | P1 | no | — | `.agents/notes/parity/database.md` | 7 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 55. DB checklist: partitioning | P1 | no | — | `.agents/notes/parity/database.md` | 2 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 56. DB checklist: soft delete | P1 | no | — | `.agents/notes/parity/database.md` | 5 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 57. DB checklist: UUID versus serial | P1 | no | — | `.agents/notes/parity/database.md` | 4 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 58. DB checklist: timestamps | P1 | no | — | `.agents/notes/parity/database.md` | 5 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 59. DB checklist: constraints | P1 | no | — | `.agents/notes/parity/database.md` | 8 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 60. DB checklist: connection pooling | P1 | no | — | `.agents/notes/parity/database.md` | 4 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 61. DB checklist: caching | P1 | no | — | `.agents/notes/parity/database.md` | 3 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 62. DB checklist: scaling | P1 | no | — | `.agents/notes/parity/database.md` | 3 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 63. DB checklist: DB testing | P1 | no | — | `.agents/notes/parity/database.md` | 7 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 64. DB checklist: observability | P1 | no | — | `.agents/notes/parity/database.md` | 4 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 65. DB checklist: realtime collaboration MCP API | P1 | no | — | `.agents/notes/parity/database.md` | 9 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 66. DB checklist: concrete schema sketch tables | P1 | no | — | `.agents/notes/parity/database.md` | 12 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 67. DB production migrations generate migrate | P1 | no | — | `.agents/notes/plans/database-design.md` | Expand-contract · Issue #337 · New implementation — BACKLOG until TODO fixes clear |
| 68. DB WAL PITR backup restore | P1 | no | — | `.agents/notes/plans/database-design.md` | Issue #337 · New implementation — BACKLOG until TODO fixes clear |
| 69. Production serving setup | P1 | no | — | `ops/ensure-stack.sh` | Backup/restore merged PR #446 · Issue #341 · New implementation — BACKLOG until TODO fixes clear |
| 70. Layout edit: sidebar always editable | P1 | no | — | `.agents/notes/plans/layout-edit-everything.md` | Issue #225 · New implementation — BACKLOG until TODO fixes clear |
| 71. Layout edit: draggable tab bar inspector | P1 | no | — | `.agents/notes/plans/layout-edit-everything.md` | Issue #225 · New implementation — BACKLOG until TODO fixes clear |
| 72. Layout edit: generated settings forms | P1 | no | — | `.agents/notes/plans/layout-edit-everything.md` | Shell edit mode on dev · Issue #225 · New implementation — BACKLOG until TODO fixes clear |
| 73. Layout edit: drag everything | P1 | no | — | `.agents/notes/plans/layout-edit-everything.md` | Chevrons placeable · Issue #225 · New implementation — BACKLOG until TODO fixes clear |
| 74. Remote slice 6 update check | P1 | no | — | `.agents/notes/plans/remote-tailscale.md`, `src/panels/RemotePanel.tsx` | Slices 1-5 merged; dry-run only · Issue #212 · New implementation — BACKLOG until TODO fixes clear |
| 75. Remote live login serve verification | P1 | no | — | `src/panels/RemotePanel.tsx` | Needs Patrik auth · Issue #212 · New implementation — BACKLOG until TODO fixes clear |
| 76. Desktop tiling slice 13 | P1 | no | — | `.agents/notes/plans/desktop-tiling.md` | Slices 1-12 merged · Issue #213 · New implementation — BACKLOG until TODO fixes clear |
| 77. Anyone per-user workspace data | P1 | no | — | `.agents/notes/ANYONE-AUDIT.md` | Audit done · Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 78. Anyone per-user SSH access | P1 | no | — | `.agents/notes/ANYONE-AUDIT.md` | Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 79. Anyone admin roles | P1 | no | — | `.agents/notes/ANYONE-AUDIT.md` | Not first-user-owner · Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 80. Anyone invite flow | P3 | no | — | `.agents/notes/ANYONE-AUDIT.md` | Issue #275 · New implementation — BACKLOG until TODO fixes clear · Not approved 2026-12-29 00:04 CET: rethink mechanism, host login is the gate, invite links may work as well |
| 81. Anyone ownership transfer | P1 | no | — | `.agents/notes/ANYONE-AUDIT.md` | Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 82. Anyone parameterised ops origin | P1 | no | — | `.agents/notes/ANYONE-AUDIT.md` | Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 83. Anyone locale region timezone | P1 | no | — | `.agents/notes/ANYONE-AUDIT.md` | Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 84. Declarative layout renderer | P1 | no | — | `.agents/notes/plans/declarative-layout.md`, `src/lib/declarative-layout/` | Schema slice 1 done · Issue #277 · New implementation — BACKLOG until TODO fixes clear |
| 85. Declarative layout whole-shell tree | P1 | no | — | `src/lib/declarative-layout/` | Issue #277 · New implementation — BACKLOG until TODO fixes clear |
| 86. Declarative layout profiles as trees | P1 | no | — | `src/lib/declarative-layout/` | Issue #277 · New implementation — BACKLOG until TODO fixes clear |
| 87. Declarative layout edit mode | P1 | no | — | `src/lib/declarative-layout/` | Panels as elements · Issue #277 · New implementation — BACKLOG until TODO fixes clear |
| 88. DB slice 2 schema_version jsonb | P1 | no | — | `.agents/notes/plans/database-design.md` | Not on dev, audited 2026-12-28 · Issue #295 · New implementation — BACKLOG until TODO fixes clear |
| 89. DB slice 3 outbox relay loop | P1 | no | — | `src/db/audit-schema.ts`, `src/server/audit-outbox.ts` | Foundation merged PR #589 · Issue #296 · New implementation — BACKLOG until TODO fixes clear |
| 90. DB slice 3 wire security writes | P1 | no | — | `src/server/audit-outbox.ts` | Issue #296 · New implementation — BACKLOG until TODO fixes clear |
| 91. DB slice 4 chat conversation seq | P1 | no | — | `.agents/notes/plans/database-design.md` | Read cursors, keyset pagination · Issue #297 · New implementation — BACKLOG until TODO fixes clear |
| 92. DB slice 6 nodes writer switch-over | P1 | no | — | `src/db/nodes-schema.ts` | Foundation merged PR #504 · Issue #298 · New implementation — BACKLOG until TODO fixes clear |
| 93. DB slice 6 backfill existing doc types | P1 | no | — | `src/db/nodes-schema.ts` | Issue #298 · New implementation — BACKLOG until TODO fixes clear |
| 94. DB slice 7 search projection | P1 | no | — | `.agents/notes/plans/database-design.md` | search_chunks tsvector GIN pg_trgm · Issue #299 · New implementation — BACKLOG until TODO fixes clear |
| 95. DB slice 5 workspace_id backfill | P1 | no | — | `src/db/workspace-schema.ts`, `src/server/workspace-rls.ts` | Foundation merged PR #589 · Issue #322 · New implementation — BACKLOG until TODO fixes clear |
| 96. DB slice 5 cross-tenant tests | P1 | no | — | `src/server/workspace-rls.ts` | Issue #322 · New implementation — BACKLOG until TODO fixes clear |
| 97. DB blobs upload wiring | P1 | no | — | `src/db/blob-schema.ts`, `src/server/blob-store.ts` | Foundation merged PR #589 · Issue #323 · New implementation — BACKLOG until TODO fixes clear |
| 98. DB blobs register media bytes | P1 | no | — | `src/server/blob-store.ts` | Music video bytes · Issue #323 · New implementation — BACKLOG until TODO fixes clear |
| 99. DB blobs GC job | P1 | no | — | `src/server/blob-store.ts` | Issue #323 · New implementation — BACKLOG until TODO fixes clear |
| 100. DB idempotency MCP API wiring | P1 | no | — | `src/db/idempotency-schema.ts`, `src/server/idempotency.ts` | Foundation merged PR #589 · Issue #323 · New implementation — BACKLOG until TODO fixes clear |
| 101. DB idempotency expiry sweep | P1 | no | — | `src/server/idempotency.ts` | Issue #323 · New implementation — BACKLOG until TODO fixes clear |
| 102. VS Code format icons import export | P1 | no | — | `.agents/notes/plans/vscode-format-extended.md` | Approved 2026-12-28 · Issue #324 · New implementation — BACKLOG until TODO fixes clear |
| 103. VS Code format settings import export | P1 | no | — | `.agents/notes/plans/vscode-format-extended.md` | Issue #324 · New implementation — BACKLOG until TODO fixes clear |
| 104. VS Code format keybindings import export | P1 | no | — | `.agents/notes/plans/vscode-format-extended.md` | Issue #324 · New implementation — BACKLOG until TODO fixes clear |
| 105. VS Code format profiles import export | P1 | no | — | `.agents/notes/plans/vscode-format-extended.md` | .code-profile lossless · Issue #324 · New implementation — BACKLOG until TODO fixes clear |
| 106. Bundle Codicons dependency | P1 | no | — | `.agents/notes/parity/vscode.md` | Approved 2026-12-28 · Issue #325 · New implementation — BACKLOG until TODO fixes clear |
| 107. Bundle Seti file icons dependency | P1 | no | — | `.agents/notes/parity/vscode.md` | Approved 2026-12-28 · Issue #325 · New implementation — BACKLOG until TODO fixes clear |
| 108. Adopt planegcs CAD solver | P1 | no | — | `.agents/notes/parity/fusion360.md` | Replace custom LM · Issue #326 · New implementation — BACKLOG until TODO fixes clear |
| 109. Install fast-check | P1 | no | — | `.agents/notes/plans/autonomy.md` | Approved 2026-12-28 · Issue #327 · New implementation — BACKLOG until TODO fixes clear |
| 110. Install Stryker mutation testing | P1 | no | — | `.agents/notes/plans/autonomy.md` | Later per Patrik · Issue #327 · New implementation — BACKLOG until TODO fixes clear |
| 111. Image PSB decoder | P1 | no | — | `src/server/image-decoders.ts` | HEIC JXL EXR RAW slices exist · Issue #329 · New implementation — BACKLOG until TODO fixes clear |
| 112. Image HDR fidelity | P1 | no | — | `src/server/image-decoders.ts` | Issue #329 · New implementation — BACKLOG until TODO fixes clear |
| 113. Image AI provider wiring | P1 | no | — | `src/server/image-import.ts` | BYO key plus local · Issue #329 · New implementation — BACKLOG until TODO fixes clear |
| 114. Provision image decoder tools on desktop | P1 | no | — | `src/server/image-formats.ts` | Issue #329 · New implementation — BACKLOG until TODO fixes clear |
| 115. Provision dwg2dxf binary | P1 | no | — | `src/server/dwg-convert.ts` | Import wired, fail-closed missing binary · Issue #330 · New implementation — BACKLOG until TODO fixes clear |
| 116. Verify DWG import with real file | P1 | no | — | `src/server/dwg-convert.ts` | Issue #330 · New implementation — BACKLOG until TODO fixes clear |
| 117. CAD proprietary format status notes | P1 | no | — | `.agents/notes/parity/fusion360.md`, `.agents/notes/plans/cad-import.md` | Open formats real decoders on dev · Issue #331 · New implementation — BACKLOG until TODO fixes clear |
| 118. Licensed colour books import only | P1 | no | — | `.agents/notes/parity/illustrator.md` | Pantone never bundled · Issue #330 · New implementation — BACKLOG until TODO fixes clear |
| 119. Repository PATs parity | P3 | no | — | `.agents/notes/parity/github.md` | No GitHub API · Issue #304 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 120. Repository sessions parity | P3 | no | — | `.agents/notes/parity/github.md` | No GitHub API · Issue #304 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 121. Repository pin unpin parity | P3 | no | — | `.agents/notes/parity/github.md` | No GitHub API · Issue #304 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 122. Repository social preview upload parity | P3 | no | — | `.agents/notes/parity/github.md` | No GitHub API · Issue #304 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 123. Repository convert to discussion parity | P3 | no | — | `.agents/notes/parity/github.md` | No GitHub API · Issue #304 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 124. Sheet Sort Filter parity | P2 | no | — | `.agents/notes/parity/sheet.md` | 240 checked 625 open · Issue #280 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 125. Sheet Data Tools parity | P2 | no | — | `.agents/notes/parity/sheet.md` | Issue #280 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 126. Sheet Charts parity | P2 | no | — | `.agents/notes/parity/sheet.md` | Largest backlog · Issue #280 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 127. Sheet remaining checklist sections | P2 | no | — | `.agents/notes/parity/sheet.md` | Issue #280 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 128. Slide Paragraph parity | P2 | no | — | `.agents/notes/parity/slide.md` | 268 checked 329 open · Issue #281 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 129. Slide remaining checklist sections | P2 | no | — | `.agents/notes/parity/slide.md` | Issue #281 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 130. Document Mailings parity | P2 | no | — | `.agents/notes/parity/document.md` | 561 checked 241 open · Issue #284 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 131. Document Review parity | P2 | no | — | `.agents/notes/parity/document.md` | Issue #284 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 132. Document remaining checklist sections | P2 | no | — | `.agents/notes/parity/document.md` | Issue #284 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 133. VS Code long-tail keys parity | P2 | no | — | `.agents/notes/parity/vscode.md` | 433 checked 255 open · Issue #285 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 134. VS Code debug parity | P2 | no | — | `.agents/notes/parity/vscode.md` | Issue #285 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 135. VS Code testing parity | P2 | no | — | `.agents/notes/parity/vscode.md` | Issue #285 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 136. VS Code extensions parity | P2 | no | — | `.agents/notes/parity/vscode.md` | Issue #285 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 137. VS Code Light Modern visual suite | P2 | no | — | `.agents/notes/parity/vscode.md` | Issue #285 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 138. Vector transforms envelopes parity | P2 | no | — | `.agents/notes/parity/illustrator.md` | 492 checked 228 open · Issue #286 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 139. Vector file formats parity | P2 | no | — | `.agents/notes/parity/illustrator.md` | Issue #286 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 140. Vector customisation parity | P2 | no | — | `.agents/notes/parity/illustrator.md` | Issue #286 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 141. CAD sketch remainder parity | P2 | no | — | `.agents/notes/parity/fusion360.md` | 628 checked 123 open · Issue #287 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 142. CAD solid modelling parity | P2 | no | — | `.agents/notes/parity/fusion360.md` | Issue #287 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 143. Music library residency parity | P2 | no | — | `.agents/notes/parity/music.md` | 364 checked 128 open · Issue #288 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 144. Music catalogue acquisition parity | P2 | no | — | `.agents/notes/parity/music.md` | Issue #288 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 145. Music shell playback persistence | P2 | no | — | `.agents/notes/parity/music.md` | Survives panel close · Issue #288 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 146. PCB custom design rules parity | P2 | no | — | `.agents/notes/parity/kicad.md` | 457 checked 76 open · Issue #290 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 147. PCB placement routing parity | P2 | no | — | `.agents/notes/parity/kicad.md` | Issue #290 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 148. Image canvas surfaces parity | P3 | no | — | `.agents/notes/parity/photoshop.md` | 1 checked 749 open compound · Issue #282 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 149. Image co-edit parity | P3 | no | — | `.agents/notes/parity/photoshop.md` | Issue #282 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 150. Image compound clauses flip | P3 | no | — | `.agents/notes/parity/photoshop.md` | Issue #282 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 151. 3D curve volume nodes parity | P3 | no | — | `.agents/notes/parity/blender.md` | 1 checked 732 open compound · Issue #283 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 152. 3D simulation repeat zones parity | P3 | no | — | `.agents/notes/parity/blender.md` | Issue #283 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 153. 3D image scopes parity | P3 | no | — | `.agents/notes/parity/blender.md` | Issue #283 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 154. Video privacy safety parity | P3 | no | — | `.agents/notes/parity/video.md` | 383 checked 93 open · Issue #289 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 155. Video OpenSubtitles key wiring | P3 | no | — | `.agents/notes/parity/video.md` | Key is DECISIONS · Issue #289 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 156. Verify museic background lock swipe | P2 | no | — | `~/workspace/projects/museic` | Installed v0.1.0 · Issue #253 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 157. Renew museic free-team signing | P2 | no | — | `~/workspace/projects/museic` | Signing expiry renewal · Issue #253 · Completely unrelated to Dockflow (Patrik 2026-12-29), separate track |
| 158. GitHub sign-in own OAuth app | P0 | no | — | `.agents/notes/plans/github-without-gh-cli.md` | Decided 2026-12-28 23:57 CET: support all options (own OAuth public client_id, PAT, gh device flow) · Issue #509 · New implementation — BACKLOG until TODO fixes clear |
| 159. GitHub sign-in PAT option | P0 | no | — | `.agents/notes/plans/github-without-gh-cli.md` | Decided 2026-12-28 23:57 CET: support all options · Issue #509 · New implementation — BACKLOG until TODO fixes clear |
| 160. GitHub sign-in gh device flow option | P0 | no | — | `.agents/notes/plans/github-without-gh-cli.md` | Decided 2026-12-28 23:57 CET: support all options, current flow kept · Issue #509 · New implementation — BACKLOG until TODO fixes clear |
| 161. Hosted Dockflow instance | P3 | no | — | `ops/host/`, `ops/ensure-stack.sh` | Future only, not primary target (Patrik 2026-12-28 23:58 CET): self-hosting is primary, server runs anywhere · Issue #341 · New implementation — BACKLOG until TODO fixes clear |
| 162. Enrol passkey on desktop | P3 | no | — | Better Auth passkey, `src/server/resolve-passkey-config.ts` | Ceremony on desktop origin outstanding · Issue #255 · Optional, not TODO (Patrik 2026-12-29 00:06 CET) · New implementation — BACKLOG until TODO fixes clear |
| 163. Verify passkey sign-in on desktop | P3 | no | — | Better Auth passkey, `src/server/resolve-passkey-config.ts` | Verify ceremony after enrolment · Issue #255 · Optional, not TODO (Patrik 2026-12-29 00:06 CET) · New implementation — BACKLOG until TODO fixes clear |
| 164. Language pack canonical payload | P2 | no | — | `.agents/notes/plans/language-pack-format.md` | Plan on dev · Issue #301 · Approved 2026-12-29 00:00 CET: runtime-editable locale files, no compile step, do not implement yet · New implementation — BACKLOG until TODO fixes clear |
| 165. Language pack distribution | P2 | no | — | `.agents/notes/plans/language-pack-format.md` | Plan on dev · Issue #301 · Approved 2026-12-29 00:00 CET: runtime-editable locale files, no compile step, do not implement yet · New implementation — BACKLOG until TODO fixes clear |
| 166. Language pack RTL approach | P2 | no | — | `.agents/notes/plans/language-pack-format.md` | Plan on dev · Issue #301 · Approved 2026-12-29 00:00 CET: runtime-editable locale files, no compile step, do not implement yet · New implementation — BACKLOG until TODO fixes clear |
| 167. Language pack ICU approach | P2 | no | — | `.agents/notes/plans/language-pack-format.md` | Plan on dev · Issue #301 · Approved 2026-12-29 00:00 CET: runtime-editable locale files, no compile step, do not implement yet · New implementation — BACKLOG until TODO fixes clear |

| 168. Dual licence commercial option | P3 | no | — | `LICENSE` | AGPL-3.0 now, dual later (Patrik 2026-12-29 00:15 CET) · New implementation — BACKLOG until TODO fixes clear |
| 169. MIDI full parity | P3 | no | — | `.agents/notes/parity/music.md` | Decided 2026-12-29 00:22 CET: full parity, later · Issue #332 · New implementation — BACKLOG until TODO fixes clear |
| 170. Companion browser extension | P3 | no | — | `.agents/notes/plans/browser-keychain-trust-boundary.md` | Decided 2026-12-29 00:22 CET: later · Issue #333 · New implementation — BACKLOG until TODO fixes clear |
| 171. AI provider key via Keychain | P1 | no | — | Keychain panel, `src/server/` | Decided 2026-12-29 00:24 CET: per-user key in Keychain encrypted per user, `.env` server secrets only, keys never in chat · Issue #315 · New implementation — BACKLOG until TODO fixes clear |
| 172. OpenSubtitles key via Keychain | P1 | no | — | Keychain panel, `src/server/` | Decided 2026-12-29 00:24 CET: per-user key in Keychain, `.env` server secrets only, keys never in chat · Issue #315 · New implementation — BACKLOG until TODO fixes clear |
| 173. Chromaprint AcoustID key via Keychain | P1 | no | — | `.agents/notes/parity/music.md`, Keychain panel | Decided 2026-12-29 00:24 CET: per-user key in Keychain, `.env` server secrets only, keys never in chat · Issue #332 · New implementation — BACKLOG until TODO fixes clear |
| 174. Scrobble service keys via Keychain | P1 | no | — | `.agents/notes/parity/music.md`, Keychain panel | Decided 2026-12-29 00:24 CET: per-user keys in Keychain, `.env` server secrets only, keys never in chat · Issue #332 · New implementation — BACKLOG until TODO fixes clear |

## DECISIONS

| Item | Priority | Active | Branch | Files | Status/counts |
|---|---|---|---|---|---|
| 175. Provide Google OAuth client in .env | P3 | no | — | Dockflow `.env` | Keys never in chat · Issue #315 · Needs Patrik approval — do not implement until approved · Deferred 2026-12-29 00:01 CET |
| 176. Provide DOCKFLOW_MCP_TOKEN in .env | P1 | no | — | Dockflow `.env` | Keys never in chat · Issue #315 · Needs Patrik approval — do not implement until approved |
| 177. Approve Apple sign-in developer account | P3 | no | — | Dockflow `.env` | Keys never in chat · Issue #315 · Needs Patrik approval — do not implement until approved · Deferred 2026-12-29 00:01 CET |
| 178. Approve verified HTTPS domain for Apple | P3 | no | — | Dockflow `.env` | Keys never in chat · Issue #315 · Needs Patrik approval — do not implement until approved · Deferred 2026-12-29 00:01 CET |
| 179. Decide Annie merge publish delete gates | P1 | no | — | Annie connection | Patrik confirmed identity target 2026-12-28 · Issue #318 · Needs Patrik approval — do not implement until approved |
| 180. Decide frozen private-agents access | P1 | no | — | Annie connection | Patrik confirmed identity target 2026-12-28 · Issue #318 · Needs Patrik approval — do not implement until approved |
| 181. Approve multipackage D1 linker | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Plan reviewed 2026-12-28 23:56 CET, approval deferred · Issue #319 · Needs Patrik approval — do not implement until approved |
| 182. Approve multipackage D2 cadence | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Plan reviewed 2026-12-28 23:56 CET, approval deferred · Issue #319 · Needs Patrik approval — do not implement until approved |
| 183. Approve multipackage D3 publishing | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Plan reviewed 2026-12-28 23:56 CET, approval deferred · Issue #319 · Needs Patrik approval — do not implement until approved |
| 184. Approve multipackage D4 third-party plugins | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Plan reviewed 2026-12-28 23:56 CET, approval deferred · Issue #319 · Needs Patrik approval — do not implement until approved |
| 185. Approve multipackage workspace plan | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Plan reviewed 2026-12-28 23:56 CET, approval deferred · Issue #319 · Needs Patrik approval — do not implement until approved |
| 186. Approve host update D1 decision | P0 | no | — | `ops/host/`, `.agents/notes/plans/update-and-version-switching.md` | Issue #218 · Plan under review 2026-12-29 00:22 CET · Needs Patrik approval — do not implement until approved |
| 187. Approve host update D2 decision | P0 | no | — | `ops/host/`, `.agents/notes/plans/update-and-version-switching.md` | Issue #218 · Plan under review 2026-12-29 00:22 CET · Needs Patrik approval — do not implement until approved |
| 188. Approve host update D3 decision | P0 | no | — | `ops/host/`, `.agents/notes/plans/update-and-version-switching.md` | Issue #218 · Plan under review 2026-12-29 00:22 CET · Needs Patrik approval — do not implement until approved |
| 189. Approve Project Management app plan | P3 | no | — | `.agents/notes/parity/project-management.md`, `.agents/notes/plans/project-management.md` | 0 checked 175 open, 12 slices · Issue #300 · Needs Patrik approval — do not implement until approved · Deferred 2026-12-28 23:59 CET |
| 190. Approve game-dev D1 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/parity/game.md` | 0 checked 59 open · Issue #302 · Needs Patrik approval — do not implement until approved · Deferred 2026-12-28 23:59 CET |
| 191. Approve game-dev D2 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/parity/game.md` | 0 checked 59 open · Issue #302 · Needs Patrik approval — do not implement until approved · Deferred 2026-12-28 23:59 CET |
| 192. Approve game-dev D3 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/parity/game.md` | 0 checked 59 open · Issue #302 · Needs Patrik approval — do not implement until approved · Deferred 2026-12-28 23:59 CET |
| 193. Approve game-dev D4 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/parity/game.md` | 0 checked 59 open · Issue #302 · Needs Patrik approval — do not implement until approved · Deferred 2026-12-28 23:59 CET |
| 194. Approve game-dev D5 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/parity/game.md` | 0 checked 59 open · Issue #302 · Needs Patrik approval — do not implement until approved · Deferred 2026-12-28 23:59 CET |
| 195. Approve game-dev D6 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/parity/game.md` | 0 checked 59 open · Issue #302 · Needs Patrik approval — do not implement until approved · Deferred 2026-12-28 23:59 CET |
| 196. Approve game-dev D7 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/parity/game.md` | 0 checked 59 open · Issue #302 · Needs Patrik approval — do not implement until approved · Deferred 2026-12-28 23:59 CET |
| 197. Approve game-dev D8 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/parity/game.md` | 0 checked 59 open · Issue #302 · Needs Patrik approval — do not implement until approved · Deferred 2026-12-28 23:59 CET |
| 198. Approve Cordis D1 dependency spike | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Plan reviewed 2026-12-28 23:56 CET, approval deferred · Issue #570 · Needs Patrik approval — do not implement until approved |
| 199. Approve Cordis D2 third-party plugins | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Plan reviewed 2026-12-28 23:56 CET, approval deferred · Issue #570 · Needs Patrik approval — do not implement until approved |
| 200. Approve Cordis D3 enable scope | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Plan reviewed 2026-12-28 23:56 CET, approval deferred · Issue #570 · Needs Patrik approval — do not implement until approved |
| 201. Approve Cordis D4 composition | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Plan reviewed 2026-12-28 23:56 CET, approval deferred · Issue #570 · Needs Patrik approval — do not implement until approved |
| 202. Approve Cordis D5 cadence | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Plan reviewed 2026-12-28 23:56 CET, approval deferred · Issue #570 · Needs Patrik approval — do not implement until approved |
| 203. Provide Apple signing secrets | P3 | no | — | `.github/workflows/release.yml`, `apps/native/` | Release v4121 published · Issue #338 · Needs Patrik approval — do not implement until approved · Unsigned releases fine (Patrik 2026-12-29 00:02 CET), deferred |
| 204. Provide Windows signing secrets | P3 | no | — | `.github/workflows/release.yml`, `apps/native/` | Release v4121 published · Issue #338 · Needs Patrik approval — do not implement until approved · Unsigned releases fine (Patrik 2026-12-29 00:02 CET), deferred |
| 205. Decide dev branch protection future | P1 | no | — | `scripts/branch-protection.ts` | Deferred 2026-12-28 23:55 CET; direct-push dev meanwhile, revisit later · Issue #279 · Needs Patrik approval — do not implement until approved |
| 206. Decide WIP cap number | P1 | no | — | `scripts/dispatch.ts` | Deferred 2026-12-28 23:56 CET; production capped by landing rate meanwhile · Issue #307 · Needs Patrik approval — do not implement until approved |
| 207. Approve deep links plan | P2 | no | — | `.agents/notes/plans/custom-links.md` | Plan under review 2026-12-29 00:01 CET · Issue #508 · Needs Patrik approval — do not implement until approved |
