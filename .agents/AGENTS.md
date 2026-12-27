# AGENTS.md — Dockflow

Self-maintaining: **every agent that changes this repo updates this file in the
same change** when it adds a panel/feature, changes architecture/conventions,
discovers a gotcha, or fixes a bug class worth not repeating. Keep it short and
accurate; delete stale lines instead of appending contradictions. Date entries
that may age. Do not record secrets, tokens, or personal data here.

## What this is

Dockflow: desktop-style web app (Tauri for desktop build, never Electron).
Owner: Patrik. Dev runs on Muse's VM; live client on Patrik's Mac at
`http://127.0.0.1:5173` (reverse SSH tunnel) and tailnet-only
`https://mac.taildbbf82.ts.net:8443` (Tailscale Serve). No public exposure,
every commit pushed straight to GitHub (Patrik 2026-12-27).

## Stack

Bun, React 19, TypeScript, Rsbuild, Tauri (scaffold; builds on Mac, no Rust
on VM), Dockview, i18next (EN/CS/SK), Zustand, PostgreSQL (plain, never
Supabase; embedded cluster, data `.postgres-data/`) + Drizzle, tRPC +
TanStack Query, Better Auth, Tailwind 4 + shadcn Base UI Nova, Biome,
Monaco, xterm.js (Bun PTY), Motion, Lucide Animated, Simple Icons, TanStack
Virtual/Table, React Flow + Dagre, simple-git + dugite, Octokit,
@vscode/ripgrep, @parcel/watcher, react-diff-view, mermaid, mysql2,
react-colorful, @dnd-kit, Vercel AI SDK + LiteLLM, ACP SDK, Scramjet,
Tiptap + Typst + pandoc, @noble/ciphers+hashes + otpauth + cbor-x.
Hairline UI `src/components/hairline/` (319/343), React Bits
`src/components/react-bits/` (242); vendor dirs lint-exempt. Binaries in
`~/workspace/tools/` (typst, pandoc, headless Chrome for tests).

## Rules from Patrik (binding)

- **This codebase is entirely Percy's** (Patrik 2026-12-27): do anything to
  make it better; never be scared to delete or rewrite anything. No legacy
  preservation for its own sake — if a rewrite is cleaner, rewrite.
- **Ultracustomizable is the goal** (Patrik 2026-12-27): customisation depth
  (theme vars, shell layout, keybindings, highlight/tab styles, placements)
  is a feature, not over-engineering. Never cut customisation for simplicity;
  make it consistent and discoverable instead.
- **No profile special cases** (Patrik 2026-12-27, hard rule): everything
  goes through the customisation system; no profile gets special-case
  components or `if (profile === …)` branches. If a profile look (e.g.
  VS Code exact match, `docs/plans/vscode-profile.md`) needs something,
  add a general customisation option usable by all profiles.
- **Plan first, proper contracts** (Patrik 2026-12-27): before building a
  feature/system, write the plan + contracts (types, APIs, JSON schemas,
  hook interfaces, persistence, migration) in `docs/plans/` or ADR; build
  against the contract; update contract when reality changes.
- **Docs positive-only and always current** (Patrik 2026-12-27): contracts,
  rules and docs state what the system does/is (positive statements), kept
  up to date in the same change; stale/negative framing gets rewritten,
  not appended to. Verify script enforces freshness.
- **`.agents/TODO.md` is the canonical todo list, symlinked at root as `PLAN.md`** (Patrik 2026-12-27 21:46; table 22:07–22:09; moved 22:54):
  ONE table, columns # | Item | Section | Priority | Active | Branch | Related artefacts | Status/counts. Sections Urgent/Priority/Active/Backlog/Integration/Decisions/Infra/Done (emojis in Section values), Priority P0/P1/P2/P3/— shared, stable globally-unique numbers (moves keep number, never reused). Backlog order: Styling, Repository, God-files, Autonomy, Strict-plus, then rest. Every completion/merge/request/decision updates it same-change; todo answers read from it complete, no sample.
- **Entire app API as MCP** (Patrik 2026-12-27): AI features work by
  exposing the whole app API (tRPC procedures + panel actions) as an MCP
  server; agents get exactly human-level control through the same API,
  permissions and confirmation gates. No bespoke per-feature AI plumbing.
- **Final architecture first** (Patrik 2026-12-27): build the end-state
  architecture immediately (e.g. WebGPU renderer), never a throwaway
  interim that will be replaced.
- **Commit per atomic change** (Patrik 2026-12-27): every completed atomic
  change gets its own commit immediately; working tree stays clean between
  changes; commit messages state the change plainly.
- **Production commercial grade** (Patrik 2026-12-27): Dockflow targets
  Anthropic/OpenAI-grade production quality in UX, polish, reliability,
  onboarding, error/empty/loading states, microcopy and accessibility.
  `docs/UX-IMPROVEMENTS.md` is the exhaustive prioritised checklist.
- **Consistent, polished, unified, powerful** (Patrik 2026-12-27): every
  surface follows the same systems (hooks, spacing token, highlight style,
  context targets, omnibar contributions); polish is a requirement, not a
  phase; unify duplicated implementations; prefer the powerful general
  mechanism over one-off features.

- **Dependency choices: discuss first.** Before adding features, propose
  dependencies with trade-offs and ask. Never pick libraries unilaterally.
  Inherent deps of an explicit "add all" install are OK; flag them.
- Panels/apps are content-focused: **no secondary headers/toolbars inside
  panels**. Tools live in the titlebar via hook/contribution systems:
  toolbar registry (`src/lib/toolbar.ts`), context-menu contributions,
  keybinding registry (`src/lib/keybindings.ts`, rebindable, when-clauses over context keys, VS Code-format keybindings.json editor `src/lib/keybindings-json/`), custom tooltips
  (`src/components/Tip.tsx`, never native `title=`), omnibar contributions
  (`useOmnibarContribution`).
- **One global toolbar for every tab** (Patrik 2026-12-27, ADR-0026,
  contract `docs/plans/global-toolbar.md`): `GlobalToolbar`, shell element
  `toolbar-actions`, movable in edit mode, overflow menu,
  `general.toolbarLabels`; when it is not visible every panel renders its
  own (`PanelToolbar`, `general.panelToolbar` auto|always|never).
  Contents: focused-target actions first (`useToolbarFocus` in
  `src/lib/toolbar-focus.ts`, one target, most recent identity wins,
  hidden while its panel is inactive, focused ids win dedupe), then the
  active panel's `actions`; status readouts are `status` contributions.
  Sidebars/composers/find bars/pagination/canvas palettes+inspectors are
  content and stay in-panel.
- **Context menu is target-aware** (`src/lib/context-target.ts`): elements
  declare `{...ctxAttrs('file', { path, name, label })}`; the owning
  component registers `useContextActions(['file'], target => …)` (null
  declines). Target actions top-level, panel contributions from the
  target's panel, secondary groups in submenus; built-in resolution
  tab/link/image/db-cell/terminal/editor/input/diagram/chrome/empty. No
  per-component `ContextMenu` wrappers for app targets. Right-clicking a
  non-active tab acts on that tab (by-id ops in `src/lib/layout.ts`).
- **Context menu fully customizable** (`src/lib/context-menu-config.ts`,
  Settings → Context menu): `general.contextMenu` JSON layer (profile
  `context-menu.json`, stackable) filters/renames/reorders/regroups hook
  actions per target type (`*` = everywhere; group = submenu, `primary`
  = top-level) and adds custom actions (command/panel/file/url/
  shell-in-terminal, `{path}`/`{name}`/`{label}`/`{href}`/`{src}`
  templates). Hook contributions remain the source; customization only
  transforms them. Built-in sections are ToolbarAction lists, stable ids
  (`clipboard.*`, `window.*`, `layout.*`, `view.*`, `app.*`, `tab.*`).
- Apps may have their own sidebars, consistent with the main sidebar.
- Everything persists localStorage + Postgres per account ("data everywhere").
- Save via File menu / Cmd+S. One account control only (sidebar footer).
- No pop-out windows (removed; saved popouts restore as floating).
- Unified chrome: sidebar/titlebar/statusbar one shell surface, no borders
  between them, main area rounded inset card, **one uniform gap on all sides**
  (titlebar, statusbar, sidebar, secondary panel, window edges).
- Shell spacing single-source: `--shell-spacing` (= `--main-gap`, snapped
  even px) governs card gaps, bar padding/element margins/sibling gaps,
  sidebar content margin, tab strip inset/gap, omnibar internals;
  `--tab-spacing` = 1.5x is the one documented multiple. One owner per
  container AND per junction (Patrik 2026-12-27): card gap OR chrome
  padding, never both — chrome padding lives on the window side only,
  bar height = element height (`--chrome-element-height`, 24px floor)
  + 1x spacing, elements flush to the card-facing edge; icon pitch
  everywhere = button + 1x. Density scales element heights, never the
  spacing token. Ownership table: index.css "Shell spacing" block; live
  geometry probe (`src/lib/geometry-probe/`) measures junctions vs token.
- Tab style = shape only; highlight style = active indication, consistent
  across the whole UI (enum setting); preview-tab label = `--tab-preview-*` vars.
- Tab pill spacing: equal gaps edge→icon→text→close→edge; solid button
  variables, no alpha tints; radius = button radius, not fully rounded.
- Animated icons everywhere an equivalent exists (`AnimatedIcon.tsx`);
  `appearance.animateIcons` toggle; respect reduced motion.
- Motion/focus contract (`docs/plans/motion-and-focus.md`): durations/
  easings from `--motion-*` tokens only; `appearance.motion`
  (system/full/reduced/off, theme-managed) stamps `html[data-motion]`;
  reduced/off + OS query collapse durations app-wide and gate JS motion
  via `src/lib/motion-preference.ts`; one 2px `var(--ring)` keyboard ring
  everywhere; colour/opacity/transform transitions only, panel switches
  instant.
- react-colorful picker everywhere colours are edited; no native colour inputs.
- Secrets in `.env`, never chat. `.env` files are 403 via file APIs
  (except `.env.example`).
- Files/Source Control tab and sidebar views share unified components.
- **Everything through the server, client frontend only** (Patrik
  2026-12-27, entire app): formula calc, file parsing/conversion/export,
  search, git, DB, AI, browser proxy, rendering heavy work on the server;
  client renders UI, sends edits, receives results/diffs. Exceptions by
  design: keychain vault crypto (client-side, zero-knowledge) and UI state.
- Parity: Sheet/Slide/Document (Office), KiCad PCB (531 items,
  `docs/parity/kicad.md`, contract `docs/plans/kicad-editor.md`, stack
  Clipper2/custom router/ngspice/three.js/OCCT, `kicad.*` auto-MCP,
  `scripts/kicad-smoke.ts`), Blender 3D (715, `docs/parity/blender.md`,
  `docs/plans/blender-editor.md`, server-side `src/lib/blender/`) and
  Fusion 360 CAD (720, `docs/parity/fusion360.md`,
  `docs/plans/fusion360-editor.md`, OCCT worker) — parity means every
  checklist box checked + verified; slice inventories live in the parity
  docs and changelog, not here.
- **Code quality (Patrik 2026-12-27, binding):** DRY; self-explanatory
  names (no vague `handle/process/do/getData/utils`); **one function per
  file, file named same as the function** (kebab-case); **no generic
  `utils`/`helpers`/`misc`/`common` files**; delete dead code. Exceptions:
  React component files, type-only files, constants/registries/schemas,
  barrel re-exports during migration, vendor/generated code. Existing
  multi-function files split incrementally per `docs/CODE-QUALITY.md` —
  never grow them.
- **Lint/format/typecheck are gates, not suggestions:** Biome (format +
  lint, tightened rules in `biome.json`) and `tsc --noEmit` run in
  `bun run verify`; a change is not done until format, lint, typecheck and
  build pass. Warnings introduced by your change are yours to fix.

## Database design (binding, research 2026-12-27; contract `docs/plans/database-design.md`)

- **One shared Postgres schema; tenant = workspace** (personal workspace per user + shared, one code path).
  Every tenant-owned row carries `workspace_id` NOT NULL, composite FKs `(workspace_id, id)`, per-tenant
  uniques, leading `(workspace_id, …)` indexes. App authorization primary; RLS defense-in-depth (`FORCE`,
  fail-closed per-transaction `SET LOCAL app.workspace_id` via one `withWorkspace` helper, non-owner
  `NOBYPASSRLS` app role, separate migrator role); cross-tenant RLS tests in CI; per-workspace export/erasure
  are tested jobs.
- **Desktop objects share one `nodes` identity table** (workspace, parent adjacency list, kind, name, owner,
  version, trash) + 1:1 subtype tables; shares/comments/versions/search FK to `nodes.id`. Polymorphic `(type,
  id)` references stay out (exclusive-arc CHECK only for few-kind subjects like shares). `nodes` stays narrow,
  no JSONB blobs on it.
- **Normalized columns** for filtered/joined/sorted/constrained fields; **`jsonb`** (never `json`) for sparse
  evolving app payloads (settings, layouts, editor/timeline state) with `schema_version`, Zod validation, size
  cap, hot keys promoted/generated + indexed. Integration test queries inside JSONB (Drizzle 0.45 + Bun.sql
  double-encode risk).
- **CRUD current state by default**; append-only logs only where history is the product (CRDT doc updates =
  snapshot + update log + compaction, chat, audit, outbox, named versions). Projections (search chunks,
  plaintext, sheet cells, unread counts) rebuild from source of truth. Presence is ephemeral, never persisted.
  Sheets store sparse cells by stable row/col keys; chat orders by per-conversation `seq` + read cursor on the
  participant row; git stays bare repos/packs, PG holds refs/metadata/permissions.
- **IDs/time/constraints:** UUIDv7 for user-visible/client-created entities, `bigint GENERATED ALWAYS AS
  IDENTITY` for internal append-only tables, sequential ids out of URLs; `timestamptz` for every instant
  (`withTimezone: true`, `updated_at` by trigger), optimistic `version` on editable rows; NOT
  NULL/CHECK/UNIQUE/EXCLUDE carry correctness, FK `ON DELETE` per relationship, index every FK, kind/status =
  `text` + CHECK, money integer minor units/`numeric`, `text` over `varchar(n)`, snake_case plural tables,
  schema files per domain in `src/db/`; SQLSTATE + constraint name map to API errors; idempotency keys on
  API/MCP mutations; cursor pagination, never OFFSET history.
- **Bytes in object storage** (content-addressed `blobs`, presigned URLs, derivatives as blobs via idempotent
  jobs), metadata in Postgres; `bytea` only for small CRDT snapshots. Soft delete only where trash/restore is a
  feature (`nodes`, partial unique/indexes `WHERE deleted_at IS NULL`, purge job); sessions/tokens/jobs/outbox
  hard-delete. Audit (same transaction, redacted) and user version history are separate; restore creates a new
  version.
- **Migrations:** Drizzle `generate` → review SQL → `migrate`; `push` local-dev only; expand–contract for
  breaking changes, `lock_timeout`, `CREATE INDEX CONCURRENTLY` as its own step, `NOT VALID` + validate, custom
  SQL for RLS/triggers/extensions, migrator advisory lock, backward-compatible with the previous release, tested
  from empty + previous snapshot; applied migrations never edited/reordered.
- **Realtime/scale/ops:** transactional outbox + `LISTEN/NOTIFY` wake-up poke (ids only, dedicated listener
  connection), consumers dedupe; search in Postgres first (`search_chunks` FTS + pgvector RRF, `pg_trgm`
  filenames, permission-filtered in-query); scale in measured order — indexes/queries → pooling (small pools,
  PgBouncer transaction mode, timeouts set) → cache/read replicas → partition huge append tables → shard by
  workspace last; PITR backups + scheduled restore drills, `pg_stat_statements` from day one, integration tests
  on real Postgres; API/MCP tokens hashed, scoped, workspace-bound, expiring, audited.
- Existing per-user JSONB tables migrate toward this when touched or in a planned expand–contract slice
  (contract § Current state); new tables follow it immediately.

## Performance (Patrik 2026-12-27: lag/input latency first, load second)

Budgets (dev live client, the one Patrik uses): typing/omnibar/tab switch
< 50 ms to paint; panel open instant from idle-prefetched chunk (< 100 ms,
skeleton immediately otherwise); shell interactive < 2 s; initial JS ≤ 2.6 MB raw / 700 kB gzip, CSS ≤ 550 kB raw / 80 kB gzip
(single source `scripts/perf-budget.ts`; AGENTS/PRD/verify all point
there). `bun run verify` enforces bundle budgets + headless latency
medians (`scripts/latency-check.ts`, 4x regression gate).

- **Interaction latency beats load time.** Never re-render the shell on a
  keystroke: subscriptions are per-key/per-slice (`useSetting` snapshots
  the value, Zustand selectors select primitives), memoize list rows
  (chat messages), debounce server search, keep typing state local.
- **No heavy imports in the shell.** Panels, dialogs and palette are
  `lazy()` + idle-prefetched (`prefetchPanelsOnIdle` in `src/lib/layout.ts`);
  Monaco/mermaid/pdf/tiptap/xyflow/xterm/scramjet only in panel chunks,
  their CSS imported by the panel, never index.css.
- **Barrel imports are guilty until proven tree-shaken.** `simple-icons`
  pulled all 3,478 icons (~12 MB dev) — use `src/lib/brand-icons.ts`
  subset. `lucide-animated` is a 1.4 MB barrel without `sideEffects:false`
  (rspack rule in rsbuild.config.ts marks it). Check any new icon/component
  library the same way before adopting.
- **Tailwind scans vendor dirs by default** — hairline/react-bits are
  `@source not` in index.css with explicit `@source` lines for used
  hairline components; add a line when adopting another.
- Query defaults: staleTime 30 s, no refetch-on-focus; live surfaces opt
  in explicitly. Server does processing (rule above); client echoes
  optimistically and reconciles diffs.
- Dev: Rsbuild `lazyCompilation` + `buildCache` (config change needs dev
  restart). Measure headlessly (`~/workspace/tools/pwtest/perf.mjs`)
  before/after; report numbers, not vibes.

## Architecture notes

Moved to [`docs/agents/architecture.md`](../docs/agents/architecture.md)
(autonomy phase 2 split: this file holds binding rules + gotchas;
reference/history load just-in-time). Update it same-change.

## Gotchas (do not regress)

- Base UI trigger wrappers overwrite `data-slot` — target
  `[data-sidebar="menu-button"]` etc., not `data-slot`, for sidebar CSS.
- Floating windows float over the whole UI: Dockview clamps drag/resize
  to `.dv-floating-overlay-host`, which it syncs (inline) to the grid rect,
  so `boundedWithinViewport` alone bounds them to the main card.
  index.css pins the host `position:fixed; inset:0 !important` (viewport
  container, z 40 < menus/dialogs 50); positions serialize in viewport
  coords (`floatingCoords:'viewport'` in the blob; legacy main-area coords
  migrated on load). `addFloatingGroup` silently refuses edge groups —
  float via `floatGroup()` in `src/lib/layout.ts`, which routes edge-area
  panels through a fresh grid group and collapses the emptied area.
- Edge-group `initialSize` lands off by the collapsed-strip share (35px)
  on right/bottom (280px left sidebar → 315px on the right); `ensureAreaGroup`
  follows with exact `setSize`. `updateSettingsValues` merges into the
  in-memory snapshot, which holds DEFAULTS until `applySettings` runs —
  persisting a setting during `initLayout` through it wipes user settings;
  merge into `loadLocalSettings().values` instead (see `persistSetting`).
- Base UI variants: `data-horizontal:` not `data-orientation` (giant tabs).
- cmdk: use `data-[selected=true]`, not presence selector.
- HMR resets module-level Dockview api — api on globalThis +
  `ensureLayoutWiring()`. Stale HMR chunks after restarts break clicks:
  advise hard reload after shell changes.
- `bunx` not on PATH; use `bun x`. TypeScript 7 removed `baseUrl`.
- Embedded Postgres as root: postgres user recreation, `umask 022`,
  o+x/o+rX perms; systemd PATH needs `/usr/sbin` (useradd) and
  `/opt/hatch-image/bin` (nested bun). LiteLLM hijacks `DATABASE_URL`;
  httpx needs bracketed-IPv6 `NO_PROXY` (fixed in unit).
- **VM egress needs the proxy; systemd inherits none.** Direct outbound
  TLS from the VM fails (intercepted: `tls: first record does not look
  like a TLS handshake`). Interactive shells get credentialed
  `HTTPS_PROXY` from the runtime; systemd services get nothing unless
  the unit sets it — this broke GitHub `gh` device login (and would hit
  Octokit, browser fetch, HIBP, LiteLLM providers). Units set
  unauthenticated `http://hatch-egress-proxy:3128` (works, cf.
  `ops/tunnel.sh`); `github-auth.ts` also falls back to it for `gh` +
  identity fetch (`DOCKFLOW_EGRESS_PROXY` override, empty disables).
  After editing a canonical unit, `ops/ensure-stack.sh` syncs it to
  /etc and restarts the stack (watchdog does this within ~10 min).
- **systemd services have no HOME** (`USER=root`, `homedir()` = `/root`):
  home-relative paths miss live while working in interactive shells —
  this broke pandoc/typst lookup (`~/workspace/tools/...`), so every
  Document conversion failed. Resolve tools relative to the source file
  (`document-tools.ts` `toolsBin`), and the API unit pins `HOME`,
  `PANDOC_BIN`, `TYPST_BIN`. Same class as the egress-proxy gotcha.
- Monaco crashes on short hex token colours (`#000`) — always normalise.
- `group.api.boundingBox` is relative to the Dockview root, not the
  viewport — add the root rect before using it for floating-window
  (viewport) coordinates, or windows spawn under the titlebar.
- `Bun.Terminal` does not setsid/TIOCSCTTY: spawn the shell via
  `setsid -c` on Linux or bash has no job control (Ctrl+Z/fg/bg).
- Gap measurements: group boxes touch by design (half-gap padding
  inside each); measure card borders (header/content rects), which
  sit exactly `--main-gap` apart on every side.
- Button-based cards/rows inherit `whitespace-nowrap shrink-0` — override
  with `min-w-0 shrink whitespace-normal` or text spills over neighbours;
  bare `grid` columns size to min-content — use `minmax(0,1fr)`.
- Scramjet SW: `URL.createObjectURL` doesn't exist in
  ServiceWorkerGlobalScope (stub before importScripts);
  `navigator.serviceWorker.ready`/`.controller` never settle/apply for
  the panel page outside scope `/scramjet/` — message
  `registration.active`. Scramjet core dereferences
  `parsed.trackedClient!.history` for document/iframe fetches but only
  creates a trackedClient when `clientId` is non-empty — the initial
  iframe navigation from the uncontrolled panel page has
  `event.clientId === ''`, so the SW must pass
  `event.resultingClientId` (aliased to the initiating frame's tracked
  client so history survives navigations) or every first load crashes
  with "Cannot read properties of undefined (reading 'history')".
  VM DNS resolves public hostnames to egress-proxy fake IPs
  (198.18.0.0/15); the SSRF guard (`src/server/upstream-url.ts`) exempts
  that exact shape (hostname, all answers fake-IP, proxy configured) or
  it blocks every site as "private".
- `selectedFile` in the store is only ever set, never cleared on tab
  close/switch — file highlighting must derive from the active panel
  id (`useActiveFilePath()` in `src/store/app-store.ts`), not
  `selectedFile`, or closed files stay highlighted.
- Sidebar column sizing contract (`instanceStyle` in ShellLayout):
  fixed elements (Pinned, account) are intrinsic-height, shrink 0;
  the growing lower section starts at flex-basis 0% and scrolls
  internally. Basis:auto + shrinkable siblings let a tall list's
  intrinsic height shrink Pinned's wrapper below its content, which
  overflowed and overlapped the section. List rows in the sidebar
  views need min-w-0 + truncate and grid lists
  `grid-cols-[minmax(0,1fr)]`, or the implicit grid column sizes to
  min-content and rows clip off the right edge.

- **Path/SSRF guards are shared, never re-implemented per panel:**
  `src/server/workspace-path.ts` checks requested AND symlink-resolved
  targets (`.env*` via symlink is refused; delete/rename of the link
  itself uses `allowFinalSymlink`), `src/server/upstream-url.ts` is the
  SSRF policy for browser + PDF proxy (DNS answers checked, redirects
  followed manually per hop; metadata/link-local always blocked,
  loopback only with browser's explicit local opt-in, LAN only where
  allowed). DNS-rebinding TOCTOU remains (fetch re-resolves).
  wisp-js options are process-global: fixed strict, never mutated per
  connection — per-request policy lives in the fetch/WS transport, so
  wisp cannot reach private/loopback even with allowLocalNetwork on.
  Terminal PTY env is an allowlist (`src/server/terminal-env.ts`),
  never `process.env`. Root internal dirs `data/` (GitHub tokens in
  `data/gh/*/hosts.yml`, profile mirrors, SQLite files), `.git/` and
  `.postgres-data/` are refused read+write by the shared guard
  (requested and symlink-resolved; nested `src/data/` stays ordinary),
  hidden in listings/search/watcher/git, and `data/` is gitignored.
  Built-in DB internal tables are hidden/blocked unless the owner
  account (Percy-bridge rule) enables `database.showInternalTables`
  (server-protected key, stripped for non-owners on settings save);
  raw SQL on the built-in connection runs single-statement under the
  restricted `dockflow_panel` role (internal tables revoked, COPY to
  file/program and server-file functions denied) whenever they are not
  revealed. Read-only SQL is single-statement engine-enforced on every
  engine: PG extended protocol + read-only txn, MySQL dedicated
  `multipleStatements:false` connection + read-only txn, SQLite
  separate readonly connection (ATTACH/load_extension refused).
  Regression checks: `scripts/security-smoke.ts`.
- **Caps before buffering, one upstream fetch** (2026-12-27, plan
  `docs/plans/streaming-caps.md`): every server body read goes through
  `readBodyWithCap`; `fetchUpstream` is the one upstream fetch (manual
  redirects, per-hop SSRF guard, credentials stripped on origin change/
  downgrade, declared content-length refused pre-read). Request bodies
  capped at the edge in `index.ts`; base64 length-checked pre-decode.
  SSRF guard classifies embedded-IPv4 IPv6 forms by the embedded address.
  Checks: `scripts/streaming-caps-smoke.ts`.

## Verification

- `bun run verify` before reporting done (`scripts/verify.ts`; `--quick`
  skips build + headless): docs freshness, parity counts, format, lint,
  typecheck, unit tests (`tests/unit/*.test.ts`; new pure lib gets a test
  file same-change), build, dead-code (knip + baseline — new dead
  files/deps/exports fail, shrink baseline on deletion), smoke tests
  (`scripts/*-smoke.ts`), headless flow tests (`scripts/e2e-flow.ts`, test
  account `e2e-test@example.com` only) when Chrome + dev server available.
  Contract `docs/plans/test-floor.md`. Exit 1 on any failure; report
  failures honestly, never silently skip.
- CI (`.github/workflows/ci.yml`) runs the actual `bun run verify`; add/
  change checks in `scripts/verify.ts`, never duplicate them in YAML.
- Product requirements `docs/PRD.md`; notes in `.agents/notes/` (root
  `docs` symlinks there — git pathspecs need the real path); decisions in
  `docs/adr/` (new numbered ADR per decision, supersede don't rewrite).
- Headless browser testing: `~/workspace/tools/pwtest/` against
  `http://127.0.0.1:5173`; screenshot/measure geometry, never guess.
  Signed-out/test account only, never Patrik's credentials.
- Verify health local and from Mac before reporting recovery:
  `curl -s http://127.0.0.1:5173/api/health`.

## Autonomy & gates (research applied 2026-12-27; plan: `docs/plans/autonomy.md`)

- Bottleneck is verification/integration: deterministic gates first, LLM
  review second, human only for irreversible risk. Risk tiers
  (`bun scripts/risk-tier.ts`): 0 docs-only auto-merge, 1 ordinary, 2
  schema/auth/deps/>25 files (human deep review), 3 gates/CI/secrets/
  AGENTS/ADR/frozen tests (human-only decision, agent drafts). Never edit
  gates, CI, `tests/acceptance/` or baselines to make your change pass.
- Heavy commands via semaphore: `bun scripts/heavy-gate.ts -- <cmd>`
  (max 2 concurrent; editing/reading unlimited).
- Branch model (Patrik 2026-12-27): `dev` integration (live checkout),
  `main` promotion only (PR dev -> main); worktrees branch off `dev`,
  merge into `dev`, ALL merges via GitHub PRs, both branches protected.
  Every commit pushed at once (`bun scripts/github-push.ts`).
- Worktree-by-default: dispatch via `bun scripts/dispatch.ts <task>`
  (slot + worktree/branch off `dev` + `.slot.env`); one agent = one slot/
  worktree/branch/port-block/schema. Direct `dev`/`main` commits blocked
  by `scripts/worktree-guard.ts` + `.githooks/pre-commit`. Integrate
  serially via `bun scripts/merge-queue.ts <branch>`; release slot after.
- Never weaken tests to pass (no added skip/retry/timeout inflation;
  `scripts/ci-classify.ts` detects it). Bug fix = regression test; new
  pure lib = unit + property tests where an invariant exists.
- Ratchets only shrink (`scripts/ratchets.ts`, incl. this file's line
  count — adding a rule means pruning elsewhere); coverage floor only
  rises. Binding rules + gotchas only here; architecture
  `docs/agents/architecture.md`, history `docs/CHANGELOG-AGENTS.md`.
- Strict-plus TS (`scripts/strict-plus.ts` + baseline): per-flag error
  counts only shrink; a flag at zero gets enabled in `tsconfig.json`.
- Nested per-area `AGENTS.md` add local gotchas only; this file stays
  binding. Task briefs: `docs/templates/task-brief.md`; evidence bundle
  on completion (diff stat, tests run, screenshots where visual).

## Themes / profiles

- Stacking themes (ADR-0024): profile = folder of JSONs in
  `profiles/<id>/` (built-ins) or settings record + `data/profiles/`
  mirror (user); resolution defaults -> stack layers -> user overrides;
  only `THEME_MANAGED_KEYS` may be set by a layer. Settings snapshots per
  profile, switch captures/restores, no leakage; manifest `extends`
  stacks parents first, `keybindings.json` is a layer kind. Icon packs/
  mappings/custom SVGs are settings layers; theme editor has a structured
  control per var shape + where-used index (`scripts/theme-var-usage.ts`).

## Maintenance log

Moved to `docs/CHANGELOG-AGENTS.md`; append there, not here.
