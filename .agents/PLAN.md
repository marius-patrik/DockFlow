---
title: Dockflow PLAN
canonical: .agents/PLAN.md
symlink: PLAN.md
sections: [TODO, BACKLOG, DECISIONS]
self-maintaining: true
rows: 657
updated: 2026-12-30
---

# PLAN — Dockflow

`.agents/PLAN.md` is the canonical work list. TODO, BACKLOG and DECISIONS are sections in this one file; each section contains only its table. All rules, context and orchestration live in this frontmatter, the first section of the file. Product requirements live in `.agents/PRD.md`; rules and conventions live in `.agents/AGENTS.md`.

**Self-maintaining:** every slice/agent completion, merge, new request, decision and orchestration change updates this file in the same change — row status/counts/branch, section placement, and this frontmatter when rules or orchestration change.

**Efficiency:** frozen closable batch of 16 via `bun run efficiency batch`; collision partition by domain/files, one Percy + one Annie coordinator, claims outside PLAN (`bun run efficiency claim/checkpoint/release`), slices do not edit PLAN and integrator updates PLAN once per landed batch; slice contract one closable unit + 30–45m checkpoint + `bun run preflight -- --push`; Related things belong on the same branch: a branch is one related change with atomic commits on it, merged when done — not a branch per row, theme, checkbox or micro-slice. Related commits go on the same branch because they are related, full stop; branch count is merge debt. WIP 16/10/6 from first-pass/held (`bun run efficiency metrics`: rows/h, first-pass, held age, slice/branch median, rework, CI, TODO delta); daemon parallel-forecasts, serial-merges, auto-biome-fixes, first-error held reasons. Report every check, not quiet.

**Orchestration:** TODO holds everything except editor parity checklist work and explicitly later work (companion browser extension, hosted instance, dual licence): fixes, audits, infra, landing, verification, completion/repair of already-implemented surfaces and all other planned implementation. Editor parity checklist rows and explicitly later rows live in BACKLOG. DECISIONS holds approval-gated and not-agent-closable rows only: anything that is not agent-closable is a decision (maintainer judgement or ceremony, host flip or live-host run, live key or auth, dependency approval); TODO holds agent-closable work, and a partially closable row keeps its agent part in TODO with its gated remainder as a DECISIONS row naming the exact blocker. Current state: CI proves each dev push; the live client serves from the configured serving host over Tailscale, auto-updates to `dev`, and verifies signed-in across all 24 panels with a clean console. Client exit criteria: serving host up, health green, sign-in works, panels render signed in, console clean, default layout/Appearance/Preferences/omnibar/sidebar correct. Active: yes only on TODO rows with a live branch/agent. Work partitions by files across agents/VMs with a single integrator for merge order; `dev` integrates by direct-push batches (`bun run land`, speculative by default, our own batcher/integrator), and pull requests serve `dev`→`main` promotion, external contributions and risky schema/auth/dependency/gate changes; external PRs merge only with the maintainer's approval. Done means merged to `dev`, dev green, live client verified panel by panel, PLAN row updated/removed, branch/worktree cleaned, local branches matching GitHub. Local `bun run preflight` runs before push. Release: `main` promotion on demand with green CI, semver parts sum to total commit count (6347 = 3.6340.4), major on main promotion, minor/patch by PR tag, versions only grow. Product rules: form follows function; everything configurable through general mechanisms — one setting/token on every surface, and a setting that changes nothing is a bug; Appearance owns appearance settings, Preferences and Agent are the user-visible names; the host selector lives in the account menu, the location selector and chevron sit in the omnibar in the titlebar after the separator followed by the global toolbar, apps use the global toolbar (their own toolbar appears when the global toolbar is unplaced), and app search inputs have their own preference separate from the omnibar; self-hosting is primary and the server runs anywhere, a hosted instance is future BACKLOG work; AGPL-3.0 now with a dual-licence option later, public repo, unsigned releases are the current route; GitHub sign-in supports all options (own OAuth public client_id, PAT, gh device flow) and Google/Apple sign-in is deferred; Cordis and multipackage programme approved 2026-12-29: adopt Cordis exact-pinned behind a facade after spike, runtime user-editable drop-in plugins in `.data` from the start with no marketplace/sandbox/signing gate, folder dictates availability with install-level plus per-account enable/disable/reorder load order, generated index plus persisted state, Bun isolated linker, strangler extraction riding other work making each app a plugin while extracting, packages private with publishable-clean exports; deep links are `dockflow://` action/resource links against the current host with no host in the link, native plus web-client handler where the browser allows, write confirmation setting default on, signed share links deferred until the invite/host-login rethink; host update manifests reuse the shipped client updater CI-secret key; auto-update defaults decided 2026-12-30 (stable default channel, auto-update on, dev/insider opt-in only, `update.channel: none` wins); Project Management and game-dev approval is deferred in DECISIONS; language packs (runtime-editable locale files, compile-free) are TODO work in sequence; the companion browser extension is BACKLOG; anyone invites get a rethink with host login as the gate; DB foundations wiring is TODO work in sequence; editor parity checklist work, the companion browser extension, hosted instance and dual licence stay in BACKLOG; passkey enrolment and verification are optional DECISIONS ceremonies. Quality rules: CI requires defect counts at zero and tests assert positive behaviour; size limits warn only and one function per file is the convention; measured numbers are reported as measured; smoke tests run the app in a container in CI and UI changes carry screenshots; fail-closed behaviour with honest not-done reporting, server-authoritative human/agent parity, keyboard-dense interaction, commercial polish, plain PostgreSQL, at most three adjustable icon sizes, every UI value adjustable, canonical source projections; theme and responsive layout are user/design choices in a desktop-style app. Secrets: per-user API keys live in Keychain encrypted per user and `.env` holds server secrets only. Coordinators dispatch subagents, subagents build, and one designated integrator integrates `dev`.

**Answering:** a todo/backlog/decisions answer reads the complete PLAN file and presents the relevant section or sections in full.

**Format:** one row is one task.  Item (number merged in, `1. Name`) | Priority | Active | Branch | Files | Status/counts. Priority is P0 critical/blocking now, P1 high, P2 normal, P3 later/deferred. Active is yes only with live evidence: Branch names an existing branch/worktree carrying the item, or Status/counts links its open PR; otherwise Active is no and Branch is — (gate-enforced). Row numbers are sequential position 1..N in file order across TODO, BACKLOG and DECISIONS; every add/remove/move/reorder renumbers in the same change (`bun run plan:renumber`), and the merge-artefacts gate enforces 1..N. Parity counts are checked/open from the checklists.

**Order:** rows read in execution order within each section: priority band first (P0, then P1, P2, P3), then dependency and efficiency sequence inside the band — unblockers before the work they unblock, design verification before wiring, near-complete slices before fresh starts, programme groups kept together so one agent keeps context and file ownership, and separate tracks (museic) at the end of their band as a parallel lane that never blocks Dockflow. TODO sequence: gate audits by rule family, DB constituents in dependency order, production serving and image fidelity constituents, plugin extraction per plugin, core extraction per import domain, UUIDv7 expand per table group; then P2 language/RTL constituents and collaboration enablers; then P3 anyone constituents. BACKLOG sequence: editor parity constituents by app in checklist section order (PCB, Music, CAD, Vector, Document, VS Code, Slide, Sheet, then Video, Image, 3D), Repository endpoint tasks, MIDI constituents, then browser extension, hosted instance and dual licence. DECISIONS sequence: production-grade human run (P0); host flips, live-host runs, maintainer auth and dependency approval, then governance (P1); museic signing and iPhone check, then signed share links deferred pending the invite rethink (P2); live key, invite mechanism decision and passkey ceremonies, then deferred sign-in/signing/Project Management/game-dev (P3). A new or moved row inserts at its sequence position, not at the end, and renumbers in the same change.

**Sections:** TODO = agent-closable work that is not editor parity checklist work or explicitly later work: fixes, audits, infra, landing, verification, completing/repairing already-implemented surfaces, and all other planned implementation, whatever its priority. BACKLOG = editor parity checklist work plus explicitly later work (companion browser extension, hosted instance, dual licence); each BACKLOG row carries the explicit marker `Editor parity checklist — BACKLOG` or `Later — BACKLOG` in Status/counts, Active: no, and the merge-artefacts gate enforces BACKLOG placement mechanically. DECISIONS = approval-gated rows plus anything that is not agent-closable; each such row names its exact blocker in Status/counts and carries the explicit marker `Needs maintainer approval — do not implement until approved` (approval) or `Not agent-closable — DECISIONS` (human/host/live gate), Active: no, gate-enforced. A partially closable row keeps its agent part in TODO and its gated remainder as a DECISIONS row. A decided or unblocked row moves to TODO (or BACKLOG when it is editor parity checklist or explicitly later work), or leaves the file, in the same change.

**Planning:** planning and research are P1 unless a P0 category above applies. Planning is active TODO work only while the plan is being written; once the plan is written and the remaining step is the maintainer's approval, the row carries the explicit marker `Needs maintainer approval — do not implement until approved` in Status/counts, moves to DECISIONS with Active: no (priority preserved), and the merge-artefacts gate enforces that placement mechanically. On approval the approval marker comes off and the row moves to TODO, or to BACKLOG when it is editor parity checklist or explicitly later work carrying a marker above, in the same change.

**Issues:** every open row links a GitHub issue in Status/counts (rows in one programme may share an issue); the issue carries exactly one `section/*` label per PLAN section its rows occupy (`section/todo`, `section/backlog`, `section/decisions`) + the highest `priority/*` of its rows, plus `needs-maintainer-approval` exactly when any row is approval-gated, and its body lists its current PLAN rows. Open issues and PLAN-referenced issues are the same set: an open issue with no PLAN row is stale and closes done/duplicate/superseded with evidence, and a PLAN row never references a closed issue (reopen it or remap the row in the same change).

**Updates:** every slice/agent completion, merge, new request and decision updates the owning PLAN row in the same change. The merge driver (`.dev/scripts/todo-merge-driver.ts`, `.gitattributes`) merges rows by item and renumbers 1..N, and the merge-artefacts gate enforces section placement and sequential numbers.

**Counts:** 657 open rows = 92 TODO + 529 BACKLOG + 36 DECISIONS. One row is one task: no umbrella rows, no programme rows, no consolidated rows — a row names one deliverable one agent can finish and verify in hours; anything bigger explodes into its constituent tasks in the same change. Checklist work explodes by checklist section group with at most 12 open boxes per row, stated in Status/counts; the merge-artefacts gate refuses umbrella markers (remaining checklist sections, full parity, programme rows), open-box counts over 12, and rows without an issue link. Item titles are one short task name (gate: at most 72 characters, no semicolon list); detail lives in Status/counts.

## TODO


| Item | Priority | Active | Branch | Files | Status/counts |

|---|---|---|---|---|---|

| 1. Audit configurability and dead-setting gates | P0 | yes | `agent/annie-even-2-4` | `.dev/tests/`, `.agents/AGENTS.md` | every visual/behavioural value configurable through settings schema + theme registry; dead settings are bugs; mechanism where mechanical, judgement where semantic · Issue #577 |

| 2. Audit highlight button and icon token gates | P0 | no | — | `.dev/tests/`, `.agents/AGENTS.md` | one highlight token, one button system, three icon sizes on every surface; scanner gates, no source-snippet pins · Issue #577 |

| 3. Audit source-snippet test pins | P0 | no | — | `.dev/tests/`, `.agents/AGENTS.md` | replace exact snippet pins by behavioural, registry or output tests class by class; general scanners stay · Issue #577 |

| 4. Audit catalogue floor tests | P0 | no | — | `.dev/tests/`, `.agents/AGENTS.md` | exact ID sets, uniqueness and handler resolution instead of length floors · Issue #577 |

| 5. Audit silent catch and fire-and-forget | P0 | no | — | `.dev/tests/`, `.agents/AGENTS.md` | empty catches and void promises surface errors or carry a reason; gate zero per triaged scope · Issue #577 |

| 6. Audit localStorage account scoping | P0 | no | — | `.dev/tests/`, `.agents/AGENTS.md` | every key scoped per account with Postgres mirror; raw-write gate · Issue #577 |

| 7. Audit landing and queue gates | P0 | no | — | `.dev/tests/`, `.agents/AGENTS.md` | serial integrator direct-push, explicit enqueue, held/conflict handling, branch/worktree cleanup automation · Issue #577 |

| 8. Audit docs positive-only artefacts | P0 | no | — | `.dev/tests/`, `.agents/AGENTS.md` | PLAN, PRD, AGENTS, README, notes and plans state current facts and next actions; judgement audit, no string gate · Issue #577 |

| 9. Audit performance and lag gates | P0 | no | — | `.dev/tests/`, `.agents/AGENTS.md` | input latency first; geometry probe and headless verification assert shell spacing and panel render · Issue #577 |

| 10. Audit verification and smoke gates | P0 | no | — | `.dev/tests/`, `.agents/AGENTS.md` | smoke tests run the app in a container in CI; UI changes carry screenshots; tests assert positive behaviour · Issue #577 |

| 11. DB tenant unit and nodes identity table | P1 | yes | `agent/slot-14-todo-db-schema-principles` | `.agents/requirements/database.md` | 2 open · personal + shared workspaces as tenant unit, unified nodes identity; schema landed, flip verification remains; §23 sketch folds in here · Issue #224 |

| 12. DB subtype tables for documents and sheets | P1 | no | — | `.agents/requirements/database.md` | 3 open · 1:1 subtype tables keyed by node_id, documents plaintext projection, sheets/sheet_tabs/cells sparse projection · Issue #224 |

| 13. DB remove polymorphic entity references | P1 | no | — | `.agents/requirements/database.md` | 2 open · no (entity_type, entity_id) references; comments/shares/versions/tags/search FK to nodes.id · Issue #224 |

| 14. DB unique sibling names and namespaces | P1 | no | — | `.agents/requirements/database.md` | 2 open · partial unique index on live sibling names; Postgres namespaces for privilege boundaries · Issue #224 |

| 15. DB fractional order keys for ordered rows | P1 | no | — | `.agents/requirements/database.md` | 1 open · stable row/col order keys; same trick for playlists, kanban, layers, pins · Issue #224 |

| 16. DB media assets and derivatives tables | P1 | no | — | `.agents/requirements/database.md` | 1 open · media_assets unified metadata, media_derivatives, jobs · Issue #224 |

| 17. DB CAD and git metadata tables | P1 | no | — | `.agents/requirements/database.md` | 2 open · cad_projects subtype with extracted metadata; git_repos + git_refs mirrored in Postgres · Issue #224 |

| 18. DB chat participants table | P1 | no | — | `.agents/requirements/database.md` | 1 open · conversation_participants with role, last_read_seq, muted · Issue #224 |

| 19. DB files domain nodes and file_versions | P1 | no | — | `.agents/requirements/database.md` | 1 open · nodes kind=file/folder plus file_versions; workspace files leave path-string references · Issue #224 |

| 20. DB settings and layouts as named rows | P1 | no | — | `.agents/requirements/database.md` | 2 open · user_settings per-key rows + workspace_settings; layouts named rows with schema_version + version · Issue #224 |

| 21. DB node_shares sharing model | P1 | no | — | `.agents/requirements/database.md` | 1 open · node_shares subject/role/expiry plus share_links with hashed tokens · Issue #224 |

| 22. DB async export and erasure jobs | P1 | yes | `agent/db-7-8-16-closable` | `.agents/requirements/database.md` | workspace export/erasure as async jobs with idempotency workspace-scope; queued slice `agent/db-7-8-16-closable` 7894de9c2 · Issue #224 |

| 23. DB outbox_deliveries composite tenant FK | P1 | yes | `agent/slot-1-todo-outbox-deliveries-match` | `.agents/requirements/database.md` | outbox MATCH SIMPLE held slice `agent/slot-1-todo-outbox-deliveries-match` 90e72a30b; sole blocked composite-FK child · Issue #224 |

| 24. DB tenant RLS policies for tenant tables | P1 | yes | `agent/rows-9-18-47-tenant-rls-shard` | `.agents/requirements/database.md` | tenant-table RLS policies prepared agent-side; held slice `agent/rows-9-18-47-tenant-rls-shard` dc1b0575b; live flip is the DECISIONS RLS row · Issue #224 |

| 25. DB specialised indexes per domain | P1 | yes | `agent/annie-even-10-12` | `.agents/requirements/database.md`, `.dev/scripts/db-audit.ts` | 1 open · GIN tsvector/JSONB/arrays/pg_trgm, GiST ranges/ltree, BRIN append-only, HNSW vectors with their domains; workspace_id-first gate landed · Issue #224 |

| 26. DB hybrid lexical semantic search fusion | P1 | no | — | `.agents/requirements/database.md` | 2 open · Reciprocal Rank Fusion in one SQL query; pgvector operational notes (iterative scans, maintenance_work_mem, fixed dimension) · Issue #224 |

| 27. DB blob upload flow with outbox events | P1 | no | — | `.agents/requirements/database.md` | 1 open · presigned multipart, server verifies hash/size, version row + outbox event for scan/thumbnail/transcode/waveform/index · Issue #224 |

| 28. DB blob derivatives idempotent jobs | P1 | no | — | `.agents/requirements/database.md` | 2 open · media_derivatives recipe-versioned idempotent jobs; orphan-blob GC grace period and trash expiry lifecycle · Issue #224 |

| 29. DB migrator and app role separation | P1 | no | — | `.agents/requirements/database.md` | 2 open · custom SQL migrations for RLS/triggers/extensions/concurrent indexes; migrator owns tables, app role non-owner NOBYPASSRLS · Issue #224 |

| 30. DB kind-panel delete routes to trash | P1 | yes | `agent/slot-11-todo-17-db-soft-delete` | `.agents/requirements/database.md` | nodes trash API + Trash dialog + purge cascade landed; kind panels delete into trash · Issue #224 |

| 31. DB live-only partial unique indexes | P1 | no | — | `.agents/requirements/database.md` | 1 open · partial unique indexes for live-only uniqueness with ON CONFLICT predicates at call sites · Issue #224 |

| 32. DB write scaling writers and job queue | P1 | yes | `agent/annie-even-18-20` | `.agents/requirements/database.md` | 1 open · batched doc-update persistence, COPY bulk import, unlogged staging, SKIP LOCKED job queue · Issue #224 |

| 33. DB shard-readiness invariants ratchet | P1 | no | — | `.agents/requirements/database.md` | 1 open · workspace_id on every row + composite FKs; ratchet in db-audit only shrinks, stale entries fail · Issue #224 |

| 34. DB multi-instance routing and presence | P1 | no | — | `.agents/requirements/database.md` | 1 open · sticky routing by node_id or Redis pub/sub; presence over WS only · Issue #224 |

| 35. DB MCP OAuth grants | P1 | no | — | `.agents/requirements/database.md` | 1 open · short access tokens, rotating refresh with reuse detection, hashed storage · Issue #224 |

| 36. DB cursor pagination on list APIs | P1 | no | — | `.agents/requirements/database.md` | 1 open · keyset pagination on remaining list APIs; optimistic version on editable resources · Issue #224 |

| 37. DB PITR WAL archiving setup | P1 | no | — | `.agents/requirements/database.md` | 2 open · RPO/RTO/retention promise written; physical base backups + continuous WAL archiving, pg_dump logical only · Issue #224 |

| 38. DB archive monitoring and restore drills | P1 | no | — | `.agents/requirements/database.md` | 2 open · pg_stat_archiver failure alerts; scheduled restore drills to isolated host with acceptance queries · Issue #224 |

| 39. DB object storage recovery consistency | P1 | no | — | `.agents/requirements/database.md` | 2 open · versioning/lifecycle/replication; DB and blob store recoverable to a consistent point; per-workspace export/erasure tested like restores · Issue #224 |

| 40. DB workspace backfill cross-tenant smoke | P1 | yes | `agent/slot-9-todo-db-workspace-backfill-b` | `packages/client/src/db/workspace-schema.ts`, `packages/server/src/workspace-rls.ts` | cross-tenant real-Postgres smoke + registry-classification gate on branch; 26 registry tables backfilled/stamped, validated NOT-NULL CHECK on 24 contract tables · Issue #322 |

| 41. Production serving mode build and serve check | P1 | yes | `agent/annie-even-22-24` | `.dev/ops/ensure-stack.sh`, `.dev/ops/defaults.sh`, `.dev/ops/systemd/` | DOCKFLOW_SERVING_MODE=production builds client before touching units, API serves dist/ same-origin, setup check fails closed; live host run is the DECISIONS row · Issue #341 |

| 42. Production backup restore drill in setup | P1 | no | — | `.dev/ops/ensure-stack.sh`, `.dev/ops/systemd/` | backup/restore on dev (merged PR 446); PITR retention positive, timer enable verified, render fails on unrendered placeholders · Issue #341 |

| 43. Image HEIC gain-map composition | P1 | yes | `agent/annie-even-30` | `packages/server/src/image-decoders.ts`, `.dev/tests/unit/image-decoders.test.ts` | HEIC gain-map composition in decode path with fidelity contract · Issue #329 |

| 44. Image EXR float headroom preservation | P1 | no | — | `packages/server/src/image-decoders.ts`, `.dev/tests/unit/image-decoders.test.ts` | EXR float headroom through decode; JXL/EXR 16-bit PNG and RAW 16-bit TIFF landed on branch · Issue #329 |

| 45. Image document model bit depth | P1 | no | — | `packages/server/src/image-decoders.ts`, `.dev/tests/unit/image-decoders.test.ts` | 8-bit document model is the named remaining fidelity loss; widen document model or state the loss per format · Issue #329 |

| 46. Extract slide plugin package | P1 | yes | `agent/annie-even-36` | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/slide package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 47. Extract image plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/image package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 48. Extract vector plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/vector package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 49. Extract 3d plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/3d package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 50. Extract cad plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/cad package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 51. Extract pcb plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/pcb package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 52. Extract music plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/music package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 53. Extract video plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/video package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 54. Extract forge plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/forge package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 55. Extract git plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/git package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 56. Extract explorer plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/explorer package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 57. Extract code plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/code package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 58. Extract browser plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/browser package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 59. Extract agent plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/agent package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 60. Extract database plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/database package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 61. Extract keychain plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/keychain package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 62. Extract remote plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/remote package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 63. Extract preferences plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/preferences package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 64. Extract appearance plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/appearance package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 65. Extract terminal plugin package | P1 | no | — | `.agents/plans/multipackage-workspace.md`, `.agents/plans/cordis-plugin-system.md` | strangler extraction: plugins/terminal package with manifest, components + functions, shell closure into packages/lib, host registry for session/server API; core boots with the plugin absent · Issue #319 |

| 66. Extract resourcepacks as packages | P1 | no | — | `.agents/plans/multipackage-workspace.md` | each resourcepack (dockflow, vscode, macos, windows, windows-xp, claude, chatgpt, zed) its own package with own translations · Issue #319 |

| 67. Plugin runtime drop-ins from .data folder | P1 | no | — | `.data/`, `.agents/plans/cordis-plugin-system.md` | user-editable drop-in plugins from .data, no marketplace/sandbox/signing gate; install-level plus per-account enable/disable/reorder load order · Issue #570 |

| 68. Move illustrator functions out of client | P1 | yes | `agent/annie-even-38-40` | packages/ | 108 server imports of client illustrator lib; canonical home in plugin/lib with shims · Issue #206 |

| 69. Move blender functions out of client | P1 | no | — | packages/ | 102 server imports of client blender lib; canonical home in plugin/lib with shims · Issue #206 |

| 70. Move document functions out of client | P1 | no | — | packages/ | 93 server imports of client document lib; canonical home in plugin/lib with shims · Issue #206 |

| 71. Move kicad functions out of client | P1 | no | — | packages/ | 80 server imports of client kicad lib; canonical home in plugin/lib with shims · Issue #206 |

| 72. Move cad functions out of client | P1 | no | — | packages/ | 75 server imports of client cad lib; canonical home in plugin/lib with shims · Issue #206 |

| 73. Move db schema ownership to server package | P1 | no | — | packages/ | 221 server imports of client db; schema + migrations live in packages/server, client imports types only · Issue #206 |

| 74. Move shared lib helpers to lib package | P1 | no | — | packages/ | omit-undefined, service-keys, host-types, tailscale, github and panel-ux helpers canonical in @dockflow/lib; import-boundaries gate holds the line · Issue #206 |

| 75. UUIDv7 expand music catalogue tables | P1 | yes | `agent/annie-even-42-44` | packages/client/src/db/tables/ | music_tracks, music_playlists, music_history, music_stations, music_follows, music_blocks, music_acquisitions, music_reports: uuid_id + backfill + dual-write; contract phase is the DECISIONS row · Issue #305 |

| 76. UUIDv7 expand music podcast share tables | P1 | no | — | packages/client/src/db/tables/ | music_podcasts, music_podcast_episodes, music_podcast_bookmarks, music_shares, music_share_likes, music_share_comments: uuid_id + backfill + dual-write; contract phase is the DECISIONS row · Issue #305 |

| 77. UUIDv7 expand browser tables | P1 | no | — | packages/client/src/db/tables/ | browser_bookmarks, browser_downloads, browser_history: uuid_id + backfill + dual-write; contract phase is the DECISIONS row · Issue #305 |

| 78. UUIDv7 expand video tables | P1 | no | — | packages/client/src/db/tables/ | video_bookmarks, video_library_items, video_playlists: uuid_id + backfill + dual-write; contract phase is the DECISIONS row · Issue #305 |

| 79. UUIDv7 expand document design tables | P1 | no | — | packages/client/src/db/tables/ | document_states, illustrator_documents, presentations, sheet_workbooks, diagrams: uuid_id + backfill + dual-write; diagrams expand landed (migration 0023); contract phase is the DECISIONS row · Issue #305 |

| 80. UUIDv7 expand cad blender pdf tables | P1 | no | — | packages/client/src/db/tables/ | cad_designs, blender_scenes, pdf_annotations: uuid_id + backfill + dual-write; contract phase is the DECISIONS row · Issue #305 |

| 81. UUIDv7 expand account infra tables | P1 | no | — | packages/client/src/db/tables/ | conversations, db_connections, ssh_hosts, clipboard_items: uuid_id + backfill + dual-write; contract phase is the DECISIONS row · Issue #305 |

| 82. RTL logical properties shell chrome | P2 | yes | `agent/annie-even-54-56` | `.agents/plans/language-pack-format.md`, `.dev/tests/unit/logical-properties-audit.test.ts` | titlebar, sidebar, statusbar, omnibar, menus convert physical utilities to logical; audit gate scope grows surface by surface · Issue #301 |

| 83. RTL logical properties panels | P2 | no | — | `.agents/plans/language-pack-format.md`, `.dev/tests/unit/logical-properties-audit.test.ts` | panel chrome and sidebars convert; canvas/editor surfaces stay physical by design · Issue #301 |

| 84. RTL logical properties dialogs and forms | P2 | no | — | `.agents/plans/language-pack-format.md`, `.dev/tests/unit/logical-properties-audit.test.ts` | dialogs, forms, settings surfaces convert; live RTL pack check at the end · Issue #301 |

| 85. Language pack payload and ICU formats | P2 | no | — | `.agents/plans/language-pack-format.md`, `.dev/tests/unit/logical-properties-audit.test.ts` | runtime-editable locale files, compile-free; ICU message format and plural rules · Issue #301 |

| 86. Language pack distribution and loading | P2 | no | — | `.agents/plans/language-pack-format.md`, `.dev/tests/unit/logical-properties-audit.test.ts` | pack discovery, loading, fallback chain; RTL script table landed · Issue #301 |

| 87. Diagram cursors server relay | P2 | yes | `agent/annie-even-54-56` | `packages/client/src/lib/diagram-cursors/` | server relay beyond BroadcastChannel for real-time cursors; parse/upsert/prune/colour/initials tested on branch · Issue #206 |

| 88. Diagram cursors two-window verification | P2 | no | — | `packages/client/src/lib/diagram-cursors/` | live two-window verification of cursor presence, colour and initials · Issue #206 |

| 89. Deep links copy-link affordances | P2 | yes | `agent/annie-even-48-50` | `.agents/plans/custom-links.md`, `packages/client/src/lib/deep-links/` | dockflow:// + https /link/ resolve against current host, no host in link; copy-link affordances on resources · Issue #507 |

| 90. Deep links installed-app verification | P2 | no | — | `.agents/plans/custom-links.md`, `apps/native/` | installed-app + live-browser verification of native scheme registration and web handler fallback · Issue #507 |

| 91. Anyone per-account SSH home | P3 | yes | `agent/percy-odd-25-61` | `.agents/plans/anyone-ssh-and-invites.md`, `packages/server/src/hosts/` | per-account SSH config/known_hosts/keys, no server identity; contract in anyone-ssh-and-invites plan · Issue #275 |

| 92. Anyone invite link implementation | P3 | no | — | `.agents/plans/anyone-ssh-and-invites.md`, `packages/server/src/workspaces.ts` | invite links admit sign-up + join workspace behind host-login gate; hashed single-use expiring tokens · Issue #275 |

## BACKLOG


| Item | Priority | Active | Branch | Files | Status/counts |

|---|---|---|---|---|---|

| 93. PCB: Project model and files parity | P2 | no | — | `.agents/requirements/kicad.md` | 26 checked 4 open · section 'Project model and files' in `.agents/requirements/kicad.md` · covers: Legacy formats read: `.pro`, `.sch`, `.brd`, `.lib`, `.dcm`, `.mod`; Legacy project migration to current formats with report; Open project from workspace file tree, omnibar, and recent list · Editor parity checklist — BACKLOG · Issue #290 |

| 94. PCB: Versioning and collaboration parity | P2 | no | — | `.agents/requirements/kicad.md` | 6 checked 2 open · section 'Versioning and collaboration' in `.agents/requirements/kicad.md` · covers: Co-authoring presence: cursors, selections, active sheet/layer; Comment pins on schematic and board with threads · Editor parity checklist — BACKLOG · Issue #290 |

| 95. PCB: Symbols parity | P2 | no | — | `.agents/requirements/kicad.md` | 20 checked 1 open · section 'Symbols' in `.agents/requirements/kicad.md` · covers: Field text properties: font, size, bold/italic, justify, colour · Editor parity checklist — BACKLOG · Issue #290 |

| 96. PCB: Wires, buses, and connections parity | P2 | no | — | `.agents/requirements/kicad.md` | 14 checked 1 open · section 'Wires, buses, and connections' in `.agents/requirements/kicad.md` · covers: Connection graph recomputed incrementally on every edit (server) · Editor parity checklist — BACKLOG · Issue #290 |

| 97. PCB: Fields, BOM, and variants parity | P2 | no | — | `.agents/requirements/kicad.md` | 9 checked 2 open · section 'Fields, BOM, and variants' in `.agents/requirements/kicad.md` · covers: Variant-aware BOM, pick-and-place, and schematic PDF; Datasheet links open in Dockflow Browser tab · Editor parity checklist — BACKLOG · Issue #290 |

| 98. PCB: Schematic outputs parity | P2 | no | — | `.agents/requirements/kicad.md` | 13 checked 1 open · section 'Schematic outputs' in `.agents/requirements/kicad.md` · covers: Export netlist (§2 netlist) and BOM (§2 fields) from toolbar · Editor parity checklist — BACKLOG · Issue #290 |

| 99. PCB: Symbol Editor parity | P2 | no | — | `.agents/requirements/kicad.md` | 17 checked 9 open · section '3. Symbol Editor' in `.agents/requirements/kicad.md` · covers: Graphics: lines, rectangles, circles, arcs, polygons, Bézier, text; Filled shapes (foreground/background/no fill), line width/style; Pin placement: name, number, electrical type, graphic style · Editor parity checklist — BACKLOG · Issue #290 |

| 100. PCB: Footprint Editor parity | P2 | no | — | `.agents/requirements/kicad.md` | 18 checked 7 open · section '4. Footprint Editor' in `.agents/requirements/kicad.md` · covers: Pad placement: SMD, through-hole, edge connector, NPTH, aperture; Custom pad shapes from graphic polygon primitives; Graphic items on silk, fab, courtyard, assembly, user layers · Editor parity checklist — BACKLOG · Issue #290 |

| 101. PCB: Placement parity | P2 | no | `agent/annie-even-64-66` | `.agents/requirements/kicad.md` | 15 checked 1 open · section 'Placement' in `.agents/requirements/kicad.md` · covers: Move, drag (with connected tracks), rotate (any angle), flip side · slice: connected-track drag engine + kicad.placement.dragConnected; canvas drag wiring remains · Editor parity checklist — BACKLOG · Issue #290 |

| 102. PCB: Routing parity | P2 | no | — | `.agents/requirements/kicad.md` | 20 checked 4 open · section 'Routing' in `.agents/requirements/kicad.md` · covers: Track segment/chain selection, width edit, layer edit; Drag track segment / corner (45° drag), drag via with tracks; Delete track segment / chain / net; unroute selected · Editor parity checklist — BACKLOG · Issue #290 |

| 103. PCB: DRC and board analysis parity | P2 | no | `agent/annie-even-64-72-r2340` | `.agents/requirements/kicad.md` | 8 checked 7 open · section 'DRC and board analysis' in `.agents/requirements/kicad.md` · covers: Run DRC: marker list, severity filter, click-to-locate, zoom; Checks: courtyard overlap, silk over copper, text height/thickness; Checks: diff pair gap/length, length/skew constraints · slice: layer scope + severity and annular/hole-to-hole/physical/text/thermal/min-spokes/disallow DRC constraints · Editor parity checklist — BACKLOG · Issue #290 |

| 104. PCB: PCB canvas and navigation part 1 parity | P2 | no | — | `.agents/requirements/kicad.md` | 12 checked 12 open · section 'PCB canvas and navigation' in `.agents/requirements/kicad.md` · covers: Undo/redo with named history steps (PCB canvas); Copy/paste items, paste special (keep nets / new nets); Properties panel for selection with multi-edit · Editor parity checklist — BACKLOG · Issue #290 |

| 105. PCB: PCB canvas and navigation part 2 parity | P2 | no | — | `.agents/requirements/kicad.md` | 12 checked 4 open · section 'PCB canvas and navigation' in `.agents/requirements/kicad.md` · covers: Thermal relief and zone connection override per pad; Backdrilling / stub removal markers for high-speed vias; Solder mask expansion and paste aperture ratio per pad · Editor parity checklist — BACKLOG · Issue #290 |

| 106. PCB: 3D Viewer parity | P2 | no | — | `.agents/requirements/kicad.md` | 17 checked 1 open · section '6. 3D Viewer' in `.agents/requirements/kicad.md` · covers: Raytraced-quality render mode vs fast shaded mode · Editor parity checklist — BACKLOG · Issue #290 |

| 107. PCB: Simulation (SPICE) parity | P2 | no | — | `.agents/requirements/kicad.md` | 19 checked 2 open · section '7. Simulation (SPICE)' in `.agents/requirements/kicad.md` · covers: Probe placement on schematic (voltage/current/differential); Simulation directives as schematic text (`.tran`, `.ac`, …) · Editor parity checklist — BACKLOG · Issue #290 |

| 108. PCB: Import / Export parity | P2 | no | — | `.agents/requirements/kicad.md` | 9 checked 4 open · section '10. Import / Export' in `.agents/requirements/kicad.md` · covers: Import Altium project (`.PrjPcb`, `.SchDoc`, `.PcbDoc`); Import OrCAD / Allegro board (`.brd` via translator); Import CADSTAR, PADS, gEDA/Lepton, EasyEDA designs · Editor parity checklist — BACKLOG · Issue #290 |

| 109. PCB: Libraries and Content Manager parity | P2 | no | — | `.agents/requirements/kicad.md` | 14 checked 3 open · section '11. Libraries and Content Manager' in `.agents/requirements/kicad.md` · covers: Official KiCad symbol libraries bundled and searchable (slice 17: offi; Official KiCad footprint libraries bundled and searchable (slice 17: i; Official 3D model library linked to footprints (slice 17: footprint mo · Editor parity checklist — BACKLOG · Issue #290 |

| 110. PCB: Python Scripting, Plugins, and CLI parity | P2 | no | — | `.agents/requirements/kicad.md` | 12 checked 1 open · section '12. Python Scripting, Plugins, and CLI' in `.agents/requirements/kicad.md` · covers: Scripting access to design rules, net classes, and zones (slice 18: de · Editor parity checklist — BACKLOG · Issue #290 |

| 111. PCB: Customisation, Keyboard, Accessibility, i18n parity | P2 | no | — | `.agents/requirements/kicad.md` | 15 checked 4 open · section '13. Customisation, Keyboard, Accessibility, i18n' in `.agents/requirements/kicad.md` · covers: Keyboard-only operation of placement, routing, and dialogs; i18n: full EN strings for every panel, dialog, and message; i18n: full CS translation, reviewed terminology · Editor parity checklist — BACKLOG · Issue #290 |

| 112. PCB: File Formats and Round-Trip Fidelity parity | P2 | no | — | `.agents/requirements/kicad.md` | 11 checked 2 open · section '14. File Formats and Round-Trip Fidelity' in `.agents/requirements/kicad.md` · covers: UUIDs stable across open/save; sheet instance paths preserved; Files saved by Dockflow open in KiCad with zero errors · Editor parity checklist — BACKLOG · Issue #290 |

| 113. Music: Library — sources and ingestion parity | P2 | no | — | `.agents/requirements/music.md` | 18 checked 8 open · section 'Library — sources & ingestion' in `.agents/requirements/music.md` · covers: Watch folders for changes (add/remove/rename) with debounce; Upload audio files from client device to server library (resumable, ch; Import from Subsonic/Navidrome server (library mirror) · Editor parity checklist — BACKLOG · Issue #288 |

| 114. Music: Library residency — client device ⇄ server DB part 1 parity | P2 | no | `agent/annie-even-68-70` | `.agents/requirements/music.md` | 8 checked 12 open · section 'Library residency — client device ⇄ server DB' in `.agents/requirements/music.md` · covers: Tauri native folder source (dialog, fs watch, native paths per device); Server library source (uploaded files, Postgres catalogue + content-ad; Resumable chunked upload to server library with progress/cancel · slice: resumable chunked-upload engine + unified mixed-library rows; byte transport and panel wiring remain · Editor parity checklist — BACKLOG · Issue #288 |

| 115. Music: Library residency — client device ⇄ server DB part 2 parity | P2 | no | — | `.agents/requirements/music.md` | 8 checked 2 open · section 'Library residency — client device ⇄ server DB' in `.agents/requirements/music.md` · covers: Server quota/usage per account; client storage estimate display (slice; Unified source abstraction (scan/openRange/watch/writeTags capabilitie · Editor parity checklist — BACKLOG · Issue #288 |

| 116. Music: Catalogue search and acquisition parity | P2 | no | — | `.agents/requirements/music.md` | 10 checked 11 open · section 'Catalogue search & acquisition' in `.agents/requirements/music.md` · covers: Lyrics for catalogue tracks (LRCLIB synced, Genius metadata/link withi; Catalogue hit actions: stream free provider, YouTube match/embed, impo; Stream from free providers (Jamendo, Internet Archive, Audius) with li · Editor parity checklist — BACKLOG · Issue #288 |

| 117. Music: Formats and codecs parity | P2 | no | — | `.agents/requirements/music.md` | 17 checked 6 open · section 'Formats & codecs' in `.agents/requirements/music.md` · covers: Musepack/WavPack/TAK/TTA via server transcode; MIDI file playback (server synth to audio); Tracker modules (MOD/XM/IT/S3M) via server render · Editor parity checklist — BACKLOG · Issue #288 |

| 118. Music: Metadata and artwork parity | P2 | no | — | `.agents/requirements/music.md` | 29 checked 2 open · section 'Metadata & artwork' in `.agents/requirements/music.md` · covers: Read APE tags (slice 29: APE name mapping unit-tested; ffprobe does no; Artist bio/image fetch from MusicBrainz/Wikipedia (cached, attributed) · Editor parity checklist — BACKLOG · Issue #288 |

| 119. Music: Playback engine part 1 parity | P2 | no | — | `.agents/requirements/music.md` | 20 checked 12 open · section 'Playback engine' in `.agents/requirements/music.md` · covers: Pitch shift independent of speed (DJ/karaoke); Gapless playback (album-accurate, no silence inserted); Crossfade (0-12s, configurable curve) (slice 12: plan computes 2/5/8/1 · Editor parity checklist — BACKLOG · Issue #288 |

| 120. Music: Playback engine part 2 parity | P2 | no | — | `.agents/requirements/music.md` | 20 checked 2 open · section 'Playback engine' in `.agents/requirements/music.md` · covers: Bit-perfect/exclusive output where platform allows (Tauri); Sample-rate switching to match source (Tauri) · Editor parity checklist — BACKLOG · Issue #288 |

| 121. Music: Queue parity | P2 | no | — | `.agents/requirements/music.md` | 15 checked 1 open · section 'Queue' in `.agents/requirements/music.md` · covers: Queue survives panel close (playback is shell-level, not panel-bound) · Editor parity checklist — BACKLOG · Issue #288 |

| 122. Music: Now playing and player surfaces parity | P2 | no | — | `.agents/requirements/music.md` | 11 checked 8 open · section 'Now playing & player surfaces' in `.agents/requirements/music.md` · covers: Mini player bar (shell-level, always available when playing); Mini player window / picture-in-picture artwork player; Tray/menu-bar controls (Tauri) · Editor parity checklist — BACKLOG · Issue #288 |

| 123. Music: Lyrics parity | P2 | no | — | `.agents/requirements/music.md` | 13 checked 3 open · section 'Lyrics' in `.agents/requirements/music.md` · covers: Lyrics in mini player / PiP; Karaoke mode (large type, countdown, vocal reduction); Vocal reduction / instrumental via stem separation (server) · Editor parity checklist — BACKLOG · Issue #288 |

| 124. Music: Visualizers parity | P2 | no | — | `.agents/requirements/music.md` | 7 checked 6 open · section 'Visualizers' in `.agents/requirements/music.md` · covers: Particle/aurora WebGPU visualizer (slice 10: canvas aurora mode with b; MilkDrop-style preset visualizer (projectM-compatible presets); Visualizer fullscreen with auto-hide controls (slice 10: Now Playing f · Editor parity checklist — BACKLOG · Issue #288 |

| 125. Music: Library browsing parity | P2 | no | — | `.agents/requirements/music.md` | 25 checked 4 open · section 'Library browsing' in `.agents/requirements/music.md` · covers: Downloaded/offline section; Local files section distinct from remote sources; Infinite scroll / virtualised lists for 100k+ tracks · Editor parity checklist — BACKLOG · Issue #288 |

| 126. Music: Playlists parity | P2 | no | — | `.agents/requirements/music.md` | 20 checked 2 open · section 'Playlists' in `.agents/requirements/music.md` · covers: Import playlist from file/URL/text tracklist with matching report (sli; Playlist sharing link (read-only web view where exposed) · Editor parity checklist — BACKLOG · Issue #288 |

| 127. Music: Search and discovery part 1 parity | P2 | no | — | `.agents/requirements/music.md` | 5 checked 12 open · section 'Search & discovery' in `.agents/requirements/music.md` · covers: Global search (tracks, albums, artists, playlists, lyrics) (slice 15: ; Voice search where platform supports; Browse home (quick picks, jump back in, made for you, new releases fro · Editor parity checklist — BACKLOG · Issue #288 |

| 128. Music: Search and discovery part 2 parity | P2 | no | — | `.agents/requirements/music.md` | 5 checked 1 open · section 'Search & discovery' in `.agents/requirements/music.md` · covers: Search by humming/audio fingerprint upload (identify track) · Editor parity checklist — BACKLOG · Issue #288 |

| 129. Music: Artist/album enrichment parity | P2 | no | — | `.agents/requirements/music.md` | 8 checked 2 open · section 'Artist/album enrichment' in `.agents/requirements/music.md` · covers: Album review/ratings from free sources where licensed; Track popularity from own stats + scrobble services (slice 16: own-sta · Editor parity checklist — BACKLOG · Issue #288 |

| 130. Music: Podcasts and audiobooks parity | P2 | no | — | `.agents/requirements/music.md` | 10 checked 1 open · section 'Podcasts & audiobooks' in `.agents/requirements/music.md` · covers: Auto-download new episodes, retention rules (slice 41: checked retenti · Editor parity checklist — BACKLOG · Issue #288 |

| 131. Music: Radio and live streams parity | P2 | no | — | `.agents/requirements/music.md` | 9 checked 2 open · section 'Radio & live streams' in `.agents/requirements/music.md` · covers: Record radio stream to file (server, scheduled) (slice 42: scheduled r; Live concert streams from free sources (Internet Archive live music) · Editor parity checklist — BACKLOG · Issue #288 |

| 132. Music: Free and legal remote sources parity | P2 | no | — | `.agents/requirements/music.md` | 10 checked 4 open · section 'Free & legal remote sources' in `.agents/requirements/music.md` · covers: YouTube embed playback + auto-matched sources; download only via user-; Magnatune/CC catalogue sources pluggable via source plugins; Remote track add to playlist (stream reference) · Editor parity checklist — BACKLOG · Issue #288 |

| 133. Music: Recommendations and stats parity | P2 | no | — | `.agents/requirements/music.md` | 8 checked 6 open · section 'Recommendations & stats' in `.agents/requirements/music.md` · covers: Play counts, skip counts, completion rate per track (slice 7: play cou; Last.fm scrobbling; ListenBrainz submission · Editor parity checklist — BACKLOG · Issue #288 |

| 134. Music: Social and sharing parity | P2 | no | — | `.agents/requirements/music.md` | 9 checked 3 open · section 'Social & sharing' in `.agents/requirements/music.md` · covers: Collaborative queue / group session (Jam equivalent, host controls); Listening party (synchronised playback across accounts); Friend activity sidebar (opt-in, privacy controls) (slice 17: activity · Editor parity checklist — BACKLOG · Issue #288 |

| 135. Music: Devices and remote control parity | P2 | no | — | `.agents/requirements/music.md` | 5 checked 6 open · section 'Devices & remote control' in `.agents/requirements/music.md` · covers: DLNA/UPnP renderer output (server pushes to LAN device); Chromecast output where platform allows; AirPlay via OS output picker guidance (Tauri/macOS) · Editor parity checklist — BACKLOG · Issue #288 |

| 136. Music: Audio analysis (server) parity | P2 | no | — | `.agents/requirements/music.md` | 8 checked 4 open · section 'Audio analysis (server)' in `.agents/requirements/music.md` · covers: Fingerprinting for dedupe/identify; Stem separation (vocals/drums/bass/other) for karaoke/remix; Transcription of lyrics from audio (Whisper-class, server) · Editor parity checklist — BACKLOG · Issue #288 |

| 137. Music: DJ and creation tools parity | P2 | no | — | `.agents/requirements/music.md` | 6 checked 4 open · section 'DJ & creation tools' in `.agents/requirements/music.md` · covers: DJ mode (two decks, crossfader, cue points); Hot cues and loops per track (saved); Beatgrid display and sync · Editor parity checklist — BACKLOG · Issue #288 |

| 138. Music: Performance and scale parity | P2 | no | — | `.agents/requirements/music.md` | 6 checked 2 open · section 'Performance & scale' in `.agents/requirements/music.md` · covers: Playback starts under 300 ms from local server on LAN (slice 25: 300 m; No audio glitches during panel switches/tab churn (audio element still · Editor parity checklist — BACKLOG · Issue #288 |

| 139. CAD: Import parity | P2 | no | — | `.agents/requirements/fusion360.md` | 13 checked 8 open · section 'Import' in `.agents/requirements/fusion360.md` · covers: Import SAT (.sat, ACIS): solids; Import Parasolid (.x_t/.x_b): solids and assemblies; Import Fusion archive (.f3d, .f3z with references) · Editor parity checklist — BACKLOG · Issue #287 |

| 140. CAD: Export parity | P2 | no | — | `.agents/requirements/fusion360.md` | 14 checked 6 open · section 'Export' in `.agents/requirements/fusion360.md` · covers: Export SAT (ACIS) solids; Export Parasolid (.x_t); Export Fusion archive (.f3d/.f3z) with full history · Editor parity checklist — BACKLOG · Issue #287 |

| 141. CAD: Round-trip fidelity parity | P2 | no | — | `.agents/requirements/fusion360.md` | 0 checked 10 open · section 'Round-trip fidelity (open → save → reopen in Fusion, no loss)' in `.agents/requirements/fusion360.md` · covers: Solid geometry: volume, surface area, centroid within tolerance; Face/edge topology preserved through STEP export/import; Assembly hierarchy, component names, instance transforms preserved · Editor parity checklist — BACKLOG · Issue #287 |

| 142. CAD: Sketch creation and planes parity | P2 | no | `agent/annie-even-68-70` | `.agents/requirements/fusion360.md` | 8 checked 2 open · section 'Sketch creation and planes' in `.agents/requirements/fusion360.md` · covers: Edit sketch from timeline / browser, return to 3D; 3D sketch mode (geometry off-plane, 3D constraints subset) · slice: inferencing guides engine + cad.sketch.inference; canvas guide rendering remains · Editor parity checklist — BACKLOG · Issue #287 |

| 143. CAD: Geometry creation parity | P2 | no | — | `.agents/requirements/fusion360.md` | 30 checked 2 open · section 'Geometry creation' in `.agents/requirements/fusion360.md` · covers: Spline handles: tangent magnitude/direction drag; Project to surface (curve projected onto face) · Editor parity checklist — BACKLOG · Issue #287 |

| 144. CAD: Constraints (full list) parity | P2 | no | — | `.agents/requirements/fusion360.md` | 18 checked 4 open · section 'Constraints (full list)' in `.agents/requirements/fusion360.md` · covers: Tangent (endpoint tangent, curve-curve tangent); Smooth (G2 curvature continuity, spline joins); Curvature constraint (equal curvature at join) · Editor parity checklist — BACKLOG · Issue #287 |

| 145. CAD: Dimensions parity | P2 | no | — | `.agents/requirements/fusion360.md` | 13 checked 2 open · section 'Dimensions' in `.agents/requirements/fusion360.md` · covers: Dimension placement drag, leader orientation; Edit dimension by double-click, live geometry update · Editor parity checklist — BACKLOG · Issue #287 |

| 146. CAD: Solver behaviour parity | P2 | no | — | `.agents/requirements/fusion360.md` | 9 checked 7 open · section 'Solver behaviour' in `.agents/requirements/fusion360.md` · covers: Solver solves on every edit, drag follows cursor in real time; Dragging under-constrained geometry moves least-constrained DOF first; Solver preserves tangency/coincidence chains during drag · Editor parity checklist — BACKLOG · Issue #287 |

| 147. CAD: Primitives and reference geometry parity | P2 | no | — | `.agents/requirements/fusion360.md` | 14 checked 1 open · section 'Primitives and reference geometry' in `.agents/requirements/fusion360.md` · covers: Construction plane: tangent to cylindrical face (slice 5: offset/angle · Editor parity checklist — BACKLOG · Issue #287 |

| 148. CAD: Sketch-based features parity | P2 | no | — | `.agents/requirements/fusion360.md` | 14 checked 10 open · section 'Sketch-based features' in `.agents/requirements/fusion360.md` · covers: Revolve: angle, full, symmetric (done, slice 4), to-object extents; Sweep: profile along path (done, slice 4), guide rail, guide surface; Sweep: orientation control (perpendicular, parallel, fixed twist) · Editor parity checklist — BACKLOG · Issue #287 |

| 149. CAD: Dress-up and modify features parity | P2 | no | — | `.agents/requirements/fusion360.md` | 21 checked 4 open · section 'Dress-up and modify features' in `.agents/requirements/fusion360.md` · covers: Delete face with heal (patch gap); Boundary fill: enclosed volumes from surfaces/planes become solid (sli; Press-pull direct edit: face offset, fillet radius, hole diameter (sli · Editor parity checklist — BACKLOG · Issue #287 |

| 150. CAD: Surface Modelling parity | P2 | no | — | `.agents/requirements/fusion360.md` | 22 checked 2 open · section '5. Surface Modelling' in `.agents/requirements/fusion360.md` · covers: Patch surface: fill boundary loop, tangent/curvature edge conditions; Boundary fill from stitched surfaces (§4) (slice 5: stitch-to-solid; s · Editor parity checklist — BACKLOG · Issue #287 |

| 151. CAD: Form / T-Spline Sculpting parity | P2 | no | — | `.agents/requirements/fusion360.md` | 19 checked 3 open · section '6. Form / T-Spline Sculpting' in `.agents/requirements/fusion360.md` · covers: Insert edge / insert point on T-spline (slice 33: insert point fan + i; Convert B-rep face to form body (reverse direction) (slice 33: face-ex; Star points / T-junctions handled without surface defects (slice 33: s · Editor parity checklist — BACKLOG · Issue #287 |

| 152. CAD: Rules and setup parity | P2 | no | — | `.agents/requirements/fusion360.md` | 2 checked 3 open · section 'Rules and setup' in `.agents/requirements/fusion360.md` · covers: Rule library: create, copy, assign per component, share across designs; Material assignment drives rule defaults (§10) (slice 6: library rules; Sheet-metal component type distinct in browser (slice 6: sheet feature · Editor parity checklist — BACKLOG · Issue #287 |

| 153. CAD: Features parity | P2 | no | — | `.agents/requirements/fusion360.md` | 7 checked 7 open · section 'Features' in `.agents/requirements/fusion360.md` · covers: Contour flange: profile swept along edge chain (slice 6: cross-section; Lofted flange between two profiles (press-brake vs die-formed); Unfold: flatten selected bends for editing, refold (slice 6: unfold fe · Editor parity checklist — BACKLOG · Issue #287 |

| 154. CAD: Flat pattern and manufacturing output parity | P2 | no | — | `.agents/requirements/fusion360.md` | 6 checked 2 open · section 'Flat pattern and manufacturing output' in `.agents/requirements/fusion360.md` · covers: Flat pattern DXF/DWG export with layer separation (§1) (slice 6: DXF w; Flat pattern in drawing views (§14) · Editor parity checklist — BACKLOG · Issue #287 |

| 155. CAD: Structure parity | P2 | no | — | `.agents/requirements/fusion360.md` | 8 checked 3 open · section 'Structure' in `.agents/requirements/fusion360.md` · covers: Insert component: place, rotate, ground on insert option (partial: ins; Restructure: drag components between parents, browser reorder (partial; Assembly BOM structure mirrors component tree (§14) (partial: BOM rows · Editor parity checklist — BACKLOG · Issue #287 |

| 156. CAD: Joints (full type list) parity | P2 | no | — | `.agents/requirements/fusion360.md` | 12 checked 5 open · section 'Joints (full type list)' in `.agents/requirements/fusion360.md` · covers: Joint origin placement: snap to face centre, edge midpoint, vertex, ho; Joint origin offset/rotation edit after creation (partial: offset stor; Joint limits: min/max, rest, stiffness/damping for motion study (parti · Editor parity checklist — BACKLOG · Issue #287 |

| 157. CAD: Motion and analysis parity | P2 | no | — | `.agents/requirements/fusion360.md` | 5 checked 7 open · section 'Motion and analysis' in `.agents/requirements/fusion360.md` · covers: Drag component with joints solving live (partial: joint drive slider r; Motion study: joint positions keyframed over time; Animate model: play joint motion, loop, speed control · Editor parity checklist — BACKLOG · Issue #287 |

| 158. CAD: Direct modelling parity | P2 | no | — | `.agents/requirements/fusion360.md` | 1 checked 3 open · section 'Direct modelling' in `.agents/requirements/fusion360.md` · covers: Press-pull faces/edges on history-free bodies (§4) (slice 8: offset-fa; Move face, offset face, delete face with heal (slice 8: offset/replace; Direct edit of imported STEP body (hole resize, face move) · Editor parity checklist — BACKLOG · Issue #287 |

| 159. CAD: Parameters and equations parity | P2 | no | — | `.agents/requirements/fusion360.md` | 9 checked 3 open · section 'Parameters and equations' in `.agents/requirements/fusion360.md` · covers: Parameter references by name in any dimension field (slice 8: feature-; Linked parameters from spreadsheet (server sheet sync) (slice 34: link; Parameter change triggers full recompute with progress + cancel (slice · Editor parity checklist — BACKLOG · Issue #287 |

| 160. CAD: Configurations parity | P2 | no | — | `.agents/requirements/fusion360.md` | 8 checked 1 open · section 'Configurations' in `.agents/requirements/fusion360.md` · covers: Switch active configuration, model + drawings + BOM update (slice 8: s · Editor parity checklist — BACKLOG · Issue #287 |

| 161. CAD: Materials and Appearance parity | P2 | no | — | `.agents/requirements/fusion360.md` | 12 checked 3 open · section '10. Materials and Appearance' in `.agents/requirements/fusion360.md` · covers: Custom material creation from library copy, saved to account library (; Decal: image placed on face, scale/position/opacity, chain faces (part; Render appearance fidelity matches viewport material model (§15) (part · Editor parity checklist — BACKLOG · Issue #287 |

| 162. CAD: Setup common to all studies parity | P2 | no | — | `.agents/requirements/fusion360.md` | 13 checked 5 open · section 'Setup common to all studies' in `.agents/requirements/fusion360.md` · covers: Simulation model simplification: suppress features, remove small fille; Solve on server as job: progress, cancel, queue position (partial: syn; Results: contour plot with legend, min/max markers (partial: contour l · Editor parity checklist — BACKLOG · Issue #287 |

| 163. CAD: Study types parity | P2 | no | — | `.agents/requirements/fusion360.md` | 8 checked 4 open · section 'Study types' in `.agents/requirements/fusion360.md` · covers: Nonlinear static: large deformation, material plasticity, contact (par; Drop test / explicit dynamics status; Shape optimisation: minimise mass at stiffness target, result body (pa · Editor parity checklist — BACKLOG · Issue #287 |

| 164. CAD: Setup and tooling parity | P2 | no | — | `.agents/requirements/fusion360.md` | 17 checked 2 open · section 'Setup and tooling' in `.agents/requirements/fusion360.md` · covers: Setup: fixture selection, model selection, avoid surfaces; Tool library sharing: account library, import/export tool files · Editor parity checklist — BACKLOG · Issue #287 |

| 165. CAD: Sheets and views parity | P2 | no | — | `.agents/requirements/fusion360.md` | 17 checked 1 open · section 'Sheets and views' in `.agents/requirements/fusion360.md` · covers: Exploded view on drawing from storyboard (§8/§15) · Editor parity checklist — BACKLOG · Issue #287 |

| 166. CAD: BOM and tables parity | P2 | no | — | `.agents/requirements/fusion360.md` | 7 checked 2 open · section 'BOM and tables' in `.agents/requirements/fusion360.md` · covers: Revision table rows bound to version history (§1); Drawing export PDF/DWG/DXF with layers (§1) · Editor parity checklist — BACKLOG · Issue #287 |

| 167. CAD: Render parity | P2 | no | — | `.agents/requirements/fusion360.md` | 12 checked 1 open · section 'Render' in `.agents/requirements/fusion360.md` · covers: Render gallery per design with download/share links · Editor parity checklist — BACKLOG · Issue #287 |

| 168. CAD: Internationalisation (EN/CS/SK) parity | P2 | no | — | `.agents/requirements/fusion360.md` | 6 checked 6 open · section '19. Internationalisation (EN/CS/SK)' in `.agents/requirements/fusion360.md` · covers: All CAD UI strings in i18next catalogues: EN complete; CS translation complete, reviewed terminology (sketch/feature/joint te; SK translation complete, reviewed terminology · Editor parity checklist — BACKLOG · Issue #287 |

| 169. Vector: File / Home / Document Lifecycle part 1 parity | P2 | no | `agent/annie-even-64-72-r2340` | `.agents/requirements/illustrator.md` | 30 checked 12 open · section '1. File / Home / Document Lifecycle' in `.agents/requirements/illustrator.md` · covers: Open local file (every format §26) with format detection by content, n; Place file: linked or embedded, link/embedding choice at place time (§; Package document: collect links, fonts, report, copy to folder (§21) · slice: BMP/TGA codecs in exportRaster/Prepress; PSD remains · Editor parity checklist — BACKLOG · Issue #286 |

| 170. Vector: File / Home / Document Lifecycle part 2 parity | P2 | no | — | `.agents/requirements/illustrator.md` | 30 checked 3 open · section '1. File / Home / Document Lifecycle' in `.agents/requirements/illustrator.md` · covers: Preferences entry from File/app menu (§23); Keyboard shortcuts entry from File/app menu (§23); Exit/quit equivalent closes panels with save prompts honoured · Editor parity checklist — BACKLOG · Issue #286 |

| 171. Vector: Artboards parity | P2 | no | — | `.agents/requirements/illustrator.md` | 17 checked 10 open · section '2. Artboards' in `.agents/requirements/illustrator.md` · covers: Multiple artboards up to Illustrator-class counts (≥1,000 addressable,; Artboard options dialog: name, X/Y, width/height, reference point, con; Resize artboard by dragging handles with live dimension readout · Editor parity checklist — BACKLOG · Issue #286 |

| 172. Vector: Selection and Path Editing parity | P2 | no | — | `.agents/requirements/illustrator.md` | 28 checked 2 open · section '5. Selection & Path Editing' in `.agents/requirements/illustrator.md` · covers: Edit > Edit Colors entry points (§8); Edit > Edit Original for placed ; History states survive save/reopen as document versions (§1) · Editor parity checklist — BACKLOG · Issue #286 |

| 173. Vector: Path Operations part 1 parity | P2 | no | — | `.agents/requirements/illustrator.md` | 28 checked 12 open · section '6. Path Operations' in `.agents/requirements/illustrator.md` · covers: Offset Path: offset amount, joins (miter/round/bevel), miter limit, as; Outline Stroke: stroke to filled outline incl. dashes, caps, joins, va; Outline Object for text/placed art where applicable · Editor parity checklist — BACKLOG · Issue #286 |

| 174. Vector: Path Operations part 2 parity | P2 | no | — | `.agents/requirements/illustrator.md` | 28 checked 4 open · section '6. Path Operations' in `.agents/requirements/illustrator.md` · covers: Free Distort / transform each as destructive variants (§14); Slice creation from object/selection (§22); Perspective distort of path geometry (§18) · Editor parity checklist — BACKLOG · Issue #286 |

| 175. Vector: Appearance Panel and Graphic Styles parity | P2 | no | — | `.agents/requirements/illustrator.md` | 20 checked 2 open · section '7. Appearance Panel & Graphic Styles' in `.agents/requirements/illustrator.md` · covers: Appearance on group/layer applies to contained artwork (knockout inter; Copy appearance by Alt-drag in Appearance panel / Eyedropper (§8) · Editor parity checklist — BACKLOG · Issue #286 |

| 176. Vector: Swatches and colour definition parity | P2 | no | — | `.agents/requirements/illustrator.md` | 14 checked 6 open · section 'Swatches & colour definition' in `.agents/requirements/illustrator.md` · covers: Pantone library access subject to licensing (§26 hard limits) with lib; Colour Books: Pantone solid/coated/uncoated, metallic, pastels/neons, ; Colour picker dialog: HSB/RGB/Lab/CMYK fields, hex, gamut/web warnings · Editor parity checklist — BACKLOG · Issue #286 |

| 177. Vector: Harmonies, recolour, colour management parity | P2 | no | — | `.agents/requirements/illustrator.md` | 7 checked 11 open · section 'Harmonies, recolour, colour management' in `.agents/requirements/illustrator.md` · covers: Edit Colours / Recolor Artwork dialog: colour wheel + harmony editing ; Colour management: working spaces RGB/CMYK/gray/spot, policies, conver; Soft proof: proof setup (device, preserve numbers, rendering intent),  · Editor parity checklist — BACKLOG · Issue #286 |

| 178. Vector: Stroke (full) parity | P2 | no | — | `.agents/requirements/illustrator.md` | 10 checked 2 open · section '9. Stroke (full)' in `.agents/requirements/illustrator.md` · covers: Brush applied to stroke overrides plain stroke rendering (§11); Stroke on text, groups, layers via appearance (§7) · Editor parity checklist — BACKLOG · Issue #286 |

| 179. Vector: Type tools and objects parity | P2 | no | — | `.agents/requirements/illustrator.md` | 15 checked 4 open · section 'Type tools & objects' in `.agents/requirements/illustrator.md` · covers: Vertical Type tool and Vertical Type on a Path (CJK vertical metrics); Touch Type tool (Shift+T): per-character move/scale/rotate with on-can; Find/replace text with formatting scope; check spelling (dictionaries  · Editor parity checklist — BACKLOG · Issue #286 |

| 180. Vector: Character parity | P2 | no | — | `.agents/requirements/illustrator.md` | 12 checked 3 open · section 'Character' in `.agents/requirements/illustrator.md` · covers: Character panel: font family/style search, size, leading, kerning (met; Font size/leading keyboard increments per preferences; Glyphs panel: browse font glyphs, alternates for selection, insert gly · Editor parity checklist — BACKLOG · Issue #286 |

| 181. Vector: Paragraph and styles parity | P2 | no | — | `.agents/requirements/illustrator.md` | 11 checked 3 open · section 'Paragraph & styles' in `.agents/requirements/illustrator.md` · covers: Paragraph style options: basic formats, indents/spacing, tabs, paragra; Adobe World-Ready composer features: RTL, complex scripts shaping (ser; Type round-trip: live text preserved in .ai/PDF/SVG with font embeddin · Editor parity checklist — BACKLOG · Issue #286 |

| 182. Vector: Brushes parity | P2 | no | — | `.agents/requirements/illustrator.md` | 11 checked 6 open · section '11. Brushes' in `.agents/requirements/illustrator.md` · covers: Art brush: artwork stretched along path, direction, scale options, ove; Brush options dialogs edit existing brush with apply-to-existing-strok; Brush libraries: built-in sets (artistic, borders, decorative, vector  · Editor parity checklist — BACKLOG · Issue #286 |

| 183. Vector: Symbols parity | P2 | no | — | `.agents/requirements/illustrator.md` | 13 checked 2 open · section '12. Symbols' in `.agents/requirements/illustrator.md` · covers: Symbols panel: library grid/list, place instance by click/drag (slice ; Symbol libraries: built-in sets, open/save library, persistent librari · Editor parity checklist — BACKLOG · Issue #286 |

| 184. Vector: Layers, Groups and Isolation parity | P2 | no | — | `.agents/requirements/illustrator.md` | 13 checked 12 open · section '13. Layers, Groups & Isolation' in `.agents/requirements/illustrator.md` · covers: Layers panel: layer/sub-layer/group/object tree with disclosure triang; Target circle: target layer/group/object for appearance; appearance in; Selection indicator squares show/move selection between layers by drag · Editor parity checklist — BACKLOG · Issue #286 |

| 185. Vector: Transforms, Envelopes, Blends and Repeats part 1 parity | P2 | no | `agent/annie-even-72-74` | `.agents/requirements/illustrator.md` | 14 checked 12 open · section '14. Transforms, Envelopes, Blends & Repeats' in `.agents/requirements/illustrator.md` · covers: Rotate tool (R): drag, Alt-click set pivot + dialog angle/copy; Reflect tool (O): axis drag, Alt-click dialog horizontal/vertical/angl; Scale tool (S): drag, Alt-click dialog uniform/non-uniform, scale corn · slice: Transform Again engine + illustrator.transformAgain; canvas key wiring remains · Editor parity checklist — BACKLOG · Issue #286 |

| 186. Vector: Transforms, Envelopes, Blends and Repeats part 2 parity | P2 | no | — | `.agents/requirements/illustrator.md` | 14 checked 2 open · section '14. Transforms, Envelopes, Blends & Repeats' in `.agents/requirements/illustrator.md` · covers: Repeat: Grid repeat rows/columns/spacing controls (slice 6 partial: gr; Repeat: Mirror repeat axis controls (slice 6 partial: mirror repeat +  · Editor parity checklist — BACKLOG · Issue #286 |

| 187. Vector: Placed Images and Image Trace parity | P2 | no | — | `.agents/requirements/illustrator.md` | 10 checked 11 open · section '15. Placed Images & Image Trace' in `.agents/requirements/illustrator.md` · covers: Place vector file (AI/PDF/EPS/SVG) as linked artwork with import optio; Links panel: list, status icons (ok/modified/missing), relink, update,; Missing/modified link warnings on open with relink folder search · Editor parity checklist — BACKLOG · Issue #286 |

| 188. Vector: Masks, Transparency and Blend Modes part 1 parity | P2 | no | — | `.agents/requirements/illustrator.md` | 5 checked 12 open · section '16. Masks, Transparency & Blend Modes' in `.agents/requirements/illustrator.md` · covers: Edit clipping path / edit contents toggles; clipping path appearance r; Clip to artboard option on export/print; Opacity mask: make from Transparency panel, thumbnail editing mode (sl · Editor parity checklist — BACKLOG · Issue #286 |

| 189. Vector: Masks, Transparency and Blend Modes part 2 parity | P2 | no | — | `.agents/requirements/illustrator.md` | 5 checked 1 open · section '16. Masks, Transparency & Blend Modes' in `.agents/requirements/illustrator.md` · covers: Masked artwork bounds/selection semantics match Illustrator · Editor parity checklist — BACKLOG · Issue #286 |

| 190. Vector: Illustrator effects parity | P2 | no | — | `.agents/requirements/illustrator.md` | 11 checked 5 open · section 'Illustrator effects' in `.agents/requirements/illustrator.md` · covers: Crop Marks effect; Trim Marks command parity (§6) (slice 6 partial: cr; Distort & Transform: Free Distort (4 corner points dialog) (slice 6 pa; Pathfinder effects: Add, Intersect, Exclude, Subtract, Minus Back, Div · Editor parity checklist — BACKLOG · Issue #286 |

| 191. Vector: Photoshop-style (raster) effects parity | P2 | no | — | `.agents/requirements/illustrator.md` | 1 checked 12 open · section 'Photoshop-style (raster) effects' in `.agents/requirements/illustrator.md` · covers: Artistic: Coloured Pencil, Cutout, Dry Brush, Film Grain, Fresco, Neon; Blur: Gaussian Blur, Radial Blur, Smart Blur; Brush Strokes: Accented Edges, Angled Strokes, Crosshatch, Dark Stroke · Editor parity checklist — BACKLOG · Issue #286 |

| 192. Vector: Perspective, Measurement and Dimension parity | P2 | no | — | `.agents/requirements/illustrator.md` | 16 checked 8 open · section '18. Perspective, Measurement & Dimension' in `.agents/requirements/illustrator.md` · covers: Draw shapes/type directly in perspective with plane snapping; Perspective grid move/rotate vanishing points, horizon, grid extent ha; Dimension style: extension lines, arrowheads, text position, precision · Editor parity checklist — BACKLOG · Issue #286 |

| 193. Vector: Variables and Data-Driven Graphics parity | P2 | no | — | `.agents/requirements/illustrator.md` | 9 checked 1 open · section '19. Variables & Data-Driven Graphics' in `.agents/requirements/illustrator.md` · covers: Variables survive .ai round-trip via XMP/preset mapping status (§26) · Editor parity checklist — BACKLOG · Issue #286 |

| 194. Vector: Graphs, Actions, Scripts and Automation parity | P2 | no | — | `.agents/requirements/illustrator.md` | 7 checked 10 open · section '20. Graphs, Actions, Scripts & Automation' in `.agents/requirements/illustrator.md` · covers: Graph data editor grid: paste data, import data file, transpose, cell ; Graph type dialog: style, options per type, value axis, category axis,; Graph design: column/marker designs from artwork, sliding/repeating de · Editor parity checklist — BACKLOG · Issue #286 |

| 195. Vector: Print and Prepress parity | P2 | no | — | `.agents/requirements/illustrator.md` | 15 checked 4 open · section '21. Print & Prepress' in `.agents/requirements/illustrator.md` · covers: Print dialog: printer/preset selection, copies, collate, reverse order; Graphics: flatness, font download (none/subset/complete), PostScript l; Colour management print: document/profile handling, print profile, ren · Editor parity checklist — BACKLOG · Issue #286 |

| 196. Vector: Customisation, Workspace and Keyboard part 1 parity | P2 | no | `agent/annie-even-72-74` | `.agents/requirements/illustrator.md` | 16 checked 12 open · section '23. Customisation, Workspace & Keyboard' in `.agents/requirements/illustrator.md` · covers: Panels dock/float/collapse to icons; panel groups and tab order (slice; Tools panel: single/double column, advanced toolbar (all tools) vs bas; Custom toolbars: create, add/remove tools, save with workspace (slice  · slice: target-aware context-menu engine + illustrator.contextMenu; menu rendering remains · Editor parity checklist — BACKLOG · Issue #286 |

| 197. Vector: Customisation, Workspace and Keyboard part 2 parity | P2 | no | — | `.agents/requirements/illustrator.md` | 16 checked 3 open · section '23. Customisation, Workspace & Keyboard' in `.agents/requirements/illustrator.md` · covers: Animated icons where equivalent exists; reduced-motion respected; Touch workspace: larger hit targets, touch gestures (pinch zoom, two-f; Stylus: pressure/tilt/rotation, barrel button = eraser/right-click map · Editor parity checklist — BACKLOG · Issue #286 |

| 198. Vector: Accessibility parity | P2 | no | — | `.agents/requirements/illustrator.md` | 14 checked 2 open · section '24. Accessibility' in `.agents/requirements/illustrator.md` · covers: Full keyboard operation: tools, panels, dialogs, canvas object navigat; Tagged PDF export structure from layers/artboards/alt text (§26) · Editor parity checklist — BACKLOG · Issue #286 |

| 199. Vector: Internationalisation EN/CS/SK parity | P2 | no | — | `.agents/requirements/illustrator.md` | 9 checked 4 open · section '25. Internationalisation EN/CS/SK' in `.agents/requirements/illustrator.md` · covers: All panel/menu/dialog strings in EN, CS, SK via i18next; no hard-coded; Spelling dictionaries EN/CS/SK selectable per document/paragraph; Hyphenation dictionaries EN/CS/SK with correct syllabification · Editor parity checklist — BACKLOG · Issue #286 |

| 200. Vector: Formats parity | P2 | no | — | `.agents/requirements/illustrator.md` | 13 checked 5 open · section 'Formats' in `.agents/requirements/illustrator.md` · covers: .pdf read: place/import pages as editable artwork (text, vectors, imag; .pdf write options: preserve editing capabilities, embed page thumbnai; .png/.jpeg/.tiff/.psd/.gif/.bmp/.tga/.webp raster export with resoluti · Editor parity checklist — BACKLOG · Issue #286 |

| 201. Vector: Round-trip fidelity part 1 parity | P2 | no | — | `.agents/requirements/illustrator.md` | 1 checked 12 open · section 'Round-trip fidelity (open → save → reopen, no silent loss)' in `.agents/requirements/illustrator.md` · covers: Paths: anchors, handles, compound paths/shapes, fill rule, direction; Appearance stacks: multiple fills/strokes, effects order/settings, opa; Colour: global/process/spot identity, tints, CMYK/RGB/Lab values, ICC  · Editor parity checklist — BACKLOG · Issue #286 |

| 202. Vector: Round-trip fidelity part 2 parity | P2 | no | — | `.agents/requirements/illustrator.md` | 1 checked 6 open · section 'Round-trip fidelity (open → save → reopen, no silent loss)' in `.agents/requirements/illustrator.md` · covers: Masks: clipping + opacity mask artwork and settings; Live effects incl. 3D/envelope/blend/repeat source objects editable af; Variables/data sets, actions, graphic styles, swatch libraries embedde · Editor parity checklist — BACKLOG · Issue #286 |

| 203. Vector: Core Engine and Document Model parity | P2 | no | — | `.agents/requirements/illustrator.md` | 5 checked 8 open · section '27. Core Engine & Document Model' in `.agents/requirements/illustrator.md` · covers: Non-destructive appearance + live-effect evaluation order (§7/§17) (sl; Geometry kernel: cubic Bézier paths, boolean ops, offsetting, stroking; Colour engine: ICC transforms, spot handling, overprint simulation, pr · Editor parity checklist — BACKLOG · Issue #286 |

| 204. Vector: Verification parity | P2 | no | — | `.agents/requirements/illustrator.md` | 6 checked 2 open · section '28. Verification' in `.agents/requirements/illustrator.md` · covers: Fixture corpus (generated corpus ships slice 34; Illustrator-authored ; Regression run (suite manifest slice 34; CI wiring open) on every engi · Editor parity checklist — BACKLOG · Issue #286 |

| 205. Document: File / Backstage part 1 parity | P2 | no | — | `.agents/requirements/document.md` | 26 checked 12 open · section '1. File / Backstage' in `.agents/requirements/document.md` · covers: Template search, categories, preview thumbnails; Open local file (all supported formats, §22); Open from server storage / account documents · Editor parity checklist — BACKLOG · Issue #284 |

| 206. Document: File / Backstage part 2 parity | P2 | no | — | `.agents/requirements/document.md` | 26 checked 12 open · section '1. File / Backstage' in `.agents/requirements/document.md` · covers: Export: create handouts / outline export; Share: send as attachment / PDF / link; Close document (unsaved-changes prompt) · Editor parity checklist — BACKLOG · Issue #284 |

| 207. Document: File / Backstage part 3 parity | P2 | no | — | `.agents/requirements/document.md` | 26 checked 4 open · section '1. File / Backstage' in `.agents/requirements/document.md` · covers: Options: Add-ins management; Quick Access Toolbar: Save, Undo, Redo, Print, customizable commands; Ribbon display options: auto-hide, show tabs, show tabs+commands · Editor parity checklist — BACKLOG · Issue #284 |

| 208. Document: Clipboard parity | P2 | no | — | `.agents/requirements/document.md` | 0 checked 10 open · section 'Clipboard' in `.agents/requirements/document.md` · covers: Paste (Ctrl+V); Paste Special: formatted text, unformatted text, picture, HTML, RTF, l; Paste options floating button: keep source / merge / text only · Editor parity checklist — BACKLOG · Issue #284 |

| 209. Document: Font parity | P2 | no | — | `.agents/requirements/document.md` | 22 checked 2 open · section 'Font' in `.agents/requirements/document.md` · covers: Font colour (theme, standard, custom, recent); Font dialog: font, style, size, colour, underline, effects · Editor parity checklist — BACKLOG · Issue #284 |

| 210. Document: Paragraph parity | P2 | no | — | `.agents/requirements/document.md` | 16 checked 5 open · section 'Paragraph' in `.agents/requirements/document.md` · covers: Align left / center / right / justify (Ctrl+L/E/R/J); Borders and Shading dialog: style, colour, width, apply to text/paragr; Page border (§6) · Editor parity checklist — BACKLOG · Issue #284 |

| 211. Document: Styles parity | P2 | no | — | `.agents/requirements/document.md` | 13 checked 1 open · section 'Styles' in `.agents/requirements/document.md` · covers: Style sets (§13) · Editor parity checklist — BACKLOG · Issue #284 |

| 212. Document: Pages parity | P2 | no | — | `.agents/requirements/document.md` | 5 checked 1 open · section 'Pages' in `.agents/requirements/document.md` · covers: Column / section breaks from Insert (see §6) · Editor parity checklist — BACKLOG · Issue #284 |

| 213. Document: Tables parity | P2 | no | — | `.agents/requirements/document.md` | 5 checked 3 open · section 'Tables' in `.agents/requirements/document.md` · covers: Draw table (freehand cell boundaries); Excel spreadsheet embedded object insert; Full table feature set (§14) · Editor parity checklist — BACKLOG · Issue #284 |

| 214. Document: Illustrations parity | P2 | no | — | `.agents/requirements/document.md` | 27 checked 11 open · section 'Illustrations' in `.agents/requirements/document.md` · covers: Pictures: insert from stock images / online pictures / icons service; Artistic effects (blur, pencil, watercolour, etc.); Picture styles, borders, effects (shadow/reflection/glow/soft edges/be · Editor parity checklist — BACKLOG · Issue #284 |

| 215. Document: Comments parity | P2 | no | — | `.agents/requirements/document.md` | 0 checked 2 open · section 'Comments' in `.agents/requirements/document.md` · covers: New comment on selection / point (§9, §21); Comment reply, resolve, delete, edit · Editor parity checklist — BACKLOG · Issue #284 |

| 216. Document: Draw parity | P2 | no | — | `.agents/requirements/document.md` | 17 checked 1 open · section '4. Draw' in `.agents/requirements/document.md` · covers: Ink preserved in docx (inkML / drawingML) round-trip · Editor parity checklist — BACKLOG · Issue #284 |

| 217. Document: Page Setup parity | P2 | no | — | `.agents/requirements/document.md` | 16 checked 3 open · section 'Page Setup' in `.agents/requirements/document.md` · covers: Apply page setup to: whole document / this section / this point forwar; Columns per section; column break; Section breaks: next page, continuous, even page, odd page · Editor parity checklist — BACKLOG · Issue #284 |

| 218. Document: Table of Contents parity | P2 | no | — | `.agents/requirements/document.md` | 7 checked 2 open · section 'Table of Contents' in `.agents/requirements/document.md` · covers: Custom TOC dialog: show page numbers, right-align, tab leader; TOC options: styles mapped to levels, outline levels, table entry fiel · Editor parity checklist — BACKLOG · Issue #284 |

| 219. Document: Footnotes and Endnotes parity | P2 | no | — | `.agents/requirements/document.md` | 5 checked 4 open · section 'Footnotes & Endnotes' in `.agents/requirements/document.md` · covers: Next footnote/endnote navigation; show notes pane; Footnote/endnote options: location, layout columns, format, start at, ; Footnote separator, continuation separator, continuation notice editin · Editor parity checklist — BACKLOG · Issue #284 |

| 220. Document: Citations and Bibliography parity | P2 | no | — | `.agents/requirements/document.md` | 5 checked 5 open · section 'Citations & Bibliography' in `.agents/requirements/document.md` · covers: Add new source: book, journal, website, report, conference, film, etc.; Source Manager: master list vs current list, copy, edit, delete, searc; Edit citation: pages, suppress author/year/title, prefix/suffix · Editor parity checklist — BACKLOG · Issue #284 |

| 221. Document: Captions parity | P2 | no | — | `.agents/requirements/document.md` | 5 checked 2 open · section 'Captions' in `.agents/requirements/document.md` · covers: AutoCaption: objects auto-captioned on insert, per type; Cross-reference to caption (§3) · Editor parity checklist — BACKLOG · Issue #284 |

| 222. Document: Index parity | P2 | no | — | `.agents/requirements/document.md` | 3 checked 3 open · section 'Index' in `.agents/requirements/document.md` · covers: Mark all occurrences; Insert index: type (indented/run-in), columns, language, sort, formats; XE field round-trip · Editor parity checklist — BACKLOG · Issue #284 |

| 223. Document: Table of Authorities parity | P2 | no | — | `.agents/requirements/document.md` | 3 checked 1 open · section 'Table of Authorities' in `.agents/requirements/document.md` · covers: TA/TOA field round-trip · Editor parity checklist — BACKLOG · Issue #284 |

| 224. Document: Research / other parity | P2 | no | — | `.agents/requirements/document.md` | 1 checked 1 open · section 'Research / other' in `.agents/requirements/document.md` · covers: Researcher / Smart Lookup pane (sources, insert citation) · Editor parity checklist — BACKLOG · Issue #284 |

| 225. Document: Mail Merge workflow parity | P2 | no | — | `.agents/requirements/document.md` | 11 checked 12 open · section 'Mail Merge workflow' in `.agents/requirements/document.md` · covers: Select recipients (partial: CSV/TSV paste + typed sample; recipient-so; Existing list sources: Excel, CSV, Access, Outlook contacts, server da; New address list editor: fields, add/remove/rename/reorder columns · Editor parity checklist — BACKLOG · Issue #284 |

| 226. Document: Envelopes and Labels parity | P2 | no | — | `.agents/requirements/document.md` | 0 checked 7 open · section 'Envelopes & Labels' in `.agents/requirements/document.md` · covers: Envelopes dialog (partial 2026-12-27: size catalogue + return/delivery; Envelope options: size, font, print position/feed method; Add envelope to document (section at start) · Editor parity checklist — BACKLOG · Issue #284 |

| 227. Document: Proofing parity | P2 | no | — | `.agents/requirements/document.md` | 10 checked 8 open · section 'Proofing' in `.agents/requirements/document.md` · covers: Grammar/style suggestions with explanations (Editor); Grammar settings per language (rule toggles); Do not check spelling/grammar marking per run · Editor parity checklist — BACKLOG · Issue #284 |

| 228. Document: Comments part 2 parity | P2 | no | — | `.agents/requirements/document.md` | 5 checked 4 open · section 'Comments' in `.agents/requirements/document.md` · covers: Show comments (partial 2026-12-27: list in Review bar + inline marks; ; Ink comments / freeform annotation attached to comment; Comments in header/footer, footnote, text box, table · Editor parity checklist — BACKLOG · Issue #284 |

| 229. Document: Tracking parity | P2 | no | — | `.agents/requirements/document.md` | 12 checked 2 open · section 'Tracking' in `.agents/requirements/document.md` · covers: Tracked formatting changes, table cell insert/delete, moved text (cut/; Revision author/date metadata; revisions round-trip in docx · Editor parity checklist — BACKLOG · Issue #284 |

| 230. Document: Protect parity | P2 | no | — | `.agents/requirements/document.md` | 3 checked 3 open · section 'Protect' in `.agents/requirements/document.md` · covers: Restrict editing pane: formatting restrictions (allowed styles); Restrict editing (partial 2026-12-27: protect modes + canEdit engine +; Protect form / legacy form fields (§11) · Editor parity checklist — BACKLOG · Issue #284 |

| 231. Document: Review-adjacent parity | P2 | no | `agent/annie-even-76-78` | `.agents/requirements/document.md` | 0 checked 2 open · section 'Review-adjacent' in `.agents/requirements/document.md` · covers: Ink annotation tools from Review (pens); Hide ink toggle · slice: editable ranges with per-user/group exceptions + document.review.restrictEditing; pane + enforcement remain · Editor parity checklist — BACKLOG · Issue #284 |

| 232. Document: Window parity | P2 | no | — | `.agents/requirements/document.md` | 2 checked 4 open · section 'Window' in `.agents/requirements/document.md` · covers: New window (same document, independent view/selection); Switch windows list; cascade/tile equivalents in Dockflow panels; Macros button (§20) · Editor parity checklist — BACKLOG · Issue #284 |

| 233. Document: Status bar and chrome parity | P2 | no | — | `.agents/requirements/document.md` | 4 checked 4 open · section 'Status bar & chrome' in `.agents/requirements/document.md` · covers: Vertical scrollbar page thumbnails / heading tooltip while scrolling; Mini toolbar on selection (font, size, bold/italic, colour, highlight,; Context menus per object type (text, table, picture, shape, field, hyp · Editor parity checklist — BACKLOG · Issue #284 |

| 234. Document: Fields (all field types) parity | P2 | no | — | `.agents/requirements/document.md` | 76 checked 1 open · section '11. Fields (all field types)' in `.agents/requirements/document.md` · covers: Legacy form fields protection interplay (§9) (partial 2026-12-28: form · Editor parity checklist — BACKLOG · Issue #284 |

| 235. Document: Sections, Headers and Footers parity | P2 | no | — | `.agents/requirements/document.md` | 13 checked 4 open · section '12. Sections, Headers & Footers' in `.agents/requirements/document.md` · covers: Close header/footer; double-click header/footer to edit; Show document text while editing header/footer toggle; Continuous section column balancing; continuous break + columns · Editor parity checklist — BACKLOG · Issue #284 |

| 236. Document: Styles and Style Sets parity | P2 | no | — | `.agents/requirements/document.md` | 15 checked 2 open · section '13. Styles & Style Sets' in `.agents/requirements/document.md` · covers: Built-in table styles gallery (§14); Built-in list styles (§15) · Editor parity checklist — BACKLOG · Issue #284 |

| 237. Document: Insert and structure parity | P2 | no | — | `.agents/requirements/document.md` | 0 checked 9 open · section 'Insert & structure' in `.agents/requirements/document.md` · covers: Insert/draw/convert/quick tables (§3); Nested tables; Table in header/footer, text box, footnote · Editor parity checklist — BACKLOG · Issue #284 |

| 238. Document: Editing parity | P2 | no | — | `.agents/requirements/document.md` | 7 checked 7 open · section 'Editing' in `.agents/requirements/document.md` · covers: Tab navigation cell to cell; Tab in last cell adds row; Select cell/row/column/table commands; Drag column/row boundaries; Alt+drag precise; ruler markers · Editor parity checklist — BACKLOG · Issue #284 |

| 239. Document: Design parity | P2 | no | — | `.agents/requirements/document.md` | 3 checked 8 open · section 'Design' in `.agents/requirements/document.md` · covers: Borders per cell/edge: style, colour, width; border painter; Table borders dialog; diagonal cell borders; Cell vertical alignment top/center/bottom · Editor parity checklist — BACKLOG · Issue #284 |

| 240. Document: Data and formulas parity | P2 | no | — | `.agents/requirements/document.md` | 4 checked 2 open · section 'Data & formulas' in `.agents/requirements/document.md` · covers: Paste Excel range as table / linked object / picture; Table as mail-merge directory output (§8) · Editor parity checklist — BACKLOG · Issue #284 |

| 241. Document: Lists and Multilevel parity | P2 | no | — | `.agents/requirements/document.md` | 12 checked 1 open · section '15. Lists & Multilevel' in `.agents/requirements/document.md` · covers: Numbering in tables, headings, captions (chapter numbering) · Editor parity checklist — BACKLOG · Issue #284 |

| 242. Document: Accessibility parity | P2 | no | — | `.agents/requirements/document.md` | 9 checked 6 open · section '17. Accessibility' in `.agents/requirements/document.md` · covers: Alt text editor: title, description, mark decorative, generate descrip; Tagged PDF export with structure (§18, §22); Keyboard-only operation of every ribbon/dialog feature · Editor parity checklist — BACKLOG · Issue #284 |

| 243. Document: Printing parity | P2 | no | — | `.agents/requirements/document.md` | 9 checked 5 open · section '18. Printing' in `.agents/requirements/document.md` · covers: Printer selection, printer properties dialog; Manual feed / paper source per section (first page vs rest); Booklet printing (fold, sheets per booklet) via page setup · Editor parity checklist — BACKLOG · Issue #284 |

| 244. Document: Keyboard Shortcuts parity | P2 | no | — | `.agents/requirements/document.md` | 18 checked 7 open · section '19. Keyboard Shortcuts' in `.agents/requirements/document.md` · covers: File: Ctrl+N/O/S/P/W, F12 Save As, Ctrl+F12 Open, Alt+F4 close app equ; Formatting: Ctrl+B/I/U, Ctrl+Shift+W word underline, Ctrl+Shift+D doub; Navigation: arrows, Ctrl+arrows word, Home/End, Ctrl+Home/End, PageUp/ · Editor parity checklist — BACKLOG · Issue #284 |

| 245. Document: Macros / VBA Status parity | P2 | no | — | `.agents/requirements/document.md` | 10 checked 2 open · section '20. Macros / VBA Status' in `.agents/requirements/document.md` · covers: .docm macro preservation on open/save (macros not stripped silently); Macro-enabled template .dotm support (§22) · Editor parity checklist — BACKLOG · Issue #284 |

| 246. Document: Collaboration / Co-authoring parity | P2 | no | — | `.agents/requirements/document.md` | 14 checked 5 open · section '21. Collaboration / Co-authoring' in `.agents/requirements/document.md` · covers: Real-time co-authoring: multiple editors, presence avatars; Live text sync via websocket diffs (architecture, header); Version history + restore under collaboration (§1) · Editor parity checklist — BACKLOG · Issue #284 |

| 247. Document: Formats part 1 parity | P2 | no | — | `.agents/requirements/document.md` | 3 checked 12 open · section 'Formats' in `.agents/requirements/document.md` · covers: .docx read/write (OOXML strict + transitional); .docm read/write (macros preserved, §20); .dotx / .dotm templates read/write; attach template, update styles fro · Editor parity checklist — BACKLOG · Issue #284 |

| 248. Document: Formats part 2 parity | P2 | no | — | `.agents/requirements/document.md` | 3 checked 2 open · section 'Formats' in `.agents/requirements/document.md` · covers: .xml Word XML / custom XML data parts preservation; Clipboard formats: RTF, HTML, plain, image, OLE object paste fidelity · Editor parity checklist — BACKLOG · Issue #284 |

| 249. Document: Round-trip fidelity part 1 parity | P2 | no | — | `.agents/requirements/document.md` | 1 checked 12 open · section 'Round-trip fidelity (open → save → reopen in Word, no loss)' in `.agents/requirements/document.md` · covers: Styles: definitions, based-on, latent, docDefaults, theme fonts/colour; Numbering: abstract definitions, overrides, restart/continue, multilev; Fields: instructions + cached results for every type (§11) · Editor parity checklist — BACKLOG · Issue #284 |

| 250. Document: Round-trip fidelity part 2 parity | P2 | no | — | `.agents/requirements/document.md` | 1 checked 12 open · section 'Round-trip fidelity (open → save → reopen in Word, no loss)' in `.agents/requirements/document.md` · covers: Citations/bibliography sources (custom XML bibliography part); Content controls + XML mappings; legacy form fields; Bookmarks, hyperlinks, cross-references · Editor parity checklist — BACKLOG · Issue #284 |

| 251. Document: Round-trip fidelity part 3 parity | P2 | no | — | `.agents/requirements/document.md` | 1 checked 2 open · section 'Round-trip fidelity (open → save → reopen in Word, no loss)' in `.agents/requirements/document.md` · covers: Digital signatures preserved/invalidated correctly on edit; File size / image compression fidelity options honoured · Editor parity checklist — BACKLOG · Issue #284 |

| 252. Document: Core Editing Engine and Document Model parity | P2 | no | — | `.agents/requirements/document.md` | 13 checked 8 open · section '23. Core Editing Engine & Document Model' in `.agents/requirements/document.md` · covers: WYSIWYG pagination exact to print/PDF (server layout engine); Ligatures, kerning, OpenType shaping in layout; Drag text, drag objects, drag table boundaries with live preview · Editor parity checklist — BACKLOG · Issue #284 |

| 253. VS Code: Workbench layout and shell part 1 parity | P2 | no | `agent/annie-even-82-86` | `.agents/requirements/vscode.md` | 4 checked 12 open · section '1. Workbench layout & shell' in `.agents/requirements/vscode.md` · covers: Full-window workbench: title bar / activity bar / primary sidebar / ed; Regions flush edge-to-edge, 1px separator borders, no inset card, no r; Primary sidebar left or right (workbench.sideBar.location) · slice: headless Light Modern visual suite over audited surfaces · Editor parity checklist — BACKLOG · Issue #285 |

| 254. VS Code: Workbench layout and shell part 2 parity | P2 | no | — | `.agents/requirements/vscode.md` | 4 checked 11 open · section '1. Workbench layout & shell' in `.agents/requirements/vscode.md` · covers: Density exactly VS Code (no compact/comfortable scaling in this profil; Notifications: bottom-right toasts, progress, actions, dismiss, notifi; Progress indicators: window progress bar in title/activity area, badge · Editor parity checklist — BACKLOG · Issue #285 |

| 255. VS Code: Activity bar — variants and behaviour part 1 parity | P2 | no | — | `.agents/requirements/vscode.md` | 0 checked 12 open · section '2. Activity bar — variants & behaviour' in `.agents/requirements/vscode.md` · covers: Default: vertical activity bar far left, 48px wide, icon buttons 48x48; Activity bar on right side (workbench.activityBar.location: right); Activity bar hidden (workbench.activityBar.location: hidden) · Editor parity checklist — BACKLOG · Issue #285 |

| 256. VS Code: Activity bar — variants and behaviour part 2 parity | P2 | no | — | `.agents/requirements/vscode.md` | 0 checked 5 open · section '2. Activity bar — variants & behaviour' in `.agents/requirements/vscode.md` · covers: Clicking active icon toggles sidebar visibility; clicking inactive swi; Keyboard: Ctrl+Shift+E/F/G/D/X switch views, focus moves into view; Activity bar background/foreground/border/activeBorder/badge colours f · Editor parity checklist — BACKLOG · Issue #285 |

| 257. VS Code: Primary sidebar and views framework parity | P2 | no | — | `.agents/requirements/vscode.md` | 0 checked 11 open · section '3. Primary sidebar & views framework' in `.agents/requirements/vscode.md` · covers: Sidebar title header: view name uppercase 11px, actions toolbar right,; View sections (pane headers): uppercase title, twistie, section action; Section visibility toggles from sidebar ellipsis menu, persisted per v · Editor parity checklist — BACKLOG · Issue #285 |

| 258. VS Code: Explorer part 1 parity | P2 | no | — | `.agents/requirements/vscode.md` | 1 checked 12 open · section '4. Explorer' in `.agents/requirements/vscode.md` · covers: File tree: workspace root section(s), folders before files, alphabetic; File/folder icons from file icon theme (Seti default), folder expanded; Indent guides per level, compact folders (single-child chains collapse · Editor parity checklist — BACKLOG · Issue #285 |

| 259. VS Code: Explorer part 2 parity | P2 | no | — | `.agents/requirements/vscode.md` | 1 checked 5 open · section '4. Explorer' in `.agents/requirements/vscode.md` · covers: Exclude patterns (files.exclude, search.exclude respected separately),; Auto-reveal active file (explorer.autoReveal), follow symlinks option; Explorer actions: refresh, collapse all, new file/folder at root, find · Editor parity checklist — BACKLOG · Issue #285 |

| 260. VS Code: Editor — core part 1 parity | P2 | no | — | `.agents/requirements/vscode.md` | 10 checked 12 open · section '5. Editor — core' in `.agents/requirements/vscode.md` · covers: Monaco editor with VS Code default options: font Consolas/Cascadia/mon; Breadcrumbs: file path + symbol path, click navigation, toggle (breadc; Selection: multiple cursors (Alt+click, Ctrl+Alt+Up/Down, Ctrl+D add n · Editor parity checklist — BACKLOG · Issue #285 |

| 261. VS Code: Editor — core part 2 parity | P2 | no | — | `.agents/requirements/vscode.md` | 10 checked 11 open · section '5. Editor — core' in `.agents/requirements/vscode.md` · covers: Code lens: references, implementations, run/debug test lenses; Semantic highlighting, token colour customisations, TextMate grammars ; Folding: regions, fold all/unfold all, fold by level, folding ranges f · Editor parity checklist — BACKLOG · Issue #285 |

| 262. VS Code: Tabs and editor groups parity | P2 | no | — | `.agents/requirements/vscode.md` | 7 checked 7 open · section '6. Tabs & editor groups' in `.agents/requirements/vscode.md` · covers: Tab bar: 35px height, rounded pill tabs (28px, 6px radius), active pil; Tab close X on hover/active, dirty dot replaces X, middle-click close,; Editor groups: split right/down/left/up (Ctrl+\), drag tab to split/mo · Editor parity checklist — BACKLOG · Issue #285 |

| 263. VS Code: Title bar parity | P2 | no | — | `.agents/requirements/vscode.md` | 1 checked 8 open · section '7. Title bar' in `.agents/requirements/vscode.md` · covers: Custom title bar: window controls, menu bar (Windows/Linux) or native ; Title bar layout controls right: primary sidebar, panel, secondary sid; Window title format configurable (window.title variables: activeEditor · Editor parity checklist — BACKLOG · Issue #285 |

| 264. VS Code: Status bar parity | P2 | no | — | `.agents/requirements/vscode.md` | 5 checked 3 open · section '8. Status bar' in `.agents/requirements/vscode.md` · covers: Status bar 22px, Dark Modern dark hex 181818 (not classic blue), hex cccccc ; Extension status bar items with priority ordering, alignment left/righ; Status bar colours from theme (statusBar.* incl. debugging/noFolder/of · Editor parity checklist — BACKLOG · Issue #285 |

| 265. VS Code: Panel (bottom) parity | P2 | no | — | `.agents/requirements/vscode.md` | 0 checked 8 open · section '9. Panel (bottom)' in `.agents/requirements/vscode.md` · covers: Panel tabs: Problems, Output, Debug Console, Terminal, Ports, plus ext; Problems panel: grouped by file, severity icons, counts, filter input,; Output panel: channel picker, log levels, word wrap, clear, lock scrol · Editor parity checklist — BACKLOG · Issue #285 |

| 266. VS Code: Source Control (SCM) parity | P2 | no | — | `.agents/requirements/vscode.md` | 0 checked 10 open · section '11. Source Control (SCM)' in `.agents/requirements/vscode.md` · covers: SCM view: repositories section, changes tree (merge/staged/unstaged/un; Commit message input with validation, commit button + dropdown (commit; Stage/unstage file/hunk/line, discard changes, open diff, open file · Editor parity checklist — BACKLOG · Issue #285 |

| 267. VS Code: Run and Debug parity | P2 | no | `agent/annie-even-80-82` | `.agents/requirements/vscode.md` | 0 checked 7 open · section '12. Run and Debug' in `.agents/requirements/vscode.md` · covers: Run and Debug view: launch config picker, run/debug buttons, variables; Breakpoints: line, conditional, hit count, logpoints, exception breakp; Debug toolbar floating: continue, step over/into/out, restart, stop, d · slice: launch.json engine with named issues and variable substitution · Editor parity checklist — BACKLOG · Issue #285 |

| 268. VS Code: Testing parity | P2 | no | — | `.agents/requirements/vscode.md` | 1 checked 3 open · section '13. Testing' in `.agents/requirements/vscode.md` · covers: Test gutter icons (run/debug), inline results, test output panel; Test coverage: gutter decorations, coverage in explorer, summary; Test message diffs for assertion failures · Editor parity checklist — BACKLOG · Issue #285 |

| 269. VS Code: Extensions parity | P2 | no | — | `.agents/requirements/vscode.md` | 0 checked 9 open · section '14. Extensions' in `.agents/requirements/vscode.md` · covers: Extensions view: search marketplace, installed/recommended/disabled se; Extension detail page: readme, changelog, dependencies, contribution p; Install/uninstall/enable/disable per workspace, workspace recommendati · Editor parity checklist — BACKLOG · Issue #285 |

| 270. VS Code: Settings part 1 parity | P2 | no | `agent/annie-even-76-78` | `.agents/requirements/vscode.md` | 0 checked 12 open · section '15. Settings' in `.agents/requirements/vscode.md` · covers: Settings editor UI: search, modified filter, TOC tree, per-setting con; Settings scopes: user, remote, workspace, folder, language-specific ov; settings.json editing with schema IntelliSense, validation, hover docs · slice: last open settings keys ticked in batch-5 schema/defaults · Editor parity checklist — BACKLOG · Issue #285 |

| 271. VS Code: Settings part 2 parity | P2 | no | — | `.agents/requirements/vscode.md` | 0 checked 2 open · section '15. Settings' in `.agents/requirements/vscode.md` · covers: Debug settings, extensions settings, telemetry/privacy settings, updat; Customisation settings VS Code itself offers are all present and funct · Editor parity checklist — BACKLOG · Issue #285 |

| 272. VS Code: Keybindings parity | P2 | no | — | `.agents/requirements/vscode.md` | 3 checked 3 open · section '16. Keybindings' in `.agents/requirements/vscode.md` · covers: Default keymap exactly VS Code (VS Code profile ships keymap as layout; Keybinding hints in menus, palette, tooltips, welcome watermark; Accessibility: keybinding for every command, no mouse-only actions · Editor parity checklist — BACKLOG · Issue #285 |

| 273. VS Code: Themes and icons parity | P2 | no | — | `.agents/requirements/vscode.md` | 1 checked 8 open · section '17. Themes & icons' in `.agents/requirements/vscode.md` · covers: Colour themes: Dark Modern (default), Dark+, Light Modern, Light+, Dar; Theme token colours: TextMate scopes + semantic tokens per theme, exac; Workbench colour keys: full color registry (activityBar, sideBar, edit · Editor parity checklist — BACKLOG · Issue #285 |

| 274. VS Code: Command palette, quick open and navigation parity | P2 | no | — | `.agents/requirements/vscode.md` | 1 checked 5 open · section '18. Command palette, quick open & navigation' in `.agents/requirements/vscode.md` · covers: Quick open Ctrl+P: files fuzzy, recent editors first, symbols @, line ; Workspace symbol search Ctrl+T, editor symbol Ctrl+Shift+O with kind i; Go back/forward navigation history (Alt+Left/Right), cursor undo/redo · Editor parity checklist — BACKLOG · Issue #285 |

| 275. VS Code: Customisation options VS Code itself offers part 1 parity | P2 | no | — | `.agents/requirements/vscode.md` | 0 checked 12 open · section '19. Customisation options VS Code itself offers' in `.agents/requirements/vscode.md` · covers: Customize Layout menu: toggle/position activity bar (left/right/top/bo; View > Appearance: full screen, zen mode, centred layout, menu bar, ac; Editor layout presets and custom group arrangements · Editor parity checklist — BACKLOG · Issue #285 |

| 276. VS Code: Customisation options VS Code itself offers part 2 parity | P2 | no | — | `.agents/requirements/vscode.md` | 0 checked 3 open · section '19. Customisation options VS Code itself offers' in `.agents/requirements/vscode.md` · covers: Terminal tabs position, panel tab order drag; Notebook, chat, and secondary sidebar view placement options; All of the above reachable in Dockflow VS Code profile and persisted a · Editor parity checklist — BACKLOG · Issue #285 |

| 277. VS Code: Terminal parity | P2 | no | — | `.agents/requirements/vscode.md` | 0 checked 7 open · section '20. Terminal' in `.agents/requirements/vscode.md` · covers: Integrated terminal panel + editor-area terminals, tabs list, split te; Shell profiles per OS (PowerShell, cmd, Git Bash, bash, zsh, fish), de; Shell integration: command decorations, cwd detection, command navigat · Editor parity checklist — BACKLOG · Issue #285 |

| 278. VS Code: Languages, IntelliSense and tooling parity | P2 | no | — | `.agents/requirements/vscode.md` | 0 checked 7 open · section '21. Languages, IntelliSense & tooling' in `.agents/requirements/vscode.md` · covers: Language detection by extension/filename/first line, language mode pic; TextMate grammars + semantic tokens for bundled languages (TS/JS, JSON; Language server protocol client: completion, hover, definition, refere · Editor parity checklist — BACKLOG · Issue #285 |

| 279. VS Code: Workspace, window and files parity | P2 | no | — | `.agents/requirements/vscode.md` | 0 checked 6 open · section '22. Workspace, window & files' in `.agents/requirements/vscode.md` · covers: Open folder/file/workspace, multi-root .code-workspace files, recent w; Hot exit: unsaved buffers restored, backup of dirty files; Auto save modes, save all, revert file, save as, save with encoding/EO · Editor parity checklist — BACKLOG · Issue #285 |

| 280. VS Code: Accounts, sync and profiles parity | P2 | no | — | `.agents/requirements/vscode.md` | 0 checked 3 open · section '23. Accounts, sync & profiles' in `.agents/requirements/vscode.md` · covers: Accounts menu, sign-in providers (GitHub/Microsoft equivalents), avata; Settings Sync categories toggle, sync status, conflict resolution, syn; Profiles editor: create from current/template, switch, rename, delete, · Editor parity checklist — BACKLOG · Issue #285 |

| 281. VS Code: Chat / AI (Copilot surface) parity | P2 | no | — | `.agents/requirements/vscode.md` | 0 checked 3 open · section '24. Chat / AI (Copilot surface)' in `.agents/requirements/vscode.md` · covers: Secondary sidebar chat view, inline chat in editor (Ctrl+I), quick cha; Edit mode / agent mode concepts mapped to Dockflow chat + MCP tools; Inline completions (ghost text) accept/dismiss/partial accept · Editor parity checklist — BACKLOG · Issue #285 |

| 282. VS Code: Accessibility and i18n parity | P2 | no | — | `.agents/requirements/vscode.md` | 0 checked 4 open · section '25. Accessibility & i18n' in `.agents/requirements/vscode.md` · covers: Screen reader support, accessible views, high contrast themes, focus i; Keyboard-only operation of all workbench parts, focus order, skip link; Display language packs framework, locale setting, RTL considerations · Editor parity checklist — BACKLOG · Issue #285 |

| 283. VS Code: Exact-match visual test parity | P2 | no | — | `.agents/requirements/vscode.md` | 0 checked 9 open · section '26. Exact-match visual test' in `.agents/requirements/vscode.md` · covers: Side-by-side screenshot diff vs reference VS Code at same window size,; Geometry assertions: activity bar 48px, sidebar 300px default, tab bar; Colour sampling: activityBar/sideBar/editor/tab/panel/statusBar/titleB · Editor parity checklist — BACKLOG · Issue #285 |

| 284. VS Code: Hard rule — customisation only, no special cases parity | P2 | no | — | `.agents/requirements/vscode.md` | 1 checked 11 open · section '27. Hard rule — customisation only, no special cases' in `.agents/requirements/vscode.md` · covers: Zero profile-conditional rendering branches in shell/panel components ; Zero VS-Code-only components; activity bar, tabs, status bar, title ba; Every VS Code dimension (48px activity bar, 35px tabs, 22px status bar · Editor parity checklist — BACKLOG · Issue #285 |

| 285. VS Code: Commands parity | P2 | no | — | `.agents/requirements/vscode.md` | 91 checked 7 open · section '30. Commands (each in palette with VS Code id, title, category, keybinding)' in `.agents/requirements/vscode.md` · covers: Command `workbench.view.debug`; Command `workbench.action.debug.start`; Command `workbench.action.debug.stop` · Editor parity checklist — BACKLOG · Issue #285 |

| 286. Slide: File / Backstage part 1 parity | P2 | no | — | `.agents/requirements/slide.md` | 12 checked 12 open · section '1. File / Backstage' in `.agents/requirements/slide.md` · covers: New from custom / organisation templates; Open local file (`.pptx`, `.pptm`, `.ppt`, `.odp`, `.potx`, `.ppsx`, `; Open from cloud / recent / shared-with-me · Editor parity checklist — BACKLOG · Issue #281 |

| 287. Slide: File / Backstage part 2 parity | P2 | no | — | `.agents/requirements/slide.md` | 12 checked 12 open · section '1. File / Backstage' in `.agents/requirements/slide.md` · covers: Export: package for CD / package presentation (linked files, fonts, vi; Export: create handouts in Word; Export: change file type (all formats, see §23) · Editor parity checklist — BACKLOG · Issue #281 |

| 288. Slide: File / Backstage part 3 parity | P2 | no | — | `.agents/requirements/slide.md` | 12 checked 8 open · section '1. File / Backstage' in `.agents/requirements/slide.md` · covers: Options: Advanced (editing, cut/copy/paste, image size/quality, print,; Options: Customize Ribbon (add/remove/reorder tabs, groups, commands; ; Options: Quick Access Toolbar (customize, position, import/export) · Editor parity checklist — BACKLOG · Issue #281 |

| 289. Slide: Clipboard parity | P2 | no | — | `.agents/requirements/slide.md` | 6 checked 2 open · section '2.1 Clipboard' in `.agents/requirements/slide.md` · covers: Drag-and-drop move/copy (Ctrl-drag) within and between presentations (; Cross-app paste fidelity (Word, Excel, browser, image files) (slice 5: · Editor parity checklist — BACKLOG · Issue #281 |

| 290. Slide: Slides parity | P2 | no | — | `.agents/requirements/slide.md` | 8 checked 2 open · section '2.2 Slides' in `.agents/requirements/slide.md` · covers: New Slide dropdown: layout gallery with live previews (slice 2: 8-layo; New Slide from reuse-slides pane (browse file, keep source formatting, · Editor parity checklist — BACKLOG · Issue #281 |

| 291. Slide: Slides / Tables / Images parity | P2 | no | — | `.agents/requirements/slide.md` | 11 checked 1 open · section '3.1 Slides / Tables / Images' in `.agents/requirements/slide.md` · covers: Pictures: icons-as-pictures / insert from cloud (OneDrive/SharePoint)  · Editor parity checklist — BACKLOG · Issue #281 |

| 292. Slide: Illustrations: Shapes, Icons, SmartArt, Charts parity | P2 | no | — | `.agents/requirements/slide.md` | 5 checked 1 open · section '3.2 Illustrations: Shapes, Icons, SmartArt, Charts' in `.agents/requirements/slide.md` · covers: 3D Models: from device, from online sources (see §17) · Editor parity checklist — BACKLOG · Issue #281 |

| 293. Slide: Links parity | P2 | no | — | `.agents/requirements/slide.md` | 6 checked 1 open · section '3.3 Links' in `.agents/requirements/slide.md` · covers: Action settings: mouse click / mouse over → hyperlink, run program, ru · Editor parity checklist — BACKLOG · Issue #281 |

| 294. Slide: Text parity | P2 | no | — | `.agents/requirements/slide.md` | 10 checked 1 open · section '3.5 Text' in `.agents/requirements/slide.md` · covers: Equation: professional/linear format, ink equation recognition (slice  · Editor parity checklist — BACKLOG · Issue #281 |

| 295. Slide: Media: Audio / Video parity | P2 | no | — | `.agents/requirements/slide.md` | 9 checked 4 open · section '3.6 Media: Audio / Video' in `.agents/requirements/slide.md` · covers: Video: stock videos library (slice 14: category catalogue + search, pr; Media poster frame (current frame / image / reset) (slice 14: poster i; Playback options: start on click / automatically / in click sequence,  · Editor parity checklist — BACKLOG · Issue #281 |

| 296. Slide: Draw parity | P2 | no | — | `.agents/requirements/slide.md` | 12 checked 4 open · section '4. Draw' in `.agents/requirements/slide.md` · covers: Ink to Text (handwriting recognition); Ink to Math (handwritten equation → typeset equation); Ink annotations during slideshow saved/kept/discarded prompt · Editor parity checklist — BACKLOG · Issue #281 |

| 297. Slide: Design parity | P2 | no | — | `.agents/requirements/slide.md` | 19 checked 2 open · section '5. Design' in `.agents/requirements/slide.md` · covers: Design Ideas pane (AI layout suggestions, apply, dismiss, refresh) (sl; Multiple slide masters / themes in one presentation preserved (slice 1 · Editor parity checklist — BACKLOG · Issue #281 |

| 298. Slide: Transitions parity | P2 | no | — | `.agents/requirements/slide.md` | 13 checked 3 open · section '6. Transitions' in `.agents/requirements/slide.md` · covers: Exciting: Morph (see §17), Dissolve, Checkerboard, Blinds, Clock, Ripp; Dynamic Content transitions animate placeholders vs whole slide (slice; Transition round-trip fidelity (see §23) (slice 16: all kinds map to D · Editor parity checklist — BACKLOG · Issue #281 |

| 299. Slide: Effect options and timing parity | P2 | no | — | `.agents/requirements/slide.md` | 9 checked 4 open · section '7.2 Effect options & timing' in `.agents/requirements/slide.md` · covers: Text animation: group text by 1st/2nd/… level paragraphs, automaticall; Chart animation: as one object / by series / by category / by element ; SmartArt animation: one object / all at once / one by one / level by l · Editor parity checklist — BACKLOG · Issue #281 |

| 300. Slide: Animation Pane, triggers, preview parity | P2 | no | — | `.agents/requirements/slide.md` | 7 checked 3 open · section '7.3 Animation Pane, triggers, preview' in `.agents/requirements/slide.md` · covers: Animation Pane: expand/collapse grouped effects, advanced timeline (sl; Triggers: start effect on bookmark in audio/video (slice 17: modelled ; Copy animations between slides/presentations via paste (slice 17: mode · Editor parity checklist — BACKLOG · Issue #281 |

| 301. Slide: Slide Show parity | P2 | no | — | `.agents/requirements/slide.md` | 22 checked 8 open · section '8. Slide Show' in `.agents/requirements/slide.md` · covers: Start: Present in Teams / present online (slice 18: partial; Record Slide Show entry (see §9) (slice 18: partial; Slideshow: media controls on hover, volume, seek; action buttons / hyp · Editor parity checklist — BACKLOG · Issue #281 |

| 302. Slide: Record parity | P2 | no | — | `.agents/requirements/slide.md` | 11 checked 4 open · section '9. Record' in `.agents/requirements/slide.md` · covers: Export to MP4 / WMV; export progress + cancel (slice 19: partial; Screenshot / screen recording entry (see §3.1, §3.6) (slice 19: partia; Captions generated from recorded narration (transcription, edit captio · Editor parity checklist — BACKLOG · Issue #281 |

| 303. Slide: Review parity | P2 | no | — | `.agents/requirements/slide.md` | 10 checked 7 open · section '10. Review' in `.agents/requirements/slide.md` · covers: Spelling check (F7): dialog, ignore once/all, add to dictionary, chang; Thesaurus (Shift+F7): synonyms, antonyms, look up, insert (slice 20: p; Smart Lookup / Insights pane (definitions, web search) · Editor parity checklist — BACKLOG · Issue #281 |

| 304. Slide: Presentation views parity | P2 | no | — | `.agents/requirements/slide.md` | 3 checked 5 open · section '11.1 Presentation views' in `.agents/requirements/slide.md` · covers: Outline view (title/body text outline, promote/demote, move up/down, s; Slide Sorter view (grid thumbnails, zoom, drag reorder, multi-select, ; Notes Page view (slide image + notes placeholder, header/footer, page  · Editor parity checklist — BACKLOG · Issue #281 |

| 305. Slide: Show / zoom / window parity | P2 | no | — | `.agents/requirements/slide.md` | 7 checked 9 open · section '11.3 Show / zoom / window' in `.agents/requirements/slide.md` · covers: Ruler toggle, gridlines toggle, guides toggle (smart guides, drawing g; Colour/Grayscale: colour, grayscale, black and white (preview + print ; Arrange windows (cascade/tile), split, move splitter · Editor parity checklist — BACKLOG · Issue #281 |

| 306. Slide: Sections and Zoom parity | P2 | no | — | `.agents/requirements/slide.md` | 3 checked 6 open · section '11.4 Sections & Zoom' in `.agents/requirements/slide.md` · covers: Section header context menu, section slide count (slice 21: section sl; Summary Zoom: create from sections (summary slide, thumbnails, return ; Section Zoom: insert, link to section, return to zoom, zoom transition · Editor parity checklist — BACKLOG · Issue #281 |

| 307. Slide: Slide Layouts, Masters and Themes parity | P2 | no | — | `.agents/requirements/slide.md` | 19 checked 1 open · section '12. Slide Layouts, Masters & Themes' in `.agents/requirements/slide.md` · covers: Slide master bullet/numbering styles per level round-trip (slice 22: p · Editor parity checklist — BACKLOG · Issue #281 |

| 308. Slide: Geometry and editing part 1 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 12 open · section '13.1 Geometry & editing' in `.agents/requirements/slide.md` · covers: Full shape catalogue: lines (line, arrow, double arrow, curve, freefor; Draw shape with drag, Shift constrain (square/circle/45°), Ctrl draw f; Adjustment handles (yellow diamonds) per preset geometry, exact adjust · Editor parity checklist — BACKLOG · Issue #281 |

| 309. Slide: Geometry and editing part 2 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 5 open · section '13.1 Geometry & editing' in `.agents/requirements/slide.md` · covers: Selection Pane: list, rename, show/hide object, reorder z-order, multi; Grouping: group, ungroup, regroup; edit inside group; group formatting; Lock object (prevent move/format/delete, where supported) · Editor parity checklist — BACKLOG · Issue #281 |

| 310. Slide: Fill, outline, effects part 1 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 12 open · section '13.2 Fill, outline, effects' in `.agents/requirements/slide.md` · covers: Shape Styles gallery (theme style matrix: fill/line/effect presets); Solid fill: colour, transparency; Gradient fill: presets, type (linear/radial/rectangular/path), directi · Editor parity checklist — BACKLOG · Issue #281 |

| 311. Slide: Fill, outline, effects part 2 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 6 open · section '13.2 Fill, outline, effects' in `.agents/requirements/slide.md` · covers: 3-D Format: material, lighting (type, angle), surface; 3-D Rotation: presets, X/Y/Z rotation, perspective, distance from grou; Text effects parity (see §2.3): fill, outline, shadow, reflection, glo · Editor parity checklist — BACKLOG · Issue #281 |

| 312. Slide: Tables part 1 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 12 open · section '14. Tables' in `.agents/requirements/slide.md` · covers: Insert table (grid, dialog, draw); Table Styles gallery (light/medium/dark style families, theme variants; Table style options: header row, total row, banded rows, first column, · Editor parity checklist — BACKLOG · Issue #281 |

| 313. Slide: Tables part 2 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 9 open · section '14. Tables' in `.agents/requirements/slide.md` · covers: Alignment: horizontal/vertical cell alignment, text direction, cell ma; Row height auto-grow with text; text autofit/wrap in cells; overflow b; Select table/row/column/cell; keyboard navigation (Tab next cell, Tab  · Editor parity checklist — BACKLOG · Issue #281 |

| 314. Slide: Charts part 1 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 12 open · section '15. Charts' in `.agents/requirements/slide.md` · covers: Insert chart all types (see §3.2) with sample data; Chart data editor: embedded workbook grid, edit values/categories/seri; Edit data in full spreadsheet app; linked external workbook data, refr · Editor parity checklist — BACKLOG · Issue #281 |

| 315. Slide: Charts part 2 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 11 open · section '15. Charts' in `.agents/requirements/slide.md` · covers: Up/down bars, high-low lines (stock), series lines, drop lines; Chart area / plot area formatting: fill, border, effects, rounded corn; Legend position, overlay, font; title formatting and linked title from · Editor parity checklist — BACKLOG · Issue #281 |

| 316. Slide: SmartArt part 1 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 12 open · section '16. SmartArt' in `.agents/requirements/slide.md` · covers: Insert SmartArt gallery: all layouts; Text pane: edit nodes, promote/demote (Tab/Shift+Tab), add node, delet; Add Shape: before/after/above/below, add assistant (org chart), add bu · Editor parity checklist — BACKLOG · Issue #281 |

| 317. Slide: SmartArt part 2 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 3 open · section '16. SmartArt' in `.agents/requirements/slide.md` · covers: SmartArt size/position, alt text; SmartArt animation (see §7.2); SmartArt round-trip: diagram data, layout, style, colours (see §23) · Editor parity checklist — BACKLOG · Issue #281 |

| 318. Slide: 3D Models and Morph parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 11 open · section '17. 3D Models & Morph' in `.agents/requirements/slide.md` · covers: Insert 3D model from device (`.glb`, `.gltf`, `.fbx`, `.obj`, `.stl`, ; Insert 3D model from online/stock library (animated models where avail; 3D model views gallery (preset camera angles), turntable / pan & zoom  · Editor parity checklist — BACKLOG · Issue #281 |

| 319. Slide: Accessibility parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 12 open · section '18. Accessibility' in `.agents/requirements/slide.md` · covers: Accessibility Checker: missing alt text, reading order, colour contras; Alt text: title + description per object, auto-generated alt text (AI); Reading Order pane: reorder objects, set reading sequence, screen-read · Editor parity checklist — BACKLOG · Issue #281 |

| 320. Slide: Printing and Handouts part 1 parity | P2 | no | `agent/annie-even-84-86` | `.agents/requirements/slide.md` | 0 checked 12 open · section '19. Printing & Handouts' in `.agents/requirements/slide.md` · covers: Print backstage: printer picker, copies, collation, printer properties; Print range: all slides, selection, current slide, custom range, secti; Print layout: full-page slides · slice: print engine custom range, handout grids · Editor parity checklist — BACKLOG · Issue #281 |

| 321. Slide: Printing and Handouts part 2 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 1 open · section '19. Printing & Handouts' in `.agents/requirements/slide.md` · covers: PDF export print settings parity (see §23) · Editor parity checklist — BACKLOG · Issue #281 |

| 322. Slide: Keyboard Shortcuts parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 11 open · section '20. Keyboard Shortcuts' in `.agents/requirements/slide.md` · covers: General: Ctrl+N/O/S/P, Ctrl+W close, Ctrl+Z/Y undo/redo, F1 help, Ctrl; Clipboard/text: Ctrl+X/C/V, Ctrl+Alt+V paste special, Ctrl+B/I/U, Ctrl; Slides: Ctrl+M new slide, Ctrl+D duplicate slide/object, Ctrl+Shift+D  · Editor parity checklist — BACKLOG · Issue #281 |

| 323. Slide: Macros / VBA Status parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 11 open · section '21. Macros / VBA Status' in `.agents/requirements/slide.md` · covers: Macro security model documented: macros never auto-run on open; `.pptm` open: preserve macro project (VBA binary) untouched on round-t; Macros dialog (Alt+F8): list macros in presentation · Editor parity checklist — BACKLOG · Issue #281 |

| 324. Slide: Collaboration, Co-authoring and Comments part 1 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 12 open · section '22. Collaboration, Co-authoring & Comments' in `.agents/requirements/slide.md` · covers: Real-time co-authoring: multiple editors, live cursors/selections, pre; Presence: who is viewing/editing which slide, follow presenter / follo; Operational transform / CRDT merge of concurrent edits (text, shapes,  · Editor parity checklist — BACKLOG · Issue #281 |

| 325. Slide: Collaboration, Co-authoring and Comments part 2 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 5 open · section '22. Collaboration, Co-authoring & Comments' in `.agents/requirements/slide.md` · covers: Block authors / object locking during co-authoring, lock expiry; Compare/merge for non-real-time collaboration (see §10); Activity feed: who changed what, when (per slide) · Editor parity checklist — BACKLOG · Issue #281 |

| 326. Slide: Formats part 1 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 12 open · section '23.1 Formats' in `.agents/requirements/slide.md` · covers: `.pptx` open/save (OOXML PresentationML, ECMA-376 / ISO 29500 strict +; `.pptm` macro-enabled open/save (macro preservation, see §21); `.potx` / `.potm` template open/save; new presentation from template · Editor parity checklist — BACKLOG · Issue #281 |

| 327. Slide: Formats part 2 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 7 open · section '23.1 Formats' in `.agents/requirements/slide.md` · covers: HTML export; Import: Word outline (`.docx`) → slides; text outline → slides; Import: PDF → slides (editable reconstruction vs image-per-slide, docu · Editor parity checklist — BACKLOG · Issue #281 |

| 328. Slide: Round-trip fidelity part 1 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 12 open · section '23.2 Round-trip fidelity (open in Slide → save → reopen in PowerPoint, and vice versa)' in `.agents/requirements/slide.md` · covers: Slides, sections, slide order, hidden slides, custom shows preserved; Masters, layouts, themes (colours/fonts/effects/backgrounds) preserved; Placeholders, prompt text, layout inheritance preserved · Editor parity checklist — BACKLOG · Issue #281 |

| 329. Slide: Round-trip fidelity part 2 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 11 open · section '23.2 Round-trip fidelity (open in Slide → save → reopen in PowerPoint, and vice versa)' in `.agents/requirements/slide.md` · covers: Morph: transition + `!!` forced-matching names preserved; Media: embedded audio/video bytes, trim, poster frame, playback option; 3D models: model bytes, camera view, animation scene preserved · Editor parity checklist — BACKLOG · Issue #281 |

| 330. Slide: Core Editor and Canvas part 1 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 12 open · section '24. Core Editor & Canvas' in `.agents/requirements/slide.md` · covers: Slide canvas: click select, drag move, resize handles (8), rotate hand; Smart guides: alignment/distribution snapping with visual guides and s; Snap to grid/guides/shapes toggles and thresholds (see §11.3) · Editor parity checklist — BACKLOG · Issue #281 |

| 331. Slide: Core Editor and Canvas part 2 parity | P2 | no | — | `.agents/requirements/slide.md` | 0 checked 6 open · section '24. Core Editor & Canvas' in `.agents/requirements/slide.md` · covers: Copy/paste between Slide, Sheet, Document panels with format fidelity; Undo/redo across all operations incl. slide ops, animation edits, mast; Autosave indicator, dirty state, save-on-close prompt (see §1) · Editor parity checklist — BACKLOG · Issue #281 |

| 332. Sheet: File / Backstage part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 12 checked 12 open · section 'File / Backstage' in `.agents/requirements/sheet.md` · covers: New workbook from custom / user templates (.xltx/.xltm); Open .xlsx/.xlsm/.xlsb/.xls/.csv/.tsv/.txt/.ods/.xml/.html files (slic; Open from recent files list (with pin/unpin, remove) · Editor parity checklist — BACKLOG · Issue #280 |

| 333. Sheet: File / Backstage part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 12 checked 12 open · section 'File / Backstage' in `.agents/requirements/sheet.md` · covers: Share: invite people, copy link, permission levels (view/edit); Export to PDF; Export to XPS / other fixed formats · Editor parity checklist — BACKLOG · Issue #280 |

| 334. Sheet: File / Backstage part 3 parity | P2 | no | — | `.agents/requirements/sheet.md` | 12 checked 2 open · section 'File / Backstage' in `.agents/requirements/sheet.md` · covers: Startup screen with recent/pinned/templates; File associations / deep-link open by URL · Editor parity checklist — BACKLOG · Issue #280 |

| 335. Sheet: Clipboard parity | P2 | no | — | `.agents/requirements/sheet.md` | 8 checked 7 open · section 'Clipboard' in `.agents/requirements/sheet.md` · covers: Paste options floating toolbar after paste (keep source formatting, ma; Paste as picture / linked picture; Format Painter (double-click lock for repeated use) · Editor parity checklist — BACKLOG · Issue #280 |

| 336. Sheet: Font parity | P2 | no | — | `.agents/requirements/sheet.md` | 13 checked 4 open · section 'Font' in `.agents/requirements/sheet.md` · covers: Draw borders / draw border grid / erase border modes; Format Cells dialog: Font tab (all effects, preview); Mixed formatting within a cell (rich text runs: per-character font/siz · Editor parity checklist — BACKLOG · Issue #280 |

| 337. Sheet: Alignment parity | P2 | no | — | `.agents/requirements/sheet.md` | 12 checked 1 open · section 'Alignment' in `.agents/requirements/sheet.md` · covers: Format Cells dialog: Alignment tab (all options) · Editor parity checklist — BACKLOG · Issue #280 |

| 338. Sheet: Number parity | P2 | no | — | `.agents/requirements/sheet.md` | 14 checked 4 open · section 'Number' in `.agents/requirements/sheet.md` · covers: Format Cells dialog: Number tab with sample preview; General format auto-detection (numbers, dates, times, %, fractions, sc; Numbers stored as text warning + convert to number · Editor parity checklist — BACKLOG · Issue #280 |

| 339. Sheet: Styles parity | P2 | no | — | `.agents/requirements/sheet.md` | 7 checked 2 open · section 'Styles' in `.agents/requirements/sheet.md` · covers: PivotTable styles gallery + custom pivot styles; Slicer styles, timeline styles, chart styles (see respective sections) · Editor parity checklist — BACKLOG · Issue #280 |

| 340. Sheet: Cells parity | P2 | no | — | `.agents/requirements/sheet.md` | 15 checked 4 open · section 'Cells' in `.agents/requirements/sheet.md` · covers: Default column width setting; Protect sheet entry point (see Protection); Lock/unlock cells entry point · Editor parity checklist — BACKLOG · Issue #280 |

| 341. Sheet: Editing part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 10 checked 12 open · section 'Editing' in `.agents/requirements/sheet.md` · covers: Fill Across Sheets (all/contents/formats); Justify fill (redistribute text across width); Flash Fill (Ctrl+E) pattern extraction · Editor parity checklist — BACKLOG · Issue #280 |

| 342. Sheet: Editing part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 10 checked 12 open · section 'Editing' in `.agents/requirements/sheet.md` · covers: AutoComplete for text entries in column; Pick from drop-down list (Alt+Down) of column entries; AutoCorrect (capitalisation, replace text as you type, exceptions) · Editor parity checklist — BACKLOG · Issue #280 |

| 343. Sheet: Editing part 3 parity | P2 | no | — | `.agents/requirements/sheet.md` | 10 checked 1 open · section 'Editing' in `.agents/requirements/sheet.md` · covers: Mini toolbar on selection/right-click (font, size, bold, fill, borders · Editor parity checklist — BACKLOG · Issue #280 |

| 344. Sheet: Tables parity | P2 | no | — | `.agents/requirements/sheet.md` | 7 checked 6 open · section 'Tables' in `.agents/requirements/sheet.md` · covers: Table auto-expansion when typing adjacent/below; Insert/delete table rows/columns from context menu; Summarize with PivotTable from table · Editor parity checklist — BACKLOG · Issue #280 |

| 345. Sheet: Illustrations part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Illustrations' in `.agents/requirements/sheet.md` · covers: Insert Pictures (file, stock images, online pictures); Insert Icons (icon library, recolor/resize); Insert 3D Models (rotate, pan, zoom views) · Editor parity checklist — BACKLOG · Issue #280 |

| 346. Sheet: Illustrations part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 6 open · section 'Illustrations' in `.agents/requirements/sheet.md` · covers: Arrange: bring forward/send backward/to front/to back, selection pane; Align/distribute objects (left/center/right/top/middle/bottom, distrib; Group/ungroup objects, rotate/flip · Editor parity checklist — BACKLOG · Issue #280 |

| 347. Sheet: Charts (all types) part 1 parity | P2 | no | `agent/annie-even-88-90` | `.agents/requirements/sheet.md` | 4 checked 12 open · section 'Charts (all types)' in `.agents/requirements/sheet.md` · covers: Column: clustered, stacked, 100% stacked; 3-D variants (slice 18: clus; Bar: clustered, stacked, 100% stacked; 3-D variants (slice 18: cluster; Line: plain, stacked, 100% stacked, with markers variants; 3-D line (s · slice: histogram + Pareto chart types · Editor parity checklist — BACKLOG · Issue #280 |

| 348. Sheet: Charts (all types) part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 4 checked 12 open · section 'Charts (all types)' in `.agents/requirements/sheet.md` · covers: Histogram, Pareto (sorted histogram + cumulative line) (slice: histogr; Box and Whisker; Waterfall · Editor parity checklist — BACKLOG · Issue #280 |

| 349. Sheet: Charts (all types) part 3 parity | P2 | no | — | `.agents/requirements/sheet.md` | 4 checked 12 open · section 'Charts (all types)' in `.agents/requirements/sheet.md` · covers: Axis formatting: bounds, units, tick marks/labels, number format, log ; Data labels: value, category, series, percentage, leader lines, custom; Data points individual formatting, vary colors by point/slice (slice 1 · Editor parity checklist — BACKLOG · Issue #280 |

| 350. Sheet: Charts (all types) part 4 parity | P2 | no | — | `.agents/requirements/sheet.md` | 4 checked 3 open · section 'Charts (all types)' in `.agents/requirements/sheet.md` · covers: Alt text, chart title linked to cell (slice 18: title linked to cell d; Animation on chart data change (where Excel does); Copy chart as image / paste into other apps preserving fidelity · Editor parity checklist — BACKLOG · Issue #280 |

| 351. Sheet: Sparklines parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 10 open · section 'Sparklines' in `.agents/requirements/sheet.md` · covers: Line sparklines; Column sparklines; Win/Loss sparklines · Editor parity checklist — BACKLOG · Issue #280 |

| 352. Sheet: Filters, Slicers, Timelines parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 10 open · section 'Filters, Slicers, Timelines' in `.agents/requirements/sheet.md` · covers: Insert Slicer for table/pivot (multi-field); Slicer buttons, multi-select mode, clear filter; Slicer settings: caption, hide items with no data, sort order, custom  · Editor parity checklist — BACKLOG · Issue #280 |

| 353. Sheet: Links parity | P2 | no | — | `.agents/requirements/sheet.md` | 7 checked 1 open · section 'Links' in `.agents/requirements/sheet.md` · covers: Auto-hyperlink detection for URLs/emails while typing (slice 15: sheet · Editor parity checklist — BACKLOG · Issue #280 |

| 354. Sheet: Text parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 9 open · section 'Text' in `.agents/requirements/sheet.md` · covers: Text Box (horizontal/vertical), draw text box; Header & Footer insertion (see Page Layout/Printing); WordArt styles, text effects (shadow, reflection, glow, bevel, 3-D rot · Editor parity checklist — BACKLOG · Issue #280 |

| 355. Sheet: Draw part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Draw' in `.agents/requirements/sheet.md` · covers: Draw with touch/mouse toggle; Pens: ballpoint pen, pencil, highlighter (color/thickness picker); Add pen, custom pen colors · Editor parity checklist — BACKLOG · Issue #280 |

| 356. Sheet: Draw part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 1 open · section 'Draw' in `.agents/requirements/sheet.md` · covers: Ink to text / handwriting recognition entry · Editor parity checklist — BACKLOG · Issue #280 |

| 357. Sheet: Page Setup parity | P2 | no | — | `.agents/requirements/sheet.md` | 14 checked 1 open · section 'Page Setup' in `.agents/requirements/sheet.md` · covers: Background picture for sheet (screen only) · Editor parity checklist — BACKLOG · Issue #280 |

| 358. Sheet: Scale to Fit / Sheet Options parity | P2 | no | — | `.agents/requirements/sheet.md` | 3 checked 1 open · section 'Scale to Fit / Sheet Options' in `.agents/requirements/sheet.md` · covers: Arrange objects (bring/send, selection pane, align, group, rotate) · Editor parity checklist — BACKLOG · Issue #280 |

| 359. Sheet: Function Library (by category) part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 1 checked 12 open · section 'Function Library (by category)' in `.agents/requirements/sheet.md` · covers: AutoSum / Recently Used / Financial / Logical / Text / Date & Time / L; Function argument dialog (per-argument inputs, live result, help link); Formula AutoComplete (function names, defined names, structured refere · Editor parity checklist — BACKLOG · Issue #280 |

| 360. Sheet: Function Library (by category) part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 1 checked 12 open · section 'Function Library (by category)' in `.agents/requirements/sheet.md` · covers: Statistical distributions: NORM.DIST/S.DIST/INV/S.INV, T.DIST/2T/RT/IN; Statistical tests: T.TEST, F.TEST, CHISQ.TEST, Z.TEST, PROB, FREQUENCY; Logical: IF, IFS, IFERROR, IFNA, AND, OR, XOR, NOT, TRUE, FALSE, SWITC · Editor parity checklist — BACKLOG · Issue #280 |

| 361. Sheet: Function Library (by category) part 3 parity | P2 | no | — | `.agents/requirements/sheet.md` | 1 checked 12 open · section 'Function Library (by category)' in `.agents/requirements/sheet.md` · covers: Financial: PV, FV, PMT, IPMT, PPMT, NPER, RATE, NPV, XNPV, IRR, XIRR, ; Financial depreciation: DB, DDB, SLN, SYD, VDB, AMORDEGRC, AMORLINC; Financial securities: PRICE, YIELD, PRICEDISC, YIELDDISC, PRICEMAT, YI · Editor parity checklist — BACKLOG · Issue #280 |

| 362. Sheet: Function Library (by category) part 4 parity | P2 | no | — | `.agents/requirements/sheet.md` | 1 checked 9 open · section 'Function Library (by category)' in `.agents/requirements/sheet.md` · covers: Spill range reference operator (#), spill errors; Structured/table references inside formulas (see Tables); 3-D references (Sheet1:Sheet3!A1) and their function restrictions · Editor parity checklist — BACKLOG · Issue #280 |

| 363. Sheet: Dynamic Arrays and LAMBDA part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Dynamic Arrays & LAMBDA' in `.agents/requirements/sheet.md` · covers: Dynamic array spill behaviour (results spill into adjacent empty cells; #SPILL! when spill range blocked, spill range outline/selection; FILTER, SORT, SORTBY, UNIQUE, SEQUENCE, RANDARRAY (see Lookup) · Editor parity checklist — BACKLOG · Issue #280 |

| 364. Sheet: Dynamic Arrays and LAMBDA part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 2 open · section 'Dynamic Arrays & LAMBDA' in `.agents/requirements/sheet.md` · covers: TRANSLATE, DETECTLANGUAGE functions; CHECKBOX rich value / in-cell checkbox · Editor parity checklist — BACKLOG · Issue #280 |

| 365. Sheet: Defined Names parity | P2 | no | — | `.agents/requirements/sheet.md` | 6 checked 5 open · section 'Defined Names' in `.agents/requirements/sheet.md` · covers: Create names from selection (top row, left column, bottom row, right c; Use in Formula menu (paste name into formula); Named ranges navigate via Name Box / Go To · Editor parity checklist — BACKLOG · Issue #280 |

| 366. Sheet: Formula Auditing parity | P2 | no | — | `.agents/requirements/sheet.md` | 9 checked 4 open · section 'Formula Auditing' in `.agents/requirements/sheet.md` · covers: Error checking rules options (inconsistent formula, unlock cells conta; Trace Error (precedent arrows to error source); Formula view column width auto-adjust behaviour · Editor parity checklist — BACKLOG · Issue #280 |

| 367. Sheet: Calculation parity | P2 | no | — | `.agents/requirements/sheet.md` | 10 checked 2 open · section 'Calculation' in `.agents/requirements/sheet.md` · covers: Multi-threaded calculation (server-side parallel calc) (slice 19: depe; Spill/dynamic array calc in dependency order · Editor parity checklist — BACKLOG · Issue #280 |

| 368. Sheet: Get and Transform (Power Query) part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Get & Transform (Power Query)' in `.agents/requirements/sheet.md` · covers: Get Data menu: from file (workbook, text/CSV, XML, JSON, PDF, folder); Get Data from database (SQL Server, Access, Analysis Services, Oracle,; Get Data from Azure / cloud services · Editor parity checklist — BACKLOG · Issue #280 |

| 369. Sheet: Get and Transform (Power Query) part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Get & Transform (Power Query)' in `.agents/requirements/sheet.md` · covers: Sort ascending/descending, multi-column sort; Split column by delimiter / number of characters / positions / case / ; Merge columns, extract text (length, first/last chars, range, text bef · Editor parity checklist — BACKLOG · Issue #280 |

| 370. Sheet: Get and Transform (Power Query) part 3 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Get & Transform (Power Query)' in `.agents/requirements/sheet.md` · covers: Locale-aware type conversion; Add column: custom column (M formula), conditional column, index colum; Date/time transforms (date only, year, month, day, week, quarter, day  · Editor parity checklist — BACKLOG · Issue #280 |

| 371. Sheet: Get and Transform (Power Query) part 4 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 11 open · section 'Get & Transform (Power Query)' in `.agents/requirements/sheet.md` · covers: Close & Load / Close & Load To; Refresh query / refresh all, background refresh, refresh on open, refr; Query properties: enable fast data load, privacy levels, formula firew · Editor parity checklist — BACKLOG · Issue #280 |

| 372. Sheet: Queries and Connections parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 11 open · section 'Queries & Connections' in `.agents/requirements/sheet.md` · covers: Queries & Connections pane (queries tab, connections tab); Workbook connections list, connection properties dialog; Refresh All (Ctrl+Alt+F5), refresh single connection · Editor parity checklist — BACKLOG · Issue #280 |

| 373. Sheet: Sort and Filter parity | P2 | no | — | `.agents/requirements/sheet.md` | 8 checked 5 open · section 'Sort & Filter' in `.agents/requirements/sheet.md` · covers: Custom lists management (create from cells, type entries, delete) (sli; Filter dropdown: sort options, clear filter, filter by color/icon, tex; Search box in filter dropdown, select all / checkbox value list (incl. · Editor parity checklist — BACKLOG · Issue #280 |

| 374. Sheet: Data Tools parity | P2 | no | `agent/annie-even-82-86` | `.agents/requirements/sheet.md` | 8 checked 7 open · section 'Data Tools' in `.agents/requirements/sheet.md` · covers: Data Validation entry (see dedicated section); Relationships (data model table relationships manage dialog); Manage Data Model (Power Pivot window: diagram view, data view, measur · slice: data-model engine tables/relationships/measures/calculated columns · Editor parity checklist — BACKLOG · Issue #280 |

| 375. Sheet: Review part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 8 checked 12 open · section 'Review' in `.agents/requirements/sheet.md` · covers: Proofing: Spelling check (F7) dialog, suggestions, ignore/add to dicti; Thesaurus pane; Smart Lookup / Insights pane (definitions, web search) concept · Editor parity checklist — BACKLOG · Issue #280 |

| 376. Sheet: Review part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 8 checked 1 open · section 'Review' in `.agents/requirements/sheet.md` · covers: Comments in co-authoring with presence (see Collaboration) · Editor parity checklist — BACKLOG · Issue #280 |

| 377. Sheet: Window parity | P2 | no | — | `.agents/requirements/sheet.md` | 10 checked 1 open · section 'Window' in `.agents/requirements/sheet.md` · covers: Macros view entry (see Automate) · Editor parity checklist — BACKLOG · Issue #280 |

| 378. Sheet: Sheet / Grid Display part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Sheet / Grid Display' in `.agents/requirements/sheet.md` · covers: Row heights/column widths rendering, hidden row/col indicators; Sheet tab bar (scroll, active tab, tab colors, add sheet button); Status bar: ready/edit mode, average/count/sum of selection, caps/num/ · Editor parity checklist — BACKLOG · Issue #280 |

| 379. Sheet: Sheet / Grid Display part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 1 open · section 'Sheet / Grid Display' in `.agents/requirements/sheet.md` · covers: Multiple monitor / window resize behaviour · Editor parity checklist — BACKLOG · Issue #280 |

| 380. Sheet: Automate / Macros / VBA part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Automate / Macros / VBA' in `.agents/requirements/sheet.md` · covers: Record Macro (name, shortcut key, store in workbook/personal/new, desc; Stop recording, relative references toggle; Run macro dialog (list, run, step into, edit, delete, options) · Editor parity checklist — BACKLOG · Issue #280 |

| 381. Sheet: Automate / Macros / VBA part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 7 open · section 'Automate / Macros / VBA' in `.agents/requirements/sheet.md` · covers: Form controls: button, combo box, check box, spin button, list box, op; ActiveX controls status (explicitly decided); Assign macro to shape/button/control · Editor parity checklist — BACKLOG · Issue #280 |

| 382. Sheet: PivotTables and PivotCharts part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'PivotTables & PivotCharts' in `.agents/requirements/sheet.md` · covers: Insert PivotTable dialog (source table/range/external/data model, dest; Recommended PivotTables; PivotTable Fields pane (search, field list, drag to Filters/Columns/Ro · Editor parity checklist — BACKLOG · Issue #280 |

| 383. Sheet: PivotTables and PivotCharts part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'PivotTables & PivotCharts' in `.agents/requirements/sheet.md` · covers: Report filter pages (show report filter pages); Grand totals on/off for rows/columns, subtotals position (top/bottom/d; Layout: compact/outline/tabular form, blank rows, repeat all item labe · Editor parity checklist — BACKLOG · Issue #280 |

| 384. Sheet: PivotTables and PivotCharts part 3 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 9 open · section 'PivotTables & PivotCharts' in `.agents/requirements/sheet.md` · covers: Implicit measures, explicit measures in field list; PivotChart insertion (from pivot or data); PivotChart field buttons (show/hide, filter from chart), field list li · Editor parity checklist — BACKLOG · Issue #280 |

| 385. Sheet: Conditional Formatting parity | P2 | no | — | `.agents/requirements/sheet.md` | 5 checked 11 open · section 'Conditional Formatting' in `.agents/requirements/sheet.md` · covers: Data Bars (gradient/solid, min/max types: number/percent/formula/perce; Color Scales (2-color, 3-color, min/mid/max types and values); Icon Sets (directional, shapes, indicators, ratings; icon thresholds v · Editor parity checklist — BACKLOG · Issue #280 |

| 386. Sheet: Data Validation parity | P2 | no | — | `.agents/requirements/sheet.md` | 7 checked 5 open · section 'Data Validation' in `.agents/requirements/sheet.md` · covers: Circle invalid data / clear validation circles (slice 4: server readou; Copy validation via paste special; Dropdown search/autocomplete behaviour · Editor parity checklist — BACKLOG · Issue #280 |

| 387. Sheet: Protection part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Protection' in `.agents/requirements/sheet.md` · covers: Protect Sheet dialog: password, allow list (select locked/unlocked, fo; Unprotect sheet (password prompt); Locked cell attribute, hidden formula attribute (Format Cells Protecti · Editor parity checklist — BACKLOG · Issue #280 |

| 388. Sheet: Protection part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 1 open · section 'Protection' in `.agents/requirements/sheet.md` · covers: Protection enforced server-side (client cannot bypass via API) · Editor parity checklist — BACKLOG · Issue #280 |

| 389. Sheet: Collaboration / Co-authoring / Comments part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Collaboration / Co-authoring / Comments' in `.agents/requirements/sheet.md` · covers: Real-time co-authoring: multiple editors, live cell edits via websocke; Presence: avatars, colored selection carets per collaborator, name fla; Follow collaborator view mode · Editor parity checklist — BACKLOG · Issue #280 |

| 390. Sheet: Collaboration / Co-authoring / Comments part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 4 open · section 'Collaboration / Co-authoring / Comments' in `.agents/requirements/sheet.md` · covers: Guest/anonymous link editing rules; Permission enforcement server-side (viewer cannot edit via API); Activity feed / file activity · Editor parity checklist — BACKLOG · Issue #280 |

| 391. Sheet: Accessibility part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Accessibility' in `.agents/requirements/sheet.md` · covers: Full keyboard operability of grid, ribbon (Alt keytips), dialogs, pane; Screen reader support: cell address/value/formula announcement, sheet ; Accessibility Checker rules (alt text, table header, merged cells, she · Editor parity checklist — BACKLOG · Issue #280 |

| 392. Sheet: Accessibility part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 1 open · section 'Accessibility' in `.agents/requirements/sheet.md` · covers: Keyboard shortcut discoverability (tooltips show shortcuts) · Editor parity checklist — BACKLOG · Issue #280 |

| 393. Sheet: Printing / Page Setup part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Printing / Page Setup' in `.agents/requirements/sheet.md` · covers: Print preview (accurate pagination, zoom, page navigation); Printer selection, copies, collation; Print what: active sheets, entire workbook, selection, selected chart/ · Editor parity checklist — BACKLOG · Issue #280 |

| 394. Sheet: Printing / Page Setup part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 6 open · section 'Printing / Page Setup' in `.agents/requirements/sheet.md` · covers: Black & white, draft quality printing; Page breaks manual/automatic, break preview adjustment; Print area multiple ranges (each on separate page) · Editor parity checklist — BACKLOG · Issue #280 |

| 395. Sheet: Keyboard Shortcuts part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Keyboard Shortcuts' in `.agents/requirements/sheet.md` · covers: Navigation: arrows, Ctrl+arrows, Home, Ctrl+Home/End, PageUp/Down, Alt; Selection: Shift+arrows, Ctrl+Shift+arrows, Ctrl+A, Ctrl+Space, Shift+; Editing: F2, Enter, Tab, Esc, Backspace/Delete, Ctrl+Enter, Alt+Enter, · Editor parity checklist — BACKLOG · Issue #280 |

| 396. Sheet: Keyboard Shortcuts part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Keyboard Shortcuts' in `.agents/requirements/sheet.md` · covers: Quick Access Toolbar Alt+1..9; Table/filter: Ctrl+T table, Ctrl+Shift+L filter, Alt+Down filter dropd; Chart: F11 chart sheet, Alt+F1 embedded chart · Editor parity checklist — BACKLOG · Issue #280 |

| 397. Sheet: File Formats and Round-Trip Fidelity part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'File Formats & Round-Trip Fidelity' in `.agents/requirements/sheet.md` · covers: .xlsx read: values, formulas, styles, dimensions, merged cells, freeze; .xlsx write lossless round-trip of all features in this checklist; .xlsm read/write incl. macro (vbaProject) preservation · Editor parity checklist — BACKLOG · Issue #280 |

| 398. Sheet: File Formats and Round-Trip Fidelity part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'File Formats & Round-Trip Fidelity' in `.agents/requirements/sheet.md` · covers: XML spreadsheet 2003 import/export, XML maps (see Data); Charts round-trip: type, series, axes, formatting, data labels, trendl; PivotTables round-trip: cache, layout, fields, calculated fields, styl · Editor parity checklist — BACKLOG · Issue #280 |

| 399. Sheet: File Formats and Round-Trip Fidelity part 3 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'File Formats & Round-Trip Fidelity' in `.agents/requirements/sheet.md` · covers: Print settings/page setup/header-footer round-trip; Themes/styles round-trip: theme colors/fonts/effects, cell/table/pivot; Custom number formats round-trip verbatim · Editor parity checklist — BACKLOG · Issue #280 |

| 400. Sheet: File Formats and Round-Trip Fidelity part 4 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 1 open · section 'File Formats & Round-Trip Fidelity' in `.agents/requirements/sheet.md` · covers: Large file streaming parse/export server-side without loading all in c · Editor parity checklist — BACKLOG · Issue #280 |

| 401. Sheet: Performance and Limits part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Performance & Limits' in `.agents/requirements/sheet.md` · covers: Grid limits: 1,048,576 rows × 16,384 columns (XFD) addressable; Cell character limit 32,767; formula length 8,192; arguments 255; nest; Function argument / array size limits matching Excel · Editor parity checklist — BACKLOG · Issue #280 |

| 402. Sheet: Performance and Limits part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 5 open · section 'Performance & Limits' in `.agents/requirements/sheet.md` · covers: Copy/paste of 100k+ cells, fill of large ranges; Undo history depth at least 100 actions; Memory limits / graceful degradation errors matching Excel messages wh · Editor parity checklist — BACKLOG · Issue #280 |

| 403. Sheet: Error Values and Diagnostics part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Error Values & Diagnostics' in `.agents/requirements/sheet.md` · covers: #DIV/0! division by zero/empty; #N/A not available (NA(), lookup miss); #NAME? unknown name/function · Editor parity checklist — BACKLOG · Issue #280 |

| 404. Sheet: Error Values and Diagnostics part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 8 open · section 'Error Values & Diagnostics' in `.agents/requirements/sheet.md` · covers: #BLOCKED! blocked external content / linked data; #UNKNOWN! unrecognized rich data; #BUSY! async function pending (where applicable) · Editor parity checklist — BACKLOG · Issue #280 |

| 405. Sheet: Custom Number Formats part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Custom Number Formats' in `.agents/requirements/sheet.md` · covers: Format code sections: positive;negative;zero;text; Placeholders 0, #, ? digit behaviour; Decimal point, thousands separator, scaling commas (thousands/millions · Editor parity checklist — BACKLOG · Issue #280 |

| 406. Sheet: Custom Number Formats part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 3 open · section 'Custom Number Formats' in `.agents/requirements/sheet.md` · covers: Built-in formats cannot be deleted, custom stored in workbook; Format code validation/error handling; TEXT() function using format codes identically to cell formatting · Editor parity checklist — BACKLOG · Issue #280 |

| 407. Sheet: Themes and Styles (system) parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 10 open · section 'Themes & Styles (system)' in `.agents/requirements/sheet.md` · covers: Theme color palette: 12 theme colors (lt1/dk1/lt2/dk2/accent1-6/hlink/; Theme fonts major/minor (headings/body) propagation; Theme effects (lines/fills) for shapes/charts/SmartArt · Editor parity checklist — BACKLOG · Issue #280 |

| 408. Sheet: Grid and Cell Fundamentals part 1 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 12 open · section 'Grid & Cell Fundamentals' in `.agents/requirements/sheet.md` · covers: Cell selection, active cell, range selection visuals; Row/column headers, select all corner, header highlighting of selectio; Gridlines rendering, cell borders rendering at all zooms · Editor parity checklist — BACKLOG · Issue #280 |

| 409. Sheet: Grid and Cell Fundamentals part 2 parity | P2 | no | — | `.agents/requirements/sheet.md` | 0 checked 11 open · section 'Grid & Cell Fundamentals' in `.agents/requirements/sheet.md` · covers: Sheet name quoting in references ('My Sheet'!A1); Column letters A..XFD, row numbers, R1C1 headers toggle; Frozen pane rendering + split rendering · Editor parity checklist — BACKLOG · Issue #280 |

| 410. Video: Open / Sources part 1 parity | P3 | no | — | `.agents/requirements/video.md` | 9 checked 12 open · section '1. Open / Sources' in `.agents/requirements/video.md` · covers: Drag-and-drop files/folders/URLs onto panel, tab, and pinned app; Open from Explorer/omnibar/search: video extensions route to Video pan; Open capture device (camera, screen, microphone · Editor parity checklist — BACKLOG · Issue #289 |

| 411. Video: Open / Sources part 2 parity | P3 | no | — | `.agents/requirements/video.md` | 9 checked 1 open · section '1. Open / Sources' in `.agents/requirements/video.md` · covers: File changed/moved/deleted while queued: relink prompt, queue survives · Editor parity checklist — BACKLOG · Issue #289 |

| 412. Video: Containers and Formats (decode) parity | P3 | no | — | `.agents/requirements/video.md` | 19 checked 2 open · section '2. Containers & Formats (decode)' in `.agents/requirements/video.md` · covers: Image sequences (PNG/JPEG/TIFF frames) as video with fps choice; Archive playback: zip/rar/7z containing media (stream from archive) · Editor parity checklist — BACKLOG · Issue #289 |

| 413. Video: Video Codecs parity | P3 | no | — | `.agents/requirements/video.md` | 13 checked 3 open · section '3. Video Codecs (decode, direct or transcoded) — slice 38: catalogue (`packages/client/src/lib/video-codecs.ts`), classify/plan/HDR/geometry engine, Codecs sidebar section, `video.codec*` auto-MCP' in `.agents/requirements/video.md` · covers: HDR10 (PQ, static metadata), HDR10+, HLG, Dolby Vision (profile handli; 3D video: side-by-side/top-bottom/frame-packed MVC status + display mo; Alpha-channel video (WebM VP9 alpha, ProRes 4444) over panel backgroun · Editor parity checklist — BACKLOG · Issue #289 |

| 414. Video: Audio Codecs and Tracks (decode) parity | P3 | no | — | `.agents/requirements/video.md` | 11 checked 2 open · section '4. Audio Codecs & Tracks (decode) — slice 39: catalogue (`packages/client/src/lib/video-audio-codecs.ts`), classify/plan/layout/track-selection engine, Audio codecs sidebar section, `video.audioCodec*` auto-MCP' in `.agents/requirements/video.md` · covers: Multiple audio tracks: switch mid-playback without restart/seek loss; External audio file load (dub/commentary) with delay adjustment · Editor parity checklist — BACKLOG · Issue #289 |

| 415. Video: Playback Controls parity | P3 | no | — | `.agents/requirements/video.md` | 25 checked 3 open · section '5. Playback Controls' in `.agents/requirements/video.md` · covers: Play/pause (button, space, click video, media keys, MCP); Frame-by-frame step forward; step backward (server frame fetch); Video track enable/disable (audio-only mode) · Editor parity checklist — BACKLOG · Issue #289 |

| 416. Video: Seeking and Timeline parity | P3 | no | — | `.agents/requirements/video.md` | 9 checked 3 open · section '6. Seeking & Timeline' in `.agents/requirements/video.md` · covers: Keyframe-accurate vs frame-accurate seek (server GOP handling); Seek in transcoded stream without full re-encode restart delay; Seek beyond buffered range restarts pipeline at target (fast) · Editor parity checklist — BACKLOG · Issue #289 |

| 417. Video: Subtitles and Captions parity | P3 | no | — | `.agents/requirements/video.md` | 19 checked 4 open · section '7. Subtitles & Captions' in `.agents/requirements/video.md` · covers: Closed captions CEA-608/708 extraction + display; Download subtitles from OpenSubtitles-class provider (account, hash ma; Subtitle search by title/episode with language filter + rating · Editor parity checklist — BACKLOG · Issue #289 |

| 418. Video: Window, Fullscreen and Mini-Player parity | P3 | no | — | `.agents/requirements/video.md` | 11 checked 5 open · section '9. Window, Fullscreen & Mini-Player' in `.agents/requirements/video.md` · covers: Fullscreen on chosen display (Tauri/multi-monitor status); Always-on-top toggle (Tauri; in-app floating equivalent on web); Video embedded vs separate window modes (Dockview tab/floating) · Editor parity checklist — BACKLOG · Issue #289 |

| 419. Video: Audio Output and Effects parity | P3 | no | — | `.agents/requirements/video.md` | 12 checked 2 open · section '10. Audio Output & Effects' in `.agents/requirements/video.md` · covers: Gapless audio-track transitions in playlist (audio files); Crossfade between playlist items (configurable seconds) · Editor parity checklist — BACKLOG · Issue #289 |

| 420. Video: Media Library parity | P3 | no | — | `.agents/requirements/video.md` | 12 checked 1 open · section '12. Media Library' in `.agents/requirements/video.md` · covers: Cover/poster art: embedded, folder art, fetched (provider choice, §32) · Editor parity checklist — BACKLOG · Issue #289 |

| 421. Video: Metadata and Information parity | P3 | no | `agent/annie-even-94-96` | `.agents/requirements/video.md` | 9 checked 2 open · section '13. Metadata & Information' in `.agents/requirements/video.md` · covers: Statistics: frames decoded/dropped, bitrate graph, buffer health; Real-time input/bitrate readout (status contribution) · slice: redaction hardening for signed-URL parameters and sensitive keys · Editor parity checklist — BACKLOG · Issue #289 |

| 422. Video: Chapters, Bookmarks and Editions — chapters depth: engine, parity | P3 | no | — | `.agents/requirements/video.md` | 6 checked 2 open · section '14. Chapters, Bookmarks & Editions — chapters depth: engine (`packages/client/src/lib/video-chapters.ts`), Chapters sidebar section, `video.chapters*` auto-MCP' in `.agents/requirements/video.md` · covers: MKV editions / ordered chapters (segment linking) playback; DVD titles/chapters/angles menus (§22) · Editor parity checklist — BACKLOG · Issue #289 |

| 423. Video: Network Streaming (input) parity | P3 | no | — | `.agents/requirements/video.md` | 14 checked 5 open · section '15. Network Streaming (input)' in `.agents/requirements/video.md` · covers: DASH live/VOD adaptive switching (manual quality override); FTP/SFTP/SMB/NFS file playback via server fetch (host-access gated); Reconnect on drop with position/buffer recovery; retry count setting · Editor parity checklist — BACKLOG · Issue #289 |

| 424. Video: Deinterlace, Cadence and Frame Handling parity | P3 | no | — | `.agents/requirements/video.md` | 5 checked 4 open · section '16. Deinterlace, Cadence & Frame Handling' in `.agents/requirements/video.md` · covers: Frame dropping/duplication policy under load (never audio drift); A/V sync correction: clock source, drift compensation, resync button; Variable frame rate content handled without sync loss · Editor parity checklist — BACKLOG · Issue #289 |

| 425. Video: Disc and Physical Media parity | P3 | no | — | `.agents/requirements/video.md` | 4 checked 3 open · section '22. Disc & Physical Media' in `.agents/requirements/video.md` · covers: DVD-Video: menus, titles, chapters, angles, subtitles, audio, region s; Audio CD playback + track list + CDDB/metadata lookup; Disc eject / drive selection (host/Tauri status) · Editor parity checklist — BACKLOG · Issue #289 |

| 426. Video: Capture Devices parity | P3 | no | — | `.agents/requirements/video.md` | 3 checked 2 open · section '23. Capture Devices' in `.agents/requirements/video.md` · covers: Capture format/profile settings; device selection + permission UX; Desktop streaming (screencast to sout, §21) · Editor parity checklist — BACKLOG · Issue #289 |

| 427. Video: Extensions, Scripting and Control Interfaces parity | P3 | no | — | `.agents/requirements/video.md` | 6 checked 2 open · section '25. Extensions, Scripting & Control Interfaces' in `.agents/requirements/video.md` · covers: Global hotkeys (Tauri) for play/pause/next/volume when unfocused; Command-line equivalent: omnibar commands for every menu action · Editor parity checklist — BACKLOG · Issue #289 |

| 428. Video: Interface and Customisation parity | P3 | no | — | `.agents/requirements/video.md` | 7 checked 5 open · section '26. Interface & Customisation' in `.agents/requirements/video.md` · covers: Toolbar customisation: add/remove/reorder video controls (profile laye; Playlist/library column chooser + widths persist; Context menus target-aware (video surface, playlist item, library item · Editor parity checklist — BACKLOG · Issue #289 |

| 429. Video: Performance and Reliability parity | P3 | no | — | `.agents/requirements/video.md` | 5 checked 5 open · section '29. Performance & Reliability' in `.agents/requirements/video.md` · covers: Direct-play starts < 500 ms on tailnet for browser-native codecs; Remux starts < 1 s; transcode first segment < 3 s (measured, §plan); Seek in direct/remux < 300 ms to first frame at target · Editor parity checklist — BACKLOG · Issue #289 |

| 430. Video: Server Pipeline (architecture parity) parity | P3 | no | — | `.agents/requirements/video.md` | 14 checked 1 open · section '31. Server Pipeline (architecture parity) — slice 28: 15-entry catalogue + decision/cache/queue/range/watch-merge engine, probe cache + conditional Range wired in server, Server pipeline sidebar section, `video.pipeline*` auto-MCP incl. HMAC signed URLs' in `.agents/requirements/video.md` · covers: Bitmap subtitle burn-in path; PGS OCR-to-text option (§32) · Editor parity checklist — BACKLOG · Issue #289 |

| 431. Video: And More (Dockflow beyond VLC) part 1 parity | P3 | no | — | `.agents/requirements/video.md` | 14 checked 12 open · section '32. And More (Dockflow beyond VLC) — slice 29: continue-watching home row + storage prune policies; slice 35: multi-view/theatre/profile-defaults/release-calendar/HDR depth (`packages/client/src/lib/video-and-more.ts`), And more sidebar section, `video.more*` auto-MCP' in `.agents/requirements/video.md` · covers: Skip intro/credits detection (audio fingerprint + chapter heuristics); AI subtitles: speech-to-text generation (server model) for any track; AI subtitle translation to EN/CS/SK with timing preserved · Editor parity checklist — BACKLOG · Issue #289 |

| 432. Video: And More (Dockflow beyond VLC) part 2 parity | P3 | no | — | `.agents/requirements/video.md` | 14 checked 3 open · section '32. And More (Dockflow beyond VLC) — slice 29: continue-watching home row + storage prune policies; slice 35: multi-view/theatre/profile-defaults/release-calendar/HDR depth (`packages/client/src/lib/video-and-more.ts`), And more sidebar section, `video.more*` auto-MCP' in `.agents/requirements/video.md` · covers: Content search inside video: spoken-word + on-screen-text (OCR) index; Library enrichment: cast/crew/ratings providers (opt-in, key-gated); Live stream chat overlay (Twitch/YouTube-class) status + generic IRC · Editor parity checklist — BACKLOG · Issue #289 |

| 433. Video: Menus parity | P3 | no | — | `.agents/requirements/video.md` | 9 checked 1 open · section '33. Menus (VLC menu tree equivalents) — slice 30: Menus sidebar section, 8-menu catalogue (`packages/client/src/lib/video-menus.ts`), `video.menusCatalogue/menusEvaluate` auto-MCP, disabled items state why' in `.agents/requirements/video.md` · covers: Every menu item also an omnibar command + MCP tool + rebindable keybin · Editor parity checklist — BACKLOG · Issue #289 |

| 434. Video: Effects and Filters (named VLC set) parity | P3 | no | — | `.agents/requirements/video.md` | 9 checked 1 open · section '34. Effects & Filters (named VLC set) — slice 31: Effects sidebar section, catalogue (`packages/client/src/lib/video-effects.ts`), chain editor + presets + CPU cost, threshold, channel matrix, live adjustments, `video.effects*` auto-MCP' in `.agents/requirements/video.md` · covers: Effects preview before/after split view; CPU cost readout per filter · Editor parity checklist — BACKLOG · Issue #289 |

| 435. Video: Access Modules and Protocols (named) parity | P3 | no | — | `.agents/requirements/video.md` | 6 checked 4 open · section '36. Access Modules & Protocols (named) — slice 33: catalogue (`packages/client/src/lib/video-access.ts`), classifier, human error mapping + action buttons, Access sidebar section, `video.access*` auto-MCP' in `.agents/requirements/video.md` · covers: file, http, https, ftp, sftp, smb, nfs, webdav access; dvd, bluray, cdda, vcd disc access (§22); upnp, bonjour/mDNS discovery access (§24) · Editor parity checklist — BACKLOG · Issue #289 |

| 436. Video: Multi-Window, Session and State parity | P3 | no | — | `.agents/requirements/video.md` | 8 checked 2 open · section '37. Multi-Window, Session & State — slice 34: engine (`packages/client/src/lib/video-session.ts`), Session sidebar section, `video.session*` auto-MCP' in `.agents/requirements/video.md` · covers: Session restore: open players, positions, queues, rates, tracks restor; Crash/restart recovery of playback session without losing queue · Editor parity checklist — BACKLOG · Issue #289 |

| 437. Image: File / Backstage part 1 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '1. File / Backstage' in `.agents/requirements/photoshop.md` · covers: New document dialog: presets (photo, print, web, mobile, film/video, a; New: custom width/height (px, in, cm, mm, pt, pica, %), resolution ppi; New: colour mode (RGB/CMYK/Lab/grayscale/bitmap) + bit depth (8/16/32) · Editor parity checklist — BACKLOG · Issue #282 |

| 438. Image: File / Backstage part 2 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '1. File / Backstage' in `.agents/requirements/photoshop.md` · covers: Open recent files list (thumbnails, pin, remove, clear, search); Open as Smart Object; Place Embedded; Place Linked (§5); Open multiple files into one document (load files into stack, auto-ali · Editor parity checklist — BACKLOG · Issue #282 |

| 439. Image: File / Backstage part 3 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '1. File / Backstage' in `.agents/requirements/photoshop.md` · covers: Export Layers to Files (prefix, format, trim, ICC, transparency); Export Artboards to Files / to PDF; Layer Comps to Files / to PDF (§5); Export colour lookup tables (.cube/.3dl/.look/.icc) from adjustment st · Editor parity checklist — BACKLOG · Issue #282 |

| 440. Image: File / Backstage part 4 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 7 open · section '1. File / Backstage' in `.agents/requirements/photoshop.md` · covers: Revert to saved; Close / Close All with unsaved prompts; Quit equivale; Auto-recovery: background save interval, crash recovery restore, recov; Version history: cloud/server versions list, preview, restore, name ve · Editor parity checklist — BACKLOG · Issue #282 |

| 441. Image: Canvas, View and Navigation part 1 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '2. Canvas, View & Navigation' in `.agents/requirements/photoshop.md` · covers: Zoom tool: click zoom in, Alt-click out, drag scrubby zoom, resize win; Zoom levels 0.1%–12800% with pixel grid above 500%, smooth resampling ; Actual Pixels (100%), Fit on Screen, Fill Screen, Print Size zoom comm · Editor parity checklist — BACKLOG · Issue #282 |

| 442. Image: Canvas, View and Navigation part 2 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '2. Canvas, View & Navigation' in `.agents/requirements/photoshop.md` · covers: Show extras toggles: selection edges, target path, grid, guides, count; Screen modes: standard, full screen with menu bar, full screen; Tab hi; Canvas background colour (grey shades/custom), transparency checkerboa · Editor parity checklist — BACKLOG · Issue #282 |

| 443. Image: Canvas, View and Navigation part 3 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 4 open · section '2. Canvas, View & Navigation' in `.agents/requirements/photoshop.md` · covers: Status bar: document sizes (flat/layered), dimensions, resolution, col; Document tab indicators: modified asterisk, colour mode/depth, artboar; Proof colours view toggle, gamut warning overlay (§14) · Editor parity checklist — BACKLOG · Issue #282 |

| 444. Image: Tools and Options Bar (general) parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '3. Tools & Options Bar (general)' in `.agents/requirements/photoshop.md` · covers: Single/double column toolbar, tool groups with flyout, long-press/righ; Every tool has options-bar controls matching Photoshop (per-tool items; Tool presets per tool: save/load/delete, preset picker with current-to · Editor parity checklist — BACKLOG · Issue #282 |

| 445. Image: Layers — Core part 1 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '4. Layers — Core' in `.agents/requirements/photoshop.md` · covers: Layers panel: thumbnails (size options, clip to layer/document bounds); New layer, new layer from copy/cut (Ctrl+J / Ctrl+Shift+J), new empty ; Duplicate layer (in document / to other document / new document), dele · Editor parity checklist — BACKLOG · Issue #282 |

| 446. Image: Layers — Core part 2 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '4. Layers — Core' in `.agents/requirements/photoshop.md` · covers: Convert to Smart Object; edit contents; replace contents; export conte; Embedded vs linked smart objects with link status badges, missing-link; Adjustment layers (§14) and fill layers: solid colour, gradient, patte · Editor parity checklist — BACKLOG · Issue #282 |

| 447. Image: Layers — Core part 3 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 8 open · section '4. Layers — Core' in `.agents/requirements/photoshop.md` · covers: Layer comps: create from visibility/position/appearance, apply, update; Layer search/filter persistence; panel options (thumbnail size, expand; Copy/paste layer styles; scale effects; global light angle/altitude fo · Editor parity checklist — BACKLOG · Issue #282 |

| 448. Image: Layer Styles / Effects part 1 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '5. Layer Styles / Effects' in `.agents/requirements/photoshop.md` · covers: Layer Style dialog with live preview, preview toggle, new-style save, ; Bevel & Emboss: styles (inner/outer/emboss/pillow/stroke), technique (; Stroke: size, position (outside/inside/centre), blend mode, opacity, f · Editor parity checklist — BACKLOG · Issue #282 |

| 449. Image: Layer Styles / Effects part 2 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 4 open · section '5. Layer Styles / Effects' in `.agents/requirements/photoshop.md` · covers: Styles panel: preset thumbnails, apply, append/replace/load/save .asl,; Contour editor (custom curves, presets, save/load .shc); gradient edit; Create layers from effects (explode style to raster layers) · Editor parity checklist — BACKLOG · Issue #282 |

| 450. Image: Selections, Channels and Paths part 1 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '6. Selections, Channels & Paths' in `.agents/requirements/photoshop.md` · covers: Rectangular marquee: normal/fixed ratio/fixed size, feather, anti-alia; Elliptical marquee (same modifiers); Single Row / Single Column marque; Lasso: freehand, polygonal (click points, Alt toggle), magnetic (width · Editor parity checklist — BACKLOG · Issue #282 |

| 451. Image: Selections, Channels and Paths part 2 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '6. Selections, Channels & Paths' in `.agents/requirements/photoshop.md` · covers: Grow, Similar commands; transform selection (scale/rotate/skew/distort; Select All, Deselect, Reselect, Inverse; load selection from channel/l; Quick Mask: paint selection, mask colour/opacity options, selection ↔  · Editor parity checklist — BACKLOG · Issue #282 |

| 452. Image: Selections, Channels and Paths part 3 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 1 open · section '6. Selections, Channels & Paths' in `.agents/requirements/photoshop.md` · covers: Content-aware fill workspace (§9) entry from selection · Editor parity checklist — BACKLOG · Issue #282 |

| 453. Image: Painting and Brush Engine part 1 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '7. Painting & Brush Engine' in `.agents/requirements/photoshop.md` · covers: Brush tool, Pencil tool (auto-erase), Colour Replacement tool (mode, s; Brush settings panel: size, flip X/Y, angle, roundness, hardness, spac; Brush tip shapes: round, sampled/custom tips (define brush preset from · Editor parity checklist — BACKLOG · Issue #282 |

| 454. Image: Painting and Brush Engine part 2 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 10 open · section '7. Painting & Brush Engine' in `.agents/requirements/photoshop.md` · covers: Symmetry painting: vertical, horizontal, dual axis, diagonal, wavy, ci; Mixer Brush: load brush, clean brush, load after stroke, clean after s; History Brush: source state/snapshot, mode, opacity, flow; Art History · Editor parity checklist — BACKLOG · Issue #282 |

| 455. Image: Colour Picking, Swatches and Gradients parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '8. Colour Picking, Swatches & Gradients' in `.agents/requirements/photoshop.md` · covers: Colour Picker dialog: HSB/RGB/Lab/CMYK fields, hex, colour field+slide; Eyedropper: sample size (point, 3×3 … 101×101 average), sample all lay; Colour sampler tool: up to 10 samplers, Info panel readouts per sample · Editor parity checklist — BACKLOG · Issue #282 |

| 456. Image: Retouching and Repair part 1 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '9. Retouching & Repair' in `.agents/requirements/photoshop.md` · covers: Spot Healing Brush: content-aware / create texture / proximity match, ; Healing Brush: source sample (Alt-click), aligned, source document/lay; Patch tool: source/destination, transparent, content-aware patch (stru · Editor parity checklist — BACKLOG · Issue #282 |

| 457. Image: Retouching and Repair part 2 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 5 open · section '9. Retouching & Repair' in `.agents/requirements/photoshop.md` · covers: Generative Expand: crop-expand with prompt, variations; Generative Upscale / Enhance detail (server AI) with scale factors; Remove Background (one-click, subject mask), sky replacement (sky pres · Editor parity checklist — BACKLOG · Issue #282 |

| 458. Image: Transform, Warp and Distort parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 11 open · section '10. Transform, Warp & Distort' in `.agents/requirements/photoshop.md` · covers: Free Transform (Ctrl+T): scale, rotate, skew, distort, perspective, wa; Transform commands: Scale, Rotate, Skew, Distort, Perspective, Warp, R; Warp: preset styles (arc, arch, bulge, shell, flag, wave, fish, rise,  · Editor parity checklist — BACKLOG · Issue #282 |

| 459. Image: Colour, Tone and Adjustments part 1 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 1 checked 12 open · section '11. Colour, Tone & Adjustments' in `.agents/requirements/photoshop.md` · covers: Adjustment layers + destructive Image > Adjustments equivalents for ev; Brightness/Contrast (legacy toggle); Levels: input/output sliders, cha; Curves: point curve + draw curve, channel select, input/output fields, · Editor parity checklist — BACKLOG · Issue #282 |

| 460. Image: Colour, Tone and Adjustments part 2 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 1 checked 12 open · section '11. Colour, Tone & Adjustments' in `.agents/requirements/photoshop.md` · covers: HDR Toning: method (exposure & gamma, highlight compression, equalize ; Desaturate; Match Colour (source image/layer, luminance/colour intensi; Apply Image: source document/layer/channel, invert, blending mode, opa · Editor parity checklist — BACKLOG · Issue #282 |

| 461. Image: Colour, Tone and Adjustments part 3 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 1 checked 3 open · section '11. Colour, Tone & Adjustments' in `.agents/requirements/photoshop.md` · covers: Colour Settings dialog (§14): working spaces RGB/CMYK/gray/spot, polic; Spot colours end-to-end: spot channels, spot in duotone/indexed, print; Alpha/transparency handling in every mode; premultiplied vs straight a · Editor parity checklist — BACKLOG · Issue #282 |

| 462. Image: Type part 1 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '12. Type' in `.agents/requirements/photoshop.md` · covers: Horizontal/vertical type tool, horizontal/vertical type mask tool; Point type vs paragraph (area) type, convert between, text box resize ; Type on a path: place on path, flip, move start/end, baseline shift on · Editor parity checklist — BACKLOG · Issue #282 |

| 463. Image: Type part 2 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 6 open · section '12. Type' in `.agents/requirements/photoshop.md` · covers: Spell check, find/replace text across layers, check spelling dialog; Paragraph/character styles for type layers: create, apply, redefine, c; Lorem ipsum fill, placeholder text; paste text preserving/formatting o · Editor parity checklist — BACKLOG · Issue #282 |

| 464. Image: Vector Shapes in Raster parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 9 open · section '13. Vector Shapes in Raster' in `.agents/requirements/photoshop.md` · covers: Rectangle, rounded rectangle (radius per corner, live shape properties; Live shape properties panel: dimensions, corner radius linking, polygo; Shape fill: solid/gradient/pattern/none; stroke: colour/gradient/patte · Editor parity checklist — BACKLOG · Issue #282 |

| 465. Image: Colour Management and Proofing parity | P3 | no | — | `.agents/requirements/photoshop.md` | 2 checked 7 open · section '14. Colour Management & Proofing' in `.agents/requirements/photoshop.md` · covers: ICC profile embed/extract on every format that supports it; missing/mi; Rendering intents: perceptual, relative colorimetric, saturation, abso; Custom Proof Condition: device to simulate, preserve numbers, intent,  · Editor parity checklist — BACKLOG · Issue #282 |

| 466. Image: Filters — Gallery and Classic part 1 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '15. Filters — Gallery & Classic' in `.agents/requirements/photoshop.md` · covers: Filter Gallery workspace: categories, preview thumbnails, effect stack; Smart Filters: apply filters to smart objects non-destructively, edit/; Last filter repeat (Ctrl+F), fade filter (Ctrl+Shift+F: mode/opacity) · Editor parity checklist — BACKLOG · Issue #282 |

| 467. Image: Filters — Gallery and Classic part 2 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 8 open · section '15. Filters — Gallery & Classic' in `.agents/requirements/photoshop.md` · covers: Stylize: Diffuse, Emboss, Extrude, Find Edges, Oil Paint (stylization,; Other: Custom convolution kernel (5×5, scale, offset), High Pass, HSB/; Artistic (gallery): Coloured Pencil, Cutout, Dry Brush, Film Grain, Fr · Editor parity checklist — BACKLOG · Issue #282 |

| 468. Image: Camera Raw and HDR parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 8 open · section '16. Camera Raw & HDR' in `.agents/requirements/photoshop.md` · covers: Camera Raw workspace (open RAW + filter on layers): histogram, clippin; Tone curve panel (parametric regions + point curve per channel), colou; Local adjustments in Camera Raw: masking (subject, sky, background, pe · Editor parity checklist — BACKLOG · Issue #282 |

| 469. Image: Neural / AI Filters and Generative parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 8 open · section '17. Neural / AI Filters & Generative' in `.agents/requirements/photoshop.md` · covers: Neural Filters workspace: filter list with download/model status, prev; Skin Smoothing; JPEG Artifacts Removal; Super Zoom (enhance image deta; Generative Fill / Expand / Remove / Upscale (§9) with prompt history,  · Editor parity checklist — BACKLOG · Issue #282 |

| 470. Image: Analysis, Measurement and Stacks parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 4 open · section '18. Analysis, Measurement & Stacks' in `.agents/requirements/photoshop.md` · covers: Image stack modes: Mean, Median, Maximum, Minimum, Range, Standard Dev; Histogram/statistics (§8); measurement log + scale (§10); count tool g; Colour samplers + info readouts (§8); ruler/measure units calibration · Editor parity checklist — BACKLOG · Issue #282 |

| 471. Image: History, Undo and Snapshots parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 7 open · section '19. History, Undo & Snapshots' in `.agents/requirements/photoshop.md` · covers: History panel: state list with tool icons, click to revert, current st; Undo/Redo (Ctrl+Z / Ctrl+Shift+Z), step backward/forward (Ctrl+Alt+Z /; Snapshots: create (full document / merged layers / current layer), ren · Editor parity checklist — BACKLOG · Issue #282 |

| 472. Image: 3D, Video and Timeline parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 8 open · section '20. 3D, Video & Timeline' in `.agents/requirements/photoshop.md` · covers: 3D layers: import model (OBJ/DAE/3DS/U3D/KMZ), 3D workspace panels (sc; Video timeline panel: create video timeline / frame animation, frame r; Video layers/groups: import video (MP4/MOV/AVI etc.), trim in/out, spl · Editor parity checklist — BACKLOG · Issue #282 |

| 473. Image: Actions, Batch, Scripts and Plugins parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 10 open · section '21. Actions, Batch, Scripts & Plugins' in `.agents/requirements/photoshop.md` · covers: Actions panel: sets, actions, steps expand/collapse, play, record, sto; Action options: name, set, function key + modifiers, colour; condition; Button mode; action sets save/load (.atn), append/replace, legacy acti · Editor parity checklist — BACKLOG · Issue #282 |

| 474. Image: Workspace, Panels and Customisation parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 10 open · section '22. Workspace, Panels & Customisation' in `.agents/requirements/photoshop.md` · covers: Workspaces: Essentials, 3D, Graphic and Web, Motion, Painting, Photogr; Panels: Layers, Channels, Paths, Properties, Adjustments, Libraries, C; Panel docking: dock/undock/float, icon collapse, panel groups/tabs, re · Editor parity checklist — BACKLOG · Issue #282 |

| 475. Image: Preferences and Performance part 1 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '23. Preferences & Performance' in `.agents/requirements/photoshop.md` · covers: General prefs: colour picker, HUD picker, image interpolation default,; Interface prefs: colour theme, canvas colour, border, UI font size/sca; Workspace prefs: auto-hide, show start workspace, recent file list cou · Editor parity checklist — BACKLOG · Issue #282 |

| 476. Image: Preferences and Performance part 2 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 4 open · section '23. Preferences & Performance' in `.agents/requirements/photoshop.md` · covers: Type prefs: smart quotes, missing font protection, font preview, text ; 3D prefs, technology previews toggles, product improvement / feedback ; GPU-accelerated features list honoured server-side with CPU fallback + · Editor parity checklist — BACKLOG · Issue #282 |

| 477. Image: Collaboration, Cloud and Sharing parity | P3 | no | `agent/annie-even-94-96` | `.agents/requirements/photoshop.md` | 0 checked 8 open · section '24. Collaboration, Cloud & Sharing' in `.agents/requirements/photoshop.md` · covers: Cloud documents: save/open/list, offline cache, sync state, version hi; Invite to edit (co-editing live cursors/selections or lock-based statu; Share for review: link, comment pins on canvas, resolve comments, gues · slice: co-edit effectiveRole and lock TTL hardening in image-collaboration lib · Editor parity checklist — BACKLOG · Issue #282 |

| 478. Image: Accessibility and Internationalisation parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 7 open · section '25. Accessibility & Internationalisation' in `.agents/requirements/photoshop.md` · covers: Full keyboard operation: every tool, panel, dialog reachable; focus vi; Screen-reader labels for tools/panels/layers; layer list announced; ca; High-contrast UI theme; colour-blind safe proofing (simulate protanopi · Editor parity checklist — BACKLOG · Issue #282 |

| 479. Image: File Formats and Round-Trip Fidelity part 1 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '26. File Formats & Round-Trip Fidelity' in `.agents/requirements/photoshop.md` · covers: PSD read/write: layers/groups/masks/vector masks/clipping, adjustment+; PSB read/write incl. >30k dimensions; PSD limits surfaced with PSB gui; TIFF read/write: layers, alpha, spot, CMYK/Lab, 8/16/32-bit, compressi · Editor parity checklist — BACKLOG · Issue #282 |

| 480. Image: File Formats and Round-Trip Fidelity part 2 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 7 open · section '26. File Formats & Round-Trip Fidelity' in `.agents/requirements/photoshop.md` · covers: DICOM, FITS read/write status; video formats import/export (§20); 3D f; Preset formats: .abr brushes, .asl styles, .aco/.ase swatches, .grd gr; Round-trip: open PSD → save PSD → reopen in Photoshop with no layer/st · Editor parity checklist — BACKLOG · Issue #282 |

| 481. Image: Core Engine parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 9 open · section '27. Core Engine' in `.agents/requirements/photoshop.md` · covers: Tile-based document model with mip pyramid; arbitrary canvas size to P; Compositing: all blend modes, opacity/fill, masks, clipping, groups pa; Colour pipeline: working-space blending, gamma-correct blending option · Editor parity checklist — BACKLOG · Issue #282 |

| 482. Image: File / Edit parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 2 open · section 'File / Edit' in `.agents/requirements/photoshop.md` · covers: File: New, Open, Browse, Open As Smart Object, Open Recent, Close, Clo; Edit: Undo/Redo + step backward/forward, Fade, Cut, Copy, Copy Merged, · Editor parity checklist — BACKLOG · Issue #282 |

| 483. Image: Image / Layer / Type / Select parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 4 open · section 'Image / Layer / Type / Select' in `.agents/requirements/photoshop.md` · covers: Image: Mode submenu (Bitmap/Grayscale/Duotone/Indexed/RGB/CMYK/Lab/Mul; Layer: New (Layer, Layer from Background, Group, Group from Layers, La; Type: Panels (Character/Paragraph/Character Styles/Paragraph Styles/Gl · Editor parity checklist — BACKLOG · Issue #282 |

| 484. Image: Filter / View / Window / Help parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 5 open · section 'Filter / View / Window / Help' in `.agents/requirements/photoshop.md` · covers: Filter: Last Filter, Convert for Smart Filters, Filter Gallery, Adapti; 3D menu (all §20 items or status): New 3D Layer from File/Postcard/Pla; View: Proof Setup submenu, Proof Colours, Gamut Warning, Pixel Aspect  · Editor parity checklist — BACKLOG · Issue #282 |

| 485. Image: Keyboard Shortcuts parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 11 open · section '29. Keyboard Shortcuts (default set, all rebindable)' in `.agents/requirements/photoshop.md` · covers: Tools: V move, M marquee, L lasso, W object/quick/magic, C crop, I eye; File/edit: Ctrl+N/O/S/W/P, Ctrl+Shift+S Save As, Ctrl+Shift+Alt+S Save; Layers: Ctrl+J layer via copy, Ctrl+Shift+J via cut, Ctrl+Shift+N new  · Editor parity checklist — BACKLOG · Issue #282 |

| 486. Image: Options Bar and Tool Behaviour Detail part 1 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '30. Options Bar & Tool Behaviour Detail' in `.agents/requirements/photoshop.md` · covers: Move tool: auto-select layer/group, show transform controls, align/dis; Marquee/lasso/wand/quick/object selection options (§6) incl. selection; Crop options: ratio presets, W/H/resolution fields, clear, straighten, · Editor parity checklist — BACKLOG · Issue #282 |

| 487. Image: Options Bar and Tool Behaviour Detail part 2 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 2 open · section '30. Options Bar & Tool Behaviour Detail' in `.agents/requirements/photoshop.md` · covers: 3D tool options status (§20); slice tool options (style, dimensions); Options persist per tool across documents/sessions; reset tool restore · Editor parity checklist — BACKLOG · Issue #282 |

| 488. Image: Dialogs and Workspaces Detail parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '31. Dialogs & Workspaces Detail' in `.agents/requirements/photoshop.md` · covers: Image Size / Canvas Size / New / Open dialogs (§1/§2) with live file-s; Fill / Stroke / Feather / Modify selection dialogs with preview where ; Colour Picker, Gradient Editor, Contour Editor, Preset Manager (brushe · Editor parity checklist — BACKLOG · Issue #282 |

| 489. Image: Presets and Content Libraries parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 5 open · section '32. Presets & Content Libraries' in `.agents/requirements/photoshop.md` · covers: Built-in brush sets (general, dry media, wet media, special effects, l; Preset Manager: load/append/replace/save/reset per type, rename/delete; User presets persist per account (localStorage + Postgres, data everyw · Editor parity checklist — BACKLOG · Issue #282 |

| 490. Image: Tool Inventory part 1 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '33. Tool Inventory (each tool individually verified)' in `.agents/requirements/photoshop.md` · covers: Move tool; Artboard tool; Rectangle Marquee; Elliptical Marquee; Single Row Marquee; Single Colu; Lasso; Polygonal Lasso; Magnetic Lasso · Editor parity checklist — BACKLOG · Issue #282 |

| 491. Image: Tool Inventory part 2 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 9 open · section '33. Tool Inventory (each tool individually verified)' in `.agents/requirements/photoshop.md` · covers: Gradient; Paint Bucket; 3D Material Drop status; Blur; Sharpen; Smudge; Dodge; Burn; Sponge · Editor parity checklist — BACKLOG · Issue #282 |

| 492. Image: Blend-mode pixel verification parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 7 open · section 'Blend-mode pixel verification (vs Photoshop reference swatches, 8/16/32-bit)' in `.agents/requirements/photoshop.md` · covers: Normal; Dissolve (seeded); Darken; Multiply; Colour Burn; Linear Burn;; Lighten; Screen; Colour Dodge; Linear Dodge (Add); Lighter Colour; Overlay; Soft Light; Hard Light; Vivid Light; Linear Light; Pin Light; · Editor parity checklist — BACKLOG · Issue #282 |

| 493. Image: Adjustment verification parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 3 open · section 'Adjustment verification (reference image, per adjustment, layer + destructive)' in `.agents/requirements/photoshop.md` · covers: Brightness/Contrast; Levels; Curves; Exposure; Vibrance; Hue/Saturatio; Black & White; Photo Filter; Channel Mixer; Colour Lookup; Invert; Pos; Gradient Map; Selective Colour; Shadows/Highlights; HDR Toning; Desatu · Editor parity checklist — BACKLOG · Issue #282 |

| 494. Image: Export matrix parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 1 open · section 'Export matrix (each format × transparency × ICC × metadata × 8/16-bit where applicable)' in `.agents/requirements/photoshop.md` · covers: PNG; JPEG; WebP; AVIF; HEIC; JPEG XL; GIF; TIFF; PSD; PSB; PDF; SVG; E · Editor parity checklist — BACKLOG · Issue #282 |

| 495. Image: Panel inventory parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 3 open · section 'Panel inventory (each panel: open/close/dock/float/search/options/persistence)' in `.agents/requirements/photoshop.md` · covers: Layers; Channels; Paths; Properties; Adjustments; Libraries; Colour; S; Brushes; Brush Settings; Clone Source; History; Actions; Tool Presets;; Character; Paragraph; Character Styles; Paragraph Styles; Glyphs; Laye · Editor parity checklist — BACKLOG · Issue #282 |

| 496. Image: Document-size / performance verification parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 4 open · section 'Document-size / performance verification' in `.agents/requirements/photoshop.md` · covers: 1k×1k photo edit end-to-end; 8k×8k layered; 30k×30k PSB open/paint/sav; Brush stroke latency measured at 100/500/2000 px brush on 8k canvas (p; Zoom/pan tile streaming at 0.1%–12800% without full-document transfer · Editor parity checklist — BACKLOG · Issue #282 |

| 497. Image: Filter-by-Filter Verification part 1 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '35. Filter-by-Filter Verification (smart-filter + destructive, reference image)' in `.agents/requirements/photoshop.md` · covers: Average; Blur; Blur More; Box Blur; Gaussian Blur; Lens Blur; Motion Blur; Radial Blur; Shape Blur; Smart Blur; Surface B; Field Blur; Iris Blur; Tilt-Shift; Path Blur; Spin Blur · Editor parity checklist — BACKLOG · Issue #282 |

| 498. Image: Filter-by-Filter Verification part 2 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 6 open · section '35. Filter-by-Filter Verification (smart-filter + destructive, reference image)' in `.agents/requirements/photoshop.md` · covers: Plastic Wrap; Poster Edges; Rough Pastels; Smudge Stick; Sponge; Under; Accented Edges; Angled Strokes; Crosshatch; Dark Strokes; Ink Outlines; Bas Relief; Chalk & Charcoal; Charcoal; Chrome; Conté Crayon; Graphic  · Editor parity checklist — BACKLOG · Issue #282 |

| 499. Image: Camera Raw Panel-by-Panel Verification part 1 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '36. Camera Raw Panel-by-Panel Verification' in `.agents/requirements/photoshop.md` · covers: Edit: Profile browser (Adobe Color/Monochrome/Landscape/Portrait/Vivid; Light: exposure/contrast/highlights/shadows/whites/blacks with histogr; Colour: white balance presets + temperature/tint, vibrance/saturation, · Editor parity checklist — BACKLOG · Issue #282 |

| 500. Image: Camera Raw Panel-by-Panel Verification part 2 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 2 open · section '36. Camera Raw Panel-by-Panel Verification' in `.agents/requirements/photoshop.md` · covers: Heal: content-aware remove/heal/clone spots, visualise spots, opacity; Crop: aspect presets, straighten, flip, overlay guides; Red-eye remova · Editor parity checklist — BACKLOG · Issue #282 |

| 501. Image: Scripting / Plugin API Surface parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 8 open · section '37. Scripting / Plugin API Surface' in `.agents/requirements/photoshop.md` · covers: Document object: layers, channels, paths, guides, artboards, colour pr; Layer object: kind, bounds, opacity/fill, blend mode, masks, styles, s; Selection object: bounds, load/save, expand/contract/feather, fill/str · Editor parity checklist — BACKLOG · Issue #282 |

| 502. Image: Import Workflows parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 6 open · section '38. Import Workflows' in `.agents/requirements/photoshop.md` · covers: Drag-drop from Finder/Explorer, file explorer panel, browser panel, cl; Place embedded/linked with transform-on-place, smart object creation, ; Load files into stack; load files into Photoshop layers equivalent; im · Editor parity checklist — BACKLOG · Issue #282 |

| 503. Image: Error, Empty and Edge States parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 6 open · section '39. Error, Empty & Edge States' in `.agents/requirements/photoshop.md` · covers: Corrupt/truncated PSD, unsupported feature, missing linked file, missi; Disk full / scratch full during save/filter; server GPU job failure wi; Empty document, single background layer, locked layer edit attempt, se · Editor parity checklist — BACKLOG · Issue #282 |

| 504. Image: Print and Prepress Verification parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 5 open · section '40. Print & Prepress Verification' in `.agents/requirements/photoshop.md` · covers: Print preview matches proof; separations preview per ink; overprint pr; Trap dialog (CMYK width); total ink limit check; rich black handling; Halftone screen dialog (frequency/angle/shape per channel) for bitmap/ · Editor parity checklist — BACKLOG · Issue #282 |

| 505. Image: Type and shapes parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 6 open · section 'Type & shapes' in `.agents/requirements/photoshop.md` · covers: Variable font axes animate in preview; colour font glyphs in type + gl; Text on path start/end handles, path text flip, baseline alignment opt; Paragraph composer vs single-line composer line breaking; hyphenation  · Editor parity checklist — BACKLOG · Issue #282 |

| 506. Image: Colour and tone parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 6 open · section 'Colour & tone' in `.agents/requirements/photoshop.md` · covers: Colour Table dialog for indexed images (edit palette, load/save .act, ; Duotone curves + ink overprint colours; monotone/tritone/quadtone pres; Custom CMYK ink setup + separation setup save/load; gray/spot dot gain · Editor parity checklist — BACKLOG · Issue #282 |

| 507. Image: Layers and compositing parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 6 open · section 'Layers & compositing' in `.agents/requirements/photoshop.md` · covers: Layer bounds vs canvas: move layer fully off-canvas and back; reveal a; Adjustment layer clipped to group; fill layer pattern phase/origin; gr; Smart object nested smart objects; smart object transform + smart filt · Editor parity checklist — BACKLOG · Issue #282 |

| 508. Image: Painting and retouch parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 6 open · section 'Painting & retouch' in `.agents/requirements/photoshop.md` · covers: Brush angle/roundness HUD; brush resize/hardness HUD drag; colour HUD ; Symmetry path transform + mandala segment editing; symmetry with clone; Mixer brush canvas load/clean; wet paint smearing across layers sample · Editor parity checklist — BACKLOG · Issue #282 |

| 509. Image: Collaboration, cloud, accessibility, i18n parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 8 open · section 'Collaboration, cloud, accessibility, i18n' in `.agents/requirements/photoshop.md` · covers: Comment pins move with layer transform; resolved comments filter; @men; Co-edit presence: remote selection outlines, layer lock indicators, fo; Version history restore creates new version; named versions; version c · Editor parity checklist — BACKLOG · Issue #282 |

| 510. Image: Performance and reliability parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 5 open · section 'Performance & reliability' in `.agents/requirements/photoshop.md` · covers: Cold panel open from idle-prefetched chunk; document open progressive ; Autosave does not block painting; background export progress + complet; Server restart mid-session: document recovered from journal, client re · Editor parity checklist — BACKLOG · Issue #282 |

| 511. Image: Interactive Surfaces and Session Verification part 1 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '42. Interactive Surfaces & Session Verification' in `.agents/requirements/photoshop.md` · covers: Variable font axes animate in preview; named instances interpolate; Colour font glyph layers resolve against palette with foreground fallb; Mixer brush load/clean/load-after-stroke; wet paint smearing sample-al · Editor parity checklist — BACKLOG · Issue #282 |

| 512. Image: Interactive Surfaces and Session Verification part 2 parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 2 open · section '42. Interactive Surfaces & Session Verification' in `.agents/requirements/photoshop.md` · covers: Server restart journal replay + reconnect backoff; Progressive centre-out tile render, mip-first passes · Editor parity checklist — BACKLOG · Issue #282 |

| 513. Image: Metadata and File Info Verification parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '43. Metadata & File Info Verification' in `.agents/requirements/photoshop.md` · covers: File Info basic/IPTC/EXIF/GPS/origin/advanced XMP/raw data tabs; Title/author/description/keywords/copyright status/URL editing; XMP si; Contact info (email/phone/address/city/postal/country) in Iptc4xmpCore · Editor parity checklist — BACKLOG · Issue #282 |

| 514. Image: Colour Management and ICC Verification parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '44. Colour Management & ICC Verification' in `.agents/requirements/photoshop.md` · covers: Binary ICC v2 matrix profiles (sRGB/Adobe RGB/ProPhoto/Display P3) bui; JPEG APP2 ICC_PROFILE chunked embed/extract; strip byte-identical; PNG iCCP embed/extract with CRC; strip byte-identical · Editor parity checklist — BACKLOG · Issue #282 |

| 515. Image: Selection and Masking Verification parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '45. Selection & Masking Verification' in `.agents/requirements/photoshop.md` · covers: Add / subtract / intersect / xor selection algebra over partial alpha; Feather selection gaussian edge falloff; coverage preserved; Expand / contract selection by whole pixels (Modify family) · Editor parity checklist — BACKLOG · Issue #282 |

| 516. Image: Layers and Compositing Verification parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '46. Layers & Compositing Verification' in `.agents/requirements/photoshop.md` · covers: All 27 layer blend modes with PDF formulae; behind/clear paint modes; Porter-Duff source-over with partial alpha both sides; Opacity vs fill opacity separation (styles keep layer opacity) · Editor parity checklist — BACKLOG · Issue #282 |

| 517. Image: Transform and Warp Verification parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '47. Transform & Warp Verification' in `.agents/requirements/photoshop.md` · covers: Affine compose / invert / apply; singular matrices refused; Reference point 9-point anchor + custom; anchor fixed under scale/rota; Numeric W/H %, angle, skew readout from composed matrix · Editor parity checklist — BACKLOG · Issue #282 |

| 518. Image: Type and Shape Verification parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '48. Type & Shape Verification' in `.agents/requirements/photoshop.md` · covers: Point vs paragraph type wrap from measured widths; overflow split by b; Tracking, leading, baseline shift, caps, horizontal/vertical scale mat; Alignment anchors, indents, space before/after, justify word-spacing · Editor parity checklist — BACKLOG · Issue #282 |

| 519. Image: Painting and Brush Verification parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '49. Painting & Brush Verification' in `.agents/requirements/photoshop.md` · covers: Tip profile hardness/roundness/angle/flip; pencil hard edge; wet edges; Dab spacing % of diameter along stroke, segment carry; Shape dynamics size/angle/roundness jitter + control + minimums (seede · Editor parity checklist — BACKLOG · Issue #282 |

| 520. Image: Adjustments and Tone Verification parity | P3 | no | — | `.agents/requirements/photoshop.md` | 1 checked 11 open · section '50. Adjustments & Tone Verification' in `.agents/requirements/photoshop.md` · covers: Brightness/Contrast modern + legacy formulas (legacy constants partial; Levels input/output/gamma per channel, auto clip %, eyedropper solve, ; Curves monotone point curve + presets, draw smoothing, pencil-to-point · Editor parity checklist — BACKLOG · Issue #282 |

| 521. Image: Retouching and Repair Verification parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '51. Retouching & Repair Verification' in `.agents/requirements/photoshop.md` · covers: Spot Healing proximity match annulus, create-texture mean/std synthesi; Healing Brush aligned/fixed source tracking, two-band diffusion textur; Patch source/destination direction, transparent texture-only, structur · Editor parity checklist — BACKLOG · Issue #282 |

| 522. Image: History, Undo and Snapshots Verification parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '52. History, Undo & Snapshots Verification' in `.agents/requirements/photoshop.md` · covers: State list with labels, current-state indicator, click-to-revert jump ; Undo/Redo toggle vs step backward/forward; undo past beginning and emp; History states preference cap + oldest-first eviction (200 full-record · Editor parity checklist — BACKLOG · Issue #282 |

| 523. Image: Filters Verification parity | P3 | no | — | `.agents/requirements/photoshop.md` | 0 checked 12 open · section '53. Filters Verification' in `.agents/requirements/photoshop.md` · covers: Average/Box/Gaussian/Blur More kernels, radius clamp, edge-clamp sampl; Motion/Radial spin-zoom/Surface-Smart bilateral (Lens/Shape partial); Pinch/Spherize/Twirl/Ripple/ZigZag/Polar/Shear/Wave remaps (Displace/G · Editor parity checklist — BACKLOG · Issue #282 |

| 524. 3D: File, Scenes and Data-Blocks part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '1. File, Scenes & Data-Blocks' in `.agents/requirements/blender.md` · covers: New file from template: General, 2D Animation, Sculpting, VFX, Video E; New file from custom startup template; save startup file; Open `.blend` (current + older Blender versions, forward-compat warnin · Editor parity checklist — BACKLOG · Issue #283 |

| 525. 3D: File, Scenes and Data-Blocks part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '1. File, Scenes & Data-Blocks' in `.agents/requirements/blender.md` · covers: Scene switching; scene strip in sequencer references another scene; View layers: add, duplicate, delete, rename, enable/disable per render; View layer passes and overrides (§15) · Editor parity checklist — BACKLOG · Issue #283 |

| 526. 3D: File, Scenes and Data-Blocks part 3 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '1. File, Scenes & Data-Blocks' in `.agents/requirements/blender.md` · covers: Relocate / find missing files (textures, libraries, caches, fonts, sou; Pack resources into file (textures, fonts, sounds); unpack with path o; External data: make paths relative/absolute, report missing, pack/unpa · Editor parity checklist — BACKLOG · Issue #283 |

| 527. 3D: File, Scenes and Data-Blocks part 4 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 8 open · section '1. File, Scenes & Data-Blocks' in `.agents/requirements/blender.md` · covers: Splash screen: version, recent files, templates, release notes link; Quit with unsaved-changes prompt; save-on-quit preference; File browser editor: navigation, bookmarks, recent, system locations,  · Editor parity checklist — BACKLOG · Issue #283 |

| 528. 3D: Import part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Import' in `.agents/requirements/blender.md` · covers: Import glTF 2.0 (`.gltf`/`.glb`): meshes, materials, textures, skinnin; Import FBX: meshes, armatures, animation, materials, shape keys, custo; Import OBJ: objects/groups, materials (`.mtl`), UVs, normals, vertex c · Editor parity checklist — BACKLOG · Issue #283 |

| 529. 3D: Import part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 4 open · section 'Import' in `.agents/requirements/blender.md` · covers: Import OpenVDB (`.vdb`) volumes with grids and shader binding; Import point clouds (PLY/USD/Alembic) with attributes; Import options per format: scale, forward/up axis, split by object/mat · Editor parity checklist — BACKLOG · Issue #283 |

| 530. 3D: Export parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Export' in `.agents/requirements/blender.md` · covers: Export glTF 2.0 (`.gltf`/`.glb`): selection/scene, modifiers applied o; Export FBX: axis/unit, smoothing, tangent space, armature + leaf bones; Export OBJ: selection, modifiers, UVs, normals, materials, vertex colo · Editor parity checklist — BACKLOG · Issue #283 |

| 531. 3D: Viewport, Navigation and Display part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '2. Viewport, Navigation & Display' in `.agents/requirements/blender.md` · covers: Orbit (MMB drag), pan (Shift+MMB), dolly/zoom (wheel, Ctrl+MMB), roll; Trackball vs turntable orbit style; orbit sensitivity; invert axes opt; View all (Home), view selected (Numpad .), view active camera (Numpad  · Editor parity checklist — BACKLOG · Issue #283 |

| 532. 3D: Viewport, Navigation and Display part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '2. Viewport, Navigation & Display' in `.agents/requirements/blender.md` · covers: Solid shading options: cavity (world/screen), shadow, depth of field p; X-ray toggle (Alt+Z) with opacity; wireframe overlay opacity; Overlays toggle (Shift+Alt+Z): grid, floor, axes, cursor, annotations, · Editor parity checklist — BACKLOG · Issue #283 |

| 533. 3D: Viewport, Navigation and Display part 3 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '2. Viewport, Navigation & Display' in `.agents/requirements/blender.md` · covers: Multiple viewport editors with independent shading, view layer, local ; Local collections per viewport (visibility independent of scene); Viewport render image/animation (OpenGL/Eevee-equivalent preview rende · Editor parity checklist — BACKLOG · Issue #283 |

| 534. 3D: Viewport, Navigation and Display part 4 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 1 open · section '2. Viewport, Navigation & Display' in `.agents/requirements/blender.md` · covers: Theme colours for every viewport element (§19) · Editor parity checklist — BACKLOG · Issue #283 |

| 535. 3D: Add and primitives parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 5 open · section 'Add & primitives' in `.agents/requirements/blender.md` · covers: Add mesh primitives: plane, cube, circle, UV sphere, ico sphere, cylin; Add curve, surface, metaball, text, armature, lattice, empty, image, l; Primitive creation options in redo panel: segments, radius, depth, fil · Editor parity checklist — BACKLOG · Issue #283 |

| 536. 3D: Selection parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 10 open · section 'Selection' in `.agents/requirements/blender.md` · covers: Click select, shift-click extend, box select (B), circle select (C), l; Select all (A), deselect all (Alt+A), invert selection (Ctrl+I); Select by type, by collection, by material, by linked data, by trait ( · Editor parity checklist — BACKLOG · Issue #283 |

| 537. 3D: Transforms part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Transforms' in `.agents/requirements/blender.md` · covers: Move (G), rotate (R), scale (S) modal operators with axis constraint (; Numeric input during modal transform (typed values, expressions, units; Precision mode (Shift), snap increment (Ctrl), snap + precision combin · Editor parity checklist — BACKLOG · Issue #283 |

| 538. 3D: Transforms part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Transforms' in `.agents/requirements/blender.md` · covers: Delta transforms (location/rotation/scale offsets above base transform; Clear transform: location (Alt+G), rotation (Alt+R), scale (Alt+S), or; Mirror object (Ctrl+M + axis), interactive mirror tool · Editor parity checklist — BACKLOG · Issue #283 |

| 539. 3D: Transforms part 3 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Transforms' in `.agents/requirements/blender.md` · covers: Make single user: object, object + data, materials, animation; Make local: linked data to local with selection scope; Randomize transform operator with seed and per-axis ranges · Editor parity checklist — BACKLOG · Issue #283 |

| 540. 3D: Transforms part 4 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 3 open · section 'Transforms' in `.agents/requirements/blender.md` · covers: Holdout and shadow-catcher flags (Cycles-equivalent, §15); Motion blur object settings: deforming, steps; Pass index and cryptomatte object/material asset naming (§15) · Editor parity checklist — BACKLOG · Issue #283 |

| 541. 3D: Origins and geometry placement parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 5 open · section 'Origins & geometry placement' in `.agents/requirements/blender.md` · covers: Set origin: to geometry, to cursor, to centre of mass (surface/volume); Move origin only (affect-only origins toggle) with snapping; Affect-only parents / locations toggles during transform · Editor parity checklist — BACKLOG · Issue #283 |

| 542. 3D: Collections and outliner parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 10 open · section 'Collections & outliner' in `.agents/requirements/blender.md` · covers: Create collection (M move to collection, Shift+M link to collection); Nested collections; collection colour tags; rename, duplicate, delete ; Collection visibility: viewport hide, render disable, exclude from vie · Editor parity checklist — BACKLOG · Issue #283 |

| 543. 3D: Instancing and duplication parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 7 open · section 'Instancing & duplication' in `.agents/requirements/blender.md` · covers: Instancing on vertices / faces of an object (instance display, scale b; Collection instances with per-instance override of visibility; Geometry-nodes instancing (§9) and particle instancing (§10) render id · Editor parity checklist — BACKLOG · Issue #283 |

| 544. 3D: Constraints (full list) part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Constraints (full list)' in `.agents/requirements/blender.md` · covers: Constraint stack UI: add, reorder, copy to selected, mute, influence s; Constraint spaces: world, local, local with parent, custom space objec; Camera Solver constraint; Object Solver constraint; Follow Track const · Editor parity checklist — BACKLOG · Issue #283 |

| 545. 3D: Constraints (full list) part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 3 open · section 'Constraints (full list)' in `.agents/requirements/blender.md` · covers: Pivot (pivot point object, rotation range); Shrinkwrap (surface modes,; Constraint evaluation order with drivers and dependency graph (§13); Bake constraint result to keyframes (visual keying) · Editor parity checklist — BACKLOG · Issue #283 |

| 546. 3D: Modifiers (full stack) part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 3 open · section 'Modifiers (full stack)' in `.agents/requirements/blender.md` · covers: Modifier stack UI: add menu by category, reorder (drag/buttons), apply; Per-modifier: show in viewport, show in render, show in edit mode, on-; Modifier warnings surfaced (missing object, invalid vertex group) with · Editor parity checklist — BACKLOG · Issue #283 |

| 547. 3D: Modifiers (full stack) Generate parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Modifiers (full stack)' in `.agents/requirements/blender.md` · covers: Generate: Array (count, offset object/relative/constant, fit length/cu; Generate: Bevel (width modes, segments, profile, angle/weight/vertex-g; Generate: Boolean (exact/fast solver, union/difference/intersect, oper · Editor parity checklist — BACKLOG · Issue #283 |

| 548. 3D: Modifiers (full stack) Generate part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 7 open · section 'Modifiers (full stack)' in `.agents/requirements/blender.md` · covers: Generate: Skin (branch smoothing, symmetry, mark root/loose, radii edi; Generate: Solidify (thickness, offset, rim, crease, material offset, v; Generate: Subdivision Surface (catmull-clark/simple, levels viewport/r · Editor parity checklist — BACKLOG · Issue #283 |

| 549. 3D: Modifiers (full stack) Deform parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Modifiers (full stack)' in `.agents/requirements/blender.md` · covers: Deform: Armature (object, vertex groups / bone envelopes, preserve vol; Deform: Cast (sphere/cylinder/cuboid, factor, radius, size, vertex gro; Deform: Corrective Smooth (factor, iterations, scale, only smooth, bin · Editor parity checklist — BACKLOG · Issue #283 |

| 550. 3D: Modifiers (full stack) Deform part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 4 open · section 'Modifiers (full stack)' in `.agents/requirements/blender.md` · covers: Deform: Smooth by Angle (angle, keep sharp edges; replaces auto-smooth; Deform: Surface Deform (target, falloff, bind, sparse bind); Deform: Warp (from/to objects, falloff curve, texture) · Editor parity checklist — BACKLOG · Issue #283 |

| 551. 3D: Modifiers (full stack) Modify parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Modifiers (full stack)' in `.agents/requirements/blender.md` · covers: Modify: Data Transfer (vertex/edge/loop/polygon data, mapping modes, l; Modify: Mesh Cache (Alembic/MDD/PC2, factor, frame, deform mode, axis ; Modify: Normal Edit (radial/directional, target object, mix, vertex gr · Editor parity checklist — BACKLOG · Issue #283 |

| 552. 3D: Modifiers (full stack) part 7 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 1 open · section 'Modifiers (full stack)' in `.agents/requirements/blender.md` · covers: Modifier presets per type (save/load common setups) · Editor parity checklist — BACKLOG · Issue #283 |

| 553. 3D: Modes and selection part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Modes & selection' in `.agents/requirements/blender.md` · covers: Edit mode toggle (Tab) per object type; multi-object editing; Vertex / edge / face select modes (1/2/3), shift-click combine modes; Box, circle, lasso select in edit mode; select through (x-ray selectio · Editor parity checklist — BACKLOG · Issue #283 |

| 554. 3D: Modes and selection part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 4 open · section 'Modes & selection' in `.agents/requirements/blender.md` · covers: Face maps / face sets on mesh data; attributes list with domain/type e; Custom attributes: float, int, bool, vector, colour, string; rename, c; Colour attributes (vertex colours): layers, active render layer, paint · Editor parity checklist — BACKLOG · Issue #283 |

| 555. 3D: Create and extrude family part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Create & extrude family' in `.agents/requirements/blender.md` · covers: Extrude region (E), extrude manifold, extrude along normals (Alt+E men; Extrude individual faces; extrude to cursor (Ctrl+RMB click-extrude); Inset faces (I): individual, outset, depth, thickness, boundary, offse · Editor parity checklist — BACKLOG · Issue #283 |

| 556. 3D: Create and extrude family part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 5 open · section 'Create & extrude family' in `.agents/requirements/blender.md` · covers: Bridge edge loops: cuts, twist, smoothness, profile factor/shape; Grid fill; fill (F) ngon; beauty fill; fill holes; triangulate (Ctrl+T; Poke faces; fan fill; subdivide (cuts, smoothness, quad corner type, f · Editor parity checklist — BACKLOG · Issue #283 |

| 557. 3D: Transform and deform tools part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Transform & deform tools' in `.agents/requirements/blender.md` · covers: Move/rotate/scale in edit mode with orientations, pivot points, numeri; Proportional editing: smooth, sphere, root, inverse square, sharp, lin; Edge slide (G G): even, flipped, clamp; vertex slide; edge crease slid · Editor parity checklist — BACKLOG · Issue #283 |

| 558. 3D: Transform and deform tools part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 6 open · section 'Transform & deform tools' in `.agents/requirements/blender.md` · covers: Collapse edges/faces; edge rotate (Ctrl+E menu); edge flip for triangu; Make edge/face (F) from vertices/edges; make face from edge ring; Sort elements by view axis / cursor distance / material / selected fir · Editor parity checklist — BACKLOG · Issue #283 |

| 559. 3D: Normals, shading and mesh data part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Normals, shading & mesh data' in `.agents/requirements/blender.md` · covers: Recalculate normals outside/inside (Shift+N); flip normals (Alt+N menu; Set normals from faces; average normals (face area / corner angle); po; Split normals: mark sharp (auto-smooth replacement), clear sharp, cust · Editor parity checklist — BACKLOG · Issue #283 |

| 560. 3D: Normals, shading and mesh data part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 1 open · section 'Normals, shading & mesh data' in `.agents/requirements/blender.md` · covers: Proportional + snap + mirror compose during every modal tool · Editor parity checklist — BACKLOG · Issue #283 |

| 561. 3D: Curves part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Curves' in `.agents/requirements/blender.md` · covers: Bézier curve add: control points, handle types (free, aligned, vector,; NURBS curve: order, endpoints, resolution, weights, cyclic, knot modes; Poly spline curves; spline types convertible per spline · Editor parity checklist — BACKLOG · Issue #283 |

| 562. 3D: Curves part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 1 open · section 'Curves' in `.agents/requirements/blender.md` · covers: Curve attributes in geometry nodes and spreadsheet (§9) · Editor parity checklist — BACKLOG · Issue #283 |

| 563. 3D: Surfaces, metaballs, text, lattice, empties part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Surfaces, metaballs, text, lattice, empties' in `.agents/requirements/blender.md` · covers: NURBS surface: U/V order, resolution, cyclic, endpoint, weights, conve; Metaball elements: ball, capsule, plane, ellipsoid, cube; stiffness, r; Metaball family sharing, convert to mesh, wire/bounds display · Editor parity checklist — BACKLOG · Issue #283 |

| 564. 3D: Surfaces, metaballs, text, lattice, empties part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 3 open · section 'Surfaces, metaballs, text, lattice, empties' in `.agents/requirements/blender.md` · covers: Camera object: focal length, sensor, shift, clip, depth of field, pass; Volume object: OpenVDB grids, density, step rate, clipping, shader bin; Point cloud object: attributes, radius, material, geometry-nodes sourc · Editor parity checklist — BACKLOG · Issue #283 |

| 565. 3D: Sculpt mode part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Sculpt mode' in `.agents/requirements/blender.md` · covers: Sculpt mode entry with multires/dyntopo/remesh status in header; Brushes: Draw, Draw Sharp, Clay, Clay Strips, Layer, Inflate/Deflate, ; Brush settings: radius (F), strength (Shift+F), autosmooth, plane offs · Editor parity checklist — BACKLOG · Issue #283 |

| 566. 3D: Sculpt mode part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Sculpt mode' in `.agents/requirements/blender.md` · covers: Quadriflow remesh: target faces, symmetry, preserve sharp/paint/mesh b; Sculpt filters: smooth, inflate, scale, random, relax, surface smooth,; Cloth brush/filter simulation settings: mass, damping, gravity, collis · Editor parity checklist — BACKLOG · Issue #283 |

| 567. 3D: Sculpt mode part 3 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 1 open · section 'Sculpt mode' in `.agents/requirements/blender.md` · covers: Sculpt performance: partial redraw, threaded brush evaluation server-s · Editor parity checklist — BACKLOG · Issue #283 |

| 568. 3D: Retopology parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 9 open · section 'Retopology' in `.agents/requirements/blender.md` · covers: Retopology workflow: snap to surface (face project, nearest), shrinkwr; Poly build / draw quad strip over sculpt with auto-merge and symmetry; Retopo overlays: in-front display, wireframe on sculpt, face orientati · Editor parity checklist — BACKLOG · Issue #283 |

| 569. 3D: UV Unwrapping and Editing part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '7. UV Unwrapping & Editing' in `.agents/requirements/blender.md` · covers: UV editor space: image display, UV overlay, sync selection toggle; Unwrap (angle/conformal methods), smart UV project, lightmap pack, fol; Mark/clear seams; seam from sharp edges / islands / UV borders · Editor parity checklist — BACKLOG · Issue #283 |

| 570. 3D: UV Unwrapping and Editing part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 4 open · section '7. UV Unwrapping & Editing' in `.agents/requirements/blender.md` · covers: Multiple UV maps per mesh; active render UV; UV map rename/delete; Texture-space and generated coordinates fallback when UVs are absent; Distortion overlay (angle/area stretch colours) in UV editor and viewp · Editor parity checklist — BACKLOG · Issue #283 |

| 571. 3D: Materials and shader editor part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Materials & shader editor' in `.agents/requirements/blender.md` · covers: Material slots per object/data: add, remove, assign to faces, select b; Material properties: blend/shadow mode (Eevee-equivalent), backface cu; Shader editor space: node add menu with search, drag links, reroute, f · Editor parity checklist — BACKLOG · Issue #283 |

| 572. 3D: Materials and shader editor part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Materials & shader editor' in `.agents/requirements/blender.md` · covers: Group nodes: create/edit node groups, group inputs/outputs with types,; Node group assets in asset browser; append/link node groups (slice 25:; World shader: background, sky texture, volume, light paths, multiple w · Editor parity checklist — BACKLOG · Issue #283 |

| 573. 3D: Materials and shader editor part 3 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 2 open · section 'Materials & shader editor' in `.agents/requirements/blender.md` · covers: Normal-map tangent space (MikkTSpace) matching export targets; Ambient occlusion / cavity / pointiness / dirty-vertex-colour inputs f · Editor parity checklist — BACKLOG · Issue #283 |

| 574. 3D: Baking parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 6 open · section 'Baking' in `.agents/requirements/blender.md` · covers: Bake types: combined, diffuse, glossy, transmission, emission, environ; Bake settings: margin/extrusion, ray distance, cage object, selected-t; Bake to image data-block with progress, cancel, server job queue (§15) · Editor parity checklist — BACKLOG · Issue #283 |

| 575. 3D: Geometry Nodes part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '9. Geometry Nodes' in `.agents/requirements/blender.md` · covers: Geometry node editor space with modifier integration (§3) and tool nod; Node groups as tools: run from toolbar with exposed inputs, selection ; Sockets typed: geometry, float, int, bool, vector, colour, string, mat · Editor parity checklist — BACKLOG · Issue #283 |

| 576. 3D: Geometry Nodes part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '9. Geometry Nodes' in `.agents/requirements/blender.md` · covers: Grease Pencil nodes: Grease Pencil to Curves, Curves to Grease Pencil,; Attribute nodes: Store Named Attribute, Remove Named Attribute, Captur; Material nodes: Set Material, Material Selection, Replace Material, Se · Editor parity checklist — BACKLOG · Issue #283 |

| 577. 3D: Geometry Nodes part 3 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 3 open · section '9. Geometry Nodes' in `.agents/requirements/blender.md` · covers: Performance: node timing overlay, instance counts, attribute memory re; Geometry nodes on curves/hair/grease-pencil/volume data with domain co; Modifier inputs exposed in properties with animation/drivers support ( · Editor parity checklist — BACKLOG · Issue #283 |

| 578. 3D: Particles and Hair part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '10. Particles & Hair' in `.agents/requirements/blender.md` · covers: Particle systems list per object: add, remove, duplicate, copy to sele; Emitter particles: number, frame start/end, lifetime/random, emit from; Velocity: normal, tangent, object, random, rotation-based; physics typ · Editor parity checklist — BACKLOG · Issue #283 |

| 579. 3D: Particles and Hair part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 6 open · section '10. Particles & Hair' in `.agents/requirements/blender.md` · covers: Curves hair object (§5): add hair, interpolate, duplicate, frizz, clum; Hair sculpt brushes: comb, add, delete, density, length, puff, smooth,; Hair attributes: UV map, surface normal, radius, guide curves; attach  · Editor parity checklist — BACKLOG · Issue #283 |

| 580. 3D: Physics and Simulation part 1 parity | P3 | no | `agent/annie-even-98-100` | `.agents/requirements/blender.md` | 0 checked 12 open · section '11. Physics & Simulation' in `.agents/requirements/blender.md` · covers: Simulation cache management: bake, free bake, bake all, disk/memory ca; Force fields: Force, Vortex, Magnetic, Harmonic, Charge, Lennard-Jones; Force field settings: strength, flow, noise, seed, falloff (power, min · slice: simulation repeat zone engine with bake cache · Editor parity checklist — BACKLOG · Issue #283 |

| 581. 3D: Physics and Simulation part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 8 open · section '11. Physics & Simulation' in `.agents/requirements/blender.md` · covers: Fluid gas/smoke/fire: domain (smoke/fire/both, dissolve, vorticity, bu; Dynamic paint: canvas (image sequence / vertex colour / waves / weight; Ocean modifier: geometry generate/displace, resolution, size, wind vel · Editor parity checklist — BACKLOG · Issue #283 |

| 582. 3D: Rigging, Armature and Weight Painting part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '12. Rigging, Armature & Weight Painting' in `.agents/requirements/blender.md` · covers: Armature object add; edit mode bones: add, extrude (E), subdivide, dup; Bone properties: head/tail, roll, envelope distance/radius, B-bone seg; Bone collections: create, assign, solo, hide, colour sets, bone-group  · Editor parity checklist — BACKLOG · Issue #283 |

| 583. 3D: Rigging, Armature and Weight Painting part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 7 open · section '12. Rigging, Armature & Weight Painting' in `.agents/requirements/blender.md` · covers: Shape-key drivers from bone transforms (§13); corrective shape keys wo; Rigify-equivalent meta-rig generation: human, animal, face rigs with F; Retargeting: copy animation between armatures with bone mapping, bake  · Editor parity checklist — BACKLOG · Issue #283 |

| 584. 3D: Animation part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '13. Animation' in `.agents/requirements/blender.md` · covers: Timeline editor: play/pause, frame step, jump to start/end/keyframe, p; Playback: frame rate, frame dropping/sync to audio, AV-sync, scrubbing; Keyframe insert (I): loc/rot/scale, available, visual, delta, custom k · Editor parity checklist — BACKLOG · Issue #283 |

| 585. 3D: Animation part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '13. Animation' in `.agents/requirements/blender.md` · covers: Drivers: add driver to any property, driver editor (scripted expressio; Driver expression namespace: frame, pi, math functions, custom functio; Action data-blocks: create, duplicate, fake user, stash, push down to  · Editor parity checklist — BACKLOG · Issue #283 |

| 586. 3D: Animation part 3 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 5 open · section '13. Animation' in `.agents/requirements/blender.md` · covers: FCurve copy/paste between properties; copy data path / full data path ; Animation data on every data-block: action, NLA tracks, drivers list i; Frame range, frame step, time remapping (old/new), simplify during pla · Editor parity checklist — BACKLOG · Issue #283 |

| 587. 3D: Grease Pencil 2D part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '14. Grease Pencil 2D' in `.agents/requirements/blender.md` · covers: Sculpt strokes mode: smooth, thickness, strength, grab, push, twist, p; Weight paint strokes; vertex paint strokes with colour/alpha brushes (; Modifiers: Array, Build, Colour, Dash, Envelope, Hook, Lattice, Length · Editor parity checklist — BACKLOG · Issue #283 |

| 588. 3D: Grease Pencil 2D part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 6 open · section '14. Grease Pencil 2D' in `.agents/requirements/blender.md` · covers: Keyframes (slice 36: insert/delete/blank/duplicate/breakdown, arc-leng; Onion skinning (slice 36: before/after counts, colours, opacity fallof; Stroke geometry (slice 36: cyclic, round/flat caps, point radius/opaci · Editor parity checklist — BACKLOG · Issue #283 |

| 589. 3D: Render engines and settings part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Render engines & settings' in `.agents/requirements/blender.md` · covers: Eevee-equivalent realtime engine: shadow mapping (cube/cascade, soft s; Cycles-equivalent path tracer: CPU/GPU device selection, samples, adap; Path-tracing light paths: max bounces per type, clamp direct/indirect, · Editor parity checklist — BACKLOG · Issue #283 |

| 590. 3D: Render engines and settings part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section 'Render engines & settings' in `.agents/requirements/blender.md` · covers: Light linking: include/exclude collections per light and shadow linkin; Shadow catcher, holdout, light groups with per-group passes (slice 33:; Render passes: combined, Z, mist, normal, vector, UV, diffuse/glossy/t · Editor parity checklist — BACKLOG · Issue #283 |

| 591. 3D: Render engines and settings part 3 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 2 open · section 'Render engines & settings' in `.agents/requirements/blender.md` · covers: Render slots in image editor, compare renders, render metadata stamp (; Sound: audio device settings, mixdown to file, sequencer audio sync, s · Editor parity checklist — BACKLOG · Issue #283 |

| 592. 3D: Compositor parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 10 open · section 'Compositor' in `.agents/requirements/blender.md` · covers: Compositor node editor with backdrop, viewer node, preview in image ed; Input nodes: Render Layers, Image, Movie Clip, Mask, RGB, Value, Time,; Output nodes: Composite, Viewer, File Output (multilayer EXR, per-slot · Editor parity checklist — BACKLOG · Issue #283 |

| 593. 3D: Video Sequencer part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '16. Video Sequencer' in `.agents/requirements/blender.md` · covers: Sequencer editor: preview + timeline areas, channel list, strip select; Strip types: movie, image/image sequence, sound, scene, mask, meta, ad; Add strips from file browser drag-drop, menu, and scene/camera referen · Editor parity checklist — BACKLOG · Issue #283 |

| 594. 3D: Video Sequencer part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 6 open · section '16. Video Sequencer' in `.agents/requirements/blender.md` · covers: Mask strips from tracking masks (§17); meta strips group/ungroup with ; Preview: scopes (histogram, waveform, vectorscope, luma), safe areas, ; Sequencer render output to video/image sequence with audio mixdown (§1 · Editor parity checklist — BACKLOG · Issue #283 |

| 595. 3D: Motion Tracking and Masking part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '17. Motion Tracking & Masking' in `.agents/requirements/blender.md` · covers: Movie clip editor: clip open, proxy/timecode building, frame range, st; Tracking markers: add, pattern/search size, track forward/backward, ke; Track settings: motion model (translation, translation+rotation, trans · Editor parity checklist — BACKLOG · Issue #283 |

| 596. 3D: Motion Tracking and Masking part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 1 open · section '17. Motion Tracking & Masking' in `.agents/requirements/blender.md` · covers: Tracking data export: camera + points to Alembic/USD; import track dat · Editor parity checklist — BACKLOG · Issue #283 |

| 597. 3D: Scripting, Python-API Equivalent and Add-ons part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '18. Scripting, Python-API Equivalent & Add-ons' in `.agents/requirements/blender.md` · covers: Scripting workspace: text editor, Python console equivalent, info log ; Text editor: syntax highlighting, line numbers, find/replace, template; Console: autocomplete, history, namespace inspection of scene data (sl · Editor parity checklist — BACKLOG · Issue #283 |

| 598. 3D: Scripting, Python-API Equivalent and Add-ons part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 8 open · section '18. Scripting, Python-API Equivalent & Add-ons' in `.agents/requirements/blender.md` · covers: Add-on manager: install from file/URL/repository, enable/disable, pref; Extension platform equivalent: manifest (id, version, permissions, pla; Bundled add-ons parity set: Rigify, Node Wrangler, LoopTools, Bool Too · Editor parity checklist — BACKLOG · Issue #283 |

| 599. 3D: Workspaces, Editors and Customisation part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 1 checked 12 open · section '19. Workspaces, Editors & Customisation' in `.agents/requirements/blender.md` · covers: Workspaces: Layout, Modelling, Sculpting, UV Editing, Texture Paint, S; Add/duplicate/delete/reorder workspaces; workspace pinning of scene; f; Editor areas: split/join, swap, duplicate area into new Dockflow panel · Editor parity checklist — BACKLOG · Issue #283 |

| 600. 3D: Workspaces, Editors and Customisation part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 1 checked 6 open · section '19. Workspaces, Editors & Customisation' in `.agents/requirements/blender.md` · covers: Pie menus: shading (Z), pivot (.), orientation (,), snap (Shift+S), mo; Search menus: operator search (F3), menu search, node add search with ; Tooltips with operator name, description, shortcut, Python call (devel · Editor parity checklist — BACKLOG · Issue #283 |

| 601. 3D: Keyboard, Mouse and Input parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '20. Keyboard, Mouse & Input' in `.agents/requirements/blender.md` · covers: Blender keymap preset (industry-compatible preset option) with every b; Keymap editor: search by name/key, rebind, add/remove bindings, import; Modal keymaps per operator (transform confirm/cancel/axis/numeric entr · Editor parity checklist — BACKLOG · Issue #283 |

| 602. 3D: Performance and Large Scenes part 1 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 12 open · section '21. Performance & Large Scenes' in `.agents/requirements/blender.md` · covers: Viewport frame budget: 60 fps orbit on reference scene (1M tris, PBR m; Instancing renders 100k instances without per-instance draw calls (sli; Evaluated-geometry streaming: per-object buffer diffs, compression, le · Editor parity checklist — BACKLOG · Issue #283 |

| 603. 3D: Performance and Large Scenes part 2 parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 2 open · section '21. Performance & Large Scenes' in `.agents/requirements/blender.md` · covers: Deterministic evaluation: same scene state yields identical evaluated ; Collaboration: presence, remote selection, operator-level sync, confli · Editor parity checklist — BACKLOG · Issue #283 |

| 604. 3D: Accessibility parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 10 open · section '22. Accessibility' in `.agents/requirements/blender.md` · covers: Full keyboard operation: every operator reachable via search/menu/keym; Focus indicators and focus order across editor regions; skip-to-viewpo; Screen-reader announcements: mode changes, selection counts, active ob · Editor parity checklist — BACKLOG · Issue #283 |

| 605. 3D: Internationalisation (EN/CS/SK) parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 8 open · section '23. Internationalisation (EN/CS/SK)' in `.agents/requirements/blender.md` · covers: All UI strings through i18next with EN source, CS and SK translations ; Operator names/descriptions, tooltips, menus, preferences translated; Number/unit formatting per locale (decimal separator, metric/imperial, · Editor parity checklist — BACKLOG · Issue #283 |

| 606. 3D: Verification and Round-Trip Fidelity parity | P3 | no | — | `.agents/requirements/blender.md` | 0 checked 9 open · section '24. Verification & Round-Trip Fidelity' in `.agents/requirements/blender.md` · covers: Fixture corpus: Blender-authored scenes covering every section above (; `.blend` round-trip harness: Blender → Dockflow → Blender, data-block ; glTF/FBX/USD/Alembic round-trip harness with geometry/material/animati · Editor parity checklist — BACKLOG · Issue #283 |

| 607. Repository PATs parity | P3 | no | — | `.agents/requirements/github.md` | personal access tokens list/create/revoke where API allows; no user-token API exists, annotated in account UI · Editor parity checklist — BACKLOG · Issue #304 |

| 608. Repository sessions parity | P3 | no | `agent/annie-even-88-90` | `.agents/requirements/github.md` | sessions/security log; githubSessions verifies connection and links host pages, listing/revoke web-only; slice on branch · Editor parity checklist — BACKLOG · Issue #304 |

| 609. Repository pin unpin parity | P3 | no | `agent/annie-even-90-92-r2340` | `.agents/requirements/github.md` | githubPinnedItemsPlan validates desired set against live GraphQL and returns pin/unpin diff; no pin mutation exists, web handoff; slice on branch · Editor parity checklist — BACKLOG · Issue #304 |

| 610. Repository social preview parity | P3 | no | `agent/annie-even-92` | `.agents/requirements/github.md` | GraphQL custom-vs-generated state + magic-byte/limit validation + prepared web-settings handoff; no upload API; slice on branch · Editor parity checklist — BACKLOG · Issue #304 |

| 611. Repository convert to discussion parity | P3 | no | `agent/annie-even-90-92-r2340` | `.agents/requirements/github.md` | conversion preflight refuses PRs, locked issues, disabled Discussions, foreign category ids; no convert API; slice on branch · Editor parity checklist — BACKLOG · Issue #304 |

| 612. MIDI file import and playback | P3 | no | `agent/annie-even-98-100` | `.agents/requirements/music.md`, `packages/client/src/lib/music-midi.ts` | Standard MIDI File parser formats 0/1/2 landed on branch; merged note timeline through tempo map, sample-accurate render · Editor parity checklist — BACKLOG · Issue #288 |

| 613. MIDI device input and recording | P3 | no | — | `.agents/requirements/music.md`, `packages/client/src/lib/music-midi.ts` | Web MIDI device input, recording into tracks, quantize · Editor parity checklist — BACKLOG · Issue #288 |

| 614. MIDI output clock and sync | P3 | no | — | `.agents/requirements/music.md`, `packages/client/src/lib/music-midi.ts` | MIDI output, clock sync, external device control · Editor parity checklist — BACKLOG · Issue #288 |

| 615. MIDI piano-roll editing | P3 | no | — | `.agents/requirements/music.md`, `packages/client/src/lib/music-midi.ts` | piano-roll note editing, velocity lanes, CC automation · Editor parity checklist — BACKLOG · Issue #288 |

| 616. MIDI controller mapping | P3 | no | — | `.agents/requirements/music.md`, `packages/client/src/lib/music-midi.ts` | controller mapping/learn for transport and parameters · Editor parity checklist — BACKLOG · Issue #288 |

| 617. Browser extension keychain bridge | P3 | no | — | `.agents/requirements/browser-keychain-trust-boundary.md` | companion extension carries keychain bridge contract across the trust boundary · Later — BACKLOG · Issue #333 |

| 618. Browser extension frame registry | P3 | no | — | `.agents/requirements/browser-keychain-trust-boundary.md` | extension frame registry and bridge contract with the web client · Later — BACKLOG · Issue #333 |

| 619. Hosted instance provisioning | P3 | no | — | `.dev/ops/host/`, `.dev/ops/ensure-stack.sh` | hosted Dockflow instance provisioning; self-hosting stays primary, server runs anywhere · Later — BACKLOG · Issue #341 |

| 620. Hosted instance billing and quotas | P3 | no | — | `.dev/ops/host/` | hosted instance accounts, quotas and billing · Later — BACKLOG · Issue #341 |

| 621. Dual licence commercial option | P3 | no | — | `LICENSE` | AGPL-3.0 now; dual licence commercial terms later · Later — BACKLOG · Issue #873 |

## DECISIONS


| Item | Priority | Active | Branch | Files | Status/counts |

|---|---|---|---|---|---|

| 622. Close UX production-grade bar human run | P0 | no | — | `.agents/requirements/ux.md` | Blocker: maintainer guided human first-success run and production-grade judgement (headless script 8/8 criteria met, exit 0) · Not agent-closable — DECISIONS · 1 open box in `.agents/requirements/ux.md` · Issue #206 |


| 623. Flip multi-tenancy constraints at host READY | P1 | no | — | `.agents/requirements/database.md` | Blocker: serving-host READY gate for tenant uniques/composite-FK flip and live smoke flips for resolver/cache · Not agent-closable — DECISIONS · Issue #224 |

| 624. Measure indexing on live volume | P1 | no | — | `.agents/requirements/database.md`, `.dev/scripts/db-audit.ts` | Blocker: live-volume data on the serving host for EXPLAIN ANALYZE and representative-window unused-index audit · Not agent-closable — DECISIONS · Issue #224 |

| 625. DB workspace_id NOT NULL flip | P1 | no | — | `packages/client/src/db/workspace-id-column.ts`, `packages/server/src/db/migrations/` | Blocker: serving-host flip after one deploy cycle with `db:backfill-workspaces --check` READY (zero nulls); flip commit sets .notNull() in workspaceIdColumn(), drops workspaceIdNotNullCheck calls, migration from --print-flip-sql; tenant-table RLS policies ride the RLS flip row · Not agent-closable — DECISIONS · Issue #322 |

| 626. DB RLS enforcement host flip | P1 | no | — | `.dev/scripts/db-roles.ts`, `.dev/ops/README.md` | Blocker: live-host flip — backup first, run `db:roles --apply --write-env` on the live host, restart API, verify live client · Not agent-closable — DECISIONS · Issue #322 |

| 627. Run production serving on live host | P1 | no | — | `.dev/ops/ensure-stack.sh`, `.dev/ops/defaults.sh`, `.dev/ops/systemd/` | Blocker: live production-host run (backup first, production serving setup on the serving host, live client verification) · Not agent-closable — DECISIONS · Issue #341 |

| 628. Remote live login serve verification | P1 | no | — | `packages/client/src/panels/RemotePanel.tsx` | Blocker: maintainer Tailscale live auth and serve run on the maintainer account; verification checklist and serve-mapping landed · Not agent-closable — DECISIONS · Issue #212 |

| 629. Install Stryker mutation testing | P1 | no | — | `stryker.config.json`, `.dev/scripts/mutation-status.ts`, `.agents/decisions/0038-stryker-mutation-testing.md` | Blocker: maintainer dependency approval for `@stryker-mutator/core`; readiness complete, config scope and nightly CI gated on package presence, ADR-0038 proposed · Needs maintainer approval — do not implement until approved · Issue #327 |

| 630. Contract legacy PKs after production verification | P1 | no | — | packages/client/src/db/tables/ | Blocker: production dual-write verification on the live host before the UUIDv7 contract phase drops legacy serial PKs · Not agent-closable — DECISIONS · Issue #305 |

| 631. Provide DOCKFLOW_MCP_TOKEN in .env | P1 | no | — | `.agents/PLAN.md` | Keys stay out of chat · Needs maintainer approval — do not implement until approved · Issue #315 |

| 632. Decide dev branch protection future | P1 | no | — | `.agents/PLAN.md` | Direct-push dev is current; protection revisit later · Needs maintainer approval — do not implement until approved · Issue #910 |

| 633. Decide WIP cap number | P1 | no | — | `.agents/PLAN.md` | Production capped by landing rate meanwhile · Needs maintainer approval — do not implement until approved · Issue #911 |

| 634. Decide second coordinator merge publish gates | P1 | no | — | `.agents/PLAN.md` | Second coordinator merge/publish/delete gates · Needs maintainer approval — do not implement until approved · Issue #318 |

| 635. Decide frozen private-agents access | P1 | no | — | `.agents/PLAN.md` | Frozen private-agents access · Needs maintainer approval — do not implement until approved · Issue #318 |

| 636. Approve DarkFactory install PR | P1 | no | — | `.agents/PLAN.md` | External PR #886 held, not merged; maintainer approves any outside PR · Needs maintainer approval — do not implement until approved · Issue #391 |

| 637. Renew museic free-team signing | P2 | no | — | `~/workspace/projects/museic`, `.agents/plans/museic-signing-renewal.md` | Blocker: maintainer Mac GUI signing run (`~/museic-renew.sh` in Terminal in the Mac GUI session) before 2027-01-03 18:01 CET; unsigned build verified, SSH signing fails on GUI-only keychain · Not agent-closable — DECISIONS · Issue #253 |

| 638. Verify museic background lock swipe | P2 | no | — | `~/workspace/projects/museic` | Blocker: maintainer live iPhone check (background playback, lock-screen controls, swipe next/previous); code evidence present in museic main 7509948 · Not agent-closable — DECISIONS · Issue #253 |

| 639. Approve deep links D3 signed share links | P2 | no | — | `.agents/plans/custom-links.md` | Deferred by maintainer 2026-12-29 until invite/host-login rethink settles · Needs maintainer approval — do not implement until approved · Issue #507 |

| 640. Verify OpenSubtitles live key | P3 | no | — | `.agents/requirements/video.md` | Blocker: real per-user OpenSubtitles live key saved in Keychain → Service keys; wiring and fail-closed connection test landed · Not agent-closable — DECISIONS · Issue #289 |

| 641. Decide anyone invite mechanism | P3 | no | — | `.agents/plans/anyone-ssh-and-invites.md` | Blocker: maintainer decision — host login as the gate, invite links admitting sign-up plus workspace join, or both · Needs maintainer approval — do not implement until approved · Issue #275 |

| 642. Enrol passkey on desktop | P3 | no | — | `packages/server/src/resolve-passkey-config.ts` | Blocker: maintainer enrolment ceremony on the desktop (account menu, Sign-in security, Passkeys, Add passkey, Windows Hello or authenticator); server verified ready, passkey=true at the desktop origin · Not agent-closable — DECISIONS · Issue #255 |

| 643. Verify passkey sign-in on desktop | P3 | no | — | `packages/server/src/resolve-passkey-config.ts`, `.dev/scripts/passkey-ceremony-e2e.ts` | Blocker: maintainer sign-in verify ceremony on the desktop after enrolment (Windows Hello or authenticator); virtual-authenticator enrol/sign-in proven agent-side · Not agent-closable — DECISIONS · Issue #255 |

| 644. Provide Google OAuth client in .env | P3 | no | — | `.agents/PLAN.md` | Keys stay out of chat · Deferred · Needs maintainer approval — do not implement until approved · Issue #315 |

| 645. Approve Apple sign-in developer account | P3 | no | — | `.agents/PLAN.md` | Keys stay out of chat · Deferred · Needs maintainer approval — do not implement until approved · Issue #315 |

| 646. Approve verified HTTPS domain for Apple | P3 | no | — | `.agents/PLAN.md` | Keys stay out of chat · Deferred · Needs maintainer approval — do not implement until approved · Issue #315 |

| 647. Provide Apple signing secrets | P3 | no | — | `.agents/PLAN.md` | Unsigned releases are the current route · Deferred · Needs maintainer approval — do not implement until approved · Issue #338 |

| 648. Provide Windows signing secrets | P3 | no | — | `.agents/PLAN.md` | Unsigned releases are the current route · Deferred · Needs maintainer approval — do not implement until approved · Issue #338 |

| 649. Approve Project Management app plan | P3 | no | — | `.agents/PLAN.md` | Plan written, 12 slices; implementation explodes into constituent rows on approval · Deferred · Needs maintainer approval — do not implement until approved · Issue #300 |

| 650. Approve game-dev D1 decision | P3 | no | — | `.agents/PLAN.md` | Implementation explodes into constituent rows on approval · Deferred · Needs maintainer approval — do not implement until approved · Issue #302 |

| 651. Approve game-dev D2 decision | P3 | no | — | `.agents/PLAN.md` | Implementation explodes into constituent rows on approval · Deferred · Needs maintainer approval — do not implement until approved · Issue #302 |

| 652. Approve game-dev D3 decision | P3 | no | — | `.agents/PLAN.md` | Implementation explodes into constituent rows on approval · Deferred · Needs maintainer approval — do not implement until approved · Issue #302 |

| 653. Approve game-dev D4 decision | P3 | no | — | `.agents/PLAN.md` | Implementation explodes into constituent rows on approval · Deferred · Needs maintainer approval — do not implement until approved · Issue #302 |

| 654. Approve game-dev D5 decision | P3 | no | — | `.agents/PLAN.md` | Implementation explodes into constituent rows on approval · Deferred · Needs maintainer approval — do not implement until approved · Issue #302 |

| 655. Approve game-dev D6 decision | P3 | no | — | `.agents/PLAN.md` | Implementation explodes into constituent rows on approval · Deferred · Needs maintainer approval — do not implement until approved · Issue #302 |

| 656. Approve game-dev D7 decision | P3 | no | — | `.agents/PLAN.md` | Implementation explodes into constituent rows on approval · Deferred · Needs maintainer approval — do not implement until approved · Issue #302 |

| 657. Approve game-dev D8 decision | P3 | no | — | `.agents/PLAN.md` | Implementation explodes into constituent rows on approval · Deferred · Needs maintainer approval — do not implement until approved · Issue #302 |
