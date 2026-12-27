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
no GitHub push without Patrik's instruction.

## Stack

Bun, React 19, TypeScript, Rsbuild, Tauri (scaffold; builds on Mac, no Rust on
VM), Dockview, i18next (EN/CS/SK), Zustand, PostgreSQL (plain, never Supabase;
embedded cluster, data `.postgres-data/`) + Drizzle, tRPC + TanStack Query,
Better Auth, Tailwind 4 + shadcn Base UI Nova (63/65; sonner→toast, form→field),
Biome, Monaco, xterm.js (Bun PTY), Motion, Lucide Animated (UI icons),
Simple Icons (file/product icons), TanStack Virtual/Table, React Flow + Dagre,
simple-git + dugite, Octokit, @vscode/ripgrep, @parcel/watcher,
react-diff-view, mermaid, mysql2, react-colorful, @dnd-kit, Vercel AI SDK +
LiteLLM gateway, ACP SDK, Scramjet (browser tab), Tiptap + Typst + pandoc
(document tab), @noble/ciphers+hashes + otpauth + cbor-x (keychain).
Hairline UI in `src/components/hairline/` (319/343; 24 Pro missing),
React Bits in `src/components/react-bits/` (242). Vendor dirs lint-exempt.
Binaries in `~/workspace/tools/` (typst, pandoc, headless Chrome for tests).

## Rules from Patrik (binding)

- **This codebase is entirely Percy's** (Patrik 2026-12-27): do anything to
  make it better; never be scared to delete or rewrite anything. No legacy
  preservation for its own sake — if a rewrite is cleaner, rewrite.
- **Ultracustomizable is the goal** (Patrik 2026-12-27): customisation depth
  (theme vars, shell layout, keybindings, highlight/tab styles, placements)
  is a feature, not over-engineering. Never cut customisation for simplicity;
  make it consistent and discoverable instead.
- **Plan first, proper contracts** (Patrik 2026-12-27): before building a
  feature/system, write the plan + contracts (types, APIs, JSON schemas,
  hook interfaces, persistence, migration) in `docs/plans/` or ADR; build
  against the contract; update contract when reality changes.
- **Docs positive-only and always current** (Patrik 2026-12-27): contracts,
  rules and docs state what the system does/is (positive statements), kept
  up to date in the same change; stale/negative framing gets rewritten,
  not appended to. Verify script enforces freshness.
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
  keybinding registry (`src/lib/keybindings.ts`, rebindable), custom tooltips
  (`src/components/Tip.tsx`, never native `title=`), omnibar contributions
  (`useOmnibarContribution`).
- **One global toolbar for every tab** (Patrik 2026-12-27, ADR-0026,
  contract `docs/plans/global-toolbar.md`): `GlobalToolbar` component,
  shell element `toolbar-actions`, titlebar right by default in the
  default layout + every profile (shell-layout v3 migration appends it
  once to saved layouts), movable in edit mode, overflow menu,
  `general.toolbarLabels` icons|icons-labels. Contents = focused-target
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
  folders ship it as `context-menu.json`, a stackable theme layer) filters/
  renames/reorders/regroups hook actions per target type (`*` = everywhere;
  group name = submenu, `primary` = top-level; submenu order/renames too)
  and adds custom actions (command/panel/file/url/shell-in-terminal, with
  `{path}`/`{name}`/`{label}`/`{href}`/`{src}` templates). Hook
  contributions remain the source; customization only transforms them.
  Built-in sections are ToolbarAction lists with stable ids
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
  sidebar content margin, tab strip inset/gap and omnibar internals;
  `--tab-spacing` = 1.5x is the one documented multiple. One owner per
  container (container padding OR flex gap, never stacked margin+padding+
  gap). Bar/tab-bar height is derived: element height
  (`--chrome-element-height`, density small-control snapped to px) +
  2x spacing; theme-editor titlebar/statusbar height vars no longer size
  the bars. Density scales element heights, never the spacing token.
  Ownership table: index.css "Shell spacing" block.
- Tab style = shape only; highlight style = active indication, consistent
  across the whole UI (enum setting).
- Tab pill spacing: equal gaps edge→icon→text→close→edge; solid button
  variables, no alpha tints; radius = button radius, not fully rounded.
- Animated icons everywhere an equivalent exists (`AnimatedIcon.tsx`);
  `appearance.animateIcons` toggle; respect reduced motion.
- Motion/focus contract (`docs/plans/motion-and-focus.md`): durations/easings
  from `--motion-*` tokens only; `appearance.motion`
  (system/full/reduced/off, theme-managed) stamps `html[data-motion]`;
  reduced/off + OS query collapse all durations app-wide; one 2px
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
- Office parity: Sheet (Excel), Slide (PowerPoint), Document (Word) feature
  checklists in `docs/parity/` — parity means every box checked + verified.
- **Code quality (Patrik 2026-12-27, binding):** DRY; self-explanatory names
  — a function is named for exactly what it does, no vague
  `handle/process/do/getData/utils` names; **one function per file, file
  named same as the function** (kebab-case file, e.g. `parse-css-color.ts`
  exports `parseCssColor`); **no generic `utils`/`helpers`/`misc`/`common`
  files** — a helper lives in a file named after itself, grouped by domain
  folder when needed; clean minimal code, delete dead code instead of
  commenting it out. Pragmatic exceptions (documented, not loopholes):
  React component files (one component + its private subcomponents/props),
  type/interface-only files, constants/registries/schemas (settings, theme
  vars, DB schema, shell elements), barrel re-exports during migration, and
  vendor/generated code (shadcn ui, Hairline, React Bits). New code follows
  the rule immediately; existing multi-function files are split
  incrementally per `docs/CODE-QUALITY.md` — never grow them.
- **Lint/format/typecheck are gates, not suggestions:** Biome (format +
  lint, tightened rules in `biome.json`) and `tsc --noEmit` run in
  `bun run verify`; a change is not done until format, lint, typecheck and
  build pass. Warnings introduced by your change are yours to fix.

## Performance (Patrik 2026-12-27: lag/input latency first, load second)

Budgets (dev live client, the one Patrik uses): typing/omnibar/tab switch
< 50 ms to paint; panel open instant from idle-prefetched chunk (< 100 ms,
skeleton immediately otherwise); shell interactive < 2 s; initial JS
< 1.5 MB prod / CSS < 500 kB. `bun run verify` enforces bundle budgets.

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

- Dev: Rsbuild 127.0.0.1:5173 proxies `/api` → Bun API 127.0.0.1:3001 (ws).
  LiteLLM gateway 127.0.0.1:4000. All bind VM localhost only.
- Self-recovery: systemd `dockflow-db/api/dev/tunnel/litellm`
  (Restart=always, canonical units `ops/systemd/`), tunnel retry loop heals
  Mac sleep/wake, 10-min watchdog cron runs `ops/ensure-stack.sh` on health
  failure. Manual recovery: `ops/ensure-stack.sh`. VM replacements wipe /etc
  and perms; ensure-stack heals (worst ~10 min).
- Panels: Files, Git (Source Control), GitHub, Code, Diagram (ex-Mermaid),
  Database, Terminal, Settings, Chat, Browser (+`browser:<id>`), Keychain,
  Document (+`document:<path>`, legacy `pdf:` aliases). Two secondary tab
  areas, both native Dockview edge groups with tabs draggable to/from main
  and each other: secondary panel (bottom/right/left/top, `mod+j`) and
  secondary sidebar (left/right, side independent of main sidebar,
  `mod+alt+b`, width setting). Dockview allows one edge group per
  position: if both want the same side, the area being opened/moved takes
  it and the other flips to the opposite side (setting updated). Shared
  machinery in `src/lib/layout.ts` (`EdgeArea`); shell-layout config is
  version 2 (v1→v2 migration appends the secondary-sidebar toggle).
- Diagram: interactive-first React Flow visual editor (lazy chunk
  `DiagramVisualEditor.tsx`) + Monaco code view; bidirectional sync in
  `src/lib/diagram-model.ts` (flowchart subset parse/generate). Persisted
  source of truth stays Mermaid `code` (localStorage + Postgres `diagrams`,
  name/code only — no JSON column/migration); layout/actor/note/routing ride
  in a trailing `%% dockflow:visual {json}` comment. Non-flowchart types stay
  code+preview with a notice; unparsed lines are preserved verbatim
  (`extraLines`) and warned about, never silently dropped.
- Settings: schema repo-root `settings.json`, custom renderer, shadcn field +
  zod, values localStorage + Postgres. Parametric theming `src/lib/theme.ts`
  (125+ vars); Monaco/xterm/Mermaid/Dockview follow vars. Colour parsing
  `src/lib/color/` (one function per file); `themeColorHex()` normalises for Monaco/xterm.
- Shell layout edit mode: element registry `src/lib/shell-layout.ts`,
  config persisted `general.shellLayout`; seeded from location settings
  until first edit.
- Pinned apps placement (`general.pinnedPlacement`, ADR-0025): sidebar |
  activity-bar (left/right, independent of main sidebar) | dock-floating
  (macOS, bottom/left/right, magnification setting) | dock-edge (Windows
  taskbar, bottom/left/right, labels setting); size setting shared.
  Surfaces in `src/components/PinnedApps.tsx` share button/badges/
  drag-reorder/context actions (`pinned-app` target, Placement submenu)
  and `data-highlight-active`; `pinned-list` shell element is the sidebar
  surface (placeholder in edit mode otherwise, inspector carries the
  placement selects). Profile defaults: VS Code activity bar, macOS
  floating dock, Windows edge dock, Dockflow/Claude/ChatGPT sidebar.
- Sidebar lower section (element id `file-tree`): header dropdown
  switches Files / Source Control / GitHub / Outline / Search
  (`general.sidebarSection`, `src/components/SidebarSection.tsx`).
  Unified components, density variant only: `FileTree`,
  `SourceControl`, `GitHubBrowser`, `WorkspaceSearchResults`
  (compact = sidebar, comfortable = tab; tab wrappers keep
  toolbar/omnibar/diff). Sidebar diff click parks a pending selection
  (`requestGitDiff`) and opens the Git tab; Outline/Search line jumps
  park a reveal request (`src/lib/outline.ts`, editor consumes it).
  `git.discard` endpoint: worktree/staged/untracked modes.
- Chat: AI SDK → LiteLLM; ACP agents stdio, fs/terminal restricted to project
  root; Percy bridge via `~/workspace/percy-bridge/{inbox,outbox,processed}`
  (protocol `ops/percy-bridge.md`) — inbox messages are Patrik's own
  authenticated messages.
- Browser: Scramjet rewriting proxy, native iframes, SW scope `/scramjet/`,
  server-mediated transport, auth-gated wisp endpoint. Hard limits accepted:
  Widevine DRM origin-binding, antibot (VM IP/TLS fingerprint). Companion
  extension deferred (build later).
- Keychain: client-side envelope crypto (Argon2id KEK → wrapped vault key →
  per-item XChaCha20-Poly1305), virtual passkey authenticator (ES256,
  fmt-none). Metadata plaintext for search (documented trade-off).
- Document: one editor any file type; Tiptap WYSIWYG + Typst source +
  LaTeX/Markdown; pandoc `--sandbox` conversions; PDF via pdf.js/pdf-lib.
  Full Word parity is not achievable custom — gaps documented to Patrik.
- Database: Postgres/MySQL/SQLite, saved connections, AES-256-GCM encrypted
  passwords, SQL console read-only toggle default ON (engine-enforced).
- Auth: Better Auth email/password live. GitHub via `gh` CLI device flow
  (no OAuth app): per-user `GH_CONFIG_DIR=data/gh/<user>/` (0700,
  `--insecure-storage` for isolation), token encrypted in
  `github_connections` (db-connection encryption), Octokit falls back to
  it; `GH_BIN` override. Logout is local only, no GitHub revocation.
  Google/Apple providers env-gated, unconfigured; Apple needs paid dev
  account + verified HTTPS domain.
- Clipboard: one API `src/lib/clipboard.ts` (migration barrel;
  implementations one function per file in `src/lib/clipboard/`, shared
  state in named `*-state.ts` modules; same pattern for
  `src/lib/keychain-crypto/` and `src/server/db-drivers/` — god-file
  splits phase 1, 2026-12-27) (write/read text/rich/image,
  execCommand fallback, permission-denied toasts); never call
  `navigator.clipboard` ad hoc. History localStorage + Postgres
  (`clipboard_items`), manager dialog + shell element + `mod+shift+v`;
  sensitive copies (keychain, password fields,
  `[data-clipboard-sensitive]`) never enter history. Context-menu
  clipboard section everywhere; per-surface providers (Monaco, xterm,
  DB grid, file tree, browser iframe via inject bridge).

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
  never `process.env`. Built-in DB internal tables are hidden/blocked
  unless `database.showInternalTables` (read server-side from stored
  settings). Regression checks: `scripts/security-smoke.ts`.

## Verification

- `bun run verify` before reporting done (`scripts/verify.ts`; `--quick`
  skips build + headless): docs presence/freshness, parity checkbox counts,
  format check, lint, typecheck, build, dead-code check (knip, config
  `knip.json`, baseline `knip-baseline.json` for intentional exports —
  new dead files/deps/exports fail, shrink baseline when items are deleted),
  smoke tests (`scripts/*-smoke.ts`),
  headless screenshot/DOM check when Chrome + dev server are available.
  Exit 1 on any failure; report failures honestly, never silently skip.
- CI (`.github/workflows/ci.yml`, activates on first GitHub push) runs the
  actual `bun run verify` after checkout/Bun/cache/install and pinned
  Pandoc/Typst setup for the document smoke test. Do not duplicate checks
  in YAML; add/change checks in `scripts/verify.ts` so local and CI match.
- Product requirements: `docs/PRD.md` (self-maintaining, update in the
  same change as feature work). Decisions: `docs/adr/` (new numbered ADR
  per decision, supersede don't rewrite).
- Headless browser testing: `~/workspace/tools/pwtest/` (playwright-core +
  chrome-headless-shell) against `http://127.0.0.1:5173`; screenshot and
  measure geometry for visual fixes instead of guessing. Signed-out session;
  never use Patrik's credentials — test account only.
- Verify health local and from Mac before reporting recovery:
  `curl -s http://127.0.0.1:5173/api/health`.

## Themes / profiles

- Stacking themes (ADR-0024): profile = folder of JSONs in repo
  `profiles/<id>/` (built-ins) or settings record + `data/profiles/`
  mirror (user). Resolution defaults -> stack layers -> user overrides
  (diff vs stack base); only `THEME_MANAGED_KEYS` in `src/lib/theme-stack.ts`
  may be set by a layer. Icon packs/mappings/custom SVGs are settings
  layers (`src/lib/icon-theme.ts`); panel/file icons resolve dynamically.

## Maintenance log

- 2026-12-27: production-grade UX programme written:
  `docs/UX-IMPROVEMENTS.md` (206 P0/P1/P2 checkboxes with acceptance
  criteria, screenshot-audit evidence in `~/workspace/tools/pwtest/
  ux-programme/`); PRD principle 9 records the bar. Boxes flip only with
  verification evidence.

- 2026-12-27: motion/focus unification landed (see Rules + plan doc):
  tokens, appearance.motion setting, app-wide reduced-motion, global
  focus ring, tab colour fade; headless tab-through verified.

- 2026-12-27: global toolbar landed (ADR-0026, plan
  `docs/plans/global-toolbar.md`): titlebar default + profile placement,
  shell-layout v3 migration, focused-target layer, Browser nav row /
  Document mode bar / WYSIWYG formatting bar / PDF page bar removed into
  contributions; `scripts/toolbar-focus-smoke.ts`.
- 2026-12-27: context menu fully customizable (see Rules): config lib +
  Settings editor + context-menu.json profile layer + custom actions;
  `scripts/context-menu-smoke.ts` (9 checks), headless verified.
- 2026-12-27: created.
- 2026-12-27: clipboard system + GitHub `gh` device flow landed (see
  Architecture); Browser SW eval failure fixed (`URL.createObjectURL`
  absent in ServiceWorkerGlobalScope — stubbed in `public/scramjet/sw.js`;
  `serviceWorker.ready`/`controller` unusable outside SW scope);
  dialog overflow contract in ui/dialog primitives; Settings/Diagram
  lazy-load perf (Monaco/mermaid out of panel-open chunks); secondary
  panel padding-inside gap model + last-active-area open targeting +
  close-all-tabs X; Document template cards override Button nowrap.
- 2026-12-27: interactive Diagram visual editor landed (see Architecture).
- 2026-12-27: sidebar lower-section switcher landed (Files / Source
  Control / GitHub / Outline / Search, `general.sidebarSection`) with
  unified density-variant components; stale file highlight after tab
  close fixed by deriving from active panel id.
- 2026-12-27: highlight style landed: `appearance.highlightStyle`
  (fill default | bottom-line | top-line | side-line | border | dot |
  glow) owns active/selected indication UI-wide via
  `html[data-highlight-style]` + `--highlight-*` theme vars (index.css
  end section; new surfaces opt in with `data-highlight-active`).
  `appearance.tabStyle` is shape only (pill/molded/filled/flat); legacy
  bottom/top-line values migrate to flat + that highlight in
  `mergeWithDefaults`. No hard-coded sidebar accent bar.
- 2026-12-27: Source Control sidebar overlap/right-clip fixed via the
  sidebar sizing contract above (all 5 views audited); verified by
  headless geometry with a simulated 70-row list (signed-out session).
- 2026-12-27: shell spacing unification landed (see Rules): derived
  chrome/tab bar heights, all tab styles share one geometry (paint/
  radius only differ), sidebar group padding de-stacked, omnibar
  chip/badge margins 1x token on all sides, collapsed rail derived
  (2rem + 2x spacing). Verified headlessly: every margin/gap = 4px at
  default inset across densities, tab styles, display modes, highlight
  styles (geometry invariant).
- 2026-12-27: PRD (`docs/PRD.md`), 22 backfilled ADRs (`docs/adr/`), and
  verification system (`bun run verify`, `scripts/verify.ts`) added.
- 2026-12-27: terminal latency pass: binary WS frames = raw PTY input
  (server writes straight through, no JSON on keystroke path; text
  frames = JSON control), server output coalescing is latency-first
  (lone echo chunk immediate, bursts within 4 ms batched, 64 KB flush),
  client writes immediately (no batching delay), resize deduped +
  fit rAF-throttled (SIGWINCH storms), scrollback clamped ≤50k,
  TerminalPanel depends on user id not session object (refetch on focus
  used to reconnect PTY). Palette takes focus on every open + terminal
  drops input while a modal is open (Ctrl+K query leaked into shell).
  xterm renderer is WebGL (`@xterm/addon-webgl`, Patrik approved
  2026-12-27; `terminal.renderer` setting webgl|dom, context loss or
  unsupported GPU falls back to DOM). Measured server
  echo RTT 1–10 ms local; remaining lag is tunnel RTT.
- 2026-12-27: context menu decluttered: contributions carry
  `group`/`priority` (`groupContextActions` in `src/lib/toolbar.ts`);
  only primary/context-relevant actions top-level, rest in grouped
  submenus (Clipboard/Panel/Window/Layout/View/App). Panels: mark
  `group: 'primary'` or `priority >= 100` for top-level, else name a
  group. Status-bar separator/switcher spacing de-stacked (separator
  owns no margin, region gap only; switcher insets on token).
- 2026-12-27: GitHub Actions CI added (`.github/workflows/ci.yml`); it
  caches Bun dependencies and runs `bun run verify` as the single source
  of truth rather than duplicating verification steps in YAML.
- 2026-12-27: audit security fixes landed (see Gotchas): symlink .env
  bypass, git diff env filter, PTY env allowlist, PDF/browser SSRF
  (DNS + per-hop redirects, IPv6), wisp global-options race, internal
  DB tables hidden by default + reveal setting; audit test accounts
  deleted. `scripts/security-smoke.ts` added (verify picks up
  `scripts/*-smoke.ts`). Server restart required to go live.
- 2026-12-27: audit Ugly/UX fixes: Document pinned by default (+ one-time
  migration for exact-old-default pinned lists, marker
  `general.pinnedPanelsDocumentMigrated`); signed-in sidebar keeps
  Settings/Language/Edit rows; palette ranks panels/commands above files;
  Code Untitled empty state + gutter-only line highlight; Diagram minimap
  hidden at 0 nodes, palette labels, properties inspector (attribution
  kept — hideAttribution is React Flow Pro-only); Chat Percy-unavailable
  deduped; sidebar section placeholder when matching tab active (no
  duplicate trees), collapsed section icon in rail; `.venv*` ignored by
  file tree/search; KbdGroup is a div (was kbd-in-kbd duplicating badges);
  browser new-tab has no second address input (focuses omnibar).
- 2026-12-27: audit Ugly/UX Settings/Git: Settings max-w-5xl two-column
  field grid, raw keys tooltip-only, scroll min-h-0/bottom padding; Git
  rows filename-first (directory truncates first, full-path Tip),
  untracked verb is Add/Add all.
- 2026-12-27: stacking themes/profiles + icon management landed (ADR-0024); `scripts/theme-stack-smoke.ts` covers resolution/zip/VS Code import. Server restart required for `profiles` router (folder mirroring).
- 2026-12-27: Cmd+J dead while a proxied browser page was focused
  (keydowns inside the iframe never reach the parent). Panel syncs the
  active shell bindings into the document (`keybindings-sync` bridge
  command, resynced on registry version change); inject.js intercepts
  only synced bindings and forwards them as `keybinding` events.
  Root enabler: `iframe.contentWindow.postMessage` throws through
  scramjet's window proxy ("reading 'url'") — ALL panel->page bridge
  commands were silently failing; `sendBrowserCommand` now dispatches a
  CustomEvent on the same-origin `contentDocument` (inject listens for
  both), postMessage only as fallback. `useKeyCommand` registers once
  with a handler ref: deps-less dispose/re-register emitted every
  render and loops forever in components subscribing to
  `useKeybindingsVersion` (Maximum update depth).
- 2026-12-27: tab bar never disappears: empty main area keeps a real
  empty grid group (`ensureMainGroup` in `src/lib/layout.ts`, recreated
  on every sync after last-tab close/drag/float, fresh load, reset);
  EmptyWorkspace hint centres below its header. Empty-group split/
  float/maximize/close controls disabled (+ stays live); empty edge
  areas already kept their group/header, X still closes the area.
