---
title: Multipackage workspace requirements
status: approved 2026-12-29; skeleton, lib, server, client packages and six plugin extractions landed; remaining plugins and resourcepacks migration in progress
updated: 2026-12-30
---

# Multipackage workspace

Converted 2026-12-30 from `.agents/plans/multipackage-workspace.md`
(issue #319, programme; extract-package constituents #1045, #1046,
#1048, #1050-#1067). Plugin runtime/lifecycle/cooperation contract:
[cordis.md](cordis.md) (issue #570).

## Decided shape

```text
apps/
  native/            Tauri only app. No cli/mcp apps for now;
                     MCP stays the server's auto-projection.
packages/
  client/            shell mount, panel registry, Rsbuild app
  server/            Bun API: tRPC, MCP projection, auth, host
                     access, db (schema + migrations live here)
  lib/               shell + ui merged, contracts, settings/
                     theme engine, i18n init, shared components
                     and functions
plugins/
  document/ sheet/ slide/ image/ vector/ 3d/ cad/ pcb/
  music/ video/ forge/ git/ explorer/ code/ browser/ agent/
  database/ diagram/ keychain/ remote/ preferences/
  appearance/ layout/ terminal/
resourcepacks/
  dockflow/ vscode/ macos/ windows/ windows-xp/ claude/
  chatgpt/ zed/      each pack its own package, each with its
                     own translations (UI text differs per pack)
.agents/ .dev/ops/ .dev/scripts/ .dev/tests/
package.json bun.lock
```

Naming: blender is `3d`, github is `forge`, editor (Monaco) is
`code` with Problems folded in, kicad is `pcb`, flow is `diagram`,
web is `packages/client`, server is `packages/server`. The
`database` plugin is the DB editor; the actual db is inside
`packages/server`. The `preferences` plugin is the Preferences editor
(panel id `settings` stays frozen); the settings engine is in `lib`.
`appearance` and `layout` plugins own the Appearance and
layout-editor panels. Keychain exists once, as a plugin. No `core`
package, no core- prefixes. Panel ids stay frozen; plugin folder
names are the readable names. PDF viewing and search are capabilities
inside document/explorer/omnibar surfaces, not plugins.

Every package and plugin is:

```text
<name>/
  package.json       private, workspace:*, exports map
  components/        React components (client side only)
  functions/         pure + server functions, one file per feature
  .dev/tests/        unit tests colocated with what they test
```

One file per feature. Components and functions, not views and
actions. There are no "engine files": domain logic is `functions/`,
domain UI is `components/`.

## Dependency direction (enforced, not aspirational)

```text
lib                 <- plugins, client, server, resourcepacks
                       (resourcepacks: types/schema only, data)
plugins (functions) <- server
plugins (components)<- client
client (built)      <- apps/native (frontendDist)
server              <- nobody (client imports AppRouter type
                       only, through lib/contracts)
.dev/scripts/ .dev/ops/       inspect/run the repo, depend on nothing
                       internal at runtime
```

- `client` never depends on `server` runtime code or db. The one
  sanctioned edge is the type-only `AppRouter` import, re-exported
  from `lib` contracts.
- `server` never depends on `client`, plugin `components/`, or
  keychain crypto. Keychain is client-only zero-knowledge; its
  `functions/` are pure crypto the client runs, and the server
  manifest cannot see them.
- Plugins never import each other. Cooperation is typed Cordis
  services/events/contribution points (`inject`, optional = degrade
  when absent); shared contracts live in `lib`.
- `lib` never depends on plugins/client/server. Registry types live
  in `lib`; composition is the generated plugin index plus persisted
  enable state — core imports no plugin, any plugin can be absent.
- Resourcepacks are data + translations only. No code imports from a
  pack except through the pack's exports map (profile, layout,
  theme, icons, keybindings, context-menu, language resources),
  validated against `lib` schemas at load.

## Plugin contract

Each plugin declares, in one manifest file in `lib` types: panels
(id, title key, icon, lazy component import),
toolbar/context-menu/omnibar/keybinding contributions, settings
schema fragment (keys namespaced by plugin), server functions
exposed as tRPC procedures auto-projected to MCP with the same
permissions/confirmation gates (entire-API-as-MCP rule; tool count
is a migration gate), and resourcepack layer kinds it consumes.

Processing stays server-side: plugin `functions/` run on the server;
`components/` render and send edits. Exceptions stay exactly the
existing ones: keychain crypto and UI state on the client.

Exports maps expose subpaths (`./components/*`, `./functions/*`),
never a mega-barrel `index.ts` re-exporting everything. Source-first
in phase 1: exports point at TypeScript source, Rsbuild/Bun transpile
workspace TS directly, no per-package build step, no stale dist.
Per-package `tsconfig` extends one root base; client/plugin-components
get DOM types and no Bun types, server/plugin-functions the reverse.

## Resourcepacks and translations

- [ ] Each pack is a package under root `resourcepacks/` (today:
  `.data/resourcepacks/<pack>/`), carrying its profiles, layouts,
  themes, icons, keybindings, context-menu layers and its own
  translations per language, so UI text can differ per pack. The
  i18n init lives in `lib`; the strings live in packs. Fallback
  order: active pack + language, dockflow pack + language, dockflow
  pack + en, key. Pack ids and persisted settings/layout keys do not
  change during the move. A parity gate checks every pack's en keys
  against the dockflow pack; cs/sk may lag en in non-dockflow packs
  only via the fallback, never via missing-key rendering.

## Workspace mechanics

- [x] Bun workspaces: root `package.json` holds `workspaces`,
  `trustedDependencies`, and delegating root scripts. Internal
  references are `workspace:*`, all packages `private: true`, one
  lockfile. Biome stays one root config (vendor exemptions move with
  the vendor code into `lib`). Knip gains workspace entries; its
  ignore list shrinks as deps get owners.
- [x] Isolated linker adopted 2026-12-29 (`bunfig.toml`
  `[install] linker = "isolated"`): cross-workspace phantom imports
  are blocked (server cannot import client-only deps, client cannot
  import server-only deps). Root-declared deps stay visible to every
  workspace by parent traversal, so root `devDependencies` are
  tooling plus test imports only as extraction proceeds.
- [x] Current packages (`client`, `lib`, `server`) are private with
  publishable-clean exports: `types` + `default` conditions on every
  subpath, `./package.json` exported, `files` declared, no `./*`
  mega-wildcard (server exposes its used subpaths explicitly),
  gate-tested in `.dev/tests/unit/workspace-packages.test.ts`.
- [ ] Root catalog as the single version source for every dep used
  by 2+ packages (react, zod, tRPC, drizzle, tiptap, three, ...),
  with every package version `0.0.0`.
- No task runner in phase 1: `bun run --filter` plus existing
  verify/heavy-gate and the own batcher/integrator landing
  mechanism. Turborepo vs moon is a phase-2 spike against the real
  graph, only if affected/cached runs measurably matter.

## Current state vs target (2026-12-30)

- [x] `apps/native` moved (Tauri).
- [x] Workspace skeleton, `packages/lib`, `packages/server`,
  `packages/client` exist as workspace packages.
- [x] Prep inventory: `.dev/scripts/package-inventory.ts` + unit
  gate maps every `packages/client/src/` file to its target package
  (unmapped = 0 required; new domain segments fail by name until
  classified). Anything not in a plugin, client, server, or lib does
  not exist; the unmapped count is a gate that only shrinks.
- [x] Plugin packages extracted so far: `plugins/diagram`
  (functions, then components/panel, importing `@dockflow/lib/...`
  directly; session, server diagrams API, open-diagram requests and
  lazy Monaco reach the panel through a diagram-host registry the
  client registers before the panel loads), `plugins/layout`
  (layout editor; shell host gained shell-layout
  config/selection/edit-mode members so the plugin never imports the
  app store), `plugins/document` (PDF viewer/tools; session, server
  PDF API and document command dispatch through a document-host
  registry), `plugins/sheet` (sidebar sections, functions, panel;
  session and the sheet tRPC namespace through a typed sheet-host
  registry; server sheet procedures import the plugin functions),
  `plugins/image` (panel/sections and domain functions, manifest +
  client/server entries in the generated plugin index; session,
  server image API and i18n language through an image-host
  registry), `plugins/vector` (Illustrator panel/state, vector
  components and domain functions, manifest + entries in the
  generated index; panel id `illustrator` frozen; server illustrator
  API and i18n translate through a vector-host registry).
- Shell closures moved into `packages/lib` with re-export shims at
  the old client paths during extraction; the app store + i18n are
  registered into lib as the shell host
  (`packages/lib/src/shell-host/`) so lib imports neither.
- [ ] Remaining plugins extracted one merge each in touch order,
  heaviest last (slide, music/video, 3d/cad/pcb, forge, git,
  explorer, code, browser, agent, database, keychain, remote,
  preferences, appearance, terminal): each extraction moves panel +
  domain lib + domain server procedures together — a plugin is never
  half-moved. Pilot order was `pdf` (in document) then `keychain`
  (client-only boundary proof).
- [ ] Cleanup: `@/` alias deleted, shims at zero,
  `packages/client/src/` gone, boundary baseline zero for
  client/server/keychain edges, Knip ignores shrunk, docs/AGENTS/PRD
  updated. Temporary re-export shims at old paths are allowed inside
  a step only, with a shim-count gate that must reach zero before
  the next step starts — shims never become the architecture.
- [ ] Phase 2, only on measured need: task-runner spike, declaration
  emit/project references if typecheck still hurts, third-party
  plugin loading beyond `.data` drop-ins, cli/mcp apps if wanted.

Migration ground rules: branch off `dev`, one package per merge,
`git mv` to preserve history, import codemod in the same commit as
the move, dependency assignment derived from an import scan of the
moved files (not by hand), full gate for the step. A step that
cannot go green does not merge; the previous state is always a
working app. Rollback is `git revert` of the step's batch: no data
migration, no persisted-key change, no schema change in any step, so
a revert never strands later work. `main` only receives promotions
of green `dev`.

## Gates (every step, no exceptions)

- Package typecheck + full typecheck (heavy-gate), unit tests
  colocated with moved code, Biome, Knip, boundary script, bundle
  size measured and reported (no arbitrary budgets), verify, health
  green, headless root + the moved panel actually rendering,
  hard-reload note for the maintainer.
- Singleton check: react/zustand/i18next resolve to one path per app.
  Install-from-clean check in CI for steps touching native deps. MCP
  tool count and panel list identical before/after server/client/
  plugin steps.
- Import scan proves the moved package's manifest: every imported
  dep declared, every declared dep imported.
- Docs same-change: step status, AGENTS.md architecture, issue rows,
  ops/CI paths.
- CSS/Tailwind: `@source` lines and index.css import order move
  with the code; screenshot-diff the shell each lib substep.
- Path-relative runtime lookups resolve via package exports /
  `import.meta.resolve`; grep gate for `../` escapes from packages.
- Persisted-state freeze: profile ids, settings keys, layout
  records, panel ids are frozen during migration; a rename is a
  separate data migration, never a side effect of a file move.
- Translation drift: en-key parity gate against the dockflow pack;
  fallback chain tested; a missing key renders the fallback, never
  the raw key, in any pack/language.

## Decisions

- Tree as above; plugins not packages for domains;
  components/functions; one file per feature; db in server;
  contracts in lib; translations per resourcepack; i18n init in lib;
  no cli/mcp apps for now; renames 3d/forge/code/pcb/diagram,
  Problems into code.
- D1: Bun isolated linker, spike-proven.
- D2: strangler cadence, extraction and plugin conversion together.
- D3: private now, exports publishable-clean.
- D4: runtime user-editable drop-in plugins in `.data` from the
  start; no marketplace, sandbox or signing gate (same as Cordis D2).
- Whole plan approved 2026-12-29.

## Acceptance criteria

- [ ] Clean-checkout `bun install`; dev stack, health, headless
  panels, e2e green; desktop live client loads; native build
  verified on Mac/CI.
- [ ] Tree exactly as decided; `packages/client/src/` and `@/` gone;
  every file accounted for by the inventory gate.
- [ ] Per-package affected typecheck works; full typecheck no longer
  OOMs under normal parallel load (measured).
- [ ] Boundary gate enforces the DAG with zero baseline for
  client/server/keychain/plugin-to-plugin edges.
- [ ] Bundle size and latency measured and reported, no regression
  left unexplained; MCP tool count and panel list identical to
  pre-migration.
- [ ] Every dependency has exactly one owning package (shared via
  catalog); Knip ignore list shrunk, not grown.
- [ ] Each resourcepack loads with its own translations; fallback
  chain verified per pack/language.
