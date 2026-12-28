---
title: Dockflow PLAN
canonical: .agents/PLAN.md
symlink: PLAN.md
sections: [TODO, BACKLOG, DECISIONS]
self-maintaining: true
rows: 254
updated: 2026-12-28
---

# PLAN — Dockflow

`.agents/PLAN.md` is the canonical work list, symlinked as `PLAN.md` at the repo root. TODO, BACKLOG and DECISIONS are sections in this one file; each section contains only its table. All rules, context and orchestration live in this frontmatter, the first section of the file. Product requirements live in `.agents/PRD.md`; rules and conventions live in `.agents/AGENTS.md`.

**Self-maintaining:** every slice/agent completion, merge, new request, decision and orchestration change updates this file in the same change — row status/counts/branch, section placement, and this frontmatter when rules or orchestration change.

**Orchestration:** Fixes first, nothing new started (Patrik 2026-12-28 17:06–17:09 CET): every planned fix, audit, infra/landing/verification item and completion/repair of already-implemented surfaces gets done, then Patrik tests the client. TODO holds exactly that work; everything else — new implementation, new apps/parity, new features, plans for new things — is BACKLOG and does not start until TODO clears and Patrik has tested the client. DECISIONS holds approval-gated rows only. Client exit criteria: desktop up, health green, sign-in works, panels render signed in, console clean, default layout/Appearance/Preferences/omnibar/sidebar correct. Active: yes only on TODO fix rows with a live branch/agent. Work partitions by files across agents/VMs with a single integrator for merge order; landing batches through `bun run land` speculative by default; done means merged to `dev`, dev green, live client verified panel by panel, PLAN row updated/removed, branch/worktree cleaned, local branches matching GitHub. Efficiency: local `bun run preflight` before push, batch landing, duplicate-CI and auto-rebase churn off (PR #464). Release: `main` promotion with green CI, version = total commit count.

**Answering:** a todo/backlog/decisions answer reads the complete PLAN file and presents the relevant section or sections in full.

**Format:** one row is one task.  Item (number merged in, `1. Name`) | Priority | Active | Branch | Files | Status/counts. Priority is P0 critical/blocking now, P1 high, P2 normal, P3 later/deferred. Active is yes only with live evidence: Branch names an existing branch/worktree carrying the item, or Status/counts links its open PR; otherwise Active is no and Branch is — (gate-enforced, Patrik 2026-12-28 17:05 CET). Row numbers are sequential position 1..N in file order across TODO, BACKLOG and DECISIONS (Patrik 2026-12-28 15:54 CET); every add/remove/move/reorder renumbers in the same change (`bun run plan:renumber`), and the merge-artefacts gate enforces 1..N. Parity counts are checked/open from the checklists.

**Sections:** TODO = fixes, audits, infra, landing, verification, completing/repairing already-implemented surfaces, client fully working. BACKLOG = new implementation, new apps/parity, new features and plans for new things; a new-implementation row carries the explicit marker `New implementation — BACKLOG until TODO fixes clear` in Status/counts, Active: no, and the merge-artefacts gate enforces BACKLOG placement mechanically (Patrik 2026-12-28 17:09 CET). When TODO clears and Patrik has tested the client, BACKLOG rows move into TODO one programme at a time and the marker comes off in the same change. DECISIONS = approval-gated rows only; a decided row moves to TODO or BACKLOG, or leaves the file, in the same change.

**Planning:** planning and research are P1 unless a P0 category above applies. Planning is active TODO work only while the plan is being written; once the plan is written and the remaining step is Patrik's approval, the row carries the explicit marker `Needs Patrik approval — do not implement until approved` in Status/counts, moves to DECISIONS with Active: no (priority preserved), and the merge-artefacts gate enforces that placement mechanically (Patrik 2026-12-28 16:58 CET). Approved direction for new implementation carries the BACKLOG marker above; on approval the approval marker comes off and the row moves to BACKLOG (or TODO if it is a fix) in the same change.

**Issues:** every open row has a GitHub issue labelled `backlog` + `section/*` + `priority/*`, linked in Status/counts.

**Updates:** every slice/agent completion, merge, new request and decision updates the owning PLAN row in the same change. The merge driver (`scripts/todo-merge-driver.ts`, `.gitattributes`) merges rows by item and renumbers 1..N, and the merge-artefacts gate enforces section placement and sequential numbers.

**Counts (2026-12-28):** 254 open rows = 88 TODO + 113 BACKLOG + 53 DECISIONS. One row is one task (Patrik 2026-12-28 21:21 CET): no umbrella rows, no programme rows, no consolidated rows — a row names one deliverable one agent can finish and verify; anything bigger explodes into its constituent tasks in the same change. Item titles are one short task name (gate: at most 72 characters, no semicolon list); detail lives in Status/counts.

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
| 10. Re-verify client latency against perf budget | P0 | no | — | https://desktop.taildbbf82.ts.net:8443, `ops/host/` | Latency budgets 50/50/100ms · Issue #336 |
| 11. Observe client load under normal use | P0 | no | — | https://desktop.taildbbf82.ts.net:8443, `ops/host/` | No laggy client under load · Issue #336 |
| 12. Delete measured test accounts | P0 | no | — | https://desktop.taildbbf82.ts.net:8443, `ops/host/` | 41 test accounts dry-run measured, 2 real preserved · Issue #598 |
| 13. Hand client to Patrik for testing | P0 | no | — | https://desktop.taildbbf82.ts.net:8443, `ops/host/` | Exit gate: rows above green, then Patrik tests; no new implementation before · Issue #598 |
| 14. Close superseded constituent PRs | P0 | yes | `agent/fix-superseded-close-auto` | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | Superseded constituents of merged batches #644/#645/#649 closed, not re-landed · Issue #307 |
| 15. Clean merged branches and worktrees | P0 | yes | `agent/fix-merged-branch-cleanup-2118` | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | Local branches match GitHub after cleanup · Issue #279 |
| 16. Land PR #638 strict-plus adoption | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #638 armed, merge to dev, dev green, branch cleaned · Issue #455 |
| 17. Land PR #633 UX bulk misc shell panels | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #633 armed, merge to dev, dev green, branch cleaned · Issue #206 |
| 18. Land PR #634 UX bulk image video forms | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #634 armed, merge to dev, dev green, branch cleaned · Issue #206 |
| 19. Land PR #637 UX bulk GitHub forms | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #637 armed, merge to dev, dev green, branch cleaned · Issue #206 |
| 20. Land PR #619 console dump fixes | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #619 armed, merge to dev, dev green, branch cleaned · Issue #598 |
| 21. Land PR #617 titlebar fake buttons removal | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #617 armed, merge to dev, dev green, branch cleaned · Issue #314 |
| 22. Land PR #608 tabs omnibar shared tokens | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #608 armed, merge to dev, dev green, branch cleaned · Issue #314 |
| 23. Land PR #611 positive tests rule | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #611 armed, merge to dev, dev green, branch cleaned · Issue #310 |
| 24. Land PR #609 WysiwygEditor god-file split | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #609 armed, merge to dev, dev green, branch cleaned · Issue #278 |
| 25. Land PR #610 Tauri edge resize styling | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #610 armed, merge to dev, dev green, branch cleaned · Issue #258 |
| 26. Land PR #614 chat to agent rename | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #614 armed, merge to dev, dev green, branch cleaned · Issue #274 |
| 27. Land PR #593 speculative batch landing | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #593 armed, merge to dev, dev green, branch cleaned · Issue #307 |
| 28. Land PR #594 parallel admission control | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #594 armed, merge to dev, dev green, branch cleaned · Issue #307 |
| 29. Land PR #595 preflight lever | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #595 armed, merge to dev, dev green, branch cleaned · Issue #307 |
| 30. Land PR #597 landing lever B | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #597 armed, merge to dev, dev green, branch cleaned · Issue #307 |
| 31. Land PR #600 freeze encoding | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #600 armed, merge to dev, dev green, branch cleaned · Issue #307 |
| 32. Land PR #601 sharded typecheck lever C | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #601 armed, merge to dev, dev green, branch cleaned · Issue #307 |
| 33. Land PR #653 PR stacks mechanism | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #653 armed, merge to dev, dev green, branch cleaned · Issue #307 |
| 34. Land PR #487 PLAN single-task rows | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #487 armed, merge to dev, dev green, branch cleaned · Issue #307 |
| 35. Land PR #599 UX wave 15 image collaboration forms | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #599 open, merge to dev, dev green, branch cleaned · Issue #206 |
| 36. Land PR #607 UX wave 16 repository settings forms | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #607 open, merge to dev, dev green, branch cleaned · Issue #206 |
| 37. Land PR #618 UX wave 18 music playlist forms | P0 | yes | — | open PRs into `dev`, `scripts/land-all.ts`, `scripts/branch-hygiene*.ts` | PR #618 open, merge to dev, dev green, branch cleaned · Issue #206 |
| 38. Close UX checklist section: production-grade bar | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 8 open boxes, screenshot evidence per flip · Issue #206 |
| 39. Close UX checklist section: first run onboarding | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 40. Close UX checklist section: information architecture discoverability | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 6 open boxes, screenshot evidence per flip · Issue #206 |
| 41. Close UX checklist section: empty loading error states | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 10 open boxes, screenshot evidence per flip · Issue #206 |
| 42. Close UX checklist section: microcopy voice | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 9 open boxes, screenshot evidence per flip · Issue #206 |
| 43. Close UX checklist section: typography | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 44. Close UX checklist section: spacing layout consistency | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 8 open boxes, screenshot evidence per flip · Issue #206 |
| 45. Close UX checklist section: colour contrast theming | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 7 open boxes, screenshot evidence per flip · Issue #206 |
| 46. Close UX checklist section: focus keyboard accessibility | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 7 open boxes, screenshot evidence per flip · Issue #206 |
| 47. Close UX checklist section: motion micro-interactions | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 5 open boxes, screenshot evidence per flip · Issue #206 |
| 48. Close UX checklist section: performance perception | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 7 open boxes, screenshot evidence per flip · Issue #206 |
| 49. Close UX checklist section: responsive window behaviour | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 6 open boxes, screenshot evidence per flip · Issue #206 |
| 50. Close UX checklist section: data-loss prevention undo trust | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 9 open boxes, screenshot evidence per flip · Issue #206 |
| 51. Close UX checklist section: notifications feedback | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 3 open boxes, screenshot evidence per flip · Issue #206 |
| 52. Close UX checklist section: delight craft details | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 53. Close UX checklist section: settings UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 6 open boxes, screenshot evidence per flip · Issue #206 |
| 54. Close UX checklist section: help docs in-app | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 3 open boxes, screenshot evidence per flip · Issue #206 |
| 55. Close UX checklist section: auth account UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 6 open boxes, screenshot evidence per flip · Issue #206 |
| 56. Close UX checklist section: forms input craft | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 57. Close UX checklist section: i18n localisation polish | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 6 open boxes, screenshot evidence per flip · Issue #206 |
| 58. Close UX checklist section: shell panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 59. Close UX checklist section: Files panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 60. Close UX checklist section: Code editor panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 61. Close UX checklist section: Source Control panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 62. Close UX checklist section: GitHub panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 3 open boxes, screenshot evidence per flip · Issue #206 |
| 63. Close UX checklist section: Terminal panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 3 open boxes, screenshot evidence per flip · Issue #206 |
| 64. Close UX checklist section: Database panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 65. Close UX checklist section: Diagram panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 3 open boxes, screenshot evidence per flip · Issue #206 |
| 66. Close UX checklist section: Agent panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 5 open boxes, screenshot evidence per flip · Issue #206 |
| 67. Close UX checklist section: Browser panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 68. Close UX checklist section: Keychain panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 69. Close UX checklist section: Document panel UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 70. Close UX checklist section: settings profiles themes UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 1 open boxes, screenshot evidence per flip · Issue #206 |
| 71. Close UX checklist section: trust privacy safety UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 4 open boxes, screenshot evidence per flip · Issue #206 |
| 72. Close UX checklist section: release update UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 3 open boxes, screenshot evidence per flip · Issue #206 |
| 73. Close UX checklist section: measurement verification UX | P0 | no | — | `.agents/notes/UX-IMPROVEMENTS.md` | 6 open boxes, screenshot evidence per flip · Issue #206 |
| 74. Drive silent-disabled submits to zero | P0 | no | — | `.agents/notes/STYLING-ENGINE.md`, `ratchets-baseline.yaml` | Bulk 65 + waves 37 in landing rows; measured remainder after landing · Issue #206 |
| 75. Shrink silent-disabled ratchet baseline | P0 | no | — | `.agents/notes/STYLING-ENGINE.md`, `ratchets-baseline.yaml` | Baseline 102 shrinks to measured remainder, never raised · Issue #206 |
| 76. Close styling token foundations remainder | P0 | no | — | `.agents/notes/STYLING-ENGINE.md`, `ratchets-baseline.yaml` | 1 open box · Issue #258 |
| 77. Close styling layout geometry remainder | P0 | no | — | `.agents/notes/STYLING-ENGINE.md`, `ratchets-baseline.yaml` | 1 open box, geometry assertions per profile · Issue #258 |
| 78. Close styling verification remainder | P0 | no | — | `.agents/notes/STYLING-ENGINE.md`, `ratchets-baseline.yaml` | 1 open box, CSS defaults from registry · Issue #258 |
| 79. Run full verify on quiet tree | P0 | no | — | `scripts/verify.ts` | Verify/Typecheck/Lint/Format/Dead code green on dev · Issue #310 |
| 80. Shrink maxFileLines ratchet baseline | P0 | no | — | `ratchets-baseline.yaml` | 1137 from WysiwygEditor; shrink after PR #609 lands · Issue #278 |
| 81. Shrink filesOver800 ratchet baseline | P0 | no | — | `ratchets-baseline.yaml` | 1 file over 800; shrink after PR #609 lands · Issue #278 |
| 82. Shrink theme-drift baseline | P0 | no | — | `ratchets-baseline.yaml` | Theme-drift shrinks only · Issue #278 |
| 83. Shrink contrast pin baseline | P0 | no | — | `ratchets-baseline.yaml` | Contrast pins shrink only · Issue #278 |
| 84. Shrink knip dead-code baseline | P0 | no | — | `ratchets-baseline.yaml` | Knip items shrink only · Issue #278 |
| 85. Wire type-aware lint into CI | P0 | no | — | `biome.type-aware.json`, `.github/workflows/ci.yml` | Gate exists locally; CI wiring remains · Issue #310 |
| 86. Enrol passkey on desktop | P0 | no | — | Better Auth passkey, `src/server/resolve-passkey-config.ts` | Ceremony on desktop origin outstanding · Issue #255 |
| 87. Verify passkey sign-in on desktop | P0 | no | — | Better Auth passkey, `src/server/resolve-passkey-config.ts` | Verify ceremony after enrolment · Issue #255 |
| 88. Audit gates for hardcoded semantic string tests | P0 | no | — | `.agents/AGENTS.md`, `scripts/ratchets.ts`, `tests/unit/` | Mechanism where mechanical, judgement where semantic (Patrik 2026-12-28); source-snippet and exact-value pins removed or rewritten property-based, silent-disabled and raw-number counts ratcheted general, remaining pin-style tests judged in review · Issue #577 |

## BACKLOG

| Item | Priority | Active | Branch | Files | Status/counts |
|---|---|---|---|---|---|
| 89. DB checklist: schema design principles | P1 | no | — | `.agents/notes/parity/database.md` | 25 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 90. DB checklist: multi-tenancy isolation | P1 | no | — | `.agents/notes/parity/database.md` | 7 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 91. DB checklist: JSONB versus normalized | P1 | no | — | `.agents/notes/parity/database.md` | 6 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 92. DB checklist: event sourcing versus CRUD | P1 | no | — | `.agents/notes/parity/database.md` | 3 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 93. DB checklist: indexing | P1 | no | — | `.agents/notes/parity/database.md` | 7 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 94. DB checklist: partitioning | P1 | no | — | `.agents/notes/parity/database.md` | 2 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 95. DB checklist: soft delete | P1 | no | — | `.agents/notes/parity/database.md` | 5 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 96. DB checklist: UUID versus serial | P1 | no | — | `.agents/notes/parity/database.md` | 4 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 97. DB checklist: timestamps | P1 | no | — | `.agents/notes/parity/database.md` | 5 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 98. DB checklist: constraints | P1 | no | — | `.agents/notes/parity/database.md` | 8 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 99. DB checklist: connection pooling | P1 | no | — | `.agents/notes/parity/database.md` | 4 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 100. DB checklist: caching | P1 | no | — | `.agents/notes/parity/database.md` | 3 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 101. DB checklist: scaling | P1 | no | — | `.agents/notes/parity/database.md` | 3 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 102. DB checklist: DB testing | P1 | no | — | `.agents/notes/parity/database.md` | 7 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 103. DB checklist: observability | P1 | no | — | `.agents/notes/parity/database.md` | 4 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 104. DB checklist: realtime collaboration MCP API | P1 | no | — | `.agents/notes/parity/database.md` | 9 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 105. DB checklist: concrete schema sketch tables | P1 | no | — | `.agents/notes/parity/database.md` | 12 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 106. DB production migrations generate migrate | P1 | no | — | `.agents/notes/plans/database-design.md` | Expand-contract · Issue #337 · New implementation — BACKLOG until TODO fixes clear |
| 107. DB WAL PITR backup restore | P1 | no | — | `.agents/notes/plans/database-design.md` | Issue #337 · New implementation — BACKLOG until TODO fixes clear |
| 108. Production serving setup | P1 | no | — | `ops/ensure-stack.sh` | Backup/restore merged PR #446 · Issue #341 · New implementation — BACKLOG until TODO fixes clear |
| 109. Layout edit: sidebar always editable | P1 | no | — | `.agents/notes/plans/layout-edit-everything.md` | Issue #225 · New implementation — BACKLOG until TODO fixes clear |
| 110. Layout edit: draggable tab bar inspector | P1 | no | — | `.agents/notes/plans/layout-edit-everything.md` | Issue #225 · New implementation — BACKLOG until TODO fixes clear |
| 111. Layout edit: generated settings forms | P1 | no | — | `.agents/notes/plans/layout-edit-everything.md` | Shell edit mode on dev · Issue #225 · New implementation — BACKLOG until TODO fixes clear |
| 112. Layout edit: drag everything | P1 | no | — | `.agents/notes/plans/layout-edit-everything.md` | Chevrons placeable · Issue #225 · New implementation — BACKLOG until TODO fixes clear |
| 113. Remote slice 6 update check | P1 | no | — | `.agents/notes/plans/remote-tailscale.md`, `src/panels/RemotePanel.tsx` | Slices 1-5 merged; dry-run only · Issue #212 · New implementation — BACKLOG until TODO fixes clear |
| 114. Remote live login serve verification | P1 | no | — | `src/panels/RemotePanel.tsx` | Needs Patrik auth · Issue #212 · New implementation — BACKLOG until TODO fixes clear |
| 115. Desktop tiling slice 13 | P1 | no | — | `.agents/notes/plans/desktop-tiling.md` | Slices 1-12 merged · Issue #213 · New implementation — BACKLOG until TODO fixes clear |
| 116. Anyone per-user workspace data | P1 | no | — | `.agents/notes/ANYONE-AUDIT.md` | Audit done · Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 117. Anyone per-user SSH access | P1 | no | — | `.agents/notes/ANYONE-AUDIT.md` | Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 118. Anyone admin roles | P1 | no | — | `.agents/notes/ANYONE-AUDIT.md` | Not first-user-owner · Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 119. Anyone invite flow | P1 | no | — | `.agents/notes/ANYONE-AUDIT.md` | Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 120. Anyone ownership transfer | P1 | no | — | `.agents/notes/ANYONE-AUDIT.md` | Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 121. Anyone parameterised ops origin | P1 | no | — | `.agents/notes/ANYONE-AUDIT.md` | Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 122. Anyone locale region timezone | P1 | no | — | `.agents/notes/ANYONE-AUDIT.md` | Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 123. Declarative layout renderer | P1 | no | — | `.agents/notes/plans/declarative-layout.md`, `src/lib/declarative-layout/` | Schema slice 1 done · Issue #277 · New implementation — BACKLOG until TODO fixes clear |
| 124. Declarative layout whole-shell tree | P1 | no | — | `src/lib/declarative-layout/` | Issue #277 · New implementation — BACKLOG until TODO fixes clear |
| 125. Declarative layout profiles as trees | P1 | no | — | `src/lib/declarative-layout/` | Issue #277 · New implementation — BACKLOG until TODO fixes clear |
| 126. Declarative layout edit mode | P1 | no | — | `src/lib/declarative-layout/` | Panels as elements · Issue #277 · New implementation — BACKLOG until TODO fixes clear |
| 127. DB slice 2 schema_version jsonb | P1 | no | — | `.agents/notes/plans/database-design.md` | Not on dev, audited 2026-12-28 · Issue #295 · New implementation — BACKLOG until TODO fixes clear |
| 128. DB slice 3 outbox relay loop | P1 | no | — | `src/db/audit-schema.ts`, `src/server/audit-outbox.ts` | Foundation merged PR #589 · Issue #296 · New implementation — BACKLOG until TODO fixes clear |
| 129. DB slice 3 wire security writes | P1 | no | — | `src/server/audit-outbox.ts` | Issue #296 · New implementation — BACKLOG until TODO fixes clear |
| 130. DB slice 4 chat conversation seq | P1 | no | — | `.agents/notes/plans/database-design.md` | Read cursors, keyset pagination · Issue #297 · New implementation — BACKLOG until TODO fixes clear |
| 131. DB slice 6 nodes writer switch-over | P1 | no | — | `src/db/nodes-schema.ts` | Foundation merged PR #504 · Issue #298 · New implementation — BACKLOG until TODO fixes clear |
| 132. DB slice 6 backfill existing doc types | P1 | no | — | `src/db/nodes-schema.ts` | Issue #298 · New implementation — BACKLOG until TODO fixes clear |
| 133. DB slice 7 search projection | P1 | no | — | `.agents/notes/plans/database-design.md` | search_chunks tsvector GIN pg_trgm · Issue #299 · New implementation — BACKLOG until TODO fixes clear |
| 134. DB slice 5 workspace_id backfill | P1 | no | — | `src/db/workspace-schema.ts`, `src/server/workspace-rls.ts` | Foundation merged PR #589 · Issue #322 · New implementation — BACKLOG until TODO fixes clear |
| 135. DB slice 5 cross-tenant tests | P1 | no | — | `src/server/workspace-rls.ts` | Issue #322 · New implementation — BACKLOG until TODO fixes clear |
| 136. DB blobs upload wiring | P1 | no | — | `src/db/blob-schema.ts`, `src/server/blob-store.ts` | Foundation merged PR #589 · Issue #323 · New implementation — BACKLOG until TODO fixes clear |
| 137. DB blobs register media bytes | P1 | no | — | `src/server/blob-store.ts` | Music video bytes · Issue #323 · New implementation — BACKLOG until TODO fixes clear |
| 138. DB blobs GC job | P1 | no | — | `src/server/blob-store.ts` | Issue #323 · New implementation — BACKLOG until TODO fixes clear |
| 139. DB idempotency MCP API wiring | P1 | no | — | `src/db/idempotency-schema.ts`, `src/server/idempotency.ts` | Foundation merged PR #589 · Issue #323 · New implementation — BACKLOG until TODO fixes clear |
| 140. DB idempotency expiry sweep | P1 | no | — | `src/server/idempotency.ts` | Issue #323 · New implementation — BACKLOG until TODO fixes clear |
| 141. VS Code format icons import export | P1 | no | — | `.agents/notes/plans/vscode-format-extended.md` | Approved 2026-12-28 · Issue #324 · New implementation — BACKLOG until TODO fixes clear |
| 142. VS Code format settings import export | P1 | no | — | `.agents/notes/plans/vscode-format-extended.md` | Issue #324 · New implementation — BACKLOG until TODO fixes clear |
| 143. VS Code format keybindings import export | P1 | no | — | `.agents/notes/plans/vscode-format-extended.md` | Issue #324 · New implementation — BACKLOG until TODO fixes clear |
| 144. VS Code format profiles import export | P1 | no | — | `.agents/notes/plans/vscode-format-extended.md` | .code-profile lossless · Issue #324 · New implementation — BACKLOG until TODO fixes clear |
| 145. Bundle Codicons dependency | P1 | no | — | `.agents/notes/parity/vscode.md` | Approved 2026-12-28 · Issue #325 · New implementation — BACKLOG until TODO fixes clear |
| 146. Bundle Seti file icons dependency | P1 | no | — | `.agents/notes/parity/vscode.md` | Approved 2026-12-28 · Issue #325 · New implementation — BACKLOG until TODO fixes clear |
| 147. Adopt planegcs CAD solver | P1 | no | — | `.agents/notes/parity/fusion360.md` | Replace custom LM · Issue #326 · New implementation — BACKLOG until TODO fixes clear |
| 148. Install fast-check | P1 | no | — | `.agents/notes/plans/autonomy.md` | Approved 2026-12-28 · Issue #327 · New implementation — BACKLOG until TODO fixes clear |
| 149. Install Stryker mutation testing | P1 | no | — | `.agents/notes/plans/autonomy.md` | Later per Patrik · Issue #327 · New implementation — BACKLOG until TODO fixes clear |
| 150. Image PSB decoder | P1 | no | — | `src/server/image-decoders.ts` | HEIC JXL EXR RAW slices exist · Issue #329 · New implementation — BACKLOG until TODO fixes clear |
| 151. Image HDR fidelity | P1 | no | — | `src/server/image-decoders.ts` | Issue #329 · New implementation — BACKLOG until TODO fixes clear |
| 152. Image AI provider wiring | P1 | no | — | `src/server/image-import.ts` | BYO key plus local · Issue #329 · New implementation — BACKLOG until TODO fixes clear |
| 153. Provision image decoder tools on desktop | P1 | no | — | `src/server/image-formats.ts` | Issue #329 · New implementation — BACKLOG until TODO fixes clear |
| 154. Provision dwg2dxf binary | P1 | no | — | `src/server/dwg-convert.ts` | Import wired, fail-closed missing binary · Issue #330 · New implementation — BACKLOG until TODO fixes clear |
| 155. Verify DWG import with real file | P1 | no | — | `src/server/dwg-convert.ts` | Issue #330 · New implementation — BACKLOG until TODO fixes clear |
| 156. CAD proprietary format status notes | P1 | no | — | `.agents/notes/parity/fusion360.md`, `.agents/notes/plans/cad-import.md` | Open formats real decoders on dev · Issue #331 · New implementation — BACKLOG until TODO fixes clear |
| 157. Licensed colour books import only | P1 | no | — | `.agents/notes/parity/illustrator.md` | Pantone never bundled · Issue #330 · New implementation — BACKLOG until TODO fixes clear |
| 158. DB UUIDv7 for new user-visible tables | P1 | no | — | `scripts/db-audit.ts`, `src/db/` | 33 serial PKs ratchet in db-audit, serial PKs remain in schemas, migrate existing only when touched · Issue #305 · New implementation — BACKLOG until TODO fixes clear |
| 159. Custom links slice 1 link core web | P1 | no | — | `.agents/notes/plans/custom-links.md`, `src/lib/palette/settings-tab-request.ts` | Plan written 2026-12-28, setup pick-a-look deep-links to Settings Profiles and themes, parse and build link core plus executor sheet and registry gate remain · Issue #507 · New implementation — BACKLOG until TODO fixes clear |
| 160. Custom links slice 2 copy-link affordances | P1 | no | — | `.agents/notes/plans/custom-links.md` | Context menu, palette secondary action, settings tab and field copy-link · Issue #507 · New implementation — BACKLOG until TODO fixes clear |
| 161. Custom links slice 3 native scheme registration | P1 | no | — | `.agents/notes/plans/custom-links.md`, `apps/native/` | Native scheme pending D1 decision, single-instance focus and link queue · Issue #507 · New implementation — BACKLOG until TODO fixes clear |
| 162. Custom links slice 4 signed share links | P1 | no | — | `.agents/notes/plans/custom-links.md` | Signed share links after anyone roles and invite, expiry and revoke, pending D3 decision · Issue #507 · New implementation — BACKLOG until TODO fixes clear |
| 163. Repository PATs parity | P3 | no | — | `.agents/notes/parity/github.md` | No GitHub API · Issue #304 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 164. Repository sessions parity | P3 | no | — | `.agents/notes/parity/github.md` | No GitHub API · Issue #304 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 165. Repository pin unpin parity | P3 | no | — | `.agents/notes/parity/github.md` | No GitHub API · Issue #304 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 166. Repository social preview upload parity | P3 | no | — | `.agents/notes/parity/github.md` | No GitHub API · Issue #304 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 167. Repository convert to discussion parity | P3 | no | — | `.agents/notes/parity/github.md` | No GitHub API · Issue #304 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 168. Sheet Sort Filter parity | P2 | no | — | `.agents/notes/parity/sheet.md` | 240 checked 625 open · Issue #280 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 169. Sheet Data Tools parity | P2 | no | — | `.agents/notes/parity/sheet.md` | Issue #280 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 170. Sheet Charts parity | P2 | no | — | `.agents/notes/parity/sheet.md` | Largest backlog · Issue #280 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 171. Sheet remaining checklist sections | P2 | no | — | `.agents/notes/parity/sheet.md` | Issue #280 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 172. Slide Paragraph parity | P2 | no | — | `.agents/notes/parity/slide.md` | 268 checked 329 open · Issue #281 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 173. Slide remaining checklist sections | P2 | no | — | `.agents/notes/parity/slide.md` | Issue #281 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 174. Document Mailings parity | P2 | no | — | `.agents/notes/parity/document.md` | 561 checked 241 open · Issue #284 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 175. Document Review parity | P2 | no | — | `.agents/notes/parity/document.md` | Issue #284 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 176. Document remaining checklist sections | P2 | no | — | `.agents/notes/parity/document.md` | Issue #284 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 177. VS Code long-tail keys parity | P2 | no | — | `.agents/notes/parity/vscode.md` | 433 checked 255 open · Issue #285 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 178. VS Code debug parity | P2 | no | — | `.agents/notes/parity/vscode.md` | Issue #285 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 179. VS Code testing parity | P2 | no | — | `.agents/notes/parity/vscode.md` | Issue #285 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 180. VS Code extensions parity | P2 | no | — | `.agents/notes/parity/vscode.md` | Issue #285 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 181. VS Code Light Modern visual suite | P2 | no | — | `.agents/notes/parity/vscode.md` | Issue #285 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 182. Vector transforms envelopes parity | P2 | no | — | `.agents/notes/parity/illustrator.md` | 492 checked 228 open · Issue #286 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 183. Vector file formats parity | P2 | no | — | `.agents/notes/parity/illustrator.md` | Issue #286 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 184. Vector customisation parity | P2 | no | — | `.agents/notes/parity/illustrator.md` | Issue #286 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 185. CAD sketch remainder parity | P2 | no | — | `.agents/notes/parity/fusion360.md` | 628 checked 123 open · Issue #287 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 186. CAD solid modelling parity | P2 | no | — | `.agents/notes/parity/fusion360.md` | Issue #287 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 187. Music library residency parity | P2 | no | — | `.agents/notes/parity/music.md` | 364 checked 128 open · Issue #288 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 188. Music catalogue acquisition parity | P2 | no | — | `.agents/notes/parity/music.md` | Issue #288 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 189. Music shell playback persistence | P2 | no | — | `.agents/notes/parity/music.md` | Survives panel close · Issue #288 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 190. PCB custom design rules parity | P2 | no | — | `.agents/notes/parity/kicad.md` | 457 checked 76 open · Issue #290 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 191. PCB placement routing parity | P2 | no | — | `.agents/notes/parity/kicad.md` | Issue #290 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 192. Image canvas surfaces parity | P3 | no | — | `.agents/notes/parity/photoshop.md` | 1 checked 749 open compound · Issue #282 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 193. Image co-edit parity | P3 | no | — | `.agents/notes/parity/photoshop.md` | Issue #282 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 194. Image compound clauses flip | P3 | no | — | `.agents/notes/parity/photoshop.md` | Issue #282 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 195. 3D curve volume nodes parity | P3 | no | — | `.agents/notes/parity/blender.md` | 1 checked 732 open compound · Issue #283 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 196. 3D simulation repeat zones parity | P3 | no | — | `.agents/notes/parity/blender.md` | Issue #283 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 197. 3D image scopes parity | P3 | no | — | `.agents/notes/parity/blender.md` | Issue #283 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 198. Video privacy safety parity | P3 | no | — | `.agents/notes/parity/video.md` | 383 checked 93 open · Issue #289 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 199. Video OpenSubtitles key wiring | P3 | no | — | `.agents/notes/parity/video.md` | Key is DECISIONS · Issue #289 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 200. Verify museic background lock swipe | P2 | no | — | `~/workspace/projects/museic` | Installed v0.1.0 · Issue #253 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |
| 201. Renew museic free-team signing | P2 | no | — | `~/workspace/projects/museic` | Signing expiry renewal · Issue #253 · Frozen 2026-12-28: no app parity until TODO fixes clear and Patrik tests the client |

## DECISIONS

| Item | Priority | Active | Branch | Files | Status/counts |
|---|---|---|---|---|---|
| 202. Provide Google OAuth client in .env | P1 | no | — | Dockflow `.env` | Keys never in chat · Issue #315 · Needs Patrik approval — do not implement until approved |
| 203. Provide AI provider key in .env | P1 | no | — | Dockflow `.env` | Keys never in chat · Issue #315 · Needs Patrik approval — do not implement until approved |
| 204. Provide DOCKFLOW_MCP_TOKEN in .env | P1 | no | — | Dockflow `.env` | Keys never in chat · Issue #315 · Needs Patrik approval — do not implement until approved |
| 205. Provide OPENSUBTITLES_API_KEY in .env | P1 | no | — | Dockflow `.env` | Keys never in chat · Issue #315 · Needs Patrik approval — do not implement until approved |
| 206. Approve Apple sign-in developer account | P1 | no | — | Dockflow `.env` | Keys never in chat · Issue #315 · Needs Patrik approval — do not implement until approved |
| 207. Approve verified HTTPS domain for Apple | P1 | no | — | Dockflow `.env` | Keys never in chat · Issue #315 · Needs Patrik approval — do not implement until approved |
| 208. Decide Annie coordination role | P1 | no | — | Annie connection | Patrik confirmed identity target 2026-12-28 · Issue #318 · Needs Patrik approval — do not implement until approved |
| 209. Decide Annie merge publish delete gates | P1 | no | — | Annie connection | Patrik confirmed identity target 2026-12-28 · Issue #318 · Needs Patrik approval — do not implement until approved |
| 210. Decide Annie standards exact meaning | P1 | no | — | Annie connection | Patrik confirmed identity target 2026-12-28 · Issue #318 · Needs Patrik approval — do not implement until approved |
| 211. Decide life school context import | P1 | no | — | Annie connection | Patrik confirmed identity target 2026-12-28 · Issue #318 · Needs Patrik approval — do not implement until approved |
| 212. Decide frozen private-agents access | P1 | no | — | Annie connection | Patrik confirmed identity target 2026-12-28 · Issue #318 · Needs Patrik approval — do not implement until approved |
| 213. Approve multipackage D1 linker | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Plan only · Issue #319 · Needs Patrik approval — do not implement until approved |
| 214. Approve multipackage D2 cadence | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Plan only · Issue #319 · Needs Patrik approval — do not implement until approved |
| 215. Approve multipackage D3 publishing | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Plan only · Issue #319 · Needs Patrik approval — do not implement until approved |
| 216. Approve multipackage D4 third-party plugins | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Plan only · Issue #319 · Needs Patrik approval — do not implement until approved |
| 217. Approve multipackage workspace plan | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Plan only · Issue #319 · Needs Patrik approval — do not implement until approved |
| 218. Decide MIDI tracker TAK scope | P1 | no | — | `.agents/notes/parity/music.md` | Keys in .env never chat · Issue #332 · Needs Patrik approval — do not implement until approved |
| 219. Provide Chromaprint AcoustID key | P1 | no | — | `.agents/notes/parity/music.md` | Keys in .env never chat · Issue #332 · Needs Patrik approval — do not implement until approved |
| 220. Provide scrobble service keys | P1 | no | — | `.agents/notes/parity/music.md` | Keys in .env never chat · Issue #332 · Needs Patrik approval — do not implement until approved |
| 221. Approve companion browser extension | P1 | no | — | `.agents/notes/plans/browser-keychain-trust-boundary.md` | Issue #333 · Needs Patrik approval — do not implement until approved |
| 222. Approve GitHub D1 OAuth app | P0 | no | — | `.agents/notes/plans/github-without-gh-cli.md` | Plan written 2026-12-28 · Issue #509 · Needs Patrik approval — do not implement until approved |
| 223. Approve GitHub D2 token source | P0 | no | — | `.agents/notes/plans/github-without-gh-cli.md` | Plan written 2026-12-28 · Issue #509 · Needs Patrik approval — do not implement until approved |
| 224. Approve GitHub D3 CI release route | P0 | no | — | `.agents/notes/plans/github-without-gh-cli.md` | Plan written 2026-12-28 · Issue #509 · Needs Patrik approval — do not implement until approved |
| 225. Approve host update D1 decision | P0 | no | — | `ops/host/`, `.agents/notes/plans/update-and-version-switching.md` | Issue #218 · Needs Patrik approval — do not implement until approved |
| 226. Approve host update D2 decision | P0 | no | — | `ops/host/`, `.agents/notes/plans/update-and-version-switching.md` | Issue #218 · Needs Patrik approval — do not implement until approved |
| 227. Approve host update D3 decision | P0 | no | — | `ops/host/`, `.agents/notes/plans/update-and-version-switching.md` | Issue #218 · Needs Patrik approval — do not implement until approved |
| 228. Approve Project Management app plan | P0 | no | — | `.agents/notes/parity/project-management.md`, `.agents/notes/plans/project-management.md` | 0 checked 175 open, 12 slices · Issue #300 · Needs Patrik approval — do not implement until approved |
| 229. Approve game-dev D1 decision | P0 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/parity/game.md` | 0 checked 59 open · Issue #302 · Needs Patrik approval — do not implement until approved |
| 230. Approve game-dev D2 decision | P0 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/parity/game.md` | 0 checked 59 open · Issue #302 · Needs Patrik approval — do not implement until approved |
| 231. Approve game-dev D3 decision | P0 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/parity/game.md` | 0 checked 59 open · Issue #302 · Needs Patrik approval — do not implement until approved |
| 232. Approve game-dev D4 decision | P0 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/parity/game.md` | 0 checked 59 open · Issue #302 · Needs Patrik approval — do not implement until approved |
| 233. Approve game-dev D5 decision | P0 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/parity/game.md` | 0 checked 59 open · Issue #302 · Needs Patrik approval — do not implement until approved |
| 234. Approve game-dev D6 decision | P0 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/parity/game.md` | 0 checked 59 open · Issue #302 · Needs Patrik approval — do not implement until approved |
| 235. Approve game-dev D7 decision | P0 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/parity/game.md` | 0 checked 59 open · Issue #302 · Needs Patrik approval — do not implement until approved |
| 236. Approve game-dev D8 decision | P0 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/parity/game.md` | 0 checked 59 open · Issue #302 · Needs Patrik approval — do not implement until approved |
| 237. Approve language pack canonical payload | P0 | no | — | `.agents/notes/plans/language-pack-format.md` | Plan on dev · Issue #301 · Needs Patrik approval — do not implement until approved |
| 238. Approve language pack distribution | P0 | no | — | `.agents/notes/plans/language-pack-format.md` | Plan on dev · Issue #301 · Needs Patrik approval — do not implement until approved |
| 239. Approve language pack RTL approach | P0 | no | — | `.agents/notes/plans/language-pack-format.md` | Plan on dev · Issue #301 · Needs Patrik approval — do not implement until approved |
| 240. Approve language pack ICU approach | P0 | no | — | `.agents/notes/plans/language-pack-format.md` | Plan on dev · Issue #301 · Needs Patrik approval — do not implement until approved |
| 241. Approve Cordis D1 dependency spike | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Plan written 2026-12-28 · Issue #570 · Needs Patrik approval — do not implement until approved |
| 242. Approve Cordis D2 third-party plugins | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Plan written 2026-12-28 · Issue #570 · Needs Patrik approval — do not implement until approved |
| 243. Approve Cordis D3 enable scope | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Plan written 2026-12-28 · Issue #570 · Needs Patrik approval — do not implement until approved |
| 244. Approve Cordis D4 composition | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Plan written 2026-12-28 · Issue #570 · Needs Patrik approval — do not implement until approved |
| 245. Approve Cordis D5 cadence | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Plan written 2026-12-28 · Issue #570 · Needs Patrik approval — do not implement until approved |
| 246. Provide Apple signing secrets | P0 | no | — | `.github/workflows/release.yml`, `apps/native/` | Release v4121 published · Issue #338 · Needs Patrik approval — do not implement until approved |
| 247. Provide Windows signing secrets | P0 | no | — | `.github/workflows/release.yml`, `apps/native/` | Release v4121 published · Issue #338 · Needs Patrik approval — do not implement until approved |
| 248. Provide updater signing secrets | P0 | no | — | `.github/workflows/release.yml`, `apps/native/` | Release v4121 published · Issue #338 · Needs Patrik approval — do not implement until approved |
| 249. Approve desktop client-server pairing | P0 | no | — | `.github/workflows/release.yml`, `apps/native/` | Release v4121 published · Issue #338 · Needs Patrik approval — do not implement until approved |
| 250. Approve release assets all platforms | P0 | no | — | `.github/workflows/release.yml`, `apps/native/` | Release v4121 published · Issue #338 · Needs Patrik approval — do not implement until approved |
| 251. Decide document align shortcut conflict | P0 | no | — | `.agents/notes/parity/document.md` | Decided by Patrik 2026-12-28 14:02 remap align shortcuts for web (Ctrl+L and Ctrl+J browser-reserved) and Word-style Ctrl+L/E/R/J native, shortcut conflict needs Patrik call · Issue #328 · Needs Patrik approval — do not implement until approved |
| 252. Approve custom links D1 native scheme dependency | P0 | no | — | `.agents/notes/plans/custom-links.md` | Plan written 2026-12-28, tauri-plugin-deep-link dependency decision · Issue #507 · Needs Patrik approval — do not implement until approved |
| 253. Approve custom links D2 write-link confirmation | P0 | no | — | `.agents/notes/plans/custom-links.md` | Always confirm write links or allow per-action trusted opt-out, recommendation always confirm · Issue #507 · Needs Patrik approval — do not implement until approved |
| 254. Approve custom links D3 signed share links scope | P0 | no | — | `.agents/notes/plans/custom-links.md` | Signed share links scope and timing versus anyone programme · Issue #507 · Needs Patrik approval — do not implement until approved |
