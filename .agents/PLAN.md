---
title: Dockflow PLAN
canonical: .agents/PLAN.md
symlink: PLAN.md
sections: [TODO, BACKLOG, DECISIONS]
self-maintaining: true
rows: 170
updated: 2026-12-29
---

# PLAN — Dockflow

`.agents/PLAN.md` is the canonical work list, symlinked as `PLAN.md` at the repo root. TODO, BACKLOG and DECISIONS are sections in this one file; each section contains only its table. All rules, context and orchestration live in this frontmatter, the first section of the file. Product requirements live in `.agents/PRD.md`; rules and conventions live in `.agents/AGENTS.md`.

**Self-maintaining:** every slice/agent completion, merge, new request, decision and orchestration change updates this file in the same change — row status/counts/branch, section placement, and this frontmatter when rules or orchestration change.

**Orchestration:** TODO holds everything except editor parity checklist work and explicitly later work (companion browser extension, hosted instance, dual licence): fixes, audits, infra, landing, verification, completion/repair of already-implemented surfaces and all other planned implementation. Editor parity checklist rows and explicitly later rows live in BACKLOG. DECISIONS holds approval-gated rows only. Current state: CI proves each dev push; the live client serves from the configured serving host over Tailscale, auto-updates to `dev`, and verifies signed-in across all 24 panels with a clean console. Client exit criteria: serving host up, health green, sign-in works, panels render signed in, console clean, default layout/Appearance/Preferences/omnibar/sidebar correct. Active: yes only on TODO rows with a live branch/agent. Work partitions by files across agents/VMs with a single integrator for merge order; `dev` integrates by direct-push batches (`bun run land`, speculative by default, our own batcher/integrator), and pull requests serve `dev`→`main` promotion, external contributions and risky schema/auth/dependency/gate changes; external PRs merge only with the maintainer's approval. Done means merged to `dev`, dev green, live client verified panel by panel, PLAN row updated/removed, branch/worktree cleaned, local branches matching GitHub. Local `bun run preflight` runs before push. Release: `main` promotion on demand with green CI, semver parts sum to total commit count (6347 = 3.6340.4), major on main promotion, minor/patch by PR tag, versions only grow. Product rules: form follows function; everything configurable through general mechanisms — one setting/token on every surface, and a setting that changes nothing is a bug; Appearance owns appearance settings, Preferences and Agent are the user-visible names; the host selector lives in the account menu, the location selector and chevron sit in the omnibar in the titlebar after the separator followed by the global toolbar, apps use the global toolbar (their own toolbar appears when the global toolbar is unplaced), and app search inputs have their own preference separate from the omnibar; self-hosting is primary and the server runs anywhere, a hosted instance is future BACKLOG work; AGPL-3.0 now with a dual-licence option later, public repo, unsigned releases are the current route; GitHub sign-in supports all options (own OAuth public client_id, PAT, gh device flow) and Google/Apple sign-in is deferred; Cordis, multipackage, deep links and host update reviews are complete with approval deferred in DECISIONS, recommendations recorded in each plan; Project Management and game-dev approval is deferred in DECISIONS; language packs (runtime-editable locale files, compile-free) are TODO work in sequence; the companion browser extension is BACKLOG; anyone invites get a rethink with host login as the gate; DB foundations wiring is TODO work in sequence; editor parity checklist work, the companion browser extension, hosted instance and dual licence stay in BACKLOG; passkey enrolment is optional TODO work. Quality rules: CI requires defect counts at zero and tests assert positive behaviour; size limits warn only and one function per file is the convention; measured numbers are reported as measured; smoke tests run the app in a container in CI and UI changes carry screenshots; fail-closed behaviour with honest not-done reporting, server-authoritative human/agent parity, keyboard-dense interaction, commercial polish, plain PostgreSQL, at most three adjustable icon sizes, every UI value adjustable, canonical source projections; theme and responsive layout are user/design choices in a desktop-style app. Secrets: per-user API keys live in Keychain encrypted per user and `.env` holds server secrets only. Coordinators dispatch subagents, subagents build, and one designated integrator integrates `dev`.

**Answering:** a todo/backlog/decisions answer reads the complete PLAN file and presents the relevant section or sections in full.

**Format:** one row is one task.  Item (number merged in, `1. Name`) | Priority | Active | Branch | Files | Status/counts. Priority is P0 critical/blocking now, P1 high, P2 normal, P3 later/deferred. Active is yes only with live evidence: Branch names an existing branch/worktree carrying the item, or Status/counts links its open PR; otherwise Active is no and Branch is — (gate-enforced). Row numbers are sequential position 1..N in file order across TODO, BACKLOG and DECISIONS; every add/remove/move/reorder renumbers in the same change (`bun run plan:renumber`), and the merge-artefacts gate enforces 1..N. Parity counts are checked/open from the checklists.

**Order:** rows read in execution order within each section: priority band first (P0, then P1, P2, P3), then dependency and efficiency sequence inside the band — unblockers before the work they unblock, design verification before wiring, near-complete slices before fresh starts, programme groups kept together so one agent keeps context and file ownership, and separate tracks (museic) at the end of their band as a parallel lane that never blocks Dockflow. TODO sequence: production-grade human run, GitHub sign-in and Keychain keys (auth/secrets foundation), DB design checks, DB wiring in dependency order (workspace, schema_version, outbox, chat seq, nodes, search, blobs, idempotency), migrations/backup/production serving, anyone (on DB workspace + auth), finishing Remote/tiling, declarative layout then layout editing, VS Code format import/export, image/CAD provisioning and enablers, mutation testing; then P2 language packs (payload, ICU, RTL, distribution), collaboration enablers, and museic; then P3 Video key wiring and invites/passkey. BACKLOG sequence: editor parity checklist work by closeness to done (PCB, Music, CAD, Vector, Document, VS Code, Slide, Sheet), then Repository and Video parity, then Image/3D/MIDI parity, then browser extension, hosted instance and dual licence. DECISIONS sequence: host update and Cordis (P0), multipackage and governance (P1; multipackage D4 is Cordis D2, decided once), deep links (P2, write confirmation before native scheme, signed links last pending the invite rethink), deferred sign-in/signing/Project Management/game-dev (P3). A new or moved row inserts at its sequence position, not at the end, and renumbers in the same change.

**Sections:** TODO = everything that is not editor parity checklist work, explicitly later work, or approval-gated: fixes, audits, infra, landing, verification, completing/repairing already-implemented surfaces, and all other planned implementation, whatever its priority. BACKLOG = editor parity checklist work plus explicitly later work (companion browser extension, hosted instance, dual licence); each BACKLOG row carries the explicit marker `Editor parity checklist — BACKLOG` or `Later — BACKLOG` in Status/counts, Active: no, and the merge-artefacts gate enforces BACKLOG placement mechanically. DECISIONS = approval-gated rows only; a decided row moves to TODO (or BACKLOG when it is editor parity checklist or explicitly later work), or leaves the file, in the same change.

**Planning:** planning and research are P1 unless a P0 category above applies. Planning is active TODO work only while the plan is being written; once the plan is written and the remaining step is the maintainer's approval, the row carries the explicit marker `Needs maintainer approval — do not implement until approved` in Status/counts, moves to DECISIONS with Active: no (priority preserved), and the merge-artefacts gate enforces that placement mechanically. On approval the approval marker comes off and the row moves to TODO, or to BACKLOG when it is editor parity checklist or explicitly later work carrying a marker above, in the same change.

**Issues:** every open row links a GitHub issue in Status/counts (rows in one programme may share an issue); the issue carries `backlog` + one `section/*` label per PLAN section its rows occupy (`section/active` for TODO) + the highest `priority/*` of its rows, plus `needs-maintainer-approval` when any row is approval-gated. An open issue with no PLAN row is stale: close it done/duplicate/superseded, or add its row.

**Updates:** every slice/agent completion, merge, new request and decision updates the owning PLAN row in the same change. The merge driver (`.dev/scripts/todo-merge-driver.ts`, `.gitattributes`) merges rows by item and renumbers 1..N, and the merge-artefacts gate enforces section placement and sequential numbers.

**Counts:** 170 open rows = 95 TODO + 40 BACKLOG + 35 DECISIONS. One row is one task: no umbrella rows, no programme rows, no consolidated rows — a row names one deliverable one agent can finish and verify; anything bigger explodes into its constituent tasks in the same change. Item titles are one short task name (gate: at most 72 characters, no semicolon list); detail lives in Status/counts.

## TODO

| Item | Priority | Active | Branch | Files | Status/counts |
|---|---|---|---|---|---|
| 1. Close UX checklist section: production-grade bar | P0 | no | — | `.agents/notes/requirements/ux.md` | 1 open box: first-success guided human run (headless timed, script 8/8 criteria met) · Issue #206 |
| 2. Audit gates against standing rules | P0 | no | — | `.dev/tests/`, `.agents/AGENTS.md` | Mechanism where mechanical, judgement where semantic; tests assert positive behaviour; rules audit in progress 2026-12-29 · Issue #577 |
| 3. GitHub sign-in gh device flow option | P0 | no | — | `.agents/notes/plans/github-without-gh-cli.md` | Support all options, current flow kept · Issue #509 |
| 4. GitHub sign-in own OAuth app | P0 | no | — | `.agents/notes/plans/github-without-gh-cli.md` | Support all options (own OAuth public client_id, PAT, gh device flow) · Issue #509 |
| 5. OpenSubtitles key via Keychain | P1 | no | — | Keychain panel, `packages/server/src/` | Per-user key in Keychain, `.env` server secrets only, keys stay out of chat · Issue #315 |
| 6. Scrobble service keys via Keychain | P1 | no | — | `.agents/notes/requirements/music.md`, Keychain panel | Per-user keys in Keychain, `.env` server secrets only, keys stay out of chat · Issue #332 |
| 7. DB checklist: schema design principles | P1 | no | — | `.agents/notes/requirements/database.md` | 25 open boxes · Issue #224 |
| 8. DB checklist: concrete schema sketch tables | P1 | no | — | `.agents/notes/requirements/database.md` | 12 open boxes · Issue #224 |
| 9. DB checklist: multi-tenancy isolation | P1 | no | — | `.agents/notes/requirements/database.md` | 7 open boxes · Issue #224 |
| 10. DB checklist: constraints | P1 | no | — | `.agents/notes/requirements/database.md` | 8 open boxes · Issue #224 |
| 11. DB checklist: JSONB versus normalized | P1 | no | — | `.agents/notes/requirements/database.md` | 6 open boxes · Issue #224 |
| 12. DB checklist: indexing | P1 | no | — | `.agents/notes/requirements/database.md` | 7 open boxes · Issue #224 |
| 13. DB checklist: timestamps | P1 | no | — | `.agents/notes/requirements/database.md` | 5 open boxes · Issue #224 |
| 14. DB checklist: UUID versus serial | P1 | no | — | `.agents/notes/requirements/database.md` | 4 open boxes · Issue #224 |
| 15. DB checklist: DB testing | P1 | no | — | `.agents/notes/requirements/database.md` | 7 open boxes · Issue #224 |
| 16. DB checklist: observability | P1 | no | — | `.agents/notes/requirements/database.md` | 4 open boxes · Issue #224 |
| 17. DB checklist: soft delete | P1 | no | — | `.agents/notes/requirements/database.md` | 5 open boxes · Issue #224 |
| 18. DB checklist: caching | P1 | no | — | `.agents/notes/requirements/database.md` | 1 open box: workspace id in cache keys after workspace_id backfill · Issue #224 |
| 19. DB checklist: partitioning | P1 | no | — | `.agents/notes/requirements/database.md` | 2 open boxes · Issue #224 |
| 20. DB checklist: scaling | P1 | no | — | `.agents/notes/requirements/database.md` | 2 open boxes · Issue #224 |
| 21. DB checklist: event sourcing versus CRUD | P1 | no | — | `.agents/notes/requirements/database.md` | 3 open boxes · Issue #224 |
| 22. DB checklist: realtime collaboration MCP API | P1 | no | — | `.agents/notes/requirements/database.md` | 9 open boxes · Issue #224 |
| 23. DB slice 5 workspace_id backfill | P1 | no | — | `packages/client/src/db/workspace-schema.ts`, `packages/server/src/workspace-rls.ts` | Foundation on dev (PR #589) · Issue #322 |
| 24. DB slice 5 cross-tenant tests | P1 | no | — | `packages/server/src/workspace-rls.ts` | Issue #322 |
| 25. DB slice 2 schema_version jsonb | P1 | no | — | `.agents/notes/plans/database-design.md` | Schema_version jsonb to land on dev · Issue #295 |
| 26. DB slice 3 wire security writes | P1 | no | — | `packages/server/src/audit-outbox.ts` | Issue #296 |
| 27. DB slice 3 outbox relay loop | P1 | no | — | `packages/client/src/db/audit-schema.ts`, `packages/server/src/audit-outbox.ts` | Foundation on dev (PR #589) · Issue #296 |
| 28. DB slice 4 chat conversation seq | P1 | no | — | `.agents/notes/plans/database-design.md` | Read cursors, keyset pagination · Issue #297 |
| 29. DB slice 6 nodes writer switch-over | P1 | no | — | `packages/client/src/db/nodes-schema.ts` | Foundation on dev (PR #504) · Issue #298 |
| 30. DB slice 6 backfill existing doc types | P1 | no | — | `packages/client/src/db/nodes-schema.ts` | Issue #298 |
| 31. DB slice 7 search projection | P1 | no | — | `.agents/notes/plans/database-design.md` | search_chunks tsvector GIN pg_trgm · Issue #299 |
| 32. DB blobs upload wiring | P1 | no | — | `packages/client/src/db/blob-schema.ts`, `packages/server/src/blob-store.ts` | Foundation on dev (PR #589) · Issue #323 |
| 33. DB blobs register media bytes | P1 | no | — | `packages/server/src/blob-store.ts` | Music video bytes · Issue #323 |
| 34. DB blobs GC job | P1 | no | — | `packages/server/src/blob-store.ts` | Issue #323 |
| 35. DB idempotency MCP API wiring | P1 | no | — | `packages/client/src/db/idempotency-schema.ts`, `packages/server/src/idempotency.ts` | Foundation on dev (PR #589) · Issue #323 |
| 36. DB idempotency expiry sweep | P1 | no | — | `packages/server/src/idempotency.ts` | Issue #323 |
| 37. DB production migrations generate migrate | P1 | no | — | `.agents/notes/plans/database-design.md` | Expand-contract · Issue #337 |
| 38. Production serving setup | P1 | no | — | `.dev/ops/ensure-stack.sh` | Backup/restore on dev (PR #446); production serving remains · Issue #341 |
| 39. Anyone admin roles | P1 | no | — | `.agents/notes/requirements/anyone.md` | Roles assigned explicitly · Issue #275 |
| 40. Anyone per-user SSH access | P1 | no | — | `.agents/notes/requirements/anyone.md` | Issue #275 |
| 41. Anyone locale region timezone | P1 | no | — | `.agents/notes/requirements/anyone.md` | Issue #275 |
| 42. Remote slice 6 update check | P1 | no | — | `.agents/notes/plans/remote-tailscale.md`, `packages/client/src/panels/RemotePanel.tsx` | Slices 1–5 on dev; update check runs as dry-run, live apply remains · Issue #212 |
| 43. Remote live login serve verification | P1 | no | — | `packages/client/src/panels/RemotePanel.tsx` | Needs the maintainer auth · Issue #212 |
| 44. Desktop tiling slice 13 | P1 | no | — | `.agents/notes/plans/desktop-tiling.md` | Slices 1–12 on dev · Issue #213 |
| 45. Declarative layout renderer | P1 | no | — | `.agents/notes/plans/declarative-layout.md`, `packages/client/src/lib/declarative-layout/` | Schema slice 1 on dev · Issue #277 |
| 46. Declarative layout whole-shell tree | P1 | no | — | `packages/client/src/lib/declarative-layout/` | Issue #277 |
| 47. Declarative layout profiles as trees | P1 | no | — | `packages/client/src/lib/declarative-layout/` | Issue #277 |
| 48. Declarative layout edit mode | P1 | no | — | `packages/client/src/lib/declarative-layout/` | Panels as elements · Issue #277 |
| 49. Layout edit: sidebar always editable | P1 | no | — | `.agents/notes/plans/layout-edit-everything.md` | Issue #225 |
| 50. Layout edit: drag everything | P1 | no | — | `.agents/notes/plans/layout-edit-everything.md` | Chevrons placeable · Issue #225 |
| 51. Layout edit: draggable tab bar inspector | P1 | no | — | `.agents/notes/plans/layout-edit-everything.md` | Issue #225 |
| 52. Layout edit: generated settings forms | P1 | no | — | `.agents/notes/plans/layout-edit-everything.md` | Shell edit mode on dev · Issue #225 |
| 53. VS Code format settings import export | P1 | no | — | `.agents/notes/plans/vscode-format-extended.md` | Issue #324 |
| 54. VS Code format keybindings import export | P1 | no | — | `.agents/notes/plans/vscode-format-extended.md` | Issue #324 |
| 55. VS Code format icons import export | P1 | no | — | `.agents/notes/plans/vscode-format-extended.md` | Approved direction · Issue #324 |
| 56. VS Code format profiles import export | P1 | no | — | `.agents/notes/plans/vscode-format-extended.md` | .code-profile lossless · Issue #324 |
| 57. Provision image decoder tools on desktop | P1 | no | — | `packages/server/src/image-formats.ts` | Issue #329 |
| 58. Image PSB decoder | P1 | no | — | `packages/server/src/image-decoders.ts` | HEIC JXL EXR RAW slices exist · Issue #329 |
| 59. Image HDR fidelity | P1 | no | — | `packages/server/src/image-decoders.ts` | Issue #329 |
| 60. Image AI provider wiring | P1 | no | — | `packages/server/src/image-import.ts` | BYO key plus local · Issue #329 |
| 61. Provision dwg2dxf binary | P1 | no | — | `packages/server/src/dwg-convert.ts` | Import wired, fail-closed while the binary is provisioned · Issue #330 |
| 62. Verify DWG import with real file | P1 | no | — | `packages/server/src/dwg-convert.ts` | Issue #330 |
| 63. CAD proprietary format status notes | P1 | no | — | `.agents/notes/requirements/fusion360.md`, `.agents/notes/plans/cad-import.md` | Open formats real decoders on dev · Issue #331 |
| 64. Adopt planegcs CAD solver | P1 | no | — | `.agents/notes/requirements/fusion360.md` | Replace custom LM · Issue #326 |
| 65. Licensed colour books import only | P1 | no | — | `.agents/notes/requirements/illustrator.md` | Licensed books import-only; Pantone stays user-supplied · Issue #330 |
| 66. Install Stryker mutation testing | P1 | no | — | `.agents/notes/plans/autonomy.md` | Later · Issue #327 |
| 67. Purge source-snippet test pins | P1 | no | — | .dev/tests/unit/ | Rules audit 2026-12-29: 451+ source toContain/toMatch in 76 files; replace by class with behavioural/registry/output tests or delete · Issue #206 |
| 68. Convert absence assertions to exact results | P1 | no | — | .dev/tests/unit/ | 194 not.toContain/not.toMatch in 115 files; assert exact kept/redacted output, delete removed-thing pins · Issue #206 |
| 69. Replace catalogue floors with ID-set checks | P1 | no | — | .dev/tests/unit/ | 343 length floors; assert exact ID sets, uniqueness and handler resolution · Issue #206 |
| 70. Migrate Illustrator native prompts to in-app | P1 | no | — | packages/client/src/panels/ | 11 window.prompt sites; shared promptText, tree-wide zero scan · Issue #206 |
| 71. Delete stale settings.json schema duplicate | P1 | no | — | settings.json, .dev/tests/unit/ | 408-key stale duplicate ships in archive; settings.yaml only, tests/package-server use YAML · Issue #206 |
| 72. Extract shared core package from client | P1 | no | — | packages/ | Server imports client 1143x, engines+db in client; core package, server-side processing · Issue #206 |
| 73. Scope localStorage keys per account | P1 | no | — | packages/client/src/ | 51 unscoped literal keys, 184 setItem lines; scoped mirror + Postgres, raw-write gate · Issue #206 |
| 74. Migrate selected surfaces to highlight token | P1 | no | — | packages/client/src/ | 302 bg-accent lines, ~79 selected/active; highlight utility + gate · Issue #206 |
| 75. Triage silent catch and fire-and-forget | P1 | no | — | packages/ | 249 empty catch, 317 catch-to-empty, 1181 void promises; surface or reason-comment gate · Issue #206 |
| 76. Gate one function per file convention | P1 | no | — | .dev/scripts/ | 979 files export >1 function, 384 part-NN files; scanner with defined scope + burn-down · Issue #206 |
| 77. Migrate legacy serial PKs to UUIDv7 | P1 | no | — | packages/client/src/db/tables/ | 33/62 tables serial, db-audit allowlist to zero · Issue #305 |
| 78. Run smoke tests in app container in CI | P1 | no | — | .github/workflows/ci.yml, .dev/scripts/ | 71 smokes on runner, Postgres only containerised; app image + smokes against it · Issue #206 |
| 79. Capture UI screenshots on dev landing | P1 | no | — | .github/workflows/ | Direct dev pushes never trigger pr-screenshots; capture UI batches on landing · Issue #206 |
| 80. Fix landing tooling union and PR model | P1 | no | — | .dev/scripts/land-all.ts, .dev/scripts/merge-queue.ts | Line-union anything + PR landing contradicts 3-way append-only union, serial integrator direct-push · Issue #206 |
| 81. Ship complete server archive fail-closed | P1 | no | — | .dev/scripts/package-server.ts | LICENSE, settings.yaml, .data decision, migrator; missing runtime files throw · Issue #206 |
| 82. Unify version scheme across manifests | P1 | no | — | package.json, apps/ | AGENTS semver-sum vs 0.1.count vs release 0.0.count; stamp every manifest · Issue #206 |
| 83. Retire implemented and unreferenced plans | P1 | no | — | .agents/notes/plans/ | 294 plans, 80 implemented-status, 25 unreferenced; requirements or delete, fix plans index · Issue #206 |
| 84. Wire or delete unwired quality gates | P1 | no | — | .dev/scripts/verify.ts | density/visual/checklist-duplicates/test-weakening unwired; strict thresholds are arbitrary numbers · Issue #206 |
| 85. Language pack canonical payload | P2 | no | — | `.agents/notes/plans/language-pack-format.md` | Plan on dev · Issue #301 · Approved: runtime-editable locale files, compile-free |
| 86. Language pack RTL approach | P2 | no | — | `.agents/notes/plans/language-pack-format.md` | Plan on dev · Issue #301 · Approved: runtime-editable locale files, compile-free |
| 87. Browser named tab groups | P2 | no | — | `.agents/notes/requirements/ux.md`, `packages/client/src/panels/BrowserPanel.tsx` | 1 open UX box: P2 tab groups, vertical tabs and picture-in-picture on dev; named/coloured browser tab groups remain to build (group model, persistence, UI) · Issue #206 |
| 88. Database data diff and scheduled exports | P2 | no | — | `.agents/notes/requirements/ux.md` | 1 open UX box: P2 Data diff between environments; scheduled exports · Issue #206 |
| 89. Diagram real-time cursors | P2 | no | — | `.agents/notes/requirements/ux.md` | 1 open UX box: P2 real-time cursors when collaboration lands · Issue #206 |
| 90. Renew museic free-team signing | P2 | no | — | `~/workspace/projects/museic` | Separate track: museic, unrelated to Dockflow · Installed v0.1.0 on iPhone 15 Pro; provisioning profile expires 2027-01-03 18:01 CET · Verified 2026-12-29: Mac checkout clean at 7509948, unsigned iphoneos build succeeds, iPhone paired and connected, valid Apple Development identity; SSH signed build fails at CodeSign with errSecInternalComponent (login keychain is GUI-only) · Remaining maintainer action before 2027-01-03: run `~/museic-renew.sh` in Terminal in the Mac GUI session (signed build, codesign verify, devicectl install, prints the new profile expiry) · Issue #253 |
| 91. Verify museic background lock swipe | P2 | no | — | `~/workspace/projects/museic` | Separate track: museic, unrelated to Dockflow · Installed v0.1.0 · Issue #253 |
| 92. Video OpenSubtitles key wiring | P3 | no | — | `.agents/notes/requirements/video.md` | Key is DECISIONS · Issue #289 |
| 93. Anyone invite flow | P3 | no | — | `.agents/notes/requirements/anyone.md` | Issue #275 · Mechanism to rethink: host login is the gate, invite links may work as well |
| 94. Enrol passkey on desktop | P3 | no | — | Better Auth passkey, `packages/server/src/resolve-passkey-config.ts` | Server verified ready 2026-12-29: desktop health ok, Tailscale Serve `https://desktop.taildbbf82.ts.net:8443` proxies to 127.0.0.1:5173, live `authProviders` returns passkey=true with passkeyOrigins exactly that origin · Remaining maintainer action: on the desktop open that origin signed in, account menu, Sign-in security, Passkeys, Add passkey, and complete the Windows Hello or authenticator ceremony · Issue #255 · Optional |
| 95. Verify passkey sign-in on desktop | P3 | no | — | Better Auth passkey, `packages/server/src/resolve-passkey-config.ts` | Verify ceremony after enrolment · Issue #255 · Optional |

## BACKLOG

| Item | Priority | Active | Branch | Files | Status/counts |
|---|---|---|---|---|---|
| 96. PCB custom design rules parity | P2 | no | — | `.agents/notes/requirements/kicad.md` | 457 checked 76 open · Issue #290 · Editor parity checklist — BACKLOG |
| 97. PCB placement routing parity | P2 | no | — | `.agents/notes/requirements/kicad.md` | Issue #290 · Editor parity checklist — BACKLOG |
| 98. Music shell playback persistence | P2 | no | — | `.agents/notes/requirements/music.md` | Survives panel close · Issue #288 · Editor parity checklist — BACKLOG |
| 99. Music library residency parity | P2 | no | — | `.agents/notes/requirements/music.md` | 364 checked 128 open · Issue #288 · Editor parity checklist — BACKLOG |
| 100. Music catalogue acquisition parity | P2 | no | — | `.agents/notes/requirements/music.md` | Issue #288 · Editor parity checklist — BACKLOG |
| 101. CAD sketch remainder parity | P2 | no | — | `.agents/notes/requirements/fusion360.md` | 628 checked 123 open · Issue #287 · Editor parity checklist — BACKLOG |
| 102. CAD solid modelling parity | P2 | no | — | `.agents/notes/requirements/fusion360.md` | Issue #287 · Editor parity checklist — BACKLOG |
| 103. Vector transforms envelopes parity | P2 | no | — | `.agents/notes/requirements/illustrator.md` | 492 checked 228 open · Issue #286 · Editor parity checklist — BACKLOG |
| 104. Vector file formats parity | P2 | no | — | `.agents/notes/requirements/illustrator.md` | Issue #286 · Editor parity checklist — BACKLOG |
| 105. Vector customisation parity | P2 | no | — | `.agents/notes/requirements/illustrator.md` | Issue #286 · Editor parity checklist — BACKLOG |
| 106. Document Mailings parity | P2 | no | — | `.agents/notes/requirements/document.md` | 561 checked 241 open · Issue #284 · Editor parity checklist — BACKLOG |
| 107. Document Review parity | P2 | no | — | `.agents/notes/requirements/document.md` | Issue #284 · Editor parity checklist — BACKLOG |
| 108. Document remaining checklist sections | P2 | no | — | `.agents/notes/requirements/document.md` | Issue #284 · Editor parity checklist — BACKLOG |
| 109. VS Code long-tail keys parity | P2 | no | — | `.agents/notes/requirements/vscode.md` | 433 checked 255 open · Issue #285 · Editor parity checklist — BACKLOG |
| 110. VS Code testing parity | P2 | no | — | `.agents/notes/requirements/vscode.md` | Issue #285 · Editor parity checklist — BACKLOG |
| 111. VS Code debug parity | P2 | no | — | `.agents/notes/requirements/vscode.md` | Issue #285 · Editor parity checklist — BACKLOG |
| 112. VS Code extensions parity | P2 | no | — | `.agents/notes/requirements/vscode.md` | Issue #285 · Editor parity checklist — BACKLOG |
| 113. VS Code Light Modern visual suite | P2 | no | — | `.agents/notes/requirements/vscode.md` | Issue #285 · Editor parity checklist — BACKLOG |
| 114. Slide Paragraph parity | P2 | no | — | `.agents/notes/requirements/slide.md` | 268 checked 329 open · Issue #281 · Editor parity checklist — BACKLOG |
| 115. Slide remaining checklist sections | P2 | no | — | `.agents/notes/requirements/slide.md` | Issue #281 · Editor parity checklist — BACKLOG |
| 116. Sheet Sort Filter parity | P2 | no | — | `.agents/notes/requirements/sheet.md` | 240 checked 625 open · Issue #280 · Editor parity checklist — BACKLOG |
| 117. Sheet Data Tools parity | P2 | no | — | `.agents/notes/requirements/sheet.md` | Issue #280 · Editor parity checklist — BACKLOG |
| 118. Sheet remaining checklist sections | P2 | no | — | `.agents/notes/requirements/sheet.md` | Issue #280 · Editor parity checklist — BACKLOG |
| 119. Sheet Charts parity | P2 | no | — | `.agents/notes/requirements/sheet.md` | Largest backlog · Issue #280 · Editor parity checklist — BACKLOG |
| 120. Repository PATs parity | P3 | no | — | `.agents/notes/requirements/github.md` | GitHub API endpoint to add · Issue #304 · Editor parity checklist — BACKLOG |
| 121. Repository sessions parity | P3 | no | — | `.agents/notes/requirements/github.md` | GitHub API endpoint to add · Issue #304 · Editor parity checklist — BACKLOG |
| 122. Repository pin unpin parity | P3 | no | — | `.agents/notes/requirements/github.md` | GitHub API endpoint to add · Issue #304 · Editor parity checklist — BACKLOG |
| 123. Repository social preview upload parity | P3 | no | — | `.agents/notes/requirements/github.md` | GitHub API endpoint to add · Issue #304 · Editor parity checklist — BACKLOG |
| 124. Repository convert to discussion parity | P3 | no | — | `.agents/notes/requirements/github.md` | GitHub API endpoint to add · Issue #304 · Editor parity checklist — BACKLOG |
| 125. Video privacy safety parity | P3 | no | — | `.agents/notes/requirements/video.md` | 383 checked 93 open · Issue #289 · Editor parity checklist — BACKLOG |
| 126. Image canvas surfaces parity | P3 | no | — | `.agents/notes/requirements/photoshop.md` | 1 checked 749 open compound · Issue #282 · Editor parity checklist — BACKLOG |
| 127. Image co-edit parity | P3 | no | — | `.agents/notes/requirements/photoshop.md` | Issue #282 · Editor parity checklist — BACKLOG |
| 128. Image compound clauses flip | P3 | no | — | `.agents/notes/requirements/photoshop.md` | Issue #282 · Editor parity checklist — BACKLOG |
| 129. 3D curve volume nodes parity | P3 | no | — | `.agents/notes/requirements/blender.md` | 1 checked 732 open compound · Issue #283 · Editor parity checklist — BACKLOG |
| 130. 3D simulation repeat zones parity | P3 | no | — | `.agents/notes/requirements/blender.md` | Issue #283 · Editor parity checklist — BACKLOG |
| 131. 3D image scopes parity | P3 | no | — | `.agents/notes/requirements/blender.md` | Issue #283 · Editor parity checklist — BACKLOG |
| 132. MIDI full parity | P3 | no | — | `.agents/notes/requirements/music.md` | Full parity, later · Issue #332 · Editor parity checklist — BACKLOG |

| 133. Companion browser extension | P3 | no | — | `.agents/notes/plans/browser-keychain-trust-boundary.md` | Later · Issue #333 · Later — BACKLOG |
| 134. Hosted Dockflow instance | P3 | no | — | `.dev/ops/host/`, `.dev/ops/ensure-stack.sh` | Self-hosting is primary and the server runs anywhere; hosted instance is future work · Issue #341 · Later — BACKLOG |
| 135. Dual licence commercial option | P3 | no | — | `LICENSE` | AGPL-3.0 now, dual licence later · Issue #873 · Later — BACKLOG |

## DECISIONS

| Item | Priority | Active | Branch | Files | Status/counts |
|---|---|---|---|---|---|
| 136. Approve host update D1 signing custody | P0 | no | — | `.dev/ops/host/`, `.agents/notes/plans/update-and-version-switching.md` | Issue #218 · Plan under review · Needs maintainer approval — do not implement until approved |
| 137. Approve host update D2 auto-update defaults | P0 | no | — | `.dev/ops/host/`, `.agents/notes/plans/update-and-version-switching.md` | Issue #218 · Plan under review · Needs maintainer approval — do not implement until approved |
| 138. Approve Cordis D1 dependency spike | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Approval deferred · Issue #570 · Needs maintainer approval — do not implement until approved |
| 139. Approve Cordis D2 third-party plugins | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Approval deferred · Same decision as multipackage D4, decide once · Issue #570 · Needs maintainer approval — do not implement until approved |
| 140. Approve Cordis D3 enable scope | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Approval deferred · Issue #570 · Needs maintainer approval — do not implement until approved |
| 141. Approve Cordis D4 composition | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Approval deferred · Issue #570 · Needs maintainer approval — do not implement until approved |
| 142. Approve Cordis D5 cadence | P0 | no | — | `.agents/notes/plans/cordis-plugin-system.md` | Approval deferred · Issue #570 · Needs maintainer approval — do not implement until approved |
| 143. Approve multipackage D1 linker | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Approval deferred · Issue #319 · Needs maintainer approval — do not implement until approved |
| 144. Approve multipackage D2 cadence | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Approval deferred · Issue #319 · Needs maintainer approval — do not implement until approved |
| 145. Approve multipackage D3 publishing | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Approval deferred · Issue #319 · Needs maintainer approval — do not implement until approved |
| 146. Approve multipackage D4 third-party plugins | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Approval deferred · Same decision as Cordis D2, decide once · Issue #319 · Needs maintainer approval — do not implement until approved |
| 147. Approve multipackage workspace plan | P1 | no | — | `.agents/notes/plans/multipackage-workspace.md` | Approval deferred · Issue #319 · Needs maintainer approval — do not implement until approved |
| 148. Provide DOCKFLOW_MCP_TOKEN in .env | P1 | no | — | Dockflow `.env` | Keys stay out of chat · Issue #315 · Needs maintainer approval — do not implement until approved |
| 149. Decide dev branch protection future | P1 | no | — | `.dev/scripts/branch-protection.ts` | Direct-push dev is current; protection revisit later · Issue #910 · Needs maintainer approval — do not implement until approved |
| 150. Decide WIP cap number | P1 | no | — | `.dev/scripts/dispatch.ts` | Production capped by landing rate meanwhile · Issue #911 · Needs maintainer approval — do not implement until approved |
| 151. Decide the second coordinator merge publish delete gates | P1 | no | — | the second coordinator connection | Issue #318 · Needs maintainer approval — do not implement until approved |
| 152. Decide frozen private-agents access | P1 | no | — | the second coordinator connection | Issue #318 · Needs maintainer approval — do not implement until approved |
| 153. Approve DarkFactory install PR | P1 | no | — | PR #886, `.darkfactory/` | External PR, maintainer approves any outside PR; held, not merged · Issue #391 · Needs maintainer approval — do not implement until approved |
| 154. Approve deep links D2 write confirmation | P2 | no | — | `.agents/notes/plans/custom-links.md` | Review complete, always confirm recommended · Issue #507 · Needs maintainer approval — do not implement until approved |
| 155. Approve deep links D1 native scheme dependency | P2 | no | — | `.agents/notes/plans/custom-links.md` | Review complete, HTTPS first recommended · Issue #507 · Needs maintainer approval — do not implement until approved |
| 156. Approve deep links D3 signed share links | P2 | no | — | `.agents/notes/plans/custom-links.md` | Review complete, defer until invite rethink settles · Issue #507 · Needs maintainer approval — do not implement until approved |
| 157. Provide Google OAuth client in .env | P3 | no | — | Dockflow `.env` | Keys stay out of chat · Issue #315 · Needs maintainer approval — do not implement until approved · Deferred |
| 158. Approve Apple sign-in developer account | P3 | no | — | Dockflow `.env` | Keys stay out of chat · Issue #315 · Needs maintainer approval — do not implement until approved · Deferred |
| 159. Approve verified HTTPS domain for Apple | P3 | no | — | Dockflow `.env` | Keys stay out of chat · Issue #315 · Needs maintainer approval — do not implement until approved · Deferred |
| 160. Provide Apple signing secrets | P3 | no | — | `.github/workflows/release.yml`, `apps/native/` | Unsigned releases are the current route · Issue #338 · Needs maintainer approval — do not implement until approved · Deferred |
| 161. Provide Windows signing secrets | P3 | no | — | `.github/workflows/release.yml`, `apps/native/` | Unsigned releases are the current route · Issue #338 · Needs maintainer approval — do not implement until approved · Deferred |
| 162. Approve Project Management app plan | P3 | no | — | `.agents/notes/requirements/project-management.md`, `.agents/notes/plans/project-management.md` | 0 checked 175 open, 12 slices · Issue #300 · Needs maintainer approval — do not implement until approved · Deferred |
| 163. Approve game-dev D1 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/requirements/game.md` | 0 checked 59 open · Issue #302 · Needs maintainer approval — do not implement until approved · Deferred |
| 164. Approve game-dev D2 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/requirements/game.md` | 0 checked 59 open · Issue #302 · Needs maintainer approval — do not implement until approved · Deferred |
| 165. Approve game-dev D3 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/requirements/game.md` | 0 checked 59 open · Issue #302 · Needs maintainer approval — do not implement until approved · Deferred |
| 166. Approve game-dev D4 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/requirements/game.md` | 0 checked 59 open · Issue #302 · Needs maintainer approval — do not implement until approved · Deferred |
| 167. Approve game-dev D5 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/requirements/game.md` | 0 checked 59 open · Issue #302 · Needs maintainer approval — do not implement until approved · Deferred |
| 168. Approve game-dev D6 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/requirements/game.md` | 0 checked 59 open · Issue #302 · Needs maintainer approval — do not implement until approved · Deferred |
| 169. Approve game-dev D7 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/requirements/game.md` | 0 checked 59 open · Issue #302 · Needs maintainer approval — do not implement until approved · Deferred |
| 170. Approve game-dev D8 decision | P3 | no | — | `.agents/notes/plans/game-dev.md`, `.agents/notes/requirements/game.md` | 0 checked 59 open · Issue #302 · Needs maintainer approval — do not implement until approved · Deferred |
