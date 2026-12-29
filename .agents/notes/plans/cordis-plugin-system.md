# Cordis plugin system — plan

Status: **approved 2026-12-29, TODO implementation**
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

## Goal, in one paragraph

Dockflow core is a shell plus a small set of kernel services.
Everything in `plugins/` is a Cordis plugin: it can be
disabled, removed, and added back at runtime — per install
and per account — and core boots and stays fully usable with
any one plugin absent, and with all of them absent. Adding a
feature is writing the feature: one folder, one manifest, and
convention-scanned `components/` + `functions/` files. Zero
edits anywhere else. Plugins cooperate through typed Cordis
services, typed events, and contribution points — never by
importing each other.

## Why Cordis (verified 2026-12-28)

- `cordis` on npm (cordiverse/cordis), MIT, ESM,
  `sideEffects: false`, deps only `cosmokit` +
  `@standard-schema/spec` (zod satisfies Standard Schema, so
  existing zod contracts plug straight in). 10k+ stars,
  actively pushed. It is the plugin core under Koishi.
- Primitives are exactly the missing layer: `Context` as
  service repository, plugins as function/object/class
  (`apply(ctx, config)` / `extends Service`), `inject`
  declaring required services (a plugin waits PENDING until
  its services exist, unloads if one disappears, reloads when
  it returns), `ctx.effect()` reversible registrations with
  disposers, fibers with lifecycle
  PENDING → LOADING → ACTIVE → UNLOADING → DISPOSED/FAILED,
  scoped/isolated service resolution, typed events.
- Honest caveat: v4 is `4.0.0-rc.16` and upstream states the
  API is not yet stable. Mitigation is structural, below:
  pin exact version, and plugins never import `cordis`
  directly — they import `@dockflow/lib/plugin`, a thin
  facade re-exporting the Cordis types plus Dockflow's
  `definePlugin`. An upstream breaking change is then a
  one-package fix, not a 24-plugin fix. This is also the
  DRY win: the facade is where every convention lives once.
- Optional upstream pieces evaluated in the spike, not
  adopted blind: `@cordisjs/include` (YAML composition
  loader), `@cordisjs/hmr` (dev hot-reload of plugin tree),
  `@cordisjs/group`. Recommendation: core only in phase 1,
  own generated loader (manifest projection below makes it
  ~50 lines); adopt hmr for dev if the spike proves it under
  Rsbuild + Bun.

## Architecture

### Two contexts, one plugin

A plugin package has two entrypoints and one manifest:

```text
plugins/<name>/
  package.json        private, workspace:*, exports map
  manifest.ts         the ONLY declaration (see below)
  components/         client entry: apply(ctx) registers
                      panels/toolbar/context/keybindings/…
  functions/          server entry: apply(ctx) registers
                      procedures/services/jobs/…
  .dev/tests/
```

There are two Cordis contexts — client `ctx` in
`packages/client`, server `ctx` in `packages/server` — never
one context across the wire. The same manifest projects into
both. Client↔server cooperation goes through the generated
typed API service (tRPC procedures, auto-projected to MCP
and custom links with the same permissions), so a plugin's
components call its own and other plugins' functions through
one typed surface with zero hand-written client stubs.

Keychain stays the documented exception: client-only crypto,
its server entry is empty, the manifest says so, and the
boundary gate enforces it.

### Kernel services (lib owns, plugins consume)

Today's registries become Cordis services in `packages/lib`,
each exposing one contribution method that returns a
disposer, registered via `ctx.effect` so unload removes
exactly what a plugin added:

| Service | Replaces today | Contribution |
|---|---|---|
| `ctx.panels` | `packages/client/src/lib/layout/panel-registry.ts` (497 lines, hand-maintained) | panel id/title/icon/lazy component |
| `ctx.commands` | omnibar + editor-actions lists | command id/title/run/when |
| `ctx.toolbar` | `packages/client/src/lib/toolbar.ts` | titlebar actions, focus targets |
| `ctx.contextMenu` | `packages/client/src/lib/context-target.ts` | target-type action providers |
| `ctx.keybindings` | `packages/client/src/lib/keybindings.ts` | default bindings + when-clauses |
| `ctx.omnibar` | `packages/client/src/lib/omnibar.ts` | providers |
| `ctx.settings` | settings.yaml fragments by hand | namespaced schema fragment |
| `ctx.i18n` | en/cs/sk key files by hand | namespace bundle per pack fallback |
| `ctx.theme` | theme-var registry | namespaced theme vars |
| `ctx.api` | hand-assembled tRPC router tree | procedures (→ MCP + links) |
| `ctx.jobs` | ad-hoc timers/watchers | scheduled/background work |
| `ctx.storage` | direct db/fs access | scoped tables/blobs per plugin |
| `ctx.events` | context-bus | typed event map |
| `ctx.plugins` | — (new) | list/enable/disable/add/remove |

Core (`packages/client` + `packages/server` + `lib`) imports
no plugin. Composition is data: the generated plugin index
(below) plus persisted enable state. That is what "core
boots with any plugin absent" means mechanically, and a gate
proves it (smoke proof, below).

### The manifest is the single source (manifest projection)

One `manifest.ts` per plugin, typed by lib, declaring:
id, title key, icon, version, `inject` (required + optional
services with version ranges), permissions, panels,
commands, settings fragment, theme vars, i18n namespace,
procedures, contribution points offered/consumed, data
tables/blobs owned, resourcepack layer kinds consumed.

Everything else is **projected** from manifests by codegen
at build/dev-start, never hand-maintained:

- generated plugin index for client and server loaders
  (convention scan of `plugins/*/manifest.ts`; adding a
  plugin folder is the whole registration),
- panel registry, omnibar/command catalogue, MCP tool
  catalogue, custom-links registry,
- settings schema assembly, theme-var registry, i18n
  namespace map,
- `services.d.ts` declaration merging so `ctx.<service>`
  is typed for every plugin-provided service with zero
  per-plugin augmentation boilerplate,
- docs/inventory pages, bundle chunk map, test inventory,
  permission prompts.

Gate: a plugin folder with a valid manifest and no other
edits must appear in the app; a hand-edit to any generated
file fails verify. Boilerplate metric, tracked in the plan
retrospective: files touched outside the plugin folder to
add a plugin = 0; to add a feature inside a plugin = 0
(convention scan picks up new `functions/*.ts` procedure /
contribution exports and `components/*.tsx` panels named in
the manifest; one file per feature stays the rule).

`bun run plugin:new <name>` scaffolds folder + manifest +
pilot panel/procedure + test from the same template the
gate checks, so the easy path is the correct path.

### Typed services and cooperation

Plugins never import each other (boundary gate, no
baseline — carried over from the multipackage plan).
Cooperation has exactly three shapes, all typed:

1. **Services** — a plugin provides a capability as a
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
2. **Events** — typed event map (generated union of every
   manifest's declared events): `document:saved`,
   `git:branch-changed`, `workspace:opened`. `ctx.on`
   registrations are effects; unload unsubscribes.
3. **Contribution points** — a plugin offers an extension
   point as a service with a `contribute()` method; others
   fill it: document exporters, explorer file actions,
   search providers, diagram node kinds, agent tools,
   settings sections. This is how features compose across
   plugins without either knowing the other exists.

Versioning: service contracts carry a semver in the
manifest; `inject` ranges are checked at load; an
incompatible provider leaves consumers PENDING with a
visible reason in the plugins UI, never a crash.

### Lifecycle: disable / remove / add at runtime

States per plugin, per scope (install default, account
override): `installed → enabled ⇄ disabled → removed`,
plus transient `loading/unloading/failed` from the fiber.

- **Enable** is transactional: validate manifest + config
  schema (zod/Standard Schema) → resolve inject graph →
  apply server entry → apply client entry → health check
  (panel renders / procedure answers) → commit persisted
  state. Any failure disposes both fibers and reports;
  the app never sits half-enabled.
- **Disable** drains then disposes: dependents that require
  its services are listed first (cascade prompt: disable
  dependents too, or cancel); optional consumers degrade.
  Panels close to a tombstone (below), jobs stop, watchers
  and timers die with their effects. Data and settings are
  retained dormant.
- **Remove** = disable + delete code from the install.
  Data deletion is a separate explicit action with its own
  confirmation; removing code never deletes user data.
- **Add at runtime**: in-tree plugins are lazy chunks /
  dynamic imports already in the build, so enabling is
  instant with no reload. Installing a new plugin package
  at runtime (folder drop / registry fetch) loads its
  manifest, validates it against the manifest schema and
  shows its declared permissions, dynamic-
  imports client chunk and server entry, and runs the same
  transactional enable. Server entry loading is Bun dynamic
  import of the package exports; client is a fetched ESM
  chunk through the same loader the generated index uses.
- **Persisted references survive absence**: layouts,
  pinned panels, keybindings, settings, theme layers that
  name an absent plugin render a tombstone panel ("Document
  is disabled — Enable / Remove from layout"), keep their
  stored values untouched, and restore exactly on re-add.
  Preferences/Appearance UI hides absent plugins' sections; values stay.
- **Plugins UI**: one Preferences/Appearance-adjacent
  surface listing every plugin with state, version,
  services provided/required, dependents, permissions,
  and enable/disable/remove/add actions — itself projected
  from manifests, itself a plugin (`plugins/preferences`
  hosts it; core keeps a minimal fallback list so disabling
  preferences cannot strand the user).
- Dev: HMR reloads a changed plugin fiber in place
  (dispose + re-apply) without restarting client or server;
  state that must survive declares itself in `ctx.storage`
  or settings, not module globals.

### Permissions and trust

Manifest declares capabilities: `db:<tables>`, `fs:<scope>`,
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

### Runtime drop-in plugins in `.data/plugins/`

The drop-in contract is data in the repo, so a user
adds a plugin by copying a folder — no build, no registry:

```text
.data/plugins/
  manifest.schema.json   the manifest contract (JSON Schema)
  <id>/
    manifest.json        id (= folder name), title, version,
                         entry, inject[], permissions[]
    index.ts             entry module (name from manifest)
```

- **Discovery reads `manifest.json` only.** Listing available
  plugins never executes plugin code; the entry module loads on
  enable through the same transactional lifecycle as in-tree
  plugins. Folder presence is availability (D3); enable scope
  and load order resolve through the plugin scope state, and
  composition is the generated index (next PLAN row).
- **Entry shape** is the `definePlugin` object
  (`{ name, inject?, apply }`) as the default export, so
  drop-in code declares itself without importing the app; the
  loader passes it to `enablePlugin` from
  `@dockflow/lib/plugin`. `apply` registers contributions on
  `ctx` and returns a disposer / uses `ctx.effect` for
  everything that reverts on disable.
- **Permissions are declared, not gated by provenance:**
  `db:<tables>`, `fs:<scope>`, `net`, `shell`, `secrets`,
  `host` in the manifest, shown on enable and used to scope
  the server context. No marketplace, sandbox or signing gate
  (D2).
- `example-hello/` is the shipped, copyable example;
  `.dev/tests/unit/data-plugins.test.ts` validates every
  shipped manifest against the contract (id = folder, entry
  inside the folder and present, known permissions, unique
  ids) and the example's lifecycle shape.
- Loader wiring (scan `.data/plugins/` into the generated
  index, enable/disable from the plugins UI) rides the
  generated-index row;
  until then the folder, schema, example and gate are the
  contract the loader builds against.

### Data ownership

Each plugin owns its tables (namespaced, workspace-scoped,
RLS per DB contracts), blobs, and settings keys. Migrations
ship in the plugin package and run on enable (expand-only;
disable never migrates down). Core schema (accounts,
workspaces, layouts, settings store) stays in
`packages/server`. A removed plugin's tables remain,
labelled orphaned in the plugins UI, until explicit data
deletion.

## Migration (strangler, rides the multipackage steps)

Each step shippable as one direct-push batch to `dev`
(§ Landing in `.agents/AGENTS.md`), rollback = revert.

0. **Spike (gate for everything) — done 2026-12-29.**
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
1. **Facade + kernel services — facade done 2026-12-29.**
   `@dockflow/lib/plugin` (`packages/lib`, private workspace
   package) exports `definePlugin`, `enablePlugin`,
   `createPluginContext`, `PluginService`, `PluginState`
   and the plugin types; only `packages/lib` depends on
   `cordis` (gate: `.dev/tests/unit/workspace-packages.test.ts`).
   Kernel services wrapping today's registries in place and
   the generated plugin index over an empty `plugins/`
   remain: registries keep working, contributions then also
   flow through ctx.
2. **Pilot: `pdf`.** First real plugin end to end (panel +
   procedures + settings + i18n), disable/remove/add proven
   in the live client, tombstone proven, retrospective
   updates this plan. Then `keychain` (client-only proof).
3. **Cooperation proof:** `git` provides `ctx.git`,
   `explorer` consumes optionally; disabling git degrades
   explorer live. Contribution-point proof: one exporter
   contributed across plugins.
4. **Plugins one merge each** in multipackage touch order,
   heaviest last; each extraction converts its registry
   hand-entries to manifest + apply and deletes the
   hand-entries in the same change. Hand-registry line
   count reaches zero when the last plugin migrates; a
   nonzero count is a defect to fix, never a pinned baseline.
5. **Runtime install** (folder/registry) + plugins UI +
   permission prompts, once in-tree lifecycle is boring.
6. **Cleanup:** hand registries deleted, `@/` gone with
   multipackage step 7, boundary baseline zero.

## Gates (every step)

- **Absent-plugin smoke proof:** CI boots core with zero
  plugins and with each single plugin removed in turn
  (matrix over manifests): health green, shell renders,
  no console errors, tombstones where layouts referenced
  the absent plugin. This is the acceptance test for
  "actually removable", not a manual claim.
- Lifecycle tests: enable/disable/remove/add round-trip per
  pilot + cooperation pair; transactional rollback on a
  deliberately failing apply; dependent cascade.
- Boundary gate: no plugin→plugin imports, no core→plugin
  imports, plugins import `cordis` only via the facade.
- Manifest gate: every plugin folder has a valid manifest;
  generated files match projection; zero hand-registry
  entries for migrated plugins.
- Bundle size and latency measured and reported per step
  (no arbitrary budgets); disabled plugin code is not in
  the initial chunk (lazy per plugin, measured).
- MCP tool count + panel list identical before/after each
  extraction (projection, not hand lists, must reproduce
  them); settings/layout persisted keys frozen.

## Risks

- **Cordis rc API churn** → facade + exact pin + spike;
  worst case the facade re-implements the used subset
  (Context/inject/effect/fiber) behind the same surface.
- **Two-context drift** (client enabled, server failed) →
  transactional enable with rollback, state persisted only
  on commit, plugins UI shows fiber state honestly.
- **Service sprawl** recreating the monolith as ctx soup →
  services are contracts in lib with owners and versions;
  a service with one consumer and no contribution point is
  a smell the retrospective calls out.
- **Runtime code loading** → D2; `.data` drop-in from the start,
  permission-declared third-party plugins, server code
  capability-scoped.
- **Persisted-state breakage** → tombstones + frozen keys +
  absent-plugin smoke over saved layouts.

## Decisions recorded 2026-12-29

Review verdict: the architecture is sound and matches the
standing rules (everything configurable, manifest projection
as canonical source, fail-closed lifecycle, anyone-app).
The open risk is the rc dependency, which D1's spike
settles with numbers before any adoption. Nothing here
starts until the freeze lifts and the maintainer approves.

| # | Decision | Options | Recommendation | While deferred |
|---|---|---|---|---|
| D1 | Dependency | Adopt `cordis` core exact-pinned behind the facade after spike numbers / build own subset | **Adopt** | Spike and facade are TODO |
| D2 | Third-party plugins | In-tree only / runtime drop-in | **Runtime user-editable drop-in plugins in `.data` from the start; no marketplace, sandbox or signing gate** | Same decision as multipackage D4 |
| D3 | Enable scope | Install-level with per-account override / account-only / install-only | **Both; folder dictates availability, user enable/disable/reorder load order** | TODO |
| D4 | Composition config | Generated index + persisted state / YAML | **Generated index + persisted state** | TODO |
| D5 | Cadence | Ride multipackage extraction / separate passes | **Together: extract each app and make it a plugin in the same move** | TODO |

Sequencing with the other reviewed plans: multipackage
steps 0-2 (inventory, skeleton, `packages/lib`) and the
Cordis spike/facade are one programme — facade and kernel
services land inside `lib` as it forms, pilot `pdf` is
multipackage step 6's pilot. Deep links and host update
are independent of this programme and can ship before it;
their registries become manifest projections when plugins
land, with link paths and update channels unchanged.

## Acceptance criteria

- Core boots with zero plugins; absent-plugin smoke matrix
  green in CI.
- Any `plugins/*` package can be disabled, removed, and
  re-added at runtime from the plugins UI with no reload,
  no crash, tombstones in saved layouts, data/settings
  intact on return.
- New plugin = new folder only (gate-proven zero outside
  edits); new feature in a plugin = new file(s) in that
  plugin only.
- Plugins cooperate via typed services/events/contribution
  points; disabling a provider degrades optional consumers
  and cascades required ones, live.
- Hand-maintained registries deleted; manifest projection
  generates panel/command/MCP/settings/i18n/theme surfaces.
