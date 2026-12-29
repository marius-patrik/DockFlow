# Multipackage workspace — plan

Status: **plan only, reviewed 2026-12-28, approval deferred**
(PLAN DECISIONS rows 138-142; do not implement until approved)
(rewritten 2026-12-28 to Patrik's shape, replacing the
2026-12-27 coarse apps+engines draft). Nothing has migrated
except `apps/native` (Tauri, moved 2026-12-28). Issue #319.
Plugin runtime/lifecycle/cooperation contract:
`cordis-plugin-system.md` (PLAN DECISIONS rows 155-159, issue #570) — core boots
with any plugin absent, manifest projection, typed services.
Form follows function.

## Decided shape (Patrik, 2026-12-28)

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
  music/ video/ forge/ git/ explorer/ code/ browser/ chat/
  database/ diagram/ keychain/ pdf/ remote/ search/
  settings/ terminal/
resourcepacks/
  dockflow/ vscode/ macos/ windows/ windows-xp/ claude/
  chatgpt/ zed/      each pack its own package, each with its
                     own translations (UI text differs per pack)
.agents/ ops/ scripts/ tests/
package.json bun.lock
```

Naming settled in the same pass: blender → `3d`, github →
`forge`, editor (Monaco) → `code` with Problems folded in,
kicad → `pcb`, flow → `diagram`, web → `packages/client`,
server → `packages/server`. `database` plugin is the DB editor;
the actual db is inside `packages/server`. `settings` plugin is
the settings editor; the settings engine is in `lib`. Keychain
exists once, as a plugin. No `core` package, no core- prefixes.

Every package and plugin is:

```text
<name>/
  package.json       private, workspace:*, exports map
  components/        React components (client side only)
  functions/         pure + server functions, one file per
                     feature
  tests/             unit tests colocated with what they test
```

One file per feature. Components and functions, not views and
actions. There are no "engine files": domain logic is
`functions/`, domain UI is `components/`.

## Contracts

### Dependency direction (enforced, not aspirational)

```text
lib                 <- plugins, client, server, resourcepacks
                       (resourcepacks: types/schema only, data)
plugins (functions) <- server
plugins (components)<- client
client (built)      <- apps/native (frontendDist)
server              <- nobody (client imports AppRouter type
                       only, through lib/contracts)
scripts/ ops/       inspect/run the repo, depend on nothing
                       internal at runtime
```

Hard edges, each a manifest fact plus a boundary-gate rule:

- `client` never depends on `server` runtime code or db.
  The one sanctioned edge is the type-only `AppRouter` import,
  re-exported from `lib` contracts so the DAG stays clean.
- `server` never depends on `client`, plugin `components/`,
  or keychain crypto. Keychain is client-only zero-knowledge;
  its `functions/` are pure crypto the client runs, and the
  server manifest simply cannot see them.
- Plugins never import each other. Cooperation is typed
  Cordis services/events/contribution points (`inject`,
  optional = degrade when absent); shared contracts live in
  `lib`. This keeps 24 plugins from becoming a second
  monolith while letting them cooperate (row 197).
- `lib` never depends on plugins/client/server. The registry
  types live in `lib`; composition is the generated plugin
  index (manifest projection, row 197) plus persisted enable
  state — core imports no plugin, any plugin can be absent.
  Third-party runtime install is decision D2 there.
- Resourcepacks are data + translations only. No code imports
  from a pack except through the pack's exports map (profile,
  layout, theme, icons, keybindings, context-menu, language
  resources), validated against `lib` schemas at load.

### Plugin contract

Each plugin declares, in one manifest file in `lib` types:

- panels (id, title key, icon, lazy component import),
- toolbar/context-menu/omnibar/keybinding contributions,
- settings schema fragment (keys namespaced by plugin),
- server functions exposed as tRPC procedures, auto-projected
  to MCP with the same permissions/confirmation gates
  (entire-API-as-MCP rule; tool count is a migration gate),
- resourcepack layer kinds it consumes, if any.

Processing stays server-side (binding rule): plugin
`functions/` run on the server; `components/` render and send
edits. Exceptions stay exactly the existing ones: keychain
crypto and UI state on the client.

Exports maps expose subpaths (`./components/*`,
`./functions/*`), never a mega-barrel `index.ts` re-exporting
everything — barrels defeat tree-shaking and bundle budgets.
Source-first in phase 1: exports point at TypeScript source,
Rsbuild/Bun transpile workspace TS directly, no per-package
build step, no stale dist. Per-package `tsconfig` extends one
root base; client/plugin-components get DOM types and no Bun
types, server/plugin-functions the reverse — that split alone
catches a class of client/server leaks the single config
cannot.

### Resourcepacks and translations

Each pack is a package under root `resourcepacks/` (today:
`.data/resourcepacks/<pack>/`), carrying its profiles,
layouts, themes, icons, keybindings, context-menu layers —
and its own translations per language, so UI text can differ
per pack (VS Code pack says VS Code words, macOS pack says
macOS words). The i18n init (i18next setup, language
detection, fallback chain) lives in `lib`; the strings live
in packs. Fallback order: active pack + language → dockflow
pack + language → dockflow pack + en → key. Pack ids and
persisted settings/layout keys do not change during the move,
so saved user state survives untouched. A parity gate checks
every pack's en keys against the dockflow pack; cs/sk may lag
en in non-dockflow packs only via the fallback, never via
missing-key rendering.

### Workspace mechanics

Bun workspaces (already package manager + runtime; no new
tool): root `package.json` holds `workspaces`
(`apps/*`, `packages/*`, `plugins/*`, `resourcepacks/*`), the
catalog (single version source for every dep used by 2+
packages: react, zod, tRPC, drizzle, tiptap, three, …),
`trustedDependencies`, and delegating root scripts. Internal
references are `workspace:*`, all packages `private: true`,
version `0.0.0`. One lockfile. Biome stays one root config
(vendor exemptions move with the vendor code into `lib`).
Knip gains workspace entries; its ignore list should shrink
as deps get owners. No task runner in phase 1: `bun run
--filter` plus existing verify/heavy-gate/merge-queue.
Turborepo vs moon is a phase-2 spike against the real graph,
only if affected/cached runs measurably matter.

## Current → target mapping

| Today | Target |
| --- | --- |
| `apps/native` | stays |
| `src/App.tsx`, `src/index.*`, `src/store`, `src/hooks`, panel registry, `rsbuild.config.ts`, `public/` | `packages/client` |
| `src/server/**`, `src/db/**`, `drizzle.config.ts` | `packages/server` (db inside) |
| `src/components/**` (shell, ui primitives, vendor hairline/react-bits), `src/lib/**` shared (shell layout, theme/settings engine, contracts/zod, i18n init, toolbar/context/keybinding registries) | `packages/lib` |
| `src/panels/<X>Panel*` + `src/lib/<domain>/**` + `src/server/<domain>*` + domain components | `plugins/<domain>` (`components/` + `functions/`) |
| `.data/resourcepacks/<pack>` + `src/i18n/{en,cs,sk}` strings | `resourcepacks/<pack>` (strings split per pack) |
| `scripts/`, `ops/`, `tests/acceptance`, `.agents/` | stay root |

Plugin inventory (24) covers every current panel: document,
sheet, slide, image, vector (Illustrator), 3d (Blender), cad,
pcb (KiCad), music, video, forge (GitHub), git, explorer,
code (Monaco + Problems), browser, chat, database, diagram
(+ flow), keychain, pdf, remote, search, settings, terminal.
Anything not in a plugin, client, server, or lib does not
exist: the phase-0 inventory script must account for 100% of
`src/` files before the first move, and its unmapped count is
a gate that only shrinks.

## Migration (strangler, each step shippable)

Ground rules for every step: branch off `dev`, one package
per merge, `git mv` to preserve history, import codemod in
the same commit as the move, dependency assignment derived
from an import scan of the moved files (not by hand), full
gate for the step (below). A step that cannot go green does
not merge; the previous state is always a working app.
Temporary re-export shims at old paths are allowed inside a
step only, with a shim-count gate that must reach zero before
the next step starts — shims never become the architecture.
No feature freeze except short announced windows for steps 1
and 5. Parity/feature work keeps landing throughout; plugin
extraction rides touch order.

0. **Prep, no moves.** Inventory script mapping every `src/`
   file to its target package (unmapped = 0 required);
   baselines recorded (bundle JS/CSS, typecheck time/memory,
   verify duration, MCP tool count, panel list); import
   codemod + dep-assignment scripts in `scripts/`;
   import-boundaries extended to package names; known leaks
   (`lib → store/components/i18n` edges) given proper homes.
1. **Workspace skeleton.** Root workspaces + catalog with the
   current single package still in place. Prove `bun
   install`, CI, systemd units, ensure-stack, tunnel, and the
   worktree flow survive workspaces before anything moves.
   Spike the worktree `node_modules` symlink first: workspace
   links are symlinks inside `node_modules`, a symlinked root
   may resolve packages back to the main checkout. Fallback is
   per-worktree `bun install` from cache, measured.
2. **`packages/lib`, in substeps.** Contracts + settings
   schema first, then ui primitives/tokens/vendor, then i18n
   init, then shell (layout/toolbar/context/keybindings/
   theme). Shell is the most coupled; it goes last inside
   lib, after its dependencies are already in lib. CSS order
   and Tailwind `@source` are the risk: screenshot-diff the
   shell each substep.
3. **`resourcepacks/*`.** Move `.data/resourcepacks/<pack>`
   to root `resourcepacks/<pack>` as packages; split
   `src/i18n` strings into the dockflow pack, other packs
   inherit via fallback until they override. Profile loading
   resolves by package exports, not relative paths. Pack ids
   and persisted keys unchanged.
4. **`packages/server`.** `src/server` + `src/db` move;
   entry point, drizzle config, systemd/ops paths updated;
   MCP tool count before = after; health + one procedure per
   domain verified. Native deps (pg, sharp, dugite,
   embedded-postgres, parcel watcher) get their honest
   manifest here.
5. **`packages/client`.** App shell, registry, Rsbuild
   config, `public/`, index.css move. Unextracted panels
   stay temporarily under `client` and leave one by one in
   step 6; the registry imports plugin components as they
   land. `apps/native` frontendDist updated and Mac build
   verified.
6. **Plugins, one merge each.** Pilot first: `pdf`
   (self-contained panel + lib, clear boundaries) end to end,
   retrospective, then `keychain` (proves the client-only
   boundary), then touch order for the rest, heaviest last:
   document/sheet/slide, image/vector, music/video, then
   3d/cad/pcb (WASM/native workers, parity checklists).
   Each extraction moves panel + domain lib + domain server
   procedures together — a plugin is never half-moved.
7. **Cleanup.** `@/` alias deleted, shims at zero, `src/`
   gone, boundary baseline zero for client/server/keychain
   edges, Knip ignores shrunk, docs/AGENTS/PRD updated.
8. **Phase 2, separate approval.** Task-runner spike,
   declaration emit/project references if typecheck still
   hurts, third-party plugin loading, cli/mcp apps if wanted.

Rough sizing in merges, not calendar: prep 2–3, skeleton 1,
lib 4–6, resourcepacks 2, server 2, client 2, pilot 2, each
further plugin 1 (23), cleanup 1–2. Total ≈ 40 merges spread
over normal work. That is the honest cost of 24 plugins;
the payoff is dependency ownership, affected-only typecheck,
and agent slices that stop colliding in one manifest.

## Gates (every step, no exceptions)

- Package typecheck + full typecheck (heavy-gate), unit
  tests colocated with moved code, Biome, Knip, boundary
  script, bundle budgets unchanged (JS ≤ 2.6 MB/700 kB gzip,
  CSS ≤ 550/80 kB), verify, health green, headless root +
  the moved panel actually rendering (panels, not just
  shell), hard-reload note for Patrik.
- Singleton check: react/zustand/i18next resolve to one path
  per app. Install-from-clean check in CI for steps touching
  native deps. MCP tool count and panel list identical
  before/after steps 4–6.
- Import scan proves the moved package's manifest: every
  imported dep declared, every declared dep imported.
- Docs same-change: this plan's step status, AGENTS.md
  architecture, TODO/DECISIONS row 60, ops/systemd/CI paths.

## Risks and mitigations

- **Duplicate singletons** (React, zustand, i18next) via
  linker giving two copies → broken hooks/context. Catalog
  pins + linker spike in step 1 + singleton gate.
- **Worktree flow breaks** (symlinked `node_modules`, slot
  allocator, merge-queue assumptions). Step-1 spike before
  moves; per-worktree install fallback measured.
- **Path-relative runtime lookups** (profiles, settings,
  pandoc/typst binaries, scramjet assets, data mirrors)
  silently miss after moves. Resolve via package exports /
  `import.meta.resolve`; grep gate for `../` escapes from
  packages; health + headless + one document conversion in
  every step's gate.
- **Plugin-to-plugin coupling** recreating the monolith.
  Hard rule above: shared part moves to `lib` first;
  boundary gate fails on plugin→plugin imports, no baseline.
- **Client/server leaks** through plugin `functions/`
  importing DOM or `components/` importing Bun/pg. Split
  tsconfigs + exports subpaths + boundary gate.
- **CSS/Tailwind drift**: `@source` lines, index.css import
  order, vendor exemptions. Visual baseline + shell
  screenshot diff in steps 2, 3, 5.
- **Bundle regressions** from barrels. Subpath exports, no
  mega-barrels, perf-budget gate unchanged.
- **Translation drift** across packs. En-key parity gate
  against dockflow pack; fallback chain tested; missing key
  renders fallback, never the raw key, in any pack/language.
- **Persisted-state breakage**: profile ids, settings keys,
  layout records, panel ids are frozen during migration;
  a rename is a separate data migration, never a side
  effect of a file move.
- **Agent contention**: parity slices landing in old paths
  mid-extraction. Touch-order extraction, rerunnable
  codemod, merge-queue serialises, short windows for steps
  1 and 5. Pre-rewrite branches cherry-pick, never merge.
- **Lockfile/catalog drift**: one lockfile, catalog for
  shared deps, Renovate updated to workspace paths.
- **God-files** (`layout.ts`, `index.css`, part-* splits)
  move as-is; splitting them is separate work, not smuggled
  into a move commit. Mutable module state across part-*
  files stays a known constraint (state-object refactor
  first where needed).

## Rollback

Every step is one PR on `dev` with no data migration, no
persisted-key change, and no schema change, so rollback is
`git revert` of that PR — the previous state is a working
app by construction. Steps are ordered so a revert never
strands later work: nothing outside a step depends on it
until the next step merges. If a step goes red after merge
(dev CI, live client), revert first, diagnose on the branch,
re-land fixed; never fix-forward through a broken live
client. `main` only ever receives promotions of green `dev`,
so a bad step cannot reach a release. The one irreversible
surface is none: package names are private and unpublished,
pack ids unchanged, `apps/native` already moved and proven.

## Decisions

Settled by Patrik 2026-12-28: the tree above, plugins not
packages for domains, components/functions, one file per
feature, db in server, contracts in lib, translations per
resourcepack, i18n init in lib, no cli/mcp apps for now,
renames (3d/forge/code/pcb/diagram, Problems into code).

Still open, needed before step 1:

- **D1 Linker:** Bun isolated linker (strict, spike in
  step 1, recommended) vs default hoisted.
- **D2 Cadence:** strangler riding feature work (recommended)
  vs dedicated push with short parity freeze.
- **D3 Publishing:** private forever (assumed) vs design
  plugins/packs publishable later (exports, licence headers,
  Changesets). AGPL-3.0 already chosen for the repo.
- **D4 Third-party plugins/packs:** in-tree only phase 1
  (recommended) vs loading external plugins/packs from disk
  in the same programme.

## Acceptance criteria

- Clean-checkout `bun install`; dev stack, health, headless
  panels, e2e green; Mac live client loads; native build
  verified on Mac/CI.
- Tree exactly as decided; `src/` and `@/` gone; every file
  accounted for by the inventory gate.
- Per-package affected typecheck works; full typecheck no
  longer OOMs under normal parallel load (measured).
- Boundary gate enforces the DAG with zero baseline for
  client/server/keychain/plugin→plugin edges.
- Bundle/latency budgets unchanged or better; MCP tool count
  and panel list identical to pre-migration.
- Every dependency has exactly one owning package (shared
  via catalog); Knip ignore list shrunk, not grown.
- Each resourcepack loads with its own translations;
  fallback chain verified per pack/language.
