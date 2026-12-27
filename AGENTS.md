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

- **Dependency choices: discuss first.** Before adding features, propose
  dependencies with trade-offs and ask. Never pick libraries unilaterally.
  Inherent deps of an explicit "add all" install are OK; flag them.
- Panels/apps are content-focused: **no secondary headers/toolbars inside
  panels**. Tools live in the titlebar via hook/contribution systems:
  toolbar registry (`src/lib/toolbar.ts`), context-menu contributions,
  keybinding registry (`src/lib/keybindings.ts`, rebindable), custom tooltips
  (`src/components/Tip.tsx`, never native `title=`), omnibar contributions
  (`useOmnibarContribution`).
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
  Document (+`document:<path>`, legacy `pdf:` aliases). Secondary panel area:
  native Dockview edge group, tabs draggable both ways, `mod+j`.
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
  `src/lib/color.ts`; `themeColorHex()` normalises for Monaco/xterm.
- Shell layout edit mode: element registry `src/lib/shell-layout.ts`,
  config persisted `general.shellLayout`; seeded from location settings
  until first edit.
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
- Clipboard: one API `src/lib/clipboard.ts` (write/read text/rich/image,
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
- Monaco crashes on short hex token colours (`#000`) — always normalise.
- Button-based cards/rows inherit `whitespace-nowrap shrink-0` — override
  with `min-w-0 shrink whitespace-normal` or text spills over neighbours;
  bare `grid` columns size to min-content — use `minmax(0,1fr)`.
- Scramjet SW: `URL.createObjectURL` doesn't exist in
  ServiceWorkerGlobalScope (stub before importScripts);
  `navigator.serviceWorker.ready`/`.controller` never settle/apply for
  the panel page outside scope `/scramjet/` — message
  `registration.active`.
- Right-clicking a non-active tab acts on the active panel (known limit).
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

## Verification

- `bun run build`, Biome check, `tsc --noEmit` before reporting done.
- Headless browser testing: `~/workspace/tools/pwtest/` (playwright-core +
  chrome-headless-shell) against `http://127.0.0.1:5173`; screenshot and
  measure geometry for visual fixes instead of guessing. Signed-out session;
  never use Patrik's credentials — test account only.
- Verify health local and from Mac before reporting recovery:
  `curl -s http://127.0.0.1:5173/api/health`.

## Maintenance log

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
