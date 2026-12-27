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
Better Auth, Tailwind 4 + shadcn Base UI Nova (33 ui primitives in use; toast/field are the Base UI forms),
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
  spacing token. Ownership table: index.css "Shell spacing" block.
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
  KiCad PCB designer parity likewise: `docs/parity/kicad.md` (531 items),
  contract `docs/plans/kicad-editor.md`; Patrik approved the recommended
  stack (Clipper2, custom router, ngspice, three.js/OCCT) 2026-12-27.
  Slice 1 live: panel `kicad` schematic editor, s-expression parser with
  unknown-node preservation (`src/lib/kicad/`), built-in symbol library,
  connectivity/ERC/netlist, tRPC `kicad.*` auto-projected as MCP tools;
  verified by `scripts/kicad-smoke.ts`. Slice 2: PCB layout sub-editor
  (Schematic/PCB tabs) — board model + `.kicad_pcb` round-trip
  (`src/lib/kicad/board.ts`), footprint library, forward annotation
  preserving placement, placement/rotate/flip, 45° routing + vias, zones,
  Edge.Cuts outline, layer appearance, ratsnest, DRC (clearance/short/
  unconnected/courtyard/annular), `kicad.board.*` MCP tools.
  Fusion 360 CAD parity likewise: `docs/parity/fusion360.md` (718 items,
  planned 2026-12-27), contract `docs/plans/fusion360-editor.md`; kernel/
  solver/viewport/FEA/CAM dependency choices wait for Patrik.
  Blender 3D parity likewise: `docs/parity/blender.md` (715 items,
  planned 2026-12-27), contract `docs/plans/blender-editor.md`;
  renderer/kernel/physics/Cycles/`.blend`-bridge dependency choices
  (plan §7, D1–D7) wait for Patrik before any installation.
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
initial JS ≤ 2.6 MB raw / 700 kB gzip, CSS ≤ 550 kB raw / 80 kB gzip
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
- Settings: schema repo-root `settings.json` (sections General/Layout/
  Appearance/per-app; every field described; cleanup contract
  `docs/plans/settings-cleanup.md`), custom renderer, shadcn field +
  zod, values localStorage + Postgres, per profile. Renamed keys keep
  permanent read aliases (`src/lib/setting-key-aliases.ts`, migrated at
  every ingress by `migrateSettingKeys`); write current names only. Parametric theming `src/lib/theme.ts`
  (125+ vars); Monaco/xterm/Mermaid/Dockview follow vars. Colour parsing
  `src/lib/color/` (one function per file); `themeColorHex()` normalises for Monaco/xterm.
  Monaco: `--editor-*` vars default to shell var() chains (syntax rides the
  terminal palette; profiles set editor+syntax+`--font-mono` explicitly);
  `buildMonacoTheme` derives every chrome surface (widgets/minimap/
  scrollbars/brackets/diff/peek) from the palette, `useMonacoOptions`
  (font/density/motion) is the one options source for all Monaco surfaces,
  widget radius/shadow/font CSS in index.css. Re-derives on theme-stack,
  accent, density, highlight and <html> attribute changes.
- Shell layout edit mode: element registry `src/lib/shell-layout.ts`,
  config persisted `general.shellLayout`; seeded from location settings
  until first edit.
- Pinned apps placement (`general.pinnedPlacement`, ADR-0025): sidebar |
  activity-bar (left/right/top/bottom/hidden, independent of main
  sidebar) | dock-floating (macOS, bottom/left/right, magnification
  setting). The Windows taskbar is the bottom activity bar with
  `general.activityBarAlign: center`, `general.activityBarStartButton`,
  labels setting and `--activitybar-*` geometry — general options, no
  taskbar/edge-dock component (stored `dock-edge` migrates to
  `activity-bar-bottom`). Omnibar location `activity-bar` (replaced
  `sidebar`) renders the search field/button inside the pinned surface.
  Surfaces in `src/components/PinnedApps.tsx` share button/badges/
  drag-reorder/context actions (`pinned-app` target, Placement submenu)
  and `data-highlight-active`; `pinned-list` shell element is the sidebar
  surface (placeholder in edit mode otherwise, inspector carries the
  placement selects). Profile defaults: VS Code activity bar, macOS
  floating dock, Windows bottom activity bar (titlebar+statusbar hidden
  via `hiddenRegions`), Dockflow/Claude/ChatGPT sidebar.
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
  extension deferred (build later). Iframe permissions default-deny:
  sandbox `allow-scripts allow-same-origin allow-forms allow-popups
  allow-downloads`, `allow="autoplay; fullscreen"` only.
- Keychain: client-side envelope crypto (Argon2id KEK → wrapped vault key →
  per-item XChaCha20-Poly1305), virtual passkey authenticator (ES256,
  fmt-none). Metadata plaintext for search (documented trade-off).
  Page→vault requests go through the one shell-mounted
  `KeychainBridgeHost` (lazy chunk): source binds to a registered
  Browser iframe (`src/lib/browser-frame-registry.ts`), page identity is
  the panel-read proxied URL, rpId/autofill host validate against it
  (`src/lib/keychain-bridge-validation.ts`), user confirms every secret
  release, responses are origin-pinned. Contract:
  `docs/plans/browser-keychain-trust-boundary.md`.
- Document: one editor any file type; Tiptap WYSIWYG + Typst source +
  LaTeX/Markdown; pandoc `--sandbox` conversions. Processing is
  server-side (`document.pdf.*` pdf-lib ops + pdf.js text extraction,
  `document.typst.*` Tiptap↔Typst serialization; contract
  `docs/plans/server-processing-phase-1.md`); client keeps PDF
  rendering/search, redaction-box drawing + page rasterisation, and
  outline/plain-text UI derivation. Shared contract types:
  `src/lib/document-types.ts` (import-free, server-safe).
  Full Word parity is not achievable custom — gaps documented to Patrik.
- Database: Postgres/MySQL/SQLite, saved connections, AES-256-GCM encrypted
  passwords, SQL console read-only toggle default ON (engine-enforced).
- Auth: Better Auth email/password live. GitHub via `gh` CLI device flow
  (no OAuth app): per-user `GH_CONFIG_DIR=data/gh/<user>/` (0700,
  `--insecure-storage` for isolation), token encrypted in
  `github_connections` (db-connection encryption), Octokit falls back to
  it; `GH_BIN` override. Logout is local only, no GitHub revocation.
  Google/Apple providers env-gated, unconfigured; Apple needs paid dev
  account + verified HTTPS domain. Registration open; host access is
  the `user.host_access` flag (default false, read fresh per gated
  call): terminal/watch WS, files, git, database writes, ACP and
  gated MCP tools require it (`hostProcedure`,
  `src/server/host-access.ts`, contract `docs/plans/host-access.md`).
  Owner grants per account in Settings → Host access.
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

- Async ownership (ADR-0027, contract `docs/plans/async-ownership.md`):
  every save sequences through `createRevisionedSaveQueue`
  (`src/lib/save-queue/`, single-flight + coalescing + revisions +
  generation tombstone) — Document per document, Diagram per diagram
  key, Settings one shared queue (`settings-save-queue.ts`), Layout in
  App. Whole-record server saves accept `baseUpdatedAt` (CONFLICT when
  stale). Account epoch (`src/lib/account-epoch.ts`) guards async
  completions; settings/clipboard mirrors are per-account keys
  (`<base>:<userId|anonymous>`, legacy claimed once by first account).
  Vault epoch: lock/unlock/vault-change bump it, key+plaintext exist
  only in one epoch of one vault. Shell-layout instance ids are
  deterministic; applySettings reuses an unchanged layout object.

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
  `readBodyWithCap` (streaming counter, cancels producer at cap);
  `fetchUpstream` (`src/server/fetch-upstream.ts`) is the one upstream
  fetch — manual redirects, per-hop SSRF guard, `Authorization`/`Cookie`/
  URL userinfo stripped when a hop changes origin or downgrades
  https→http, declared content-length refused pre-read. Request bodies
  capped at the edge in `index.ts` (`capRequestBody`: auth 2 MB, chat
  32 MB, tRPC 64 MB, browser transport 96 MB); base64 uploads
  length-checked pre-decode (`decodeBase64WithCap`). SSRF guard
  classifies embedded-IPv4 IPv6 forms (mapped/compatible/NAT64/6to4/
  Teredo) by the embedded address. Clipboard item combined cap 2 MB,
  list byte budget 8 MB; ACP terminal output limit clamped 1 KB–4 MB
  with byte-counted tail. Checks: `scripts/streaming-caps-smoke.ts`.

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
  available. Contract: `docs/plans/test-floor.md`; new pure lib gets a
  unit test file in the same change.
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

## Autonomy & gates (research applied 2026-12-27; plan: `docs/plans/autonomy.md`)

- Bottleneck is verification/integration, not generation: deterministic
  gates first, LLM review second, human only for irreversible risk.
- Risk tiers (`bun scripts/risk-tier.ts` on your change): 0 docs-only
  auto-merge, 1 ordinary (agent review + skim), 2 schema/auth/deps/
  >25 files (human deep review), 3 gates/CI/secrets/AGENTS/ADR/frozen
  tests (human-only decision, agent drafts). Never edit gates, CI,
  `tests/acceptance/` or baselines to make your own change pass.
- Heavy commands (full typecheck/build/e2e) go through the semaphore:
  `bun scripts/heavy-gate.ts -- bun run typecheck` (max 2 concurrent;
  editing/reading unlimited). Parallel work claims a slot first:
  `bun scripts/agent-slot.ts claim <task> [--worktree]` — one agent =
  one slot/worktree/branch/port-block/schema; never share a checkout
  for parallel implementation; integrate serially, main stays green.
- Never weaken tests to pass: no added skip/retry/timeout inflation
  (`bun scripts/ci-classify.ts <log> --diff <patch>` detects it).
  Every bug fix lands with a regression test; new pure lib gets unit +
  property tests where an invariant exists.
- Ratchets only shrink (`scripts/ratchets.ts`: any/as/suppressions +
  this file's line count — adding a rule means deleting/pruning
  elsewhere; rule added only after the same mistake twice).
- Task briefs use `docs/templates/task-brief.md` (owned/forbidden
  globs, done-command, risk tier, budget, stop rule). Evidence bundle
  on completion: diff stat, tests run, screenshots where visual.

## Themes / profiles

- Stacking themes (ADR-0024): profile = folder of JSONs in repo
  `profiles/<id>/` (built-ins) or settings record + `data/profiles/`
  mirror (user). Resolution defaults -> stack layers -> user overrides
  (diff vs stack base); only `THEME_MANAGED_KEYS` may be set by a layer.
  Settings are per profile (`docs/plans/settings-per-profile.md`):
  snapshots in profile state, switch captures/restores, no tweak leakage.
  Icon packs/mappings/custom SVGs are settings layers (`icon-theme.ts`).

## Maintenance log

- 2026-12-27: ChatGPT profile exact-match rebuild (plan
  `docs/plans/chatgpt-profile.md`): exact dark/light surfaces
  (#212121/#171717/#2f2f2f, light #fff/#f9f9f9), 260px conversations
  sidebar as the one sidebar (shell sidebar + status bar hidden
  regions — `hiddenRegions` now honoured for sidebar in AppSidebar),
  768px column, 16px/1.75 messages, 24px user bubble, 28px inline
  composer pill (`chat.composerLayout` general setting, theme-managed
  with `general.startPanel`), Chat theme-var group in theme.ts +
  index.css defaults via `data-chat-*` hooks. Headless geometry/
  colour verified (sidebar 260 #171717, composer 768x62 r28 #2f2f2f,
  row 36/14/r10). Remaining deltas: titlebar+tabbar double header,
  account name in titlebar, model picker in composer, sidebar
  header/search/gateway footer content.

- 2026-12-27: settings cleanup (plan above): Layout section split from
  General, misnamed keys renamed with aliases, start-panel/sidebar
  labels current, grouped Settings nav + modified dots/counts +
  per-field reset. macOS profile hides omnibar/status bar, disables
  secondary panel/sidebar via `hiddenRegions` + `general.secondary*Enabled`.

- 2026-12-27: VS Code profile exact-match rebuild (plan
  `docs/plans/vscode-profile.md`, parity `docs/parity/vscode.md`):
  Dark/Light Modern layers, 48px activity bar/300px sidebar/35px
  title+tab bars/22px blue status bar, Codicon-like ui-icons,
  activity-bar top/bottom/hidden general placements, general theme
  vars (activity bar, tab top border, sidebar header, omnibar, bar
  heights); fixed sidebar painting over same-side activity bar and
  over horizontal bars. Headless geometry/colour verified.

- 2026-12-27: shell spacing junction de-stacked (Patrik screenshot,
  "the spacings have to match"): main-card gap + chrome padding measured
  2x at every junction (8px button-to-card / corner button-to-button vs
  4px button-to-window) and rail menu pitch was button+0 vs bar
  button+4px. One owner per junction now: bar height element + 1x with
  elements flush to the card-facing edge, sidebar column padding
  window-side 1x / card-side 0, rail width button + 1x, collapsed menu
  + toolbar + pinned + menubar + dock/activity gaps all 1x,
  `--chrome-element-height` floored at 24px (compact buttons overflowed
  the 21px element box), tab bar decoupled at element + 2x. Verified
  headless geometry at compact/comfortable/spacious + expanded sidebar:
  every measured spacing = 4px, pitch = button + 4px, account row on
  the statusbar band.

- 2026-12-27: shell corner junction fixed (Patrik screenshot):
  collapsed rail width = `--rail-button-size` (chrome element height,
  24px floor) + 2x spacing = statusbar height, rail buttons are that
  square (utilities-layer restatement beats `size-8!`), account avatar
  inset one spacing token inside its button with equal padding, main
  grid clip radius concentric with the card corner (card radius +
  half gap). Verified headless geometry + screenshot, compact and
  comfortable: card gap 4px to rail and statusbar, avatar margins
  equal to both window edges, account row on the statusbar band.

- 2026-12-27: CAD slice 2 (constraints solver): `CadConstraint` contract
  in `src/lib/cad-types.ts`, LM solver `src/lib/cad/solve-sketch.ts`
  (DOF/redundant/conflicting diagnostics, drag targets, driven
  dimensions), `cad.solveSketch` MCP tool + solve-before-recompute in
  `src/server/cad.ts`, panel constraint glyphs/list/dimension editing.
  27 fusion360 parity boxes flipped; smoke `scripts/cad-solver-smoke.ts`.
  API restart required for `cad.solveSketch`.

- 2026-12-27: context bus slices 3-5 + create-PR flow (contract
  `docs/plans/context-bus.md`, ADR-0030): Source Control GitHub section
  (`src/components/source-control/GitHubSection.tsx` — branch card with
  PR/checks/review, create-PR dialog push-first + commit prefill +
  labels/reviewers + draft-with-agent, send-failing-checks), per-hunk
  review (`HunkReview.tsx`, `git.hunks`/`git.applyHunk` server-derived
  single-hunk patches), branch-from-issue context action, composer
  @diff/@selection/@terminal/@page mentions + pending-message prefill,
  omnibar/palette (`mod+shift+p`)/toolbar create-PR + send-staged-diff
  actions. Server: `integrations.githubBranchPullRequest`/
  `githubRepoMeta`, create-PR labels/reviewers/dryRun, `git.pushBranch`/
  `branchCommits`, `context.capture` branch-diff. Pure helpers
  `src/lib/github-remote.ts` + `src/lib/diff-hunks.ts` (unit-tested);
  smoke covers scratch-repo hunk reject/accept. API restart required.

- 2026-12-27: Image slice 2 (painting core): selections/masks/gradient/fill/
  eyedropper/history/duplicate-merge-flatten/crop-resize-rotate-trim/
  adjustments/multi-format export/new-doc presets/zoom-pan, all server-side
  `image.*` (MCP auto-exposed), smoke `scripts/image-smoke.ts`. History is
  per-document JSON snapshots (30) beside the document in `data/image-docs/`.

- 2026-12-27: Document parity Font slice: subscript/superscript marks
  (Ctrl+= / Ctrl+Shift+=, mutually exclusive), font colour (standard
  palette + Automatic + custom react-colorful bar), Change Case submenu
  (pure `src/lib/document/change-case.ts`, unit-tested), all-caps /
  small-caps / hidden-text marks (Ctrl+Shift+A/K/H), clear-all-formatting
  command. Server Typst serializer/parser now round-trips doubleStrike
  (nested strike), highlight colour, subscript/superscript, textColour,
  allCaps/smallCaps/hiddenText. 4 parity boxes flipped (772 remain).

- 2026-12-27: MCP app API (docs/plans/mcp-app-api.md, ADR-0028):
  `src/server/mcp/` projects the whole tRPC router into MCP tools by
  introspection at `/api/mcp` (`@modelcontextprotocol/server` 2.6.0,
  promoted from transitive; mcp.* polling router excluded), UI-intent
  tools queue panel/command/toolbar actions for the client
  (`McpUiCommandHost` polls `mcp.pendingUiCommands`), state resources +
  workflow prompts, session-cookie or `DOCKFLOW_MCP_TOKEN` bearer
  (owner) auth, destructive/secret tools two-step confirmation-gated
  (token bound to user+tool+input). Chat search/call meta-tools, ACP
  `mcpServers`, Percy bridge payload consume it. Smoke:
  `scripts/mcp-smoke.ts`. Needs API restart + hard reload; set
  `DOCKFLOW_MCP_TOKEN` in `.env` for headless agents.
- 2026-12-27: UX P0 phase 1 (docs/plans/ux-p0-phase1.md): empty
  workspace is a welcome launchpad + persistent setup checklist
  (`SetupChecklist`, localStorage), one `<main id="main-content">` +
  skip link, `html lang` follows i18n, integer type scale via
  `--text-*` tokens (12/13/14/16/20/24 at 14px root), 24px button
  target floor. Headless audit: lang en, 1 main, sizes 12/13/14/24.

- 2026-12-27: test floor landed (see Verification): 63 unit tests +
  headless flow tests wired into verify. Unit tests caught pinned-
  placement keys missing from `THEME_MANAGED_KEYS` (profile pinned
  defaults were silently dropped by stack resolution/import) — fixed.
- 2026-12-27: browser/keychain trust boundary (code-review criticals 1, 2,
  14): iframe sensitive permissions default-denied; bridge command ids
  random, results/events origin+source bound, no `'*'` postMessage
  anywhere in the bridge/inject/passkey script; keychain bridge moved
  from KeychainPanel to shell-mounted KeychainBridgeHost with frame
  registry binding, registry-URL page identity, rpId registrable-suffix
  validation, autofill exact/page-subdomain matching with public-suffix
  set (github.io tenants isolated), confirmation before secret release;
  credentials-request relay wired end to end (inject rebuilds
  PublicKeyCredential shape). `scripts/keychain-bridge-smoke.ts`.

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
- 2026-12-27: omnibar Global/mode pill actually inset 1x token on all
  sides: painted pill is an inner span (bar height - 2x spacing) inside
  the 24px target-floored button, bar fully rounded so radii are
  concentric (differ by exactly the inset); verified headlessly
  (inset/gap/badge = 4px). No h-6/h-7 on chip/submit — chrome-bar
  button sizing forces those to full element height.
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
- 2026-12-27: hand-mirrored tRPC clients deleted (browser/document/pdf/
  keychain structural clients + casts); panels use the inferred
  `useTRPCClient()` and domain types derive from `RouterInputs`/
  `RouterOutputs` (`src/lib/trpc.ts`). Server opaque-JSON inputs
  (layouts/settings/profile layers/document doc/chat parts/db cell
  values) validate via bounded-JSON zod schemas
  (`src/server/bounded-json.ts`, smoke `scripts/bounded-json-smoke.ts`);
  contract in `docs/plans/typed-trpc-boundaries.md`. `document.convert`
  returns uniform `{format, text, dataBase64, bytes}` (nulls included).
  API restart required for server input changes.
- 2026-12-27: async ownership landed (ADR-0027): revisioned save queue
  (Document/Diagram/Settings/Layout), baseUpdatedAt preconditions,
  per-account settings/clipboard mirrors + account epoch, vault lock
  epoch + clear-on-vault-change, deterministic shell ids + layout
  identity reuse, first-settings-change-after-sign-in syncs.
  `scripts/async-ownership-smoke.ts` 30/30. API restart required for
  server preconditions.
- 2026-12-27: server-processing phase 1: pdf-lib ops, pdf.js text
  extraction and Tiptap↔Typst serialization moved client -> server tRPC
  (`document.pdf.*`, `document.typst.*`, `compileTypst` pageSetup);
  `src/lib/document-pdf.ts`/`document-typst.ts` deleted, pdf-lib out of
  the client bundle. Contract `docs/plans/server-processing-phase-1.md`.
  API restart required.
- 2026-12-27: Monaco styling unified with shell (derived theme + shared
  options + widget CSS + per-profile editor/syntax/mono-font vars).
- 2026-12-27: panels B polish (Chat/Browser/Keychain/Document/Diagram/
  Settings): shared `PanelLoading` (labelled skeleton) + `PanelError`
  retry in `PanelStates.tsx`, adopted across those panels; Keychain
  load errors surface with retry, Document open errors retry in place,
  Settings empty-search clear action + signed-out sign-in button,
  Diagram loading deduped/i18n, lazy-panel fallback shows its label.
- 2026-12-27: panels A polish (Files/Git/GitHub/Code/Terminal/Database):
  `PanelLoading` labelled loading + `PanelError` retry everywhere;
  Terminal connecting/disconnected badge with Reconnect + shared
  sign-in state; Database tables-list error surfaces (never "No
  tables"), search/filter-aware empty states with clear actions;
  GitHub connection-check errors distinct from not-connected; Files
  empty project offers New file/folder; clean-tree + no-commits states.
- 2026-12-27: code-review criticals 3-5 fixed: read-only SQL is
  single-statement engine-enforced (PG extended protocol, MySQL
  dedicated no-multi-statements connection, SQLite readonly
  connection); built-in raw SQL runs under restricted `dockflow_panel`
  role with internal tables revoked unless owner+setting reveal;
  `data/`/`.git/`/`.postgres-data/` refused by file/document/pdf/ACP/
  git/search/watcher surfaces and `data/` gitignored;
  `generatePassphrase` multi-byte rejection sampling (948-word list).
  Smoke: security-smoke sections 7-10, keychain-smoke passphrase.
  Server restart required to go live.
- 2026-12-27: repo selector landed (`docs/plans/repo-selector.md`):
  shell element `repo-selector` first in status bar (shell-layout v4
  migration), dropdown over workspace folders + `data/repos/` clones +
  ALL user GitHub repos (paginated `repos.mine`) + public search
  (`repos.search`); uncloned -> clone & open / open in GitHub tab.
  Active repo per account in `data/active-repo/<userId>.json` + recent;
  `src/server/active-repo.ts` resolves the root Files/Git/new terminals
  use (`workspace-path.ts` root param; `data/` internal only in the
  Dockflow root, `.git/` + env refused everywhere). GitHub selection
  follows `activeRepo.fullName` / `githubRepoRequest` in the store.
  Smoke `scripts/repo-selector-smoke.ts`. API restart required.
- 2026-12-27: Illustrator-parity vector editor planned (plan only):
  `docs/parity/illustrator.md` (714 boxes, 28 sections) +
  `docs/plans/illustrator-editor.md` (panel contract `illustrator`,
  scene-graph/appearance/live-effect model, latency tiers T0-T3,
  dependency options awaiting Patrik's picks: renderer, scene graph,
  boolean kernel, PDF/EPS interpreter + licence, AI=PDF strategy,
  HarfBuzz shaping). No implementation/deps until picks land.
- 2026-12-27: Photoshop parity plan only: `docs/parity/photoshop.md` (602 items, 0 checked) + `docs/plans/photoshop-editor.md` (panel `image`, tile server model, latency tiers, dep options D1-D9 awaiting Patrik). No implementation/deps.
- 2026-12-27: shell polish audit (headless, 4 sizes + 6 profiles +
  palette/menus/dialog, `~/workspace/tools/pwtest/shell-polish/`):
  `--shell-spacing` floors at 4px so flush profiles (`--main-inset: 0`)
  keep chrome padding/gaps; sidebar Language value sits with its label
  + chevron; empty-state buttons unified + balanced copy; statusbar
  git text sheds under 720px. Boxes in `docs/UX-IMPROVEMENTS.md` §11.
- 2026-12-27: GitHub client slice 1 (`docs/plans/github-client.md`,
  `docs/parity/github.md`): repos paginated to completion (was
  per_page:10 truncation), repo detail tabs (overview/README, files,
  branches, commits, issues, PRs, Actions, releases), issue/PR
  view+comment+create+merge, notifications, search; all in-app,
  external open only via explicit "Open in browser tab"
  (`openBrowserTab`); markdown github.com links route in-app
  (`src/lib/github-route.ts`), other links to Browser tab. Server
  `src/server/github.ts` Octokit + device-flow token; API restart
  required for new procedures. Smoke `scripts/github-smoke.ts`.
- 2026-12-27: setup state (IMPROVEMENTS P0 #1, contract
  `docs/plans/setup-state.md`): public `setup.status` tRPC query
  (`src/server/setup.ts`, facts degrade to unknown, provider keys
  presence-only) drives the empty-workspace checklist (account/GitHub/
  AI steps complete from server state) and the `setup-status` shell
  element (status bar default, shell-layout v5 migration, attention
  badge + checklist dialog). Smoke `scripts/setup-status-smoke.ts`.
  API restart required for the new router.
- 2026-12-27: sync-status shell element (IMPROVEMENTS P0 #2 element,
  contract `docs/plans/setup-state.md`): `src/lib/sync-status.ts`
  saved/syncing/offline/conflict fed by layout + settings save queues
  in App.tsx and online/offline events; CONFLICT maps distinctly.
  Status bar default, shell-layout v6 migration. Backup/restore +
  production serving from P0 #2 remain open.
- 2026-12-27: perf budget unified (IMPROVEMENTS P0 #3):
  `scripts/perf-budget.ts` is the one budget source (initial JS/CSS
  raw+gzip, latency ms, heavy-editor code signatures); verify measures
  initial chunks from dist/index.html references (not substring leak
  matching) and runs `scripts/latency-check.ts` headless medians
  (palette keystroke/tab switch/panel open vs 50/50/100 ms, fail past
  4x). AGENTS/PRD numbers point at the budget file.
- 2026-12-27: prefetch policy (IMPROVEMENTS P0 #4):
  `general.prefetchStrategy` pinned (default) / recents / all / off;
  pure selection in `src/lib/prefetch-policy.ts` (unit-tested, heavy
  editor chunks deferred last + extra idle rounds unless 'all');
  hover/focus on pinned apps calls `prefetchPanel` immediately.
- 2026-12-27: Document parity pass: 32 audit flip-candidates verified
  (13 full/19 partial/0 missing), 12 boxes flipped in
  `docs/parity/document.md` (777 remain). Landed: autosave interval
  setting, Word margin presets (per-side/mirrored) + 7 paper sizes via
  Typst preamble rewrite, template gallery search/categories/previews,
  word-count dialog (status click needs `ToolbarStatusItem.onSelect`),
  highlight palette + custom colour, double-strike mark, table grid
  picker, WYSIWYG zoom 10-500% (localStorage). Typst serializer drops
  highlight colour + doubleStrike — widen serializer + server paper
  contract next.
- 2026-12-27: GitHub parity slice 2: review submission + pending
  reviews + request reviewers + inline review comments/replies, gists
  (list/detail/CRUD/star/fork/revisions/embed), orgs/teams (profile,
  members/roles, invitations, outside collaborators, team CRUD/members/
  repo permissions), discussions (GraphQL categories/list/detail/create/
  edit/comments/replies/mark answer), security alerts (dependabot/code/
  secret scanning list/detail/dismiss, unavailable state). Routes:
  gists/gist/orgs/org/discussion + repo discussions/security tabs.
  Smoke `scripts/github-smoke.ts` 18/18. API restart required to go live.

- 2026-12-27 Illustrator slice 1: WebGPU scene renderer, paths/shapes/text (HarfBuzz server shaping), Clipper2 booleans/offset server-side, SVG import/export, panel + MCP tools via `illustrator` tRPC router; deps `clipper2-wasm`, `harfbuzzjs`.

- 2026-12-27 Slide slice 1: custom canvas editor panel (`slide`, pinned),
  deck model `src/lib/slide-model.ts`, server `presentations` tRPC router
  (CRUD + pptx import/export via PptxGenJS/JSZip in
  `src/server/slide-pptx.ts`; MCP tools automatic), Postgres
  `presentations` table (internal), localStorage mirror, present mode.
  Contract `docs/plans/slide-app.md`; smoke `scripts/slide-smoke.ts`.
  Deps added: `pptxgenjs`, `jszip` (Patrik-approved stack). API restart
  required to go live.
- 2026-12-27 Slide slice 2: layouts/themes/sizes
  (`src/lib/slide-layouts.ts`), pure ops (`src/lib/slide-operations.ts`),
  shape/table/chart rendering + format inspector
  (`src/components/slide/`), transitions + entrance animations + hidden
  slides/shapes + tables + charts + rich text + hyperlink/alt-text +
  footer/date/number in the deck model (zod prefaults keep slice-1 decks
  parsing), pptx round-trip for all of it incl. notes (transition/timing
  XML injected post-PptxGenJS; first `p:cNvPr` is the shape-tree group —
  shape order starts at the second), sorter/zoom/grid/find-replace/
  undo-redo, F5 present. Smoke `scripts/slide-smoke.ts` covers round-trip
  + legacy-deck defaults. API restart required to go live.
- 2026-12-27 Blender slice 1: `blender` panel, three.js WebGPURenderer
  viewport (WebGL capability fallback, identical scene), orbit +
  transform gizmo + click select, outliner/properties sidebar, server
  scene document (`blender_scenes`, db:push required) with operator
  mutations (add/update/duplicate/delete object), server glTF
  import (.gltf/.glb, asset kept for viewport geometry) + export
  (primitives as indexed meshes, cameras), MCP tools auto-projected
  as `dockflow_blender_*`. Smoke `scripts/blender-smoke.ts`.
- 2026-12-27 Blender (3D Model) slice 2: edit mode + mesh modelling.
  Editable `BlenderMesh` (shared vertices, polygon faces) on objects,
  materialised from primitives (`src/lib/blender/primitive-mesh.ts`);
  operators in `src/lib/blender/mesh-operators.ts` executed server-side
  via `blender.meshOperator` (extrude region/individual, inset,
  subdivide, poke, triangulate, bridge, delete, flip/recalculate
  normals, merge by distance, proportional transform, smooth, mirror,
  shade smooth) + `blender.meshStatistics`, auto-MCP. Panel: Tab
  object/edit, 1/2/3 vertex/edge/face picking, overlay, Mesh toolbar,
  sidebar parameters/statistics; edited meshes export via glTF.
  API restart required to go live.

- 2026-12-27 Panel display names: `blender` panel shows as **3D Model**,
  `kicad` as **PCB**, `illustrator` as **Vector** (EN; CS/SK Vektor /
  3D model / PCB), `image` already **Image** — generic names like CAD /
  Slide / Document. Internal ids, routers, tables and file names keep the
  parity-target names.
- 2026-12-27 Image/Vector panel icons: Image uses custom animated
  picture glyph (`src/components/ImagePanelIcon.tsx`, frame+sun+mountain,
  sun rises on ancestor hover; lucide-animated has no Image), Vector uses
  animated PenTool (bezier pen). Registered as `image`/`pen-tool` in
  panel-icons (animated + static packs), so icon-theme mappings, pinned,
  tabs and palette all resolve them. Static pack also gained missing
  `presentation`.
- 2026-12-27 CAD slice 1: `cad` panel, sketch+extrude feature program
  (`src/lib/cad-types.ts`), OCCT kernel worker (`ops/cad/kernel.py`, OCP
  in `~/workspace/tools/cad-venv`; install with TMPDIR/pip-cache under
  `~/workspace/tools/` — `/tmp` is 512 MB), `cad.*` router + MCP tools,
  STEP AP214 import/export, mass properties, three.js viewport.
  `cad_designs` table (internal). Smoke `scripts/cad-smoke.ts`.
  ADR-0029. API restart required to go live.
- 2026-12-27 Panel renames: Files -> Explorer, Git -> Source Control,
  GitHub -> Repository (display names only, EN/CS/SK; internal ids
  `files`/`git`/`github` unchanged; GitHub client stays separate).

- 2026-12-27 Music app plan+prep only: `docs/parity/music.md` (488 boxes,
  Spotify + Apple Music parity and more) and `docs/plans/music-app.md`.
  Patrik decisions: library lives on client device (FSA/Tauri, handles
  never leave device, transient-byte server analysis, local playback,
  owner-device relay) and/or server DB/storage (Postgres catalogue +
  content-addressed objects), unified source abstraction + track
  locations + resolver, migration both ways; full catalogue search any
  song (MusicBrainz/Discogs/Deezer/iTunes, LRCLIB/Genius lyrics,
  diacritics-insensitive, CZ/SK first-class), free-provider
  stream/download, paste-magnet/YouTube-link acquisition pipeline
  (quarantine -> probe -> match -> enrich -> import to either
  residency; rights attestation, user responsibility, no DRM/piracy
  index), YouTube auto-match + embed. Acceptance: Yzomandias found
  with metadata/lyrics/YouTube sources. Dependency options D1–D16
  (adds yt-dlp, torrent client, catalogue/lyrics providers); no
  implementation/deps until Patrik picks.
- 2026-12-27 Video player plan+prep only: `docs/parity/video.md` (474
  boxes, VLC parity and more) and `docs/plans/video-player.md` (panel
  `video` contract, server ffmpeg direct/remux/audio-transcode/
  transcode/burn-in decision matrix from client capability probe,
  HLS fMP4 + MSE delivery, subtitle pipeline, library/queue/jobs data
  model, `video.*` tRPC auto-projected as MCP tools, dependency options
  D1–D7 with recommendations, 7 slices). Verified: system ffmpeg/ffprobe
  9.1 on VM (GPL build, x264/x265/SVT-AV1/libass/libbluray), no /dev/dri
  so CPU-only encode — 4K transcode slower than realtime, ladder +
  pre-transcode + segment cache design. No implementation or deps
  until Patrik picks D1–D7 (load-bearing: D1 hls.js vs Shaka, D2 ffmpeg
  distribution/licence, D4 JASSUB ASS renderer).
- 2026-12-27 Music slice 1 live in code (recommended defaults): panel
  `music`, catalogue MusicBrainz+Deezer+iTunes merged/deduped
  diacritics-insensitive, LRCLIB lyrics, library client-device or
  server-DB residency, WebAudio playback, acquisition magnet (aria2,
  seeding off) / YouTube (yt-dlp ~/workspace/tools/music) / HTTP
  free-provider into data/music/objects, range streaming, rights
  attestation host-gated. Smoke verifies Yzomandias live. API restart
  + hard-reload to go live; ensure-stack should reinstall aria2/yt-dlp
  after VM replacement (TODO).
- 2026-12-27 Sheet slice 1: panel `sheet` (Univer presets/sheets-core,
  Patrik-approved; install risk-flag explicitly approved by Patrik),
  server formula engine `src/server/sheet-calc.ts`, xlsx import/export
  via ExcelJS `src/server/sheet-xlsx.ts`, Postgres `sheet_workbooks`,
  `sheet.*` tRPC auto-projected as MCP tools, host-gated workspace
  .xlsx open/save. Contract `docs/plans/sheet-app.md`, smoke
  `scripts/sheet-smoke.ts`. API restart + db:push + hard-reload to go live.
- 2026-12-27 Video slice 1: panel `video`, Shaka Player 5.4 (HLS+DASH+
  DRM one engine; hls.js rejected as HLS-only) + JASSUB 2.5 libass WASM
  ASS subtitles (ass.js rejected: main-thread collapse on heavy ASS),
  comparison documented in `docs/plans/video-player.md`; Patrik
  explicitly approved proceeding past the install execution-risk flag.
  Server `src/server/video.ts`: ffprobe, direct/remux/audio-transcode/
  transcode decision from client capabilities, Range direct stream,
  ffmpeg HLS fMP4 segment cache `data/video-cache/`, WebVTT/ASS
  subtitle endpoints, `video.*` tRPC auto-projected as MCP tools,
  host-gated. Smoke `scripts/video-smoke.ts` all ok. API restart +
  hard-reload to go live. Gotcha: ffprobe reports MKV and WebM both as
  "matroska,webm" — extension disambiguates the direct-play decision.
- 2026-12-27 Vector slice 2 (appearance + colour, parity §7-9, 22 boxes):
  document model v2 (`src/lib/illustrator/model.ts`, v1 migrates on load)
  with appearance stacks (multiple fills/strokes, solid/linear+radial
  gradient/pattern paints, per-item opacity/blend/visibility), full stroke
  style (weight/cap/join/miter/dash/align/arrowheads), global/spot swatches
  + tints, graphic styles, recent colours, Colour Guide harmonies,
  HSB/CMYK/Lab readouts + contrast (`colour.ts`, `appearance.ts` pure ops
  shared panel/renderer/SVG/server). Renderer paints stack bottom-to-top
  in blend batches (WebGPU multiply/screen/darken/lighten exact,
  overlay/hue-family approximate; Canvas2D exact). SVG defs + stacked
  paths + `<metadata>` swatch/style round-trip. Server `illustrator.*`
  gains recolor/remapColors/harmony/usedColors/addUsedColorsToSwatches/
  deleteUnusedSwatches (auto-MCP). Eyedropper tool, fill/stroke proxy,
  X/D// shortcuts. Smoke extended, all ok.
- 2026-12-27 Window controls functional + themed (Patrik: "doesnt do
  anything", off-theme): traffic lights/Windows buttons close panel /
  toggle sidebar / maximise-restore, hover glyphs, Tip tooltips with
  shortcuts, aria-pressed, close/maximise muted+explained with no panel
  open. Colours/size/gap are `--window-control-*` theme vars (defaults
  chain destructive/warning/success; registered in `lib/theme.ts`), dot
  painted inside the 24px hit area at exact size+gap pitch. Sidebar
  toggle uses shell accent + pressed state. No profile special cases.
- 2026-12-27 Dock customisable + styling engine inventory (Patrik:
  dock as customisable as target systems and more, floating too
  high): `docs/STYLING-ENGINE.md` = interface inventory (Dockflow/
  macOS/Windows/VS Code/Claude/ChatGPT anatomy + dock/taskbar/
  activity-bar parameter comparison) then shared styling-engine
  checklist (92 checked / 137 open, checked = named existing
  parameter). Dock: position incl. top, align, edge offset from
  window edge only (was statusbar height + gap, floated a bar too
  high), size 16-128, magnification scale, auto-hide, labels,
  running-indicator + settings toggles (`general.pinnedDock*`,
  theme-managed), `--dock-*` material vars registered in theme
  editor, right-click Dock submenu, macOS profile pins behaviour +
  material as data. No profile special cases.
- 2026-12-27 SSH-first hosts slice 1 (Patrik: configure everything,
  switch host via select): contract `docs/plans/ssh-hosts.md`.
  Registry `ssh_hosts` + `user_active_host` (null = Local default),
  transport = system OpenSSH (`src/server/hosts/`: parse-ssh-config,
  ssh-args, run-on-host, active-host, port-forwards; BatchMode, argv
  only, imported hosts connect via alias so ProxyCommand/agent apply).
  `hosts.*` tRPC host-gated (list/create/update/delete/import/test/
  setActive/exec/listDir/readFile/writeFile/forwards) auto-MCP.
  Terminal WS routes to `ssh -tt` on remote selected host.
  `host-switcher` shell element (status bar first, layout v7
  migration) + manage dialog. Next slices route Explorer/git/repos/
  watch/DB/document/music/video/ACP through run-on-host.
- 2026-12-27 LSP slice 0+1 live (contract `docs/plans/lsp.md`,
  ADR-0031 Accepted; Patrik approved native Monaco client +
  `vscode-languageserver-protocol` types): server host
  `src/server/lsp/` (one process per user/workspace/server, initialize
  once, document registry, push+pull diagnostics cache, applyEdit
  broker for closed files), TypeScript via project/bundled
  `tsc --lsp --stdio`, editor native `MonacoLspClient` over
  `/api/lsp/ws` (file-URI models, cross-file definition opener,
  built-in TS worker retired, `lsp.enabled` setting), agents via
  `lsp.*` tRPC auto-MCP (servers/restart/diagnostics/hover/
  definition/typeDefinition/implementation/references/symbols/
  workspaceSymbols/completion). Verified `scripts/lsp-smoke.ts`.
  Monaco lowercases didOpen URIs: registry identity is
  case-insensitive, canonical URI stored. Next: slice 2 rename/code
  actions/formatting/Problems panel, slice 3 registry breadth +
  managed installs, slice 4 SSH spawn.
