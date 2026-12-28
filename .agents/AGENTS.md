# AGENTS.md — Dockflow

Self-maintaining: **every agent that changes this repo updates this file in the
same change** when it adds a panel/feature, changes architecture/conventions,
discovers a gotcha, or fixes a bug class worth not repeating. Keep it short and
accurate; delete stale lines instead of appending contradictions. Date entries
that may age. Do not record secrets, tokens, or personal data here.

## What this is

Dockflow: desktop-style web app for anyone (Tauri native shell in `apps/native/`, never Electron), AGPL-3.0-only (`LICENSE`), ratified target product. Owner: Patrik (Europe/Prague). Dev runs on Muse's VM; live client on Patrik's Mac at
`http://127.0.0.1:5173` (reverse SSH tunnel) and tailnet-only
`https://mac.taildbbf82.ts.net:8443` (Tailscale Serve). No public exposure,
every commit pushed straight to GitHub, local branches always match remote — enforced by `.githooks/post-commit` + `bun run github:sync` exit-failure on mismatch (Patrik 2026-12-27/28).

## Stack

Bun, React 19, TypeScript, Rsbuild, Tauri (scaffold; builds on Mac, no Rust on
VM), Dockview, i18next (EN/CS/SK), Zustand, PostgreSQL (plain, never Supabase;
embedded cluster, data `.postgres-data/`) + Drizzle, tRPC + TanStack Query,
Better Auth, Tailwind 4 + shadcn Base UI Nova (33 ui primitives in use; toast/field are the Base UI forms),
Biome, Monaco, xterm.js (Bun PTY), Motion, Lucide Animated (UI icons),
Simple Icons (file/product icons), TanStack Virtual/Table, React Flow + Dagre,
simple-git + dugite, Octokit, @vscode/ripgrep, @parcel/watcher,
react-diff-view, mermaid, mysql2, react-colorful, @dnd-kit, Vercel AI SDK +
LiteLLM gateway, ACP SDK, Scramjet (browser tab), Tiptap + Typst + pandoc
(document tab), @noble/ciphers+hashes + otpauth + cbor-x (keychain).
Hairline UI in `src/components/hairline/` (319/343; 24 Pro missing),
React Bits in `src/components/react-bits/` (242). Vendor dirs lint-exempt.
Binaries in `~/workspace/tools/`.

## Rules from Patrik (binding)

- **This codebase is entirely Assistant's** (Patrik 2026-12-27): do anything to
  make it better; never be scared to delete or rewrite anything. No legacy
  preservation for its own sake — if a rewrite is cleaner, rewrite.
- **Ultracustomizable is the goal** (Patrik 2026-12-27): customisation depth
  (theme vars, shell layout, keybindings, highlight/tab styles, placements)
  is a feature, not over-engineering. Never cut customisation for simplicity;
  make it consistent and discoverable instead.
- **No profile or person special cases** (Patrik 2026-12-27, hard rule; app is for anyone, no hardcoded assistant/owner identity — per-install config e.g. `DOCKFLOW_ASSISTANT_NAME`): everything
  goes through the customisation system; no profile gets special-case
  components or `if (profile === …)` branches. If a profile look (e.g.
  VS Code exact match, `.agents/notes/plans/vscode-profile.md`) needs something,
  add a general customisation option usable by all profiles.
- **Plan first, proper contracts** (Patrik 2026-12-27): before building a
  feature/system, write the plan + contracts (types, APIs, JSON schemas,
  hook interfaces, persistence, migration) in `.agents/notes/plans/` or ADR; build
  against the contract; update contract when reality changes.
- **Docs positive-only and always current** (Patrik 2026-12-28): contracts, rules and docs state what the system is/does now, with current facts and next actions, kept up to date in the same change. Past info that is useless now is removed, not kept — no changelogs, maintenance logs, dated one-off reports, raw evidence or superseded sections; git history is the record. Judgement rule (gate rule below), applied same-change; no string-matching gate. Verify script enforces freshness.
- **`.agents/TODO.md` + `.agents/BACKLOG.md` + `.agents/DECISIONS.md` are the canonical work list** (Patrik 2026-12-27 21:46; table 22:07–22:09; split 2026-12-28):
  one table per file, columns Item (number merged in, `88. Name`) | Priority | Active | Branch | Files | Status/counts — no Section column, the file is the section. Split rule: DECISIONS = decisions awaiting Patrik; TODO = P0 infra, styling/UX, DB, anyone, planning, audits and fixes (Patrik 2026-12-28 14:16 CET); BACKLOG = frozen app-parity rows (P2/P3, Active: no) plus any P2/P3 row — no app parity work until the P0 categories are done, then move backlog rows into TODO as work proceeds. Priority P0/P1/P2/P3 shared, stable globally-unique numbers across all three files (moves keep number, never reused; Done rows removed). Every completion/merge/request/decision updates the owning file same-change; todo answers read all three complete, no sample. Merge driver + merge-artefacts gate enforce placement and cross-file uniqueness.
- **Entire app API as MCP** (Patrik 2026-12-27): AI features work by
  exposing the whole app API (tRPC procedures + panel actions) as an MCP
  server; agents get exactly human-level control through the same API,
  permissions and confirmation gates. No bespoke per-feature AI plumbing.
- **Final architecture first** (Patrik 2026-12-27): build the end-state
  architecture immediately (e.g. WebGPU renderer), never a throwaway
  interim that will be replaced.
- **Commit per atomic change, push straight to GitHub** (Patrik
  2026-12-27 22:55): every completed atomic change gets its own commit
  immediately, then `bun scripts/github-push.ts` pushes the branch;
  working tree stays clean between changes. Failed push = not done.
- **Production commercial grade** (Patrik 2026-12-27): Dockflow targets
  Anthropic/OpenAI-grade production quality in UX, polish, reliability,
  onboarding, error/empty/loading states, microcopy and accessibility.
  `.agents/notes/UX-IMPROVEMENTS.md` is the exhaustive prioritised checklist; forms never silently disable submit for invalid input (visible label, inline + summary errors, focus first invalid — ux-phase54/55).
- **Consistent, polished, unified, powerful** (Patrik 2026-12-27): every
  surface follows the same systems (hooks, spacing token, highlight style,
  context targets, omnibar contributions); polish is a requirement, not a
  phase; unify duplicated implementations; prefer the powerful general
  mechanism over one-off features.
- **Design principle** (Patrik 2026-12-28): Form follows function. **Appearance vs Preferences** (15:31): Appearance tab owns all appearance settings (Layout+Appearance, Profiles & themes, Theme, Pinned, Window rules, shell-layout editing); Settings is **Preferences** (everything else); partition `src/lib/settings-surface.ts` total + disjoint, gate-tested, never duplicated across both. Shared dialogs: in-app prompt/confirm + DatePicker, never native prompt/confirm/date/title.
- **Dependency choices: discuss first.** Before adding features, propose dependencies with trade-offs and ask. Never pick libraries unilaterally. Inherent deps of an explicit "add all" install are OK; flag them.
- Panels/apps are content-focused: **no secondary headers/toolbars inside
  panels**. Tools live in the titlebar via hook/contribution systems:
  toolbar registry (`src/lib/toolbar.ts`), context-menu contributions,
  keybinding registry (`src/lib/keybindings.ts`, rebindable, when-clauses over context keys, VS Code-format keybindings.json editor `src/lib/keybindings-json/`), custom tooltips
  (`src/components/Tip.tsx`, never native `title=`), omnibar contributions
  (`useOmnibarContribution`). Shell-aware defaults: `detectShellKind()` is the only Tauri probe; browser-reserved Word bindings carry a catalogue `webBinding` remap (align Mod+L/E/R/J native → Mod+Alt+Shift+L/E/R/J web, TODO 55), overrides win both shells.
- **One global toolbar for every tab** (Patrik 2026-12-27, ADR-0026,
  contract `.agents/notes/plans/global-toolbar.md`): `GlobalToolbar` component,
  shell element `toolbar-actions`, titlebar right in profiles
  (shell-layout v3 migration appends it once to saved layouts),
  movable in edit mode, overflow menu, `general.toolbarLabels`
  icons|icons-labels. Default Dockflow layout shows the titlebar (Patrik 2026-12-28;
  Settings → Layout `appearance.*Visible` switches mirror hiddenRegions, profiles set
  them as data), sidebar toggle at status bar's right edge; whenever the global toolbar
  is not visible every panel renders its own toolbar (`PanelToolbar`, `general.panelToolbar`
  auto|always|never, `--panel-toolbar-*` vars). Contents = focused-target
  actions first (`useToolbarFocus({panelId,key,type,label,actions})` in
  `src/lib/toolbar-focus.ts`, registered by the component owning
  selection state; one target, most recent identity wins, hidden while
  its panel is inactive, focused ids win dedupe), then the active
  panel's `actions`. Status readouts are `status` contributions.
  Sidebars/composers/find bars/pagination/canvas palettes+inspectors
  are content and stay in-panel.
- **Context menu is target-aware** (`src/lib/context-target.ts`): actions
  depend on WHAT was clicked, not just the active panel. Elements declare
  `{...ctxAttrs('file', { path, name, label })}` (`data-ctx-type` + payload);
  the owning component registers `useContextActions(['file'], target => …)`
  (return null to decline). Target actions render top-level; panel
  contributions come from the target's panel; secondary groups stay in
  submenus. Built-in resolution: tab/link/image/db-cell/terminal/editor/
  input/diagram node+edge/chrome/empty. No per-component `ContextMenu`
  wrappers for app targets — register a provider instead. Right-clicking a
  non-active tab acts on that tab (by-id ops in `src/lib/layout.ts`).
- **Context menu fully customizable** (`src/lib/context-menu-config.ts`,
  Settings → Context menu): `general.contextMenu` JSON layer (profile
  folders ship it as `context-menu.yaml`, a stackable theme layer) filters/
  renames/reorders/regroups hook actions per target type (`*` = everywhere;
  group name = submenu, `primary` = top-level; submenu order/renames too)
  and adds custom actions (command/panel/file/url/shell-in-terminal, with
  `{path}`/`{name}`/`{label}`/`{href}`/`{src}` templates). Hook
  contributions remain the source; customization only transforms them.
  Built-in sections are ToolbarAction lists with stable ids
  (`clipboard.*`, `window.*`, `layout.*`, `view.*`, `app.*`, `tab.*`).
  Per-scope `sections`/`hiddenSections`/`rootSections` order, hide and
  flatten menu sections (`resolveContextMenuSections`); clipboard always
  renders at root in every profile and cannot be hidden or demoted to a
  submenu (Patrik 2026-12-28) — a target's own cut/copy/paste replace
  the generic duplicates. Panel contributions come only from a click
  inside that panel's content (`data-panel-id` ancestry, stamped by
  panel-registry) or its tab, never the active panel.
- Apps may have their own sidebars, consistent with the main sidebar.
- Everything persists localStorage + Postgres per account ("data everywhere"); DB contract `.agents/notes/plans/database-design.md` (owner-scoped + FK-indexed tables enforced by `scripts/db-audit.ts`, UUIDv7 for new user-visible tables via `uuidv7PrimaryKey()` (`src/db/uuidv7.ts`; 33 legacy serial PKs are a db-audit allowlist ratchet that only shrinks, issue #305), jsonb payloads + promoted columns). App tables live one-per-file in `src/db/tables/` (re-exported by `src/db/schema.ts`); db-audit, db-migrations and db-uuidv7 scanners all include `src/db/tables/*.ts` — a scanner that only reads `*-schema.ts` silently drops tables. Workspace invites (`workspace_invites`, migration `drizzle/0003_workspace_invites.sql`): hashed single-use expiring tokens, owner/admin issue, admin invites member-only, never grants owner.
- Save via File menu / Cmd+S. One account control only (sidebar footer).
- No pop-out windows (removed; saved popouts restore as floating).
- Unified chrome: sidebar/titlebar/statusbar one shell surface, no borders
  between them, main area rounded inset card, **one uniform gap on all sides**
  (titlebar, statusbar, sidebar, secondary panel, window edges).
- Shell spacing single-source: `--shell-spacing` (= `--main-gap`, snapped
  even px) governs card gaps, bar padding/element margins/sibling gaps,
  sidebar content margin, tab strip inset/gap and omnibar internals;
  `--tab-spacing` = 1.5x is the one documented multiple. One owner per
  container AND per junction (Patrik 2026-12-27: spacings must match
  everywhere; main-card margin + chrome padding stacked to 2x at every
  junction): card gap OR chrome padding, never both. Chrome padding
  lives on the window side only — bar height = element height
  (`--chrome-element-height`, density small-control snapped to px,
  24px floor) + 1x spacing, elements flush to the card-facing edge;
  sidebar column padding window side 1x / card side 0; collapsed rail
  width = button + 1x; icon pitch everywhere = button + 1x (region,
  menu, toolbar, pinned, menubar gaps all 1x). Tab bar inside the card
  keeps element + 2x. Theme-editor titlebar/statusbar height vars no
  longer size the bars. Density scales element heights, never the
  spacing token. Ownership table: index.css "Shell spacing" block; live geometry probe (edit-mode toggle, `src/lib/geometry-probe/`) measures junctions vs the token.
- Tab style = shape only; highlight style = active indication, consistent
  across the whole UI (enum setting); preview-tab label = `--tab-preview-*` vars.
- Tab pill spacing: equal gaps edge→icon→text→close→edge; solid button
  variables, no alpha tints; radius = button radius, not fully rounded.
- Animated icons everywhere an equivalent exists (`AnimatedIcon.tsx`);
  `appearance.animateIcons` toggle; respect reduced motion. Every default panel icon name resolves in BOTH animated+static packs (`panel-icons.tsx`, gate `tests/unit/panel-icons.test.ts`) — a missing name renders undefined and crashes the shell. Icon sizes:
  exactly three shared tokens (`--icon-size-sm`/`--icon-size`/
  `--icon-size-lg`, adjustable, gate `tests/unit/icon-size-tokens.test.ts`).
- Standards (Patrik 2026-12-28, gate `tests/unit/standards-audit.test.ts`; broader standards plan deferred to later, this gate binds today):
  neutral OLED dark default, no purple default accent/chart/mermaid, no page titles (`<h1>` in app surfaces), one shell sidebar, dead settings forbidden (wire or delete; allowlist stays empty). Defaults only — every value stays adjustable via settings/theme vars.
- Motion/focus contract (`.agents/notes/plans/motion-and-focus.md`): durations/easings
  from `--motion-*` tokens only; `appearance.motion`
  (system/full/reduced/off, theme-managed) stamps `html[data-motion]`;
  reduced/off + OS query collapse all durations app-wide and gate JS
  motion (dock magnification, icons) via `src/lib/motion-preference.ts`
  (`useReducedMotion`, `.agents/notes/plans/ux-phase5.md`); one 2px
  `var(--ring)` keyboard ring everywhere (global `:focus-visible` fallback
  in index.css); colour/opacity/transform transitions only, panel switches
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
- Parity: Sheet/Slide/Document (Office), Database, KiCad PCB (531 items,
  `.agents/notes/parity/kicad.md`, contract `.agents/notes/plans/kicad-editor.md`, stack
  Clipper2/custom router/ngspice/three.js/OCCT, `kicad.*` auto-MCP,
  `scripts/kicad-smoke.ts`), Blender 3D (715, `.agents/notes/parity/blender.md`,
  `.agents/notes/plans/blender-editor.md`, server-side `src/lib/blender/`) and
  Fusion 360 CAD (720, `.agents/notes/parity/fusion360.md`,
  `.agents/notes/plans/fusion360-editor.md`, OCCT worker; custom LM solver pending)
  — parity means every checklist box checked + verified; slice
  inventories live in `.agents/notes/agents/parity-status.md` and the parity
  docs, not here. Document content controls (§11) live 2026-12-28:
  10 kinds, properties, design mode, XML mapping pane, protection
  plugin (`.agents/notes/plans/document-content-controls.md`). Document app
  includes code mode (former Code panel merged 2026-12-28; legacy
  `editor` tab/pin/start migrate, `editor:<path>` file tabs stay;
  contract `.agents/notes/plans/document-code-merge.md`).
- **Record Patrik's Dockflow messages verbatim** (Patrik 2026-12-28):
  every Dockflow-related message appended same-turn to
  `.agents/requests/YYYY-MM-DD.md` (format + redaction rules in its
  README; skill `record_dockflow_requests`). Source of truth for asks.
- Dockflow-owned repo config/data is YAML (profile layers ship
  `context-menu.yaml`/`keybindings.yaml`, baselines are YAML);
  tool-mandated JSON stays (`.agents/notes/plans/yaml-swap.md`).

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

Moved to [`.agents/notes/agents/architecture.md`](notes/agents/architecture.md)
(autonomy phase 2 split: this file holds binding rules + gotchas;
reference/history load just-in-time). Update it same-change.

## Gotchas (do not regress)

Full list with mechanisms: [`.agents/notes/agents/gotchas.md`](notes/agents/gotchas.md) — load it before touching shell layout, settings, floating windows, Scramjet, terminal, or server guards; add new gotchas there same-change. The binding cores that stay here:

- **Path/SSRF guards are shared, never re-implemented per panel:**
  `src/server/workspace-path.ts` (requested + symlink-resolved targets,
  `.env*` refused) and `src/server/upstream-url.ts` (per-hop SSRF policy)
  are the only implementations; wisp-js options stay fixed strict;
  terminal PTY env is an allowlist; `data/`, `.git/`, `.postgres-data/`
  are refused + hidden; built-in DB internal tables stay hidden unless
  the owner enables `database.showInternalTables`; read-only SQL is
  single-statement engine-enforced on every engine.
  Checks: `scripts/security-smoke.ts`.
- **Caps before buffering, one upstream fetch:** every server body read
  goes through `readBodyWithCap`; `fetchUpstream`
  (`src/server/fetch-upstream.ts`) is the one upstream fetch (manual
  redirects, per-hop SSRF guard, credentials stripped on origin change/
  downgrade, declared content-length refused pre-read); request bodies
  capped at the edge; base64 length-checked pre-decode.
  Checks: `scripts/streaming-caps-smoke.ts`.
- `<p>` phrasing only: AnimatedIcon/HoverAnimatedIcon/ui/skeleton in `<p>` = hydration error (lucide-animated renders `<div><svg/></div>`); icon+text rows are `<div>`. Gate: `tests/unit/p-nesting.test.ts`.
- systemd services inherit no proxy and no HOME: units pin the egress
  proxy + `HOME`/tool paths, `ops/ensure-stack.sh` syncs units to /etc.
  Settings schema is `settings.yaml` only. Base UI variants are
  `data-horizontal:`; cmdk uses `data-[selected=true]`.

## Verification

- `bun run verify` before reporting done (`scripts/verify.ts`; `--quick`
  skips build + headless): docs presence/freshness, parity checkbox counts,
  format check, lint, typecheck, unit tests (`tests/unit/*.test.ts`,
  `bun run test`; pure libs — theme-stack, context-menu config, colour,
  spacing tokens, diagram parser, keychain crypto; always run incl.
  `--quick`), build, dead-code check (knip, config
  `knip.json`, baseline `knip-baseline.json` for intentional exports —
  new dead files/deps/exports fail, shrink baseline when items are deleted),
  smoke tests (`scripts/*-smoke.ts`),
  headless screenshot/DOM + flow tests (`scripts/e2e-flow.ts`,
  `bun run test:e2e`: sign in as `e2e-test@example.com`, open panels,
  settings change persists, terminal echo) when Chrome + dev server are
  available. Contract: `.agents/notes/plans/test-floor.md`; new pure lib gets a
  unit test file in the same change.
  Exit 1 on any failure; report failures honestly, never silently skip.
- CI (`.github/workflows/ci.yml`) shards `scripts/verify.ts` sections (`scripts/verify-shards.ts` partition, unit-tested: every section exactly once) across parallel docs/static-tests/build/headless jobs (`--shard=…`, headless `--require-headless`, Postgres/API/dev-server/Chrome only there) plus named Typecheck/Lint/Format/Dead code jobs running the identical package scripts for the code/dead-code sections; the `Verify` aggregator needs all of them, and Verify + those four + Up-to-date are required on `dev`+`main`. Docs-only (all-Markdown, `scripts/ci-changes.ts`, fail-safe to full CI) runs only the dependency-free docs shard + aggregator; named checks are explicit jobs, never a matrix (a skipped matrix never expands, so required names would not report). PR runs cancel superseded pushes; dev/main pushes queue. Add/change checks in `scripts/verify.ts`, not YAML; never edit gates/baselines to pass. Releases (`.github/workflows/release.yml`): version = commit count, never resets; dispatch/tag builds Tauri client + Bun server macOS/Windows/Linux x64+arm64, checksums/notes/provenance, unsigned until signing secrets exist (empty signing env must be unset, or Tauri codesigns with identity ""); macOS arm64 client cross-compiles on the Intel runner because arm64 macOS runners queue-starve.
- Product requirements: `.agents/PRD.md` (symlinked as root `PRD.md`) — notes live in `.agents/notes/`; self-maintaining, update in the
  same change as feature work). Decisions: `.agents/notes/adr/` (new numbered ADR
  per decision, supersede don't rewrite).
- Headless browser testing: `~/workspace/tools/pwtest/` (playwright-core +
  chrome-headless-shell) against `http://127.0.0.1:5173`; screenshot and
  measure geometry for visual fixes instead of guessing. Signed-out session;
  never use Patrik's credentials — test account only.
- Verify health local and from Mac before reporting recovery:
  `curl -s http://127.0.0.1:5173/api/health`.

## Autonomy & gates (research applied 2026-12-27; plan: `.agents/notes/plans/autonomy.md`)
- Bottleneck is verification/integration: deterministic gates first, LLM review second, human only for irreversible risk.
- Risk tiers (`bun scripts/risk-tier.ts` on your change): 0 docs-only
  auto-merge, 1 ordinary (agent review + skim), 2 schema/auth/deps/
  >25 files (human deep review), 3 gates/CI/secrets/AGENTS/ADR/frozen
  tests (human-only decision, agent drafts). Never edit gates, CI,
  `tests/acceptance/` or baselines to make your own change pass.
- Heavy commands via semaphore: `bun scripts/heavy-gate.ts -- bun run
  typecheck` (max 2 concurrent; editing/reading unlimited).
- Branch model (Patrik 2026-12-27): `dev` = integration (live checkout
  runs `dev`), `main` = promotion only (PR dev -> main); NO other
  merges/commits to `main`. Worktrees branch off `dev`, merge into
  `dev`. ALL merges via GitHub PRs; `dev`+`main` protected (PR-merge
  only, no direct/force push/deletion, admins incl.; `main` requires
  green CI `Verify`; strict: PR head contains current base tip (`Up to date with base`, manual `/rebase` only). Every commit pushed at once (`bun scripts/github-push.ts`). Hygiene is automatic (Patrik 2026-12-28, never pile up again): `scripts/branch-hygiene.ts` runs every 30 min (GitHub workflow remote half + VM systemd timer local half, runner worktree pinned to `origin/dev`) — syncs
  local<->remote, deletes merged/ancestor/duplicate branches +
  clean worktrees, draft-PRs orphan tips, keeps auto-merge capped
  (batch PRs + oldest landable PR into `dev`, excess disarmed;
  `hold`/`no-auto-merge` opts out). Ready = ready-for-review;
  draft = WIP, never lands, runs no CI; behind-base PRs skip all CI shards incl. docs (Up-to-date blocks merge; update = new head = full CI). Dev/main push CI cancels superseded runs. WIP limit 24 tips+dirty in `scripts/dispatch.ts` (integration exempt). **PR stacks are the default for dependent work** (Patrik 2026-12-28, native GitHub feature): a task needing unlanded work stacks on it — `bun scripts/dispatch.ts <task> --stack-on <parent-branch>` branches off the parent tip and the PR bases on the parent, not dev; stacks on stacks and branches off stack branches are normal, several independent streams run at once. Landing is bottom-up (`scripts/pr-stack.ts` graph is the one mechanism dispatch/land-all/hygiene read): only roots (base dev) land or arm auto-merge, children wait behind their open parent and are retargeted to dev when it merges (land-all + hygiene do this; `bun scripts/pr-stack.ts` prints the graph, `--retarget <branch> --apply` by hand). Never land a child straight into dev over its open parent, never arm a child (auto-merge would merge it into the parent branch). Independent work still bases on dev.
- Worktree-by-default (enforced): dispatch via
  `bun scripts/dispatch.ts <task>` (slot + worktree/branch off `dev`, or off the stack parent with `--stack-on <branch>`, +
  `.slot.env`; no shared checkout). One agent = one slot/worktree/
  branch/port/schema. Direct `dev`/`main` commits blocked by
  `scripts/worktree-guard.ts` + `.githooks/pre-commit` (escape
  `DOCKFLOW_ALLOW_MAIN_COMMIT=1`). Integrate serially into `dev` via
  `bun scripts/merge-queue.ts <branch>`; release slot after merge.
- Never weaken tests to pass: no added skip/retry/timeout inflation
  (`bun scripts/ci-classify.ts <log> --diff <patch>` detects it).
  Every bug fix lands with a regression test; new pure lib gets unit +
  property tests where an invariant exists.
- Ratchets only shrink (`scripts/ratchets.ts`: any/as/suppressions, profile-identity branches (0), shell hardcoded colours/arbitrary-px, this file's line count — adding a rule means deleting/pruning
  elsewhere; rule added only after the same mistake twice); coverage
  floor only rises (`scripts/coverage-ratchet.ts`). Binding rules +
  gotchas only; architecture `.agents/notes/agents/architecture.md`, history
  `.agents/notes/CHANGELOG-AGENTS.md`.
- Strict-plus TS (`scripts/strict-plus.ts`, baseline
  `strict-plus-baseline.json`): error counts per flag
  (exactOptionalPropertyTypes / noUncheckedIndexedAccess) only shrink;
  a flag at zero gets enabled in `tsconfig.json` and leaves the
  baseline. `verbatimModuleSyntax` adopted 2026-12-27 (type imports).
- Nested per-area `AGENTS.md` (server/components/lib/panels/scripts/
  tests/.data/resourcepacks) add local gotchas only; this file stays binding.
- Task briefs use `.agents/notes/templates/task-brief.md` (owned/forbidden
  globs, done-command, risk tier, budget, stop rule). Evidence bundle
  on completion: diff stat, tests run, screenshots where visual.

## Themes / profiles

- Stacking themes (ADR-0024): profile = resource pack of YAML layers in repo
  `.data/resourcepacks/<pack>/` (built-ins: languages/layouts/profiles/icons/{file,ui}/themes, files named per pack, multiple options each) or settings record + `.data/user-profiles/` mirror
  (user). Resolution defaults -> stack layers -> user overrides
  (diff vs stack base); only `THEME_MANAGED_KEYS` may be set by a layer.
  Settings per profile: snapshots, switch captures/restores, no leakage;
  manifest `extends` stacks parents first, `keybindings.yaml` is a layer kind. Translations belong in packs (`<pack>/languages/`, plan `docs/plans/language-pack-format.md`); EN/CS/SK still live in `src/i18n/` until that migration lands. Top-level `plugins/` tree is plan-only: multipackage tree (row 91) + Cordis runtime contract `.agents/notes/plans/cordis-plugin-system.md` (row 197, core boots plugin-absent, manifest projection, typed services, runtime disable/remove/add; approval-gated). Chat → Agent rename decided and pending: code/layouts still say Chat until that slice lands.
  Icon packs/mappings/custom SVGs are settings layers (`icon-theme.ts`,
  `src/lib/icon-pack/` native + VS Code themes); dock/rail previews in Settings.
  Theme editor: structured control per var shape (shadow/font/enum/easing/
  filter/features/length-expression, raw escape) + where-used index
  (`scripts/theme-var-usage.ts`).
- A profile painting a light palette in both modes must pin the
  foreground vars too (`--card-foreground`, `--dock-foreground`, …),
  or dark-mode defaults render near-white on beige (windows-xp, fixed
  2026-12-28); every `--*` a profile sets is registered + has a CSS
  default (theme-drift gate), incl. stock `--min-target-size: 24px`.

## Database design (binding, research 2026-12-27; contract `.agents/notes/plans/database-design.md`)
Target contracts (workspaces as tenant boundary, `nodes` identity +
subtypes, RLS, JSONB versioning, generated migrations, outbox/jobs/
audit, search projection, content-addressed blobs; slices DB-1…DB-12,
decisions D1–D11): `.agents/notes/plans/database-contracts.md` (2026-12-28).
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
- **Migrations:** Drizzle `generate` → review SQL → `migrate`; `push` local-dev only (`scripts/db-push.ts` refuses production env; daily backup timer via ensure-stack, `DOCKFLOW_BACKUP_DIR`); expand–contract for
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
- **God-file split pattern (2026-12-28):** declaration-chunk parts under a sibling dir (`foo/part-01.ts`…), entry re-exports exactly the original names (type vs value, incl. export-from/alias lines); routers split as procedure-record parts merged in the entry, shared helpers in `shared.ts`. Mutable module `let` state written across parts breaks (read-only import bindings) — those files (layout, settings) need a state-object refactor first. Verify runtime export set identical + no `noImportAssign` before committing a split. Batch-land PR piles (strict dev invalidates serial PRs); cherry-pick pre-rewrite branches.
- **Gates: mechanism where mechanical, judgement where semantic** (Patrik 2026-12-28): a gate/test may check parse/types, counts/ratchets, duplicates, links, registry↔CSS sync, structural attributes, and behaviour through the real API. It must never hardcode semantic strings — banned phrases/values, exact wording, headings, theme values, or source-snippet pins (`toContain` on implementation text) — that catches only yesterday's exact strings, breaks legitimate mentions, and gives false confidence. Semantic rules (positive-only artefacts, quality, design intent) live here with a proper definition + examples, are briefed to every agent, applied by judgement in the same change, reviewed on the diff, and audited periodically by reading. Replace a pin with a behavioural/property test or a general scanner/ratchet, or delete it and let the rule + review carry it. Never add a string-matching gate for a judgement rule.
- **Efficiency (2026-12-28, measured: median CI 5.7m, 45/100 runs push-duplicates, 22 cancelled, 14 parked bot runs):** `bun run land` batches by default (4, `--serial` opts out); auto-rebase on dev push DISABLED (manual `/rebase` only) — it re-ran full CI on every open PR per merge; CI push trigger is dev/main only (PR branches run via pull_request); run `bun run preflight` (changed-files format/lint gate, seconds) before every push so CI never finds format/lint failures; land batches format locally before push; a batch that flips a format/status from status-only to implemented must update the stale status assertions (unit + smoke) and dedupe TODO rows the union merge duplicated, in the batch branch before CI; land-all canonicalises TODO tables after every batch merge (clean textual merges duplicate rows too). Fewer, bigger PRs; partition by files; batch PRs reconcile ratchets in-batch, never raise baselines. **Batch #449/#450/#454/#466 (2026-12-28):** merge-artefacts gate also catches fused duplicate TS declarations/imports/exports/object keys/methods/cases, duplicate YAML/TOML keys, malformed TODO rows and repeated adjacent blocks (`scripts/merge-artefacts-code.ts`); `layouts.save` is idempotent for an identical blob and the client re-pushes only on a strictly newer timestamp with canonical-JSON dedupe (no 409 save loop); sheet View validates refs/zoom fail-closed, syncs zoom/mode only to the window showing that sheet, and offers custom zoom percent; backup/restore (`ops/backup.md`, pg_dump + sha256 manifest, fail-closed guards, drill) probes pg binaries honouring the passed env. **Even tranche 2 #476/#478/#486/#490/#494/#532 (2026-12-28):** sheet review mentions ignore plain emails/trailing punctuation (one canonical `parseMentions`), note conversion atomic, blank alt text flags; `db:push` refuses production (`scripts/db-push.ts`) and ensure-stack renders/installs/enables the daily backup timer; agent-slot claim refused exit 75 under overload (`DOCKFLOW_ALLOW_OVER_LOAD` overrides); language-pack plan: translations inside each resourcepack, no separate en/cs/sk packs; `user_email_lower_idx` unique `lower(email)` index + DB checklist 33/158. Track-B seed picker-only.
- **Design principle** (Patrik 2026-12-28): Form follows function.
- Everything persists localStorage + Postgres per account ("data everywhere"); DB contract `.agents/notes/plans/database-design.md` (owner-scoped + FK-indexed tables enforced by `scripts/db-audit.ts`, UUIDv7 for new user-visible tables via `uuidv7PrimaryKey()` (`src/db/uuidv7.ts`; 33 legacy serial PKs are a db-audit allowlist ratchet that only shrinks, issue #305), jsonb payloads + promoted columns).
  draft = WIP, never lands, runs no CI; behind-base PRs skip all CI shards incl. docs (Up-to-date blocks merge; update = new head = full CI). Dev/main push CI cancels superseded runs. Admission parallel (Patrik 2026-12-28 16:57): new P0 slices start while batches land, auto-assigned next land batch; pile size never blocks dispatch — cap by load headroom + CI queue only (`scripts/dispatch.ts`, `--check` refill decision for hygiene/cron, integration exempt); one tip per stack — extending a stack deletes its ancestor branch/worktree, hygiene enforces within 30 min.
  `bun scripts/dispatch.ts <task>` (slot + worktree/branch off `dev` +
- **Efficiency (2026-12-28, measured: median CI 5.7m, 45/100 runs push-duplicates, 22 cancelled, 14 parked bot runs):** `bun run land` batches by default (4, `--serial` opts out); auto-rebase on dev push DISABLED (manual `/rebase` only) — it re-ran full CI on every open PR per merge; CI push trigger is dev/main only (PR branches run via pull_request); run `bun run preflight` (changed-files format/lint gate, seconds) before every push so CI never finds format/lint failures; land batches format locally before push; a batch that flips a format/status from status-only to implemented must update the stale status assertions (unit + smoke) and dedupe TODO rows the union merge duplicated, in the batch branch before CI; land-all canonicalises TODO tables after every batch merge (clean textual merges duplicate rows too). Fewer, bigger PRs; partition by files; batch PRs reconcile ratchets in-batch, never raise baselines. **Batch #449/#450/#454/#466 (2026-12-28):** merge-artefacts gate also catches fused duplicate TS declarations/imports/exports/object keys/methods/cases, duplicate YAML/TOML keys, malformed TODO rows and repeated adjacent blocks (`scripts/merge-artefacts-code.ts`); `layouts.save` is idempotent for an identical blob and the client re-pushes only on a strictly newer timestamp with canonical-JSON dedupe (no 409 save loop); sheet View validates refs/zoom fail-closed, syncs zoom/mode only to the window showing that sheet, and offers custom zoom percent; backup/restore (`ops/backup.md`, pg_dump + sha256 manifest, fail-closed guards, drill) probes pg binaries honouring the passed env. **Even tranche 2 #476/#478/#486/#490/#494/#532 (2026-12-28):** sheet review mentions ignore plain emails/trailing punctuation (one canonical `parseMentions`), note conversion atomic, blank alt text flags; `db:push` refuses production (`scripts/db-push.ts`) and ensure-stack renders/installs/enables the daily backup timer; agent-slot claim refused exit 75 under overload (`DOCKFLOW_ALLOW_OVER_LOAD` overrides); language-pack plan: translations inside each resourcepack, no separate en/cs/sk packs; `user_email_lower_idx` unique `lower(email)` index + DB checklist 33/158.
  draft = WIP, never lands, runs no CI; behind-base PRs skip all CI shards incl. docs (Up-to-date blocks merge; update = new head = full CI). Dev/main push CI cancels superseded runs. WIP limit 24 tips+dirty in `scripts/dispatch.ts` (integration exempt); one tip per stack — extending a stack deletes its ancestor branch/worktree, hygiene enforces within 30 min.
- **Efficiency (2026-12-28, measured: median CI 5.7m, 45/100 runs push-duplicates, 22 cancelled, 14 parked bot runs):** `bun run land` batches by default (4, `--serial` opts out) and is speculative by default above 8 ready tips (Patrik 2026-12-28 16:57-16:58: waiting does not get it done faster; apply improvements to the process): graph-coloured mega-batches (<=16, zero intra-batch code overlap where possible) built in parallel worktrees, constituent PRs disarmed, only batch PRs armed, batch CI/poll/land concurrent with split-on-fail bisect, superseded constituents closed and branches/worktrees cleaned, local=GitHub reconciled; no manual integrator order (`--no-speculative` opts out); auto-rebase on dev push DISABLED (manual `/rebase` only) — it re-ran full CI on every open PR per merge; CI push trigger is dev/main only (PR branches run via pull_request); run `bun run preflight` (changed-files format/lint gate, seconds) before every push so CI never finds format/lint failures; land batches format locally before push; a batch that flips a format/status from status-only to implemented must update the stale status assertions (unit + smoke) and dedupe TODO rows the union merge duplicated, in the batch branch before CI; land-all canonicalises TODO tables after every batch merge (clean textual merges duplicate rows too). Fewer, bigger PRs; partition by files; batch PRs reconcile ratchets in-batch, never raise baselines. **Batch #449/#450/#454/#466 (2026-12-28):** merge-artefacts gate also catches fused duplicate TS declarations/imports/exports/object keys/methods/cases, duplicate YAML/TOML keys, malformed TODO rows and repeated adjacent blocks (`scripts/merge-artefacts-code.ts`); `layouts.save` is idempotent for an identical blob and the client re-pushes only on a strictly newer timestamp with canonical-JSON dedupe (no 409 save loop); sheet View validates refs/zoom fail-closed, syncs zoom/mode only to the window showing that sheet, and offers custom zoom percent; backup/restore (`ops/backup.md`, pg_dump + sha256 manifest, fail-closed guards, drill) probes pg binaries honouring the passed env. **Even tranche 2 #476/#478/#486/#490/#494/#532 (2026-12-28):** sheet review mentions ignore plain emails/trailing punctuation (one canonical `parseMentions`), note conversion atomic, blank alt text flags; `db:push` refuses production (`scripts/db-push.ts`) and ensure-stack renders/installs/enables the daily backup timer; agent-slot claim refused exit 75 under overload (`DOCKFLOW_ALLOW_OVER_LOAD` overrides); language-pack plan: translations inside each resourcepack, no separate en/cs/sk packs; `user_email_lower_idx` unique `lower(email)` index + DB checklist 33/158.
- **No decorative window-control buttons** (Patrik 2026-12-28): the titlebar carries no close/minimise/maximise traffic-light or caption buttons in any profile — they do nothing a web app can honour, and rebinding them to panel/sidebar actions is worse. Titlebar contributions come only through the shell-element/toolbar registries; tab-area layout controls are separate and stay. Judgement rule, no string gate.
