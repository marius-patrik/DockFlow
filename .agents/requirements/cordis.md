---
title: Cordis plugin system requirements
status: approved 2026-12-29; facade, generated index, scope state, drop-in loader and plugins UI implemented; kernel services and plugin extractions in progress
updated: 2026-12-30
# req:cordis-0001
---

# Cordis plugin system <!-- req:cordis-0002 -->

Converted 2026-12-30 from `.agents/plans/cordis-plugin-system.md` <!-- req:cordis-0003 -->
(issue #570, programme; runtime drop-ins #1068). Companion:
[multipackage.md](multipackage.md) settles the tree; this file settles
what makes a `plugins/*` package a real plugin.

Goal: Dockflow core is a shell plus a small set of kernel services. <!-- req:cordis-0004 -->
Everything in `plugins/` is a Cordis plugin that can be disabled,
removed, and added back at runtime — per install and per account —
and core boots and stays fully usable with any one plugin absent, and
with all of them absent. Adding a feature is writing the feature: one
folder, one manifest, convention-scanned `components/` + `functions/`
files, zero edits anywhere else. Plugins cooperate through typed
Cordis services, typed events, and contribution points, never by
importing each other.

## Dependency and facade <!-- req:cordis-0005 -->

- [x] `cordis` is exact-pinned (`4.0.0-rc.16`; deps `cosmokit` + <!-- req:cordis-0006 -->
  `@standard-schema/spec`, zod satisfies Standard Schema) in
  `packages/lib` only. Plugins never import `cordis` directly; they
  import `@dockflow/lib/plugin`, the thin facade re-exporting the
  Cordis types plus Dockflow's `definePlugin`, so an upstream
  breaking change is a one-package fix. Gate:
  `.dev/tests/unit/workspace-packages.test.ts`.
- [x] Spike proven: consumer PENDING with provider absent, ACTIVE on <!-- req:cordis-0007 -->
  provider enable, unloads (effect reverted) on provider disable,
  reloads on re-enable; Standard Schema config validation proven
  (`.dev/tests/unit/cordis-facade.test.ts`).
- [x] Facade exports `definePlugin`, `enablePlugin`, <!-- req:cordis-0008 -->
  `createPluginContext`, `PluginService`, `PluginState` and the
  plugin types (`packages/lib/src/plugin/`).
- [ ] `@cordisjs/hmr` dev hot-reload of the plugin tree — deferred <!-- req:cordis-0009 -->
  (peer deps `@cordisjs/fs` + `node-addon-require-builtin`); the
  generated loader plus Rsbuild/Bun reload carry dev until a pilot
  proves a need. `@cordisjs/include`/`@cordisjs/group` are not
  adopted; core only, own generated loader.

## Two contexts, one plugin <!-- req:cordis-0010 -->

- A plugin package has two entrypoints and one manifest: <!-- req:cordis-0011 -->
  `plugins/<name>/{package.json, manifest.json, components/,
  functions/, .dev/tests/}`. `components/` is the client entry
  (`apply(ctx)` registers panels/toolbar/context/keybindings),
  `functions/` is the server entry (procedures/services/jobs).
- There are two Cordis contexts — client `ctx` in `packages/client`, <!-- req:cordis-0012 -->
  server `ctx` in `packages/server` — never one context across the
  wire. The same manifest projects into both. Client-server
  cooperation goes through the generated typed API service (tRPC
  procedures, auto-projected to MCP and custom links with the same
  permissions), so components call functions through one typed
  surface with zero hand-written client stubs.
- Keychain is the documented exception: client-only crypto, empty <!-- req:cordis-0013 -->
  server entry, the manifest says so, and the boundary gate enforces
  it.

## Kernel services <!-- req:cordis-0014 -->

Today's registries become Cordis services in `packages/lib`, each <!-- req:cordis-0015 -->
exposing one contribution method that returns a disposer, registered
via `ctx.effect` so unload removes exactly what a plugin added:
`ctx.panels`, `ctx.commands`, `ctx.toolbar`, `ctx.contextMenu`,
`ctx.keybindings`, `ctx.omnibar`, `ctx.settings`, `ctx.i18n`,
`ctx.theme`, `ctx.api`, `ctx.jobs`, `ctx.storage`, `ctx.events`,
`ctx.plugins`.

- [ ] Kernel services wrapping today's registries in place, with <!-- req:cordis-0016 -->
  contributions flowing through `ctx` — registries keep working
  until each extraction converts its hand-entries. Catalogue
  projections beyond the generated index (panels, commands,
  settings, i18n, theme vars) ride the extraction rows that first
  need them.
- Core (`packages/client` + `packages/server` + `lib`) imports no <!-- req:cordis-0017 -->
  plugin. Composition is data: the generated plugin index plus
  persisted enable state.

## Manifest projection <!-- req:cordis-0018 -->

One `manifest.json` per plugin — data the scanner reads without <!-- req:cordis-0019 -->
executing plugin code — declaring id, title key, icon, version,
`inject` (required + optional services with version ranges),
permissions, panels, commands, settings fragment, theme vars, i18n
namespace, procedures, contribution points offered/consumed, data
tables/blobs owned, and resourcepack layer kinds consumed.

Everything else is projected from manifests by codegen at <!-- req:cordis-0020 -->
build/dev-start, never hand-maintained: generated plugin index for
client and server loaders, panel registry, omnibar/command catalogue,
MCP tool catalogue, custom-links registry, settings schema assembly,
theme-var registry, i18n namespace map, `services.d.ts` declaration
merging, docs/inventory pages, bundle chunk map, test inventory,
permission prompts.

- [ ] A plugin folder with a valid manifest and no other edits <!-- req:cordis-0021 -->
  appears in the app with every catalogue projected; a hand-edit to
  any generated file fails verify. Boilerplate metric: files touched
  outside the plugin folder to add a plugin = 0; to add a feature
  inside a plugin = 0 (convention scan picks up new `functions/*.ts`
  procedure/contribution exports and `components/*.tsx` panels named
  in the manifest; one file per feature).
- [ ] `bun run plugin:new <name>` scaffolds folder + manifest + <!-- req:cordis-0022 -->
  pilot panel/procedure + test from the same template the gate
  checks.

## Generated index composition (implemented) <!-- req:cordis-0023 -->

- [x] Composition is the pure `composePluginIndex` <!-- req:cordis-0024 -->
  (`packages/lib/src/plugin/`); manifests parse through
  `parsePluginManifest`; generated modules render deterministically
  through `renderPluginIndex` + `.dev/scripts/generate-plugin-index.ts`
  (`bun run plugins:index`, `--check` is the drift gate): client
  `packages/client/src/lib/plugins.generated.client.ts`, server
  `packages/server/src/plugins.generated.server.ts`, services merge
  `packages/lib/src/plugin/services.generated.d.ts`.
- [x] The folder scanner (`packages/server/src/plugin-scan.ts`) reads <!-- req:cordis-0025 -->
  `manifest.json` only from both roots; the server loader
  (`packages/server/src/plugin-loader.ts`) composes against persisted
  install state at boot, registers availability + diagnostics
  (`plugins.state` surfaces both), enables server entries in load
  order (in-tree through generated thunks, drop-ins by dynamic
  import), and re-composes on drop-in folder change.
- [x] The client host (`packages/client/src/lib/plugin-host.ts`) <!-- req:cordis-0026 -->
  composes the generated client index against install + account
  state and enables client entries, loading lazily only when the
  generated index is non-empty.
- [x] Folder is the source of truth: the index is a projection of <!-- req:cordis-0027 -->
  folders + manifests, persisted state is only enable/order choices
  layered on top, and deleting the index and regenerating it loses
  nothing.
- Inputs: in-tree `plugins/<id>/manifest.json` (build/dev-start, <!-- req:cordis-0028 -->
  projected into generated modules) and runtime
  `.data/plugins/<id>/` (server start + folder change, same entry
  shape in memory, never written into build-time generated files).
  `<id>` is the folder name and must satisfy `PLUGIN_ID_PATTERN`;
  the manifest id must equal the folder name or the entry is a
  diagnostic, not a plugin. Reading a manifest never runs `apply`.
- Generated outputs are in-tree only. Client output contains no <!-- req:cordis-0029 -->
  server entry import and server output no client entry import
  (boundary gate checks the generated files). Every generated file
  carries a header naming the generator and a content hash of its
  inputs. Generation is deterministic: entries sorted by plugin id,
  stable key order, no timestamps or absolute paths; the same
  folders produce byte-identical files; `--check` regenerates in
  memory and exits nonzero on drift; a no-change regeneration writes
  nothing. Writes are atomic (temp file + rename).
- Composition reuses `resolvePluginLoadOrder`: discovered order is <!-- req:cordis-0030 -->
  in-tree entries first, then `.data` entries, each group sorted by
  id; persisted state is `PluginEnableState` (install + account
  scope, sparse overrides); each entry carries resolved
  `{enabled, enabledSource, loadIndex}`. Cordis `inject` decides
  readiness — a consumer whose provider is disabled or absent stays
  PENDING with the reason visible; load order is preference, not a
  dependency guarantee. Persisted ids whose folder is absent produce
  no entry and stay untouched in state. Zero discovered plugins
  composes to an empty index and core boots.
- Failure is per-entry, never whole-index: invalid id, folder/ <!-- req:cordis-0031 -->
  manifest id mismatch, unreadable or schema-invalid manifest,
  missing declared entry file, and duplicate id (both claimants
  excluded, diagnostic names both paths) each produce a named
  diagnostic carrying plugin id + reason, the entry is excluded,
  every other entry composes normally, and core boots. An
  incompatible provided-service version leaves the consumer composed
  but PENDING with the reason named. Diagnostics surface in the
  plugins UI and server log; never a crash, never a silent skip.
- Regeneration triggers: build, dev-start, and (dev only) a watcher <!-- req:cordis-0032 -->
  on `plugins/*/manifest.json` + entry-file add/remove, debounced,
  only when the input hash changes. `.data` changes re-scan and
  re-compose at runtime through the same pure function.
  Enabling/disabling/reordering never regenerates anything.

## Typed services and cooperation <!-- req:cordis-0033 -->

Plugins never import each other (boundary gate, no baseline). <!-- req:cordis-0034 -->
Cooperation has exactly three typed shapes:

1. Services: a plugin provides a capability as a Cordis service <!-- req:cordis-0035 -->
   (`ctx.git`, `ctx.search`, `ctx.document`) with its contract type
   in `lib/contracts` or exported from the provider and merged by
   codegen. Consumers declare `inject: ['git']`; Cordis holds them
   PENDING until the provider is ACTIVE, unloads them if it goes
   away, reloads them when it returns. Optional cooperation declares
   the service optional and degrades. Presence of the service is the
   check, once, in `inject` — no scattered `if (pluginEnabled)`.
2. Events: typed event map (generated union of every manifest's <!-- req:cordis-0036 -->
   declared events); `ctx.on` registrations are effects; unload
   unsubscribes.
3. Contribution points: a plugin offers an extension point as a <!-- req:cordis-0037 -->
   service with a `contribute()` method (document exporters,
   explorer file actions, search providers, diagram node kinds,
   agent tools, settings sections).

Service contracts carry a semver in the manifest; `inject` ranges are <!-- req:cordis-0038 -->
checked at load; an incompatible provider leaves consumers PENDING
with a visible reason in the plugins UI, never a crash.

- [ ] Cooperation proof: `git` provides `ctx.git`, `explorer` <!-- req:cordis-0039 -->
  consumes optionally, disabling git degrades explorer live; one
  exporter contributed across plugins.
- [ ] Pilot `pdf` end to end (panel + procedures + settings + i18n), <!-- req:cordis-0040 -->
  disable/remove/add and tombstone proven in the live client; then
  `keychain` as the client-only proof. (Document/sheet/image/vector/
  diagram/layout extractions have landed as packages; the pdf pilot
  proof as specified is the remaining acceptance.)

## Lifecycle: disable / remove / add at runtime <!-- req:cordis-0041 -->

States per plugin, per scope (install default, account override): <!-- req:cordis-0042 -->
`installed`, `enabled`/`disabled`, `removed`, plus transient
`loading/unloading/failed` from the fiber.

- [x] Enable scope + load order state (`packages/lib/src/plugin/`, <!-- req:cordis-0043 -->
  `packages/server/src/plugin-scope.ts`, `plugin_scope_state`):
  folder dictates availability, install is the default, account
  overrides, both scopes enable/disable and reorder — wholesale
  (`setOrder`) or one plugin at a time (`plugins.move`, clamped
  index, inserts when unplaced, other placements untouched), same
  procedures projected to MCP. Preferences, Plugins lists these
  states per scope (tri-state inherit/on/off, reorder by button or
  Alt+Arrow, diagnostics, dormant choices, reset/refresh,
  `plugins.*` view settings); `plugins.state` carries the manifest
  catalog and both resolved orders; install-scope edits reload the
  server loader live.
- [ ] Enable is transactional: validate manifest + config schema, <!-- req:cordis-0044 -->
  resolve inject graph, apply server entry, apply client entry,
  health check, commit persisted state. Any failure disposes both
  fibers and reports; the app never sits half-enabled.
- [ ] Disable drains then disposes: dependents that require its <!-- req:cordis-0045 -->
  services are listed first (cascade prompt: disable dependents too,
  or cancel); optional consumers degrade. Panels close to a
  tombstone, jobs stop, watchers and timers die with their effects.
  Data and settings are retained dormant.
- [ ] Remove = disable + delete code from the install. Data deletion <!-- req:cordis-0046 -->
  is a separate explicit action with its own confirmation; removing
  code never deletes user data.
- [ ] Add at runtime for new packages: in-tree plugins are lazy <!-- req:cordis-0047 -->
  chunks/dynamic imports already in the build, so enabling is
  instant with no reload. Installing a new plugin package at runtime
  (folder drop / registry fetch) loads its manifest, validates it,
  shows declared permissions, dynamic-imports client chunk and
  server entry, and runs the same transactional enable. (Drop-in
  server entries are implemented below; the client entry for
  drop-ins rides the runtime-install step.)
- [ ] Persisted references survive absence: layouts, pinned panels, <!-- req:cordis-0048 -->
  keybindings, settings and theme layers naming an absent plugin
  render a tombstone panel, keep stored values untouched, and
  restore exactly on re-add. Preferences/Appearance UI hides absent
  plugins' sections; values stay.
- [ ] Plugins UI completeness: every available plugin with state, <!-- req:cordis-0049 -->
  version, source, services provided/required, permissions,
  diagnostics and enable/disable/reorder per scope, plus dependents
  and remove/add actions, hosted as a plugin (`plugins/preferences`,
  core fallback list). (The Preferences, Plugins list above is
  implemented; dependents/remove/add/hosting remain.)
- Dev HMR reloads a changed plugin fiber in place (dispose + <!-- req:cordis-0050 -->
  re-apply) without restarting client or server; state that must
  survive declares itself in `ctx.storage` or settings, not module
  globals.

## Permissions and trust <!-- req:cordis-0051 -->

Manifest declares capabilities: `db:<tables>`, `fs:<scope>`, `net`, <!-- req:cordis-0052 -->
`shell`, `secrets`, `host`. The server ctx a plugin receives is
capability-scoped: `ctx.storage` only reaches its own tables/blobs,
fs only its granted scope; raw db/fs handles are not on the context.
In-tree plugins are trusted and granted what their manifest asks
(reviewed in PR); third-party plugins show the manifest permission
list on enable, and third-party server code loads from the
user-editable `.data/plugins/` folder with no marketplace, sandbox or
signing gate (decision D2). MCP/custom-link exposure inherits the
same permission + confirmation gates as today.

- [ ] Capability-scoped server ctx enforced for every plugin entry <!-- req:cordis-0053 -->
  (storage/fs scoping, no raw handles), with permission prompts on
  enable for third-party plugins.

## Runtime drop-in plugins in `.data/plugins/` (implemented) <!-- req:cordis-0054 -->

<!-- req:cordis-0055 -->

```text
.data/plugins/
  manifest.schema.json   the manifest contract (JSON Schema)
  <id>/
    manifest.json        id (= folder name), title, version,
                         entry, inject[], permissions[]
    index.ts             entry module (name from manifest)
```

- [x] Discovery reads `manifest.json` only; listing never executes <!-- req:cordis-0056 -->
  plugin code; the entry module loads on enable through the same
  transactional lifecycle as in-tree plugins. Folder presence is
  availability (D3); enable scope and load order resolve through the
  plugin scope state.
- [x] Entry shape is the `definePlugin` object <!-- req:cordis-0057 -->
  (`{ name, inject?, apply }`) as the default export; the loader
  passes it to `enablePlugin` from `@dockflow/lib/plugin`. `apply`
  registers contributions on `ctx` and returns a disposer / uses
  `ctx.effect` for everything that reverts on disable.
- [x] Permissions are declared, not gated by provenance, shown on <!-- req:cordis-0058 -->
  enable and used to scope the server context. No marketplace,
  sandbox or signing gate (D2).
- [x] `example-hello/` is the shipped, copyable example; <!-- req:cordis-0059 -->
  `.dev/tests/unit/data-plugins.test.ts` validates every shipped
  manifest against the contract (id = folder, entry inside the
  folder and present, known permissions, unique ids) and the
  example's lifecycle shape.
- [x] Loader wiring is live: scan at boot and on folder change, <!-- req:cordis-0060 -->
  availability registered, drop-in server entries enabled per
  install state; enable/disable/reorder through `plugins.*` (API +
  MCP) and the Preferences, Plugins UI, install edits reloading the
  loader live. The drop-in root is created at boot when missing, a
  symlinked folder counts as a drop-in, and the watcher
  re-establishes itself if it dies.
- [x] Editing a drop-in reloads it live: each folder is <!-- req:cordis-0061 -->
  content-fingerprinted; the loader reconciles the running set
  against the desired (id, fingerprint) sequence in load order,
  keeping the longest matching prefix and disposing/re-enabling from
  the first divergence. The entry imports from a per-fingerprint
  snapshot under `.data/plugin-runtime/<id>/` (own `node_modules`
  symlinked); durable plugin data lives outside the plugin folder. A
  broken edit stops that plugin with a named diagnostic and fixing
  the file brings it back on the next folder change. Reloads
  serialize.
- Scope honesty: a drop-in's server entry follows the install scope <!-- req:cordis-0062 -->
  (one server process serves every account); per-account
  enable/disable/reorder govern client entries and are stored for
  drop-ins exactly as for in-tree plugins, and the Plugins UI says
  so instead of implying a per-account server toggle.

## Data ownership <!-- req:cordis-0063 -->

Each plugin owns its tables (namespaced, workspace-scoped, RLS per <!-- req:cordis-0064 -->
[database.md](database.md)), blobs, and settings keys. Migrations
ship in the plugin package and run on enable (expand-only; disable
never migrates down). Core schema (accounts, workspaces, layouts,
settings store) stays in `packages/server`. A removed plugin's
tables remain, labelled orphaned in the plugins UI, until explicit
data deletion.

## Gates (every step) <!-- req:cordis-0065 -->

- Absent-plugin smoke proof: CI boots core with zero plugins and <!-- req:cordis-0066 -->
  with each single plugin removed in turn (matrix over manifests):
  health green, shell renders, no console errors, tombstones where
  layouts referenced the absent plugin.
- Lifecycle tests: enable/disable/remove/add round-trip per pilot + <!-- req:cordis-0067 -->
  cooperation pair; transactional rollback on a deliberately
  failing apply; dependent cascade.
- Boundary gate: no plugin-to-plugin imports, no core-to-plugin <!-- req:cordis-0068 -->
  imports, plugins import `cordis` only via the facade.
- Manifest gate: every plugin folder has a valid manifest; generated <!-- req:cordis-0069 -->
  files match projection; zero hand-registry entries for migrated
  plugins. A nonzero hand-registry count is a defect, never a
  pinned baseline.
- Bundle size and latency measured and reported per step (no <!-- req:cordis-0070 -->
  arbitrary budgets); disabled plugin code is not in the initial
  chunk (lazy per plugin, measured).
- MCP tool count + panel list identical before/after each <!-- req:cordis-0071 -->
  extraction; settings/layout persisted keys frozen.

## Decisions recorded 2026-12-29 <!-- req:cordis-0072 -->

- D1: adopt `cordis` core exact-pinned behind the facade after spike <!-- req:cordis-0073 -->
  numbers.
- D2: runtime user-editable drop-in plugins in `.data` from the <!-- req:cordis-0074 -->
  start; no marketplace, sandbox or signing gate (same as
  multipackage D4).
- D3: enable scope is install-level with per-account override; <!-- req:cordis-0075 -->
  folder dictates availability; user enable/disable/reorder load
  order.
- D4: composition is generated index + persisted state. <!-- req:cordis-0076 -->
- D5: cadence rides multipackage extraction — extract each app and <!-- req:cordis-0077 -->
  make it a plugin in the same move.

## Acceptance criteria <!-- req:cordis-0078 -->

- [ ] Core boots with zero plugins; absent-plugin smoke matrix green <!-- req:cordis-0079 -->
  in CI.
- [ ] Any `plugins/*` package can be disabled, removed, and <!-- req:cordis-0080 -->
  re-added at runtime from the plugins UI with no reload, no crash,
  tombstones in saved layouts, data/settings intact on return.
- [ ] New plugin = new folder only (gate-proven zero outside edits); <!-- req:cordis-0081 -->
  new feature in a plugin = new file(s) in that plugin only.
- [ ] Plugins cooperate via typed services/events/contribution <!-- req:cordis-0082 -->
  points; disabling a provider degrades optional consumers and
  cascades required ones, live.
- [ ] Hand-maintained registries deleted; manifest projection <!-- req:cordis-0083 -->
  generates panel/command/MCP/settings/i18n/theme surfaces.
