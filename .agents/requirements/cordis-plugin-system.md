# Cordis plugin system — plan <!-- req:cordis-plugin-system-0001 -->

Preserved contract detail (former plan: cordis-plugin-system.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:cordis-plugin-system-0002 -->

Status: **approved 2026-12-29, TODO implementation** <!-- req:cordis-plugin-system-0003 -->
(Decision: "plan cordis based plugin system
so we eliminate as much boilerplate as possible new features
are super easy to add and each package that is supposed to end
up in the plugins folder is an actually removable part of the
app that can be disabled removed and added at runtime and code
is as DRY as possible, plugins should be able to cooperate").
Issue #570. Companion to the multipackage plan
(`multipackage-workspace.md`): that plan
settles the tree; this plan settles what makes a `plugins/*`
package a real plugin. Form follows function.

## Goal, in one paragraph <!-- req:cordis-plugin-system-0004 -->

Dockflow core is a shell plus a small set of kernel services. <!-- req:cordis-plugin-system-0005 -->
Everything in `plugins/` is a Cordis plugin: it can be
disabled, removed, and added back at runtime — per install
and per account — and core boots and stays fully usable with
any one plugin absent, and with all of them absent. Adding a
feature is writing the feature: one folder, one manifest, and
convention-scanned `components/` + `functions/` files. Zero
edits anywhere else. Plugins cooperate through typed Cordis
services, typed events, and contribution points — never by
importing each other.

## Why Cordis (verified 2026-12-28) <!-- req:cordis-plugin-system-0006 -->

- `cordis` on npm (cordiverse/cordis), MIT, ESM, <!-- req:cordis-plugin-system-0007 -->
  `sideEffects: false`, deps only `cosmokit` +
  `@standard-schema/spec` (zod satisfies Standard Schema, so
  existing zod contracts plug straight in). 10k+ stars,
  actively pushed. It is the plugin core under Koishi.
- Primitives are exactly the missing layer: `Context` as <!-- req:cordis-plugin-system-0008 -->
  service repository, plugins as function/object/class
  (`apply(ctx, config)` / `extends Service`), `inject`
  declaring required services (a plugin waits PENDING until
  its services exist, unloads if one disappears, reloads when
  it returns), `ctx.effect()` reversible registrations with
  disposers, fibers with lifecycle
  PENDING → LOADING → ACTIVE → UNLOADING → DISPOSED/FAILED,
  scoped/isolated service resolution, typed events.
- Honest caveat: v4 is `4.0.0-rc.16` and upstream states the <!-- req:cordis-plugin-system-0009 -->
  API is not yet stable. Mitigation is structural, below:
  pin exact version, and plugins never import `cordis`
  directly — they import `@dockflow/lib/plugin`, a thin
  facade re-exporting the Cordis types plus Dockflow's
  `definePlugin`. An upstream breaking change is then a
  one-package fix, not a 24-plugin fix. This is also the
  DRY win: the facade is where every convention lives once.
- Optional upstream pieces evaluated in the spike, not <!-- req:cordis-plugin-system-0010 -->
  adopted blind: `@cordisjs/include` (YAML composition
  loader), `@cordisjs/hmr` (dev hot-reload of plugin tree),
  `@cordisjs/group`. Recommendation: core only in phase 1,
  own generated loader (manifest projection below makes it
  ~50 lines); adopt hmr for dev if the spike proves it under
  Rsbuild + Bun.

## Architecture <!-- req:cordis-plugin-system-0011 -->

### Two contexts, one plugin <!-- req:cordis-plugin-system-0012 -->

A plugin package has two entrypoints and one manifest: <!-- req:cordis-plugin-system-0013 -->

<!-- req:cordis-plugin-system-0014 -->

```text
plugins/<name>/
  package.json        private, workspace:*, exports map
  manifest.json       the ONLY declaration (data, see below)
  components/         client entry: apply(ctx) registers
                      panels/toolbar/context/keybindings/…
  functions/          server entry: apply(ctx) registers
                      procedures/services/jobs/…
  .dev/tests/
```

There are two Cordis contexts — client `ctx` in <!-- req:cordis-plugin-system-0015 -->
`packages/client`, server `ctx` in `packages/server` — never
one context across the wire. The same manifest projects into
both. Client↔server cooperation goes through the generated
typed API service (tRPC procedures, auto-projected to MCP
and custom links with the same permissions), so a plugin's
components call its own and other plugins' functions through
one typed surface with zero hand-written client stubs.

Keychain stays the documented exception: client-only crypto, <!-- req:cordis-plugin-system-0016 -->
its server entry is empty, the manifest says so, and the
boundary gate enforces it.

### Kernel services (lib owns, plugins consume) <!-- req:cordis-plugin-system-0017 -->

Today's registries become Cordis services in `packages/lib`, <!-- req:cordis-plugin-system-0018 -->
each exposing one contribution method that returns a
disposer, registered via `ctx.effect` so unload removes
exactly what a plugin added:

<!-- req:cordis-plugin-system-0019 -->

| Service | Replaces today | Contribution |
|---|---|---|
| `ctx.panels` | `packages/client/src/lib/layout/panel-registry.ts` (497 lines, hand-maintained) | panel id/title/icon/lazy component | <!-- req:cordis-plugin-system-0117 -->
| `ctx.commands` | omnibar + editor-actions lists | command id/title/run/when | <!-- req:cordis-plugin-system-0118 -->
| `ctx.toolbar` | `packages/client/src/lib/toolbar.ts` | titlebar actions, focus targets | <!-- req:cordis-plugin-system-0119 -->
| `ctx.contextMenu` | `packages/client/src/lib/context-target.ts` | target-type action providers | <!-- req:cordis-plugin-system-0120 -->
| `ctx.keybindings` | `packages/client/src/lib/keybindings.ts` | default bindings + when-clauses | <!-- req:cordis-plugin-system-0121 -->
| `ctx.omnibar` | `packages/client/src/lib/omnibar.ts` | providers | <!-- req:cordis-plugin-system-0122 -->
| `ctx.settings` | settings.yaml fragments by hand | namespaced schema fragment | <!-- req:cordis-plugin-system-0123 -->
| `ctx.i18n` | en/cs/sk key files by hand | namespace bundle per pack fallback | <!-- req:cordis-plugin-system-0124 -->
| `ctx.theme` | theme-var registry | namespaced theme vars | <!-- req:cordis-plugin-system-0125 -->
| `ctx.api` | hand-assembled tRPC router tree | procedures (→ MCP + links) | <!-- req:cordis-plugin-system-0126 -->
| `ctx.jobs` | ad-hoc timers/watchers | scheduled/background work | <!-- req:cordis-plugin-system-0127 -->
| `ctx.storage` | direct db/fs access | scoped tables/blobs per plugin | <!-- req:cordis-plugin-system-0128 -->
| `ctx.events` | context-bus | typed event map | <!-- req:cordis-plugin-system-0129 -->
| `ctx.plugins` | — (new) | list/enable/disable/add/remove | <!-- req:cordis-plugin-system-0130 -->

Core (`packages/client` + `packages/server` + `lib`) imports <!-- req:cordis-plugin-system-0020 -->
no plugin. Composition is data: the generated plugin index
(below) plus persisted enable state. That is what "core
boots with any plugin absent" means mechanically, and a gate
proves it (smoke proof, below).

### The manifest is the single source (manifest projection) <!-- req:cordis-plugin-system-0021 -->

One `manifest.json` per plugin — data the scanner reads <!-- req:cordis-plugin-system-0022 -->
without executing plugin code — declaring:
id, title key, icon, version, `inject` (required + optional
services with version ranges), permissions, panels,
commands, settings fragment, theme vars, i18n namespace,
procedures, contribution points offered/consumed, data
tables/blobs owned, resourcepack layer kinds consumed.

Everything else is **projected** from manifests by codegen <!-- req:cordis-plugin-system-0023 -->
at build/dev-start, never hand-maintained:

- generated plugin index for client and server loaders <!-- req:cordis-plugin-system-0024 -->
  (convention scan of `plugins/*/manifest.json`; adding a
  plugin folder is the whole registration),
- panel registry, omnibar/command catalogue, MCP tool <!-- req:cordis-plugin-system-0025 -->
  catalogue, custom-links registry,
- settings schema assembly, theme-var registry, i18n <!-- req:cordis-plugin-system-0026 -->
  namespace map,
- `services.d.ts` declaration merging so `ctx.<service>` <!-- req:cordis-plugin-system-0027 -->
  is typed for every plugin-provided service with zero
  per-plugin augmentation boilerplate,
- docs/inventory pages, bundle chunk map, test inventory, <!-- req:cordis-plugin-system-0028 -->
  permission prompts.

Gate: a plugin folder with a valid manifest and no other <!-- req:cordis-plugin-system-0029 -->
edits must appear in the app; a hand-edit to any generated
file fails verify. Boilerplate metric, tracked in the plan
retrospective: files touched outside the plugin folder to
add a plugin = 0; to add a feature inside a plugin = 0
(convention scan picks up new `functions/*.ts` procedure /
contribution exports and `components/*.tsx` panels named in
the manifest; one file per feature stays the rule).

`bun run plugin:new <name>` scaffolds folder + manifest + <!-- req:cordis-plugin-system-0030 -->
pilot panel/procedure + test from the same template the
gate checks, so the easy path is the correct path.

### Generated index composition (D4 implementation contract) <!-- req:cordis-plugin-system-0031 -->

Status: **implemented.** Composition is the pure <!-- req:cordis-plugin-system-0032 -->
`composePluginIndex` (`packages/lib/src/plugin/`), manifests
parse through `parsePluginManifest`, and the generated modules
render deterministically through `renderPluginIndex` +
`.dev/scripts/generate-plugin-index.ts` (`bun run plugins:index`,
`--check` is the drift gate): client module
`packages/client/src/lib/plugins.generated.client.ts`, server
module `packages/server/src/plugins.generated.server.ts`,
services merge `packages/lib/src/plugin/services.generated.d.ts`.
The folder scanner (`packages/server/src/plugin-scan.ts`) reads
`manifest.json` only from both roots; the server loader
(`packages/server/src/plugin-loader.ts`) composes against
persisted install state at boot, registers availability +
diagnostics (`plugins.state` surfaces both), enables server
entries in load order (in-tree through generated thunks,
drop-ins by dynamic import), and re-composes on drop-in folder
change. The client host (`packages/client/src/lib/plugin-host.ts`)
composes the generated client index against install + account
state and enables client entries, loading lazily only when the
generated index is non-empty. Catalogue projections beyond the
index (panels, commands, settings, i18n, theme vars) ride the
extraction rows that first need them. The plugins UI is
Preferences → Plugins (`PluginsSettings`): install defaults and
per-account overrides for enable/disable and load order,
diagnostics, and remembered choices for absent folders, over
the same `plugins.*` procedures agents use; install edits
re-compose the server loader immediately.
Folder is the source of truth throughout: the index is a
projection of folders + manifests, persisted state is only
enable/order choices layered on top, and deleting the index
and regenerating it loses nothing.

**Inputs.** Two folder roots, one entry shape: <!-- req:cordis-plugin-system-0033 -->

- in-tree `plugins/<id>/manifest.json` — scanned at build / <!-- req:cordis-plugin-system-0034 -->
  dev-start, projected into generated modules (below);
- runtime `.data/plugins/<id>/` (D2 drop-in) — scanned at <!-- req:cordis-plugin-system-0035 -->
  server start and on folder change, projected into the same
  entry shape in memory; never written into the build-time
  generated files, so a user plugin cannot dirty the repo
  tree or require a rebuild.

`<id>` is the folder name and must satisfy the existing <!-- req:cordis-plugin-system-0036 -->
`PLUGIN_ID_PATTERN` (`is-plugin-id.ts`); the manifest's
declared id must equal the folder name or the entry is a
diagnostic, not a plugin (no silent aliasing). A manifest is
data the scanner can read without executing plugin code:
id, version, client entry path or explicit none, server
entry path or explicit none, `inject` (required + optional
services with version ranges), services provided, and the
contribution declarations the projection section above lists.
Reading a manifest must never run the plugin's `apply`.

**Generated outputs (in-tree only).** One generator, run at <!-- req:cordis-plugin-system-0037 -->
build and dev-start, writes exactly:

- `plugins.generated.client.ts` — entries with lazy client <!-- req:cordis-plugin-system-0038 -->
  import thunks (`() => import(...)`), metadata literals;
- `plugins.generated.server.ts` — same, server thunks only; <!-- req:cordis-plugin-system-0039 -->
- `services.generated.d.ts` — declaration merging for <!-- req:cordis-plugin-system-0040 -->
  provided services, so `ctx.<service>` is typed with zero
  per-plugin augmentation;
- the catalogue projections named above (panels, commands, <!-- req:cordis-plugin-system-0041 -->
  MCP tools, settings fragments, i18n namespaces, theme
  vars, custom links), each derived from the same scan.

Client output contains no server entry import and server <!-- req:cordis-plugin-system-0042 -->
output no client entry import (boundary gate checks the
generated files, not just hand-written code). Every generated
file carries a header naming the generator and a content
hash of its inputs; hand-editing one fails verify because
regeneration would differ. Generation is deterministic:
entries sorted by plugin id, stable key order in metadata
literals, no timestamps or absolute paths in output — the
same folders produce byte-identical files on any machine,
so `--check` mode (regenerate in memory, diff, exit nonzero
on drift) is the gate, and a no-change regeneration writes
nothing (no HMR loop, no dirty tree). Writes are atomic
(temp file + rename) so a crashed generator never leaves a
half-written index for the loader to read.

**Composition.** One pure function is the whole merge, used <!-- req:cordis-plugin-system-0043 -->
identically for the build-time index, the `.data` runtime
scan, and tests:

<!-- req:cordis-plugin-system-0044 -->

```text
composePluginIndex(discovered, persistedState, scope)
  -> { entries, diagnostics }
```

`discovered` is the scan result in folder order (in-tree <!-- req:cordis-plugin-system-0045 -->
entries first, then `.data` entries, each group sorted by
id — that concatenation is the folder order
`resolvePluginLoadOrder` already expects as its tiebreak).
`persistedState` is the existing `PluginEnableState`
(install + account scope, sparse overrides). Composition
does not reimplement scope resolution: it hands
`available = discovered ids` and the persisted state to
`resolvePluginLoadOrder` and attaches each resolved
`{enabled, enabledSource, loadIndex}` to its entry. The
loader then registers the composed availability through
`registerPluginAvailability` and enables entries in
`loadIndex` order, skipping disabled ones; Cordis `inject`
still decides readiness (a consumer whose provider is
disabled or absent stays PENDING with the reason visible,
load order is preference, not a dependency guarantee).
Persisted ids whose folder is absent produce no entry and
are left untouched in state (re-adding the folder restores
choice + position — already the enable-state contract);
entries nobody placed keep folder order. Zero discovered
plugins composes to an empty index and core boots — that is
a supported composition, not an error.

**Failure is per-entry, never whole-index.** Each problem is <!-- req:cordis-plugin-system-0046 -->
a named diagnostic carrying plugin id + reason, the entry is
excluded, every other entry composes normally, and core
boots: invalid id / folder-manifest id mismatch, unreadable
or schema-invalid manifest, missing declared entry file,
duplicate id (both claimants excluded — an in-tree plugin
and a `.data` folder with the same id never silently shadow
each other; the diagnostic names both paths), and
incompatible provided-service version for a required
`inject` (consumer composed but PENDING, reason named).
Diagnostics surface in the plugins UI and server log; a
diagnostic is never a crash and never a silent skip.

**Regeneration triggers.** Build, dev-start, and (dev only) <!-- req:cordis-plugin-system-0047 -->
a watcher on `plugins/*/manifest.json` + entry-file
add/remove, debounced, regenerating only when the input
hash changes. `.data` changes re-scan and re-compose at
runtime through the same pure function and re-register
availability; enabling/disabling/reordering never
regenerates anything — those are persisted-state writes
resolved at composition time. Adding a plugin is adding a
folder: no registry, index, or catalogue file is edited by
hand, ever (gate below).

**Gates for this slice** (each a test, not a claim): <!-- req:cordis-plugin-system-0048 -->

- determinism: same fixture folders → byte-identical <!-- req:cordis-plugin-system-0049 -->
  generated files; `--check` passes on a clean tree and
  fails on a hand-edited generated file;
- zero plugins and one-plugin fixtures compose and boot <!-- req:cordis-plugin-system-0050 -->
  core (absent-plugin smoke matrix above);
- duplicate id, invalid manifest, id mismatch, missing <!-- req:cordis-plugin-system-0051 -->
  entry: entry excluded, diagnostic named, siblings load;
- persisted state round-trip: disable + reorder, remove <!-- req:cordis-plugin-system-0052 -->
  folder, re-add folder → same enabled choice and load
  position; absent-folder ids survive composition;
- client/server separation: generated client index imports <!-- req:cordis-plugin-system-0053 -->
  no server entry and vice versa;
- zero outside edits: adding a fixture plugin folder is <!-- req:cordis-plugin-system-0054 -->
  the only change needed for it to appear in the composed
  index, catalogues, and `services.generated.d.ts`.

### Typed services and cooperation <!-- req:cordis-plugin-system-0055 -->

Plugins never import each other (boundary gate, no <!-- req:cordis-plugin-system-0056 -->
baseline — carried over from the multipackage plan).
Cooperation has exactly three shapes, all typed:

1. **Services** — a plugin provides a capability as a <!-- req:cordis-plugin-system-0057 -->
   Cordis service (`ctx.git`, `ctx.search`, `ctx.document`)
   with its contract type in `lib/contracts` (or exported
   from the provider and merged by codegen). Consumers
   declare `inject: ['git']`; Cordis holds them PENDING
   until the provider is ACTIVE, unloads them if it goes
   away, reloads them when it returns. Optional cooperation
   declares the service optional and degrades: e.g. explorer
   shows git decorations when `git` is present, plain files
   when absent. No `if (pluginEnabled)` checks scattered in
   code — presence of the service IS the check, once, in
   `inject`.
2. **Events** — typed event map (generated union of every <!-- req:cordis-plugin-system-0058 -->
   manifest's declared events): `document:saved`,
   `git:branch-changed`, `workspace:opened`. `ctx.on`
   registrations are effects; unload unsubscribes.
3. **Contribution points** — a plugin offers an extension <!-- req:cordis-plugin-system-0059 -->
   point as a service with a `contribute()` method; others
   fill it: document exporters, explorer file actions,
   search providers, diagram node kinds, agent tools,
   settings sections. This is how features compose across
   plugins without either knowing the other exists.

Versioning: service contracts carry a semver in the <!-- req:cordis-plugin-system-0060 -->
manifest; `inject` ranges are checked at load; an
incompatible provider leaves consumers PENDING with a
visible reason in the plugins UI, never a crash.

### Lifecycle: disable / remove / add at runtime <!-- req:cordis-plugin-system-0061 -->

States per plugin, per scope (install default, account <!-- req:cordis-plugin-system-0062 -->
override): `installed → enabled ⇄ disabled → removed`,
plus transient `loading/unloading/failed` from the fiber.

Enable scope + load order state is implemented <!-- req:cordis-plugin-system-0063 -->
(`packages/lib/src/plugin/`, `packages/server/src/plugin-scope.ts`,
`plugin_scope_state`): folder dictates availability, install is
the default, account overrides, both scopes enable/disable and
reorder — wholesale (`setOrder`) or one plugin at a time
(`plugins.move`, clamped index, inserts when unplaced, other
placements untouched), same procedures projected to MCP.
Preferences → Plugins lists these states per scope (tri-state
inherit/on/off, reorder by button or Alt+Arrow, diagnostics,
dormant choices, reset/refresh, `plugins.*` view settings);
`plugins.state` carries the manifest catalog and both resolved
orders, and install-scope edits reload the server loader live.

- **Enable** is transactional: validate manifest + config <!-- req:cordis-plugin-system-0064 -->
  schema (zod/Standard Schema) → resolve inject graph →
  apply server entry → apply client entry → health check
  (panel renders / procedure answers) → commit persisted
  state. Any failure disposes both fibers and reports;
  the app never sits half-enabled.
- **Disable** drains then disposes: dependents that require <!-- req:cordis-plugin-system-0065 -->
  its services are listed first (cascade prompt: disable
  dependents too, or cancel); optional consumers degrade.
  Panels close to a tombstone (below), jobs stop, watchers
  and timers die with their effects. Data and settings are
  retained dormant.
- **Remove** = disable + delete code from the install. <!-- req:cordis-plugin-system-0066 -->
  Data deletion is a separate explicit action with its own
  confirmation; removing code never deletes user data.
- **Add at runtime**: in-tree plugins are lazy chunks / <!-- req:cordis-plugin-system-0067 -->
  dynamic imports already in the build, so enabling is
  instant with no reload. Installing a new plugin package
  at runtime (folder drop / registry fetch) loads its
  manifest, validates it against the manifest schema and
  shows its declared permissions, dynamic-
  imports client chunk and server entry, and runs the same
  transactional enable. Server entry loading is Bun dynamic
  import of the package exports; client is a fetched ESM
  chunk through the same loader the generated index uses.
- **Persisted references survive absence**: layouts, <!-- req:cordis-plugin-system-0068 -->
  pinned panels, keybindings, settings, theme layers that
  name an absent plugin render a tombstone panel ("Document
  is disabled — Enable / Remove from layout"), keep their
  stored values untouched, and restore exactly on re-add.
  Preferences/Appearance UI hides absent plugins' sections; values stay.
- **Plugins UI**: Preferences → Plugins lists every available <!-- req:cordis-plugin-system-0069 -->
  plugin with state, version, source, services
  provided/required, permissions, diagnostics and
  enable/disable/reorder per scope. Dependents, remove/add
  actions and hosting it as a plugin (`plugins/preferences`,
  core fallback list) ride the extraction/lifecycle rows.
- Dev: HMR reloads a changed plugin fiber in place <!-- req:cordis-plugin-system-0070 -->
  (dispose + re-apply) without restarting client or server;
  state that must survive declares itself in `ctx.storage`
  or settings, not module globals.

### Permissions and trust <!-- req:cordis-plugin-system-0071 -->

Manifest declares capabilities: `db:<tables>`, `fs:<scope>`, <!-- req:cordis-plugin-system-0072 -->
`net`, `shell`, `secrets`, `host`. The server ctx a plugin
receives is capability-scoped: `ctx.storage` only reaches
its own tables/blobs, fs only its granted scope; raw db/fs
handles are not on the context. In-tree plugins are trusted
and granted what their manifest asks (reviewed in PR);
third-party plugins show the manifest permission list on
enable, and third-party server code is loaded from the
user-editable `.data/plugins/` folder with no marketplace,
sandbox or signing gate (decision D2). MCP/custom-link exposure
inherits the same permission + confirmation gates as today.

### Runtime drop-in plugins in `.data/plugins/` <!-- req:cordis-plugin-system-0073 -->

The drop-in contract is data in the repo, so a user <!-- req:cordis-plugin-system-0074 -->
adds a plugin by copying a folder — no build, no registry:

<!-- req:cordis-plugin-system-0075 -->

```text
.data/plugins/
  manifest.schema.json   the manifest contract (JSON Schema)
  <id>/
    manifest.json        id (= folder name), title, version,
                         entry, inject[], permissions[]
    index.ts             entry module (name from manifest)
```

- **Discovery reads `manifest.json` only.** Listing available <!-- req:cordis-plugin-system-0076 -->
  plugins never executes plugin code; the entry module loads on
  enable through the same transactional lifecycle as in-tree
  plugins. Folder presence is availability (D3); enable scope
  and load order resolve through the plugin scope state, and
  composition is the generated index (next PLAN row).
- **Entry shape** is the `definePlugin` object <!-- req:cordis-plugin-system-0077 -->
  (`{ name, inject?, apply }`) as the default export, so
  drop-in code declares itself without importing the app; the
  loader passes it to `enablePlugin` from
  `@dockflow/lib/plugin`. `apply` registers contributions on
  `ctx` and returns a disposer / uses `ctx.effect` for
  everything that reverts on disable.
- **Permissions are declared, not gated by provenance:** <!-- req:cordis-plugin-system-0078 -->
  `db:<tables>`, `fs:<scope>`, `net`, `shell`, `secrets`,
  `host` in the manifest, shown on enable and used to scope
  the server context. No marketplace, sandbox or signing gate
  (D2).
- `example-hello/` is the shipped, copyable example; <!-- req:cordis-plugin-system-0079 -->
  `.dev/tests/unit/data-plugins.test.ts` validates every
  shipped manifest against the contract (id = folder, entry
  inside the folder and present, known permissions, unique
  ids) and the example's lifecycle shape.
- Loader wiring is live: the server loader scans <!-- req:cordis-plugin-system-0080 -->
  `.data/plugins/` into the composed index at boot and on folder
  change, registers availability, and enables drop-in server
  entries per install state; enable/disable/reorder resolve
  through `plugins.*` (API + MCP) and the Preferences →
  Plugins UI, with install edits reloading the loader live.
  The drop-in root is created at boot when missing, a symlinked
  folder counts as a drop-in, and the watcher re-establishes
  itself if it dies.
- **Editing a drop-in reloads it live.** Each folder is <!-- req:cordis-plugin-system-0081 -->
  content-fingerprinted; the loader reconciles the running set
  against the desired (id, fingerprint) sequence in load order,
  keeping the longest matching prefix and disposing/re-enabling
  from the first divergence — so an edit, a reorder, an enable
  and a removal all take effect without a restart and apply
  order always matches the persisted load order. The entry
  imports from a per-fingerprint snapshot under
  `.data/plugin-runtime/<id>/` (own `node_modules` symlinked),
  because importing the edited path directly returns the cached
  module graph; durable plugin data therefore lives outside the
  plugin folder. A broken edit stops that plugin with a named
  diagnostic and fixing the file brings it back on the next
  folder change. Reloads serialize, so the watcher and an
  install-scope edit never interleave.
- **Scope honesty:** a drop-in's server entry follows the <!-- req:cordis-plugin-system-0082 -->
  install scope (one server process serves every account);
  per-account enable/disable/reorder govern client entries and
  are stored for drop-ins exactly as for in-tree plugins, and
  the Plugins UI says so instead of implying a per-account
  server toggle. A client entry for drop-ins rides the runtime
  install step (migration step 5), not this contract.

### Data ownership <!-- req:cordis-plugin-system-0083 -->

Each plugin owns its tables (namespaced, workspace-scoped, <!-- req:cordis-plugin-system-0084 -->
RLS per DB contracts), blobs, and settings keys. Migrations
ship in the plugin package and run on enable (expand-only;
disable never migrates down). Core schema (accounts,
workspaces, layouts, settings store) stays in
`packages/server`. A removed plugin's tables remain,
labelled orphaned in the plugins UI, until explicit data
deletion.

## Migration (strangler, rides the multipackage steps) <!-- req:cordis-plugin-system-0085 -->

Each step shippable as one direct-push batch to `dev` <!-- req:cordis-plugin-system-0086 -->
(§ Landing in `.agents/AGENTS.md`), rollback = revert.

0. **Spike (gate for everything) — done 2026-12-29.** <!-- req:cordis-plugin-system-0087 -->
   `cordis@4.0.0-rc.16` (latest; deps `cosmokit` +
   `@standard-schema/spec`) exact-pinned in `packages/lib`.
   Two-plugin toy proven in
   `.dev/tests/unit/cordis-facade.test.ts`: consumer PENDING
   with provider absent → ACTIVE on provider enable →
   unloads (effect reverted) on provider disable → reloads
   on re-enable; Standard Schema config validation proven.
   Browser bundle cost of the facade entry (Bun build,
   browser target, minified): 37,379 B, 11,608 B gzip.
   `@cordisjs/hmr@2.0.0-rc.3` evaluated: peer-requires
   `@cordisjs/fs` + `node-addon-require-builtin`, deps
   `schemastery` + `@babel/code-frame` — deferred; the
   generated loader plus Rsbuild/Bun reload carry dev until
   the pilot proves a need.
1. **Facade + kernel services — facade done 2026-12-29.** <!-- req:cordis-plugin-system-0088 -->
   `@dockflow/lib/plugin` (`packages/lib`, private workspace
   package) exports `definePlugin`, `enablePlugin`,
   `createPluginContext`, `PluginService`, `PluginState`
   and the plugin types; only `packages/lib` depends on
   `cordis` (gate: `.dev/tests/unit/workspace-packages.test.ts`).
   Kernel services wrapping today's registries in place and
   the generated plugin index over an empty `plugins/`
   remain: registries keep working, contributions then also
   flow through ctx.
2. **Pilot: `pdf`.** First real plugin end to end (panel + <!-- req:cordis-plugin-system-0089 -->
   procedures + settings + i18n), disable/remove/add proven
   in the live client, tombstone proven, retrospective
   updates this plan. Then `keychain` (client-only proof).
3. **Cooperation proof:** `git` provides `ctx.git`, <!-- req:cordis-plugin-system-0090 -->
   `explorer` consumes optionally; disabling git degrades
   explorer live. Contribution-point proof: one exporter
   contributed across plugins.
4. **Plugins one merge each** in multipackage touch order, <!-- req:cordis-plugin-system-0091 -->
   heaviest last; each extraction converts its registry
   hand-entries to manifest + apply and deletes the
   hand-entries in the same change. Hand-registry line
   count reaches zero when the last plugin migrates; a
   nonzero count is a defect to fix, never a pinned baseline.
5. **Runtime install** (folder/registry) + plugins UI + <!-- req:cordis-plugin-system-0092 -->
   permission prompts, once in-tree lifecycle is boring.
6. **Cleanup:** hand registries deleted, `@/` gone with <!-- req:cordis-plugin-system-0093 -->
   multipackage step 7, boundary baseline zero.

## Gates (every step) <!-- req:cordis-plugin-system-0094 -->

- **Absent-plugin smoke proof:** CI boots core with zero <!-- req:cordis-plugin-system-0095 -->
  plugins and with each single plugin removed in turn
  (matrix over manifests): health green, shell renders,
  no console errors, tombstones where layouts referenced
  the absent plugin. This is the acceptance test for
  "actually removable", not a manual claim.
- Lifecycle tests: enable/disable/remove/add round-trip per <!-- req:cordis-plugin-system-0096 -->
  pilot + cooperation pair; transactional rollback on a
  deliberately failing apply; dependent cascade.
- Boundary gate: no plugin→plugin imports, no core→plugin <!-- req:cordis-plugin-system-0097 -->
  imports, plugins import `cordis` only via the facade.
- Manifest gate: every plugin folder has a valid manifest; <!-- req:cordis-plugin-system-0098 -->
  generated files match projection; zero hand-registry
  entries for migrated plugins.
- Bundle size and latency measured and reported per step <!-- req:cordis-plugin-system-0099 -->
  (no arbitrary budgets); disabled plugin code is not in
  the initial chunk (lazy per plugin, measured).
- MCP tool count + panel list identical before/after each <!-- req:cordis-plugin-system-0100 -->
  extraction (projection, not hand lists, must reproduce
  them); settings/layout persisted keys frozen.

## Risks <!-- req:cordis-plugin-system-0101 -->

- **Cordis rc API churn** → facade + exact pin + spike; <!-- req:cordis-plugin-system-0102 -->
  worst case the facade re-implements the used subset
  (Context/inject/effect/fiber) behind the same surface.
- **Two-context drift** (client enabled, server failed) → <!-- req:cordis-plugin-system-0103 -->
  transactional enable with rollback, state persisted only
  on commit, plugins UI shows fiber state honestly.
- **Service sprawl** recreating the monolith as ctx soup → <!-- req:cordis-plugin-system-0104 -->
  services are contracts in lib with owners and versions;
  a service with one consumer and no contribution point is
  a smell the retrospective calls out.
- **Runtime code loading** → D2; `.data` drop-in from the start, <!-- req:cordis-plugin-system-0105 -->
  permission-declared third-party plugins, server code
  capability-scoped.
- **Persisted-state breakage** → tombstones + frozen keys + <!-- req:cordis-plugin-system-0106 -->
  absent-plugin smoke over saved layouts.

## Decisions recorded 2026-12-29 <!-- req:cordis-plugin-system-0107 -->

Review verdict: the architecture is sound and matches the <!-- req:cordis-plugin-system-0108 -->
standing rules (everything configurable, manifest projection
as canonical source, fail-closed lifecycle, anyone-app).
The open risk is the rc dependency, which D1's spike
settles with numbers before any adoption. Nothing here
starts until the freeze lifts and the maintainer approves.

<!-- req:cordis-plugin-system-0109 -->

| # | Decision | Options | Recommendation | While deferred |
|---|---|---|---|---|
| D1 | Dependency | Adopt `cordis` core exact-pinned behind the facade after spike numbers / build own subset | **Adopt** | Spike and facade are TODO | <!-- req:cordis-plugin-system-0131 -->
| D2 | Third-party plugins | In-tree only / runtime drop-in | **Runtime user-editable drop-in plugins in `.data` from the start; no marketplace, sandbox or signing gate** | Same decision as multipackage D4 | <!-- req:cordis-plugin-system-0132 -->
| D3 | Enable scope | Install-level with per-account override / account-only / install-only | **Both; folder dictates availability, user enable/disable/reorder load order** | TODO | <!-- req:cordis-plugin-system-0133 -->
| D4 | Composition config | Generated index + persisted state / YAML | **Generated index + persisted state** | TODO | <!-- req:cordis-plugin-system-0134 -->
| D5 | Cadence | Ride multipackage extraction / separate passes | **Together: extract each app and make it a plugin in the same move** | TODO | <!-- req:cordis-plugin-system-0135 -->

Sequencing with the other reviewed plans: multipackage <!-- req:cordis-plugin-system-0110 -->
steps 0-2 (inventory, skeleton, `packages/lib`) and the
Cordis spike/facade are one programme — facade and kernel
services land inside `lib` as it forms, pilot `pdf` is
multipackage step 6's pilot. Deep links and host update
are independent of this programme and can ship before it;
their registries become manifest projections when plugins
land, with link paths and update channels unchanged.

## Acceptance criteria <!-- req:cordis-plugin-system-0111 -->

- Core boots with zero plugins; absent-plugin smoke matrix <!-- req:cordis-plugin-system-0112 -->
  green in CI.
- Any `plugins/*` package can be disabled, removed, and <!-- req:cordis-plugin-system-0113 -->
  re-added at runtime from the plugins UI with no reload,
  no crash, tombstones in saved layouts, data/settings
  intact on return.
- New plugin = new folder only (gate-proven zero outside <!-- req:cordis-plugin-system-0114 -->
  edits); new feature in a plugin = new file(s) in that
  plugin only.
- Plugins cooperate via typed services/events/contribution <!-- req:cordis-plugin-system-0115 -->
  points; disabling a provider degrades optional consumers
  and cascades required ones, live.
- Hand-maintained registries deleted; manifest projection <!-- req:cordis-plugin-system-0116 -->
  generates panel/command/MCP/settings/i18n/theme surfaces.
