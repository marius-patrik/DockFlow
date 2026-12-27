# Multipackage workspace — plan and decision prep

Status: **plan only, awaiting Patrik's decisions** (requested 2026-12-27
22:44). No migration has been implemented. This document is the
contract to approve, amend, or reject before any file moves.

## Recommendation in one paragraph

Convert the single package into a **Bun workspaces monorepo** (Bun is
already the package manager and runtime; no new package manager),
with **coarse packages** — 3 apps (`web`, `server`, `desktop`) and
roughly 10–14 libraries — not one package per panel or per domain
file. Internal packages are **source-first** (`exports` point at
TypeScript source; Rsbuild and Bun transpile them, no per-package
build step), versions are pinned once via **Bun catalogs**, and
internal references use `workspace:*`. Add **no task runner in phase
1**: `bun run --filter` plus the existing `verify` / heavy-gate /
merge-queue machinery covers it; spike **Turborepo vs moon** only
once packages exist and affected/cached runs measurably matter
(moon is the polyglot candidate because of Tauri/Rust; Turborepo is
the simple JS-only candidate). Migrate **strangler-style, leaf
packages first**, each step independently mergeable and reversible,
on the `dev` branch, never as one big-bang rename.

## Audit: where the repo stands (2026-12-27, main `facf7916`)

One private package (`dockflow`, `packageManager: bun@1.4.4`, no
`workspaces` field), 108 runtime + 19 dev dependencies in a single
manifest, one `tsconfig.json` (`@/*` → `src/*`, `types: ["bun"]` for
everything including browser code), one Rsbuild config with the same
`@` alias, root Biome/Knip configs.

| Area | Files | Lines (ts/tsx/css) | Notes |
| --- | ---: | ---: | --- |
| `src/components` | 1,246 | 541k | 743 files are vendored Hairline (500) + React Bits (243), lint-exempt |
| `src/lib` | 901 | 217k | shared engines + shell machinery; 214 loose files, rest domain folders (kicad 50, illustrator 45, blender 42, cad 35, document 29, …) |
| `src/server` | 593 | 112k | 269 loose files + domain folders (lsp, db-drivers, music, acp, …) |
| `src/panels` | 28 | 31k | one file per panel, lazy chunks |
| `src/i18n` | 3 | 18k | EN/CS/SK resources |
| `src/db` | 9 | 1k | Drizzle schema |
| `src/store`, `src/hooks` | 2 | 0.4k | Zustand store, one hook |
| `src/App.tsx`, `src/index.css` | 2 | 7.7k | shell root; 6,151-line CSS |
| `scripts` | 92 | 25k | verify, smoke tests, autonomy tooling |
| `tests` | 379 | 57k | unit + acceptance + visual |
| `profiles` | 49 | — | JSON theme layers (data, loaded by both sides) |
| `docs` | 284 | — | 222 plans, 33 ADRs, parity checklists |
| `src-tauri` | 58 | — | Rust scaffold, builds on Mac |

Import graph (static scan of `src`, 8,492 internal imports):
4,883 relative, 3,609 via `@/`. Cross-area edges that define the
real coupling:

- `components → lib` 1,299; `server → lib` 638 — `lib` is the shared
  core both sides depend on; it is not one thing (engines, shell,
  theme, keychain crypto, settings).
- `panels → components` 370, `panels → lib` 265 — panels are thin
  compositions over components + lib.
- `server → db` 101 — clean, one direction.
- Leaks to fix before any split: `lib → store` 10, `lib → components`
  5, `lib → profiles/*` + `settings.json` (data loaded by path),
  `lib → i18n` 3. `App.tsx → server` 1 is the type-only tRPC
  `AppRouter` import, which is legal and intended.
- Existing enforcement: `scripts/import-boundaries.ts` already
  zones client/server/db/lib and forbids runtime cross-imports,
  with a shrink-only baseline. A package split makes these
  boundaries physical (manifest + exports map) instead of
  script-checked.

Pain the split actually addresses:

1. **Dependency ownership.** One manifest mixes browser-only
   (Monaco, three, dockview, xterm), server-only (pg, sharp,
   octokit, dugite, mysql2, embedded-postgres) and shared (zod,
   drizzle-orm) deps. Nothing stops a server dep being imported
   client-side except the boundary script; Knip needs a 35-entry
   ignore list partly because of this.
2. **Typecheck cost.** Full `tsc` OOMs under parallel agent load
   and is routinely skipped; per-package typecheck is the
   affected-only unit that makes strict-plus slices cheap.
3. **Agent contention.** Every slice edits the same `package.json`,
   `tsconfig`, i18n and whats-new files; package manifests localise
   dependency edits to the owning package.
4. **Final architecture.** Engines (kicad/blender/cad/document/…)
   are already pure-ish libraries with server procedures and panel
   UIs around them; packages make that the explicit shape and keep
   a future publish/extract option open without committing to it.

What it does **not** fix by itself: god-files (`layout.ts` 2,784
lines, `index.css` 6,151), merge conflicts in whats-new/changelog/
TODO/i18n, or bundle size. Those stay separate tracks.

## Target layout

```text
package.json            private root: workspaces + catalog + root scripts only
bun.lock                one lockfile
bunfig.toml             linker + install policy (see decisions)
apps/
  web/                  @dockflow/web — Rsbuild app: App, panels, app
                        components, store, index.css, public/, rsbuild config
  server/               @dockflow/server — Bun API: tRPC router, MCP
                        projection, auth, host access, all procedures
  desktop/              @dockflow/desktop — Tauri (src-tauri moves here last)
packages/
  contracts/            @dockflow/contracts — zod schemas + shared types
                        both sides import (procedure inputs/outputs,
                        document-types, settings schema types)
  db/                   @dockflow/db — Drizzle schema + migrations config
                        (server-only; web must not depend on it)
  shell/                @dockflow/shell — layout/window-manager, toolbar,
                        context menu, keybindings, theme/settings engine
  ui/                   @dockflow/ui — shadcn primitives + shared
                        components + design tokens/CSS
  vendor-ui/            @dockflow/vendor-ui — Hairline + React Bits,
                        lint/format-exempt exactly as today
  i18n/                 @dockflow/i18n — EN/CS/SK resources + setup
  profiles/             @dockflow/profiles — built-in profile JSON layers
                        + settings.json schema data
  keychain/             @dockflow/keychain — client-only vault crypto
                        (zero-knowledge boundary becomes a manifest fact:
                        server cannot depend on it)
  engines/
    document/  sheet/  slide/  image/  vector/
    blender/   cad/    kicad/  music/  video/  github/
                        @dockflow/engine-* — pure domain engines from
                        src/lib/<domain> (+ their unit tests)
  tooling/              @dockflow/tooling — scripts/ (verify, smoke,
                        merge-queue, dispatch, ratchets) as a package
                        with bin entries; root scripts delegate
docs/  ops/  tests/acceptance/   stay at root (not packages)
```

Deliberate choices inside that shape:

- **Panels stay in `apps/web`** initially. They compose components +
  shell + engines; splitting 28 panels into packages buys nothing
  until an engine+panel pair is extracted as a product. Panel
  lazy-chunking is a bundler concern, already handled.
- **Engines are the only fine-grained split**, because they already
  have folder boundaries, unit tests, smoke scripts and parity
  checklists. Start with one pilot engine; add the rest only as
  they are touched (see migration order).
- **`src/lib` loose files (214)** sort into `shell`, `contracts`,
  the owning engine, or `apps/web`/`apps/server` during their
  package's step — no `@dockflow/lib` dumping-ground package, or
  the split is cosmetic.
- **Server domain folders** (`src/server/music`, `…/lsp`, …) stay in
  `apps/server`; procedures are the API surface, and the auto-MCP
  projection walks the one router. Engine logic they call moves to
  `packages/engines/*`; transport/auth/host-gating stays server.
- **Naming:** `@dockflow/*` scope, all `private: true`, version
  `0.0.0` with `workspace:*` references. Publishing is a later,
  separate decision (Changesets only if that day comes).

Dependency direction (enforced by manifests + the boundary script
extended to package names):

```text
contracts  <- db, engines/*, shell, ui, i18n, keychain
contracts + db + engines/*            <- server
contracts + shell + ui + vendor-ui
  + i18n + profiles + keychain
  + engines/* (types/pure helpers)    <- web
web (built frontend)                  <- desktop
tooling depends on nothing internal at runtime; it inspects the repo.
server never depends on web/ui/shell/keychain; web never on db or
server runtime code (type-only AppRouter import is the one
sanctioned edge, or it moves behind contracts — decision D4).
```

## Package mechanics (the contract every package follows)

- `package.json`: `name`, `private`, `type: "module"`, `exports`
  map pointing at source (`"./src/index.ts"`, plus explicit
  subpaths where deep imports are real API). No `main` to a build
  output in phase 1.
- Source-first consequences: Rsbuild/Bun transpile workspace TS
  directly (both already do), HMR crosses package boundaries,
  no build ordering, no stale `dist`. Cost: consumers typecheck
  the source they import, so per-package `tsc` still walks into
  dependencies' types — acceptable until declaration emit is
  evaluated (decision D5).
- One `tsconfig.base.json` at root (strict flags, `verbatimModuleSyntax`);
  each package extends it with its own `lib`/`types` (web: DOM, no
  bun types; server/db/tooling: bun/node, no DOM — this alone
  catches a class of client/server leaks the single config cannot)
  and a `typecheck` script. `@/*` alias is deleted package by
  package as imports become `@dockflow/*` or relative-within-package.
- Root `package.json` holds `workspaces.packages`
  (`apps/*`, `packages/*`, `packages/engines/*`), the **catalog**
  (single version source for react, zod, trpc, drizzle, tiptap,
  three, … — every dep used by 2+ packages), `trustedDependencies`
  (native install scripts: parcel watcher, dugite,
  embedded-postgres, sharp), and root scripts delegating to
  packages. Packages reference shared versions as `catalog:`.
- Biome stays one root config; vendor exemptions move to
  `packages/vendor-ui/**` paths. Knip gains workspace entries per
  package; its ignore list should shrink as deps get owners.
- Tests colocate: engine unit tests move with the engine
  (`packages/engines/kicad/tests/`), app tests stay with apps,
  acceptance/visual stay root. Smoke scripts move to tooling but
  keep their names/CLI so verify and habits don't change.

## Tooling choices, with trade-offs

### Package manager / workspace implementation

| Option | For | Against |
| --- | --- | --- |
| **Bun workspaces (recommended)** | Already the PM + runtime (`bun@1.4.4` pinned); catalogs, `workspace:*`, `--filter` script runs in dependency order; one lockfile; zero new tool to learn/secure | Younger than pnpm; hoisted linker by default can mask undeclared deps (mitigated by isolated linker, D2); catalog has no `catalogMode`-style enforcement that new deps use it |
| pnpm workspaces | Strictest isolation, mature catalogs + `catalogMode`, best-in-class monorepo hygiene | Replaces the PM while Bun stays runtime: second lockfile/toolchain, install-script approval model differs (`onlyBuiltDependencies`), every doc/script/CI/ops path that says `bun install` changes; buys strictness Bun's isolated linker mostly matches |
| npm / Yarn | Familiar | No catalogs (npm), or Plug'n'Play friction with native deps + Rsbuild (Yarn); no advantage over Bun here |

### Task runner / caching (phase 2, not day one)

| Option | For | Against |
| --- | --- | --- |
| **None initially (recommended)** | `bun run --filter` + existing verify/heavy-gate/merge-queue already orchestrate; no config to keep truthful while packages are still moving | No affected detection or task cache; full verify stays full |
| Turborepo | Simplest model (package.json scripts + `turbo.json`), package-level `--affected`, local/remote cache, huge adoption | JS/TS only — Tauri/Rust and Python CAD ops are second-class; remote cache means Vercel or self-hosting a cache server (public repo: cache poisoning/secret hygiene to design) |
| moon | Polyglot by design (Rust/Tauri, Python), task inheritance (define lint/test once), project constraints for boundaries, `moon ci` affected+sharding | Smallest ecosystem of the three; its own workspace/project config duplicates package.json facts; toolchain management overlaps Bun pinning |
| Nx | Finest affected analysis, boundary lint rules, generators | Heaviest platform; plugin/inference model fights the existing custom verify/autonomy machinery; Nx Cloud gravity |

Recommendation: decide after phase 1 packages exist, by spiking
Turborepo and moon against the real graph (affected typecheck+test
on a one-engine change) and measuring. Leaning moon if Tauri build
tasks join the graph, Turborepo if it stays JS-only.

### Supporting tools

- **Boundary enforcement:** extend `scripts/import-boundaries.ts`
  to package names (already owned, shrink-only baseline) rather
  than adopting dependency-cruiser/Nx boundaries. Revisit only if
  it can't express a rule.
- **Version consistency:** Bun catalogs; no syncpack/sherif unless
  drift actually appears.
- **Release/versioning:** none while private. Changesets is the
  pick if packages ever publish; Lerna is not needed.
- **TypeScript project references:** not in phase 1 (source-first
  exports + per-package noEmit typecheck). Composite/declaration
  emit is the phase-2 lever if typecheck time still hurts after
  the split (D5).

## Migration plan (strangler, each step shippable)

Ground rules for every step: branch off `dev`, one package per
merge, `git mv` to preserve history, import codemod in the same
commit as the move, dependency assignment derived from an import
scan of the moved files (not by hand-waving), then the full gate
for that step — package typecheck, unit tests, Biome, Knip,
boundary script, bundle budget, health + headless root check,
hard-reload note. A step that can't go green doesn't merge; the
previous state is always a working app.

0. **Prep (no moves).** Fix the known leaks (`lib → store/components/
   i18n` edges get proper homes), record baselines (bundle sizes,
   full typecheck time/memory, verify duration), extend
   import-boundaries to understand `@dockflow/*` names, write the
   import-codemod + dep-assignment scripts in tooling. Decide
   D1–D3 below. Land on `dev`.
1. **Workspace skeleton.** Root `workspaces` + catalog with the
   current single package still in place as `apps/web`+`server`
   unmoved — i.e. prove `bun install`, CI, systemd units,
   ensure-stack, tunnel and worktree flow survive workspaces
   before anything moves. Worktree note: today's symlink of root
   `node_modules` into worktrees must be revalidated (workspace
   links are symlinks inside `node_modules`; a symlinked root may
   resolve packages back to the main checkout — spike this first,
   fallback is per-worktree `bun install` from cache).
2. **Leaf data/config packages.** `profiles` (+ `settings.json`),
   `i18n`, `vendor-ui`. Mostly data/vendor; proves exports maps,
   CSS/`@source` paths, profile loading by package name instead of
   relative path, Biome/Knip path updates. Low risk, high signal.
3. **`db` + `contracts`.** Schema and shared zod/types out;
   server and web import them by name; drizzle config points at
   `packages/db`. This is where the web/server dependency
   manifests first become honest (pg/drizzle-kit leave web's tree).
4. **Pilot engine.** One self-contained engine end-to-end —
   recommend **kicad** (50 lib files, own smoke + unit tests,
   clear server procedures + panel) or music. Proves engine
   package shape, test colocation, procedure imports, panel
   imports, affected typecheck. Retrospective before continuing.
5. **Remaining engines**, one merge each, in touch order (the
   parity slice that next touches an engine extracts it first —
   migration rides feature work instead of freezing it).
6. **`ui` + `keychain`.** shadcn primitives and shared components;
   keychain crypto with its client-only manifest. CSS order and
   Tailwind `@source` are the risk here; screenshot-diff the shell.
7. **`shell`.** Layout/window-manager/toolbar/context/keybindings/
   theme/settings — the most coupled extraction, done after its
   dependencies (contracts, ui, i18n, profiles) are already
   packages. `layout.ts` god-file split is a prerequisite or
   rides along, not an afterthought.
8. **`apps/web` + `apps/server` formalised.** What remains in
   `src/` becomes the two apps; `@/` alias deleted; Rsbuild config
   moves into `apps/web`; server entry/systemd/ops paths updated;
   MCP registry and tRPC router verified unchanged (tool count
   before = after).
9. **`tooling` + `desktop`.** Scripts become a package with bins;
   `src-tauri` moves to `apps/desktop` last (Mac build verify).
   Root is then: manifests, catalog, docs, ops, acceptance tests.
10. **Phase 2 (separate approval).** Task-runner spike
    (Turborepo vs moon), declaration emit/project references if
    typecheck still hurts, remote cache design if CI time demands.

Rough sizing in agent slices (not calendar): prep 2–3, skeleton 1,
leaves 3, db+contracts 2, pilot engine 2, each further engine 1,
ui+keychain 2–3, shell 3–5, apps formalisation 2, tooling+desktop
2. Total ≈ 20–28 merges spread over normal work; no feature freeze
except short windows for steps 1 and 8.

## Risks and mitigations

- **Duplicate singletons** (React, zustand, i18next) if the linker
  gives two copies to different packages → broken hooks/context.
  Mitigation: catalog pins + isolated-linker spike + a verify check
  that resolves react/zustand/i18next to one path per app.
- **Worktree flow breaks** (symlinked `node_modules`, slot
  allocator, merge-queue assumptions). Mitigation: step-1 spike
  before moves; per-worktree install fallback measured for time.
- **Path-relative runtime lookups** (profiles, settings.json,
  toolsBin pandoc/typst, scramjet public assets, data/ mirrors)
  silently miss after moves — the same failure class as the
  systemd HOME gotcha. Mitigation: resolve via package exports /
  `import.meta.resolve`, grep gate for `../` escapes from packages,
  health + headless + one document conversion in every step's gate.
- **CSS/Tailwind drift**: `@source` lines, index.css import order,
  vendor exemptions. Mitigation: visual-regression baseline +
  shell screenshot diff in steps 2, 6, 7.
- **Bundle regressions**: package boundaries can defeat
  tree-shaking (barrel `index.ts` re-exporting everything).
  Mitigation: exports maps with subpaths, no mega-barrels,
  perf-budget gate unchanged (JS ≤2.6MB/700kB gzip, CSS ≤550/80kB).
- **Native deps** (sharp, parcel watcher, dugite, embedded-postgres)
  under workspace install + trustedDependencies. Mitigation: they
  land in server/tooling manifests in step 3/9; install-from-clean
  check in CI for each step that touches them.
- **Agent contention during migration**: parity slices keep landing
  in old paths. Mitigation: extraction rides touch order (step 5),
  codemod is rerunnable, merge-queue serialises; steps 1 and 8 get
  short announced windows on `dev`.
- **Lockfile churn / catalog drift**: one lockfile, catalog for
  shared deps, Renovate config updated to workspace paths.
- **Public repo hygiene**: packages stay `private`, secret-scan
  gate unchanged, no remote cache without a poisoning review.

## Decisions for Patrik

- **D1 — Shape:** coarse apps+engines as above (recommended), or
  finer (panel packages, per-domain server packages)? Finer costs
  more manifests/exports upkeep for little enforcement gain.
- **D2 — Linker:** Bun isolated linker (pnpm-style strictness,
  recommended to spike in step 1) vs default hoisted (fewer
  surprises, weaker undeclared-dep detection)?
- **D3 — Task runner:** none in phase 1 (recommended), then spike
  Turborepo vs moon; or adopt one up front? Also: is remote
  caching wanted at all on a public repo?
- **D4 — tRPC contract edge:** keep web's type-only import of
  `@dockflow/server`'s `AppRouter` (simple, type-only), or move
  the router type behind `contracts` (cleaner DAG, more type
  plumbing)?
- **D5 — Source vs built packages:** source-first (recommended
  phase 1) vs declaration emit + project references from the
  start (faster downstream typecheck, build ordering + stale-dist
  risk)?
- **D6 — Desktop:** move `src-tauri` to `apps/desktop` in this
  programme (recommended, last step) or leave at root?
- **D7 — Cadence:** strangler riding feature work on `dev`
  (recommended) vs a dedicated migration push with a short parity
  freeze? And confirm `dev` is the integration branch for this
  (per the 22:43 branch instruction) with `main` receiving
  promotions only.
- **D8 — Publishing intent:** private forever (assumed), or design
  engine packages to be publishable later (affects exports maps,
  licence headers, Changesets)?

## Acceptance criteria for the programme

- `bun install` from clean checkout; dev stack (5173/3001),
  health, headless root, e2e flow green; Mac live client loads.
- Per-package typecheck runs affected-only and full-tree typecheck
  no longer OOMs under normal parallel load (measured, reported).
- Boundary script enforces the package DAG with zero baseline
  entries for client/server/db/keychain edges.
- Bundle budgets and latency gates unchanged or better; MCP tool
  count identical before/after step 8.
- No `@/` imports remain; every dependency has exactly one owning
  package (shared ones via catalog); Knip ignore list shrinks.
- Docs same-change: AGENTS.md architecture, architecture.md,
  PRD, TODO, ops/systemd paths, CI — each step updates its own.
