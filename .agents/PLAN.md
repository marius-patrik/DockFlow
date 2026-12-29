---
title: Dockflow PLAN
canonical: .agents/PLAN.md
symlink: PLAN.md
sections: [TODO, BACKLOG, DECISIONS]
self-maintaining: true
rows: 162
updated: 2026-12-29
---

# PLAN — Dockflow

`.agents/PLAN.md` is the canonical work list, symlinked as `PLAN.md` at the repo root. TODO, BACKLOG and DECISIONS are sections in this one file; each section contains only its table. All rules, context and orchestration live in this frontmatter, the first section of the file. Product requirements live in `.agents/PRD.md`; rules and conventions live in `.agents/AGENTS.md`.

**Self-maintaining:** every slice/agent completion, merge, new request, decision and orchestration change updates this file in the same change — row status/counts/branch, section placement, and this frontmatter when rules or orchestration change.

**Orchestration:** Freeze on new implementation until TODO is zero and the maintainer/first user has tested the client: TODO holds fixes, audits, infra, landing, verification and completion/repair of already-implemented surfaces; new implementation, new apps/parity, new features and plans for new things live in BACKLOG and start one programme at a time after the freeze lifts. DECISIONS holds approval-gated rows only. Current state: full CI green (run 52472979324); the live client serves from the configured serving host over Tailscale, auto-updates to `dev`, and verifies signed-in across all 24 panels with a clean console. Client exit criteria: serving host up, health green, sign-in works, panels render signed in, console clean, default layout/Appearance/Preferences/omnibar/sidebar correct. Active: yes only on TODO fix rows with a live branch/agent. Work partitions by files across agents/VMs with a single integrator for merge order; `dev` integrates by direct-push batches (`bun run land`, speculative by default, our own batcher/integrator), and pull requests serve `dev`→`main` promotion, external contributions and risky schema/auth/dependency/gate changes; external PRs merge only with the maintainer's approval. Done means merged to `dev`, dev green, live client verified panel by panel, PLAN row updated/removed, branch/worktree cleaned, local branches matching GitHub. Local `bun run preflight` runs before push. Release: `main` promotion on demand with green CI, semver parts sum to total commit count (6347 = 3.6340.4), major on main promotion, minor/patch by PR tag, versions only grow. Product rules: form follows function; everything configurable through general mechanisms — one setting/token on every surface, and a setting that changes nothing is a bug; Appearance owns appearance settings, Preferences and Agent are the user-visible names; the host selector lives in the account menu, the location selector and chevron sit in the omnibar in the titlebar after the separator followed by the global toolbar, apps use the global toolbar (their own toolbar appears when the global toolbar is unplaced), and app search inputs have their own preference separate from the omnibar; self-hosting is primary and the server runs anywhere, a hosted instance is future BACKLOG work; AGPL-3.0 now with a dual-licence option later, public repo, unsigned releases are the current route; GitHub sign-in supports all options (own OAuth public client_id, PAT, gh device flow) and Google/Apple sign-in is deferred; Cordis, multipackage, deep links and host update reviews are complete with approval deferred in DECISIONS, recommendations recorded in each plan; Project Management, game-dev, MIDI full parity, the companion browser extension and language packs (runtime-editable locale files, compile-free) are later/BACKLOG work; anyone invites get a rethink with host login as the gate; DB foundations wiring follows TODO zero; parity work is deferred; passkey enrolment is optional BACKLOG. Quality rules: CI requires defect counts at zero and tests assert positive behaviour; size limits warn only and one function per file is enforced; measured numbers are reported as measured; smoke tests run the app in a container in CI and UI changes carry screenshots; fail-closed behaviour with honest not-done reporting, server-authoritative human/agent parity, keyboard-dense interaction, commercial polish, plain PostgreSQL, at most three adjustable icon sizes, every UI value adjustable, canonical source projections; theme and responsive layout are user/design choices in a desktop-style app. Secrets: per-user API keys live in Keychain encrypted per user and `.env` holds server secrets only. Coordinators dispatch subagents, subagents build, and one designated integrator integrates `dev`.

**Answering:** a todo/backlog/decisions answer reads the complete PLAN file and presents the relevant section or sections in full.

**Format:** one row is one task.  Item (number merged in, `1. Name`) | Priority | Active | Branch | Files | Status/counts. Priority is P0 critical/blocking now, P1 high, P2 normal, P3 later/deferred. Active is yes only with live evidence: Branch names an existing branch/worktree carrying the item, or Status/counts links its open PR; otherwise Active is no and Branch is — (gate-enforced). Row numbers are sequential position 1..N in file order across TODO, BACKLOG and DECISIONS; every add/remove/move/reorder renumbers in the same change (`bun run plan:renumber`), and the merge-artefacts gate enforces 1..N. Parity counts are checked/open from the checklists.

**Order:** rows read in execution order within each section: priority band first (P0, then P1, P2, P3), then dependency and efficiency sequence inside the band — unblockers before the work they unblock, design verification before wiring, near-complete slices before fresh starts, programme groups kept together so one agent keeps context and file ownership, largest parity remainders last in their band, and separate tracks (museic) at the end of their band as a parallel lane that never blocks Dockflow. BACKLOG sequence: GitHub sign-in and Keychain keys (auth/secrets foundation), DB design checks, DB wiring in dependency order (workspace, schema_version, outbox, chat seq, nodes, search, blobs, idempotency), migrations/backup/production serving, anyone (on DB workspace + auth), finishing Remote/tiling, declarative layout then layout editing, VS Code format import/export, image/CAD provisioning and enablers, mutation testing; then P2 language packs (payload, ICU, RTL, distribution), collaboration, and parity by closeness to done (PCB, Music, CAD, Vector, Document, VS Code, Slide, Sheet); then P3 quick Repository endpoints, Video, invites/passkey, Image/3D parity, MIDI, extension, hosted instance, dual licence. DECISIONS sequence: host update and Cordis (P0), multipackage and governance (P1; multipackage D4 is Cordis D2, decided once), deep links (P2, write confirmation before native scheme, signed links last pending the invite rethink), deferred sign-in/signing/Project Management/game-dev (P3). A new or moved row inserts at its sequence position, not at the end, and renumbers in the same change.

**Sections:** TODO = fixes, audits, infra, landing, verification, completing/repairing already-implemented surfaces, client fully working. BACKLOG = new implementation, new apps/parity, new features and plans for new things; a new-implementation row carries the explicit marker `New implementation — BACKLOG until TODO fixes clear` in Status/counts, Active: no, and the merge-artefacts gate enforces BACKLOG placement mechanically. When TODO clears and the maintainer/first user has tested the client, BACKLOG rows move into TODO one programme at a time and the marker comes off in the same change. DECISIONS = approval-gated rows only; a decided row moves to TODO or BACKLOG, or leaves the file, in the same change.

**Planning:** planning and research are P1 unless a P0 category above applies. Planning is active TODO work only while the plan is being written; once the plan is written and the remaining step is the maintainer's approval, the row carries the explicit marker `Needs maintainer approval — do not implement until approved` in Status/counts, moves to DECISIONS with Active: no (priority preserved), and the merge-artefacts gate enforces that placement mechanically. Approved direction for new implementation carries the BACKLOG marker above; on approval the approval marker comes off and the row moves to BACKLOG (or TODO if it is a fix) in the same change.

**Issues:** every open row has a GitHub issue labelled `backlog` + `section/*` + `priority/*`, linked in Status/counts.

**Updates:** every slice/agent completion, merge, new request and decision updates the owning PLAN row in the same change. The merge driver (`.dev/scripts/todo-merge-driver.ts`, `.gitattributes`) merges rows by item and renumbers 1..N, and the merge-artefacts gate enforces section placement and sequential numbers.

**Counts:** 162 open rows = 1 TODO + 127 BACKLOG + 34 DECISIONS. One row is one task: no umbrella rows, no programme rows, no consolidated rows — a row names one deliverable one agent can finish and verify; anything bigger explodes into its constituent tasks in the same change. Item titles are one short task name (gate: at most 72 characters, no semicolon list); detail lives in Status/counts.

## TODO

| Item | Priority | Active | Branch | Files | Status/counts |
|---|---|---|---|---|---|
| 1. Close UX checklist section: production-grade bar | P0 | no | — | `.agents/notes/requirements/ux.md` | 1 open box: first-success guided human run (headless timed, script 8/8 criteria met) · Issue #206 |

## BACKLOG

| Item | Priority | Active | Branch | Files | Status/counts |
|---|---|---|---|---|---|
| 2. GitHub sign-in gh device flow option | P0 | no | — | `.agents/notes/plans/github-without-gh-cli.md` | Support all options, current flow kept · Issue #509 · New implementation — BACKLOG until TODO fixes clear |
| 3. GitHub sign-in PAT option | P0 | no | — | `.agents/notes/plans/github-without-gh-cli.md` | Support all options · Issue #509 · New implementation — BACKLOG until TODO fixes clear |
| 4. GitHub sign-in own OAuth app | P0 | no | — | `.agents/notes/plans/github-without-gh-cli.md` | Support all options (own OAuth public client_id, PAT, gh device flow) · Issue #509 · New implementation — BACKLOG until TODO fixes clear |
| 5. AI provider key via Keychain | P1 | no | — | Keychain panel, `packages/server/src/` | Per-user key in Keychain encrypted per user, `.env` server secrets only, keys stay out of chat · Issue #315 · New implementation — BACKLOG until TODO fixes clear |
| 6. OpenSubtitles key via Keychain | P1 | no | — | Keychain panel, `packages/server/src/` | Per-user key in Keychain, `.env` server secrets only, keys stay out of chat · Issue #315 · New implementation — BACKLOG until TODO fixes clear |
| 7. Chromaprint AcoustID key via Keychain | P1 | no | — | `.agents/notes/requirements/music.md`, Keychain panel | Per-user key in Keychain, `.env` server secrets only, keys stay out of chat · Issue #332 · New implementation — BACKLOG until TODO fixes clear |
| 8. Scrobble service keys via Keychain | P1 | no | — | `.agents/notes/requirements/music.md`, Keychain panel | Per-user keys in Keychain, `.env` server secrets only, keys stay out of chat · Issue #332 · New implementation — BACKLOG until TODO fixes clear |
| 9. DB checklist: schema design principles | P1 | no | — | `.agents/notes/requirements/database.md` | 25 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 10. DB checklist: concrete schema sketch tables | P1 | no | — | `.agents/notes/requirements/database.md` | 12 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 11. DB checklist: multi-tenancy isolation | P1 | no | — | `.agents/notes/requirements/database.md` | 7 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 12. DB checklist: constraints | P1 | no | — | `.agents/notes/requirements/database.md` | 8 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 13. DB checklist: JSONB versus normalized | P1 | no | — | `.agents/notes/requirements/database.md` | 6 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 14. DB checklist: indexing | P1 | no | — | `.agents/notes/requirements/database.md` | 7 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 15. DB checklist: timestamps | P1 | no | — | `.agents/notes/requirements/database.md` | 5 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 16. DB checklist: UUID versus serial | P1 | no | — | `.agents/notes/requirements/database.md` | 4 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 17. DB checklist: connection pooling | P1 | no | — | `.agents/notes/requirements/database.md` | 4 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 18. DB checklist: DB testing | P1 | no | — | `.agents/notes/requirements/database.md` | 7 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 19. DB checklist: observability | P1 | no | — | `.agents/notes/requirements/database.md` | 4 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 20. DB checklist: soft delete | P1 | no | — | `.agents/notes/requirements/database.md` | 5 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 21. DB checklist: caching | P1 | no | — | `.agents/notes/requirements/database.md` | 3 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 22. DB checklist: partitioning | P1 | no | — | `.agents/notes/requirements/database.md` | 2 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 23. DB checklist: scaling | P1 | no | — | `.agents/notes/requirements/database.md` | 3 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 24. DB checklist: event sourcing versus CRUD | P1 | no | — | `.agents/notes/requirements/database.md` | 3 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 25. DB checklist: realtime collaboration MCP API | P1 | no | — | `.agents/notes/requirements/database.md` | 9 open boxes · Issue #224 · New implementation — BACKLOG until TODO fixes clear |
| 26. DB slice 5 workspace_id backfill | P1 | no | — | `packages/client/src/db/workspace-schema.ts`, `packages/server/src/workspace-rls.ts` | Foundation on dev (PR #589) · Issue #322 · New implementation — BACKLOG until TODO fixes clear |
| 27. DB slice 5 cross-tenant tests | P1 | no | — | `packages/server/src/workspace-rls.ts` | Issue #322 · New implementation — BACKLOG until TODO fixes clear |
| 28. DB slice 2 schema_version jsonb | P1 | no | — | `.agents/notes/plans/database-design.md` | Schema_version jsonb to land on dev · Issue #295 · New implementation — BACKLOG until TODO fixes clear |
| 29. DB slice 3 wire security writes | P1 | no | — | `packages/server/src/audit-outbox.ts` | Issue #296 · New implementation — BACKLOG until TODO fixes clear |
| 30. DB slice 3 outbox relay loop | P1 | no | — | `packages/client/src/db/audit-schema.ts`, `packages/server/src/audit-outbox.ts` | Foundation on dev (PR #589) · Issue #296 · New implementation — BACKLOG until TODO fixes clear |
| 31. DB slice 4 chat conversation seq | P1 | no | — | `.agents/notes/plans/database-design.md` | Read cursors, keyset pagination · Issue #297 · New implementation — BACKLOG until TODO fixes clear |
| 32. DB slice 6 nodes writer switch-over | P1 | no | — | `packages/client/src/db/nodes-schema.ts` | Foundation on dev (PR #504) · Issue #298 · New implementation — BACKLOG until TODO fixes clear |
| 33. DB slice 6 backfill existing doc types | P1 | no | — | `packages/client/src/db/nodes-schema.ts` | Issue #298 · New implementation — BACKLOG until TODO fixes clear |
| 34. DB slice 7 search projection | P1 | no | — | `.agents/notes/plans/database-design.md` | search_chunks tsvector GIN pg_trgm · Issue #299 · New implementation — BACKLOG until TODO fixes clear |
| 35. DB blobs upload wiring | P1 | no | — | `packages/client/src/db/blob-schema.ts`, `packages/server/src/blob-store.ts` | Foundation on dev (PR #589) · Issue #323 · New implementation — BACKLOG until TODO fixes clear |
| 36. DB blobs register media bytes | P1 | no | — | `packages/server/src/blob-store.ts` | Music video bytes · Issue #323 · New implementation — BACKLOG until TODO fixes clear |
| 37. DB blobs GC job | P1 | no | — | `packages/server/src/blob-store.ts` | Issue #323 · New implementation — BACKLOG until TODO fixes clear |
| 38. DB idempotency MCP API wiring | P1 | no | — | `packages/client/src/db/idempotency-schema.ts`, `packages/server/src/idempotency.ts` | Foundation on dev (PR #589) · Issue #323 · New implementation — BACKLOG until TODO fixes clear |
| 39. DB idempotency expiry sweep | P1 | no | — | `packages/server/src/idempotency.ts` | Issue #323 · New implementation — BACKLOG until TODO fixes clear |
| 40. DB production migrations generate migrate | P1 | no | — | `.agents/notes/plans/database-design.md` | Expand-contract · Issue #337 · New implementation — BACKLOG until TODO fixes clear |
| 41. DB WAL PITR backup restore | P1 | no | — | `.agents/notes/plans/database-design.md` | Issue #337 · New implementation — BACKLOG until TODO fixes clear |
| 42. Production serving setup | P1 | no | — | `.dev/ops/ensure-stack.sh` | Backup/restore on dev (PR #446); production serving remains · Issue #341 · New implementation — BACKLOG until TODO fixes clear |
| 43. Anyone per-user workspace data | P1 | no | — | `.agents/notes/requirements/anyone.md` | Audit on dev · Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 44. Anyone admin roles | P1 | no | — | `.agents/notes/requirements/anyone.md` | Roles assigned explicitly · Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 45. Anyone ownership transfer | P1 | no | — | `.agents/notes/requirements/anyone.md` | Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 46. Anyone per-user SSH access | P1 | no | — | `.agents/notes/requirements/anyone.md` | Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 47. Anyone parameterised ops origin | P1 | no | — | `.agents/notes/requirements/anyone.md` | Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 48. Anyone locale region timezone | P1 | no | — | `.agents/notes/requirements/anyone.md` | Issue #275 · New implementation — BACKLOG until TODO fixes clear |
| 49. Remote slice 6 update check | P1 | no | — | `.agents/notes/plans/remote-tailscale.md`, `packages/client/src/panels/RemotePanel.tsx` | Slices 1–5 on dev; update check runs as dry-run, live apply remains · Issue #212 · New implementation — BACKLOG until TODO fixes clear |
| 50. Remote live login serve verification | P1 | no | — | `packages/client/src/panels/RemotePanel.tsx` | Needs the maintainer auth · Issue #212 · New implementation — BACKLOG until TODO fixes clear |
| 51. Desktop tiling slice 13 | P1 | no | — | `.agents/notes/plans/desktop-tiling.md` | Slices 1–12 on dev · Issue #213 · New implementation — BACKLOG until TODO fixes clear |
| 52. Declarative layout renderer | P1 | no | — | `.agents/notes/plans/declarative-layout.md`, `packages/client/src/lib/declarative-layout/` | Schema slice 1 on dev · Issue #277 · New implementation — BACKLOG until TODO fixes clear |
| 53. Declarative layout whole-shell tree | P1 | no | — | `packages/client/src/lib/declarative-layout/` | Issue #277 · New implementation — BACKLOG until TODO fixes clear |
| 54. Declarative layout profiles as trees | P1 | no | — | `packages/client/src/lib/declarative-layout/` | Issue #277 · New implementation — BACKLOG until TODO fixes clear |
| 55. Declarative layout edit mode | P1 | no | — | `packages/client/src/lib/declarative-layout/` | Panels as elements · Issue #277 · New implementation — BACKLOG until TODO fixes clear |
| 56. Layout edit: sidebar always editable | P1 | no | — | `.agents/notes/plans/layout-edit-everything.md` | Issue #225 · New implementation — BACKLOG until TODO fixes clear |
| 57. Layout edit: drag everything | P1 | no | — | `.agents/notes/plans/layout-edit-everything.md` | Chevrons placeable · Issue #225 · New implementation — BACKLOG until TODO fixes clear |
| 58. Layout edit: draggable tab bar inspector | P1 | no | — | `.agents/notes/plans/layout-edit-everything.md` | Issue #225 · New implementation — BACKLOG until TODO fixes clear |
| 59. Layout edit: generated settings forms | P1 | no | — | `.agents/notes/plans/layout-edit-everything.md` | Shell edit mode on dev · Issue #225 · New implementation — BACKLOG until TODO fixes clear |
| 60. VS Code format settings import export | P1 | no | — | `.agents/notes/plans/vscode-format-extended.md` | Issue #324 · New implementation — BACKLOG until TODO fixes clear |
| 61. VS Code format keybindings import export | P1 | no | — | `.agents/notes/plans/vscode-format-extended.md` | Issue #324 · New implementation — BACKLOG until TODO fixes clear |
| 62. VS Code format icons import export | P1 | no | — | `.agents/notes/plans/vscode-format-extended.md` | Approved direction · Issue #324 · New implementation — BACKLOG until TODO fixes clear |
| 63. VS Code format profiles import export | P1 | no | — | `.agents/notes/plans/vscode-format-extended.md` | .code-profile lossless · Issue #324 · New implementation — BACKLOG until TODO fixes clear |
| 64. Provision image decoder tools on desktop | P1 | no | — | `packages/server/src/image-formats.ts` | Issue #329 · New implementation — BACKLOG until TODO fixes clear |
| 65. Image PSB decoder | P1 | no | — | `packages/server/src/image-decoders.ts` | HEIC JXL EXR RAW slices exist · Issue #329 · New implementation — BACKLOG until TODO fixes clear |
| 66. Image HDR fidelity | P1 | no | — | `packages/server/src/image-decoders.ts` | Issue #329 · New implementation — BACKLOG until TODO fixes clear |
| 67. Image AI provider wiring | P1 | no | — | `packages/server/src/image-import.ts` | BYO key plus local · Issue #329 · New implementation — BACKLOG until TODO fixes clear |
| 68. Provision dwg2dxf binary | P1 | no | — | `packages/server/src/dwg-convert.ts` | Import wired, fail-closed while the binary is provisioned · Issue #330 · New implementation — BACKLOG until TODO fixes clear |
| 69. Verify DWG import with real file | P1 | no | — | `packages/server/src/dwg-convert.ts` | Issue #330 · New implementation — BACKLOG until TODO fixes clear |
| 70. CAD proprietary format status notes | P1 | no | — | `.agents/notes/requirements/fusion360.md`, `.agents/notes/plans/cad-import.md` | Open formats real decoders on dev · Issue #331 · New implementation — BACKLOG until TODO fixes clear |
| 71. Adopt planegcs CAD solver | P1 | no | — | `.agents/notes/requirements/fusion360.md` | Replace custom LM · Issue #326 · New implementation — BACKLOG until TODO fixes clear |
| 72. Licensed colour books import only | P1 | no | — | `.agents/notes/requirements/illustrator.md` | Licensed books import-only; Pantone stays user-supplied · Issue #330 · New implementation — BACKLOG until TODO fixes clear |
| 73. Install Stryker mutation testing | P1 | no | — | `.agents/notes/plans/autonomy.md` | Later · Issue #327 · New implementation — BACKLOG until TODO fixes clear |
| 74. Language pack canonical payload | P2 | no | — | `.agents/notes/plans/language-pack-format.md` | Plan on dev · Issue #301 · Approved: runtime-editable locale files, compile-free; implementation in BACKLOG · New implementation — BACKLOG until TODO fixes clear |
| 75. Language pack ICU approach | P2 | no | — | `.agents/notes/plans/language-pack-format.md` | Plan on dev · Issue #301 · Approved: runtime-editable locale files, compile-free; implementation in BACKLOG · New implementation — BACKLOG until TODO fixes clear |
| 76. Language pack RTL approach | P2 | no | — | `.agents/notes/plans/language-pack-format.md` | Plan on dev · Issue #301 · Approved: runtime-editable locale files, compile-free; implementation in BACKLOG · New implementation — BACKLOG until TODO fixes clear |
| 77. Language pack distribution | P2 | no | — | `.agents/notes/plans/language-pack-format.md` | Plan on dev · Issue #301 · Approved: runtime-editable locale files, compile-free; implementation in BACKLOG · New implementation — BACKLOG until TODO fixes clear |
| 78. Browser named tab groups | P2 | no | — | `.agents/notes/requirements/ux.md`, `packages/client/src/panels/BrowserPanel.tsx` | 1 open UX box: P2 tab groups, vertical tabs and picture-in-picture on dev; named/coloured browser tab groups remain to build (group model, persistence, UI) · Issue #206 · New implementation — BACKLOG until TODO fixes clear |
| 79. Keychain sharing with expiry | P2 | no | — | `.agents/notes/requirements/ux.md` | 1 open UX box: P2 health strip on dev; sharing with expiry remains · Issue #206 · New implementation — BACKLOG until TODO fixes clear |
| 80. Database data diff and scheduled exports | P2 | no | — | `.agents/notes/requirements/ux.md` | 1 open UX box: P2 Data diff between environments; scheduled exports · Issue #206 · New implementation — BACKLOG until TODO fixes clear |
| 81. Document collaboration transport | P2 | no | — | `.agents/notes/requirements/ux.md`, `packages/client/src/lib/document/collaboration.ts` | 1 open UX box: P2 citation manager on dev; presence is local-only and live websocket diff transport between clients remains to wire · Issue #206 · New implementation — BACKLOG until TODO fixes clear |
| 82. Diagram real-time cursors | P2 | no | — | `.agents/notes/requirements/ux.md` | 1 open UX box: P2 real-time cursors when collaboration lands · Issue #206 · New implementation — BACKLOG until TODO fixes clear |
| 83. PCB custom design rules parity | P2 | no | — | `.agents/notes/requirements/kicad.md` | 457 checked 76 open · Issue #290 · New implementation — BACKLOG until TODO fixes clear |
| 84. PCB placement routing parity | P2 | no | — | `.agents/notes/requirements/kicad.md` | Issue #290 · New implementation — BACKLOG until TODO fixes clear |
| 85. Music shell playback persistence | P2 | no | — | `.agents/notes/requirements/music.md` | Survives panel close · Issue #288 · New implementation — BACKLOG until TODO fixes clear |
| 86. Music library residency parity | P2 | no | — | `.agents/notes/requirements/music.md` | 364 checked 128 open · Issue #288 · New implementation — BACKLOG until TODO fixes clear |
| 87. Music catalogue acquisition parity | P2 | no | — | `.agents/notes/requirements/music.md` | Issue #288 · New implementation — BACKLOG until TODO fixes clear |
| 88. CAD sketch remainder parity | P2 | no | — | `.agents/notes/requirements/fusion360.md` | 628 checked 123 open · Issue #287 · New implementation — BACKLOG until TODO fixes clear |
| 89. CAD solid modelling parity | P2 | no | — | `.agents/notes/requirements/fusion360.md` | Issue #287 · New implementation — BACKLOG until TODO fixes clear |
| 90. Vector transforms envelopes parity | P2 | no | — | `.agents/notes/requirements/illustrator.md` | 492 checked 228 open · Issue #286 · New implementation — BACKLOG until TODO fixes clear |
| 91. Vector file formats parity | P2 | no | — | `.agents/notes/requirements/illustrator.md` | Issue #286 · New implementation — BACKLOG until TODO fixes clear |
| 92. Vector customisation parity | P2 | no | — | `.agents/notes/requirements/illustrator.md` | Issue #286 · New implementation — BACKLOG until TODO fixes clear |
| 93. Document Mailings parity | P2 | no | — | `.agents/notes/requirements/document.md` | 561 checked 241 open · Issue #284 · New implementation — BACKLOG until TODO fixes clear |
| 94. Document Review parity | P2 | no | — | `.agents/notes/requirements/document.md` | Issue #284 · New implementation — BACKLOG until TODO fixes clear |
| 95. Document remaining checklist sections | P2 | no | — | `.agents/notes/requirements/document.md` | Issue #284 · New implementation — BACKLOG until TODO fixes clear |
| 96. VS Code long-tail keys parity | P2 | no | — | `.agents/notes/requirements/vscode.md` | 433 checked 255 open · Issue #285 · New implementation — BACKLOG until TODO fixes clear |
| 97. VS Code testing parity | P2 | no | — | `.agents/notes/requirements/vscode.md` | Issue #285 · New implementation — BACKLOG until TODO fixes clear |
| 98. VS Code debug parity | P2 | no | — | `.agents/notes/requirements/vscode.md` | Issue #285 · New implementation — BACKLOG until TODO fixes clear |
| 99. VS Code extensions parity | P2 | no | — | `.agents/notes/requirements/vscode.md` | Issue #285 · New implementation — BACKLOG until TODO fixes clear |
| 100. VS Code Light Modern visual suite | P2 | no | — | `.agents/notes/requirements/vscode.md` | Issue #285 · New implementation — BACKLOG until TODO fixes clear |
| 101. Slide Paragraph parity | P2 | no | — | `.agents/notes/requirements/slide.md` | 268 checked 329 open · Issue #281 · New implementation — BACKLOG until TODO fixes clear |
| 102. Slide remaining checklist sections | P2 | no | — | `.agents/notes/requirements/slide.md` | Issue #281 · New implementation — BACKLOG until TODO fixes clear |
| 103. Sheet Sort Filter parity | P2 | no | — | `.agents/notes/requirements/sheet.md` | 240 checked 625 open · Issue #280 · New implementation — BACKLOG until TODO fixes clear |
| 104. Sheet Data Tools parity | P2 | no | — | `.agents/notes/requirements/sheet.md` | Issue #280 · New implementation — BACKLOG until TODO fixes clear |
| 105. Sheet remaining checklist sections | P2 | no | — | `.agents/notes/requirements/sheet.md` | Issue #280 · New implementation — BACKLOG until TODO fixes clear |
| 106. Sheet Charts parity | P2 | no | — | `.agents/notes/requirements/sheet.md` | Largest backlog · Issue #280 · New implementation — BACKLOG until TODO fixes clear |
| 107. Renew museic free-team signing | P2 | no | — | `~/workspace/projects/museic` | Separate track: museic, unrelated to Dockflow · Signing expiry renewal · Issue #253 · New implementation — BACKLOG until TODO fixes clear |
| 108. Verify museic background lock swipe | P2 | no | — | `~/workspace/projects/museic` | Separate track: museic, unrelated to Dockflow · Installed v0.1.0 · Issue #253 · New implementation — BACKLOG until TODO fixes clear |
| 109. Repository PATs parity | P3 | no | — | `.agents/notes/requirements/github.md` | GitHub API endpoint to add · Issue #304 · New implementation — BACKLOG until TODO fixes clear |
| 110. Repository sessions parity | P3 | no | — | `.agents/notes/requirements/github.md` | GitHub API endpoint to add · Issue #304 · New implementation — BACKLOG until TODO fixes clear |
| 111. Repository pin unpin parity | P3 | no | — | `.agents/notes/requirements/github.md` | GitHub API endpoint to add · Issue #304 · New implementation — BACKLOG until TODO fixes clear |
| 112. Repository social preview upload parity | P3 | no | — | `.agents/notes/requirements/github.md` | GitHub API endpoint to add · Issue #304 · New implementation — BACKLOG until TODO fixes clear |
| 113. Repository convert to discussion parity | P3 | no | — | `.agents/notes/requirements/github.md` | GitHub API endpoint to add · Issue #304 · New implementation — BACKLOG until TODO fixes clear |
| 114. Video privacy safety parity | P3 | no | — | `.agents/notes/requirements/video.md` | 383 checked 93 open · Issue #289 · New implementation — BACKLOG until TODO fixes clear |
| 115. Video OpenSubtitles key wiring | P3 | no | — | `.agents/notes/requirements/video.md` | Key is DECISIONS · Issue #289 · New implementation — BACKLOG until TODO fixes clear |
| 116. Anyone invite flow | P3 | no | — | `.agents/notes/requirements/anyone.md` | Issue #275 · New implementation — BACKLOG until TODO fixes clear · Mechanism to rethink: host login is the gate, invite links may work as well |
| 117. Enrol passkey on desktop | P3 | no | — | Better Auth passkey, `packages/server/src/resolve-passkey-config.ts` | Ceremony on desktop origin outstanding · Issue #255 · Optional · New implementation — BACKLOG until TODO fixes clear |
| 118. Verify passkey sign-in on desktop | P3 | no | — | Better Auth passkey, `packages/server/src/resolve-passkey-config.ts` | Verify ceremony after enrolment · Issue #255 · Optional · New implementation — BACKLOG until TODO fixes clear |
| 119. Image canvas surfaces parity | P3 | no | — | `.agents/notes/requirements/photoshop.md` | 1 checked 749 open compound · Issue #282 · New implementation — BACKLOG until TODO fixes clear |
| 120. Image co-edit parity | P3 | no | — | `.agents/notes/requirements/photoshop.md` | Issue #282 · New implementation — BACKLOG until TODO fixes clear |
| 121. Image compound clauses flip | P3 | no | — | `.agents/notes/requirements/photoshop.md` | Issue #282 · New implementation — BACKLOG until TODO fixes clear |
| 122. 3D curve volume nodes parity | P3 | no | — | `.agents/notes/requirements/blender.md` | 1 checked 732 open compound · Issue #283 · New implementation — BACKLOG until TODO fixes clear |
| 123. 3D simulation repeat zones parity | P3 | no | — | `.agents/notes/requirements/blender.md` | Issue #283 · New implementation — BACKLOG until TODO fixes clear |
| 124. 3D image scopes parity | P3 | no | — | `.agents/notes/requirements/blender.md` | Issue #283 · New implementation — BACKLOG until TODO fixes clear |
| 125. MIDI full parity | P3 | no | — | `.agents/notes/requirements/music.md` | Full parity, later · Issue #332 · New implementation — BACKLOG until TODO fixes clear |
| 126. Companion browser extension | P3 | no | — | `.agents/notes/plans/browser-keychain-trust-boundary.md` | Later · Issue #333 · New implementation — BACKLOG until TODO fixes clear |
| 127. Hosted Dockflow instance | P3 | no | — | `.dev/ops/host/`, `.dev/ops/ensure-stack.sh` | Self-hosting is primary and the server runs anywhere; hosted instance is future work · Issue #341 · New implementation — BACKLOG until TODO fixes clear |
| 128. Dual licence commercial option | P3 | no | — | `LICENSE` | AGPL-3.0 now, dual licence later · New implementation — BACKLOG until TODO fixes clear · Issue #873 |
## DECISIONS

| Item | Priority | Active | Branch | Files | Status/counts |
|---|---|---|---|---|---|
| 129. Approve host update D1 signing custody | P0 | no | — | `.dev/ops/host/`, `.agents/notes/plans/update-and-version-switching.md` | Issue #218 · Plan under review · Needs maintainer approval — do not implement until approved |
| 130. Approve host update D2 auto-update defaults | P0 | no | — | `.dev/ops/host/`, `.agents/notes/plans/update-and-version-switching.md` | Issue #218 · Plan under review · Needs maintainer approval — do not implement until approved |
| 131. Approve Cordis D1 dependency spike | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Approval deferred · Issue #570 · Needs maintainer approval — do not implement until approved |
| 132. Approve Cordis D2 third-party plugins | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Approval deferred · Same decision as multipackage D4, decide once · Issue #570 · Needs maintainer approval — do not implement until approved |
| 133. Approve Cordis D3 enable scope | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Approval deferred · Issue #570 · Needs maintainer approval — do not implement until approved |
| 134. Approve Cordis D4 composition | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Approval deferred · Issue #570 · Needs maintainer approval — do not implement until approved |
| 135. Approve Cordis D5 cadence | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Approval deferred · Issue #570 · Needs maintainer approval — do not implement until approved |
| 136. Approve multipackage D1 linker | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Approval deferred · Issue #319 · Needs maintainer approval — do not implement until approved |
| 137. Approve multipackage D2 cadence | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Approval deferred · Issue #319 · Needs maintainer approval — do not implement until approved |
| 138. Approve multipackage D3 publishing | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Approval deferred · Issue #319 · Needs maintainer approval — do not implement until approved |
| 139. Approve multipackage D4 third-party plugins | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Approval deferred · Same decision as Cordis D2, decide once · Issue #319 · Needs maintainer approval — do not implement until approved |
| 140. Approve multipackage workspace plan | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Approval deferred · Issue #319 · Needs maintainer approval — do not implement until approved |
| 141. Provide DOCKFLOW_MCP_TOKEN in .env | P1 | no | — | Dockflow `.env` | Keys stay out of chat · Issue #315 · Needs maintainer approval — do not implement until approved |
| 142. Decide dev branch protection future | P1 | no | — | `.dev/scripts/branch-protection.ts` | Direct-push dev is current; protection revisit later · Issue #279 · Needs maintainer approval — do not implement until approved |
| 143. Decide WIP cap number | P1 | no | — | `.dev/scripts/dispatch.ts` | Production capped by landing rate meanwhile · Issue #307 · Needs maintainer approval — do not implement until approved |
| 144. Decide the second coordinator merge publish delete gates | P1 | no | — | the second coordinator connection | Issue #318 · Needs maintainer approval — do not implement until approved |
| 145. Decide frozen private-agents access | P1 | no | — | the second coordinator connection | Issue #318 · Needs maintainer approval — do not implement until approved |
| 146. Approve deep links D2 write confirmation | P2 | no | — | `.agents/notes/plans/custom-links.md` | Review complete, always confirm recommended · Issue #508 · Needs maintainer approval — do not implement until approved |
| 147. Approve deep links D1 native scheme dependency | P2 | no | — | `.agents/notes/plans/custom-links.md` | Review complete, HTTPS first recommended · Issue #508 · Needs maintainer approval — do not implement until approved |
| 148. Approve deep links D3 signed share links | P2 | no | — | `.agents/notes/plans/custom-links.md` | Review complete, defer until invite rethink settles · Issue #508 · Needs maintainer approval — do not implement until approved |
| 149. Provide Google OAuth client in .env | P3 | no | — | Dockflow `.env` | Keys stay out of chat · Issue #315 · Needs maintainer approval — do not implement until approved · Deferred |
| 150. Approve Apple sign-in developer account | P3 | no | — | Dockflow `.env` | Keys stay out of chat · Issue #315 · Needs maintainer approval — do not implement until approved · Deferred |
| 151. Approve verified HTTPS domain for Apple | P3 | no | — | Dockflow `.env` | Keys stay out of chat · Issue #315 · Needs maintainer approval — do not implement until approved · Deferred |
| 152. Provide Apple signing secrets | P3 | no | — | `.github/workflows/release.yml`, `apps/native/` | Unsigned releases are the current route · Issue #338 · Needs maintainer approval — do not implement until approved · Deferred |
| 153. Provide Windows signing secrets | P3 | no | — | `.github/workflows/release.yml`, `apps/native/` | Unsigned releases are the current route · Issue #338 · Needs maintainer approval — do not implement until approved · Deferred |
| 154. Approve Project Management app plan | P3 | no | — | `.agents/notes/requirements/project-management.md`, `.agents/notes/plans/project-management.md` | 0 checked 175 open, 12 slices · Issue #300 · Needs maintainer approval — do not implement until approved · Deferred |
| 155. Approve game-dev D1 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/requirements/game.md` | 0 checked 59 open · Issue #302 · Needs maintainer approval — do not implement until approved · Deferred |
| 156. Approve game-dev D2 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/requirements/game.md` | 0 checked 59 open · Issue #302 · Needs maintainer approval — do not implement until approved · Deferred |
| 157. Approve game-dev D3 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/requirements/game.md` | 0 checked 59 open · Issue #302 · Needs maintainer approval — do not implement until approved · Deferred |
| 158. Approve game-dev D4 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/requirements/game.md` | 0 checked 59 open · Issue #302 · Needs maintainer approval — do not implement until approved · Deferred |
| 159. Approve game-dev D5 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/requirements/game.md` | 0 checked 59 open · Issue #302 · Needs maintainer approval — do not implement until approved · Deferred |
| 160. Approve game-dev D6 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/requirements/game.md` | 0 checked 59 open · Issue #302 · Needs maintainer approval — do not implement until approved · Deferred |
| 161. Approve game-dev D7 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/requirements/game.md` | 0 checked 59 open · Issue #302 · Needs maintainer approval — do not implement until approved · Deferred |
| 162. Approve game-dev D8 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/requirements/game.md` | 0 checked 59 open · Issue #302 · Needs maintainer approval — do not implement until approved · Deferred |
