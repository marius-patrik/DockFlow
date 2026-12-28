# Maintenance log (moved from AGENTS.md, autonomy phase 2 split)

- 2026-12-27 autonomy: golden eval runner (`scripts/golden-eval.ts`) — validates/aggregates `docs/eval` results (20 tasks × 3, must-not regression, >10% drop), appends `docs/eval/runs.md`; unit tests 5/5.
Append-only history of what landed, newest last. Rules live in
`.agents/AGENTS.md`; this file is evidence, not instructions —
do not load it as context unless tracing when something changed.

## Maintenance log

- 2026-12-27 autonomy item 15: failure recovery (`scripts/failure-recovery.ts`) — transient/model-fixable/permanent/budget classification, capped backoff, changed-approach rule, validated dead-letter records; unit tests + autonomy-smoke checks.
- 2026-12-28: Passkeys implemented (`@better-auth/passkey@1.7.32`,
  env `PASSKEY_RP_ID`/`PASSKEY_ORIGIN`, off until set): server plugin
  + rate limits, `passkey` table (db:push on merge), client plugin,
  sign-in button + conditional-UI autofill + TOTP-step alternative,
  Sign-in security dialog list/add/delete. Unit 9/9, bun-build ok
  server/client/dialog; virtual-authenticator headless owed.

- 2026-12-27: Music slice 8 internet radio: `music_stations` table
  (db:push on merge), Radio Browser directory search/browse
  (name/country/genre/language), custom station URLs with PLS/M3U
  resolution, favourites + recently played, same-origin SSRF-guarded
  stream proxy for Icecast/Shoutcast (HLS direct), ICY now-playing
  polling; `music.radio*` auto-MCP, pure `src/lib/music-radio.ts`,
  verified `scripts/music-radio-smoke.ts` + live directory search.
  5 parity boxes flipped (68 checked / 420 open).
- 2026-12-27: Document parity Font slice: run-level font family
  (recent/theme/server-installed picker + custom entry), font size
  (Word list + arbitrary pt, Ctrl+]/Ctrl+[ grow/shrink), underline
  styles (single/double/dotted/dashed/wavy) + underline colour, as
  `characterFormat` mark attrs (`src/lib/document/character-format.ts`,
  pure + unit-tested); server Typst serializer/parser round-trips
  `#text(font:/size:/fill:)` + `#underline(stroke:)` (wavy renders
  densely-dotted with a round-trip marker). 5 parity boxes flipped
  (31 checked / 758 remain).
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
- 2026-12-27: Document parity Paragraph slice: line spacing
  (multiple/exact/at-least), space before/after + add/remove toggles,
  indent steps (Ctrl+M/Ctrl+Shift+M) as paragraph/heading node attrs
  (`src/lib/document/paragraph-format.ts`, pure + unit-tested); server
  Typst serializer/parser round-trips them via par/block wrappers
  (at-least approximates exact in Typst). 4 parity boxes flipped
  (20 checked, 769 remain).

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


Older entries: `docs/maintenance-log-archive.md`.
- 2026-12-27 Video slice 2: ABR ladder, burn-in, deinterlace/adjustments, snapshot/storyboard.
- 2026-12-27 Music slice 2 (queue/playlists, slot-6 worktree):
  `music_queue` table (per account, item snapshots so catalogue
  previews queue, context label, shuffle/repeat; internal-table
  guard), `music.queue/setQueue` + playlist rename/delete/duplicate/
  setPlaylistTracks/addToPlaylist (owned-id validation) auto-MCP.
  Pure queue ops `src/lib/music-queue.ts` + smoke
  `scripts/music-queue-smoke.ts` (19 checks). Panel: playlists
  sidebar + detail, queue view (drag/button reorder, jump, dedupe,
  shuffle-in-place, save-as-playlist), play-next/append from library
  + catalogue, transport next/prev/shuffle/repeat (panel + toolbar),
  auto-advance on ended, debounced queue persistence. Views in
  `src/components/music/music-queue-playlist-views.tsx`. EN/CS/SK.
  14 parity boxes flipped (17/467 remain open). Needs `music_queue`
  table created + API restart on merge.
- 2026-12-27 LSP slice 0+1 live (contract `docs/plans/lsp.md`, ADR-0031
  Accepted; native Monaco client + `vscode-languageserver-protocol`
  types): server host `src/server/lsp/` (one process per
  user/workspace/server, initialize once, document registry, push+pull
  diagnostics, applyEdit broker for closed files), TypeScript via
  project/bundled `tsc --lsp --stdio`, editor `MonacoLspClient` over
  `/api/lsp/ws` (file-URI models, definition opener, built-in TS worker
  retired, `lsp.enabled`), agents via `lsp.*` tRPC auto-MCP.
  Verified `scripts/lsp-smoke.ts`. Monaco lowercases didOpen URIs:
  registry identity case-insensitive, canonical URI stored.

- 2026-12-27: Styling material/a11y slice (STYLING-ENGINE §D/§E/§I/§K):
  `appearance.material` presets flat/acrylic/mica/vibrancy/liquid-glass
  as `--material-*` var bundles, reduce-transparency + increase-contrast
  switches (settings + OS media), forced-colours mapping, scrollbar/link/
  pressed/drag/drop/tooltip/font-feature/per-surface-font vars registered
  (Material group) and consumed. Theme-managed, per-profile.
- Slide slice 3 (2026-12-27): template gallery (6, categories/search,
  `presentations.templates`/`createFromTemplate`), Save a Copy
  (`presentations.duplicate`), delete/reset slide, deck statistics
  (`presentations.statistics`); 4 parity boxes flipped, slide-smoke ok.
- 2026-12-27: LSP slice 2 (plan `docs/plans/lsp.md`): agent
  prepareRename/rename/codeActions/applyCodeAction/format tools
  (auto-MCP), applyEdit broker now edits editor-open buffers through
  Monaco (host->editor request over the LSP WebSocket, undoable) and
  supports documentChanges create/rename/delete; Problems panel
  (`problems`, grouped/filterable diagnostics, click navigates).
  Smoke: rename across files + formatting + code actions vs real
  tsc --lsp.

- 2026-12-27 Document paragraph shading + borders: ParagraphFormat gains shadingColor/borderPreset/borderColor/borderWidthPt/borderStyle, Paragraph submenu palette/presets, Typst #block fill/stroke round-trip unit-tested (5/5). Parity 20→22 checked.
- 2026-12-27 UX contrast audit: `scripts/contrast-audit.ts` in verify (WCAG AA over theme vars, all profiles light+dark, shrink-only baseline, 35 pinned exact-match failures). Fixed dark window-control glyph (near-black on dark), dark destructive, light focus ring.
- 2026-12-27 Slot allocator stale-worktree fix: claim skips slot
  numbers whose worktree path/registration/branch survives a previous
  agent (previously `git worktree add` failed, the slot was returned
  anyway, and dispatch wrote `.slot.env` into the stale tree);
  worktree creation + branch verification happen inside the state
  lock, failed claims record nothing and name the stale slots.
  Release removes the clean worktree by default (`--keep-worktree`
  opts out) and stays claimed when removal fails; `gc` drops slots
  whose worktree is gone (claim pid was never a liveness signal).
  Dispatch refuses a tree not on the claimed branch. Regression:
  `scripts/autonomy-smoke.ts` stale-slot block (temp git repo via
  `DOCKFLOW_SLOT_REPO`).
- 2026-12-27: Vector slice 3 (path operations + transforms, parity
  42/716): `src/lib/illustrator/path-ops.ts` + `pathfinder.ts` (full
  Pathfinder set over Clipper2 with topmost-appearance pieces),
  server `illustrator.pathfinder`/`outlineStroke`/`pathOp` (auto-MCP),
  compound `fillRule` (model/SVG/WebGPU hole triangulation/Canvas2D),
  panel multi-select + pencil/curvature/shaper/scissors tools +
  Pathfinder/Path/Transform/Align menus. Smoke extended (areas, hole
  triangulation, join/average, shaper recognition).
- 2026-12-27 SSH slice 4: Database via forward (loopback PG/MySQL =
  selected host's DB through reused ssh -L; SQLite snapshot cache),
  Document read/write/upload, Music importFromHost, Video probe/open
  materialise remote files to cache. Binary transport
  `hosts/remote-source.ts`, forwarding `hosts/db-forward.ts`;
  hosts-smoke slice4 ok.
- 2026-12-27 code quality: DatabasePanel god-file split (2597 -> 646):
  sidebar/tabs/dialogs/types/helpers extracted to
  `src/components/database/*` (largest rows-tab 610), mechanical,
  behaviour identical; ratchet baseline maxFileLines 2598 -> 2236,
  filesOver1200Lines 13 -> 12.
- 2026-12-27: Music slice 4 (playback engine): 10-band WebAudio EQ +
  presets/custom, speed 0.5-3x pitch-preserved, volume/mute persisted,
  seek jumps, A-B loop, sleep timer, buffering + error-skip, next-track
  preload. Pure `src/lib/music-playback.ts` + smoke (21 checks);
  41 parity boxes checked / 447 open.

- 2026-12-27: Document list formatting slice: bullet glyph library
  (9 styles) + define-new-bullet symbol picker, numbering formats
  (1./1)/a)/A./i./I./01.), start-at/restart, legal multilevel
  (1./1.1/1.1.1) as `listStyle`/`bulletSymbol`/`multilevel` node attrs
  (`src/lib/document/list-format.ts`, editor extension + toolbar
  submenus). Typst serializer scopes styled lists in
  `#block[#set list/enum(…) …]`; parser reads it back and now builds
  truly nested lists from indent levels (previously flattened).
  Unit-tested round-trips + real typst compile verified. Parity
  22→26 checked.
- 2026-12-27 Zen mode + centred layout (VS Code parity §1): chord
  keybindings (`mod+k z`) in `src/lib/keybindings.ts`, general
  `general.zen*`/`general.centeredLayout*` settings (theme-managed),
  shell chrome + edge areas hide/restore, Esc exit, Monaco line
  numbers follow zen, empty-workspace watermark hints. Note: a chord
  prefix delays its own command by up to 500ms (palette `mod+k`).
- 2026-12-27 code quality: DiagramVisualEditor god-file split into `src/components/diagram/*` (2228 → 1170 lines, mechanical verbatim extraction).
- 2026-12-27: PCB slice 4 calculators (parity §8, 13 boxes flipped,
  27/531): pure engine `src/lib/kicad/calculators.ts` (IPC-2221 track/
  via/spacing, microstrip/stripline/coplanar/twisted-pair/coax/
  waveguide, Pi/T/bridged-T attenuators, reflection, LM317/LDO + 78xx
  regulators, E-series finder, colour code both ways, RF, board
  properties, IPC-7351 chip land patterns), `kicad.calculator.*`
  server procedures (auto-MCP), Calculators sub-editor tab with
  insert-result-as-text (schematic label + board silk text) and
  per-account localStorage state (Postgres sync pending, box open).
  Unit tests 13/13 known-point checks.
- 2026-12-27: Repository parity slice 6 (issue/PR thread management,
  parity 87/176): `src/server/github-threads.ts`
  (`githubThreadsProcedures`, auto-MCP) — labels CRUD + set-on-thread,
  assignees, milestones CRUD + set-on-thread, comment edit/delete,
  reactions (thread + comment), lock/unlock, pin/unpin (GraphQL),
  blocked-by/blocking dependencies, timeline, PR edit, draft
  conversion (GraphQL), delete/restore head branch. Client
  `thread-meta.tsx` wired into issue + PR detail. Issues/PRs share
  the issues endpoints for labels/assignees/milestone/lock/reactions.
- 2026-12-27: 3D slice 4 bevel + loop cut (plan
  `docs/plans/blender-editor.md`): `bevelEdges` (width/segments/
  profile/clamp-overlap, offset-line face re-cut, profile strips,
  miter seams, topological corner patches, coincident-point merge)
  and `loopCut` (quad edge-ring walk, cuts, slide factor, open +
  closed rings) as pure server operators in
  `src/lib/blender/bevel-loop-cut.ts`, shared geometry extracted to
  `mesh-geometry.ts`; Mesh menu + Ctrl+B/Ctrl+R + sidebar params;
  unit tests 9/9 + smoke analytic checks, manifold-verified on
  cube/cylinder/torus/sphere. Parity boxes annotated partial
  (vertex bevel, modal tools, smoothness/even/flipped remain).
- 2026-12-27: PCB slice 5 (annotation + expanded ERC + netlist export):
  `src/lib/kicad/schematic-checks.ts` pure engine, unit tests 8/8,
  kicad-smoke all ok (44+ MCP tools incl. schematic_annotate/
  netlistExport), parity 37 checked. Based on slice 4 branch
  (calculators unmerged); merge slice 4 then slice 5.
- 2026-12-27 Music slice 5 (smart playlists): `kind`/`rules` columns on
  music_playlists (db:push needed), live rule evaluation on read,
  templates/preview/snapshot, rule-builder UI. Parity 47/488.
- 2026-12-27: Vector slice 4 (Type, parity 53/714): character/paragraph
  attrs + styles in model, pure text lib (case/smart punctuation/
  hyphenation/wrap/type-on-path effects/outlines/threading), server
  HarfBuzz layout engine + font registry + glyph browser
  (`illustrator.fonts`/`glyphs`/`layoutText`/`layoutThread`/
  `createOutlines`/`textOp`, auto-MCP), Type panel + point/area/path/
  vertical tools, SVG live-text attrs. Panel menus were built but never
  mounted in the toolbar contribution — wired. Smoke extended.

- 2026-12-27: styling §O/§P tab strip + status bar slice
  (`agent/styling-tab-status`): `--tab-min/max-width`,
  `--tab-separator-*`, `--tab-group-header-*` vars;
  `appearance.tabCloseVisibility` (always/hover/never, theme-managed,
  slot width constant, VS Code profile = hover);
  `--statusbar-item-padding-x/-gap/-hover/-active-background` and
  `--statusbar-remote-*/-attention-*` segment vars consumed via
  `data-status-segment` (SSH host switcher, setup attention badge;
  VS Code remote blue as profile data). Defaults reproduce stock.
  STYLING-ENGINE 119→126 done / 105 open; preview-tab italic stays
  open (no preview tabs yet).
- 2026-12-27: Styling §Q omnibar/palette parameters: omnibar
  width per location + min/max, palette width/list height/row
  height+padding/radius/shadow (chaining into dialog vars),
  group-header and shortcut styling, search icon/clear sizes —
  24 vars registered in the theme editor (Omnibar group) with
  matching index.css defaults, consumed centrally by data-slot;
  stock geometry unchanged, no profile special cases.
- 2026-12-27: styling §G shape slice: radius scale
  `--radius-sm/md/lg/xl/2xl/full` registered (derived from `--radius`,
  Tailwind `rounded-*` resolves through them), `--menu/dialog/popover/
  button/input-radius`, `--menu/dialog/popover-shadow`, `--border-style`
  + `--transient-border-style`, concentric `--menu-item-radius`
  (= menu radius − menu padding, padding derives from density token).
  Consumed centrally by data-slot in index.css; defaults reproduce
  stock. STYLING-ENGINE §G complete (124 done / 107 open).
- 2026-12-27: Image slice 4 (retouch + filters, plan
  `docs/plans/photoshop-editor.md` §8): `src/server/image-filters.ts`
  (45 classic filters, retouch stroke engine, diffusion content-aware
  fill, patch), smart-filter stack on `ImageLayer.smartFilters` applied
  in `renderLayerWithStyles`, router `image.applyFilter` +
  smart-filter CRUD/reorder + `retouchStroke`/`contentAwareFill`/`patch`
  (auto-MCP), panel retouch tools + Retouch & Filters section. Slice 3
  branch merged into the slice-4 worktree first (it was unmerged).
  Verified `scripts/image-smoke.ts` (clone/dodge/sponge, blur bleed,
  seeded noise, selection-confined filter, CAF inpaint, patch, smart
  filter enable/disable, liquify).
- 2026-12-27: LSP slice 5 (Settings → Language Servers): lazy
  registry browser over `lsp.servers` (search, state/source/version,
  diagnostics totals, stderr logs, explicit install, restart) plus
  new host-gated `lsp.stop` (auto-MCP). Remaining: trust prompt,
  user-defined servers, multi-server sessions, settings schemas.
- 2026-12-27 LSP slice 4 (SSH spawn): sessions keyed by host, remote
  probe resolves absolute root + project TypeScript >= 7 via node/bun
  (standard install locations probed — non-login SSH PATH on macOS
  misses /usr/local/bin) or typescript-language-server; spawn over
  system OpenSSH stdio (`spawn-server.ts`), remote document
  read/write + applyEdit, watched-files mtime polling (5s, open docs
  + root config), host-switch teardown in `hosts.setActive`, editor
  client reconnects per workspace root. Live-verified on Patrik's
  Mac; remote managed installs remain slice 3.

- 2026-12-27: Customize Layout menu (VS Code parity slice 5): general
  `layout-controls` shell element (`src/components/LayoutControls.tsx`)
  show/hide + position for primary/secondary sidebar, panel, activity
  bar, title/status bars via existing settings + `hiddenRegions`
  (`withShellRegionVisible` pure helper); shell-layout v8 migration,
  VS Code profile titlebar placement, `applyShellLayout` moved to
  `src/lib/apply-shell-layout.ts` (one function per file, no cycle).
- 2026-12-27: PCB slice 7 (templates + archive + recent projects):
  `src/lib/kicad/project-templates.ts` (8 built-in templates, variable
  substitution, save-as-template bundle, recent-projects engine) +
  `project-archive.ts` (zip path/size safety); server
  `kicad.project.templates/instantiateTemplate/saveAsTemplate/
  parseUserTemplate/archive/unarchive/recent` auto-MCP (71 kicad tools),
  panel File-menu New-from-template + Archive project (.zip). Unit tests
  7/7, kicad-smoke all ok, parity 46 checked / 485 open. Based on
  slice 6 branch (unmerged); merge slice 6 then slice 7, API restart
  after merge.

- 2026-12-27: styling §R/§S transient + controls parameters: 59 vars
  registered (Transient/Controls groups) with stock defaults —
  menu-row/separator, dialog width-scale/padding, tooltip, toast,
  sheet, button, input, checkbox, switch, slider, segmented, kbd.
  Consumption centralised by data-slot in index.css; dialog/toast/
  sheet/kbd vars live in the primitives where unlayered CSS would
  clobber caller utilities. Toast position/duration settings remain
  open. Branch also merges main + §O/§P/§Q styling slices.
- 2026-12-27: Image slice 5 (colour + print, plan
  `docs/plans/photoshop-editor.md` §8): `src/server/image-color.ts` —
  colour modes (RGB/grayscale/CMYK/Lab/indexed median-cut palette +
  diffusion/pattern dither/duotone inks+curves/bitmap
  threshold/diffusion/pattern/halftone/multichannel; forced flatten for
  bitmap/indexed/duotone/grayscale), bit-depth field, working-space
  assign vs convert (sRGB/Adobe RGB/ProPhoto/Display P3 primaries +
  Bradford XYZ matrices, 4 rendering intents), CMYK soft proof +
  gamut warning + paper/black-ink simulation + ink stats, histogram
  (channels/luminance/mean/median/σ/clipping), CMYK separations +
  coverage/ink-limit, Save for Web (jpeg/png-indexed/gif/webp, resize,
  matte, convert-to-sRGB, size readout), print PDF (resolution-sized
  page, crop + registration marks, output-intent metadata), recorded
  actions (adjust/filter/resize/convert/flatten steps) + batch export
  with name template/serial. Router `image.convertMode/setBitDepth/
  assignProfile/convertProfile/setProof/proofPreview/histogram/
  colorReadout/separations/saveForWeb/exportPdf/runAction/batchExport`
  (auto-MCP), panel Colour & Print section. No new dependencies
  (sharp + pdf-lib). Honest scope: backing store stays RGBA8 (CMYK/Lab
  stored as RGB preview round-trip), built-in RGB spaces only (no
  binary .icc engine, no PDF/X validation claim). Based on unmerged
  slice-4 branch. Verified `scripts/image-smoke.ts` (Lab/CMYK
  round-trips, ink limit, mode conversions, profile round-trip,
  assign-no-pixel-change, proof/histogram/separations, web export,
  PDF signature, action steps, MCP projection).
- 2026-12-27 autonomy: coverage ratchet live (`scripts/coverage-ratchet.ts`
  in verify; floor lines 72.87% / functions 76.85% over 92 unit-tested
  files, 0.25pp slack; scratch dir under repo because VM /tmp tmpfs
  ENOSPCs on lcov). AGENTS.md pruned 472→459 lines: duplicated stale
  Fusion/Blender "planned" paragraphs removed, KiCad slice detail
  condensed — `agentsMdLines` ratchet green again.

- 2026-12-27: UX phase 5 motion honoured everywhere (plan
  `docs/plans/ux-phase5.md`, §9 P0 flipped): one pure resolver
  `resolveMotionPreference` (appearance.motion × OS reduced-motion)
  in `src/lib/motion-preference/` + hooks in
  `src/lib/motion-preference.ts`; AnimatedIcon's private listener
  retired onto it, dock magnification gated on the resolved
  preference (setting untouched). Unit tests 5/5
  (`tests/unit/motion-preference.test.ts`), Biome clean on touched
  files; headless screenshot pending a quieter VM.

- 2026-12-27: styling §O/§P tab strip + status bar slice
  (`agent/styling-tab-status`): `--tab-min/max-width`,
  `--tab-separator-*`, `--tab-group-header-*` vars;
  `appearance.tabCloseVisibility` (always/hover/never, theme-managed,
  slot width constant, VS Code profile = hover);
  `--statusbar-item-padding-x/-gap/-hover/-active-background` and
  `--statusbar-remote-*/-attention-*` segment vars consumed via
  `data-status-segment` (SSH host switcher, setup attention badge;
  VS Code remote blue as profile data). Defaults reproduce stock.
  STYLING-ENGINE 119→126 done / 105 open; preview-tab italic stays
  open (no preview tabs yet).
- 2026-12-27: Styling §Q omnibar/palette parameters: omnibar
  width per location + min/max, palette width/list height/row
  height+padding/radius/shadow (chaining into dialog vars),
  group-header and shortcut styling, search icon/clear sizes —
  24 vars registered in the theme editor (Omnibar group) with
  matching index.css defaults, consumed centrally by data-slot;
  stock geometry unchanged, no profile special cases.
- 2026-12-27: preview editor tabs (VS Code parity slice 8): general
  `editor.previewTabs` setting (theme-managed, default off; VS Code
  profile enables as data) — single italic preview slot replaced on
  next open, dirty preview protected, double-click/edit/Keep Open
  permanent. Pure `src/lib/preview-tabs.ts` + unit tests 8/8.

- 2026-12-27: Video parity slice 4 (convert/record/sout, plan
  `docs/plans/video-player.md` §9.4): pure profile/argv engine
  `src/lib/video-convert.ts` (12 profiles + custom codec-allowlisted
  profiles, trim/burn-in/watermark/loudnorm/two-pass/scale/crop/pad),
  server jobs `src/server/video-convert.ts` (queue 2, progress from
  ffmpeg -progress, log tail, cancel; merge copy→re-encode fallback;
  extract frames/subs/audio; realtime record + split + scheduled
  daily/weekly; tokenised HLS sout with tee-to-file, RTMP/SRT/UDP/RTP
  push), sidebar Convert·Record·Stream section. All host-gated,
  auto-MCP via `video.*`. Parity 23→42 checked. Jobs in-memory
  (survive panel close, not API restart). Verified: unit tests 5/5,
  video-smoke all ok (real ffmpeg convert/trim/extract/gif).
- 2026-12-27: 3D slice 5 (vertex bevel + bisect + loop-cut options):
  `bevelVertices` (Ctrl+Shift+B, width/segments/profile/clamp,
  closed-fan caps, boundary corners) in `bevel-vertices.ts`,
  `bisectMesh` (arbitrary plane, fill caps chained from intersection
  segments, clear inner/outer) in `bisect-mesh.ts`, loop cut
  smoothness/even/flipped; server schema + Mesh menu + sidebar
  controls, edit sidebar extracted to `EditModeSidebar.tsx` (panel
  999→846 lines). Unit tests 12/12 new + blender-smoke all ok,
  manifold/analytic-volume verified. Parity boxes annotated partial
  (modal drag, miter types, falloff type, knife remain).

- 2026-12-27: Repository parity slice 7 (Settings/admin, parity
  `docs/parity/github.md` §16 + §7): new Settings repo tab
  (`settings.tsx`/`settings-actions.tsx`/`settings-more.tsx`) over
  `src/server/github-admin.ts` + `github-admin-actions.ts` (auto-MCP):
  general/feature/merge settings, rename/visibility/default branch,
  collaborators/invitations/teams, rulesets CRUD, webhooks +
  deliveries/redelivery/ping, deploy keys, Actions + workflow-token
  permissions, secrets/variables at repo/org/environment scope
  (sealed-box encryption in `github-sealed-box.ts`: Node X25519 +
  HSalsa20/XSalsa20-Poly1305 + BLAKE2b nonce, no new dependency;
  values never returned), environments with wait timer/reviewers/
  branch policy, pending-deployment approve/reject in Actions run
  detail, Pages, interaction limits, danger zone
  transfer/archive/delete (typed confirmation, server-enforced).
  Parity 87 -> 100/176. Smoke 29/29 incl. sealed-box round-trip;
  tsc clean in touched files (pre-existing IllustratorPanel syntax
  error on HEAD). Live GitHub data not exercised (no test token).
- 2026-12-27: UX phase 7 (auth form, §17 P0): pure
  `src/lib/auth-form/` (email/password validation, strength estimate,
  honest error mapping with no account-existence leak on sign-in) +
  AuthDialog inline per-field errors (aria-invalid/describedby,
  role=alert form error), show/hide password (new animated EyeOff),
  caps-lock hint, sign-up four-segment strength meter with text label,
  close clears password/errors. Unit tests 4/4
  (`tests/unit/auth-form.test.ts`), Biome clean on touched files
  (pre-existing AccountMenu complexity warning only), bun build ok.
  Contract `docs/plans/ux-phase7.md`; §17 box annotated partial
  (OTP paste awaits an OTP flow; headless screenshot pending).
  Client-only, hard-reload after merge.
- 2026-12-27: Music slice 6 (metadata power): metadata columns on
  `music_tracks` (album artist/composer/genre/year/track/disc/rating/
  BPM/key; db:push on merge), ffprobe tag + filename-pattern import,
  single/batch tag editor, Genres/Composers/Years views, metadata
  search/sort/stats/export, smart fields + Top rated template,
  `music.updateTrackMetadata`/`metadataFacets` auto-MCP. Verified
  `scripts/music-metadata-smoke.ts` (7 checks). Parity 55/488.

- UX phase 6 (2026-12-27): shortcut conflict resolution — rebinding
  to a taken binding offers Replace (unbind conflicts), Swap (single
  conflict), Press different keys, or Cancel; commands sharing a
  binding carry an "Also bound to …" marker in Settings →
  Keybindings. Pure logic in `src/lib/keybinding-conflict/`,
  contract `docs/plans/ux-phase6.md`.
- 2026-12-27: Music slice 7 (listening stats + history, based on
  unmerged slice 6): pure `src/lib/music-stats.ts` (period filter,
  top tracks/artists/albums/genres, weekday x hour heatmap, streaks,
  milestones, taste profile, diacritics-insensitive history search,
  CSV/JSON history export), server `music.statistics({period})` +
  `history({query,period})` + `exportHistory` + `deleteHistory`
  (all/before/range) auto-MCP, stats dashboard component with period
  picker + private listening mode (recordPlay gated, localStorage).
  Verified `scripts/music-stats-smoke.ts`. Parity 63/488.
- 2026-12-27: Document parity Paragraph-dialog slice: left/right/
  first-line/hanging indents, keep-with-next/keep-lines/widow-orphan/
  page-break-before/don't-hyphenate/suppress-line-numbers toggles and
  outline level 1-9 as paragraph/heading attrs
  (`src/lib/document/paragraph-format.ts`, pure + unit-tested), Paragraph
  submenu controls, server Typst round-trip (par first-line-indent,
  block sticky/breakable/inset, pagebreak, text hyphenate; marker
  comment for widow/outline/suppress/indent-left). Marker comments now
  suffix block args without commas (previous `, /*...*/,` was invalid
  Typst when more args followed). 1 parity box flipped (32 checked /
  757 remain), indents + outline annotated partial.
- 2026-12-27: PCB parity slice 8 (library/rule/worksheet formats):
  `src/lib/kicad/library-files.ts` — `.kicad_sym` symbol library
  read/write, `.kicad_mod` footprint + `.pretty/` directory parse/serialize
  (pads incl. drill/oval/roundrect, fp graphics/text, 3D models, courtyard,
  unknown nodes preserved), `.kicad_dru` custom design rules
  parse/serialize/validate (constraint catalogue, dimension + min<=max
  checks), `.kicad_wks` drawing sheet parse/serialize + default sheet,
  paper-size table + title_block engine. Server `kicad.files.*`
  (`src/server/kicad-library.ts`) auto-projected as MCP tools (85
  `dockflow_kicad_*` total). Parity 46->51 checked / 482 open; title-block
  box annotated partial (panel UI pending). Verified unit tests 7/7 +
  kicad-smoke all ok.

- 2026-12-27: styling §R/§S transient + controls parameters: 59 vars
  registered (Transient/Controls groups) with stock defaults —
  menu-row/separator, dialog width-scale/padding, tooltip, toast,
  sheet, button, input, checkbox, switch, slider, segmented, kbd.
  Consumption centralised by data-slot in index.css; dialog/toast/
  sheet/kbd vars live in the primitives where unlayered CSS would
  clobber caller utilities. Toast position/duration settings remain
  open. Branch also merges main + §O/§P/§Q styling slices.
- 2026-12-27: 3D slice 6 (knife tool): `knife-mesh.ts` view-ribbon
  cut (occlusion depth test, cut-through, vertex/midpoint snap, axis
  cut, angle constrain), `knifeCut` mesh operator auto-MCP, panel K
  click-path with overlay + measure + sidebar options, mesh-operator
  zod schema extracted to `blender-mesh-operator-input.ts` (router
  back under 800 lines). Unit tests 10/10 new, blender-smoke all ok,
  manifold/volume/area analytic. Based on unmerged slice 5 branch;
  merge slice 5 then slice 6. Parity knife box annotated partial.

- 2026-12-27: Video slice 5 network breadth (plan §9.5, parity §§15/36,
  9 boxes flipped → 51 checked): pure `src/lib/video-network.ts`
  (classify direct/relay/feed/unsupported with honest MMS/SMB/NFS
  reasons, HLS master + DASH MPD ladder parsers, podcast RSS/Atom,
  Icecast YP, PLS/M3U, human error mapping, reconnect backoff);
  server `video.networkClassify/networkProbe/networkOpen/networkStop/
  networkSessions/radioDirectory/podcastDownload` (auto-MCP, host-gated,
  SSRF guard on every fetch/redirect hop, metadata/link-local blocked
  for all schemes, LAN/loopback allowed for host users so cameras work,
  allowlisted custom headers never stored); ffmpeg relay → live HLS at
  `/api/video/network/<id>/index.m3u8` (codec copy when h264/aac,
  transcode otherwise, RTSP-over-TCP, http reconnect flags, cap 4
  relays/account, owner-only segment serving); panel open-URL routes by
  probe (direct Shaka / relay / podcast episode list) + Network sidebar
  section (probe readout, episodes + download, radio browse, relay
  stop). Verified: unit 10/10, video-smoke all ok incl. loopback
  fixture relay with segments written. Remaining §15/§24/§36: DLNA/
  cast, manual remote quality override, SAP, digest auth, header-editor
  UI, network cache settings, YouTube extraction decision.
- 2026-12-27: Image parity slice 6 (type + shapes): type/shape/frame
  layers with parameters stored on the layer + server-rendered PNG cache
  (`src/server/image-type-shape.ts`, SVG rasterised by sharp, text measured
  with the shared HarfBuzz engine), saved work paths (stroke/fill,
  path↔selection), fonts/glyphs procedures, panel Type & Shapes section
  (`src/components/image/TypeShapeSection.tsx`). All `image.*` auto-MCP;
  verified `scripts/image-smoke.ts`. Compound parity boxes stay unchecked
  (602 open) until every clause verifies.
- 2026-12-27: Document parity character-advanced slice: Font-dialog
  advanced scale/spacing/position/kerning, text effects
  (outline/shadow/reflection/glow + colour) and character
  shading/border as `characterFormat` mark attrs with a Character
  advanced toolbar submenu; server Typst round-trips
  `#text(tracking:/kerning:)`, `#scale`, `#move`, `#box(fill:/stroke:)`
  and a text-effect marker (balanced-bracket wrapper parser).
  Unit tests 22/22 document suites, Typst compile verified.
  3 parity boxes flipped (35 checked / 754 remain).
- 2026-12-27: Styling §T + §L (editor/terminal geometry, menubar,
  layout controls; stacked on §R/§S branch): 23 vars registered
  (Editor/Terminal/Shell groups) with matching index.css defaults,
  stock look unchanged. `--editor-line-height` 0 = density preset,
  positive overrides; gutter/min-chars/cursor/padding/minimap
  scale/max-column/opacity read in `useMonacoOptions` + Monaco theme
  palette, clamped via new pure `parseThemeVarNumber` (unit-tested).
  Terminal padding/line-height/letter-spacing/cursor-width vars
  (xterm options live on theme change). `--menubar-item-*` +
  `--layout-controls-*` consumed by data-slot/shell-element CSS;
  bars keep chrome element height per spacing contract.
  STYLING-ENGINE 155→162 done / 74 open; breadcrumb + title-text
  boxes annotated (no such elements yet). Client-only, hard-reload.

- 2026-12-27: UX phase 9 (dangerous settings, §15 P0): settings.json
  fields may carry `danger: {when, consequence}`; entering the
  dangerous value in the Settings panel holds the change behind a
  confirmation dialog naming the consequence (cancel is default
  focus, value unchanged; confirm applies through the normal
  autosave/persist path). Covered: show internal tables, allow local
  network, clipboard persist, destructive/unsaved confirmations off,
  keychain auto-lock/clipboard-clear = never. Pure decision logic
  `src/lib/dangerous-setting/`, unit tests 5/5. JSON-tab/profile/MCP
  writes are data and stay unprompted.
- 2026-12-27: Code-quality slice: `src/server/browser.ts` (931 lines)
  split one function per file into `src/server/browser/` (upstream
  fetch/SSRF guard, download filename/path helpers, scramjet assets,
  HTTP handler, wisp server + WS relay, download-to-workspace, tRPC
  router); original path is a 40-line migration barrel, importers
  untouched. Behaviour identical: `scripts/browser-smoke.ts` all ok
  (assets, unauth rejection, blocklist, SSRF guard, wisp loopback
  refusal), Biome clean on touched files (pre-existing naming/
  complexity warnings only), `filesOver800Lines` ratchet 43 -> 42.

- 2026-12-27: Vector parity slice 5 (brushes, symbols, masks,
  transparency; plan `docs/plans/illustrator-editor.md`, parity
  53→82/714): brush definitions + width points in the model, pure
  brush/symbol/mask/evaluate libs, group + symbol-instance nodes,
  WebGPU fragment clip/mask test + transparency checkerboard, SVG
  symbol/use/clipPath/mask export and use/metadata import, Brushes/
  Symbols/Transparency panels, paintbrush/width/symbolism tools,
  isolation editing, 23 new `illustrator.*` procedures (auto-MCP).
  Verified: unit tests 12/12, illustrator-smoke all ok, Biome
  error-clean on touched files; full tsc shows pre-existing errors
  outside illustrator (sheet-formula-parser, document-list, kicad).

- 2026-12-27: PCB parity slice 9 (board setup + net classes + expanded
  DRC): `src/lib/kicad/board-setup.ts` (copper layers 1-32 with KiCad
  ids, layer types/user names/disabled technical layers, physical
  stackup + 2L/0.8/4L/6L impedance presets, thickness total, net
  classes with glob-pattern + membership assignment and
  effective-clearance resolution, global constraints, predefined
  track/via/diff-pair sizes, mm/mil/inch per-field parsing, diff-pair
  detection/lengths, connectivity percentage, board statistics,
  `(setup (stackup ...))` parse/serialize) and
  `src/lib/kicad/board-drc.ts` (net-class-aware clearance/shorting,
  track/via/hole/annular/hole-to-hole/copper-to-edge/silk-over-copper/
  text-thickness/diff-pair width+skew checks, severity config +
  exclusions, text/JSON/HTML report). Server `kicad.setup.*`
  (`src/server/kicad-setup.ts`, shared board zod input extracted to
  `kicad-board-input.ts`) auto-projected as MCP tools (96
  `dockflow_kicad_*` total); PCB editor gains a Board setup sidebar
  section (presets, layer count, units, constraint fields with unit
  parsing, net-class add + per-net resolution, statistics) and File
  menu DRC-report/stackup downloads; live DRC now runs the expanded
  engine. Parity 60 checked / 473 open (9 flipped, 9 annotated
  partial). Verified unit tests 9/9 + kicad-smoke all ok.

- 2026-12-27: Document OpenType slice: characterFormat gains ligatures
  (10 Word modes), number form/spacing, stylistic set ss01–ss20,
  contextual alternates and run language (BCP 47, editor `lang` attr);
  shared `openTypeFeatures` mapping drives editor font-feature-settings
  and Typst `#text(features:/lang:/region:)` with parser inverse.
  Paragraph `textDirection` LTR/RTL (editor direction + `dir`, Typst
  `#text(dir:)`). Toolbar OpenType submenu + Paragraph direction items;
  parity 35→38 checked, unit tests + typst compile verified.
- 2026-12-27 CAD slice 5 (Fusion parity 49→71/720): construction
  plane (offset/angle/three-points/midplane) hosting sketches via
  `planeId`, construction axis/point, `referenceGeometry` in every
  recompute + panel reference browser with visibility; surface
  extrude/revolve/loft, patch, offset surface, reverse normal, stitch
  (closed shell becomes solid), unstitch, thicken inside/outside/both;
  extrude thin-wall/through-all/to-object, rib/web, offset/replace/
  split face, spotface hole. Kernel splitter now calls Build (split
  keep-both previously error-kept the body). Verified analytic
  volumes/areas in `scripts/cad-smoke.ts` (66 checks).
- 2026-12-27 CAD slice 6 (Fusion parity 71→86/720): sheet metal —
  design rule + material rule library (`cad.sheetMetalRules`), base
  flange, edge flange (multi-edge, angle, bend position
  inside/outside/tangent, relief, miter/overlap corners), hem
  closed/open/teardrop/rolled, contour flange, bend from flat distance,
  punch circle/slot/rectangle, unfold to blank solid (suppress refolds);
  flat-pattern engine (allowance/deduction table, developed outline,
  bend lines, extents/area/mass, DXF layers, bend-table CSV, nesting,
  feasibility warnings) via `cad.sheetMetalFlatPattern` auto-MCP; panel
  Sheet Metal menu + sidebar section with preview/downloads. Verified
  analytic volumes + flat-pattern/unfold agreement in
  `scripts/cad-smoke.ts`, unit tests `tests/unit/cad-sheet-metal.test.ts`.

- 2026-12-27: UX phase 10 (contextual help, §16 P0): topic registry
  `src/lib/help/contextual-help.ts` keyed by panel id (keychain,
  database, diagram, settings/profiles); `?` affordance in the
  global + per-panel toolbar only where a topic exists, opening the
  Help centre `context` section (summary, three points, Open action);
  rebindable `help.contextual` command and Help menu item (disabled
  when the active panel has no topic); EN/CS/SK copy; unit tests 3/3.
  Client-only, hard-reload.

- 2026-12-27: Repository parity slice 8 (code browsing, parity
  100→109/176): `src/server/github-code.ts` (repo-home aggregate,
  GraphQL blame, code search, file write/upload/delete/rename,
  ZIP/tarball archive; auto-MCP), pure `src/lib/github-code.ts`
  (language/preview/permalink helpers, 7 unit tests), Monaco
  read-only file view (lazy `code-editor.tsx`) with blame/history/
  raw modes and image/CSV/PDF/notebook previews, repo-home sidebar
  (clone URLs, languages bar, contributors, community checklist),
  Files-tab code search + create/upload (drag-drop). Based on
  unmerged slice 7. Live GitHub data not exercised (no test token).

- 2026-12-27 Repository slice 9 (based on unmerged slice 8): global
  search UI with type tabs (code/repos/issues/PRs/users/orgs/commits/
  discussions via `githubGlobalSearch`, sort, qualifier syntax help,
  saved searches in localStorage) and notifications inbox completion
  (mark done, save locally, unsubscribe thread, group by repo/date,
  search, per-repo watch level watching/participating/ignored, unread
  badge on pinned GitHub app + notifications button with 60s polling).
  Notifications extracted from thread-detail into
  `search-notifications.tsx`. Parity 109→115/176. Live GitHub data not
  exercised (no test token).

- 2026-12-27: Repository parity slice 10 (account settings, 115→120/176):
  `src/server/github-account.ts` (auto-MCP via integrations spread) —
  SSH authentication + signing keys, GPG keys, emails + primary-email
  privacy, blocked users, social accounts, Sponsors (GraphQL); pure
  validation in `src/lib/github-account.ts` shared server/UI; Account
  view (`src/components/github/account.tsx`) behind header button +
  toolbar menu, `github.com/settings/keys|emails|blocked_users|sponsors`
  URLs route in-app. PATs and sessions/security-log have no user-token
  API — annotated in UI + parity, boxes left open honestly.

- 2026-12-27: 3D slice 7 curve objects (plan §5, parity §5 partials):
  `BlenderCurve` model (Bézier/NURBS/poly splines, handle types
  free/aligned/vector/auto, per-point radius/tilt/weight, cyclic,
  NURBS order + endpoint interpolation), pure evaluation in
  `evaluate-curve.ts` (parallel-transport/Z-up frames, bevel tube with
  fill caps, extruded filled cyclic profile with ear-clipped caps,
  line when unbevelled), curve operators (de Casteljau subdivide,
  switch direction, toggle cyclic, extrude/delete point, handle type,
  spline-type conversion, radius/tilt/move, add/delete spline),
  server `blender.updateCurve/curveOperator/curveStatistics/
  convertToMesh` + Add-curve presets (auto-MCP), glTF export and
  viewport echo of the evaluated mesh, CurveProperties sidebar.
  Verified: unit 11/11 (analytic tube/extrude volumes, manifold,
  NURBS endpoint/weight, operator guards), blender-smoke all ok incl.
  MCP projection of the four new tools. Remaining §5: text/metaballs/
  surfaces, bevel profile/taper objects, pen/draw tools, modal
  radius/tilt, mesh→curve.
- 2026-12-27: Document parity enclose/phonetic/fit slice: enclose
  characters (circle/box/triangle/diamond, shrink/enlarge), phonetic
  guide ruby text (left/center/right/distributed alignment, transient
  bar entry) and fit-text width (presets + arbitrary cm) as
  `characterFormat` mark attrs; editor border/SVG-stroke + ::before
  ruby + inter-character justify rendering, server Typst box/stack/
  justified-box serializer/parser round-trips unit-tested (all shapes
  x alignments) + typst compile verified. 3 parity boxes flipped
  (41 checked / 748 remain).

- 2026-12-27: PCB parity slice 10 (placement operations):
  `src/lib/kicad/placement.ts` (courtyard bounds with rotation,
  align left/centre/right/top/middle/bottom, distribute horizontal/
  vertical with fixed endpoints, arrange grid by selection/reference
  order, arrange circle with radial/tangent orientation, linear/grid/
  circular arrays with sequential reference numbering and pad nets kept,
  duplicate-with-next-reference, exact position edits at any angle,
  footprint lock reported as skipped in group ops and enforced in
  drag/rotate/flip/delete). Server `kicad.placement.*`
  (`src/server/kicad-placement.ts`, 9 procedures) auto-projected as
  MCP tools (105 `dockflow_kicad_*` total); PCB editor gains Shift-click
  multi-select and a Placement sidebar section (position fields, flip,
  lock, duplicate, arrays, align/distribute/arrange). Parity
  60→64 checked / 469 open (4 flipped; lock + connected-track drag
  annotated partial). Verified unit tests 5/5 + kicad-smoke all ok.

- 2026-12-27: UX phase 11 UI zoom (§11 P1): `appearance.uiScale`
  slider 80–150% (theme-managed like fontSize), CSS `zoom` applied in
  `applySettings` (px+rem, independent of browser zoom), pure
  `src/lib/ui-scale/` resolve/step (80/90/100/110/125/150),
  `view.zoom-in/out/reset` commands on mod+alt+=/-/0 (mod+=/-/0 stay
  with Browser/PDF panel zoom), what's-new entry. Unit tests
  `ui-scale.test.ts`. Contract `docs/plans/ux-phase11.md`.
- 2026-12-27: Styling §I states slice: `appearance.dropTargetStyle`
  enum (outline/fill/outline-fill/dashed, theme-managed) governing
  `[data-drop-indicator]` + Dockview drag-over overlay;
  `--dirty-indicator-size/-radius/-rotation` shape vars;
  `--status-{error,warning,info,success}-*` surface vars (States
  theme group) consumed by alert variants (warning/info/success
  added), typed toasts and the offline banner. STYLING-ENGINE
  165 done / 71 open on this branch.
- 2026-12-27 code quality: `BrowserPanel.tsx` split 1227 → 655 lines —
  page-events/keybindings hooks, toolbar builder, find bar, frame content
  and clear dialogs extracted to `src/components/browser/*` (mechanical,
  behaviour identical).
- 2026-12-27: Music slice 9 podcasts: `music_podcasts` /
  `music_podcast_episodes` / `music_podcast_bookmarks` tables
  (db:push on merge), subscribe by RSS/Atom feed URL or Apple
  directory search, episode sync on refresh (guid dedupe), resume
  position + played state (throttled progress saves), timestamped
  bookmarks, OPML import/export, same-origin Range-forwarding
  episode proxy; `music.podcast*` auto-MCP, pure
  `src/lib/music-podcast.ts`, verified `scripts/music-podcast-smoke.ts`
  + live directory/feed checks. 5 parity boxes flipped
  (73 checked / 415 open).
- 2026-12-27: Music slice 10 Now Playing + visualizers: full view
  (artwork palette theme, blurred backdrop, transport/favourite/
  playlist/artist/album/queue/fullscreen), AnalyserNode canvas
  visualizers (spectrum/waveform/oscilloscope/aurora/ambient, beat
  pulse, presets, fps cap, FFT size, reduced-motion), server
  `music.waveform` ffmpeg peaks with click-to-seek strip, per-track
  lyrics offset, optional hidden-tab track notifications; pure
  `src/lib/music-visualizer.ts`, verified
  `scripts/music-visualizer-smoke.ts`. 16 parity boxes flipped
  (89 checked / 399 open).
- 2026-12-27: VS Code parity slice 8 (pinned tabs + recently-closed):
  Dockview PinnedTabs enabled generally, `editor.pinnedTabSizing`
  normal/compact theme-managed setting, pin/unpin + reopen-closed in
  tab context menu (customisable ids), `window.toggle-pin-tab` /
  `window.reopen-closed` (mod+shift+t) commands, bulk-close spares
  pinned, persisted closed-editor stack. Pure `src/lib/pinned-tabs.ts`
  unit tests 7/7 (+preview 8/8), Biome formatted (pre-existing
  warnings), bun build ok; full tsc shows only pre-existing errors in
  untouched files. Client-only, hard-reload after merge.

- 2026-12-27: VS Code parity slice 8 MRU switcher (general, no profile
  special cases): store mirrors panel activation recency (`panelMru`,
  transient); `window.next-editor`/`window.previous-editor`
  (mod+tab/mod+shift+tab, rebindable, work while typing) open
  `MruSwitcher` listing open panels most-recent-first with title/path/
  dirty dot — hold modifier + tap Tab or arrows cycles, release/
  Enter/click activates, Esc cancels. Pure `src/lib/mru-tabs.ts`
  unit-tested 5/5; EN/CS/SK strings. Parity MRU box flipped.

- 2026-12-27: VS Code parity slice 8 continued — tab sizing/wrap +
  middle-click close as general customisation (no profile special
  cases): theme-managed `editor.tabSizing` (fit/shrink/fixed) and
  `editor.wrapTabs` settings stamped on <html>, `--tab-fixed-width`
  theme var, VS Code profile ships fit/off as layout data;
  middle-click closes unpinned tabs (dirty confirm honoured).
  Pure `src/lib/tab-sizing.ts`, unit tests 4/4.

- 2026-12-27: VS Code parity slice 8 continued — editor group layout
  presets as general customisation (no profile special cases): 8
  presets (single, two/three columns, two/three rows, grid 2x2, two
  rows right, two columns bottom) defined as slot data in
  `src/lib/editor-group-layout.ts`; `applyEditorGroupLayout` in
  `src/lib/layout.ts` creates the slots by splitting earlier groups,
  redistributes main-grid panels across them in tab order (edge areas
  and floating groups untouched), keeps the active panel active and
  persists; `view.editor-layout-*` commands registered for palette +
  keybinding rebind. Pure preset/distribution logic unit-tested.

- 2026-12-27: VS Code parity slice 8 complete — readonly editor tabs +
  tab height density as general customisation (no profile special
  cases): per-file readonly toggle (tab context menu, rebindable
  `editor.toggle-readonly` command, File menu) persisted in the store,
  Monaco `readOnly`, lock glyph on the tab, Save/undo/redo disabled,
  dirty files refuse with a toast; theme-managed `editor.tabHeight`
  (default/compact/spacious) stamped on <html>, CSS shifts pill/bar
  keeping uniform spacing margins, VS Code profile ships default as
  layout data. Pure `src/lib/readonly-editor.ts` + `resolveTabHeight`,
  unit tests 5/5 + tab-sizing suite. Parity readonly, tab-sizing,
  enablePreview and pinnedTabSizing boxes flipped (16/652).
- 2026-12-27: CAD parity slice 7 (assemblies §8): component definitions
  (own feature programs, external referenced + derived-from-saved-design
  resolved server-side at recompute), instance hierarchy with
  ground/suppress/phantom, copy instance vs independent, replace and
  restructure; joints rigid/revolute/slider/cylindrical/pin-slot/planar/
  ball with as-built offset, limits/rest, drive, motion-link ratio
  coupling and over-constraint diagnostics (`src/lib/cad/assembly.ts`);
  OCCT compound assembly with exact interference volumes, clearances,
  assembly mass/BOM/exploded transforms (`cad.assemblyAnalysis`,
  auto-MCP); panel Assembly section. CAD input schemas + assembly
  expansion split out of the cad router. 24 parity boxes flipped
  (110 checked), analytic interference/clearance smoke + unit tests.
- 2026-12-27 document: East Asian layout (horizontal-in-vertical / combine characters), distributed alignment, Asian typography (line-break rules, hanging punctuation, Latin mid-word wrap) — editor CSS + Typst marker round-trips unit-tested, typst compile verified; justify alignment now serialises as #par(justify: true) (was invalid #align(justify)). Parity 41→44 checked.

- 2026-12-27: PCB parity slice 11 (3D viewer §6): pure scene engine
  `src/lib/kicad/view3d.ts` (substrate, copper/silk, component bodies +
  placeholders, model overrides, exploded, collisions, measure, glTF/VRML),
  `kicad.view3d.*` MCP tools, 3D sub-editor tab (orbit canvas, presets,
  toggles, mask/finish, cross-probe, PNG). 11 parity boxes flipped
  (74 checked). STEP/VRML model rendering + raytraced mode remain.
- 2026-12-27: Styling §B/§M geometry slice: region bounds/defaults as
  theme vars (`--sidebar-min/max-width`, `--secondary-panel-default-
  height/-width`, `--secondary-sidebar-default-width`,
  `--secondary-panel-min/max-size` with max 0 = unbounded, read live
  in layout.ts/ui-sidebar via `computedThemeVar` +
  `clampEdgeAreaSize`), `--sidebar-footer-height`,
  `--collapsed-rail-button-size`, `--sidebar-section-header-*` type
  vars chained to the sidebar-header vars, and split-sash
  `--sash-line-width/-hit-extent/-color/-hover-color`. Defaults
  reproduce stock geometry. STYLING-ENGINE 171 done / 65 open.
- 2026-12-27 UX phase 12: empty-workspace launchpad
  (`docs/plans/ux-phase12.md`). `EmptyWorkspace` extracted from
  `App.tsx`; a returning user (recent files or conversations) sees
  "Continue where you left off" with recent-file, recent-conversation
  and pinned-app cards instead of the first-run welcome + setup
  checklist, which stays for users with nothing to resume.
  Conversations seed from the chat mirror and refresh from
  `chat.conversations.list` when signed in; clicking one selects it
  in the mirror and opens Chat. Pure section logic
  `src/lib/launchpad/build-launchpad.ts`, unit tests 4/4; launchpad
  copy EN/CS/SK (`launchpad.*`, watermark labels included).
- 2026-12-27 code quality: `FlowPanel.tsx` split 1137 → 763 lines;
  storage/mermaid-loader/loading/export/contributions extracted to
  `src/components/flow/*`, behaviour identical.
- 2026-12-27: Image parity slice 7 (Camera Raw + HDR + panorama):
  non-destructive develop (`image-raw.ts`: profiles, WB Kelvin/tint,
  Light/texture/clarity/dehaze, curves, colour mixer, grading wheels,
  detail, optics, geometry, grain/vignette, calibration, local masks
  linear/radial/brush/colour/luminance with add/subtract/intersect;
  source+settings on layer), presets/snapshots/XMP/clipping
  (`image-raw-presets.ts`), merges (`image-merge.ts`: HDR align/deghost/
  radiance/toning, Photomerge 6 layouts + content-aware fill, focus
  stack, stack statistics), DNG/TIFF RAW open via sharp (proprietary
  demosaicing pending decoder decision), panel Camera Raw & Merge
  section, `image.raw*`/`mergeHdr`/`photomerge`/`focusStack`/
  `stackStatistics` auto-MCP; verified `scripts/image-smoke.ts`.

- 2026-12-27 video slice 6 (disc + capture, plan §9.6): pure
  `src/lib/video-disc.ts` (DVD/Blu-ray/VCD/SVCD/audio-CD classification,
  ISO9660/Joliet directory parsing, CUE + freedb disc-id, extract/capture
  argv, capture profiles) + unit tests 10/10; server
  `src/server/video-disc.ts` (`discInspect/discExtractTitle/
  audioCdLookup/discDrives/discEject/captureDevices/captureStart/
  captureStop/captureSessions/captureUpload`, auto-MCP, host-gated;
  capture HLS at `/api/video/capture/<id>/…`); sidebar Disc & capture
  section (browser camera/screen/mic preview, level meter, record
  upload). CSS/AACS/BD+ reported plainly, never circumvented; VOB
  extraction needs `-fflags +genpts` or Matroska muxing fails on
  unknown timestamps. Parity 51→57/474. Verified `scripts/video-smoke.ts`
  all ok (generated DVD structure, hand-built ISO9660 image, CUE track
  split, capture missing-device error).
- 2026-12-27: Video parity slice 7 (§32 and-more, based on slice 6):
  pure `src/lib/video-more.ts` (VTT/SRT cues, folded transcript
  search, dual-cue pairing, scene chapters, skip segments, loudnorm
  parse + peak-capped gain, dialogue filter, clip argv, prune plan,
  duplicates, analytics, ambient average) + server
  `src/server/video-more.ts` (`video.transcript/dualSubtitles/
  sceneChapters/skipSegments/loudnessScan/dialogueFilter/clipExport/
  storageUsage/storagePrune/duplicates/analytics`, host-gated,
  auto-MCP) + More sidebar section (transcript click-to-seek, scenes,
  skip, loudness, 5s clip export, storage/analytics readouts) +
  ambient colour bleed (frame-sampled) and theatre mode in the panel.
  Parity 57→63/474 (6 flipped, 8 partials annotated: AI subs,
  dual rendering, dialogue apply, library loudness, OCR, clip link,
  prune UI, queue rail). Unit tests 10/10, video-smoke all ok incl.
  real transcript/loudnorm/GIF/scene checks.
- 2026-12-27: Video parity slice 8 (open/sources, §1): workspace
  file/folder picker (multi-select, media/all-files), folder +
  playlist (M3U/PLS/XSPF/ASX/WPL/CUE) resolution into a queue
  (next/previous/loop/auto-advance, enqueue vs replace), panel
  drag-drop + paste classification (magnet status stated), recent
  media (pin/remove/clear/search), open-with start/end/rate/
  external SRT-VTT subtitle/open-paused, `inspectSource` health
  (zero-byte/corrupt/encrypted/no-streams). Pure
  `src/lib/video-open.ts` + unit tests; server `video-open.ts`
  auto-MCP. 7 parity boxes flipped (70/474).
- 2026-12-27: Music parity slice 11 (server audio analysis): loudness
  (ffmpeg loudnorm LUFS/true peak + normalisation gain), BPM, key +
  Camelot, energy/danceability/valence estimation, silence/segments;
  stored results (columns + JSON, db:push on merge), smart-playlist
  analysis fields + 2 templates, per-account queue with
  pause/resume/cancel, Analysis view; `music.analyze*` auto-MCP.
  8 parity boxes flipped (97 checked / 391 open), smoke-verified.

- 2026-12-27: 3D slice 8 metaball objects (plan §5, parity §5
  partials): `BlenderMetaball` model (ball/capsule/plane/ellipsoid/
  cube elements, radius/stiffness/size/rotation/negative), pure
  implicit-field evaluation in `evaluate-metaball.ts` (compact
  polynomial kernel, marching tetrahedra with welded vertices and
  field-gradient winding, grid point cap), name-prefix family
  sharing (basis owns threshold/resolution/display and the surface;
  member centres carried through world space), element operators
  (add/delete/duplicate/retype/move), server
  `blender.updateMetaball/metaballOperator/metaballStatistics`
  (auto-MCP; scene-store helpers extracted from the router),
  convert-to-mesh + modifier/evaluated/statistics family-aware, glTF
  export of the basis at render resolution, viewport mesh/wire/
  bounds + non-basis element helpers, MetaballProperties sidebar,
  Add-metaball menu. Verified: unit 9/9 (analytic isosurface volume
  0.445 vs 0.448, manifold blend/carve/all element types, family
  sharing, operator guards), blender-smoke all ok incl. MCP
  projection of the three new tools. Remaining §5: text/surfaces/
  lattice/empties, bevel profile/taper objects, pen/draw tools,
  modal radius/tilt, mesh→curve, metaball edit-mode dragging.
- 2026-12-27: VS Code parity slice 6 status bar items: editor
  Ln/Col/indentation/encoding/EOL/language status contributions
  (clickable via `ToolbarStatusItem.onSelect`), `problems-status`
  shell element, VS Code profile status-bar set as layout data;
  2 parity boxes flipped (18/652 checked).
- 2026-12-27 document: Paragraph sort (text/number/date, asc/desc,
  header row; selected paragraphs, cursor run, or table rows by first
  cell — pure `src/lib/document/sort-paragraphs.ts`), show/hide
  formatting marks (¶ ends, space dots, tab highlight, ↵ breaks;
  Ctrl+Shift+8, view-only decorations), tab stops (preset positions,
  left/center/right/decimal/bar alignment, leaders, clear to default;
  Tab inserts a tab character; stops per paragraph, Typst marker +
  `#h(1.27cm)` round-trip). Unit tests + typst compile verified.
  Parity 44→47 checked / 742 remain.
- 2026-12-27 code quality: `ChatPanel.tsx` split 910 → 364 lines;
  conversations sidebar, contributions hook, dialogs and empty state
  extracted to `src/components/chat/*`, behaviour identical.
- 2026-12-27: strict-plus exactOptionalPropertyTypes vendor slice:
  diagnostics-targeted codemod widened optional props that callers
  already pass as `undefined` to `?: T | undefined` across hairline +
  react-bits (406 → 89 vendor diagnostics), plus ToolbarAction /
  TooltipOptions shortcut fields; total measured 864 → 521,
  baseline shrunk 693 → 521. Remaining mass is server zod/Octokit
  boundaries (github/image/kicad) and pre-existing non-flag errors.
- 2026-12-27: PCB slice 12 symbol editor (§3): editable symbol model
  (pin graphic styles/alternates, units, De Morgan body styles, filled
  graphics, field visibility/position, footprint filters), derived
  symbols + resolve, DIP/QFP/BGA wizards (JEDEC BGA letters), pin-table
  TSV bulk edit/sort, datasheet pin-list import, pin + KLC-style checker
  with severities, library tree/search, fields table, copy/export/import
  `.kicad_sym`; `src/lib/kicad/symbol-editor.ts`, `kicad.symbol.*`
  auto-MCP (128 kicad tools), Symbol sub-editor tab with SVG preview.
  17 parity boxes flipped (91 checked / 440 open); verified unit tests
  7/7 + `scripts/kicad-smoke.ts` all ok.
- 2026-12-27: UX phase 13 i18n parity (`docs/plans/ux-phase13.md`):
  EN/CS/SK key parity enforced in verify
  (`tests/unit/i18n-parity.test.ts` + pure `src/lib/i18n-parity/`,
  missing/empty/placeholder-mismatch over shipped resources,
  `resources` exported, html-lang sync DOM-guarded); restored 34
  missing Slovak `music.*` statistics/history keys (orphaned Slovak
  duplicate block removed from `cs`), translated slide/sheet
  English leakage in CS/SK; 818 keys per locale, unit tests 3/3.
- 2026-12-27: Image parity slice 8 (AI): server segmentation
  (subject/sky/background/people/landscape/object, mask selections),
  remove background, sky replacement, 14 neural-filter equivalents,
  generative fill/remove/expand with variations, upscale, model
  registry, prompt guardrail/history, provenance + PNG content
  credentials; `image.ai*` auto-MCP, panel AI section, smoke-verified.
  Deterministic classical-CV/procedural engines, no new dependencies;
  hosted/ONNX model quality pending Patrik's dependency pick.
- 2026-12-27: Vector parity slice 6 (effects + envelopes/blends/
  repeats): live-effect stack on appearance (warp/distort/stylize/
  transform/puppet/crop-marks/scribble/arrowheads, shadow/glow/feather
  silhouettes), envelope warp/mesh/top-object, blend smooth/steps/
  distance + spine, radial/grid/mirror repeats, warp tool group +
  reshape, Effects panel + Effect/Object menus, raster-effects
  resolution setting; evaluated form shared by renderer/SVG/expand;
  15 new illustrator.* procedures auto-MCP; parity 82 -> 94/714.
- 2026-12-27 music slice 12: automix/harmonic mixing — transition
  scoring (Camelot relation, folded BPM, energy arc, loudness) +
  crossfade plan, greedy set builder with artist spacing, harmonic-next
  ranking, seeded smart shuffle; `music.automixPlan/harmonicNext/
  automixSavePlaylist` auto-MCP, Automix view, EN/CS/SK. Parity
  97→100 checked / 388 open.
- 2026-12-27 code quality: `KeychainPanel.tsx` split 1321 → 830 (contributions hook, dialogs, sidebar extracted to `components/keychain/*`; type-labels + category-count helpers, unit tests 2/2). Behaviour identical.
- 2026-12-27: UX phase 14 onboarding profile picker
  (`docs/plans/ux-phase14.md`): first-run welcome surface shows
  Dockflow/VS Code/Claude/ChatGPT/macOS/Windows (+ user profiles)
  as cards above the setup checklist; choosing one activates it via
  the Settings → Profiles patch path so the real shell restyles
  instantly (live preview, per-profile snapshots, no special
  cases); pure ordering in `src/lib/profile-picker/`, unit tests
  3/3, EN/CS/SK copy, §1 P1 box flipped.
- 2026-12-27: Blender slice 9 text objects (§5): `BlenderText` data
  (body/font/bold/italic/size/align/spacing/shear/extrude/bevel/
  offset/resolution/fill/text-box/follow-curve), server HarfBuzz
  shaping via shared type engine (`shapeRun` gained bold/italic
  style selection), pure `evaluate-text.ts` layout (wrap/justify/
  align/shear/follow-curve bend) + hole-aware glyph triangulation
  with bevel profile rings (analytic ring volume, manifold);
  evaluated mesh cached on `object.mesh` on every text mutation and
  scene save; `blender.textFonts/updateText/textStatistics/
  convertTextToCurve` auto-MCP; TextProperties sidebar + Add > Text;
  unit tests 9/9, smoke incl. CS/SK diacritics shaping + MCP tools.
  Parity boxes stay unchecked (715 open), partials annotated.
- 2026-12-27: Styling §K accessibility parameters: colour-blind-safe
  accent presets (`appearance.accentPreset`, Okabe-Ito palette, wins
  over custom accent colour) + font-size floor
  (`appearance.fontSizeFloor` raised over `appearance.fontSize`,
  independent of UI zoom); both theme-managed, pure resolvers in
  `src/lib/accessibility/`, unit-tested. STYLING-ENGINE 171→173 done.
- 2026-12-27: bundle/CSS/knip fix (branch `agent/bundle-css-knip`):
  initial CSS 1046→421 KiB (430,745 B, gzip 53,296 B) (Tailwind `@source not` Hairline/React Bits
  vendor dirs + explicit `@source` for the 7 used Hairline files;
  xyflow/xterm CSS panel-imported only; repaired `":root` stray quote
  and a `*/` inside a comment that silently dropped rule blocks).
  Initial JS 2806→2293 KiB raw (2,348,142 B) / 685→569 KiB gzip
  (582,279 B) after merging current main, all perf budgets pass: CS/SK locales lazy (`ensureLanguage`), non-default builtin
  profile layers lazy (`ensureBuiltinProfile`, manifests static),
  theme registry/presets split to `theme-registry.ts`, zod moved out
  of shell graph (`settings-validation.ts`, `document-mirror.ts`),
  shell edit panel lazy (`ShellEditPanel.tsx` +
  `lib/shell-layout-actions.ts`), settings schema metadata split
  (`settings-schema.ts` lazy, generated `settings-defaults.ts` in shell,
  drift-tested), global context menu lazy behind
  `GlobalContextMenuHost` (first right-click captured, idle prefetch),
  GitHub connect dialog lazy, sidebar Source Control/Repository views
  lazy (`lib/git-diff-request.ts` split out). Knip 61 fresh → 0 (dead exports/
  types pruned, baseline shrunk by 6 already-gone items, missing
  `dashArray` import wired in diagram `to-rf-edges`, Palette export +
  SHAPE_OPTIONS wiring restored — build was broken on main). Phantom
  deps declared: sharp/jszip/ag-psd/pptxgenjs.

- 2026-12-27 CAD parity slice 8 (parametric history §9): timeline
  marker rollback + feature groups, warning feature states, delete
  with reference healing, recompute-all; parameters unit/comment/
  favourite + search/sort, model parameters with renames, unit-aware
  and conditional expressions, circular-reference detection, CSV;
  configurations/design table with part numbers + CSV, applied
  server-side (`src/lib/cad/history.ts`); panel History section;
  `cad.deleteFeature/modelParameters/*Csv/snapshotConfiguration/
  recomputeAll` auto-MCP. 17 parity boxes flipped (127 checked),
  analytic configuration/marker smoke volumes + unit tests 12/12.

- 2026-12-27 CAD parity slice 9 (materials & appearance §10):
  34-entry physical material library (density/yield/ultimate/E/
  Poisson/thermal) + 33-entry PBR appearance library in
  `src/lib/cad/materials.ts`; assign per body/component with live
  mass (volume × density, mass-weighted centroid analysis), custom
  copies with property editors, per-face appearance overrides with
  removal returning to body, appearance-follows-material sync,
  texture scale/rotation/bump, decals, reference canvases with
  two-point calibration, configuration material/appearance variants;
  viewport renders resolved appearance (face groups, planar-UV
  textures, decal/canvas planes); panel Materials section;
  `cad.materialLibrary/appearanceLibrary/assignMaterial/copyMaterial/
  assignAppearance/copyAppearance/resolveAppearance/massAnalysis/
  calibrateCanvas` auto-MCP. 12 parity boxes flipped (139 checked),
  analytic mass/calibration smoke + unit tests 8/8. Partials:
  account-wide custom library, decal chain-faces, §15 render.
- 2026-12-27: CAD slice 10 simulation (§11): voxel hex-8 FEA engine
  `src/lib/cad/simulation.ts` over the recomputed mesh (occupancy ray
  cast with edge jitter, Jacobi-PCG, worst-Gauss-point stress),
  studies stored on the design (static, nonlinear secant plasticity,
  modal inverse iteration, thermal steady/transient, thermal stress,
  initial-stress buckling, Basquin fatigue, SIMP-lite shape
  optimisation with preserve regions), face/sphere selectors,
  force/pressure/moment/gravity/remote/bearing/temperature/heat
  loads, fixed/pinned/frictionless/prescribed constraints, penalty
  contacts + bolt/pin/spring/rigid-link connectors, per-study feature
  suppression, mesh quality + convergence, probe/reactions/safety
  factor, study comparison, PDF report; panel Simulation section;
  `cad.simulationStudyTypes/Solve/Convergence/Compare/Probe/Report`
  auto-MCP. 22 parity boxes flipped (161 checked / 559 open),
  cantilever/thermal/modal analytic unit tests 7/7 + cad-smoke all ok.
  Partials: async job queue, viewport contour, deformation animation,
  large-deformation update, editable optimised body, drop test,
  electronics cooling.
- 2026-12-27: CAD slice 11 generative design (§12): SIMP topology
  optimisation `src/lib/cad/generative.ts` over the §11 voxel FEA
  (density^p stiffness scaling + optimality-criteria iterations),
  preserve/obstacle selectors, load cases sharing the simulation
  setup, manufacturing sensitivity filters (additive overhang
  support along build direction, milling tool-access reachability +
  min-tool-radius smoothing, casting/die draw monotonicity),
  material candidates with cost/kg, minimise-mass (safety-target
  volume adaptation) / maximise-stiffness objectives, ranked
  outcomes per material × method (mass, stiffness, physical stress,
  safety factor, estimated cost, manufacturability, SVG thumbnail);
  server in-memory job registry (progress/cancel/outcome count),
  outcome filter + mass/stiffness/cost scatter, outcome-to-design
  as grouped run-length box primitive features; panel Generative
  section (setup, job progress, thumbnail grid + filters, detail,
  scatter, insert); `cad.generativeMethods/Solve/Start/Job/Cancel/
  Filter/Scatter/OutcomeToDesign` auto-MCP. 12 parity boxes flipped
  (173 checked / 547 open), unit tests 5/5 + cad-smoke all ok.
  Partials: voxel-box outcome body (no surface-fitted B-rep), job
  registry in-memory only.
- 2026-12-27: CAD slice 12 CAM (§13 setup/tooling + 2D milling):
  setups per design (stock box/cylinder/from-body + offsets, WCS
  origin + axis mapping, fixture/avoid bounds, machine definitions
  mill/turn/mill-turn with travel limits), tool library (flat/ball/
  bull-nose/drill/tap/chamfer/V-bit/turning/boring, geometry/flutes/
  material/holder/stick-out) with custom tools + JSON import/export,
  cutting-data presets per tool × workpiece material, operation
  templates save/apply; server toolpath generation
  `src/lib/cad/cam.ts` (face, trochoidal adaptive clearing, pocket
  rough/finish/ramp, contour compensation/leads/tabs, slot, internal
  thread milling, bore, engrave, trace, chamfer, drill/peck/
  chip-break/ream/bore/counterbore/tap) as a cancellable job with
  progress + stale-hash flagging; heightmap stock-removal simulation
  with gouge/holder/rapid/fixture checks, Fanuc/Haas/Mazak/GRBL/
  Marlin posts (canned cycles where supported, program/comments/
  tool-change/coolant options), HTML setup sheet, machining-time
  estimates (`src/lib/cad/cam-post.ts`); panel CAM section (setup/
  operation editors, job progress, toolpath preview, remaining-stock
  heightmap, G-code/setup-sheet/tool downloads); `cad.camLibrary/
  Generate/Start/Job/Cancel/Simulate/Post/SetupSheet/ImportTools/
  ExportTools` auto-MCP. 28 parity boxes flipped (201 checked /
  519 open), unit tests 8/8 + cad-smoke all ok. Partials: per-setup
  model picker, account-wide tool library table, external thread
  milling; 3D milling/turning/additive remain in §13.
- 2026-12-27: Blender slice 10 NURBS surface objects (§5):
  `BlenderSurface` tensor-product rational B-spline control net
  (U/V order/resolution/cyclic/endpoint, per-point weights) evaluated
  server-side by `evaluate-surface.ts` (shared Cox-de Boor basis with
  curves; cyclic directions wrap face indices, no seam duplicates);
  patch/cylinder/sphere/torus presets with evaluated radii/areas
  analytic-verified; operators move/weight/switch-direction/
  transpose/toggle-cyclic/extrude/subdivide/delete-row with net-size
  guards; `blender.updateSurface/surfaceOperator/surfaceStatistics`
  auto-MCP; Add > NURBS Patch/Cylinder/Sphere/Torus,
  SurfaceProperties sidebar, selected control-cage overlay,
  convert-to-mesh + glTF export; unit tests 8/8, smoke incl. MCP
  tools. Parity boxes stay unchecked (715 open), partial annotated.
- 2026-12-27: Blender slice 11 lattice objects + Lattice deform
  modifier (§5/§3): `BlenderLattice` U/V/W control grid over the unit
  box in lattice-object local space, per-axis linear/cardinal
  (Catmull-Rom)/B-spline interpolation, outside flag with
  extrapolation, operators move-point/set-resolution (trilinear
  shape-preserving resample, 32768-point cap)/set-interpolation/
  set-outside/mirror/reset, statistics — pure
  `src/lib/blender/evaluate-lattice.ts`; modifier evaluation gained
  scene context so lattice deform maps through both objects'
  evaluated transforms (Euler XYZ) with strength blend, wired into
  viewport echo, `evaluatedObject`, `applyModifier` and glTF export;
  `blender.updateLattice/latticeOperator/latticeStatistics` auto-MCP;
  Add > Lattice, LatticeProperties sidebar, always-visible cage,
  modifier object picker + strength. Unit tests 12/12 (identity,
  analytic lift/strength/outside/transform), smoke incl. glTF
  deformation + MCP tools. Parity boxes stay unchecked (715 open),
  partials annotated (vertex group, edit-mode point dragging).
- 2026-12-27: Blender slice 12 empty/light/camera/speaker objects
  (§5): `BlenderEmpty` (8 display types, image billboard
  opacity/offset/depth/visibility flags), `BlenderLight`
  (point/sun/spot/area, power/colour/radius/shape/spot cone+blend/
  shadow/cutoff/specular, illuminance readout), `BlenderCamera`
  (perspective/orthographic, focal/sensor fit/shift/clip, DOF,
  passepartout, safe areas, background images, FOV derived),
  `BlenderSpeaker` (volume/pitch/mute, 3 distance models, cone,
  gain readout) — pure `src/lib/blender/scene-objects.ts` (defaults,
  normalize/clamp, FOV/frustum/illuminance/spot-cone/gain, helper
  segments); `blender.updateEmpty/updateLight/updateCamera/
  updateSpeaker/sceneObjectStatistics` auto-MCP; Add presets per
  light type + empty display type; SceneObjectProperties sidebar;
  viewport helpers + real three.js lights + empty-image plane;
  glTF camera lens/clip + KHR_lights_punctual (area/speaker/empty
  in node extras). Unit tests 18/18 (analytic FOV/illuminance/gain/
  helpers), smoke incl. glTF lights + MCP tools. Parity boxes stay
  unchecked (715 open), partials annotated (image/sound asset
  pickers, shadow mapping, camera-view rendering, speaker playback).
- 2026-12-27: Blender slice 13 volume + point cloud objects (§5,
  completing the §5 object types): `BlenderVolume` dense voxel
  domain with named float/vector/colour grids (smoke/fog/cloud/
  empty presets, deterministic fbm cloud, density + temperature),
  clipping, step rate, threshold volume-to-mesh (exposed voxel
  faces, fog = exact domain box), slice extraction + preview, grid
  operators (fill/clear/scale/invert/blur/paint-sphere/add/delete/
  rename/resample), Principled Volume shader binding;
  `BlenderPointCloud` radius/colour points + typed attribute
  columns aligned through operators, grid/sphere/box/helix presets
  + seeded scatter, attribute lifecycle, convert-to-mesh
  (octahedron per point) — pure `evaluate-volume.ts` /
  `evaluate-point-cloud.ts`; `blender.updateVolume/volumeOperator/
  volumeStatistics/volumeSlice/updatePointCloud/pointCloudOperator/
  pointCloudStatistics` auto-MCP; Add presets;
  VolumeProperties/PointCloudProperties sidebars; viewport
  transparent/wire threshold mesh + bounds/slice plane + coloured
  points; glTF volume mesh + shader extras, point cloud POINTS +
  COLOR_0 with radius/attributes in extras. Also fixed a missing
  `and` drizzle import in `src/server/blender.ts` (save path).
  Unit tests 15/15, smoke incl. glTF + MCP tools. Parity boxes stay
  unchecked (715 open), partials annotated (OpenVDB IO, volumetric
  rendering, point material/geometry-nodes).
- 2026-12-27: PCB parity slice 13 (footprint editor §4): editable model
  over `.kicad_mod` (pad margins/clearance/zone-connection/custom
  primitives, 3D model offset/scale/rotate round-trip;
  `footprint-file.ts` split from library-files), chip/SOIC/QFP/QFN/
  BGA/DIP/header wizards (QFN exposed pad + thermal vias, BGA ball-map
  depopulation), pad arrays (row/column/serpentine/alphanumeric),
  courtyard/silkscreen pin-1/polarity generators, checker
  (courtyard/silk-over-pad/numbering/drill/annular/overlap), IPC-7351
  naming, pin/pad mapping, pad-table TSV, import-from-board,
  copy/export/import `.pretty`; `kicad.footprint.*` auto-MCP (148
  kicad tools), Footprint sub-editor tab with SVG preview. 18 parity
  boxes flipped (109 checked / 422 open); verified unit tests 8/8 +
  `scripts/kicad-smoke.ts` all ok. Canvas pad/graphic drawing,
  Bézier/dimensions and in-place save permissions remain partial.
- 2026-12-27: PCB parity slice 14 (simulation §7): ngspice 42 server
  binary installed to ~/workspace/tools/ngspice (approved stack;
  ensure-stack reinstalls from Ubuntu .deb), host-gated argv-only
  runner with fixed control block + validated user SPICE text (no
  .control/shell), netlist from connectivity compiler (pin-name
  ordering, auto-driven power nets, probes), built-in
  diode/BJT/MOSFET/op-amp/switch models + user .model/.subckt text,
  OP/DC/AC/tran/noise/TF/PZ/disto, parameter sweep + seeded Monte
  Carlo, tuner sliders, waveform viewer (cursors, measurements, FFT,
  magnitude/phase), convergence diagnostics + option presets, CSV/
  netlist export, named setups; `kicad.spice.*` auto-MCP (155 kicad
  tools), Simulation sub-editor tab. 18 parity boxes flipped (127
  checked / 404 open); verified unit tests 14/14 + kicad-smoke real
  ngspice OP/AC runs. On-canvas probe placement, schematic-text
  directives and setup Postgres sync remain partial.
- 2026-12-27: PCB slice 15 manufacturing outputs §9 completion: Gerber
  aperture-macro/format/unit/origin + Excellon zero/unit/origin/header
  options, position Gerber + DNP/variant, fab presets
  (JLCPCB/PCBWay/Aisler/Eurocircuits), IPC-2581C, ODB++, layer plots
  SVG/DXF/HPGL/PS/PDF, assembly/fabrication drawings, interactive HTML
  BOM, job sets + zip + manifest, fingerprint stale detection, variant
  bundles; output router extracted (`src/server/kicad-output.ts`),
  Outputs sub-editor tab; 164 kicad MCP tools, 18 parity boxes flipped
  (145 checked / 386 open), unit tests 13/13 + kicad-smoke all ok.
- 2026-12-27: PCB slice 16 import/export §10: Eagle .sch/.brd/.lbr XML,
  EasyEDA JSON, gEDA schematic, PADS ASCII, Altium .PrjPcb manifest +
  binary OLE/Allegro detection, netlist import (KiCad/Cadstar/OrCAD
  PCB II/PADS) onto board pad nets, DXF import ($INSUNITS scaling,
  layer mapping) + DXF export (units/origin), STEP AP214 board export
  + STEP outline import, IDF .emn/.emp export + .emn import,
  schematic/board SVG, scaled image graphics; conversion reports
  (mapped/approximated/dropped) on every importer; Transfer tab;
  181 kicad MCP tools, 9 parity boxes flipped (154 checked / 377
  open), unit tests 14/14 + kicad-smoke all ok. Binary Altium
  SchDoc/PcbDoc + Allegro geometry and CADSTAR design import remain
  partial (translator/ASCII export route).
- 2026-12-27: Styling §W layer diff + export completeness
  (`docs/plans/styling-layer-diff.md`): Settings → Profiles “What it
  changes” diffs the active stack or any profile against schema/extra
  defaults per setting (theme vars/icon mappings/context menu per
  subkey, winning + overridden layers, filterable; pure
  `src/lib/profile-diff/`); unit test round-trips dock/rail settings +
  theme vars through profile export/import and asserts every dock/rail
  key is theme-managed. STYLING-ENGINE 173→175 done / 61 open.
- 2026-12-27: Code-quality slice: SettingsPanel split 1560 → 996 —
  PinnedPanelsEditor, KeybindingsEditor and SettingFieldControl (with
  its lazy colour picker) extracted verbatim to
  `src/components/settings/*`; behaviour identical, Biome clean on
  touched files apart from pre-existing panel warnings.

- 2026-12-27: Repository parity slice 11 (Projects, 120→124/176):
  `src/server/github-projects.ts` + `github-projects-graphql.ts`
  (ProjectV2 GraphQL, auto-MCP via integrations spread) — viewer/owner/
  repo project list, detail with fields/views/workflows/repositories/
  status updates/items (normalised field values), create/copy/update/
  delete project, field create/rename/delete (single-select options,
  iterations), add issue/PR + draft, convert draft, set/clear field
  value, archive/unarchive/remove item, link/unlink repository, delete
  workflow, status updates. Pure board/roadmap/filter/progress logic
  `src/lib/github-projects.ts` (unit-tested); UI `projects.tsx` +
  `project-list.tsx` + `project-items.tsx` (board/table/roadmap from
  the project's own views), header/toolbar entry, repo Projects tab,
  `/users|orgs/<login>/projects/<n>` URLs route in-app. Views and
  workflows are read-only in GitHub's GraphQL API (workflow delete
  excepted) — annotated in UI + parity, not faked. Live GitHub data
  not exercised (no test token; Patrik's account untouched).

- 2026-12-27: Repository parity slice 12 (Security §15, 124→128/176):
  `src/server/github-security.ts` (`githubSecurityProcedures`,
  auto-MCP via integrations spread) — security policy file
  (SECURITY.md/.github/docs lookup, create/edit with a commit) +
  private vulnerability reporting toggle, repository advisories
  (list by state, draft create/edit, publish/close, CVE request),
  dependency graph SPDX SBOM packages + dependency-review diff
  (base...head, vulnerable additions flagged), Dependabot config
  view/edit/create with shape validation, CodeQL default setup
  (state/languages, enable/disable, query suite, threat model), and
  delegated push-protection bypass requests (list by status,
  approve/deny with audit message via the raw
  `/bypass-requests/secret-scanning` REST route — Octokit has no
  method yet; payload mapped defensively, secret values never
  carried). Pure helpers `src/lib/github-security.ts` (unit-tested);
  UI security tab sections in `security.tsx` +
  `security-sections.tsx` + `security-dependencies.tsx`. Features a
  repository has not enabled answer `unavailable`, matching alerts.
  Live GitHub data not exercised (no test token; Patrik's account
  untouched).
- 2026-12-27: Repository parity slice 13 (Insights + Packages,
  128→131/176): `src/server/github-insights.ts`
  (`githubInsightsProcedures`, auto-MCP via integrations spread) —
  insights aggregate (pulse, contributor statistics, commit activity,
  code frequency, participation, punch card, traffic
  views/clones/top paths/referrers, fork network; HTTP 202
  statistics-still-computing and traffic without push access answer
  `unavailable` per section) and owner packages (list across
  container/npm/maven/nuget/rubygems/docker with this-repository
  filter, detail, versions active/deleted, delete/restore package +
  version; user-vs-org resolved server-side). Pure summaries
  `src/lib/github-insights.ts` (unit-tested); UI Insights + Packages
  repo tabs (`insights.tsx`, `packages.tsx`); insights/packages URLs
  route in-app. Live GitHub data not exercised (no test token;
  Patrik's account untouched).

- 2026-12-27: Repository parity slice 14 (filters + templates):
  structured issue/PR filters (label/author/assignee/mentioned/
  milestone/reviewer/draft) + raw search syntax via search API
  (`githubThreadSearch`), issue markdown templates + YAML issue forms
  (fields/required/dropdown/checkboxes, config.yml blank-issues +
  contact links) and PR templates (`githubTemplates`), filter bars +
  template picker/form in create dialogs; pure logic unit-tested
  (8/8). Parity 131→135/176.

- 2026-12-27: Repository parity slice 15 (PR merge readiness):
  mergeability/conflicts guidance + behind-by, update branch,
  GraphQL auto-merge enable/disable + merge queue enqueue/dequeue,
  CODEOWNERS owners for changed files + required-review state from
  branch protection, linked closing issues (GraphQL + keyword-parse
  fallback), check detail (output + annotations) with re-request /
  workflow / failed-jobs re-run; pure logic unit-tested (11/11),
  Octokit method names verified against the installed package.
  Parity 135→140/176. Live GitHub data not exercised (no test token;
  Patrik's account untouched).

- 2026-12-27: Repository parity slice 16 (issue relationships +
  development): sub-issues/parent with progress (add by reference,
  create, remove), organisation issue types set/clear, transfer
  issue, linked PRs + linked development branches, saved replies in
  the comment composer (local), convert-to-discussion recreate flow
  (no GitHub convert API, annotated partial). Parity 140→144/176.
  Unit tests 9/9, github-smoke slice-16 wiring check.

- 2026-12-27: Repository parity slice 17 (shell integration):
  in-panel route history (back/forward buttons, toolbar, rebindable
  keybindings), toolbar follows the focused route (new issue/PR,
  notifications, clone, refresh, route readout), paste + omnibar
  github.com deep links, clone into workspace (toolbar + context
  action, activates the clone), last route persisted per account,
  context-bus capture fetches full issue/PR/repo server-side for
  Chat/Percy/ACP; Source Control integration box evidenced
  (GitHubSection). Parity 144→152/176. Unit tests 8/8,
  github-smoke slice-17 wiring check.

- 2026-12-27 Music slice 15 (global search + discovery): typo-tolerant
  ranked library search with filters/facets, recent searches, browse
  home sections, local explained recommendations, similar artists,
  artist top tracks, audio-feature neighbours; `music.globalSearch/
  home/recommendations/similarArtists/artistTopTracks/audioNeighbours`
  auto-MCP, Discover view, EN/CS/SK. Parity 111→118 checked / 370 open.

- 2026-12-27 Music slice 16 (artist/album enrichment): artist pages
  (Wikipedia bio, Wikidata/Commons image, MusicBrainz discography
  completeness + missing albums, related artists), follow-artist
  new-release alerts, album credits + booklet images (Cover Art
  Archive), release-variant grouping, explicit/clean badges,
  own-stats popularity; `music.enrichmentOverview/artistPage/
  followedNewReleases/albumCredits/releaseVariants/trackPopularity`
  auto-MCP, Enrichment view, EN/CS/SK. Parity 118→125 checked /
  363 open.

- 2026-12-27 Music slice 17 (social & sharing): per-surface privacy
  profile (defaults private), token share links for
  track/album/playlist with start-at timestamps, visibility, expiry,
  revocation, save-shared-to-library (metadata only), 1200×630
  share-card PNGs, follows + activity feed, likes/comments/reports/
  blocks; `music.social*/createShare/resolveShare/shareCard/
  activityFeed` etc. auto-MCP, Share & social view, EN/CS/SK, 7 new
  tables (db:push on merge). Parity 125→134 checked / 354 open.

- 2026-12-27 Music slice 18 (devices & remote control): Connect-style
  per-account in-memory device registry, 4 s heartbeat presence with
  extrapolated now-playing, remote transport/volume command queues,
  queue+position transfer between clients (source paused, wireless
  latency compensated), rename/forget, car mode, headphone-removal
  pause where labels are exposed; `music.deviceHeartbeat/devices/
  deviceCommand/transferPlayback/deviceForget` auto-MCP, Devices
  view, EN/CS/SK. Parity 134→139 checked / 349 open.
- 2026-12-27: Code-quality leaf-lib splits: `browser-url.ts` (129) and
  `keychain-otp.ts` (185) split one function per file into
  `src/lib/browser-url/` + `src/lib/keychain-otp/`, barrels keep the
  public API; new unit tests 13/13, browser + keychain smokes pass.
  GlobalContextMenu/App skipped this slice — unmerged VS Code status
  pickers touch both.
- 2026-12-27: Vector parity slice 7 (formats + prepress): colour
  mode/bleed/Document Info+XMP in the model, pure prepress engine
  (detection, separations, preflight, print tiling/marks, package
  report) + EPS/DXF codecs with itemised import reports, server PDF
  renderer (7 presets incl. PDF/X, trim/bleed boxes, marks,
  overprint/transparency states), .ai/.ait private-data round-trip,
  foreign PDF extraction, SVGZ + raster export, print + package,
  Prepress panel; 12 new illustrator.* procedures auto-MCP;
  parity 94 -> 112/714.
- 2026-12-27: Vector slice 8 (trace, perspective, data, automation):
  placed-image node + links/crop/effective-ppi, deterministic Image
  Trace (presets, abutting/overlapping, server sharp decode),
  perspective grid + attach, measure + live dimensions,
  variables/data sets + XML + batch export, nine graph types,
  actions + batch, sandboxed script API; `illustrator.*` auto-MCP,
  Trace & Data panel. Parity 112 -> 144/714 (32 boxes flipped).
- 2026-12-27: Vector slice 9 (3D + web/export + polish): 3D live
  effects (extrude/revolve/inflate/rotate, presets, lighting,
  materials, map art) as shaded faces in the evaluated form; Export
  for Screens/Asset Export/slices/image maps/Save for Web/icons/
  batch+history/copy-paste SVG/animated SVG; alt/decorative/
  hyperlinks in SVG, colour-vision + contrast + a11y tree; workspace
  presets/custom, shortcuts rebind/conflicts, preferences schema;
  16 new illustrator.* procedures auto-MCP, Export + Workspace
  panels, zoom 6400%. Parity 144 -> 176/714 (32 boxes flipped).
- 2026-12-27: Vector slice 10 (artboards + layers): layer/sublayer model
  (template/print/dim/outline/colour, comps, paste-remembers), active
  artboard/layer + user presets in the document; pure structure engine
  (presets, rearrange/fit/convert/release, range syntax, paste-on-all,
  snap, release-to-layers sequence/build, merge/flatten, group/arrange);
  evaluation honours hidden/template/outline layers, print drops
  non-printing; SVG round-trips artboards + layers; Artboard tool
  (Shift+O) + canvas overlay + Artboards/Layers panel; 28 new
  illustrator.* procedures auto-MCP. Parity 176 -> 204/714 (28 boxes).
- 2026-12-27: 3D parity slice 14 sculpt mode (§6 core): 22 brushes
  (draw/clay/layer/inflate/crease/smooth/flatten/fill/scrape/pinch/
  grab/snake-hook/rotate/slide-relax/mask/face-set/paint + variants)
  over deterministic server strokes (spacing resample, falloff
  presets + custom curve, pressure, plane offset, autosmooth, XYZ
  mirror symmetry), per-vertex mask + paint colour and per-face
  face sets on the mesh rendered as vertex colours, mask operators
  (invert/clear/blur/sharpen/expand/contract), face sets by
  normals/random/expand/shrink, 9 whole-mesh filters, voxel remesh
  (occupancy grid, manifold welded quads, analytic cube volume),
  dyntopo detail flood (edge splits, interpolated mask/colour);
  Sculpt mode in the panel mode menu, viewport stroke capture +
  brush ring, SculptProperties sidebar; 6 new blender MCP tools;
  sphere/cylinder primitive winding corrected to outward normals.
  Parity boxes stay unchecked per convention (715 open, §6 items
  annotated partial); unit tests 11/11 + blender-smoke.
- 2026-12-27: Repository slice 18 (repo-home completion): GeoJSON map
  preview (projection, feature/geometry/bounds/properties) and binary +
  ASCII STL shaded isometric preview (`githubFilePreviewBytes`, capped)
  in the file view; in-file symbol navigation (declaration extraction
  across TS/JS/Python/Go/Rust/Java-style syntax, symbol bar reveals the
  line in Monaco); About sidebar editor (description/website/topics via
  `githubUpdateRepoAbout`) + environments with protection rules in the
  repo-home aggregate; code-search jump to line (fragment resolved in
  the file view, blob `#L` anchors route with line). Pure
  `src/lib/github-repo-home.ts`, unit tests 10/10, github-smoke 44/44.
  Parity 152 -> 156/176.
- 2026-12-27: Styling §W profile inheritance + keybindings layer
  (`docs/plans/styling-profile-inheritance.md`): manifest `extends`
  (parent chain stacks first, child wins per key, cycle/missing/depth
  guarded, Extends picker + expanded-stack diff/modified detection);
  sixth layer kind `keybindings.json` (`keybindings.overrides`
  theme-managed, per-command merge + user diff, parse sanitisation,
  save-current captures live bindings, editor reset pins defaults over
  stack bindings; built-ins ship the folder file, VS Code keymap data
  remains its slice). STYLING-ENGINE 175→177 done / 59 open; §W complete.
- 2026-12-27: PCB slice 17 libraries + content manager §11:
  sym/fp-lib-table parse/serialize (nickname/URI/type/options/
  visibility), global-vs-project precedence, add from
  file/directory/URL/git, integrity check, official library index,
  unified catalogue search with parametric engineering-range field
  filters, favourites/recent, datasheet/3D indicators, embedded
  copies, PCM repository browse (SSRF-guarded fetch) +
  install/update/remove with KiCad compatibility + update checks,
  legacy .lib/.mod migration; Libraries tab; 201 kicad MCP tools,
  14 parity boxes flipped (168 checked / 363 open), unit tests 13/13
  + kicad-smoke all ok. Official library/model content bundles
  remain (index bundled, contents load on add).
- 2026-12-27: PCB slice 18 Python scripting/plugins/CLI §12:
  sandboxed server-side Python (audit hooks refuse file/process/
  network, CPU/memory/output limits, 10 s timeout, host-access
  gated) with a `pcbnew` shim (board/footprints/pads/tracks/vias/
  nets/zones/design settings, FromMM/ToMM/VECTOR2I, ActionPlugin)
  + `dockflow` board/schematic/erc/drc objects; mutations validated
  and applied in TypeScript; PCM-compatible plugin packages +
  project/account discovery (project shadows account) + loose
  classic action plugins; headless `kicad-cli`-style executor
  (ERC/DRC exit codes + JSON, Gerber/drill/pos/BOM/PDF/STEP/SVG/
  netlist exports, sch/pcb upgrade, jobset list/run via the same
  §9 engine); example gallery; Scripting tab; 209 kicad MCP tools,
  12 parity boxes flipped (180 checked / 351 open), unit tests
  10/10 incl. real sandbox refusals + kicad-smoke all ok.
  Net-class scripting objects remain.
- 2026-12-27: Code quality: `src/server/music.ts` split (1151 -> 45) —
  procedure groups + one-function-per-file helpers in
  `src/server/music/`, router composition only in `music.ts`;
  behaviour identical (109 procedures, same names/order).
- 2026-12-27 document styles slice (§2 Styles): built-in Quick Styles
  catalogue as data (`src/lib/document/styles.ts`: paragraph + character
  styles, based-on/next, recommended/quick flags), `styleId` paragraph
  attr + `characterStyle` mark with direct formatting layered on top,
  Style toolbar gallery, Styles sidebar pane (preview,
  recommended/all/in-use), Word style shortcuts, Enter next-style,
  clear style, select-all-instances highlight; Typst serializer emits
  named `#dockflow-style-<id>` functions defined once per document and
  the parser round-trips them. Unit tests 12/12 + typst compile
  verified. Parity 47→53 checked / 736 remain.
- 2026-12-27 document find slice (§2 Editing): Find/Replace/Go To
  transient bar replacing the basic find bar (`DocumentFindBar.tsx`,
  WysiwygEditor shrank ~80 lines): match highlighting + navigation
  results with snippets/count, advanced options over the pure
  `src/lib/document/find-replace.ts` engine (case, whole words,
  prefix/suffix, Word wildcards with groups, sounds-like Soundex,
  all word forms, ignore punctuation/white-space, ^ special codes,
  formatting + style filters), replace one/all preserving marks
  with ^& / \1 expansion, Go To kind picker with Word entry syntax
  (page/section/line/bookmark/table/graphic/object/heading live;
  footnote/endnote/field/equation/comment collect by name as those
  node kinds land), Ctrl+F/H/G. EN/CS/SK strings. Unit tests 11/11
  + i18n parity; parity 53→57 checked / 732 remain.
- 2026-12-27 document editing slice (§2 Editing remainder): pure
  `src/lib/document/autocorrect.ts` engine (capitalisation rules,
  replacements + exceptions, math autocorrect + scripts, AutoText
  expansion, word/sentence/paragraph ranges, formatting signature,
  autoformat block patterns; unit tests 11/11) wired into
  WysiwygEditor — AutoCorrect as you type, F8 extend selection,
  Alt+drag rectangular selection (delete/copy), click-count
  selection, multi-level undo dropdown with step labels, F4 repeat,
  AutoFormat document command, and a transient Editing bar
  (AutoCorrect toggles/exceptions/replacements, AutoText gallery +
  save selection, Selection pane with show/hide/reorder). EN/CS/SK
  strings; parity 57→67 checked / 722 remain (Dictate + Editor pane
  entry remain in §2 Editing).
- 2026-12-27: Document user styles (Word §2 Styles remainder):
  document-owned custom styles + built-in overrides persist in
  document state/mirror and round-trip through Typst via a
  `dockflow-styles` marker comment (definitions emitted from the
  merged catalogue); Styles pane gains inspector/reveal formatting
  (Shift+F1), create-from-selection, Modify (based-on/next/size/
  alignment/shortcut), manage (recommend order, restrict, reset),
  update-to-match-selection and Organizer JSON export/import;
  editor gallery/shortcuts/Find style filter are catalogue-aware;
  EN/CS/SK strings; parity 67→74 checked / 715 remain (style sets
  in §13 remain). Contract `docs/plans/document-user-styles.md`.
- 2026-12-27 VS Code slice 6 complete (parity 18 -> 21/652): general
  status picker menus (branch incl. remote tracking, indentation
  spaces/tabs+convert, encoding reopen/save with server codec
  UTF-8/BOM/UTF-16/Windows-1250/1252/ISO-8859, EOL, language per-file
  override), notifications bell + centre + do-not-disturb, right-click
  status-item visibility toggles persisted per profile. No profile
  special cases; status elements extracted to
  `src/components/status-elements.tsx`.
- 2026-12-27 VS Code slice 9 (settings data, parity 21 -> 60 checked /
  591 open): 32 new general `editor.*` settings in settings.json, all
  theme-managed, resolved by pure
  `src/lib/editor-options/resolve-editor-settings-options.ts` into
  `useMonacoOptions` for every Monaco surface (defaults reproduce
  stock; reduced motion wins; caller overrides still win). VS Code
  profile ships detect-indentation/control-characters/scroll-beyond/
  minimap-characters/max-column as layout data. No profile special
  cases. Unit tests 33/33 with settings-cleanup + theme-stack.
- 2026-12-27: VS Code slice 9 continued (settings data, workspace
  namespaces): 31 new general theme-managed settings (workbench tree
  indent/guides, font aliasing, tab label format; window title
  template + auto-detect colour scheme; files auto-save/trim/final
  newline/EOL; explorer sort/confirm-delete/auto-reveal/open-editors
  cap/git decorations; search max results; git smart commit +
  confirm sync with a real Source Control Sync action; terminal font
  family + copy-on-selection; remaining editor Monaco keys), pure
  resolvers in `src/lib/workbench-options`, VS Code profile ships its
  differing defaults as layout data, schema defaults = stock.
  Parity §28: 41 keys flipped, 101 checked / 550 open. Unit tests
  workbench-options 7/7 + editor-settings 5/5.
- 2026-12-27: VS Code slice 9 continued (command data + keymap):
  general command-alias registry, 30-command VS Code catalogue (real
  handlers only), palette Commands group, `keybindings.overrides`
  theme-managed with the VS Code keymap shipped as profile layout data.
  Parity 101 -> 132 checked / 520 open. Unit tests command-aliases 5/5.
- 2026-12-27: Repository slice 19 Actions completion §7-8: workflow
  file view/edit dialog (live name/triggers/jobs summary, shape
  validation client + server, commit to default branch), 10 starter
  workflows by category + blank (existing filenames marked), usage /
  billing minutes over last 10/30/50 completed runs (per-job round-up,
  Linux 1x/Windows 2x/macOS 10x, per-OS breakdown, public-repo free
  note; aggregated from job timestamps, run-timing endpoint closing
  down), compare tags from a release (previous release default);
  `githubWorkflowFile/SaveWorkflowFile/StarterWorkflows/ActionsUsage`
  auto-MCP, pure `src/lib/github-actions.ts`, 3 parity boxes flipped
  (158 checked / 17 open), unit tests 8/8 + github-smoke.
- 2026-12-27 code quality: `SettingsPanel.tsx` 996 → 807 — nav
  (`SettingsNav`), schema form (`SettingsForm`) and search/danger
  dialogs (`SettingsDialogs`) extracted verbatim to
  `src/components/settings/*`; behaviour identical (Biome clean apart
  from pre-existing panel warnings; settings/theme unit tests 28/28).
- 2026-12-27: Music slice 19 offline & downloads: Offline view
  (Cache Storage downloads of albums/artists/playlists/smart
  playlists/favourites, localStorage index), quality tiers
  original/high-256/normal-128/low-64 AAC via `?quality=` stream
  transcodes cached in `data/music/transcode-cache/`, storage
  summary + cap/eviction + clear, auto-download favourites/smart,
  unmetered-only gate, offline banner + downloaded-only filter,
  portable ZIP export (Artist/Album paths + M3U8), phone-sync
  manifest + QR; `music.offline*`/`portableExport`/`syncManifest`
  auto-MCP, EN/CS/SK, pure `src/lib/music-offline.ts`, verified
  `scripts/music-offline-smoke.ts` + unit tests. Parity
  139 -> 148/488 (9 boxes).

- 2026-12-27: Music slice 20 settings & customisation: `music.*`
  shell settings section (23 fields) + Music → Settings view,
  quality per network wired into stream URLs, explicit filter,
  sidebar section order/visibility, custom EQ presets, source
  priorities, scrobble config. Pure `src/lib/music-settings.ts`,
  unit tests 9/9 + settings-defaults + i18n parity green.
  13 parity boxes flipped (161 checked / 327 open).

- 2026-12-27: UX phase 19 localised time/file sizes
  (`docs/plans/ux-phase19.md`): pure Intl engine
  `src/lib/date-time/` (relative/absolute-with-timezone/file-size,
  one function per file), `RelativeTime` component with absolute
  tooltip, GitHub `relativeTime`/`formatBytes` delegate with the
  active language (hard-coded English "3h ago"/KiB gone), repo
  list adopts the component. No new i18n keys or dependencies;
  unit tests 8/8. §19 P0 box annotated partial.

- 2026-12-27: UX phase 20 localised numbers/percents/dates
  (`docs/plans/ux-phase20.md`, stacked on phase 19): pure
  `src/lib/number-format/` (`formatCount`, `formatPercentPoints`,
  one function per file); every non-vendor bare `toLocaleString()`
  count migrated to app-locale grouping (chat tokens, Repository
  stars/search/log size, database row estimates/counts, location
  switcher), percent readouts (PCB connectivity, CAD nesting,
  Image ink/gamut/clipping) use locale decimal + pre-% space, last
  absolute timestamps (rate-limit expiry, Music history, Keychain)
  delegate to `formatAbsoluteDateTime` with explicit timezone.
  Currency deferred honestly — no money surface exists yet.
  No new i18n keys or dependencies; unit tests 8/8 new (19/19 with
  date-time + i18n parity). §19 P0 box annotated partial.

- 2026-12-27: UX phase 21 in-app help search
  (`docs/plans/ux-phase21.md`, stacked on phase 20): pure
  `src/lib/help-search/` (`buildHelpSearchIndex`,
  `searchHelpEntries`, one function per file) indexes shipped help
  content in the active locale — Help sections with English keyword
  synonyms, contextual topics, tour steps, what's-new, shortcuts —
  token-substring matching with diacritics folding (fuzzy subsequence
  over long bodies matched nonsense, kept as title-only fallback).
  Command palette gains a Help group (query only, cap 6, frecency)
  deep-linking through the existing `dockflow:help` event /
  `help.shortcuts` command; offline and signed-out safe.
  `help.searchGroup` EN/CS/SK; unit tests 7/7 (9/9 with i18n
  parity). §16 P1 box annotated partial (PRD corpus not shipped).

- 2026-12-27: UX phase 22 feature discovery rotation
  (`docs/plans/ux-phase22.md`, stacked on phase 21): pure
  `src/lib/feature-tips/` (registry, junk-tolerant state parse,
  `pickFeatureTip`, state updates) drives one subtle did-you-know
  line in the returning-user launchpad — at most one tip per
  calendar day, stable within the day, next undismissed tip the
  next day, dismiss-forever + opt-out persisted in localStorage,
  never modal. Eight tips (palette search, profiles, shell layout,
  clipboard history, shortcuts, UI zoom, context menus, Problems)
  with Try-it destinations (panel/palette/command), EN/CS/SK copy;
  unit tests 7/7 (9/9 with i18n parity). §2 P2 box flipped.

- 2026-12-27: UX phase 23 notification preferences + quiet hours
  (`docs/plans/ux-phase23.md`, stacked on phase 22): per-category
  toggles (success/info/warning/error; untyped + loading count as
  info) and a wrap-aware quiet-hours window in Settings → General,
  pure engine in `src/lib/notification-preferences/` (category map,
  quiet-window test, junk-tolerant resolve, decision, live gate
  registry fed by `applySettings`). Enforced by wrapping the one
  toast manager in `ui/toast.tsx` — suppressed adds return synthetic
  ids, updates into an allowed category revive, promise routes
  through the gate — so all ~314 call sites inherit the preferences
  with no changes. Quiet hours hide success/info only; warning and
  error always break through. Defaults reproduce stock behaviour;
  not theme-managed (personal, not profile look). Unit tests 8/8.
  §13 P1 box annotated partial (badge counts await a notifications
  centre).
- 2026-12-27: UX phase 24 opt-in sound design
  (`docs/plans/ux-phase24.md`, stacked on phase 23): §14 P1 box
  flipped. `general.soundEnabled` off by default, volume slider
  (quadratic gain capped at 0.15), per-event toggles
  success/message/warning/error in Settings → General; pure engine
  `src/lib/sound-cues/` (junk-tolerant resolve carrying the quiet
  window, cue note sequences, one decision function, live gate fed
  by `applySettings`) + WebAudio sine renderer, no assets/deps.
  Cues announce only toasts passing the phase-23 gate (add, revive,
  type change), quiet hours silence every category, bursts
  coalesce at 150 ms with error override, loading never sounds.
  Not theme-managed. Unit tests 7/7.
- 2026-12-27: Blender slice 15 multiresolution sculpting (§6):
  subdivision level stack on the mesh (`sculpt-multires.ts`,
  Catmull-Clark + simple, ≤6 levels/200k verts, originals-first
  ordering, per-level mask/paint interpolated, face sets carried),
  sculpt/preview/render levels, edits propagate to higher levels
  preserving displacement, reshape/apply-base/delete higher+lower/
  unsubdivide/rebuild subdivisions, `blender.sculptMultires`
  auto-MCP + SculptProperties section; unit tests 10/10, blender
  smoke multires checks. Parity boxes stay unchecked (715 open).
- 2026-12-27 blender slice 16: advanced sculpt — elastic/pose/boundary/cloth/multiplane-scrape brushes (27 total), radial + tile symmetry, mask-by cavity/normal/face-set/colour + slice-by-mask, hide face-set/box/invert/show-all (hiddenFaces, viewport skips), trim box/plane + project-line cuts; `blender.sculptMaskBy/sculptHide/sculptTrim` auto-MCP; unit tests 9/9 new, blender smoke all ok. Parity boxes stay unchecked (715 open).
- 2026-12-27: Image parity slice 9 (analysis + measurement + history):
  labelled history states with jump/options (cap, auto first snapshot,
  snapshot on save, non-linear)/purge, snapshots full/merged/layer +
  restore + document-from, history/art-history brush, edit log;
  measurement scale, distance/angle/polygon/selection measurement log +
  CSV export, colour samplers, count groups, full stack modes
  (variance/skewness/kurtosis/entropy), DICOM window/level + FITS
  stretch layers; panel History & analysis section, `image.*` auto-MCP;
  unit tests 5/5 + `scripts/image-smoke.ts` all ok. Compound parity
  boxes stay unchecked (602 open).
- 2026-12-27: Image slice 10 timeline + variables: frame animation
  (from layers, tween, optimise, onion skins, work area), video
  timeline (clips, import/replace/interpret footage, trim/split/
  lift/extract, keyframes, audio fades), animated GIF + MP4/WebM
  render via ffmpeg, normal map + heightfield OBJ, variables
  (visibility/text/pixel) + data-set CSV apply/export; panel Timeline
  & variables section, `image.*` auto-MCP, unit tests 8/8 +
  `scripts/image-smoke.ts` all ok. Compound parity boxes stay
  unchecked (602 open).
- 2026-12-27: Image slice 11 automation §21: action sets with
  conditional/stop/menu/path/layer steps, playback modes, button mode,
  sample actions, `.atn` (Dockflow container) import/export; batch +
  Image Processor (multi-format, naming tokens, error log), droplets;
  sandboxed JS scripting (node:vm document model) + script events;
  declarative plugins (filter/format/automation/panel); contact sheet,
  picture package, PDF presentation; panel Actions & automation
  section, `image.*` auto-MCP, unit tests 8/8 + `scripts/image-smoke.ts`
  all ok. Compound parity boxes stay unchecked (602 open).
- 2026-12-27: Image slice 12 workspace/preferences/performance
  §22/§23/§25: seven built-in workspaces + custom save/delete/reset,
  39-panel catalogue with per-workspace visibility, lock/presentation/
  touch flags, menu hide/colour, shortcut sets + conflict detection +
  `.kys` round-trip, 15-category preferences model (clamp/diff/reset),
  performance readout (memory budget/cache pyramid/scratch/efficiency),
  units + ruler ticks, colour-blind proof simulation, home recents;
  per-account `_workspace.json`, panel Workspace & preferences section,
  `image.*` auto-MCP, unit tests 8/8 + `scripts/image-smoke.ts` all ok.
  Compound parity boxes stay unchecked (602 open).
- 2026-12-27: Image slice 13 collaboration/cloud/sharing §24:
  role-enforced shared documents (viewer/commenter/editor/owner through
  existing `image.*` procedures, owner-store document+history), invites
  with expiry/accept/decline/revoke + shared-with-me, share-for-review
  links (token once, SHA-256 stored, signed-in redemption), comment pins
  (replies/@mentions/resolve, canvas overlay, offline queue), presence +
  edit lock, cloud versions with checksums, sync/offline op queue,
  shared libraries + team workspace, document-font activation, local
  stock search/watermark-place/license, web/mobile companion status;
  file-backed `data/image-collab/`, panel Collaboration & cloud section,
  33 new `image.*` auto-MCP, unit tests 10/10 + `scripts/image-smoke.ts`
  multi-account end-to-end all ok. Compound parity boxes stay unchecked
  (602 open).
- 2026-12-27 image slice 14: accessibility, i18n & formats §25/§26 — per-account accessibility preferences (high contrast + AAA palette, UI/panel text scale, cursor size/precise, reduced motion system/on/off, focus-ring width, layer/tool announcements, colour-blind proof, EN/CS/SK locale, RTL mirroring plan), keyboard-operation catalogue (60+ localised commands) + focus region cycling, screen-reader document/layer descriptions with document+layer alt text editing and aria-live announcements, WCAG contrast checker, Intl locale number/date/byte formatting + CS/SK diacritics sample + localised rich tooltips with stated fallback, 44-entry format registry with honest read/write/status per format (PSD/PSB/TIFF/PNG/JPEG/WebP/AVIF/HEIC/JXL/GIF/PDF/SVG/EPS/DCS/EXR/HDR/Cineon/JP2/RAW/BMP/TGA/ICO/PCX/PNM/SGI/IFF/WBMP/DICOM/FITS + preset formats), magic-byte detection, real codecs for BMP (24/32-bit), TGA (raw+RLE), PBM/PGM/PPM/PAM (binary+ASCII), ICO (PNG-embedded), WBMP, ACO/ASE swatches (diacritics names) and .cube 3D LUTs (parse/serialise/generate/apply as layer), PSD/PSB fidelity report (30k limit guidance, per-feature preserved/partial/flattened/status), clipboard + drag-drop plans, copy-layer-to-document; `src/lib/image-access-formats.ts` + `src/server/image-formats.ts`, panel Accessibility & formats section, 24 new `image.*` auto-MCP; verified unit tests 15/15 + `scripts/image-smoke.ts`. Honest scope: HEIC/JXL/EXR/HDR/PSB and Adobe-binary preset formats (.abr/.grd/.pat/.tpl/.csh) are status-only pending decoder/dependency decisions, clipboard PNG carries alpha without ICC, compound boxes stay unchecked until every clause verifies.
- 2026-12-27: CAD slice 13 CAM completion (§13): 3D milling strategies
  (adaptive rest, horizontal, parallel/contour/scallop/pencil/radial/
  spiral/morphed/flow/steep-shallow/flat, 3+2, swarf, multi-axis with
  axis limits + holder risk) over analytic/heightfield surfaces,
  external thread milling, turning (lathe setup, grooving-aware rough,
  finish, groove/part, multi-start thread, centreline drill, live-tool,
  sub-spindle transfer), probing cycles + work-offset solver, additive
  FFF/SLA/SLS/metal orientation/supports/slicing/3MF, laser/plasma/
  waterjet kerf cutting + nesting, deviation inspection + per-op stock
  verification; posts A/B/C + lathe G50/G76 + probe macros; panel op
  kinds + additive/cutting/inspection section;
  `cad.camAdditive/camCutting/camInspection/camProbeOffset` auto-MCP;
  30 parity boxes flipped (230 checked / 488 open), unit tests 15/15
  new + cad-smoke all ok. B-rep CAM geometry picking and body-mesh
  additive slicing remain.
- 2026-12-27: CAD slice 14 Drawings (§14): drawings persist with the
  design; ISO/ASME sheets A0–A4/ANSI/custom, multiple sheets, title
  blocks bound to properties, border/zones, revision table, calibration
  bar; base/projected/section (full/half/offset)/detail/auxiliary/
  break/broken-out/exploded/flat-pattern views projected server-side
  from the recompute mesh (hidden-line classification, tangent classes,
  shaded faces, centre marks, thread cosmetics, sketch overlay, hatch
  editing); driven dimensions (linear/ordinate/diameter/radius/angle/
  arc/baseline/chain) with symmetric/deviation/limits/ISO-fit
  tolerances, general tolerance block, override flagging, hole
  callouts; GD&T/datum/surface-texture/weld/leader/balloon/note/
  revision-cloud annotations; BOM structured/parts-only + balloon
  renumber, hole/bend tables; model-hash out-of-date + update; vector
  PDF, layered DXF, SVG export, 1:1 print verification; panel Drawings
  section with preview; `cad.drawingLibrary/Generate/Export/
  RenumberBalloons/PrintCheck` auto-MCP; 39 parity boxes flipped (269
  checked / 449 open), unit tests 8/8 new + cad-smoke all ok. Exact-
  curve OCCT HLR, DWG binary, storyboard explode and revision-history
  binding remain partial.
- 2026-12-27 VS Code §10 Search view: `files.search` options
  (case/word/regex/include/exclude/ignore/symlinks/maxResults) local +
  SSH, `files.replaceInFiles` dry-run + guarded writes (auto-MCP),
  SearchView toggles/replace/filters/grouped highlighted results/
  dismiss/history; parity 134/518, workspace-search unit tests 8/8.
- 2026-12-27: Music slice 21 shell integration: now-playing store +
  `music-status` shell element, 8 rebindable transport commands
  (palette/keybindings editor), omnibar library search + transport
  verbs, toolbar shuffle/repeat/lyrics/send-to-chat (context bus);
  pure `src/lib/music-shell.ts`, EN/CS/SK strings, unit tests 7/7.
  10 parity boxes flipped (171 checked / 317 open).
- 2026-12-27 code quality: `GlobalContextMenu.tsx` 1042 → 532 — window/
  clipboard/builtin-target/custom/shell-element/scoped action builders,
  submenu renderer and `MenuState` type (previously undefined) extracted
  to `src/components/context-menu/*`; behaviour identical (builder unit
  tests 4/4, Biome clean apart from pre-existing naming warnings).
- 2026-12-27: PCB slice 19 customisation/keyboard/accessibility/
  i18n §13: 60-command catalogue in the global keybinding registry
  with a general `when`-gate (same binding per sub-editor),
  Dockflow + KiCad-default presets (A/W/L/X/V/B/F8), per-editor
  conflict detection, rebindable in Settings; schematic/board
  themes incl. high-contrast + Okabe-Ito colour-blind-safe with
  WCAG contrast reports; per-editor grid/snap/cursor/selection/
  font preferences, wheel/pinch/two-finger/touch gestures,
  reduced-motion + announcement toggles per account; context-menu
  targets, omnibar (symbols/footprints/nets/sheets/commands),
  locale mm/mil/inch formatting, EN/CS/SK Preferences surface +
  screen-reader announcements, keyboard Tab-cycle/nudge/place;
  Preferences tab; 222 kicad MCP tools, 15 parity boxes flipped
  (195 checked / 336 open), unit tests 9/9 + when-gate test +
  i18n parity 1091 keys/locale + kicad-smoke all ok. Keyboard
  routing and full older-sub-editor i18n remain.
- 2026-12-27 code quality: `src/server/slide-pptx.ts` split one function per file into `src/server/slide-pptx/` (barrel keeps API); slide-smoke round-trip ok.
- 2026-12-27: Repository slice 20 PR detail completion §5-6: full diff
  view (split/unified, ignore-whitespace, file tree + filter, viewed
  checkboxes synced via GraphQL markFileAsViewed/viewerViewedState,
  collapse on viewed, progress; pure engine `src/lib/github-diff.ts`),
  Copilot assignee (suggestedActors CAN_BE_ASSIGNED +
  addAssigneesToAssignable; issue assignment starts a coding-agent
  session), PR-detail project picker (projectItems + repo projectsV2,
  add/remove item). Server `src/server/github-pr-files.ts` (6
  procedures, auto-MCP), panel `pr-files.tsx` + thread-meta sections.
  Parity 159→162 checked / 14 open; unit tests 8/8 new
  (`github-diff`), github-smoke 46/46. Live GitHub data not exercised
  (no test token).

- 2026-12-27: Repository parity slice 21, organisation settings
  (164/176): pure `src/lib/github-org-settings.ts` (15-field member
  privilege catalogue, Actions-permissions/pattern normalisation,
  audit-phrase building + entry summary, SAML state summary),
  `src/server/github-org-settings.ts` (settings aggregate with
  per-section settling, profile/privilege PATCH, org Actions +
  allowed-actions + workflow-permissions writes, raw audit-log
  route, GraphQL SAML state; auto-MCP), org Settings tab
  (`org-settings.tsx`) reusing slice-7 scoped org secrets/variables.
  SAML is display-only (no write API), stated in the UI.
- 2026-12-27: Document Dictate + Editor pane (parity §2 Editing
  remainder complete): Dictate bar (Web Speech recognition, language
  picker en/sk/cs/de/fr, interim preview, transcript fallback) with
  EN/CS/SK punctuation/editing commands in pure
  `src/lib/document/dictation.ts`; Editor pane (Editing → Editor…, F7)
  with server proofing `document.proofing.analyze` — Word Editor
  score + seven categories, deterministic rules with fixes in
  `src/lib/document/proofing.ts`, click-to-select/apply/ignore;
  `document.dictation.parse` shares the command engine (both
  auto-MCP). Unit tests 9/9 + i18n parity; parity 74→78 checked /
  711 remain. Contract `docs/plans/document-dictate-editor.md`.
- 2026-12-27: Document Insert > Pages (parity §3 Pages complete):
  cover page gallery (six designs as data) + building-block
  properties (title/subtitle/author/company/date, update in place),
  remove cover page, blank page, page break Ctrl+Enter — pure engine
  `src/lib/document/insert-pages.ts`, transient Insert bar (no
  in-panel toolbar), cover identity rides `coverField`/`coverTemplate`
  attrs + `// dockflow-cover:` Typst marker round-trip (spacers
  `#v(…)`, accent rule coloured `#line`, blank page two
  `#pagebreak()`), server `document.insert.coverTemplates/coverPage`
  auto-MCP, EN/CS/SK strings. Unit tests 11/11 incl. Typst
  round-trip; parity 78→83 checked / 706 remain. Contract
  `docs/plans/document-insert-pages.md`.
- 2026-12-27: VS Code slice 10 continued — Search view completion
  (open-editors-only, collapse/expand all, clear/refresh, per-match
  replace diff + replace-single) + `search.exclude`/`useIgnoreFiles`/
  `followSymlinks`/`smartCase`/`seedOnFocus` general theme-managed
  settings consumed as view defaults (VS Code values as layout data);
  pure `lib/workspace-search/` engines, unit tests 14/14; parity
  134 -> 143 checked / 508 open.
- 2026-12-27 Image parity slice 15 (§27/§28/§29): tile/mip engine +
  deterministic checksum + journal/recovery + background export queue,
  complete menu catalogue, default shortcut set; 18 new `image.*`
  auto-MCP, unit tests 15/15, `scripts/image-smoke.ts` all ok.
- 2026-12-27: Code quality: `src/server/git.ts` (622 → 18) split one
  function per file into `src/server/git/` (remote-host, git instance,
  git-for-user, run-git, branch/ref/path validators, env-diff filter,
  input schemas) with procedure groups in original order
  (inspection/staging/branch/hunk/sync); original path is a migration
  barrel re-exporting `gitRouter`/`gitForUser`/`runGit`/
  `filterEnvFileDiffSections`, importers untouched, procedure
  names/order identical (19). Behaviour identical (new validator unit
  tests 4/4; Biome clean apart from pre-existing simple-git naming
  warning).
- 2026-12-27: UX phase 25 OS notifications (docs/plans/ux-phase25.md):
  `general.osNotificationsEnabled` opt-in off by default (permission
  requested on next user gesture, denial honoured), only-when-away
  default, quiet hours silence every category, banners only for
  phase-23-gate-passing toasts incl. promise resolution, click
  focuses window, bell history is the in-app mirror; pure
  `src/lib/os-notifications/` engine, unit tests 5/5, §13 P2 box
  flipped.
- 2026-12-27: UX phase 26 notification-centre accuracy
  (docs/plans/ux-phase26.md): centre records keyed by toast id via
  pure `upsertNotification` (changed outcome replaces + re-unreads,
  identical re-record no-op), loading toasts never record and their
  success/error update does (all toast-manager paths incl.
  gate-suppressed and update-into-disabled), bell menu renders all
  retained records instead of 12; unit tests 7/7, §13 P1 box flipped.
- 2026-12-27: UX phase 27 chat draft recovery
  (`docs/plans/ux-phase27.md`): pure `src/lib/chat-drafts/` engine
  (junk-tolerant parse, 20k-char/100-entry caps, remove-on-empty),
  account-scoped localStorage via `accountMirrorKey`, `useChatDraft`
  hook (synchronous restore, 300 ms debounced write, flush on
  unmount/pagehide, clear-on-send writes through) wired into Chat,
  ACP and Percy composers with a localised "Draft restored" notice
  (EN/CS/SK). §12/§20 boxes annotated partial (editor buffers,
  terminal scrollback, form inputs, send-key setting remain); unit
  tests 9/9 + i18n parity.
- 2026-12-27 Blender slice 17 vertex + weight paint (§6): shared
  paint engine (`src/lib/blender/paint.ts`) over the sculpt colour
  attribute — draw/blur/smear/fill/gradient, 8 blend modes, falloff
  + symmetry, mask-protected; vertex groups/weights/palettes on the
  mesh (`mesh.paint`, preserved through sculpt clones), group
  lifecycle + lock, auto-normalize, normalize/invert/clean/
  limit-total/smooth/mirror-weights (.L↔.R)/assign/remove, dirty
  vertex colours (signed cavity depth), vertex-colour from
  material, eyedropper sample; `blender.paintStroke/paintOperator/
  vertexGroup/paintSample/paintStatistics` auto-MCP; Vertex Paint +
  Weight Paint panel modes, PaintProperties sidebar, weight-ramp
  viewport. Unit tests 14/14 (`blender-paint`), smoke all ok incl.
  5 new MCP tools. Parity boxes stay unchecked per convention
  (715 open); §6 paint items annotated partial.
- 2026-12-27: Repository parity slice 22 — wiki (§14 complete,
  parity 164→165/176). GitHub has no wiki API: pure engine
  `src/lib/github-wiki.ts` (page model, title<->filename, special
  pages, diacritics-insensitive search, history parsing,
  [[wiki-link]] rewriting) + server `src/server/github-wiki.ts`
  (per-account clone of <repo>.wiki.git under data/github-wiki/,
  token via askpass env only, fetch+hard-reset before reads,
  commit+push create/edit/rename/delete with viewer identity,
  first-page push initialises an empty wiki; 6 procedures
  auto-MCP) + Wiki tab (page list, sidebar/footer, search,
  editor, history/revision view; wiki URLs route in-app).
  Unit tests 8/8 new, github-smoke 48/48, git transport
  commands validated against a local bare wiki repo.
- 2026-12-27: Document Insert > Tables remainder (parity §3): Insert
  Table dialog fields (columns/rows, fixed/contents/window AutoFit as
  cell `colwidth` geometry, remember dimensions), Convert Text to
  Table / Table to Text (paragraphs/tabs/quote-aware commas/other,
  header-row toggle, round-trips), Quick Tables gallery (generated
  Monday-first month calendar with localised weekdays, tabular list,
  invoice, agenda, comparison) — pure engine
  `src/lib/document/insert-tables.ts`, transient `DocumentTableBar`
  replacing the inline grid picker (no in-panel toolbar), server
  `document.insert.table/quickTables/quickTable/convertTextToTable/
  convertTableToText` auto-MCP, EN/CS/SK strings. Unit tests 8/8 +
  i18n parity; parity 83→87 checked / 702 remain. Draw Table, embedded
  Excel object and the §14 full table set remain. Contract
  `docs/plans/document-insert-tables.md`.
- 2026-12-27: CAD parity slice 15 (Render & Animation §15): render
  scenes + storyboards persist with the design; deterministic server
  rasterizer (physical appearance/per-face overrides, procedural +
  custom-image environments, ground shadow catcher + planar
  reflections, focal-length/DOF camera, transparent background,
  supersampling, textured decal/canvas quads), batch queue
  progress/cancel, turntable MP4/WebM/PNG-sequence, render gallery;
  storyboard transform/explode/camera/visibility/joint actions,
  joint capture, trail lines, MP4/WebM publish, storyboard-driven
  drawing exploded views; `cad.render*`/`cad.animation*` auto-MCP;
  panel Render & animation section. 25 parity boxes flipped
  (294 checked / 426 open); unit tests 10/10 + cad-smoke all ok.
- 2026-12-27: UX phase 28 send-key setting (docs/plans/ux-phase28.md):
  `chat.sendKey` (enter | mod-enter, default stock) in Settings → Chat,
  pure `src/lib/send-key/` decision engine (IME composition, Alt+Enter
  and Shift+Enter never send), capture-phase gate in the one
  `ChatComposer` wrapper so Chat/ACP/Percy inherit it and vendor
  PromptComposer is untouched; personal preference, not theme-managed.
  Unit tests 7/7 + settings-defaults drift gate.
- 2026-12-27: PCB slice 20 file-format round-trip + verification
  (§14/§15): `src/lib/kicad/round-trip.ts` format/version detection,
  KiCad 7/8 upgrade reports, semantic s-expression diff, round-trip
  fidelity (inventory/UUID/unknown-node/nm-precision/diacritics) for
  sch/pcb/pro/sym/mod/dru/wks, 7-fixture corpus, ERC/DRC fixture
  comparison, Gerber/drill/position/BOM golden hashes, SVG visual
  diff; fixes pad/property UUID regeneration, dropped board setup
  children (stackup), worksheet tbtext name; `kicad.verify.*` auto-MCP
  (229 kicad tools), Verification tab; unit 8/8 + smoke; parity
  212 checked / 318 open.

- 2026-12-27: PCB slice 21 project lifecycle §1: pure
  `src/lib/kicad/project-lifecycle.ts` (new-project wizard validation,
  save-all/save-as rename + library-table relink to `${KIPRJMOD}`/
  save-a-copy, autosave policy per document kind, rotating backups,
  crash-recovery offers, external-change detection, read-only outside
  workspace, legacy `.pro/.sch/.brd/.lib/.dcm/.mod` detection with
  native `.lib`/`.mod` conversion + migration report, path-variable
  global/project scopes, embedded-file inventory, project notes,
  version snapshots + restore plan, lock-file presence, semantic
  revision diff, annotation/ERC/DRC change log);
  `kicad.project.lifecycle.*` auto-MCP (248 kicad tools), Project
  sub-editor tab. Verified unit tests 18/18 + `scripts/kicad-smoke.ts`
  all ok. Parity 232 checked / 299 open.
- 2026-12-27: Code quality — `src/server/database.ts` (519 → 24)
  split one function per file into `src/server/database/` (inputs,
  connection helpers, internal-table guard, SSH-routed config,
  driver resolution, procedure groups in original order);
  migration barrel keeps importers untouched, procedure
  names/order identical (21). Behaviour identical (mechanical
  extraction; new `database-helpers` unit tests 2/2, Biome clean
  on touched files).
- 2026-12-27: Music slice 22 shell integration completion:
  focused-target toolbar actions + per-target context menus
  (track/album/artist/playlist), sidebar lower-section Music view
  (compact transport + library), Explorer open-with/send-to for
  audio files/folders via host-gated import + pending playback
  request, host-gating audit (transcode-cache clear host-gated);
  pure logic in `src/lib/music-shell.ts`, EN/CS/SK strings, unit
  tests 10/10. 6 parity boxes flipped (177 checked / 311 open).
- 2026-12-27: Music slice 23 MCP & automation: agent playback
  control (`music.playbackControl`/`playTracks`/`nowPlaying`), MCP
  resources now-playing/queue/stats + build-playlist/rediscover/
  focus-mix prompts, confirmation gating for tag write-back and
  playlist replacement, EN/CS/SK natural-language smart playlists,
  host-gated HMAC webhook hooks with retries + delivery log, panel
  Automation section. Pure `src/lib/music-automation.ts`, unit
  tests 10/10, `scripts/music-automation-smoke.ts` all ok.
  7 parity boxes flipped (184 checked / 304 open).

- 2026-12-27: Styling §X live geometry probe: pure engine
  `src/lib/geometry-probe/` (sibling gaps, region insets, main-card
  half-gap insets, dock offset vs setting, rail pitch, fractional
  origins; pass/flex/warn/fail vs live `--shell-spacing`/`--main-gap`),
  `GeometryProbeOverlay` drawing each junction + px in edit mode,
  toggle + verdict list in `ShellEditPanel` (also restored its missing
  imports). Contract `docs/plans/styling-geometry-probe.md`; unit
  tests 7/7; STYLING-ENGINE §X box flipped (178 done / 58 open on this
  base), §C/§Y headless assertions annotated as engine-ready.

- 2026-12-27: Repository parity slice 23 discovery: Explore route
  (trending approximation stated plainly, featured topics, topics
  browse, Marketplace Actions/apps via topic search), repository
  import by server mirror-clone + mirror-push (Source Imports API
  retired; SSRF/DNS guard, askpass credentials, host-gated),
  social-preview display/download (no upload API), pinned/pinnable
  state (no pin mutation). Pure `src/lib/github-discovery.ts`,
  server `src/server/github-discovery.ts` (6 procedures, auto-MCP),
  client `explore.tsx`. Parity 165→167/176.
- 2026-12-27: Blender slice 18 sculpt stroke methods + remaining
  brushes (§6): space/airbrush/anchored/line/curve stroke methods,
  seeded jitter, lazy mouse, hardness, pressure strength/radius
  toggles, symmetry lock; simplify (edge collapse), topology
  (per-dab dyntopo) and plane brushes (30 total); box/lasso mask,
  lasso hide, hide other face sets, face sets by sharp edges +
  boundary smoothing; Alt-drag lasso capture in viewport, dab
  timestamps for airbrush. Engine `src/lib/blender/sculpt-stroke.ts`,
  existing sculpt procedures auto-MCP. Unit tests 13/13 new
  (`blender-sculpt-stroke`), blender smoke all ok. Parity boxes stay
  unchecked per convention (715 open), §6 annotations updated.
- 2026-12-27: UX phase 29 input attributes (docs/plans/ux-phase29.md):
  pure `src/lib/input-attributes/` resolver (type → keyboard,
  identity name/id → autocomplete token with mention-only fields
  excluded, code-like tokens → no capitalise/autocorrect/spellcheck
  incl. password reveal) wired into the shared `Input` with caller
  props winning; §18 P0 box flipped, unit tests 10/10, Biome clean.
- 2026-12-27: Document parity Pictures slice (§3 Illustrations core):
  pure `src/lib/document/picture-format.ts` (format catalogue +
  magic-byte detection, insert validation, size/lock-aspect/reset,
  crop + aspect presets, corrections/colour, border, alt text,
  compress plan, CSS rendering) unit-tested 10/10; server
  `document.insert.pictureFormats/picturePrepare/pictureFormat`
  auto-MCP (sharp metadata, TIFF→PNG, ppi compress; EMF/WMF refused
  plainly), Typst `#image(width:/alt:)`; picture bar (file/clipboard/
  camera insert, paste + drag-drop through prepare, format selected
  picture, change picture) + `pictureFormat` image-node attribute,
  EN/CS/SK strings. 9 parity boxes flipped (96 checked / 693 remain).
- 2026-12-27: VS Code parity §10 complete (search editors + search
  colours): dynamic `search:<id>` editor tab, `files.search`
  contextLines (local rg JSON + SSH rg/grep, pure parsers), registered
  search/find theme vars + Monaco wiring + match decoration on open,
  `search.searchEditor.defaultNumberOfContextLines` setting,
  EN/CS/SK searchView/searchEditor strings (also fixes the duplicate
  `search` i18n key that shadowed search-view copy). Parity
  143 -> 145 checked / 506 open.
- 2026-12-27: Code-quality split `src/server/tiptap-typst.ts` (1373)
  one function per file into `src/server/tiptap-typst/` (serializers,
  parsers, preamble, escaping, active-catalogue slot); original path
  is a migration barrel, importers untouched. Behaviour identical
  (document unit suites 63/63, new barrel tests 4/4, Biome warnings
  pre-existing complexity class only).
- 2026-12-27: PCB slice 22 — schematic fields/BOM/variants (§2):
  placed-symbol datasheet/custom fields (ordered, visibility)/unit/
  dnp/in_bom/on_board/exclude_from_sim now round-trip `.kicad_sch`
  (previously dropped on save); `src/lib/kicad/schematic-fields.ts`
  fields table, bulk + regex field editing, grouping, named assembly
  variants (per-reference DNP/value/footprint/field overrides,
  persisted per account), preset BOMs (KiCad/JLCPCB/PCBWay/assembly/
  procurement, DNP omit/mark, MPN/LCSC identity grouping), supplier/
  datasheet links; legacy grouped BOM honours DNP/in_bom/datasheet;
  `kicad.schematic.fields.*` auto-MCP (256 kicad tools), Fields
  sub-editor tab. Verified unit tests 10/10 new +
  `scripts/kicad-smoke.ts` all ok. Parity 240 checked / 291 open.
- 2026-12-27: CAD parity slice 16 (Electronics §16 + Customisation/
  Keyboard/API §17): linked PCB persists with the design (outline
  from sketch/body face/.kicad_pcb, components as bodies, keep-outs,
  enclosure fit + wall clearance, pull outline to Edge.Cuts, cooling
  thermal-study handoff, STEP/IDF exchange, scope in-product);
  customisation persists with the design (toolbar pins per workspace,
  shortcut bar, marking menus, Fusion-default keybindings rebindable
  + conflict-checked, mouse presets, preferences, add-in manifests,
  sandboxed script console, macro record/replay, batch plan, theme
  viewport colours); `cad.electronics*`/`cad.customisation*`/
  `cad.scriptRun`/`cad.macroScript`/`cad.batchPlan` auto-MCP; panel
  Electronics + Customisation sections. 23 parity boxes flipped
  (317 checked / 403 open); unit tests 15/15 + cad-smoke checks.
- 2026-12-27: UX phase 30 form error summary + focus first error
  (§18 P0): pure `src/lib/form-errors/` (collect/first-field),
  shared `FormErrorSummary` + `RequiredMark` (EN/CS/SK), auth
  dialog required markers + `aria-required`, submit disabled only
  while busy, failed submit summarises and focuses the first
  invalid field; unit tests 5/5 + i18n parity green.
- 2026-12-27: Music slice 24 accessibility & input: Accessibility
  sidebar section + prefs (announcements, large targets,
  high-contrast computed-scrim Now Playing, Okabe–Ito/Tol-bright/
  monochrome visualizer palettes, system/reduced/full motion,
  captions toggle), roving-tabindex keyboard track lists with
  typeahead, aria-live track announcements, EN/CS/SK voice
  commands (Web Speech API + typed fallback, one parser), podcast
  captions (SSRF-guarded transcript fetch, VTT/SRT/Podcasting-2.0
  JSON parser, active-cue follow + click-to-seek). Pure
  `src/lib/music-accessibility.ts`, server
  `src/server/music-accessibility.ts` (4 procedures, auto-MCP),
  EN/CS/SK strings, unit tests 12/12, smoke all ok. 9 parity
  boxes flipped (193 checked / 295 open).
- 2026-12-27: Styling §L window title: general `window-title` shell
  element (window.title template / active panel, Configure… owns the
  template, grows by default) + 9 `--window-title-*` vars (align/font/
  size/weight/colour/spacing/transform/max-width/opacity); macOS profile
  centres it in the titlebar, Windows left-aligns as data. Plan
  `docs/plans/styling-window-title.md`; STYLING-ENGINE §L complete,
  179 done / 57 open on this base; unit tests window-title 4/4.

- 2026-12-27: Image parity slice 16: options bar & dialogs §30/§31 — every tool's options bar as data (60+ tools: move auto-select/align/distribute, selection operations, crop ratio presets/W/H/resolution/straighten/overlay/shield, frame, eyedropper/sampler/ruler/note/count, healing/clone source/aligned/sample/diffusion, brush family preset/size/hardness/opacity/flow/smoothing/angle/symmetry/pressure toggles, erasers, gradient/bucket/blur/dodge, pen/shape/path-selection, type, hand/rotate/zoom, slice dimensions, 3D status), options persist per tool across documents/sessions (per-account `_tool-options.json`, non-default diff only), reset tool/all; behaviour maths (selection mask combine, crop rect, straighten angle, brush pressure dynamics, stroke smoothing, symmetry points, align/distribute, zoom fit/fill/100%/print-size, slice rect); dialog/workspace catalogue (50+ dialogs + Select-and-Mask/Content-Aware/Liquify/Vanishing-Point/Lens/Adaptive-Wide-Angle/Perspective-Warp/Puppet-Warp/Camera-Raw/Neural/Filter-Gallery/Blur-Gallery/Lighting/HDR/Photomerge/Sky workspaces, fields + preview + honest available/status), dialog session state machine (edit/dirty/reset/commit/cancel), Image Size live file-size estimate, Preset Manager (load/append/replace/reset/rename/delete per type, per-account `_presets.json`), missing fonts/links/profile-mismatch batch resolution plan; `src/lib/image-options.ts` + `src/server/image-options.ts`, panel Options bar & dialogs section, 10 new `image.*` auto-MCP; verified unit tests + `scripts/image-smoke.ts`. Honest scope: options are the catalogue + persistence + behaviour engines — canvas tool wiring consumes them incrementally; plug-in manager is stated status (declarative/sandboxed plugins only); compound boxes stay unchecked until every clause verifies.

- 2026-12-27: Image parity slice 17: presets & content libraries §32 —
  built-in preset sets for all 15 types as engine payloads (brush
  general/dry/wet/special-effects/legacy, swatch libraries, gradients,
  patterns, layer styles, custom shapes, tool presets, action sets,
  workspaces, contours, colour-lookup grades, camera-raw settings,
  skies, artboard/device sizes, new-document specs; 100+ items), user
  library with groups/folders, drag reorder, load-set append/replace,
  reset-type, cross-type diacritics-folded search, thumbnail
  descriptors at four sizes, apply plans, versioned JSON preset-file
  export/import (Adobe-binary status-only), per-account persistence
  (`_preset-content.json`) + localStorage mirror, procedural sample
  images rendered via sharp into documents, in-app tutorials;
  `src/lib/image-presets.ts` + `src/server/image-presets.ts`, panel
  Presets & content libraries section, 8 new `image.*` auto-MCP;
  verified unit tests 12/12 + `scripts/image-smoke.ts`. Fixed duplicate
  `shortcutConflicts` import (workspace vs engine) exposed by Biome
  import reordering. Compound boxes stay unchecked (602 open).
- 2026-12-27: 3D parity slice 19 (brush system completion §6):
  texture-masked brushes (`src/lib/blender/sculpt-texture.ts` —
  procedural checker/stripes/rings/noise + uploaded image grid,
  tiled/stencil/3D mapping, rotation/offset/strength/invert)
  applied server-side to sculpt + vertex/weight paint; normal
  radius, stroke stabilizer, pressure response curve; brush
  assets (`src/lib/blender/brush-assets.ts` — built-in starters
  + per-mode user assets in the scene document,
  `blender.brushAssets/brushAssetSave/brushAssetDelete`
  auto-MCP); panel F/Shift+F modal sizing, falloff + pressure
  curve editors, texture controls, asset shelf. Unit tests
  12/12 new, blender smoke all ok incl. new MCP tools.
- 2026-12-27: Document parity Links slice (§3, 96→102 checked / 687
  remain): hyperlink insert/edit/remove for web/email/file/place
  (display text, ScreenTip tooltip as link `title`, target frame,
  editor-scoped Ctrl+K, autolink + link-on-paste, Ctrl+click follow),
  bookmarks (inline atom node, Word name rules, hidden `_` bookmarks,
  sort by name/location, Go To), cross-references (heading/bookmark/
  footnote/endnote/equation/figure/table/numbered-item targets,
  full/label-number/text-only/above-below modes, insert as
  hyperlink). Pure engine `src/lib/document/links.ts` (13 unit tests
  + Typst round-trip), server `document.insert.hyperlink/bookmarks/
  crossReferences` auto-MCP, Typst `#link(<label>)` place links +
  heading `<slug>` labels + `#metadata(none) <name>` bookmarks
  (real typst compile verified), Links bar EN/CS/SK. Contract
  `docs/plans/document-links.md`.
- 2026-12-27: UX phase 31 form summary adoption (§18 P0):
  database connection + create-table + SSH-host forms get pure
  validators, required markers, associated labels, error summary
  + focus-first-error on failed submit, port range explained;
  EN/CS/SK `formFieldRequired`/`formPortRange`; unit tests 5/5.
- 2026-12-27: Vector slice 11 selection & path editing (parity
  204→226/714): pure selection + selection-transform engines (Select
  menu, Same/Object criteria, Magic Wand, marquee/lasso, group ascent,
  saved selections, lock/hide, delete semantics, clipboard variants,
  bounding-box/Transform-panel maths, smart snap, hit-test preferences,
  named-step history), Direct/Group/Wand/Lasso tools + marquee/Alt-copy
  + Select sidebar + shortcuts, 11 new `illustrator.*` procedures
  auto-MCP; unit tests 17/17, illustrator smoke all ok.
- 2026-12-27: Vector slice 12 file/home lifecycle (parity
  226→253/714): intent presets + new-document spec (units incl.
  ft/in/pica, artboard grid, colour mode, raster, preview, linked
  bleed), template gallery + user templates, recents
  pin/remove/clear/missing, open copy/read-only, save plans
  (in-place/As/Copy, PDF-compatible/ICC/linked/font-subset notes),
  autosave + recovery, close prompt, version snapshots/compare,
  document info/setup, assign-vs-convert profiles, document fonts
  + Find Font; File sidebar + dirty/read-only session wiring;
  8 new `illustrator.*` procedures auto-MCP; unit tests 13/13.

- 2026-12-27: Vector slice 13 live shapes + primitives (parity
  253 → 273/714): `live` shape parameters (per-corner radius/type,
  pie, star inner ratio, rotation), pure `shapes.ts` engine
  (arc/spiral/grids/flare, drag modifiers, Expand Shape, exact SVG
  elements), shape tools + Shapes sidebar, transform-stays-live,
  `illustrator.createShape/dragShape/adjustShapeSpec/updateShape/
  transformShape/expandShape/shapeProperties` auto-MCP; unit tests
  8/8 + illustrator-smoke all ok.

- 2026-12-27: Vector slice 14 drawing tools (parity 273 → 296/714):
  pure `drawing.ts` engine (pen corner/smooth/Alt-break, continue +
  close, add/delete/convert anchor, curvature fit/edit, pencil
  fidelity/smoothness/edit-selected, smooth, path eraser, join,
  knife freehand/straight, blob nib + merge, eraser hole/sections,
  Draw Normal/Behind/Inside, snap/smart guides/constrain angle,
  stylus nib); Pen/Curvature sessions with rubber-band overlay,
  nine new tools + Drawing sidebar; 11 new `illustrator.*`
  procedures auto-MCP; unit tests 13/13 + illustrator-smoke.

- 2026-12-27: Vector slice 15 Shape Builder / Live Paint / Shaper
  (parity 296 → 306/714): planar face subdivision engine
  `live-paint.ts` (Clipper2 divide faces + split edges, gap
  bridging small/medium/large/custom, face/edge paint + hit-test,
  expand with merge-same-fill, release, Shape Builder
  merge/delete/gap detection/colour-pick, Shaper scribble
  combine/delete + edit recognised shape) on the group model
  (`livePaint`/`shaper` specs, junk-repair normalisation,
  evaluated rendering); Shape Builder (Shift+M) / Live Paint
  Bucket (K) / Live Paint Selection (Shift+L) tools + Paint
  sidebar + hover face/edge highlight; 12 new `illustrator.*`
  procedures auto-MCP; unit tests 9/9 (44 expectations, real
  Clipper2) + illustrator-smoke all ok.

- 2026-12-27 Repository parity slice 24: revert commit (creates PR) +
  cherry-pick guidance (§4, parity 167→168/176, 8 open). Pure engine
  `src/lib/github-commit-ops.ts` (branch naming, PR title/body, local
  guidance for both operations incl. merge `-m 1` and empty-commit
  handling, conflict parsing/message). Server
  `src/server/github-commit-ops.ts`: `githubRevertCommit` /
  `githubCherryPickCommit` (host-access gated, auto-MCP) partial-clone
  into a throwaway `data/github-commit-ops/` directory, fetch the
  source commit, `git revert --no-edit` / `git cherry-pick -x` onto
  the target branch, push `revert-…`/`cherry-pick-…` and open the PR;
  conflicts abort naming the conflicting files and create nothing,
  already-applied and no-push-access report plainly, token via
  askpass env only. Commit dialog gains target-branch picker, both
  actions, PR navigation and guidance. Unit tests 6/6 new
  (`github-commit-ops`), github smoke wiring check, git flow
  validated against a local bare repo (revert, cherry-pick -x trailer,
  conflict detection).

- 2026-12-27 Repository parity slice 25: GitHub Enterprise hostname
  (§1, parity 168→169/176, 7 open). Pure engine
  `src/lib/github-enterprise.ts` (hostname normalisation/validation,
  web/API/GraphQL/device/clone/wiki URL derivation, loopback/private
  literal refusal). Connection row gains `hostname` (db:push);
  device flow runs `gh auth login --hostname`, identity confirms via
  `https://HOST/api/v3/user`, Octokit baseUrl follows the host, and
  clone/wiki/import/commit-op git URLs are host-derived. Connect
  dialog gains the hostname field (no auto-start, so Enterprise can
  be chosen first) and shows the connected host. Unit tests 5/5 new
  (`github-enterprise`), github smoke wiring check. Enterprise
  deep-link routing and provider-token connections remain github.com.
- 2026-12-27: VS Code slice 9 when-clause keybindings (contract
  `docs/plans/vscode-when-clauses.md`): pure engine
  `src/lib/keybinding-when/` (parser/evaluator/disjointness/context
  keys, unit-tested), registry gating + `keybindings.whenClauses`
  theme-managed layer data, shell context keys on keydown, editor
  search/when-edit/copy-id. Parity 145 -> 147 checked / 504 open.
- 2026-12-27: Image parity slice 18 tool inventory verification §33:
  73 tools inventoried (21 groups, shortcut, §30 options link, backing
  image.* procedures, canvas/section/status surface) each with an
  executable probe; verifyToolInventory per-tool evidence; panel Tool
  inventory & verification section; image.toolInventory/verifyTools/
  toolProbe auto-MCP; unit tests 10/10 + image-smoke.
- 2026-12-27: PCB slice 23 — routing + track editing (§5):
  `src/lib/kicad/routing.ts` (45°/90°/free corner modes,
  highlight/shove/walk-around router modes, typed vias with stackup
  span rules, width/layer switching, diff pairs + polarity + skew,
  length/delay + serpentine/sawtooth tuning, chain edit,
  drag/break/heal, unroute scopes, cleanup, fanout, arc tracks,
  teardrops, stitching/shielding), `kicad.routing.*` auto-MCP
  (287 kicad tools), Routing sidebar section driving canvas
  route/via tools; unit tests 22/22, `scripts/kicad-smoke.ts`
  all ok. Parity 260 checked / 271 open.
- 2026-12-27: Styling §F icon pack format + import (180 done / 56 open):
  native `dockflow-icon-pack` v1 JSON (inline sanitised SVGs, panel/file/
  `folder:<name>` mappings, export round-trips) and VS Code file icon
  themes (Seti shape) + product icon themes (Codicons shape, panel
  aliases as data, font-glyph definitions skipped plainly) import in
  Settings → Profiles → Icons, selected with their SVG files; pure
  engine `src/lib/icon-pack/` (parse/merge/build/folder resolution),
  `sanitizeSvg` extracted to `src/lib/sanitize-svg.ts`, generic `file`
  fallback + per-folder-name icons in Explorer; contract
  `docs/plans/styling-icon-pack.md`; unit tests 8/8 new.
- 2026-12-27: strict-plus exactOptionalPropertyTypes server slice:
  new `omitUndefined` helper strips explicit-undefined keys at
  Octokit and image/kicad/illustrator server boundaries; image,
  kicad and illustrator model interfaces widened to
  `?: T | undefined` for zod-produced data. Also fixed a JSX
  fragment syntax error in ImagePanel that masked diagnostics.
  Measured 648 → 460, baseline shrunk 521 → 460. Remaining mass:
  pre-existing non-flag errors (i18n duplicate keys, sheet parser,
  diagram editor, github unknown payloads) plus client prop sites.
- 2026-12-27: strict-plus exactOptionalPropertyTypes client slice:
  diagnostics-targeted codemod widened optional props callers pass
  as `undefined` to `?: T | undefined` across client components,
  shell/lib types and vendor props (named + inline + multiline
  declarations, function types parenthesised), plus manual boundary
  inputs (music metadata, auth error, drop-zone options, keychain
  credentials respond, footer/CustomSvgIcon props). Type-only plus
  Biome formatting of touched files. Measured 460 → 292, baseline
  shrunk 460 → 292. Remaining mass: pre-existing non-flag errors
  (i18n duplicate keys 34, github unknown payloads, sheet parser,
  diagram editor) and external-type exact-optional sites (Motion /
  GSAP vars, NotificationOptions, RequestInit) needing
  omitUndefined at call sites.
- 2026-12-27: strict-plus exactOptionalPropertyTypes external slice:
  omitUndefined / conditional spreads at Motion, GSAP, xyflow,
  mysql2, AI SDK, Argon2, Notification/RequestInit and placeholderData
  boundaries; own-type widenings (FormulaNode, GitHubRoute, music
  metadata, diagram data, blender ids/handles, ArrayOptions, vendor
  Latest/Settings/checkout errors/week-grid). Also fixed sheet AST
  `Node` (DOM type) → FormulaNode and removed a Slovak stats block
  duplicated inside the Czech locale (34 duplicate keys). No
  exactOptionalPropertyTypes diagnostic remains. Measured 292 → 142,
  baseline shrunk 292 → 142. Remaining mass is pre-existing non-flag
  errors only (github unknown payloads, diagram missing imports,
  podcast onError, toast manager typing).
- 2026-12-27: strict exact-optional slice 5: slices 2-4 replayed onto
  current main (stacked branch conflicted in 20+ files), conflict
  resolutions unioned (newer fields kept + widened; CadParameter
  expression/comment restored), then diagnostics-targeted widening for
  post-slice-4 surfaces. Measured 525 -> 437 diagnostics on current
  main (TS2375/2379 189 -> 93); baseline re-measured 142 -> 437 (142
  was on the older main slice 4 branched from). Unit tests
  omit-undefined + diagram-model 14/14.
- 2026-12-27: Code-quality split `src/lib/keychain-passkey.ts`
  (422 → 36-line barrel) one function per file into
  `src/lib/keychain-passkey/`; behaviour identical, importers
  untouched; new unit tests 5/5 + keychain-bridge-smoke ok.

- 2026-12-27 UX phase 32 (docs/plans/ux-phase32.md, §18 P1):
  unit-aware numeric settings inputs. Pure `src/lib/numeric-input/`
  (parse: grouping/decimal-comma/k-M suffixes/typed-unit conversion
  for time+data; format: locale + step decimals; commit: clamp +
  step-snap anchored at min). `NumberSettingControl` drafts until
  blur/Enter (clearing no longer persists 0), Esc reverts, arrows
  step (Shift x10), invalid text keeps the previous value with a
  localised message; `SettingField.unit` + 26 settings.json fields
  annotated, slider readouts formatted with unit. Unit tests 11/11.
- 2026-12-27: Document parity Shapes & Icons slice (§3 Illustrations):
  60-shape catalogue across Word's 8 categories + 31-icon library as
  pure engine `src/lib/document/shapes.ts` (junk-repair model, SVG
  rendering with fill/gradient/outline/dash/arrowheads/effects/text),
  block atom node + Shapes bar (gallery, lock drawing mode, format
  controls, style gallery, change shape, icon search/recolour/convert),
  server `document.insert.shapeCatalogue/shape/icons` auto-MCP, Typst
  marker + box fallback round-trip (real compile verified), EN/CS/SK.
  7 parity boxes flipped (109 checked / 680 remain).

- Repository slice 26 (2026-12-27): Codespaces + Copilot settings
  (`docs/plans/github-codespaces-copilot.md`) — pure engine
  `src/lib/github-codespaces-copilot.ts`, server
  `src/server/github-codespaces.ts` (11 procedures, auto-MCP:
  codespaces list/machines/create/action/update, user secrets via
  sealed box, Copilot orgs/seats/seat-action), Account settings
  sections in `src/components/github/codespaces-copilot.tsx`.
  Personal Copilot policies have no user-token API (stated in UI).
  Also repaired two merged what's-new entries on the base.
  Parity 170/176 checked, 6 open.
- 2026-12-27: styling §N dock recents + taskbar labels mode:
  `general.pinnedDockShowRecents`/`RecentsCount`/`Separator`
  (open unpinned panels, MRU order, dock + horizontal bar;
  separator placement matrix, section-aware) and
  `general.activityBarLabels` boolean -> never/always/when-full
  select (legacy booleans resolve; when-full = Windows combine
  against measured bar width). Pure engine `src/lib/dock-recents/`;
  macOS ships recents on, Windows ships when-full, as layout data.
  Fixed dock context-menu Labels writing the aliased
  `general.pinnedDockLabels` instead of `pinnedDockShowLabels`.
  STYLING-ENGINE 180 -> 182 done / 54 open.
- 2026-12-27: Integration verify on c3b5e3c (`bun scripts/verify.ts
  --quick`: 52 pass / 10 fail / 3 skip; unit + acceptance + coverage +
  docs-drift pass, 37/40 smokes pass). Fixes on
  `agent/integration-verify`: biome format (25 files), all 27 lint
  errors + import organisation (incl. unreachable duplicate `lattice`
  case in `defaultModifier` referencing undefined vars — merge
  artefact), 19 dead knip exports removed (61 baseline, 0 fresh),
  theme-drift paren-whitespace normalisation + registry destructive
  aligned to live CSS (baseline 137→133), contrast audit alias dedupe
  (exact-colour aliases of pinned pairs) + readable attention-segment
  foreground on warning, stale hosts (shell-layout v8) and monaco-theme
  smoke assertions, palette classes → theme vars (16→11) and
  any-annotation comment false positives (4→0). Remaining verify
  failures: typecheck OOM under parallel load, ratchets
  (biomeIgnore 108/93, god-files, AGENTS 469/460).
- 2026-12-27: Integration verify typecheck (heavy-gate +
  GOMEMLIMIT=1536MiB avoids the OOM kill): 174 errors on c3b5e3c,
  39 of them missing-name (TS2304/2552) runtime ReferenceErrors —
  restored `MenuState`, `ChangeKind`/`STAGE_VERB`,
  `WS_CONTROL_PREFIX` (values from git history) and missing imports
  in ShellEditPanel/DiagramVisualEditor/Inspector/to-rf-nodes/
  layout/thread-detail, fixed EffectsPanel `envelope` alias and
  FlowPanel `newKey`. Remaining ~135 type errors are pre-existing
  (sheet-formula-parser Node shadow 16, github payloads, music
  views, tests) and need their own slices.
- 2026-12-27 integration verify 2: merged `agent/integration-verify`
  onto current main (conflicts: changelog union; music/thread-detail/
  BoardEditor kept main's newer split/refactor, format-only other side).
  `verify --quick`: 61 pass / 8 fail. Fixed: whats-new syntax error
  (missing title key, broke typecheck + 2 unit errors), dangerous-setting
  test list (+general.notifyError), biome format (14 files) + all lint
  errors (duplicate MenuState, duplicate shortcutConflicts import aliased
  to engine version, array-index keys, MusicPanel hook-in-loop extracted
  to MusicCommandBinding, exhaustive-deps), 29 knip dead exports removed/
  unexported, runtime missing-name type errors (ALL_FIELDS import path,
  useSetting/Search/Check imports, SettingsDialogs setTab -> onShowMatches).
  Remaining: typecheck ~210 pre-existing errors (strict slice territory),
  ratchets (biomeIgnore/palette/god-files/agentsMdLines over baseline),
  coverage + document smoke timed out under parallel load.
- 2026-12-27 integration verify 3: merged `agent/integration-verify-2`
  onto main 5e102dc (11 conflicts: main's newer feature work kept,
  symbol-editor default case kept, changelog union). `verify --quick`:
  64 pass / 6 fail / 1 warn / 3 skip (unit, coverage, theme-drift,
  docs-drift, all smokes pass). Fixed: biome format (15 files), all
  22 lint errors (unused imports, import order, index keys ->
  coordinate/named keys, MusicPanel exhaustive-deps suppression moved
  above the effect, unsafe optional chaining in document-shapes test),
  25 knip dead exports removed (unused barrel re-exports in
  sculpt/keychain-passkey/round-trip/tiptap-typst + 6 dead
  definitions) and knip baseline shrunk by 1, contrast audit hex-alpha
  normalisation + translucent-surface compositing over --background
  (search-match highlight pairs pass at real composite ratio) with
  segmented foreground 60% -> 75% for AA, missing imports
  (PinnedApps useEffect, MusicPanel Heart/Trash2). Typecheck completes
  via heavy-gate + GOMEMLIMIT=1536MiB: 310 errors, 0 missing-name
  after fixes; remainder pre-existing (TS2322/2339 clusters, strict
  slice territory). Remaining verify failures: typecheck error count,
  quality ratchets over baseline (biomeIgnore 119/93, palette 22/11,
  anyAnnotation 1/0, tsExpectError 5/4, god-files, AGENTS 469/460) —
  no baselines raised; tier-3 gate/baseline changes flagged for
  human review on merge.
- 2026-12-27: VS Code slice 9 keybindings.json — `src/lib/keybindings-json/`
  engine (JSONC, schema, key normalisation, removal form, when
  validation, apply/export round-trip, unit tests 11/11) + Settings →
  Keybindings JSON view. Parity 148 checked / 503 open.

- 2026-12-27 Vector parity slice 16: drawing-tools completion
  (§3 complete, parity 306→311/714). Engine
  `src/lib/illustrator/drawing-finish.ts`: path intersections,
  tangent hints, complete Smart Guides, snap priority
  anchor/intersection/tangent/glyph/grid/pixel wired into pen,
  curvature, shapes, line, type, scissors, anchor tools,
  artboard and Free Transform; Pencil stylus pressure
  variable-width profile; exact in-progress stroke preview
  outline; Free Transform tool (E) scale/rotate/shear/
  distort/perspective handle maths. Server
  `illustrator.strokePreview/freeTransform`, completed
  `drawingSnap`, `pencilPath` pressures — auto-MCP. Unit tests
  12/12 new (`illustrator-drawing-finish`), illustrator-smoke
  slice-16 checks.

- 2026-12-27 UX phase 33 (docs/plans/ux-phase33.md, §18 P1):
  smart defaults from context. Pure `src/lib/smart-defaults/`
  (slugify/uniqueName + file/folder/branch/table suggestions,
  junk-tolerant, case-insensitive uniquify). Explorer New file
  prefills `untitled` + majority sibling extension (active-file
  fallback, late sibling fetch never overwrites typing), New folder
  `new-folder`; Source Control New branch prefills from draft commit
  message / changed paths / repo prefix style; Database Create
  table prefills `new_table` uniquified against the schema, fresh
  on each open. Suggestion selected on focus (stem only in
  Explorer), localised `smartDefaultHint` EN/CS/SK. Unit tests
  14/14 + i18n parity.
- 2026-12-27: Image parity slice 19 verification matrices §34:
  blend modes vs independent reference formulas (Behind/Clear added;
  vivid/linear/pin-light scaling, PDF soft-light and Behind alpha
  fixed by the matrix), 23 adjustment types (9 implemented: colour
  lookup, selective colour, shadows/highlights, HDR toning,
  desaturate, match/replace colour, equalize, variations), export
  matrix 18 formats (10 encodes magic-verified, 8 status), panel
  inventory 40, size tiers + latency probe; panel Verification
  matrices section; image.verificationCatalogue/verifyMatrices
  auto-MCP; unit tests 9/9, matrices 113 pass/0 fail/12 status.
- 2026-12-27: 3D slice 20 UV unwrapping & editing (§7): mesh.uv
  data model (named maps, per-corner UVs, pinned corners,
  mesh-level seams), engine `uv-unwrap.ts` (seam-island rigid
  unfold, smart/cube/cylinder/sphere/project-view/lightmap/
  follow-active-quads/reset, island shelf-pack with margin/
  rotation/UDIM, average island scale, minimize stretch,
  align/weld/stitch/mirror/flip/rotate/sort/snap/pin/transform,
  seams from sharp/UV islands, distortion/coverage statistics,
  layout + test-grid SVG, generated coordinates); 6 new
  `blender.uv*` procedures auto-MCP; glTF TEXCOORD_0 from the
  render UV map; UV editor section in the panel sidebar (island
  canvas + operators); unit tests 14/14 + blender-smoke.

- 2026-12-27: Document parity SmartArt slice (§3 Illustrations):
  24 layouts (8 Word categories × 3) as pure engine
  `src/lib/document/smartart.ts` (junk-repair item-tree model,
  computed geometry, deterministic SVG, 6 colour schemes, 4 styles,
  text-pane add/remove/move/promote/demote, reset, convert to
  text/shapes), block atom node + SmartArt bar (category gallery,
  text pane, layout/colours/style/size/alt), server
  `document.insert.smartArtCatalogue/smartArt` auto-MCP, Typst
  marker + outline box fallback round-trip (real compile verified),
  EN/CS/SK. 3 parity boxes flipped (112 checked / 677 remain).
- 2026-12-27: Music slice 25 performance & scale: virtualised track
  lists above 60 rows, server-paged `music.libraryPage` search with
  bounded TTL LRU cache + `(user_id,title/artist/created_at)` indexes
  (db:push on merge), sharp artwork thumbnails 64–512 in a 256 MB
  LRU disk cache, chunked resumable `music.scanHostFolder` with
  Performance-section progress/ETA/cancel/resume, Now
  Playing/visualizer + Performance lazy out of the initial panel
  chunk, preload/playback-start budget engine. Pure
  `src/lib/music-performance.ts`, EN/CS/SK, unit 12/12,
  `scripts/music-performance-smoke.ts` all ok. 6 parity boxes
  flipped (199 checked / 289 open).
- 2026-12-27: Music slice 26 privacy, safety & legal: Privacy
  section (protections, licence/attribution catalogue, live
  rate-limit state), upload extension/size/magic-byte gate +
  client-manifest relative-path enforcement, per-provider token
  buckets + TTL cache with 429 back-off for catalogue/lyrics,
  iTunes explicitness labelling + badges, full JSON data export
  and typed-confirm MCP-gated delete-my-music-data (unshared
  objects unlinked; account FK cascade). Pure
  `src/lib/music-privacy.ts`, EN/CS/SK, unit 14/14,
  `scripts/music-privacy-smoke.ts` all ok. 10 parity boxes
  flipped (209 checked / 279 open).
- 2026-12-27: Music slice 27 settings depth: library-roots
  editor (`music.libraryRoots`, workspace-relative validation,
  host-gated `music.libraryRootStatus`, scan-now + scheduled
  chunked scans on panel open), `music.trackColumns`
  order/visibility for track-list detail lines (stock defaults),
  autoplay-similar queue-end wiring (`music.autoplaySimilar`
  ranked with reasons, explicit filter honoured), 14 rebindable
  Music keybindings in the shell registry. Pure
  `src/lib/music-settings-depth.ts`, EN/CS/SK, unit 9/9,
  `scripts/music-settings-depth-smoke.ts` all ok. 4 parity boxes
  flipped (212 checked / 275 open).
- 2026-12-27: UX phase 34 numeric-input adoption
  (`docs/plans/ux-phase34.md`): phase 32 control extracted to shared
  `src/components/NumericInput.tsx` (Settings delegates); adopted in
  database-connection + SSH-host port fields (1–65535, only valid
  ports commit) and Document Insert Table columns/rows/width
  (clearing no longer writes 0; fixed the column-width field's
  missing id argument). Unit tests 4/4 new, 18/18 with numeric-input
  + i18n parity.
- 2026-12-27: VS Code slice 9 settings long tail (contract
  `docs/plans/vscode-settings-longtail.md`) — editor.cursorStyle/
  cursorBlinking, breadcrumbs.enabled, files.exclude,
  explorer.compactFolders/confirmDragAndDrop (Explorer drag-and-drop
  move), git.decorationsEnabled; all general theme-managed keys,
  VS Code profile data, pure engines unit-tested. Parity
  148 -> 155 checked / 496 open.
- 2026-12-27 Vector parity slice 17: §4 Shapes completion
  (parity 311→317/714, §4 complete). Engine
  `src/lib/illustrator/shape-widgets.ts`: canvas Live Shape
  widgets (rect corner drag + click-cycle type, ellipse pie
  Alt-symmetric, polygon sides/radius, star inner Alt
  straight-sides, line endpoints, bounding-box transform
  Shift/Alt/flip), star Ctrl-drag inner radius with frozen
  outer bounds; preview/geometric bounds mode on
  `nodeBounds`/`boundsOf` wired into selection, free
  transform, zoom, transform specs and readouts with a
  Shapes-panel toggle. Server
  `illustrator.shapeWidgets/shapeWidgetDrag` auto-MCP. Unit
  tests 9/9 new (`illustrator-shape-widgets`),
  illustrator-smoke slice-17 checks.
- 2026-12-27: CAD slice 17 accessibility (§18 complete) + i18n core
  (§19): prefs + design/component/render alt text persist with the
  design, colour-independent state descriptors (icon/pattern/text
  EN/CS/SK), viridis/cividis/monochrome colour maps with labelled
  legends, viewport WCAG contrast check + high-contrast palette,
  announcements wired to feature/recompute/solver live regions,
  accessible browser-tree/timeline (roving tabindex, typeahead),
  reduced-motion turntable/storyboard fps, large targets + text
  scale; locale number/date/plural/dimension formatting (decimal
  comma CS/SK), terminology catalogue, localised keyboard help +
  diagnostics, live language switch. Pure
  `src/lib/cad/accessibility.ts` (reuses music-accessibility
  contrast/keyboard engines), `cad.accessibility*` auto-MCP (6
  procedures), panel Accessibility section, EN/CS/SK `cadA11y.*`
  strings, unit tests 13/13 + cad-smoke checks. 18 parity boxes
  flipped (335 checked / 385 open).
- 2026-12-27: CAD slice 18 verification harness (§20 complete,
  contract `docs/plans/cad-verification.md`, stacked on slice 17):
  pure engine `src/lib/cad/verification.ts` — fixture corpus
  (L-bracket, shelled housing, gear blank with bore, sheet-metal
  tray) with analytic volume/area/centroid references and stated
  tolerances, 19-kind feature matrix vs analytic volume, STEP
  round-trip comparison, pure assembly (joint clamp/motion-link/
  interference), sheet-metal (hand-computed bend allowance),
  simulation (cantilever PL³/3EI + Mc/I, stated voxel band),
  CAM (bounds/removal/no-gouge), drawing (dimension/view/hole
  callout) and sketch-solver harnesses; `cad.verificationCatalogue/
  Run` auto-MCP (kernel fixtures/matrix/STEP/assembly interference
  when OCCT installed, pure checks always), panel Verification
  section EN/CS/SK `cadVerify.*`, unit tests 8/8, cad-smoke
  verification checks exact (229 ok). 11 parity boxes flipped
  (346 checked / 374 open).
- Repository slice 27 (2026-12-27): i18n EN/CS/SK
  (`docs/plans/github-i18n.md`) — `repository.*` namespace, 101 keys
  in all three locales (named to avoid the existing top-level
  `github` panel-title string), parity-gated by i18n-parity +
  `tests/unit/github-i18n.test.ts` (6/6 combined). Wired: panel
  shell/nav/toolbar/context/keybinding labels, repository list
  filters/counts/badges, repo header + all 16 tab labels, shared
  state badges/comment composer/saved replies. Action/keybinding
  ids unchanged. Deep surfaces remain English, annotated in
  parity; box stays open. Parity 170/176 checked, 6 open.
- Repository slice 28 (2026-12-27): i18n deep surfaces
  (`docs/plans/github-i18n.md`) — +165 keys EN/CS/SK
  (`repository.discovery/wiki/discussion/gist.*` + shared
  cancel/edit/delete/history/reply; discovery named to avoid the
  `repository.explore` nav-label string collision, caught before
  wiring), parity-gated. Wired Explore (trending/topics/
  marketplace/import/social preview/pinned note), Wiki,
  Discussions and Gists incl. toasts, placeholders, aria labels,
  empty/error states and interpolated counts; server notes and
  GitHub/user content stay untranslated. Smoke checks updated
  from English literals to i18n keys + slice-28 wiring check
  (54/54); unit 7/7 with i18n-parity. Remaining deep surfaces
  annotated in parity; box stays open. Parity 170/176, 6 open.
- 2026-12-27: UX phase 35 numeric-input adoption wave 2
  (docs/plans/ux-phase35.md): Document Shapes/SmartArt bars and
  Keychain OTP digits/period/counter render the shared
  NumericInput with normaliser-matching bounds; no raw
  type=number left in those files; adoption pins extended.
- 2026-12-27: Video slice 9 playback controls + seeking (§5/§6):
  transport bar extracted (`VideoTransport`, panel 1043→983 lines with
  `use-video-playback` hook + toolbar builder extracted), hold-to-scrub
  jumps (configurable short/long), chapter-aware prev/next, frame step
  at probe fps (probe now reports stream fps), rate 0.1–31.25× presets
  + fine steps + pitch toggle, time-display toggle + ms, go-to-time
  (timestamp/%/chapter title), A–B loop + repeat count, buffered-range
  bar, OSD, VLC hotkeys + Media Session, per-file prefs
  (rate/volume/mute/delays), server audio-delay sync option
  (adelay/atrim), subtitle delay + fps resync (native cues),
  end-of-media behaviour, retry-with-backoff; pure
  `src/lib/video-playback.ts`, unit tests 10/10, video-smoke all ok.
  21 parity boxes flipped (91 checked / 383 open).
- 2026-12-27: Video slice 10 subtitles (§7): pure
  `src/lib/video-subtitles.ts` (SRT/VTT/ASS/SUB/SBV/TTML/MPL2 parse +
  SRT/VTT/ASS serialise, charset detection/override, auto-load ranking,
  language/forced/SDH track choice, ::cue styling, cue editor ops,
  OpenSubtitles hash + ranking, CC/teletext/font status), server
  `video.subtitle*` (file/auto-load/info/extract/extract-captions/
  save/search/download, auto-MCP; provider needs OPENSUBTITLES_* in
  .env), embedded-font endpoint for JASSUB, Subtitles sidebar section
  with dual-track + editor + provider UI. Verified unit 8/8 +
  video-smoke all ok. 18 parity boxes flipped (109/474).
- 2026-12-27: Video slice 11 display & adjustments + window (§8/§9):
  pure `src/lib/video-display.ts` (aspect/crop/zoom/fit/rotate/flip
  geometry, effect-filter catalogue, deinterlace-mode mapping, HDR
  tone-map + colour-space chains, overlay graph stages, global/
  per-file prefs, touch classification), server filter graph
  (`videoFilterGraph`: -vf vs -filter_complex for mirror/
  kaleidoscope/puzzle/gradient/scopes/logo, bitmap burn-in composed
  after graph stages), `video.displayCatalogue` auto-MCP, snapshot
  honours geometry+effects with state-hashed filenames, Display
  sidebar section + `use-video-window` hook (fullscreen/PiP/mini/
  minimal, wake lock, pause-when-hidden, tab title, auto-hide,
  touch/pinch, A/C/Z/O hotkeys). Verified unit 11/11 + video-smoke
  all ok incl. real ffmpeg renders of every effect/graph stage/
  deinterlace mode/tone-map. 34 parity boxes flipped (143/474).
- 2026-12-27: Video slice 12 audio output & effects (§10): pure
  `src/lib/video-audio.ts` (10-band EQ + 11 presets + preamp,
  compressor/night presets, spatial widen/mono/reverse/bs2b
  crossfeed/binaural, rubberband pitch, karaoke centre cut,
  loudnorm targets, ReplayGain parse/apply/tag generation,
  resample rate/quality, reorderable 8-stage chain + bypass,
  global/per-file prefs, crossfade factors, spectrum/VU maths),
  server chain in pipeline decision + ffmpeg args (audio-transcode
  when non-default, mono channel count, resample rate),
  `video.audioCatalogue` + `video.replayGainScan` (EBU R128 scan,
  optional tag write via stream-copy remux + rename, album gain)
  auto-MCP, Audio sidebar section (output-device setSinkId,
  chain UI, ReplayGain scan/write, visualisation mode, crossfade/
  preload) + spectrum/scope/VU/cover overlay (WebAudio analyser,
  same-origin only so cross-origin streams cannot mute), queue
  equal-power crossfade fades + next-item session preload.
  Verified unit 11/11 + video-smoke all ok incl. real ffmpeg
  full-chain/mono/crossfeed/binaural renders and ReplayGain
  write/read-back on FLAC. 12 parity boxes flipped (155/474);
  gapless/crossfade annotated partial (dual-deck pending).
- 2026-12-27: Video slice 13 playlist & queue (§11) + chapters/
  bookmarks (§14): pure `src/lib/video-playlist.ts` (column sort
  nulls-last, diacritics filter, drag-reorder, seeded shuffle,
  dedupe/dead scan, totals, repeat/shuffle/skip-watched next index,
  play-next insertion, virtual window, chapter step/markers,
  bookmark JSON + XSPF interchange, metadata patch), server
  `video.playlistTable/AddItems/RemoveEntries/Clear/Reorder/
  SortEntries/Clean/ItemMetadata/Export/Import`, `queuePlan`,
  `bookmarkRename/Export/Import` auto-MCP (no schema change),
  Playlist sidebar section (virtualised table, queue with context
  menu, chapter menu, bookmark file) + chapter-name timeline hover.
  Verified unit 8/8 + video-smoke all ok. 13 parity boxes flipped
  (168/474); chapter hotkeys/editions/manual skip markers pending.
- 2026-12-27: Video slice 14 library views (§12 remainder) +
  metadata (§13): pure `src/lib/video-metadata.ts` (view
  classification, show/season grouping + missing episodes,
  collections, duplicate detection hash/size/title, browse
  filter/sort/facets, poster ranking, stream/tag formatting,
  playback statistics, checksum verify, library export/import
  validation), rich ffprobe stream detail (profile/level/pixFmt/
  bit depth/colour/HDR/layout/sample rate/bitrate/attachments),
  server `video.libraryViews/Browse`, `posterArt`, `thumbnail`
  (cached), `mediaInfo`, `editTags` (remux write-back),
  `extractAttachment`, `checksum`, `playbackStatistics`,
  `libraryExport/Import/Rebuild` auto-MCP, Library views & media
  info sidebar section. Verified unit 11/11 + video-smoke all ok
  (rich probe, thumbnail cache, SHA-256). 13 parity boxes flipped
  (181/474); fetched poster provider, MKV editions, live
  statistics readout pending.
- 2026-12-27: Video slice 15 network remainder (§15) + frame
  handling (§16): pure `src/lib/video-streaming.ts` (cache/reconnect
  policy, advanced-open normalisation, digest challenge/format,
  quality-override selection, SAP/SDP + SSDP + UPnP device/DIDL-Lite
  parsing, page-URL classification, cadence analysis, deinterlace
  decision, field-order/double-rate/decimation filter chain,
  drop/dup + A/V-sync policy, refresh judder, TS recovery args),
  server `video.streamingCatalogue/qualitySelect/cachePolicy/
  digestProbe/sapParse/pageUrlProbe/upnpBrowse/frameAnalysis`
  auto-MCP (digest MD5/MD5-sess + basic, yt-dlp formats, DLNA
  ContentDirectory browse), relay `-http_proxy` + cache-sized HLS
  window, Network section advanced-open/cache/quality/UPnP/SAP/
  cadence UI. Verified unit 11/11 + video-smoke all ok (interlaced
  fixture, loopback digest server). 12 parity boxes flipped
  (193/474); DASH restriction wiring, player recovery loops,
  renderer push pending.
- 2026-12-27: Video slice 16 preferences (§17): pure
  `src/lib/video-preferences.ts` (48-knob catalogue over interface/
  audio/video/subtitles/input/stream-output/playlist/hotkeys,
  normalise/clamp, diff, per-area reset, versioned JSON
  import/export, advanced search, language-order ranking, filename
  patterns, derived effects); canonical `video.*` settings keys
  (settings.json Video section, drift-gated against the catalogue),
  theme-managed with a new `video.json` profile layer kind (all six
  built-ins ship it, server mirror + stack editor aware); panel
  Preferences section (simple/advanced, reset confirmation,
  import/export) + Settings → Video; mouse-wheel action/step and
  snapshot format (server PNG frame)/pattern wired;
  `video.preferences*` auto-MCP. Verified unit 10/10 + theme-stack/
  settings suites. 12 parity boxes flipped (205/474); consumption
  of some defaults by playback pending.
- 2026-12-27: Video slice 17 snapshot & frame capture (§18): pure
  `src/lib/video-snapshot.ts` (option normalisation, original/display
  dimensions, sequential {seq} naming, burst/interval/scene plans,
  readout); server snapshot honours subtitles (text burn with copyts
  cue timing, bitmap overlay) / adjustments / crop toggles and
  resolution, saves into a workspace folder through the shared path
  guard with sequential naming, burst/interval/scene extraction
  (opening frame + showinfo timestamps, 120-frame cap, EOF-safe
  positions, JPEG yuvj420p); panel Snapshot & frames section,
  copy-frame to system clipboard + Dockflow clipboard history,
  preview toast with Open/Reveal + gallery;
  `video.snapshotCatalogue/snapshot/frameExtraction` auto-MCP.
  Verified unit 12/12 + video-smoke all ok (133 checks). 6 parity
  boxes flipped (211/474).

- 2026-12-27 video slice 18 (§19 recording/timeshift + §20 convert remainder): timeshift segment ring + export, recording directory/pattern settings wired, convert dialog + custom-profile editor with shared validation, logo overlay + bitmap-subtitle burn-in; 5 parity boxes flipped (216/474); unit 7/7 new, video-smoke all ok.

- 2026-12-27 video slice 19 (§21 stream output complete + §20 HW
  status + §32 watch-together): progressive tokenised HTTP MPEG-TS,
  tee duplicate output (primary + recording + push; +global_header
  fixes empty matroska recording slave), TTL + SAP announcement with
  preview, watch rooms by code with host transport/drift/chat,
  hardware-encoder family status; 6 parity boxes flipped (222/474);
  unit 9/9 new.

- 2026-12-27 video slice 20 (§24 UPnP/DLNA, cast & renderers): SSDP
  M-SEARCH discovery + classification, DLNA renderer control
  (AVTransport/RenderingControl, sink-aware direct/transcode
  profiles), tokenised DLNA media server (device.xml, Browse SOAP,
  Range + transcode pipe), toolbar Cast picker, Chromecast/AirPlay
  browser pickers with honest status; 6 parity boxes flipped
  (228/474); unit 12/12 new, video-smoke all ok.
- 2026-12-27: UX phase 36 numeric-input adoption wave 3
  (docs/plans/ux-phase36.md): Slide inspector and Vector
  panel-controls `Num` helpers render the shared NumericInput
  (`useId` ids, Slide bounds matching the old handler clamps,
  durations unit-aware); no raw type=number left in either
  helper; adoption pins extended.
- Repository slice 29 (2026-12-27): i18n thread surfaces
  (`docs/plans/github-i18n.md`) — +140 keys EN/CS/SK
  (`repository.thread.*`, 406 total), parity-gated. Wired issue/PR
  thread detail (headers, close/reopen/merge, conversation/files/
  checks, review + pending review + inline comments) and thread meta
  (labels/assignees/projects/milestone, reactions, lock/pin/draft/
  head-branch, timeline/dependencies, comment edit, thread edit)
  incl. toasts, placeholders, aria labels and interpolated counts;
  server notes and GitHub/user content stay untranslated. Also
  restored the missing `Check` icon import (Approve button). Smoke
  slice-29 wiring check added; unit github-i18n + i18n-parity.
  Remaining deep surfaces annotated in parity; box stays open.
  Parity 170/176, 6 open.
- 2026-12-27: Styling form controls (docs/plans/styling-form-controls.md):
  §C form control padding/gap vars — `--input-padding-y`,
  `--textarea-padding-x/-y`, `--select-padding-x/-y` (x chains input
  padding, chevron inset preserved), `--form-field/-group/-set/
  -content-gap`, consumed by data-slot rules beside the input/button
  rules; VS Code profile ships tighter form geometry as colour-layer
  data both modes. STYLING-ENGINE 183 done / 53 open.
- 2026-12-27: Music slice 28 formats & codecs (contract
  `docs/plans/music-formats.md`): pure `src/lib/music-formats.ts`
  (19-format catalogue with native/transcode/render/status routes,
  codec-first classification, hi-res/lossless/lossy badges, 16
  transcode profiles with lossy-upscale warnings, adaptive-quality
  decision, CUE virtual tracks, chapter normalisation, channel
  layout/downmix), server `music.formatCatalogue/trackFormatInfo`
  (real ffprobe)/`parseCueSheet`/`adaptiveProfile` auto-MCP,
  stream endpoint auto-transcodes non-native formats to Opus 256,
  refuses render/status plainly (415), `?profile=&download=1`
  cached profile downloads, host scan accepts exotic extensions,
  Formats sidebar section EN/CS/SK, unit tests 9/9,
  `scripts/music-formats-smoke.ts` all ok. 17 parity boxes flipped
  (230 checked / 258 open).
- 2026-12-27: Vector slice 18 selection canvas completion (§5,
  contract `docs/plans/vector-selection-canvas.md`): engine
  `src/lib/illustrator/direct-selection.ts` (anchor/handle/segment
  hit test, hover anchor, Shift toggling, smooth-mirror handle drag,
  segment drag, selection overlay model, bounding-box hit zones,
  smart-snapped drag deltas), panel Direct Selection dragging +
  anchor marquee + overlay highlights, Selection bounding-box
  dragging (resize/flip/Shift/Alt/Ctrl-shear/rotate), smart-snapped
  object/anchor drags, named undo/redo steps; server
  `illustrator.directSelection/directEdit` auto-MCP; unit tests 9/9,
  illustrator-smoke slice-18 checks. 6 parity boxes flipped
  (323 checked / 391 open).
- 2026-12-27: PCB slice 24 — zones, keepouts and copper (§5): full
  zone model round-trip (name, multi-layer, hatch, pad connection,
  min thickness, solid/hatched fill, thermal gap/spoke width/count/
  angle, corner smoothing, island removal, keepout rule areas,
  filled polygons), `src/lib/kicad/zones.ts` Clipper2 server fill
  (clearance halos, thermal spokes, higher-priority/keepout
  subtraction, min-thickness opening, island removal), keepout
  violations + zone DRC, copper polygon shapes (`gr_poly`) + net
  ties, `kicad.zones.*` auto-MCP (302 kicad tools), Zones sidebar
  section with zone manager, filled rendering and Gerber/plots from
  filled polygons; unit tests 13/13, `scripts/kicad-smoke.ts` slice-24
  checks. Parity 273 checked / 258 open.
- 2026-12-27: PCB slice 25 — board graphics and outline (§5):
  arc/textbox/dimension/barcode/image/table graphic kinds + board/drill
  origins with `.kicad_pcb` round-trip (`gr_arc`, `gr_text_box`,
  `dimension`, `image`, `table`, aux/grid origins; barcodes manufacture
  as filled module polygons + caption), `src/lib/kicad/board-graphics.ts`
  engine (outline closed-loop/area/perimeter analysis, DXF/footprint/
  graphic outline sources, dimension value/geometry for aligned/
  orthogonal/leader/radial/angular with units/precision/text position,
  Code 39 + EAN-13 encoding, stackup/drill tables, origin markers,
  plot expansion wired into Gerber + layer plots), `kicad.graphics.*`
  auto-MCP with server QR generation (313 kicad tools), Graphics
  sidebar section + canvas rendering; unit tests 8/8,
  `scripts/kicad-smoke.ts` slice-25 checks. Parity 283 checked /
  248 open.
- 2026-12-27: PCB slice 26 schematic editor depth §2: pure
  `src/lib/kicad/schematic-editor.ts` (item bounds, box selection
  contain/intersect + kind filter, diacritics-folded find over
  reference/value/fields/label/net, field replace literal+regex,
  block move/rotate/mirror/copy/duplicate/delete with incremental
  re-annotation, align/distribute, inspector rows + validated edits
  with duplicate-reference refusal, hover net-highlight flood, zoom
  presets/fit, named undo history cap 100), `kicad.schematicEditor.*`
  auto-MCP (322 kicad tools), panel shift-click + drag-box selection,
  Schematic edit sidebar (find/filter/block/align/inspector/replace/
  undo/redo/zoom), hover net highlight + name readout; unit tests
  11/11, `scripts/kicad-smoke.ts` slice-26 checks. Parity 294
  checked / 237 open.
- CAD parity slice 19 (2026-12-27): §1 Documents & projects
  (`docs/plans/cad-documents.md`) — `documentMeta` in the design
  document (properties/custom properties, project/folder/pinned/trash/
  read-only/direct-modelling, document settings with display units
  incl. fractional inches, autosave), 7 templates, pure library
  engine (search/recent/project tree/server SVG thumbnails), 19
  `cad.documents.*` procedures auto-MCP (recovery snapshots as hidden
  rows), Documents sidebar section EN/CS/SK, `cad.list` excludes
  trashed/recovery rows. Parity 346 -> 371/720 checked (25 boxes);
  unit 13/13 + i18n-parity, cad-smoke documents checks + MCP names.
  Remaining §1: versioning/branching, collaboration, import/export
  formats, round-trip fidelity, open-local-file breadth, close prompt.
- 2026-12-27: Document Charts (§3 Illustrations, plan
  `docs/plans/document-charts.md`): 26-type catalogue
  (column/bar/line/area/pie/doughnut/scatter/bubble/radar/
  histogram/box-whisker/waterfall/funnel/treemap/sunburst/stock/
  surface/tile-map/combo) as pure engine `src/lib/document/chart.ts`
  + deterministic SVG `chart-svg.ts`, block atom node, Chart bar
  (type gallery, embedded data grid + paste TSV/CSV/JSON, elements,
  Quick Layouts, colour schemes/styles, axis + series formatting,
  category/series filters, linked workspace data refresh),
  `document.insert.chartCatalogue/chart/chartRefreshLink`
  auto-MCP, Typst marker round-trip, EN/CS/SK. Unit 11/11.
  8 parity boxes flipped (120 checked / 669 remain).
- 2026-12-27: Document Header & Footer (§3, plan
  `docs/plans/document-header-footer.md`): header/footer/page-number
  galleries as data, three-zone editors per variant (primary/first/
  even), field tokens inserted at the cursor, different first page /
  odd-even / link-to-previous, page-number position (top/bottom/
  margins) + alignment + decimal/roman/letter formats + start-at/
  continue + chapter numbering, removal; pure engine
  `src/lib/document/header-footer.ts`, config on `PageSetup`
  (legacy centre strings synced), server
  `document.insert.headerFooterCatalogue/headerFooter` auto-MCP,
  Typst zone grids with physical-page variant selection and
  page-counter start (compile + pdftotext verified), EN/CS/SK.
  Unit 12/12. 6 parity boxes flipped (126 checked / 663 remain).
- Repository slice 30 (2026-12-27): i18n Actions surfaces
  (`docs/plans/github-i18n.md`) — +124 keys EN/CS/SK
  (`repository.actions.*`, 530 total), parity-gated. Wired the
  Actions tab (workflows/dispatch, runs/jobs/steps, log
  search/download, annotations, artifacts, pending deployments,
  caches, runners) and workflow-file surfaces (editor, starter
  workflows, usage/billing minutes) incl. toasts, placeholders, aria
  labels and interpolated counts; GitHub state/conclusion/status and
  annotation-level labels localise via `actionsStatusLabel` with
  unknown values passing through raw. Starter "All" category is now
  a null sentinel so it localises without colliding with a real
  category name. Smoke slice-30 wiring check added; unit
  github-i18n + i18n-parity. Remaining deep surfaces annotated in
  parity; box stays open. Parity 170/176, 6 open.
- 2026-12-27: code-quality split `src/server/context-bus.ts`
  (351 → 11) one function per file into `src/server/context-bus/`
  (input schemas, `languageForContextFile`, prepare/owned-
  conversation/append-message helpers, prepare/capture/mentions/
  send procedures in original order composed by
  `context-router.ts`); original path is a migration barrel,
  importers untouched, procedure names/order identical (4).
  Behaviour identical (mechanical extraction; new helper unit
  tests 3/3, Biome clean apart from the pre-existing capture
  complexity warning).
- 2026-12-27: Image parity slice 20 §35 filter-by-filter verification: 115-filter catalogue (`src/lib/image-filter-catalogue.ts`), 68 gallery filters (`src/server/image-filter-gallery.ts`) through destructive/smart/masked paths, reference-image verification 115/115 (`src/server/image-filter-verification.ts`), panel Filter gallery & verification section, 3 new `image.*` auto-MCP; unit tests 8/8 + smoke slice-20 checks; fixed pre-existing duplicate `catalogue` in image-smoke.
- 2026-12-27: Image parity slice 21 §36 Camera Raw panel-by-panel verification: 14-panel catalogue (`src/lib/image-raw-panels.ts`), engine gaps (point colour, AI/depth masks, heal/red-eye spots, crop, lens profiles, guided upright, AI denoise/enhance in `src/server/image-raw.ts`), reference-photo verification 14/14 (`src/server/image-raw-verification.ts`), panel Camera Raw panels & verification section, 4 new `image.*` auto-MCP (310 image tools); unit tests 11/11 + smoke slice-21 checks.
- 2026-12-27 integration verify 3 (continued): merged current main
  (322a9072) into the verify branch and fixed the new work's gates:
  biome format (7 files), 25 lint errors (import order/unused,
  label htmlFor/id, escape/valueOf restricted-name renames,
  exhaustive-deps, index keys, video-smoke seeded-shuffle assertion)
  including a real TDZ bug `const point = snappedPoint(point)` in
  IllustratorPanel add/delete/anchor-point tools, and 7 knip dead
  exports. Format, lint (error level), contrast, theme-drift and
  knip (60 baseline, 0 fresh) all pass on the combined tree.
- 2026-12-27 styling §N hover preview: `general.pinnedHoverPreview`
  off/preview/jump-list/both + `general.pinnedHoverDelay`
  (theme-managed), shared pinned button PreviewCard (schematic
  thumbnail, state, badge, jump actions), `--pinned-hover-*` vars,
  Windows `both` / macOS `preview` as layout data; unit tests 10/10.
- 2026-12-27: UX phase 38 numeric-input adoption wave 5 (CAD
  sections, docs/plans/ux-phase38.md): every number-valued field in
  the CAD sidebar (CAM/CAM-advanced helpers, customisation
  preferences, electronics placement, materials/texture/decal,
  generative, simulation, sheet-metal stock, drawing calibration,
  history configuration parameters, documents autosave interval)
  renders the shared NumericInput — draft-until-commit, Esc undo,
  decimal comma, clamp/step-snap (mm step 0.01, scallop 0.001,
  integer fields step 1), localised invalid message; optional/
  string fields (power W, max-mass filter, face index, canvas
  calibration) annotated as awaiting an optional-value variant.
  Adoption pins extended; client-only.
- 2026-12-27 code quality: `src/server/pdf.ts` (372 → 20) split one
  function per file into `src/server/pdf/` (constants, magic check,
  workspace read, remote fetch, input schemas, annotation serialiser
  renamed `annotationToClient`, annotation + file procedures,
  range response, streaming handler); migration barrel keeps the
  public API and procedure names/order identical (6); unit tests 7/7.
- 2026-12-27: Repository parity slice 31 — i18n Security surfaces
  (`repository.security.*`, +185 keys, 715 total, parity-gated):
  Security tab section switcher, Dependabot/code-scanning/
  secret-scanning alerts with dismissal reasons, security policy +
  private vulnerability reporting, advisories (draft/edit/publish/
  CVE/close), dependency graph/review + Dependabot config, CodeQL
  default setup and delegated bypass requests, incl. toasts,
  placeholders, aria labels, empty states and interpolated counts;
  GitHub state/severity values localise via
  `securityStateLabel`/`securitySeverityLabel` with unknown values
  passing through raw. Smoke slice-31 wiring check added (57/57);
  unit github-i18n + i18n-parity 10/10. Remaining deep surfaces
  annotated in parity; box stays open. Parity 170/176, 6 open.
- 2026-12-27: VS Code slice 9 long tail 4 — terminal profiles +
  shell integration (contract `docs/plans/vscode-terminal-profiles.md`):
  general theme-managed `terminal.profiles` (text form
  `name=path [args...]`, panel-menu launcher, validated argv spawn),
  `terminal.defaultProfile` (precedence pick > default > shell >
  server), `terminal.shellIntegration` (OSC 633 prompt-hook injection
  for local bash/zsh/fish via generated init files, client OSC 633/7
  cwd + last-exit readout; VS Code profile ships it on). EN/CS/SK
  `terminalPanel.*`. Unit 9/9 + hooks verified against real bash/zsh.
  Parity 155 -> 158 checked / 493 open.
- 2026-12-27: styling min-target (§J, docs/plans/styling-min-target.md):
  `--min-target-size` (Density group, stock 24px) replaces the four
  hard-coded 24px floors (chrome element height, collapsed rail CSS +
  registry default, global button minimum); geometry probe gains
  `target-size` measurements (bar element heights + pinned button
  smaller dimension, fail below token − 0.5px) wired from the live var
  in the edit-mode overlay with readout in the probe section; VS Code
  ships 22px in both modes as data. STYLING-ENGINE 185/51 on this
  base; unit tests 5/5 new. Client-only.
- 2026-12-27: CAD parity slice 20 §1 versioning & branching
  (contract `docs/plans/cad-versioning.md`): hidden version snapshot
  rows, every create/save a version (hash-deduped, author stamped),
  preview/restore/annotate/milestone, feature+parameter compare with
  highlight set, copy-on-write branch, feature-level three-way merge
  with conflict report + ours/theirs resolutions, external-reference
  version pinning honoured in assembly recompute, out-of-date
  warning + update-all with diff summary, where-used; purge deletes
  version rows; `cad.versioning.*` 13 procedures auto-MCP, Versions
  sidebar section EN/CS/SK. Parity 370 → 381 checked / 338 open;
  unit tests 9/9, cad-smoke all ok.
- 2026-12-27: UX phase 39 numeric-input adoption wave 6 (optional
  variant + Document bars, docs/plans/ux-phase39.md):
  `OptionalNumericInput` joins `NumericInput` sharing one
  implementation — empty commits `null`, placeholder shows while
  unset, arrow-stepping from unset starts at min ?? 0. Document
  Picture width/height (0.1–100 cm) and Chart axis min/max/major
  unit render it; Chart error bars/gap/overlap/size/explosion and
  data-sheet cells render `NumericInput` with normaliser-matching
  bounds. Clearing a picture width/data cell no longer commits
  mid-edit. Adoption pins extended (22/22 with engine suite);
  client-only. Remaining: PCB/Image/Video/Music helpers, CAD
  optional fields.
- 2026-12-27: Repository parity slice 32 — i18n Insights/Packages/
  Releases surfaces (`repository.insights/packages/releases.*`,
  +125 keys, 840 total, parity-gated): Insights pulse/commit
  activity/code frequency/contributors/participation/punch card
  (day names localised, busiest-day name mapped back through
  PUNCH_CARD_DAYS)/traffic/popular content/referrers/fork network;
  Packages scope/type/search/summary/empty states, visibility
  badges, version state, delete/restore package + version with
  confirm; Releases list/detail badges, published/created, assets +
  downloads, tag comparison, create/edit dialog, explicit
  success/failure toast pairs replacing English-derived
  `${title} failed`. Server unavailable notes, package types,
  tags and user content stay untranslated. Smoke slice-32 wiring
  check added (58/58); unit github-i18n + i18n-parity 11/11.
  Remaining deep surfaces annotated in parity; box stays open.
  Parity 170/176, 6 open.
- Vector slice 19 (2026-12-27): §6 Path Operations
  (`docs/plans/vector-path-operations.md`) — Pathfinder options
  (precision/redundant/unpainted) in server procedure, ring
  sanitising boolean robustness, live compound shapes (Alt-click,
  change-op/expand/release, evaluated rings), Simplify
  (precision/angle/straight/auto/counts/ghost), Average H/V/both,
  Reverse + direction readout, Split into Grid, Make/Release path
  guides, Trim Marks, Expand Gradient bands/rings; new Path
  sidebar tab; 8 new `illustrator.*` procedures auto-MCP. Unit
  16/16 new, illustrator smoke all ok. 11 parity boxes flipped
  (334 checked / 380 open).
- 2026-12-27: code quality: `src/server/lsp/router.ts` (451 → 10)
  split one function per file into `src/server/lsp/router/` (inputs
  with deduplicated `rangeInput`, checked path, compact
  location/locations/symbols, position tool, code-action fetch,
  procedure groups in original order); migration barrel keeps the
  public API, procedure names/order identical (18), MCP projection
  unchanged. New helper unit tests 5/5. Behaviour identical.
- 2026-12-27: strict exact-optional slice 6: diagnostics-targeted
  widening across model/props types (incl. multiline/nested members),
  PartialUndefined patch inputs, omitUndefined at Octokit/three.js
  boundaries, ProfileDiffView ALL_FIELDS import fixed. Measured
  437 -> 395 diagnostics, zero TS2375/TS2379 remaining; baseline
  shrunk 437 -> 395. Unit tests omit-undefined/insert-tables/styles/
  geometry-probe/illustrator-lifecycle/image-workspace 57/57.
- 2026-12-27: Image parity slice 22 §37 scripting/plugin API surface: catalogue (`src/lib/image-scripting.ts`), expanded sandboxed object model + guides/artboards/alpha channels/metadata in document model, plugin manifest v2 permissions/apiVersion + lifecycle, crash-isolated runPlugin, fixture verification 12/12 (`src/server/image-scripting.ts`), panel Scripting & plugin API section, 4 new `image.*` auto-MCP (314 image tools); unit tests 9/9 new + smoke slice-22 checks.
- 2026-12-27: PCB slice 27 schematic symbols depth (§2 Symbols):
  multi-unit/body-style model (`SymbolPin.unit/bodyStyle/graphicStyle/
  hidden/alternates`, per-unit graphics, `PlacedSymbol.bodyStyle`,
  KiCad 9 `(convert N)` + `(body_style N)` parse, sub-symbol suffix
  regrouping on serialise), built-ins `Logic:74HC00` (4 NAND gates +
  De Morgan bodies + power unit), `power:PWR_FLAG`, net-tie, jumper,
  test point, mounting hole, logo (17 built-ins); engine
  `src/lib/kicad/schematic-symbols.ts` (chooser ranking/recents/
  favourites, place-next-unit, unit/gate swap, pin table with nets,
  change symbol + update from library merge modes, link status,
  properties validation/reorder/flags) and `kicad.schematicSymbols.*`
  auto-MCP (332 kicad tools); panel chooser with SVG preview and
  unit/body pickers, properties modal, pin table, edit-in-symbol-
  editor seeding (editor conversions preserve units/body styles),
  U1A canvas labels, annotate/ERC package-aware. Verified unit
  tests 12/12 (74 expectations) + `scripts/kicad-smoke.ts` slice-27
  checks; 17 parity boxes flipped (311 checked / 220 open).
- 2026-12-27: Repository parity slice 33 — i18n Codespaces/Copilot/
  connect-dialog surfaces (`repository.codespaces/copilot/
  connectDialog.*`, +110 keys, 950 total, parity-gated): codespace
  list/create/machine picker/secrets, organisation Copilot
  plan/policies/seats, device-flow connect dialog (one-time code
  steps, hostname, connected/disconnected). State/plan/policy and
  secret-name validation labels localise in-component with raw
  pass-through; connectDialog named to avoid the `repository.connect`
  nav-label string. Smoke slice-33 wiring check added (59/59; slice
  25/26 checks updated from English literals to i18n keys); unit
  github-i18n + i18n-parity + codespaces/enterprise 24/24.
  Remaining deep surfaces annotated in parity; box stays open.
  Parity 170/176, 6 open.
- 2026-12-27 styling §T token colours: 22 new `--editor-*` syntax
  vars (chain defaults, stock unchanged), Monaco token rules cover
  the full VS Code key set incl. semantic type names, VS Code
  Dark/Light Modern hex as colour-layer data both modes; unit
  token-colour-style 5/5 + theme-stack green, theme-drift unchanged
  (3 known FAILs). STYLING-ENGINE 185 -> 186 done / 50 open.
- 2026-12-27: code quality: `src/server/repos.ts` (288 → 9) split
  one function per file into `src/server/repos/` (connection
  resolution, GitHub error mapping, repo summary, cloned-name set,
  inputs, owner/repo assertion, selection/discovery/clone procedure
  groups in original order); migration barrel keeps the public API,
  procedure names/order identical (6), MCP projection unchanged.
  New helper unit tests 4/4. Behaviour identical.
- 2026-12-27: VS Code slice 9 long tail 5 workbench chrome + tree
  settings (contract `docs/plans/vscode-workbench-chrome.md`):
  `window.menuBarVisibility` classic/compact/toggle(Alt)/hidden on
  the menubar element (compact = one hamburger menu with the same
  submenus, Window/Help unified as item lists), `window.commandCenter`
  and `workbench.statusBarVisible` master switches (edit mode still
  shows), `workbench.treeExpandMode` single/double click (twistie
  always toggles), `workbench.listHorizontalScrolling` Explorer
  horizontal scroll with untruncated names, `explorer.incrementalNaming`
  simple/smart/disabled create prefill (VS Code profile ships simple).
  All theme-managed, stock defaults reproduce Dockflow, pure
  resolvers in `src/lib/workbench-options/`, shell-layout settingsKeys
  declared. Parity 158 -> 164 checked / 487 open; unit tests 8/8 new.
  Client-only.
- Video slice 21 (2026-12-27): extensions, scripting & control
  (§25, `docs/plans/video-extensions-control.md`) — declarative
  validated extension manifests (sources, playlist parsers incl.
  built-in RSS/M3U/JSON, metadata fetchers, allowlisted filter
  presets via effects customChain), control catalogue, Media
  Session metadata/playback/position state, rebindable video.*
  commands + omnibar verbs, phone-remote pairing (code + QR +
  tokenised web UI, transport only). Unit 12/12, video-smoke all
  ok (148 checks). 6 parity boxes flipped (234 checked / 240 open);
  global hotkeys + full menu omnibar annotated partial.

- 2026-12-27: 3D parity slice 21 (§8 shading/materials core):
  material data-blocks + object slots + per-face slot indices in
  the scene document, full Principled BSDF input set, blend/shadow/
  culling/pass/displacement settings, fake user + purge +
  make-single-user, copy/link slots, assign/select faces by
  material, 14-preset library, preview SVG (sphere/cube/hair/
  cloth), per-slot MeshPhysicalMaterial viewport groups, glTF
  per-slot primitives + KHR transmission/ior/clearcoat/sheen/
  specular/iridescence; `blender.material*` auto-MCP (9 tools),
  Material properties sidebar. Unit tests 9/9
  (`tests/unit/blender-materials.test.ts`), blender-smoke all ok.
  Parity boxes stay unchecked per convention (715 open), §8
  annotated. Shader-node editor/textures/baking remain.
- 2026-12-27 3D slice 22 (§8 shader node graph core): material
  `nodeTree {nodes, links}`, 60+ node catalogue as data
  (`shader-nodes.ts`), validated graph operators, deterministic
  server-side evaluation (`shader-evaluate.ts`: procedural
  textures, closures, mix/add, volume/displacement) driving
  Principled inputs, viewport + glTF; `blender.shaderNode*` /
  `materialNode*` auto-MCP (5 tools), Shader nodes section in
  Material properties. Unit tests 14/14
  (`tests/unit/blender-shader-nodes.test.ts`). Parity boxes stay
  unchecked per convention (715 open), §8 annotated. Node groups,
  image data-blocks/texture paint and baking remain.
- 2026-12-27 3D slice 23 (§8 image data-blocks + texture paint):
  scene `images` data-blocks (generated blank/UV-grid/colour-grid,
  upload decode via sharp capped 512, packed RGBA base64, colour
  space/alpha/interpolation/extension, fake user/purge), material
  paint-slot stack (5 channels, 8 blend modes, opacity) with
  server UV paint strokes + channel composite, Image/Environment
  shader nodes sample real pixels, viewport UV map texture,
  glTF baseColorTexture PNG; `blender.image*`/`paint*` auto-MCP
  (9 tools), Images & texture paint section in Material
  properties. Unit tests 10/10 (`tests/unit/blender-images.test.ts`),
  blender-smoke all ok. Parity boxes stay unchecked per convention
  (715 open), §8 annotated. Baking + node groups remain.
- 2026-12-27 3D slice 24 (§8 baking): 14 bake types
  (combined/diffuse/glossy/transmission/emission/environment/
  shadow/AO/normal/roughness/metallic/UV/position/vector
  displacement) rasterised in UV space server-side from the
  evaluated shader graph + paint slots + scene lights; BVH
  shadow rays + hemisphere AO, gradient environment, pass
  toggles, margin dilation, clear/composite, UDIM tile,
  selected-to-active + cage, multires normal/displacement,
  deterministic; `blender.bakeCatalogue/bake/bakeAll` auto-MCP
  write image data-blocks (naming pattern), Baking section in
  Material properties. Unit tests 7/7
  (`tests/unit/blender-baking.test.ts`), blender-smoke all ok.
  Parity boxes stay unchecked per convention (715 open), §8
  annotated. Node groups + bake job queue remain.
- 2026-12-27: Repository parity slice 34 — i18n issue-relations/
  PR-readiness/PR-files surfaces (`repository.relations/readiness/
  prFiles.*`, +144 keys, 1094 total, parity-gated): parent/sub-issues
  + progress, issue type, linked PRs/branches, transfer,
  convert-to-discussion; merge badges, update branch,
  auto-merge/merge queue, required approvals/checks, CODEOWNERS,
  linked closing issues, check detail/annotations/re-run;
  split/unified diff, ignore whitespace, viewed progress, file
  filter/tree, expand/collapse/mark-viewed aria. Review-decision/
  merge-method/queue-state/check/annotation-level/file-status labels
  localise in-component with raw pass-through; server merge-guidance
  text stays untranslated. Smoke slice-34 wiring check added (60/60;
  slice 20 check updated from English literals to i18n keys); unit
  github-i18n + i18n-parity 13/13. Remaining deep surfaces annotated
  in parity; box stays open. Parity 170/176, 6 open.
- 2026-12-27: UX phase 42 numeric-input adoption wave 9 (contract
  `docs/plans/ux-phase42.md`): CAD optional/panel fields —
  Electronics component power + Generative max-mass filter render
  `OptionalNumericInput` (empty = unset/no filter, power bounds
  0–10000 W from the server schema), Materials face index +
  canvas calibration are number state rendering `NumericInput`,
  `CadPanel` feature scalar/tuple fields + extrude depth render
  the shared control (committed 0 depth still refused). No raw
  `type="number"` remains in CAD; sliders/selects unchanged.
  Client-only.
- 2026-12-27: code-quality split `src/server/sheet-xlsx.ts`
  (382 -> 8) one function per file into `src/server/sheet-xlsx/`
  (range parse/ref, ARGB conversion, Excel cell style/conversion,
  style application, both workbook converters; duplicated
  merge-range parser deduplicated onto `parseCellRange`);
  migration barrel keeps the public API, importers untouched.
  New helper unit tests 4/4, sheet smoke all ok. Behaviour
  identical.
- 2026-12-27: PCB parity slice 28 schematic wires/buses/labels:
  route modes orthogonal/45/free, endpoint snapping, auto T-join
  junctions, no-connect flags, bus model + entries + aliases with
  member-net connectivity, label kinds/shapes/text properties,
  naming precedence, per-net colours, wire drag/break/delete;
  `kicad.schematicWiring.*` auto-MCP (348 kicad tools), Wiring
  sidebar section, unit tests 10/10, kicad-smoke all ok.
  19 parity boxes flipped (330 checked / 201 open).
- 2026-12-27: VS Code slice 9 long tail 6 workbench behaviour
  settings (contract `docs/plans/vscode-workbench-behaviour.md`):
  `workbench.activityBarCompact` 0.75x activity-bar geometry
  (vertical + horizontal), `workbench.listKeyboardNavigation`
  Explorer type-ahead simple/highlight/filter (diacritics-folded,
  800 ms buffer, Escape clears), `workbench.secondarySideBarDefaultVisibility`
  (restored layout wins on load; changing it shows/hides via the
  edge-area toggle), `workbench.viewAlwaysShowHeaderActions`
  (html data attr + CSS over [data-view-header-actions] clusters),
  `chat.commandCenterEnabled` sparkle switch,
  `window.customTitleBarVisibility` auto/never/windowed (fullscreen
  tracked, edit mode still shows). All theme-managed, stock defaults
  reproduce Dockflow, pure resolvers in `src/lib/workbench-options/`,
  shell-layout settingsKeys declared. Parity 164 -> 170 checked /
  481 open; unit tests 7/7 new. Client-only.
- 2026-12-27: Image parity slice 23 — import workflows §38
  (`src/lib/image-import.ts` 15-source catalogue + drop/place/
  rasterise/profile/stack planners, `src/server/image-import.ts`
  place embedded/linked smart objects with `placed` provenance,
  Replace Contents, load-into-stack, ffmpeg video frames,
  SSRF-guarded URL import, clipboard profile policy, SVG/PDF
  rasterisation, EPS/scanner honest status; panel Import & place
  section; 9 new `image.*` auto-MCP, 323 image tools). Verified
  unit tests 10/10 new, verification probes 12/12, smoke slice-23
  checks. Compound parity boxes stay unchecked (602 open).

- 2026-12-27 styling §A colour formats: `parseCssColor` now resolves
  hsl/hsla (all hue units), named colours (148), percentage/`none`
  channels and recursive `color-mix()` in srgb/srgb-linear/hsl/oklab/
  oklch/lab/lch with spec percentage normalisation + alpha scaling;
  alpha always read from the value. New `isCssColor` validator is the
  single colour check for settings fields (var()/relative/system
  colours pass as browser-resolved). STYLING-ENGINE §A colour-format
  and alpha boxes flipped. Contract
  `docs/plans/styling-colour-formats.md`.
- 2026-12-27: Repository parity slice 35 i18n code/refs surfaces
  (`repository.code.*`, `repository.refs.*`, +138 keys, 1232 total):
  file view modes (preview/code/raw/blame/history), copy
  raw/permalink/raw-URL, symbols, GeoJSON/STL/CSV/binary previews,
  edit/rename/delete commit dialogs with localised commit-message
  seeds; branch create/rename/delete/compare, branch protection
  read + edit (label association fixed), commit list/detail/comments,
  revert/cherry-pick, tag create/delete, including toasts,
  prompts/confirms, placeholders, aria labels, empty states and
  interpolated counts. Compare-status/file-status labels localise
  in-component with raw pass-through; file contents, commit messages
  and branch/tag names stay untranslated. Smoke slice-35 wiring
  check added; unit github-i18n + i18n-parity green. Remaining deep
  surfaces annotated in parity; box stays open. Parity 170/176,
  6 open. Client-only.
- Music slice 29 (2026-12-27): metadata & artwork depth (plan
  `docs/plans/music-metadata-depth.md`) — `extended_metadata` +
  `file_metadata` jsonb on `music_tracks` (db:push on merge), pure
  engine `src/lib/music-metadata-depth/` (tag-name mapping
  ID3/Vorbis/MP4/APE, split artists, genre normalisation/tree,
  album grouping, sort names, filename patterns, conflicts,
  MusicBrainz auto-tag scoring, artwork candidate names), probe
  returns extended tags + attached-picture inventory, import
  extracts front/booklet artwork and folder/artist-image fallback
  (local + SSH host import) into content-addressed artwork store,
  `GET /api/music/artwork/:trackId[/artist]` session+ownership,
  procedures `trackMetadataDetail`/`refreshTrackFileMetadata`/
  `undoMetadataEdit`/`writeTrackTags` (copy-on-write ffmpeg remux,
  host+confirmation gated)/`setTrackArtwork` (URL/upload/Cover Art
  Archive/remove/embed)/`autoTagCandidates`/`applyAutoTag`/
  `genreTree`/`renameGenre`/`filenamePattern` auto-MCP with undo
  payloads, Metadata sidebar section + batch-editor extended
  fields + undo, compilation/Various Artists grouping, split-artist
  grouping, sort-name sorting, EN/CS/SK. Unit 11/11; smoke
  `scripts/music-metadata-depth-smoke.ts` all pass (real ffmpeg
  MP3 ID3v2.3/v2.4/FLAC/M4A/Ogg/Opus write/read-back, artwork
  embed/extract; WAV RIFF-INFO subset + APE container read
  annotated, fingerprint needs Chromaprint/AcoustID decision).
  24 parity boxes flipped (254 checked / 234 open).
- Video slice 22 (2026-12-27): disc navigation depth (§22 remainder,
  `docs/plans/video-disc-navigation.md`) — pure MPLS parser (PlayItems
  in authored order, multi-angle clips, SubPaths, chapter marks) and
  DVD IFO parsers (VMG region mask + TT_SRPT, VTS stream attributes,
  PTT chapters, PGC angle-block cells) in
  `src/lib/video-disc-navigation.ts`; inspect enriches folder/ISO
  discs (playlists playable, DVD titles from TT_SRPT with
  duration/chapters/angles/streams/region); extraction trims +
  concatenates playlist segments per angle and assembles DVD
  selected-angle cell sector ranges; new `discNavigation` procedure
  (auto-MCP); panel angle picker + chapter/stream/region readouts.
  Unit 9/9 new, video-smoke all ok incl. generated BDMV + DVD IFO
  fixtures. 1 parity box flipped (235 checked / 239 open); DVD menu
  program execution + physical-drive access annotated partial.
- 2026-12-27 styling §M: account control size vars (11 `--account-*`
  Shell vars: control height/gap, avatar size/radius/initials, name/
  detail font sizes, chevron, bar avatar size/radius/initials; stock
  defaults reproduce the former utility classes, collapsed-rail
  geometry still wins, activity avatar stays circular; macOS/ChatGPT
  circular avatar + VS Code tighter row as profile data both modes;
  contract `docs/plans/styling-account-control.md`). STYLING-ENGINE
  188 -> 189 done / 47 open. Unit tests 3/3 new + theme-stack green;
  theme-drift only the 3 known pre-existing FAILs. Client-only.
- Vector slice 20 (2026-12-27): §7 Appearance & Graphic Styles
  (`docs/plans/vector-appearance-styles.md`) — unified stack rows
  (`stackOrder`, opacity pinned bottom), drag/Alt-drag/keyboard
  reorder, object/group/layer targets painting over contained
  artwork in evaluation, stroke width-profile/brush pickers,
  effect-row re-edit, graphic-style link/redefine/options/libraries
  (built-in sets + JSON export/import), default appearance for new
  art; 7 new `illustrator.*` procedures auto-MCP. Unit 13/13 new,
  illustrator smoke all ok. 13 parity boxes flipped
  (347 checked / 367 open).
- 2026-12-27: Vector parity slice 21 (§8 Colour system depth,
  contract `docs/plans/vector-colour-system.md`, stacked on slice
  20): colour definition CMYK/RGB/HSB/Web-safe/Lab/Grayscale +
  gamut warning, spot Lab/CMYK alternates, tint swatches resolving
  live from parents, registration + None, swatch merge/duplicate/
  options, built-in libraries (nature/food/web/earth/skin/pastels/
  neons/metallics/CMYK book) + JSON export/import + persistent
  pins, harmony-linked colour groups, Colour Guide variations +
  limit-to-library, Recolor assign (preserve tints/spot-global)/
  reduce/convert/randomise, Edit Colours (balance/blends/converts/
  invert/saturate/overprint black). New Colour panel in the
  Swatches tab; 7 new `illustrator.*` procedures auto-MCP. Unit
  13/13 new, illustrator smoke all ok. 14 parity boxes flipped
  (361 checked / 353 open). Licensed Pantone/HKS/DIC/Toyo books,
  gradient stops/freeform/mesh, patterns, eyedropper and colour
  management remain annotated open.
- 2026-12-27: Document parity §4 Draw slice: drawing-canvas atom node
  + Draw bar (pointer canvas mouse/touch/stylus with per-pen pressure
  response, ballpoint/pencil/highlighter/brush/markup pens, persisted
  custom pen set, stroke/point/segment erasers, lasso + select modes,
  angle ruler with snapping, ink replay, format ink with
  glow/shadow/soft effects, Ink to Shape classification, shapes
  gallery, annotation ink-over-text mode, wrap/align/rotation);
  pure engines `src/lib/document/draw.ts` +
  `draw-recognition.ts` (server-side Ink to Math/Text template
  recognition, printed capitals/digits), `document.draw.*` auto-MCP
  (catalogue/drawing/recognize/inkMl), InkML round-trip, Typst marker
  + real ink-curve PDF fallback (compile-verified). 17 §4 boxes
  flipped (143 checked / 646 remain; docx-package InkML embedding
  remains). Unit tests 18/18 + i18n parity.
- 2026-12-27: Repository parity slice 36 i18n
  global-search/notifications/account surfaces
  (`repository.globalSearch.*`, `repository.inbox.*`,
  `repository.accountPage.*`, +185 keys, 1417 total): search
  types/sorts/syntax-help qualifier descriptions/saved
  searches/results paging; notification filters/grouping incl.
  localised date buckets, reason labels, save/done/unsubscribe,
  per-repo watch level; SSH/GPG keys, emails + primary-email
  privacy, blocked users, Sponsors, social accounts, tokens/
  sessions note, including toasts, placeholders, aria labels,
  empty states and interpolated counts. Search-type/qualifier/
  bucket/reason/watch-level/key-kind/visibility labels localise
  in-component with raw pass-through; saved-search names,
  notification subjects, key titles and user content stay
  untranslated. Smoke slice-36 wiring check added (62/62); unit
  github-i18n + i18n-parity green. Remaining deep surfaces
  (settings/admin, projects, orgs) annotated in parity; box stays
  open. Parity 170/176, 6 open. Client-only.
- 2026-12-27: Image parity slice 24 — error, empty & edge states §39
  (`src/lib/image-edge-states.ts` 23-case catalogue + PSD header/
  truncation diagnosis, health findings, guards, history/resource/
  conflict decision engines; `src/server/image-edge-states.ts`
  recover-open salvage ladder, health decoding from real pixels,
  conflict plan over real documents; panel Error, empty & edge
  states section; 6 new `image.*` auto-MCP, 329 image tools).
  Verified unit tests 9/9 new, verification probes 23/23, smoke
  slice-24 checks. Compound parity boxes stay unchecked (602 open).
- 2026-12-27: Repository parity slice 37 i18n Projects surfaces
  (`repository.projectsPage.*`, +132 keys, 1549 total): project list
  scopes/search/state/create with hints, board/table/roadmap detail
  with view-filter aria, group-by/filter/include-archived, add
  draft/issue/PR, field rename/type/options, settings/linked
  repositories/workflows read-only note/status updates and item
  cards, including toasts, placeholders, aria labels, empty states
  and interpolated counts. Item-kind/field-type/status/column labels
  localise in-component with raw pass-through; project/field/option/
  view names and item titles stay untranslated. Native `title=` on
  project view buttons replaced with aria-label. Smoke slice-37
  wiring check added; unit github-i18n + i18n-parity green.
  Remaining deep surfaces (settings/admin, orgs) annotated in
  parity; box stays open. Parity 170/176, 6 open. Client-only.
- 2026-12-27 integration verify 4: merged `agent/integration-verify-3`
  (verify 1+2+3) onto current main and ran `verify.ts --quick`:
  66 pass / 8 fail / 1 warn / 3 skip. Fixed the fresh failures —
  format (theme registry, image server), lint errors (symbol-editor
  flatMap default, simplify-ghost key, sandbox `escape` shadow, unused
  imports, organise-imports in 8 files, duplicate whats-new key),
  knip dead exports (path-operations; illustrator workspace engine
  covered by new unit tests instead of deletion), image smoke stale
  scripting import + raw-develop layer assertion (create now yields
  Background + Layer 1), heavy property test given a 30s timeout
  (3.5s alone vs 5s default under load), duplicate
  `DEFAULT_PAGE_SETUP` import on main. Remaining: typecheck OOM
  (exit 137) under parallel load, quality ratchets over baseline
  (pre-existing, baselines untouched), coverage failing only via the
  unit timeout. Tier-3 gate/baseline edits from verify 1-3 still
  flagged for Patrik review on merge.
- 2026-12-27: Music slice 30 library health: pure
  `src/lib/music-library-health.ts` (ISRC + folded metadata duplicate
  groups with scored keep-best, missing/corrupt classification,
  relink ranking, per-source usage/quota, versioned backup format +
  merge-restore plan), server `src/server/music-library-health.ts`
  (`libraryHealth`/`resolveDuplicates`/`relinkTrack`/
  `removeQuarantined`/`backupLibrary`/`restoreLibrary`, auto-MCP,
  destructive ones confirmation-gated), Library health sidebar
  section (customisable `health` section), EN/CS/SK. Unit 9/9,
  `scripts/music-library-health-smoke.ts` all pass. 5 parity boxes
  flipped (259 checked / 229 open).
- 2026-12-27 PCB slice 29 schematic hierarchy: sheet instances/pins +
  embedded subsheet documents in the schematic model with `(sheet …)`
  round-trip, hierarchy engine (tree/search, sheet + pin operations,
  create-from-selection, import, pin↔label rename propagation + sync,
  project-wide nets, intersheet references, reused-subsheet
  per-instance annotation, cross-sheet net highlight),
  `kicad.schematicHierarchy.*` auto-MCP (365 kicad tools), Hierarchy
  sidebar section + canvas sheet boxes + enter/leave navigation,
  unit tests 8/8, kicad-smoke all ok. 13 parity boxes flipped
  (343 checked / 188 open).
- 2026-12-27 PCB slice 30 annotation/ERC editor depth: stored
  `ercSettings` (severities/exclusions/pin-conflict matrix/grid) on
  the root sheet with `.kicad_sch` round-trip, hierarchy annotation
  (scope/order/first-free/by-sheet numbering, preview, multi-unit one
  reference), manual reference rename with duplicate detection,
  project ERC (duplicate sheet name, dangling global label, sheet-pin
  mismatch, missing unit, locations for click-to-locate),
  `kicad.schematicChecks.*` auto-MCP (370 kicad tools), Annotation &
  ERC sidebar section with live debounced server ERC, unit tests
  9/9, kicad-smoke all ok. 11 parity boxes flipped
  (354 checked / 177 open).
- 2026-12-27: UX phase 46 form-error adoption wave 4 (docs/plans/ux-phase46.md): Keychain OTP paste-URI, Document create-style and Document new comment gain visible labels, required markers, inline + summary errors and focus-to-first-error; submit no longer silently disabled/no-op. New EN/CS/SK keys `keychain.otp.invalidUri`, `document.createStyleNoSelection`. Unit tests form-adoption/form-errors/i18n-parity 16/16.
- 2026-12-27: Vector parity slice 22 gradients depth (§8 complete):
  stop add/remove/drag + midpoint diamonds, annotator vector/focal,
  Gradient tool (G), freeform points/lines + spread, gradient mesh
  (rows/cols/appearance/highlight, Mesh tool (U), expand/release),
  stroke within/along/across, deterministic dither, global/spot
  stops + tint; pure `src/lib/illustrator/gradients.ts`, sampling in
  `paintColorAt` (WebGPU/canvas/SVG agree, SVG exact round-trip via
  `data-dockflow-gradient`), Gradient editor panel, 5 new
  `illustrator.*` auto-MCP procedures. Verified unit tests 12/12 new
  (38/38 combined), illustrator smoke all ok incl. slice-22 checks.
  Parity 361 → 372/714 checked.
- 2026-12-27 styling §X theme import: Windows `.theme` INI (classic
  colours + ColorizationColor accent), Windows Terminal schemes and
  iTerm2 `.itermcolors` plists import beside VS Code themes as
  colour-only profiles (`src/lib/theme-import/`, recognised by content
  in `profileFromFiles`; single-file import no longer routed through
  unzip). STYLING-ENGINE 189 → 190 done / 46 open. Unit tests 5/5.
- UX phase 8 (2026-12-27): window identity — document title
  `[● ]panel — workspace — Dockflow` from active panel/workspace/dirty
  state, theme-coloured SVG favicon with dirty dot, `beforeunload`
  confirmation while editor files are unsaved. Pure logic in
  `src/lib/window-title/`, contract `docs/plans/ux-phase8.md`,
  unit tests 4/4.
- 2026-12-27 styling §U chat slice: `chat.messageAlignment` enum
  (bubble/full-width/bubbles, theme-managed) + 10 Chat theme vars
  (message spacing, composer button size/gap, code-block radius/
  padding/header, assistant bubble) consumed via data-chat-* hooks;
  defaults reproduce stock. STYLING-ENGINE 166 done / 70 open.
- 2026-12-27 styling §C/§M/§V: spacing scale (`--space-xs…2xl` derived from `--shell-spacing`), list/tree row + indent/guide vars, form gap vars, panel interior padding/section-gap vars (20 vars, Spacing group), consumed centrally by data-slot in index.css + `data-panel-state`; defaults reproduce stock. 5 boxes flipped.
- Styling §N dock/rail: magnification falloff + auto-hide reveal/hide delay + rail overflow (scroll/shrink) settings (theme-managed, shell-layout inspector keys); separate `--dock-badge-*` vars and `--activitybar-badge-offset-*` position vars, defaults chaining to the shared badge so stock is unchanged. Pure logic in `src/lib/dock-rail/`.

- 2026-12-27 styling §H motion: per-layer transient motion tokens
  (`appearance.menuMotion/dialogMotion/toastMotion`, theme-managed),
  dock attention bounce/pulse (`general.pinnedDockAttention`, macOS
  profile bounce), editor cursor style/blinking settings; Motion vars
  `--motion-enter-scale/-offset`, `--motion-duration-attention`,
  `--dock-attention-height`. STYLING-ENGINE §H 3 boxes flipped.
- 2026-12-27: UX phase 15 progressive disclosure (§1 P1): shared
  `SurfaceIntro` (purpose + safety note + Help tour link +
  dismiss-forever per surface, localStorage) on shell-layout edit,
  theme stack editor and context-menu editor; pure seen-state logic
  in `src/lib/surface-intro/`, unit tests 5/5, EN/CS/SK copy,
  what's-new entry, §1 box flipped. Headless screenshot pending.
- 2026-12-27: Repository parity slice 38 i18n settings/admin surfaces
  (`repository.settingsPage.*`, +223 keys, 1772 total): general
  settings with feature/merge toggles, collaborators/invitations/
  teams, rulesets, webhooks with deliveries, Actions permissions,
  secrets/variables at repo/environment/org scope, environments,
  deploy keys, Pages, moderation and danger zone (archive/transfer/
  typed-confirm delete), including toasts, placeholders, aria labels,
  empty states and interpolated counts. Permission, visibility,
  enforcement and ruleset-rule labels localise in-component with raw
  pass-through; names, URLs and secret names stay untranslated.
  Dead Dialog/Textarea imports removed from settings.tsx. Smoke
  slice-38 wiring check added (64/64); unit github-i18n +
  i18n-parity green. Remaining deep surface (orgs) annotated in
  parity; box stays open. Parity 170/176, 6 open. Client-only.
- 2026-12-27: Styling §A/§K/§X contrast checker: declared pairs +
  WCAG engine extracted to `src/lib/contrast/` (resolve var()/color-mix
  chains over `parseCssColor`, alpha-composited ratios, worst-first
  results); `scripts/contrast-audit.ts` refactored onto it with
  byte-identical output; theme editor shows a below-AA summary
  (click-to-search) + per-row contrast badges, measured on effective
  editor values per mode. Unit tests 9/9 (`tests/unit/contrast.test.ts`).
  STYLING-ENGINE 173→176 done / 60 open.
- 2026-12-27: Code quality: `src/server/acp.ts` (926 → 36) split
  one-function-per-file into `src/server/acp/` (presets/constants/types/
  state, client-app builder, local/remote terminals, session lifecycle,
  SSE, router), migration barrel kept. Mock-agent flow verified.
- 2026-12-27: UX phase 16 settings synonym search
  (`docs/plans/ux-phase16.md`): curated concept synonyms per setting
  key/section (EN + CS/SK headline terms) with a diacritics-insensitive
  multi-token matcher + ranking in `src/lib/settings-search/`, wired
  into the Settings panel filter, omnibar suggestions/submit and the
  command-palette settings haystack; "dark"/"taskbar"/"tmavý" find
  their setting. Unit tests 8/8 against the shipped schema; §2 P1
  settings-discoverability box flipped.
- 2026-12-27: Styling §J density per surface class
  (`appearance.densityChrome/Lists/Forms/Chat`, inherit = global,
  theme-managed; CSS surface blocks rewrite only that class's var
  subset, chrome via new `--chrome-control-height` so forms density
  cannot shrink the bars) + touch mode (`appearance.touchMode`: 44px
  `--min-target-size` consumed by buttons/chrome/rail floors,
  `--touch-spacing-multiplier` on the one shell gap); pure resolver
  `src/lib/density/`, unit-tested. STYLING-ENGINE 173→175 done.
- 2026-12-27: UX phase 17 first-use coach marks
  (docs/plans/ux-phase17.md): one-at-a-time marks for omnibar,
  global toolbar, pinned placement, context menus, anchored to
  shell-element ids (no profile special cases), dismiss-forever
  localStorage, reduced-motion honoured; pure
  `src/lib/coach-marks/` unit-tested 5/5, EN/CS/SK copy.
- 2026-12-27: Styling §M/§O/§R sidebar + toast parameters: sidebar
  material vars (`--sidebar-material-tint/-blur/-saturation`, chain to
  shell material, reduce-transparency collapses), tree vars
  (`--tree-row-height/-indent/-guide-color/-guide-width`, file-tree
  rows + per-level guides), account avatar vars
  (`--account-avatar-size/-radius`), preview-tab italic toggle
  (`editor.previewTabItalic`), toast position + duration settings
  (`appearance.toastPosition` six placements, top flips stack
  geometry; `appearance.toastDuration` 2-30s; macOS profile ships
  top-right). All theme-managed/general, defaults reproduce stock;
  pure resolvers in `src/lib/toast/`, unit-tested.
  STYLING-ENGINE 173->178 done.
- 2026-12-27: UX phase 18 what's-new deep links (plan
  `docs/plans/ux-phase18.md`): typed `target` per entry
  (panel/settings-field/help-section), `resolveWhatsNewTarget`
  validation, Open button in Help centre executing through
  `openPanel`/`requestSettingsField`, About version + updated
  date from latest entry; EN/CS/SK copy, unit tests 3/3 new
  (`tests/unit/whats-new.test.ts`, settings targets checked
  against `settings.json`). §16 box annotated partial
  (on-update prompt + screenshot remain).
- 2026-12-27: Code-quality god-file split: `SlidePanel.tsx` 1118 → 640
  (contributions + keybindings hooks, canvas, thumbnail, local-deck
  load/persist extracted to `src/components/slide/*`); behaviour
  identical, Biome clean apart from carried length/complexity warnings.
- 2026-12-27: Styling §A token foundations: theme-var rename
  aliases (`THEME_VAR_ALIASES` + `migrateThemeVars` on read of saved
  overrides and profile layers; current wins, alias dropped,
  `var(--old)` rewritten) with the three legacy window-control vars
  retired from registry/CSS/profiles; colour-format freedom in
  `parseCssColor` (hsl, 148 named colours, color-mix in
  srgb/srgb-linear/oklab/oklch). Unit tests 19/19 (aliases + colour),
  theme-stack 28/28, drift baseline shrunk (disc-size). STYLING-ENGINE
  173→175 done / 61 open on this branch.
- 2026-12-27: Code-quality DiagramVisualEditor split (1170 → 926):
  context-actions/toolbar-focus/Edit-View-status contributions extracted
  verbatim to `components/diagram/use-diagram-contributions.ts`;
  `absolutePosition`/`isTypingTarget` one function per file
  (absolute-position unit tests 3/3); missing type/marker/dash imports
  restored. Behaviour identical.
- 2026-12-27: Styling §V panel-generic vars: panel sidebar width pins
  (`--panel-sidebar-default-width`/`-min-width`/`-max-width`, stock 0 =
  per-panel prop, pinned wins over prop, persisted user width wins over
  both; pure resolver in `src/lib/panel-sidebar/`, unit-tested),
  empty-state geometry (`--empty-state-*` media size chaining to
  the existing icon-size var, radius, gap, padding, max-width in
  `ui/empty`), and shared
  inspector/form section vars (`--inspector-*` section padding/gap,
  header type/colour, label size, control radius) consumed by the
  shared `panelSection`/`panelHeading`/Num/Sel controls and TypePanel.
  18 vars registered in the theme editor (Panel group), defaults
  reproduce stock, no profile special cases. STYLING-ENGINE 173→176
  done / 60 open.
- 2026-12-27: Styling §A/§X structured theme-var editors + where-used
  (plan `docs/plans/styling-structured-editors.md`): pure
  `src/lib/theme-var-editor/` classify/parse/serialise (shadow layers,
  font stacks, keyword enums, easing, filter, OpenType features,
  length expressions; round-trip tested over every registry default),
  `ThemeVarStructuredEditor` with Raw escape in the theme editor,
  diacritics-folded var search matching editor kind, per-row
  where-used (generated consumption index
  `src/lib/theme-var-usage-data.ts` via `scripts/theme-var-usage.ts`
  + staleness unit test, plus registry chaining). STYLING-ENGINE
  179 done / 57 open.
- 2026-12-27: Image parity slice 25 print & prepress verification
  (§40, contract `docs/plans/image-prepress.md`): 11-case catalogue +
  pure planners (`src/lib/image-prepress.ts`), server engine
  (`src/server/image-prepress.ts`) with proof/separation/overprint
  previews, halftone plates, raster trap, PDF/X export (trim/bleed
  boxes, output intent, marks, spot-plate pages) and validation;
  panel Print & prepress section; 8 new `image.*` auto-MCP (337
  tools). Verified unit tests 12/12 new, probes 11/11, smoke
  slice-25 checks. Compound parity boxes stay unchecked (602 open).
- 2026-12-27 styling §Y verification gates: `scripts/parity-count.ts`
  discovers every `docs/parity/*.md` + STYLING-ENGINE + UX-IMPROVEMENTS
  (verify reports each + total, was sheet/slide/document only);
  ratchets gain shrink-only `shellHardcodedColours` (baseline 1) +
  `shellArbitraryPx` (69) over shell components and a broadened
  `profileIdentityBranches` (all comparison forms, baseline 0).
  ColourPicker checkerboard now derives from `--muted-foreground`.
  Unit tests 8/8 new. STYLING-ENGINE 180 done / 56 open.
- 2026-12-27: Styling §X dock/rail preview: Settings → Pinned panels
  gains a live miniature stage (`DockRailPreview`) rendering the
  pinned surface where the real one sits — floating dock (position/
  align/scaled offset/size, labels, running indicator, settings
  button, hover magnification gated by motion preference, auto-hide
  dashed hint), side/top/bottom activity bars (side, align, start
  button, labels), sidebar strip, hidden bare stage — from the same
  `general.pinnedDock*`/`general.activityBar*` snapshot and
  `--dock-*`/`--activitybar-*` theme vars as the shell, with a
  localised caption readout (EN/CS/SK `dockPreview.*`). Pure engine
  `src/lib/dock-preview/` (resolve + caption, clamps mirror the live
  dock), unit tests 11/11 + i18n parity. Contract
  `docs/plans/styling-dock-preview.md`; §X box flipped (178 done /
  58 open on this base).
- 2026-12-27 styling material backdrop (§D/§M): `--window-backdrop-tint/-strength/-image/-size/-position` layers on the app root (mica preset tints from `--dockflow-accent`, strength is a var; wallpaper image layer), `--sidebar-material-background/-blur/-saturation` on the sidebar region container (`data-shell-region-container`, stock transparent, reduce-transparency collapses); Windows profile ships mica, macOS vibrancy + sidebar material, as data. Plan `docs/plans/styling-material-backdrop.md`; unit tests `material-backdrop`.
- 2026-12-27 code quality: `src/server/files.ts` (688) split one
  function per file into `src/server/files/` (helpers + inspection/
  mutation/search procedure groups); barrel composes the router,
  procedure names/order identical (10), helper unit tests 7/7.
- 2026-12-27: Code-quality slice: `src/lib/keychain-vault.ts`
  (426 → 18) split one function per file into
  `src/lib/keychain-vault/` (vault state types, use-vault-store,
  use-keychain-search, imported-item + build-imported-item,
  Bitwarden parser, CSV parser/columns/import, import dispatch,
  csv-cell, to-plaintext-csv); original path is a migration barrel,
  importers untouched, behaviour identical (verbatim-body check;
  new barrel unit tests 7/7, keychain suites 20/20).
- 2026-12-27 styling §O preview-tab label vars: hard-coded italic
  class in DockviewTab replaced by `--tab-preview-font-style/-weight/
  -foreground/-opacity` (Tabs group, stock italic/inherit/inherit/1,
  index.css defaults + `[data-preview-tab] .dockflow-tab-label`
  consumption); VS Code profile ships italic in both modes as data.
  Contract `docs/plans/styling-preview-tab.md`; unit tests 3/3 new
  (`preview-tab-style`). STYLING-ENGINE 182\u2192183 done / 53 open.
  Also split a mangled numeric/vector what's-new entry pair.
- 2026-12-27: Styling §G concentric radius completion
  (`docs/plans/styling-concentric-radius.md`):
  `--dock-button-radius` defaults to dock radius minus dock
  padding and new `--omnibar-chip-radius` to pill radius minus
  shell spacing (both floored at 0, explicit values win, macOS
  dock pin unchanged as data); omnibar badge/submit consume the
  chip var. STYLING-ENGINE 183 done / 53 open. Unit 4/4 new;
  theme-drift only the 3 known pre-existing FAILs and 5 pinned
  entries now fixed.
- 2026-12-27 code quality: `src/server/chat.ts` (386) split one
  function per file into `src/server/chat/` (gateway, handler,
  conversation helpers, conversation/message procedure groups);
  barrel keeps public API + procedure names/order (8); helper unit
  tests 5/5, Biome clean, bun-build bundles the barrel.
- Styling §T breadcrumb vars (2026-12-27,
  `docs/plans/styling-breadcrumb.md`): 14 `--breadcrumb-*` theme vars
  (Editor group) parameterise `EditorBreadcrumbs` height/padding/gap/
  font/colours/separator/hover/item; stock defaults reproduce the
  slim bar, VS Code ships 22px/13px + breadcrumb colours + transparent
  hover as data in both modes. STYLING-ENGINE 183 done / 53 open.
- 2026-12-27: VS Code slice 9 settings long tail 2 (contract
  `docs/plans/vscode-settings-longtail-2.md`) — files.associations,
  explorer.fileNesting.enabled/patterns, git.autofetch/autofetchPeriod;
  all general theme-managed keys, VS Code profile data, pure engines
  unit-tested. Parity 155 -> 159 checked / 492 open.

- 2026-12-27 UX phase 37 (docs/plans/ux-phase37.md): numeric-input
  adoption wave 4 — the eleven copied private `NumberField`
  helpers in the 3D Model sidebar (Curve/Metaball/Text/Lattice/
  Modifier-Constraint/PointCloud/SceneObject/Surface/Volume/
  Paint/Sculpt, 121 fields) are one shared
  `src/components/blender/NumberField.tsx` rendering the shared
  `NumericInput`; clearing a field no longer commits 0 mid-edit,
  decimal commas parse, Esc undoes. Modifier-stack step-less
  fields keep their 0.1 stepping explicitly. Adoption pins
  extended (20/20 with the engine suite).
- 2026-12-27: VS Code slice 9 settings long tail 3
  (docs/plans/vscode-settings-longtail-3.md): files.encoding,
  files.hotExit, files.watcherExclude, git.blameEditorDecorationEnabled
  as general theme-managed keys; pure engines in workbench-options +
  git-blame, host-gated git.blame procedure (auto-MCP), VS Code
  profile ships onExit + watcher defaults as data. Unit 6/6 new,
  17/17 with long-tail/settings-defaults/i18n-parity; real
  git blame --porcelain parse verified. Parity 155 -> 159/492 on base.
- 2026-12-27: Document parity Insert > Text slice
  (`docs/plans/document-insert-text.md`): pure engine
  `src/lib/document/insert-text.ts` (text-object model + SVG renderer,
  text-box/WordArt galleries, linked-box flow with overflow report,
  Quick Parts/Building Blocks catalogue + organizer ops, document
  properties + fields, date/time formats + update-automatically token,
  signature line sign-by-typing, embedded-object types + convert,
  horizontal-line styles, drop-cap model); Tiptap `documentTextBox`
  atom node + transient `DocumentTextBar` (7 tabs, draw-to-size,
  formatting/linking, organizer with save-selection, WordArt
  transforms, drop cap paragraph attrs, signature, date/time,
  object create/from-file/edit/convert) wired into Insert submenu;
  drop-cap `::first-letter` rendering; server
  `document.insert.textCatalogue/textObject/buildingBlocks/dateTime`
  (auto-MCP); Typst marker + box fallback round-trip and drop-cap
  paragraph marker, unit-tested incl. real Typst compile of the
  fallback. EN/CS/SK strings. 14 parity boxes flipped
  (140 checked / 649 remain). Partials: embedded objects are text
  payloads (native OLE not executed), signature is typed name + date
  (no certificate crypto), linked flow is a capacity estimate,
  WordArt PDF fallback is boxed text.
- UX phase 40 (2026-12-27): numeric-input adoption wave 7
  (`docs/plans/ux-phase40.md`) — every remaining raw
  `type="number"` field in Music (automix, creation, offline cap,
  settings helper) and Video (cast seek, snapshot, subtitle style
  + cue timing, jumps, delays) renders shared `NumericInput`
  with old markup/handler/normaliser bounds and label association;
  clearing no longer commits fallbacks mid-edit, audio delay no
  longer commits NaN from an uncontrolled blur handler. Adoption
  pins extended; unit 26/26 with numeric engine + i18n parity.
  Remaining: PCB/Image helpers, CAD optional fields, 3D sidebar
  (phase 37 merge-pending).
- 2026-12-27: UX phase 41 numeric-input adoption wave 8 (PCB + Image, `docs/plans/ux-phase41.md`): every `type="number"` field in kicad sections (BoardSetup copper layers 1–32, Graphics origins, Placement helper + exact position step 0.25, Preferences helper, Routing tune target, SchematicSymbols position step 1.27, Zones helper) and image sections (Analysis sampler/scale/window, Collaboration pin 0–100, Options catalogue fields, Timeline delay unit ms/tween, TypeShape font/text/shape) renders shared `NumericInput` with `useId` ids + label association; clearing no longer commits 0/fallback 2, Esc/decimal-comma/stepping inherited. Adoption pins extended; unit tests 27/27 with numeric engine + i18n-parity. Client-only.
- 2026-12-27: Styling tree rows (§C/§M, plan
  `docs/plans/styling-tree-rows.md`): `--tree-row-height` (chains
  `--density-row-height`, compact 0.75x), font-size/radius/gap/
  padding-x + `--tree-guide-color/-width/-offset` vars (Shell group,
  registry + index.css), consumed by `[data-tree-row]` on Explorer
  file/folder rows; indent guides unified through `treeGuideStyle`
  (folder rows now paint guides too), indent stays the theme-managed
  `workbench.treeIndent` setting. VS Code ships 22px/13px square rows
  + `#585858`/`#a9a9a9` guide stroke both modes. Unit tests
  `tree-row-style` 4/4.
- 2026-12-27: Document parity §3 Symbols slice: symbol dialog (5
  fonts, 13 Unicode subsets / 1,533 glyphs, name/code search,
  recently used, AutoCorrect assignment into the replacements store),
  special-characters tab (35 entries with shortcuts), emoji picker
  (7 categories), equation gallery (12 presets) + Alt+= linear
  editor with Unicode preview/display toggle + ink-canvas template
  recognition; equation atom node, Typst math export with metadata
  round-trip (gallery compile-verified), server
  `document.insert.symbolCatalogue/symbols/equation/inkEquation`
  auto-MCP, EN/CS/SK. Unit 16/16 new. 5 parity boxes flipped
  (131 checked / 658 remain).
- 2026-12-27: UX phase 43 numeric adoption wave 10
  (docs/plans/ux-phase43.md): Document styles/header-footer/
  Wysiwyg/margins, Repository wait timer + required reviews,
  shell-layout edit fields, Search editor context lines, 3D
  Edit Mode/brush-texture/UV/Bake/Shader sections render the
  shared NumericInput/OptionalNumericInput; adoption pins
  extended, unit tests 16/16 with i18n parity.

- 2026-12-27: Desktop tiling + floating windows slice 1
  (docs/plans/desktop-tiling.md): pure engine
  src/lib/window-manager/ (layouts/snap/directional focus/workspace
  model, 13 unit tests), runtime in layout.ts (apply layout, focus/
  swap/resize/equalize, tile⇄float geometry memory, snap, PiP,
  always-on-top, minimize/restore, workspaces in layout blob),
  WindowOverview exposé + drag snap preview, window.*/workspace.*
  commands + keybindings, context-menu actions, settings
  (tilingLayout/windowGap/mainStackRatio/windowSnapEnabled,
  theme-managed), --window-snap-*/--window-overview-* vars
  registered, i18n EN/CS/SK. No new dependency (Dockview native).
- 2026-12-27 autonomy: visual regression (phase 2 item 8) —
  `scripts/visual-regression.ts` pixel-diffs the signed-out shell
  against reviewed baseline `tests/visual/shell-signed-out.png`
  (tolerance 8, ≤2% changed), in-script PNG codec, `--update
  --reviewed` only; unit tests 8/8 + autonomy-smoke checks.
- 2026-12-27: Code-quality slice: `src/server/keychain.ts`
  (313 -> 9) split one function per file into
  `src/server/keychain/` (input schemas, vault/item serialisers,
  vault lookup renamed `findOwnVault`, HIBP rate limit, and
  vault/item/HIBP procedure groups in original order composed by
  `keychain-router.ts`); original path is a migration barrel,
  importers untouched, procedure names/order identical (13).
  Behaviour identical (mechanical extraction, bodies verified
  verbatim apart from Biome reflow; new helper unit tests 4/4).

- 2026-12-27: CAD parity slice 21 collaboration (§1 complete):
  share by email (view/comment/edit/admin, pending accounts, enforced
  in cad.get/cad.save), expiring/password/public share links (hashed
  tokens/passwords, guest read-only summary), presence heartbeat with
  author-coloured remote selection, comments pinned to
  faces/edges/components with threaded replies, @mention
  notifications and markup strokes, activity feed, exclusive
  check-out lock, offline queue sync with stale-base conflict
  surfacing; state in hidden `__collab__:<id>` rows (no schema
  change), `cad.collaboration.*` auto-MCP (17 tools), panel
  Collaboration section, EN/CS/SK. Unit 9/9 new, cad-smoke all ok.
  12 parity boxes flipped (393 checked / 325 open).

- 2026-12-27: CAD parity slice 22 import (§1, stacked on slice 21):
  STEP/IGES via OCCT (IGES reader/writer + ShapeFix heal in kernel),
  DXF/SVG to layer sketches, STL/OBJ/PLY/3MF mesh bodies (groups,
  materials, colours, components/build transforms), unit detection
  ($INSUNITS/SVG width/3MF unit) + override, heal (weld/reorient/
  stitch tolerance), import as base feature/new body/new component/
  new design as editable `kind:import` timeline feature (mesh binary
  base64, STEP/IGES source bytes; document bound 4→16 MB), insert
  linked component from another design, ISO standard-part catalogue
  (4762/4017/4032/7089/2338, M3–M12) as editable features, honest
  decoder-status catalogue (SAT/Parasolid/Fusion/native/DWG/Rhino/
  SketchUp/TraceParts); `cad.import.*` auto-MCP (6 tools) +
  exportIges/importIges, panel Import section, EN/CS/SK. Unit 14/14
  new, cad-smoke all ok (IGES round-trip, mesh solid + join, screw).
  15 parity boxes flipped (408 checked / 312 open).
- 2026-12-27: UX phase 44 numeric-input adoption wave 11
  (`docs/plans/ux-phase44.md`): Vector Appearance `NumberField` +
  Type `Num` helpers, Image panel new-document width/height/
  resolution and resize width/height (number state seeded from the
  document; Resize image/canvas read state instead of
  `getElementById`), and the 3D panel transform grid render the
  shared `NumericInput`; clearing no longer commits 0/teleports
  the object. Client-only; adoption pins extended.
- 2026-12-27 code quality: `src/server/image-merge.ts` (426 → 16)
  split one function per file into `src/server/image-merge/`
  (align-shift, hdr-options, merge-hdr-layers, photomerge-layers,
  focus-stack-layers, stack-statistics-layers, import-raw-image);
  migration barrel keeps the public API, importers untouched.
  Behaviour identical; new unit tests 4/4.
- 2026-12-27: VS Code slice 9 long tail 7 workbench chrome
  settings batch 2 (contract
  `docs/plans/vscode-workbench-chrome-2.md`):
  `window.titleBarStyle` custom/native (native hides the custom
  title bar, edit mode still shows), `workbench.editorShowTabs`
  multiple/single/none (html data-show-tabs + CSS; single keeps
  active + pinned tabs, none collapses the strip),
  `workbench.editorActionsLocation` default/titleBar/hidden
  (titleBar suppresses the per-panel toolbar fallback, hidden also
  hides global toolbar actions), `workbench.productIconTheme`
  default/animated/static (overrides `appearance.uiIconPack`),
  `workbench.walkthroughsOpenOnInstall` (off skips onboarding
  picker + setup checklist). All theme-managed, stock defaults
  reproduce Dockflow, pure resolvers in
  `src/lib/workbench-options/`, shell-layout settingsKeys declared.
  Parity 170 -> 175 checked / 476 open; unit tests 7/7 new.
  Client-only.
- 2026-12-27: Blender parity slice 25 shader node groups (§8):
  `nodeGroups` data-blocks with typed interface (defaults/
  tooltips/panels/min-max), dynamic group-instance sockets,
  recursive flattening into the slice-22 evaluator (viewport/
  preview/glTF/baking unchanged), create-from-selection,
  ungroup/make-single-user/duplicate/delete-guard/purge/
  fake-user, interface edits rewriting instances, group tree
  operators, JSON append/link assets with dependencies,
  Node groups section in Material properties;
  `blender.nodeGroups/nodeGroupExport/nodeGroupOperator`
  auto-MCP. Also fixed latent undefined-`document` reference in
  `materialNodeTree`. Unit tests 8/8, blender-smoke all ok.
  Compound parity boxes stay unchecked (715 open), §8 annotated.
- 2026-12-27: UX phase 45 form-error adoption wave 3
  (`docs/plans/ux-phase45.md`): general `validateRequiredText` in
  `src/lib/form-errors/`; rename-conversation, branch-from-issue and
  create-PR dialogs adopt `FormErrorSummary`/`RequiredMark` with
  visible labels (PR title/body were placeholder-only), inline +
  summary errors, focus first error, submit disabled only while
  busy/pending; base-equals-head explained via `formPrBaseSame`
  EN/CS/SK. Unit tests form-adoption 9/9, i18n parity green.
  Client-only.
- 2026-12-27 styling §B zoom level: `appearance.uiScale` range
  widened 80–150% → 50–200% (resolver clamp in
  `src/lib/ui-scale/resolve-ui-scale.ts` + Settings slider bounds,
  pinned equal by unit test), command step ladder
  50/67/75/80/90/100/110/125/150/175/200, feature-tip copy EN/CS/SK
  updated; contract `docs/plans/styling-zoom-level.md`.
  STYLING-ENGINE 189 → 190 done / 46 open. Client-only.
- 2026-12-27: Code-quality split `src/server/github-threads.ts`
  (615 → 12) one function per file into
  `src/server/github-threads/` (input schemas, mappers, six
  procedure groups in original order, composer); migration barrel
  keeps the public API, procedure names/order identical (24),
  importers untouched. New helper unit tests 3/3, github smoke
  62/62. Server-only; API restart after merge.

- Video slice 23 (§26 interface & customisation): 8 new `video.*`
  interface keys (view mode, toolbar controls, playlist columns,
  docked sections, status readout, reduced motion, high contrast,
  colour-blind safe) in settings.json + generated defaults +
  preference catalogue; pure engine `src/lib/video-interface.ts`;
  `video.interfaceCatalogue/interfaceResolve` auto-MCP; Interface
  sidebar section with editors, panel consumes view mode/status/
  accessibility classes, docked sections hide sidebar sections;
  EN/CS/SK `video.interface.*`. Parity 235 -> 242 checked.
  Contract `docs/plans/video-interface-customisation.md`.

- Video slice 24 (§27 VLC hotkeys): 51-command catalogue as data
  (`src/lib/video-hotkeys.ts`) registered in the shared keybinding
  registry gated to the active Video panel (Space/S/F/Esc, short/
  medium/long arrow jumps with new medium jump tier, volume/mute,
  rate presets/fine steps, N/P/L/R, aspect/crop/fit/zoom/deinterlace/
  time-display cycles, subtitle/audio track cycling + G/H/J/K delays,
  E frame step, Ctrl+T go-to focus, Ctrl+B bookmark, Ctrl+L A-B loop,
  Shift+S snapshot, Shift+R record toggle via convert section,
  0-9 percent seek); hard-coded panel keydown handler deleted;
  registry dispatch now prefers panel-scoped bindings over ungated
  shell bindings; sidebar Hotkeys reference (search, live bindings,
  conflict readout, numpad/global status) EN/CS/SK;
  `video.hotkeyCatalogue/hotkeyConflicts` auto-MCP. Parity
  242 -> 254 checked. Contract `docs/plans/video-hotkeys.md`.
- 2026-12-27: strict-plus exactOptionalPropertyTypes slice 7:
  regrowth from post-slice-6 surfaces (585 diagnostics, 47
  exact-optional) widened to zero TS2375/2379; TS2304/TS2307
  missing-name cluster restored (incl. WS_CONTROL_PREFIX,
  pdf annotationToClient, SourceControl ChangeKind/STAGE_VERB);
  root-cause fixes: CAD toolbarPins z.partialRecord (exhaustive
  enum record rejected default customisation at runtime),
  toast.success/error added to gated wrapper, VectorDocument
  index signature, tRPC error helpers take {message}. Measured
  585 -> 347; baseline shrunk 395 -> 347. Unit tests 166/166
  targeted.

- 2026-12-27: VS Code slice 9 long tail 8 (panel alignment +
  preferred colour themes, contract
  `docs/plans/vscode-panel-preferred-themes.md`):
  `workbench.panelAlignment` justify/center/left/right theme-managed
  (applySettings stamps html data attrs, header actions tag the panel
  edge group, CSS insets bottom/top panel to 75% aligned; justify is
  stock), `workbench.preferredDarkColorTheme` /
  `workbench.preferredLightColorTheme` profile ids activated by
  auto-detect colour scheme via profileActivationPatch in App;
  preferred + auto-detect keys are PROFILE_META_KEYS outside profile
  buckets and stackPatch preserves them across switches. Pure
  resolvers in `src/lib/workbench-options/`, unit tests 5/5 new.
  Parity 170 -> 173 checked / 478 open.
- 2026-12-27: PCB parity slice 31 netlist/board synchronisation (docs/plans/kicad-board-sync.md): pure engine src/lib/kicad/board-sync.ts (plan/apply forward annotation with match-by reference/path, reassign + delete-extra options, locked extras kept, multi-unit dedupe, onBoard/power exclusion, pad-net recompile; back-annotation with collision refusal; cross-probe lookups; text report), footprint symbolPath `(path …)` parse/serialise round-trip, kicad.boardSync.* auto-MCP (374 kicad tools), Board sync sidebar section with live preview + cross-probing both ways, unit tests 8/8, kicad-smoke all ok. 7 parity boxes flipped (361 checked / 170 open).
- 2026-12-27: PCB parity slice 32 schematic graphics/page setup/plot (docs/plans/kicad-schematic-graphics.md): graphics model (text/text_box/polyline/rectangle/circle/arc/bezier/image/table) + pageSetup/title block in schematic.ts with KiCad node round-trip, engine src/lib/kicad/schematic-graphics.ts (ops, hyperlinks, frame geometry, plot SVG/PDF/DXF/HPGL/PS colour/BW/all-sheets/scale), kicad.schematicGraphics.* auto-MCP (379 kicad tools), Graphics & page setup sidebar section, unit tests 5/5, kicad-smoke all ok. 10 parity boxes flipped (371 checked / 160 open).
- 2026-12-27: Repository parity slice 39 i18n orgs
  (`repository.orgsPage.*`, +224 keys EN/CS/SK, 1996 `repository.*`
  total): org list/detail tabs, people/teams/outside/invitations,
  team dialog + team members/repositories, org settings (profile,
  member-privilege catalogue labels/descriptions, Actions
  permissions/allowed patterns/workflow defaults, org
  secrets/variables, audit log, SAML state composed client-side),
  toasts/placeholders/aria/empty states; role/permission/privacy/
  visibility/base-permission/creation-type labels localised, names
  and logins untranslated. Smoke slice-21 literals updated to i18n
  keys. Parity stays 170/176; i18n box stays open for residual
  repo-detail create-dialog chrome.

- 2026-12-27: Repository parity slice 40 i18n remaining chrome
  (`repository.homePage/socialPage/detailPage/filterBar.*`, +169
  keys EN/CS/SK, 2165 `repository.*` total): repo-home, profile/
  social, repo-detail lists + create dialogs + create-file/upload,
  thread filter bar, branch-from-issue, editor loading; toasts/
  placeholders/aria/empty states. Hardcoded-chrome audit leaves only
  proper nouns, closing the i18n parity box. Parity 171/176 (other
  5 open boxes have no GitHub API).
- 2026-12-27: TODO.md canonicalised per Patrik 21:46 — backlog+active
  reorganised into one structured todo (Active / Backlog by category
  with measured parity counts / Decisions / Infra / Done recently);
  rule added: every completion/merge/request/decision updates TODO.md
  same-change, todo answers read from it complete. Duplicate stacking-
  themes paragraph in AGENTS.md merged to make room.
- 2026-12-27: TODO.md format per Patrik 21:53 — sections lettered
  A–I, every item numbered within its section with a stable ID
  (A1, B3…); moving an item keeps its ID, IDs never reused, new items
  take the next unused number. AGENTS TODO rule updated to match.

- 2026-12-27: Autonomy nested per-area AGENTS.md (plan item 10
  remainder): `src/server`, `src/components`, `src/lib`,
  `src/panels`, `scripts`, `tests`, `profiles` — each ≤45 lines,
  root-pointer, local gotchas only, capped by
  `tests/unit/nested-agents.test.ts`; duplicate stacking-themes
  paragraph pruned from root AGENTS.md.
- 2026-12-27 styling §H/§N minimize effect
  (`docs/plans/styling-minimize-effect.md`):
  `appearance.windowMinimizeEffect` scale/genie/none (theme-managed,
  tiled + floating, restore in reverse, reduced motion wins) +
  `general.pinnedDockMinimizeIntoIcon` (animate into the pinned
  button on dock/taskbar/activity bar/pinned list, in-place
  fallback); Motion vars `--motion-duration-minimize`/
  `--window-minimize-scale`/`--window-minimize-genie-skew`; pure
  keyframe engine `src/lib/window-minimize/`; macOS genie, Windows
  scale, VS Code none as profile data. Also unfused three
  merge-artefact fields in `settings.json` (git autofetch period,
  files associations/encoding, chat send key/message alignment) and
  a missing comma in `profiles/macos/layout.json`.
  STYLING-ENGINE 236 → 238 done / 37 open. Client-only.
- 2026-12-27: TODO.md final format per Patrik 21:56 — sections
  numbered, entries lettered (1a, 2b… stable IDs, moves keep ID),
  emojis on section headers only, features+parity merged into one
  Active section, Decisions section. AGENTS TODO rule updated.
- 2026-12-27: Image slice 26 additional detail verification §41:
  20-case catalogue + pure engine (`src/lib/image-detail/` split by
  domain, barrel import), server report/proofs/`.act`/shape export
  over real pixels, panel Detail checks section, 9 new `image.*`
  auto-MCP (346 image tools), probes 20/20, unit tests 19/19.
  Compound parity boxes stay unchecked (602 open).
- 2026-12-27: UX phase 52 form-error adoption wave 10
  (`docs/plans/ux-phase52.md`): PCB add variant / add field column
  gain visible labels + required marks, blank and duplicate
  (case-insensitive) explained inline + summary + focus, Enter
  shares the submit path, no silent duplicate variant; 3D
  node-group JSON import blank/invalid JSON land on the field.
  Wiring pins in form-adoption tests (14/14; fused file split).

- 2026-12-27: CAD parity slice 23 export (§1, stacked on slice 22):
  unified `cad.export.*` (10 tools, auto-MCP) + Export sidebar
  section EN/CS/SK. Kernel XCAF STEP writer (AP203/AP214/AP242,
  assembly root, instance names, per-body colours; writer must exist
  before setting the schema static), IGES assembly compound, new
  `exportBodies` op (per-instance tessellation at deviation/angle +
  mass). Pure writers STL binary/ASCII (+max-edge subdivision),
  3MF basematerials, OBJ+MTL, glTF Y-up PBR, USDA, PLY, sketch DXF
  layers/$INSUNITS, BOM rows/CSV (XLSX via exceljs), parameters
  table, CAM tool list; selected-instance export (root selectable,
  phantom explicit-only), per-component batch ZIP, flat-pattern DXF
  + bend table, CAM setup sheet, simulation report + drawing PDF
  surfaced; honest writer-status catalogue (SAT/Parasolid/Fusion/
  DWG/3D-PDF). Unit 13/13 new, cad-smoke export checks (per-body
  mass, STL/BOM, STEP schemas/names/colours, selection, IGES).
  13 parity boxes flipped (420 checked / 298 open of 718).

- 2026-12-27: CAD parity slice 24 viewport (§2, stacked on slice 23):
  `design.viewport` state + pure engine (camera poses, ViewCube,
  named views/bookmarks, display styles, section plane + mesh
  section area, visibility, selection filters/sets/box-select,
  measure/inspect COM/bbox/draft/thickness/interference),
  `cad.viewport.*` procedures (8 tools, auto-MCP), Viewport sidebar
  section EN/CS/SK wired into the three.js viewport (ortho/persp,
  edges overlay, clipping, grid/origin/ground). SpaceMouse/lasso/
  marking-menu status-only. Unit 9/9 new, cad-smoke all ok.
  35 parity boxes flipped (455 checked / 263 open of 718).

- 2026-12-27: CAD parity slice 25 sketch geometry (§3, stacked on
  slice 24): pure engine (rectangle/circle/arc/ellipse/polygon/
  slot/spline/conic builders, mirror/circular+rectangular pattern/
  offset/trim/extend/break/fillet/chamfer/scale/move-copy,
  closed/open/nested profile + self-intersection/health analysis,
  snap candidates), `cad.sketch.*` procedures (5 tools, auto-MCP),
  Sketch sidebar section EN/CS/SK. Text/project/3D-sketch/
  tangent-constraints status-only; ellipse/spline/conic sampled at
  stated resolution. Unit 10/10 new.
  26 parity boxes flipped (481 checked / 237 open of 718).

- 2026-12-27: Remote tab slice 1 (docs/plans/remote-tailscale.md, ADR-0032): managed per-account userspace tailscaled (official static binaries, checksum-verified install), login URL/auth key (encrypted), status/peers/ping, serve HTTPS share link + QR, funnel opt-in, exit node, prefs, peer→SSH host; Remote panel merges Tailscale + SSH hosts; `remote.*` auto-MCP; unit + remote-smoke.

- 2026-12-27 remote slice 2: netcheck/whois parsers, Taildrop send/waiting/receive, supervised managed tailscaled (restart backoff, SOCKS5 egress), key-expiry warnings; panel diagnostics + Taildrop sections EN/CS/SK; tests 7/7, remote-smoke all ok.

- 2026-12-27 remote slice 3: subnet-route advertising (CIDR-validated,
  whole-set refusal), exit-node advertising, DNS status parser,
  serve mapping detail/add/remove, peer whois panel action; EN/CS/SK;
  unit 7/7 new, remote-smoke all ok.

- 2026-12-27 remote slice 4: account list/switch (`switch --list`
  parser), Tailnet Lock status parser (enabled/disabled/unknown,
  needs-signature), route-approval readout (`approvedRoutes`/
  `pendingRoutes` from self AllowedIPs), SSH-server toggle, serve
  mapping path input; EN/CS/SK +11 keys; unit 5/5 new,
  remote-smoke all ok.

- 2026-12-27 remote slice 5: daemon health warnings + cert domains in
  status, per-peer connection detail (direct CurAddr / DERP relay /
  idle / offline, last handshake, allowed IPs, sharee, traffic/tags/
  last-seen panel readout), `remote.tailscaleBugReport` support ID;
  EN/CS/SK +10 keys; unit 3/3 new, remote-smoke all ok.
- 2026-12-27 styling: per-region density override (§B) —
  `appearance.densitySidebar/Titlebar/Statusbar/Main` theme-managed
  selects stamp `html[data-density-region-*]`; scoped CSS bundle per
  region container after per-surface blocks, bar heights global;
  plan `docs/plans/styling-region-density.md`, unit tests
  `tests/unit/region-density.test.ts`.
- 2026-12-27: Blender parity slice 26 world + light shader nodes
  (§8): `worlds` data-blocks + `activeWorldId` (multiple worlds,
  fake user, mist), Background/World Output/Light Output/Light
  Falloff/IES catalogue nodes, ray-path samples (Light Path
  camera/shadow/diffuse split), node groups in world/light trees,
  viewport background/hemisphere + bake environment/indirect from
  the active world, baking samples node lights per distance,
  World & light shader sidebar section with tree editors;
  `blender.worlds/worldEvaluate/worldOperator/lightEvaluate/
  lightTreeOperator` auto-MCP. Unit tests 11/11, blender-smoke
  all ok. Compound parity boxes stay unchecked (715 open), §8
  annotated.
- 2026-12-27: Blender parity slice 27 geometry nodes core (§9,
  stacked on slice 26): `geometryNodeGroups` data-blocks +
  `geometryNodes` modifier (exposed interface inputs in the stack,
  viewport echo + glTF applied), 56-node catalogue, point/face/
  instance field evaluation with implicit conversion, seeded
  distribute-points/instance-on-points/realize, named attributes,
  viewer/warning, spreadsheet + warnings + per-node counts,
  Geometry Nodes sidebar section; `blender.geometryNodeGroups/
  geometryNodeEvaluate/geometryNodeOperator` auto-MCP. Also removed
  a stray duplicate `lattice` case in `defaultModifier`. Unit
  tests 11/11; blender-smoke geometry + MCP checks ok (slice-26
  world/light smoke check fails on the slice-26 base too,
  pre-existing). Compound parity boxes stay unchecked (715 open),
  §9 annotated.
- 2026-12-27: Blender parity slice 28 particles & hair core (§10,
  stacked on slice 27): `particleSystems` per-object data-blocks
  (emitter/hair, add/remove/duplicate/copy-to-selected), deterministic
  seeded emission (faces area-weighted/verts/volume, jittered/random/
  grid, density + length vertex groups), velocity normal/tangent/
  object/random, Newtonian/keyed/none physics (boids/fluid warn +
  Newtonian), mass/drag/damping/Brownian/subframes, render types,
  simple/interpolated children with clump/roughness/kink, hair
  length/segments/root-tip radius/close-tip + dynamics droop, groom
  brushes comb/length/puff/cut/smooth writing per-strand columns,
  bake alive-count cache + free bake, convert hair→curves and
  emitter→point-cloud (velocity/age/lifetime attributes), Particles
  & Hair sidebar section + viewport points/streaks/strands echo;
  `blender.particleSystems/particleEvaluate/particleOperator`
  auto-MCP. Unit tests 16/16; blender-smoke particle + MCP checks ok
  (202 ok; slice-26 world/light smoke check fails on the slice-27
  base too, pre-existing). Compound parity boxes stay unchecked
  (715 open), §10 annotated.
- 2026-12-27: Autonomy secret-scan gate (plan item 11):
  `scripts/secret-scan.ts` in verify (tracked files) +
  `--history` pre-push sweep over all reachable blobs and commit
  messages; redacted findings (rule/path/line/fingerprint),
  shrink-only `secret-scan-baseline.json` (1 entry: e2e
  test-account password). History sweep clean: 11,867 blobs,
  0 findings, ahead of the public DockFlow push.
- 2026-12-27: PCB parity slice 33 board setup + stackup
  (`docs/plans/kicad-board-setup.md`): appearance engine
  (`board-appearance.ts` — themes JSON import/export, opacity/solo/
  high-contrast display resolution, layer presets/favourites, grid
  presets, magnetic snap, stackup ops), 7 new `kicad.setup.*`
  procedures (386 kicad tools), Board setup panel editors (layer
  types/user names/technical toggles, stackup entries, finish/mask/
  silk, origins, grid/magnetic), editor solo/contrast/custom colours
  + magnetic cursor snap. Parity 383/148.

- 2026-12-27: PCB parity slice 34 design blocks + cleanup
  (`docs/plans/kicad-design-blocks.md`): engine
  (`schematic-design-blocks.ts` — origin-normalised capture with SVG
  preview + embedded defs, place with re-annotation + per-instance
  fields, library search/upsert/JSON, cleanup dry-run report, grid
  alignment report/snap), 5 new `kicad.designBlocks.*` procedures
  (391 kicad tools), Design blocks & cleanup panel section EN/CS/SK.
  Parity 388/143.

- 2026-12-27 code quality: deleted stale duplicate theme catalogue
  from `src/lib/theme.ts` (2959 → 166; `theme-registry.ts` is the
  single catalogue), registry deduped (identical Shape trio +
  legacy-alias window-control entries), theme-drift FAILs 11 → 4.
- 2026-12-27: TODO.md format (Patrik 22:01/22:02): Priority section
  moved above Active, section numbers removed, entries numbered with
  stable globally-unique numbers, emojis on section headers only;
  backlog order Styling, Repository, God-files, Autonomy,
  Strict-plus, then rest. Counts/slices refreshed from tonight's
  merges (parity 2,298/5,012 merged). AGENTS rule updated.

- 2026-12-27: Vector slice 23 stroke system (§9): dashAlign corners, strokePreviewBounds, outlineStrokeFull, illustrator.strokeProbe/outlineStrokeFull auto-MCP, renderer + Appearance panel; parity 372→377 checked / 337 open; unit tests 7/7.

- 2026-12-27: Vector slice 24 patterns (§8): tile types grid/brick/hex, Pattern Options editor, maker/libraries/expand/propagation, illustrator.pattern* auto-MCP; parity 377→384 checked / 330 open; unit tests 7/7.

- 2026-12-27: Vector slice 25 type depth (§10): area-in-path scanline layout, wrap exclusions, type-area cells, optimum-fit paragraph composer, hyphenation/justification/keep/tabs, Touch Type, selection ranges, spellcheck EN/CS/SK + user dictionary, font status/substitution, ss01–ss20, named instances, CJK vertical metrics, text variables, style redefine; illustrator.typeLayout/typeOp/typeCheck auto-MCP; parity 384→410 checked / 304 open; unit tests 10/10.

- 2026-12-27: Vector slice 26 transforms (§14): `transform-system.ts` dialog/each/fills-only/free-distort/hints/unit-expressions/spine/repeat-handles/puppet-depth, Transform panel, `illustrator.transform*` auto-MCP, puppet expansion+depth and envelope options honoured in evaluation, transform-effect reference point; 8 boxes flipped (418/296), unit tests 11/11.

- 2026-12-27: Vector slice 27 align depth (§13): align-system engine (selection/key-object/artboard, distribute centres/edges/fixed spacing, pixel grid, glyph bounds, locked anchors), TransformPanel Align section, illustrator.alignOp/alignCatalogue auto-MCP; parity 418→420 checked / 294 open; unit tests 5/5.
- 2026-12-27: Image parity slice 27 (§42 interactive surfaces &
  session verification, plan `docs/plans/image-interactive-surfaces.md`):
  14-case catalogue, pure `src/lib/image-interactive/` (variable/colour
  font rules, mixer-brush reservoir, sampling mask + adaptation,
  presence/follow, comment filters, EN/CS/SK announcements,
  keyboard-only task, focus order, autosave/export queues, restart
  recovery, progressive tiles), server `src/server/image-interactive.ts`
  (mixer stroke + sampling mask over real composite pixels), panel
  Interactive checks section, 5 new `image.*` auto-MCP (351 image
  tools), probes 14/14, unit 13/13 new. Compound boxes unchecked
  (616 open).

- 2026-12-27: Sheet parity slice 4 (docs/plans/sheet-rules-ui.md): Name Manager + conditional formatting + data validation panel UI wiring slice-3 model/server evaluation; A1 range + rule-edit helpers, EN/CS/SK sheet.rules.* (38 keys). Parity 19 -> 23 checked / 831 open.

- 2026-12-27: Sheet parity slice 5 (docs/plans/sheet-functions.md, stacked on slice 4): extended function library in src/server/sheet-functions.ts (math/statistical/text/date/lookup/financial/engineering/information/database breadth), shared catalogue src/lib/sheet-function-catalogue.ts, sheet.functionCatalogue auto-MCP, Insert Function sidebar section EN/CS/SK sheet.functions.*. Parity 23 -> 24 checked / 830 open (Insert Function flipped; category boxes annotated, distributions/securities/cube/spill/LAMBDA remain).

- 2026-12-27: Sheet slice 6 workbook file / Backstage core (stacked on
  slice 5): properties + custom properties (text/number/date/yes-no,
  server-validated) on the model with xlsx core/app-properties
  round-trip, Mark as Final enforced server-side, Inspect Document +
  remove-personal-info, accessibility + compatibility reports,
  Save As; pure `src/lib/sheet-workbook-file.ts`, `sheet.inspect/
  accessibility/compatibility/removePersonalInfo/setFinal/saveAs`
  auto-MCP, Workbook file sidebar section, EN/CS/SK. 7 parity boxes
  flipped (31 checked / 823 open). Custom properties stay in Dockflow
  (ExcelJS has no custom-properties writer).
- 2026-12-27: Sheet slice 7 (Find & Replace, Go To, Go To Special):
  pure `src/lib/sheet-find-replace.ts` (wildcards, case/entire-cell,
  values/formulas, rows/columns order, replace coercion, defined-name
  go-to, special kinds incl. precedents/dependents/differences),
  `sheet.find/replace/goTo/goToSpecial` auto-MCP, Find & replace
  sidebar section, EN/CS/SK `sheet.find.*`; unit 13/13, smoke slice-7
  checks; parity 31 -> 35 checked / 819 open. Stacked on slice 6.
- 2026-12-27: Sheet slice 8 (Sort & Filter, Data Tools core): pure
  `src/lib/sheet-sort-filter.ts` (Excel-order multi-level sort incl.
  colour/custom lists/case/headers/left-to-right, AutoFilter criteria
  + hidden rows + persisted state, Advanced Filter, Remove
  Duplicates, Text to Columns), model `autoFilter`/`customLists`,
  `sheet.sort/autoFilter/applyFilter/clearFilter/filterValues/
  advancedFilter/removeDuplicates/textToColumns` auto-MCP, Sort &
  filter sidebar section, EN/CS/SK `sheet.data.*`; unit 13/13, smoke
  slice-8 checks; parity 35 -> 45 checked / 809 open. Stacked on
  slice 7.
- 2026-12-27: Sheet slice 9 (Home Clipboard, Fill, AutoSum): pure
  `src/lib/sheet-clipboard.ts` (copy payload, Paste Special modes +
  operations + skip-blanks/transpose/link, relative-reference
  shifting, cut, format painter, fill four directions, linear/
  growth/date series, AutoSum smart range), `sheet.copy/paste/cut/
  fill/series/autoSum` auto-MCP, Clipboard & fill sidebar section,
  EN/CS/SK `sheet.clipboard.*`; unit 8/8, smoke slice-9 checks;
  parity 45 -> 58 checked / 796 open. Stacked on slice 8.
- 2026-12-27: Desktop tiling slice 2: per-workspace tiling-layout
  memory + overview workspace mini-maps (live rects active,
  serialised-layout extraction inactive), tiled-header drag
  swap/snap with previews, floating keyboard resize/move clamped
  on-screen, window rules (exact/glob match, floating/tiled/snap/
  always-on-top/workspace, applied on open, context-menu + commands).
  Pure engines `window-rules.ts`, `workspace-minimap.ts`,
  `resize-window-rect.ts`; unit tests 20/20 window-manager.
  Contract `docs/plans/desktop-tiling.md` slice 2. Client-only.

- 2026-12-27: Desktop tiling slice 3: window-rules editor UI
  (Settings → Window rules; CRUD + reorder + match tester +
  validation over the slice-2 rule data, EN/CS/SK). Pure helpers
  `validateWindowRule`/`normalizeWindowRule`/`replaceWindowRule`/
  `moveWindowRule`; unit tests 23/23 window-manager. Contract
  `docs/plans/desktop-tiling.md` slice 3. Client-only.

- 2026-12-27: Desktop tiling slice 4 (stacked on slice 3):
  workspace rename/reorder/adjacent-switch/move-and-follow + delete
  clearing rule workspace refs (`workspace-ops.ts`), floating
  cascade/centre/cycle (`floating-arrange.ts`), commands
  `workspace.next/previous/move-window-next/move-window-previous`,
  `window.cascade-floating/centre-floating/cycle-floating(-reverse)`,
  overview rename/reorder controls, EN/CS/SK. Unit 31/31.
- 2026-12-27 desktop tiling slice 5: sticky windows, show-desktop,
  duplicate workspace, floating grid arrange (`desktop-ops.ts`,
  commands mod+alt+s/d, overview sticky badge, EN/CS/SK); unit
  window-manager 5 new tests.
- 2026-12-27 desktop tiling slice 6: scratchpad/special workspace
  (`scratchpad.ts` engine + meta, send/toggle-cycle/remove commands
  mod+alt+shift+s / mod+alt+`, context menu, overview badge +
  click-to-show, EN/CS/SK); unit window-manager 4 new tests (40/40).
- 2026-12-27: Video parity slice 25 (§28 Privacy & Safety, parity
  262/212): network-metadata opt-in setting (default off) gating
  subtitle-provider fetch, stream-credential redaction engine +
  redacted recents, clearWatchHistory, parental rating cap + salted
  SHA-256 PIN per account, privacy catalogue/status procedures
  (auto-MCP), Privacy sidebar section EN/CS/SK, malformed-media
  smoke containment. Unit 8/8, video-smoke all ok.
- 2026-12-27: Video parity slice 26 (§29 Performance & Reliability,
  parity 267/207, stacked on slice 25): budget/p95 sample assessment,
  realtime-factor ladder fallback, memory caps + LRU eviction, fair
  per-account transcode queue + cancel, crash recovery plan,
  heap-slope session health, transcode CPU/Wh cost; performance
  procedures (auto-MCP), Performance sidebar section EN/CS/SK.
  Measured tailnet/8 h claims annotated partial. Unit 8/8.

- 2026-12-27: Video slice 27 hard limits §30 — 8-entry catalogue (DRM/EME, Dolby/DTS:X, BD-J/AACS, DVD CSS/region, hardware codecs, bitstream passthrough, codec patents, capture/disc) with web vs Tauri statements + workarounds, live client probe (EME + MediaCapabilities), Hard limits sidebar section EN/CS/SK, `video.hardLimitsCatalogue/Assess` auto-MCP; parity 275 checked / 199 open; unit 4/4 + smoke check.
- 2026-12-27: Video slice 28 server pipeline §31 — 15-entry catalogue, decision matrix, probe cache (hash+size+mtime) + conditional Range (ETag/304/If-Range/suffix/416) wired in server, segment-cache LRU quota, prioritised fair job queue, worker caps, HMAC signed expiring URLs, revisioned watch merge, context-bus payload, Server pipeline sidebar section EN/CS/SK, `video.pipeline*` auto-MCP; parity 289 checked / 185 open (bitmap burn-in partial, PGS OCR §32); unit 8/8 + smoke check.
- 2026-12-27: Vector slice 28 view system (§18): `view-system.ts`
  rulers/grid/guides/pixel/zoom-hand-rotation-navigator/info/
  perspective-define+presets+handles+in-plane, View panel tab,
  canvas rulers/grid/trim/outline overlay, Shift+P/Ctrl+Shift+I,
  illustrator.viewCatalogue/viewInfo/viewOp auto-MCP; parity
  420→431 checked / 283 open; unit tests 11/11.
- 2026-12-27: Repository parity slice 41 Enterprise deep-link
  routing: parse/route-url/pasted-text extraction take the connected
  hostname (GHES web + /api/v3 + /gist route in-app from markdown,
  paste, omnibar; canonical copy/browser, permalink, raw and clone
  URLs follow the host; other-host URLs never route in-app).
  Parity stays 171/176 (5 open boxes have no GitHub API).

- Repository slice 42: discussion labels/reactions/upvote/poll vote/close-reopen-delete (GraphQL, viewerCan-gated; poll creation has no API). Parity stays 171/176.
- Repository slice 43: PR review threads — GraphQL resolved/outdated state + resolve/unresolve, suggested-change insert/preview/apply-as-commit (moved-head refusal), Copilot reviewer request. Parity stays 171/176.
- Repository slice 44: Dependabot create fix PR — manifest bump engine (npm/composer/pip/cargo/go/gem), server re-fetch + branch + PR, panel button EN/CS/SK. Parity stays 171/176.
- 2026-12-27: PCB parity slice 35 custom design rules
  (`docs/plans/kicad-custom-rules.md`): `.kicad_dru` engine
  (`custom-rules.ts` — parser/serializer, condition language,
  14-constraint catalogue, resolution with provenance, board item
  descriptors), DRC enforcement in `runDrcFull`, 4 new
  `kicad.setup.customRules*` procedures (395 kicad tools), Board
  Setup editor + tester EN/CS/SK. Parity 394/137.

- 2026-12-27: PCB parity slice 36 design-rule settings
  (`docs/plans/kicad-design-rule-settings.md`): full constraint
  panel fields, net-class colour/visibility, teardrops
  (global/per-class/per-pad/per-via + board plan), tuning profiles
  (per-layer delay, per-net delay maths), via protection
  (front/back + per-class); 3 new `kicad.setup.designRules*`
  procedures (398 kicad tools), Board Setup section EN/CS/SK.
  Parity 400/131.
- 2026-12-27: Music slice 32 playback engine depth: pure
  `src/lib/music-playback-engine.ts` (peak-safe ReplayGain/LUFS gain,
  DSP spec, buffered seek model, per-output volume memory, resume
  map, context sleep timer, intro skip, bounded recovery),
  `music.playbackCatalogue/Resolve/Recovery` auto-MCP, panel graph
  EQ→tone→panner→compressor→gain execution, now-playing buffered
  bar + remaining, EN/CS/SK. 11 parity boxes flipped (270/218).
- 2026-12-27: Music slice 33 free & legal remote sources: source-plugin
  registry + Archive/Jamendo/Audius parsers (`music-remote-sources.ts`),
  `music.remoteSources/Search/Browse/Resolve/Download` auto-MCP
  (download licence-verified server-side, host-gated), Free sources
  view with unified local+remote search, source/licence badges,
  per-source toggles, link-outs, EN/CS/SK. Archive + Audius
  live-verified; Jamendo needs `JAMENDO_CLIENT_ID`. 11 boxes (281/207).
- 2026-12-27: Music slice 34 library residency: track-locations model
  (primary + stored extra copies, preferred, availability), scored
  playback resolver with skip reasons, residency badges + storage
  filters, client manifest diff, source-capability descriptors,
  quota usage (`music-residency.ts`), `music.residency*` /
  `trackLocations` / `resolvePlayback` / location mutations auto-MCP,
  Residency section, EN/CS/SK. 3 boxes flipped (284/204).
- 2026-12-27: Music slice 35 catalogue depth: Discogs parser +
  token-gated provider in merged catalogue search, MusicBrainz
  artist page + grouped discography, release/album page with
  tracklist, wishlist dedupe + owned/wanted matching, hit-action
  resolution (`music-catalogue-depth.ts`),
  `music.catalogueProviders/Artist/Album`, `wishlistCheck`,
  `catalogueActions` auto-MCP, Catalogue section, EN/CS/SK.
  4 boxes flipped (288/200).
- 2026-12-27: Music slice 36 browsing depth: album/artist/genre/
  composer pages, album-vs-track artist grouping, folder tree,
  filter chips, column chooser, alphabet jump, grid density,
  play-count sort (`music-browsing-depth.ts`),
  `music.browsingArtists/albumPage/artistPage/genrePage/
  composerPage/folderTree/browsingColumns` auto-MCP, Pages section,
  EN/CS/SK. 11 boxes flipped (299/189).
- 2026-12-27: Music slice 37 playlist depth: details model
  (description/cover/folder/pinned/visibility/trash/collaborators/
  history/activity, `details` jsonb, db:push on merge), playlist
  page + collage, folder tree, enhance, radio, multi-select
  remove/move, add-selection, sort undo (`music-playlist-depth.ts`),
  18 `music.playlist*`/`enhancePlaylist`/`collaborativePlaylists`
  auto-MCP procedures, Playlist pages section, EN/CS/SK.
  15 boxes flipped (314/174).
- 2026-12-27 autonomy: worktree/branch lifetime audit
  (`scripts/worktree-audit.ts`, plan item 14) — classifies all
  worktrees/branches vs main (active/stale/safe-remove/merged-dirty/
  orphan/prunable), `--apply-safe` removes only merged+clean,
  report-only default, not a verify gate. First run: 247 worktrees,
  174 safe-remove, 37 orphan-merged, 13 merged-dirty. Unit tests
  6/6, autonomy-smoke checks added. Also split a fused whats-new
  tail entry (Vector Align / Sheet) found en route.
- 2026-12-27: 3D parity slice 29 physics & simulation core
  (`docs/plans/blender-physics.md`): pure engine `physics.ts`
  (rigid-body world gravity/steps/iterations/split-impulse/time
  scale, active/passive bodies, 8 collision shapes as bounding
  proxies, friction/restitution/damping/groups/margin/sleep,
  13 force-field types with falloff/flow/noise/seed + effector
  weights, 8 constraint types iterative solver with limits/
  spring/motor/breakable, presets, deterministic bake cache +
  bake-to-keyframes), `blender.physicsWorld/physicsEvaluate/
  physicsOperator` auto-MCP, Physics & Simulation sidebar
  section. Unit tests 7/7; blender-smoke physics + MCP checks
  added (full smoke blocked by pre-existing CAD
  `componentMaterial` export breakage on base). Compound parity
  boxes stay unchecked (715 open), §11 annotated.
- 2026-12-27: 3D parity slice 30 rigging & armature core
  (`docs/plans/blender-armature.md`, stacked on slice 29): pure
  engine `armature.ts` (edit operators add/extrude/subdivide/
  duplicate/delete/dissolve/separate, bone properties incl.
  envelope/B-bone/inherit/connected/deform, collections
  solo/hide/colour, pose + library blend + paste flipped +
  apply-as-rest, auto-name L/R/flip/symmetrize, 12 bone
  constraint types modelled, automatic/envelope/empty skinning
  into vertex groups, weight tools normalize/clean/limit/
  quantize/mirror/fix-deform, FK evaluation + linear-blend
  deform + motion paths), `blender.armatures/armatureEvaluate/
  armatureOperator` auto-MCP, Rigging & Armature sidebar
  section. Unit tests 8/8; blender-smoke armature + MCP checks
  added (full smoke blocked by pre-existing CAD
  `componentMaterial` export breakage on base). Compound parity
  boxes stay unchecked (715 open), §12 annotated.
- 2026-12-27: 3D parity slice 31 animation core
  (`docs/plans/blender-animation.md`, stacked on slice 30): pure
  engine `animation.ts` (F-curve constant/linear/Bézier + easing
  equations, extrapolation, generator/built-in/cycles/noise/
  limits/stepped modifiers, keying sets + auto-key insert from
  object transforms, dope-sheet key ops move/scale/snap/clean/
  sample/decimate/duplicate, actions duplicate/stash/push-down,
  NLA blend modes/influence/extrapolation/repeat/scale/reverse
  + solo/mute/lock, drivers scripted (parsed expression, frame/pi
  + whitelisted math) /averaged/sum/min/max with distance +
  rotational-difference variables, markers + camera bind, shape
  keys value/mute/pin/mirror, bake action, time remapping),
  `blender.animation/animationEvaluate/animationOperator`
  auto-MCP, Animation sidebar section (timeline scrub/play).
  Unit tests 7/7; blender-smoke animation + MCP checks added
  (full smoke blocked by pre-existing CAD `componentMaterial`
  export breakage on base). Compound parity boxes stay
  unchecked (715 open), §13 annotated.
- 2026-12-27: Image slice 28 metadata & File Info verification
  (§43): 12-case catalogue, XMP/EXIF/IPTC codecs, JPEG APP1 + PNG
  iTXt/tEXt embed/extract/strip, export metadata policies,
  templates, edit log + hash-chained provenance manifest
  (`src/lib/image-metadata/`, `src/server/image-metadata.ts`),
  panel Metadata & File Info section, 6 new `image.*` auto-MCP
  (357 image tools), probes 12/12, unit tests 12/12. Compound
  boxes 0/628 by convention.

- 2026-12-27: Image slice 29 colour management & ICC verification
  (§44): 12-case catalogue, binary ICC v2 matrix profile
  builder/parser (sRGB/Adobe RGB/ProPhoto/Display P3), JPEG APP2 +
  PNG iCCP embed/extract/strip, assign vs convert through Bradford
  D50 PCS, mismatch policy + exceptions, intents, proof presets,
  colour-blindness simulation, gamut stats, Lab/ΔE
  (`src/lib/image-colour/`, `src/server/image-colour.ts`), panel
  Colour management & ICC section, 6 new `image.*` auto-MCP
  (363 image tools), probes 12/12, unit tests 7/7. Compound
  boxes 0/640 by convention. Stacked on slice 28.
- 2026-12-27: Sheet slice 10 Cells structural operations
  (`docs/plans/sheet-structure.md`): pure `src/lib/sheet-structure.ts`
  + `src/lib/sheet-reference-rewrite.ts` (Excel reference rewriting —
  insert expands straddled ranges, delete shrinks/#REF!, cross-sheet
  and whole-row/column refs, defined names, merges, CF/DV/AutoFilter,
  freeze), 17 `sheet.*` procedures in
  `src/server/sheet-structure-procedures.ts` (auto-MCP), Cells &
  sheets sidebar section EN/CS/SK, tab-colour xlsx round-trip.
  15 parity boxes flipped (73 checked / 781 open).
- 2026-12-27: Sheet slice 11 Home Font/Alignment/Number formatting
  (docs/plans/sheet-format.md): pure engine src/lib/sheet-format.ts
  (font/underline variants/baseline/colours, border presets + diagonals,
  alignment/indent/orientation/direction, merge modes, number-format
  catalogue + preview renderer, clear formats), sheet.format/mergeCells/
  unmergeCells/formatCatalogue/numberFormatPreview auto-MCP, Format
  sidebar section EN/CS/SK, xlsx style round-trip incl. borders and
  flat ht/vt/tb alignment (fixes nested-al shape Univer never read).
  39 parity boxes flipped (112 checked / 742 open).

- 2026-12-27 Document §6 Layout slice: PageSetup layout contract
  (orientation/custom paper/gutter/columns/line numbers/hyphenation/
  vertical align/header-footer distance), engine
  `src/lib/document/layout.ts`, Layout bar + Page Setup sub-tabs,
  column breaks, `document.layout.*` auto-MCP, EN/CS/SK. Parity
  160 checked / 631 open. Arrange remains.

- 2026-12-27 Document §6 Arrange slice: shared `ObjectArrange` engine
  (`src/lib/document/arrange.ts`) — position presets + more layout
  options, wrap modes/side/points/distance, z-order + Selection pane,
  align/distribute, group/ungroup/regroup, rotate/flip, numeric +
  relative size, anchor — as the `arrange` attribute on picture/shape/
  drawing/chart/SmartArt/table nodes, Arrange section in the Layout
  bar, floating Layout Options button, `document.arrange.*` auto-MCP,
  Typst float/place export + marker round-trip, EN/CS/SK. Parity
  173 checked / 616 open (grep). Stacked on `agent/document-layout`.

- 2026-12-27 Document §9 Review slice: shared review engine
  (`src/lib/document/review.ts`) — word-count stats, thesaurus,
  threaded comments, revisions + markup modes/filters + reviewing
  summary, word-diff compare/combine, proofing options/dictionaries,
  restrict-editing `canEdit`; comment/revision marks persist in the
  document JSON, Review bar (toolbar submenu, Ctrl+Alt+M,
  Ctrl+Shift+E, Shift+F7), tracked typing marks insertions,
  `document.review.*` auto-MCP, EN/CS/SK. Parity 189 checked /
  600 open (grep). Stacked on `agent/document-arrange`.

- 2026-12-27 Document §10 View slice: shared view engine
  (`src/lib/document/view.ts`) — modes (print/read/web/outline/draft/
  focus/immersive), page dark, rulers, gridlines+settings, navigation
  pane, outline ops, zoom-fit maths, immersive transforms, status
  stats, browse targets; View bar (toolbar View submenu), editor
  surface styling, Ctrl+wheel/pinch zoom, split read pane, status
  strip, `document.view.*` auto-MCP, EN/CS/SK. View settings persist
  in localStorage only. Parity 212 checked / 577 open (grep).
  Stacked on `agent/document-review`.

- 2026-12-27 Document §11 Fields slice: shared fields engine
  (`src/lib/document/fields.ts` + catalogue) — 84 field types with
  categories/switches/honest status, instruction parser (quoted args,
  nested fields), evaluator (dates, properties, counts, REF/PAGEREF/
  NOTEREF/STYLEREF, SEQ/LISTNUM/AUTONUM, IF/COMPARE/SET/ASK/FILLIN,
  FORMULA aggregates, merge fields/blocks, hidden TA/TC/XE/RD,
  status-only OLE/external/printer), format switches (`\#` numeric
  picture, `\@` date picture, `\*` caps/roman/alphabetic/ordinal/
  cardtext/mergeformat), doc-JSON collect/update-all respecting locks;
  inline field atom node, Fields bar (Insert → Field dialog, preview,
  shading, codes, lock/unlock/unlink, navigation), F9/Alt+F9/Ctrl+F9/
  F11/Ctrl+F11/Ctrl+Shift+F9 keys, `document.fields.*` auto-MCP,
  EN/CS/SK, unit tests 14/14. Parity 285 checked / 504 open (grep);
  content controls + legacy form protection remain open. Stacked on
  `agent/document-view`.

- 2026-12-27: Repository parity slice 46 review comment actions
  (`docs/plans/github-review-comment-actions.md`): inline PR review
  comment edit/delete on own comments (viewer-gated, edited marker)
  + 8-reaction bar add/remove (REST create/list/delete, never-reacted
  removal is a no-op), EN/CS/SK. Parity stays 171/5 (remaining boxes
  have no GitHub API).

- 2026-12-27: Repository parity slice 45 discussion comment actions
  (`docs/plans/github-discussion-comments.md`): comment/reply
  reactions + upvote toggles (subject-generic slice-42 procedures,
  DiscussionComment fragment), comment edit/delete procedures
  gated in UI on viewerCanUpdate/Delete, shared reaction bar,
  EN/CS/SK. Parity stays 171/5 (remaining boxes have no GitHub API).
- 2026-12-27: Image slice 30 selection & masking verification §45
  (docs/plans/image-selection-masking.md): pure engine
  src/lib/image-selection/ (12-case catalogue, selection algebra,
  feather/expand/contract/smooth, refine edge + decontaminate,
  colour/focus range, channel calculations, alpha channels,
  marching-ants contour, mask density + quick mask), server
  src/server/image-selection.ts (live selection report, refine over
  actual selection with preview, probes 12/12), 5 image.* auto-MCP
  (368 image tools), Selection & masking panel section; unit tests
  7/7 new. Compound boxes stay unchecked (0/652 by convention).

- 2026-12-27: Video slice 29 (§32): continue-watching home row (`video.homeRow/homeRemove`, progress/remaining/next-up) + storage prune policies (`video.storagePolicy`, age/budget, cache-only, dry-run default); pure `src/lib/video-home.ts`, sidebar section EN/CS/SK, unit 4/4. Parity 291 checked / 183 open.
- 2026-12-27: Video slice 30 (§33 Menus): 8-menu VLC tree as data
  (`src/lib/video-menus.ts`, 62 items with section/command/MCP),
  live-state evaluator with disabled reasons, Menus sidebar section
  EN/CS/SK, `video.menusCatalogue/menusEvaluate` auto-MCP; parity
  300 checked / 174 open; unit 4/4 + smoke check.
- 2026-12-27: Video slice 31 (§34 Effects & Filters): named
  catalogue (`src/lib/video-effects.ts`), chain editor (order,
  per-filter bypass, built-in/user presets, relative CPU cost),
  luma threshold in display effects, 2×8 channel remapping matrix
  audio stage, live adjustment CSS filter on player + split
  preview, Effects sidebar section EN/CS/SK,
  `video.effectsCatalogue/effectsChainEvaluate` auto-MCP; parity
  306 checked / 168 open; unit 7/7 + smoke check.
- 2026-12-27: Integration verify 6: verify --quick on main HEAD
  74 pass/18 fail. Fixed merge-fusion syntax errors (macOS profile
  JSON commas, missing `componentMaterial` CAD export crashing API/
  CAD/PCB/MCP smokes, fused test describes, fused VideoTransport
  NumericInput), duplicate settings keys, dead ShellLayout edit
  panel duplicate, index.css unclosed rules/duplicate custom
  properties, theme registry drift (baseline shrunk), ADR-0032
  index. Remaining known: ratchets over baseline, knip 34 dead
  exports, coverage floor warnings.
- 2026-12-27: Welcome "Pick a look" fix: `OnboardingProfilePicker`
  activated profiles without preloading lazy built-in layers, so the
  patch resolved an empty stack (active id flipped, look unchanged);
  now preloads the inheritance chain like Settings/palette/account
  menu and re-reads live state after the await. `profiles/macos/
  color.json` had two missing commas (dark+light) making its layer
  load reject; `ensureBuiltinProfile` no longer caches a rejected
  load forever. Regression test: every built-in activation patch
  carries a non-empty resolved base + theme vars.
- 2026-12-27: Sidebar account footer rows compacted (sm row size,
  muted icons, tighter menu gap, language value right-aligned)
  after Patrik screenshot feedback.
- 2026-12-27: Location selector selection icon moved right of the label by default (`general.locationSwitcherIconPosition` left|right, theme-managed, Settings → Layout); pure resolver `src/lib/location-switcher-icon-position.ts` + unit tests.
- 2026-12-27: strict-plus exactOptionalPropertyTypes slice 8
  (stacked on slice 7): 107+ files of root-cause type fixes —
  misplaced interface fields restored, bad Record/tuple widenings
  corrected, Octokit param names fixed, zod prefault defaults,
  video procedure kinds aligned with clients, PanelError title
  optional, two real runtime bugs fixed (ZonesSection layer names,
  illustrator anchor shadowing). Chunk-measured (full tsc OOM
  under load): server chunk 186 -> 0 diagnostics; baseline held
  at 347 pending a quiet-tree full measurement. Unit tests
  225/225 targeted.

- 2026-12-27: Vector slice 29 §23 preferences depth: 69-field catalogue engine (`src/lib/illustrator/preferences.ts`, strict normalize/clamp, diff/reset/export/import/search, derived nudge/constrain/greeking/black/units/quota), schema completed (anchor/handle style, smart-guide extras, hyphens, plug-ins folder), catalogue-driven Workspace Preferences panel, `preferencesCatalogue`/`preferencesOp` auto-MCP; unit 5/5, illustrator-smoke all ok; parity 431→442 checked / 272 open.

- 2026-12-27: Vector slice 30 §24 accessibility depth: keyboard nav stops (layer-panel Tab order, wrap, letter jump), accessibility tree (roles/names/decorative), EN/CS/SK announcements (selection position/tool/colour/transform/artboard/layer/severity/comment/anchor), alt-text audit, 5 contrast presets + guide-colour validation, keyboard anchor/handle editing, comment-pin list; `accessibilityCatalogue`/`accessibilityOp` auto-MCP; WorkspacePanel Accessibility section; unit 7/7, illustrator-smoke all ok; parity 442→449 checked / 265 open.
- 2026-12-27: Vector slice 31 §25 i18n EN/CS/SK: term catalogue, locale format/parse, smart quotes, spell/hyphenate, collation, QWERTZ display, language metadata, RTL detection (`src/lib/illustrator/i18n.ts`, `illustrator.i18nCatalogue/i18nOp` auto-MCP, WorkspacePanel Language section, vectorI18n keys); 9 parity boxes flipped (458 checked / 256 open).
- 2026-12-27: Autonomy hotspot rank (plan item 12):
  `scripts/hotspot-rank.ts` ranks tracked src/scripts TS by churn
  (commits + changed lines) × complexity (size + branch density) ×
  coverage gap (no unit-test import reference = 1, referenced =
  0.35); vendor/generated/test/smoke excluded, `--days/--limit/
  --json`. Picker for the 1-in-5 debt slots; first run:
  IllustratorPanel, `src/lib/layout.ts`, `src/server/sheet-calc.ts`.
  Unit tests 5/5, autonomy-smoke checks added.
- 2026-12-27 autonomy: flaky-test quarantine gate (`scripts/flaky-quarantine.ts` + `flaky-quarantine.json`, in verify) — skips only via owner/reason/expiry (≤30d) registry; unregistered/expired/stale fail, active count warns toward zero; registry starts empty (zero skips at adoption); unit tests 9/9, autonomy-smoke checks added. Tier-3 flag: new verify gate.

- 2026-12-27 autonomy: evidence bundle (`scripts/evidence-bundle.ts`, item 13) — deterministic per-branch review packet (tier/gate, areas, same-change checks, blockers with `--check`), unit tests 7/7, autonomy-smoke checks added.
- 2026-12-27: Vector slice 32 §26 formats depth: 22-format matrix with honest read/write status + decision gates (DWG/EMF/WMF/CGM/DCS/PICT/FXG status-only), magic-byte detection, SVG audit, 16-category round-trip structural diff + fidelity score, deterministic canonical serialisation + hash, import-report categorisation, clipboard + placed-file matrices (`src/lib/illustrator/format-fidelity.ts`, `illustrator.formatFidelityCatalogue/formatFidelityOp` auto-MCP, FilePanel Formats section, vectorFormats keys); unit 8/8, illustrator-smoke all ok; parity 458→463 checked / 251 open.
- 2026-12-27: Vector slice 33 §27 core engine: scene-graph audit (stable/duplicate ids, orphan layers, depth), evaluation order, spatial index + rect query, zoom-tolerant hit test, named undo coalescing + per-user undo, co-editing conflict model (last-writer/tombstones), viewport virtualisation, deterministic export hash, 16ms performance estimate, autosave plan (`src/lib/illustrator/core-engine.ts`, `illustrator.coreCatalogue/coreOp` auto-MCP, FilePanel Core engine section, vectorCore keys); unit 8/8, illustrator-smoke all ok; parity 463→468 checked / 246 open.
- 2026-12-27 autonomy: metrics (`scripts/autonomy-metrics.ts`, plan
  item 15) — merges/day, branches merged, revert/fix/conflict-repair
  rates + unmerged-branch backlog from git history, warning
  thresholds, `--days/--ref/--json/--strict`, report-only (not a
  verify gate). First run 2d: 356 merges, 0 reverts, fix 3.3%,
  conflict-repair 0.9%, 57 unmerged. Unit tests 5/5, smoke check.
- 2026-12-27: Autonomy merge-conflict forecast (plan item 16,
  `scripts/merge-forecast.ts`, no dependency): per unmerged agent
  branch, file overlap vs main since merge-base rated
  clean/low (hot union files only)/medium/high, pairwise
  branch-vs-branch code overlap, cleanest-first landing order;
  `--branch/--limit/--base/--json/--strict`. Report-only, not a
  verify gate. Unit tests 7/7, autonomy-smoke checks added; first
  live run flagged all four unmerged autonomy branches colliding
  on `scripts/autonomy-smoke.ts`.
## 2026-12-27 — docs renamed to notes

- `docs/` moved to `.agents/notes/` (Patrik 22:54); root `docs` is a
  symlink to `.agents/notes`, so existing `docs/…` references in code,
  plans and parity checklists keep resolving. Git pathspecs and the
  risk-tier ADR rule use the real `.agents/notes/…` path.

- 2026-12-27: Windows XP profile (`profiles/windows-xp/`, 7 data
  layers, lazy-loaded like other non-default profiles): Luna blue
  gradient taskbar/title bars, green labelled Start button (new
  general `--activitybar-start-*` theme vars + label, consumed by the
  shared start button), beige #ece9d8 surfaces, Tahoma/Lucida
  Console, red close + blue caption buttons, taskbar labels always,
  omnibar hidden, sound cues on at 35% (`general.soundEnabled/Volume`
  now theme-managed). No profile special-case components.
- 2026-12-27: CAD parity slice 26 sketch planes/roles/text/
  projection (§3, on merged slice 25): sketch hosts (origin
  XY/XZ/YZ, construction plane, planar top/bottom face,
  tangent-cylinder) + orientation resolved identically in the
  pure engine and OCCT kernel, lifecycle (create/rename/redefine/
  visibility/auto-hide, per-component grouping), entity roles
  (construction/centreline/reference excluded from profile
  faces/wires/health), sketch points, stroke-font text
  (straight/on-path/explode, bold/italic/align), project included
  3D geometry, mesh-section intersect, DXF/SVG import into the
  active sketch; `cad.sketch.*` gains frame/lifecycle/roles/text/
  project/intersect/importCurves (auto-MCP), Sketch sidebar
  section EN/CS/SK. Also restored the missing `componentMaterial`
  export that broke cad-smoke imports on main. Unit 6/6 new,
  cad-smoke all ok (345 checks).
  18 parity boxes flipped (499 checked / 219 open of 718).
- 2026-12-27: CAD parity slice 27 sketch dimensions/glyphs/
  inference (§3, stacked on slice 26): measure/format dimension
  constraints (precision/trailing zeros/units/driven parentheses),
  radius ⇄ diameter toggle, expression/parameter value entry,
  ordinate dimensions, placement/leader geometry, auto-dimension
  generation, constraint glyph catalogue/placement with hover
  highlight entities, constraint inference (coincident/h/v/
  parallel/perpendicular/equal/concentric/midpoint/tangent);
  `cad.sketch.dimensions/autoDimension/inferConstraints/glyphs`
  (auto-MCP), Sketch sidebar Dimensions block EN/CS/SK,
  `showDimensions` per sketch. Unit 8/8 new.
  8 parity boxes flipped (507 checked / 211 open of 718).
- 2026-12-27: CAD parity slice 28 hole + thread depth (§4, stacked
  on slice 27): thread catalogue ISO metric/UNC/UNF/BSP/NPT with
  pitch/class/handedness/callouts, hole fit clearance/tapped/
  threaded, depth distance/through-all/to-object, sketch-point +
  concentric placements, cosmetic vs modelled thread feature
  (helical triangular sweep, full/partial length + offset);
  `cad.holeThread.catalogue/resolve/holePlan` (auto-MCP), Hole &
  thread sidebar section EN/CS/SK, recompute stamps resolved
  centres/diameters for the kernel. Unit 8/8 new, cad-smoke
  analytic volumes. 7 parity boxes flipped (514 checked / 204 open
  of 718).
- 2026-12-27: CAD parity slice 29 fillet + chamfer dress-up depth
  (§4, stacked on slice 28): constant/variable (linear + stations)/
  chord/face/full-round fillets, corner setback taper, tangent-chain
  expansion, G1/G2 continuity; chamfer equal/two-distance/
  distance-angle + flip (two-distance kernel path now passes the
  reference face OCCT requires — legacy distance2 was broken);
  `cad.dressUp.catalogue/resolveFillet/resolveChamfer` (auto-MCP),
  Fillet & chamfer sidebar section EN/CS/SK, pure
  `src/lib/cad/dress-up.ts`. Unit 10/10 new, cad-smoke analytic
  volumes. 8 parity boxes flipped (522 checked / 196 open of 718).
- 2026-12-27: CAD parity slice 30 patterns & mirror depth
  (§4, stacked on slice 29): mirror origin/arbitrary point+normal/
  bbox-face planes + target type; rectangular direction vectors +
  extent/spacing, path pattern arc-length stations with tangent/
  fixed orientation, compute types optimised/identical/adjust,
  nested pattern composition; `cad.pattern.catalogue/resolveMirror/
  resolvePattern` (auto-MCP), Patterns & mirror sidebar section
  EN/CS/SK, pure `src/lib/cad/patterns.ts`. Unit 6/6 new, cad-smoke
  analytic volumes. 6 parity boxes flipped (528 checked / 190 open
  of 718).
- 2026-12-27: Canonical todo is now a table (#/Item/Section/Priority/Active/Branch/Related/Status, rows 1–100) at `.agents/TODO.md`, symlinked at root as `PLAN.md`; AGENTS rule updated same-change.
- 2026-12-27 dev branch model (Patrik 22:43): `dev` created from
  `main` as the integration branch, GitHub-protected (PR-merge only,
  no direct/force push, no deletion, admins included); worktrees
  branch off `dev` (`agent-slot`) and merge into `dev`
  (`merge-queue`); direct `dev`/`main` commits blocked
  (`worktree-guard`); `main` is release/promotion only via PR
  dev -> main. CI `Verify` not required yet (currently red).
- 2026-12-27 one shell sidebar: activity rail is a section of AppSidebar, secondary tab area swaps into the same slot at canonical appearance.sidebarPosition/Width (legacy secondary keys fallback only), one account control; plan docs/plans/one-shell-sidebar.md, resolver unit tests 6/6.

- 2026-12-27 workflow (Patrik 23:03): merge-queue completes the PR
  flow itself — local merged-tree gates, push branch, open + merge
  PR into `dev`, fast-forward local `dev` to GitHub. `main` + `dev`
  branch-protected PR-only, admins included; every commit pushed.
- 2026-12-27: Vector slice 34 §28 verification harness (469/245), unit 5/5 + smoke.

- 2026-12-27 shell compact polish: sidebar auto-collapse threshold sidebarWidth+780 (was +640) so narrow windows get the icon rail instead of clipped labels/cramped welcome; sidebar menu rows 28px/13px with explicit 16px account-stack icons; welcome/profile/checklist denser, shortcut watermark hidden on short windows; status bar overflow-hidden and sheds clock/health/active-panel/git segments at narrow widths.

- 2026-12-28: GitHub default branch is `dev` (was main) +
  delete-branch-on-merge enabled; `scripts/cleanup-branches.ts`
  (`bun run cleanup:branches`) automates parallel local+remote
  merged branch/worktree cleanup with ancestry/open-PR/dirty/age
  guards — run it, don't hand-delete.
- 2026-12-27: Release assets pipeline (`agent/release-assets`, plan `docs/plans/release-assets.md`): version = commit count (`v<count>` / bundle `0.0.<count>`), GitHub Actions matrix client (Tauri dmg/app, NSIS/msi, deb/rpm/AppImage) + server (Bun runtime + server.js + native sidecar closure; compiled-executable externals verified unresolvable) for macOS/Windows/Linux x64+arm64, SHA256SUMS, generated notes, provenance attestation, signing secrets passthrough (unsigned until configured). Server serves dist/ same-origin (`serve-web-client.ts`, HOST env). PLAN #113.

- 2026-12-28: Document Equations §16 (`agent/document-equations`, off dev,
  disjoint from §5/§7/§8/§12/§13/§14/§15 merge-pending stacks): pure
  `src/lib/document/equations.ts` (structures, 8 symbol galleries, Math
  AutoCorrect, professional/linear, options, SEQ numbering, user gallery,
  normal-text, OMML/MathML round-trip, LaTeX input, contexts, chem/physics
  presets), `document.equations.*` auto-MCP, Symbols-bar equation controls,
  EN/CS/SK. 14 parity boxes flipped (318 checked / 471 open on branch).

- 2026-12-27: PCB parity slice 37 placement depth
  (`docs/plans/kicad-placement-depth.md`): footprint properties/
  fields/DNP/exclude flags + attr round-trip, change/update
  footprint from library (nets kept by pad number, locked skipped),
  edit-in-footprint-editor seed, track/via/graphic locks, board
  groups (move/rotate/copy, `(group …)` round-trip), footprint-
  local ratsnest + net-class colour/visibility on canvas,
  courtyard clearance halos; 7 new `kicad.placement.*` procedures
  (405 kicad tools), Placement depth section EN/CS/SK (32 keys).
  Parity 409/122.

- 2026-12-27: PCB parity slice 38 schematic directives
  (`docs/plans/kicad-schematic-directives.md`): pin swapping
  (electrical-type groups, composed remap seen by net compilation,
  `dockflow_pin_swaps` round-trip), remaining-unit auto-placement
  grid with occupancy skip, net-class directive labels
  (`netclass_flag` + rule-parameter properties round-trip,
  priority resolution, stated conflicts), SPICE-vs-net directive
  classification/inventory; 10 new `kicad.schematicDirectives.*`
  procedures (415 kicad tools), Pins & directives section
  EN/CS/SK (16 keys), canvas flag glyph. Parity 414/117.

- 2026-12-27: PCB parity slice 39 project settings
  (`docs/plans/kicad-project-settings.md`): typed `.kicad_pro`
  views — project net classes (patterns/assignments rewrite on
  rename/remove), board constraints in `design_settings.rules`
  validated against classes, schematic+board text/graphics
  defaults, field name templates (built-ins protected), pinned
  libraries, simulation model paths + external command, 3D model
  search paths with variable expansion, global+project library
  tables resolved with shadowing/integrity; 5 new
  `kicad.projectSettings.*` procedures (420 kicad tools), Project
  settings section EN/CS/SK (42 keys) with `.kicad_pro`
  import/export. Parity 421/110.

- 2026-12-27: PCB parity slice 40 board navigation
  (`docs/plans/kicad-board-navigation.md`): item catalogue
  (rotation-aware bounds), selection filter kind/layer,
  smallest-first click cycling, intersect/contain box select,
  diacritics-folded ranked find with jump/highlight, measure with
  feature/grid snap, net/length/clearance inspectors (zones
  excluded from bounds clearance), zoom-to-fit, visibility-toggle
  state; 10 new `kicad.navigation.*` procedures (430 kicad tools),
  Navigate & inspect section EN/CS/SK. Parity 425/106.

- 2026-12-27: PCB parity slice 41 project home
  (`docs/plans/kicad-project-home.md`, stacked on slice 40):
  recent-projects normalisation/search/summary, grouped project
  tree, templates gallery preview cards (scaled outline + mounting
  holes), user-templates directory scan with per-directory errors,
  title-block/page-settings edits applied to sheet + board
  (`Board.pageSetup`, `.kicad_pcb` paper/title_block round-trip);
  5 new `kicad.projectHome.*` procedures (435 kicad tools), Project
  home section EN/CS/SK (38 keys). Parity 430/101.
- 2026-12-27: Sheet slice 12 Home Styles
  (docs/plans/sheet-styles.md): pure engine src/lib/sheet-styles.ts
  (Excel built-in cell-style catalogue grouped by category, custom
  styles + built-in overrides on workbook cellStyles, new-from-
  selection capture, duplicate/delete-restore, merge-from-workbook
  skip/overwrite; Format-as-Table Light 1-21/Medium 1-28/Dark 1-11
  with header/total/banded/first-last/filter-button options, custom
  table styles on workbook tableStyles), 10 sheet.* procedures
  auto-MCP, Styles sidebar section EN/CS/SK, workbook extras
  preserved across Univer snapshots in SheetPanel.
  7 parity boxes flipped (119 checked / 735 open).
- 2026-12-27: Sheet slice 13 Insert > Tables
  (docs/plans/sheet-tables.md): bound Table objects on worksheets
  (sheet-model tables[]), pure engine src/lib/sheet-tables.ts
  (create with/without headers + header repair, rename rewriting
  structured refs, resize, convert to range, style options with
  total-row insert/remove, SUBTOTAL total aggregates + label/custom,
  calculated columns with exception report, remove duplicates,
  structured-reference expansion Table[Col]/[@Col]/[#Totals]/
  [[#Data],[Col]]/[Col1]:[Col2] wired into sheet-calc), structural
  edits move/expand tables (sheet-reference-rewrite), 9 sheet.*
  procedures auto-MCP, Tables sidebar section EN/CS/SK, tables
  preserved across Univer snapshots, xlsx table round-trip via
  ExcelJS addTable/getTables. 7 parity boxes flipped
  (126 checked / 728 open).
- 2026-12-27: Sheet slice 14 Data > Outline & Subtotal
  (docs/plans/sheet-outline.md): worksheet outline model
  (summaryBelow/Right, showSymbols, row/column levels 1-7,
  collapsed summaries, row page breaks), pure engine
  src/lib/sheet-outline.ts (group/ungroup, collapse/expand,
  show-to-level 1-8, settings, auto outline from summary formulas,
  subtotal insertion with SUBTOTAL(10x) + grand total + outline
  levels + page breaks + summary below/above + replace, remove
  subtotals), sheet-calc SUBTOTAL/AGGREGATE hidden/filtered/nested
  semantics, 10 sheet.* procedures auto-MCP, Outline sidebar
  section EN/CS/SK, outline preserved across Univer snapshots,
  xlsx outlineLevel/outlineProperties/rowBreaks round-trip.
  8 parity boxes flipped (134 checked / 720 open).
- 2026-12-27: Sheet slice 15 Insert > Links & Symbols
  (docs/plans/sheet-links-symbols.md): worksheet hyperlinks model
  (web/email/file/place/newDocument, display, tooltip, external
  location), pure engines src/lib/sheet-links.ts +
  src/lib/sheet-symbols.ts (normalisation + scheme refusal, place
  validation, edit/remove, HYPERLINK() formula links, auto-detect,
  typed follow actions; symbol/emoji catalogue by subset with
  U+code search and per-workbook recency), 7 sheet.* procedures
  auto-MCP, Links & symbols sidebar section EN/CS/SK, hyperlinks +
  recentSymbols preserved across Univer snapshots, xlsx hyperlink
  round-trip via ExcelJS (tooltip read from sheet XML, which
  ExcelJS drops). Stacks on slice 14 (unmerged).
  10 parity boxes flipped (144 checked / 710 open).
- 2026-12-27: Video slice 32 (§35 Encoding/Muxing Matrix):
  muxer + encoder catalogue with presets/tunes/profiles
  (`src/lib/video-encoding.ts`), advanced convert options
  (CRF/ABR/CBR, maxrate/bufsize, GOP, B-frames, tune,
  profile/level, fragmented MP4), raw .h264 elementary profile,
  failed-job ffmpeg log tail + one-click retry
  (`video.encodingCatalogue/jobRetry` auto-MCP); parity
  312 checked / 162 open; unit 5/5 + smoke encode check.
- 2026-12-27: Video slice 33 (§36 Access Modules): catalogue with
  honest status (`src/lib/video-access.ts`), address classifier
  (credentials stripped), human error mapping with retry/edit-url/
  credentials actions + panel buttons, Access sidebar section
  EN/CS/SK, `video.accessCatalogue/accessClassify/accessError`
  auto-MCP; parity 315 checked / 159 open; unit 5/5 + smoke check.
- 2026-12-27: Video slice 34 session & state (§37): pure engine
  `src/lib/video-session.ts` (snapshot normalisation, credential-free
  state keys, recovery plan paused+clamped, per-file LRU state,
  audio-focus/ducking, sleep timer, wake status, versioned
  export/import), Session sidebar section EN/CS/SK,
  `video.session*` auto-MCP; parity 323 checked / 151 open;
  unit 7/7 + smoke check. Restore/relaunch wiring into live panels
  remains (2 boxes partial).
- 2026-12-27: Video slice 35 and-more depth (§32): pure engine
  `src/lib/video-and-more.ts` (multi-view 2-4 grid + audio focus,
  theatre plan + queue rail, per-profile defaults as data, release
  calendar, HDR MaxCLL/FALL + tone-map target, smart-download plan,
  phone-remote pairing + command whitelist), And more sidebar
  section EN/CS/SK, `video.more*` auto-MCP; parity 328 checked /
  146 open; unit 5/5 + smoke check. Phone-remote transport and
  smart-download transport remain partial.

- 2026-12-27: Video parity slice 36 playback/timeline depth (§5/§6): stop keep/clear, seeded shuffle + loop next-item, master volume, OSD style/message plan, renderer status, live-DVR window, timeshift buffer plan, timeline bookmarks, seek-strategy decision; `src/lib/video-playback-depth.ts`, `video.playback*` auto-MCP (12 procedures), Playback & timeline sidebar section, EN/CS/SK; parity 328/146 → 336/138 (8 boxes); unit 10/10 new + i18n-parity, smoke checks added.

- 2026-12-28: Video parity slice 37 containers & formats (§2): 23-family catalogue, ffprobe-sniffing-wins classification (matroska/webm + ISO-BMFF/3GP disambiguation), playback plan with moov-at-end faststart + broken-AVI index repairs, animated-image loop plan, numbered image-sequence planner, SWF/Smooth-Streaming/torrent status in-app; `src/lib/video-containers.ts`, `video.containersCatalogue/container*` auto-MCP (5 procedures), Containers sidebar section, EN/CS/SK; parity 336/138 → 354/120 (18 boxes; image-sequence session wiring + archive streaming partial); unit 9/9 new + i18n-parity, video-smoke all ok.
- 2026-12-27: 3D parity slice 32 grease pencil core
  (`docs/plans/blender-grease-pencil.md`): pure engine
  `grease-pencil.ts` (blank/stroke/monkey/line-art presets,
  10-brush catalogue + capture with stabilizer/seeded jitter/
  pressure curves, fill, eraser point/stroke/soft, sculpt
  smooth/thickness/strength/grab/push/twist/pinch/randomize/
  clone, vertex + weight paint, layers blend/mask/parent/lock,
  materials stroke/fill styles, keyframes hold/blank/duplicate/
  interpolation, onion-skin ghosts, all 24 modifiers + 8 shader
  effects evaluated, convert curve/mesh, SVG import/export),
  `blender.greasePencils/greasePencilEvaluate/
  greasePencilOperator` auto-MCP, Grease Pencil sidebar section
  with draw pad. Unit tests 9/9; blender-smoke grease-pencil +
  MCP checks added. Compound parity boxes stay unchecked
  (715 open), §14 annotated.
- 2026-12-27: 3D parity slice 33 rendering & compositor core
  (`docs/plans/blender-rendering.md`): pure engine `rendering.ts`
  (Eevee/Cycles/Workbench + output/colour/film/performance/
  freestyle/light-linking/stereo/camera/volumetrics/hair/SSS/
  caustics/sound settings with junk-tolerant normalisation, view
  layers + 25-pass catalogue + AOVs, render plan tiles/frames/
  #### outputs/adaptive-sample + memory estimates/warnings,
  AgX/Filmic/Standard/PBR-Neutral/Raw/False-Colour transforms,
  70+ compositor node catalogue with topological RGBA-buffer
  evaluation — colour/filter/vector/converter/output subset live,
  catalogue-only types warn and pass through — job queue
  queue/advance/cancel/resume, render slots + metadata stamp,
  freestyle SVG), `blender.renderSettings/renderPlan/
  renderOperator` auto-MCP, Rendering & Compositor sidebar
  section. Unit tests 6/6; blender-smoke render + MCP checks
  green. Compound parity boxes stay unchecked (715 open),
  §15 annotated. No rasteriser/path-tracer backend yet —
  settings/plan/compositor/jobs are real, image production
  remains with viewport/baking.
- 2026-12-27: 3D parity slice 34 video sequencer core
  (`docs/plans/blender-sequencer.md`): pure engine `sequencer.ts`
  + `sequencer-operators.ts` (timeline/fps/preview-range/markers/
  magnetic snap, all strip types with blend/alpha/fades/crop/
  transform/proxy/cache/colour-space/deinterlace/premultiply,
  source-frame mapping speed/reverse/freeze/retiming-keys,
  transitions + effect strips, strip modifiers evaluated, sound
  volume/pan keyframes + pitch + audio mix, text/scene/mask/meta
  strips, scopes histogram/waveform/vectorscope/luma, channel
  overlap conflicts, multicam, copy/paste, render/mixdown plan
  tied to §15), `blender.sequencer/sequencerEvaluate/
  sequencerOperator` auto-MCP, Video Sequencer sidebar section.
  Unit tests 6/6; blender-smoke sequencer + MCP checks green.
  Compound parity boxes stay unchecked (715 open), §16 annotated.
  No decoded media playback yet — timeline/blend/audio/scopes
  model is real, frame production remains with §15 output.
- 2026-12-27: 3D parity slice 35 motion tracking & masking core
  (`docs/plans/blender-tracking.md`): pure engine `tracking.ts`
  + `tracking-operators.ts` (clip/tracks/markers, SAD+NCC pattern
  matching + search window, motion fits translation/similarity/
  affine/perspective, Brown distortion distort/undistort, solve
  readout + scene setup, stabilization transform, spline mask
  rasterisation with feather/parent-track/layer blends, JSON/USD
  export + JSON import), `blender.tracking/trackingEvaluate/
  trackingOperator` auto-MCP, Motion Tracking sidebar section.
  Unit tests 5/5; blender-smoke tracking + MCP checks green.
  Compound parity boxes stay unchecked (715 open), §17 annotated.
  No decoded footage/bundle adjustment yet — matching/solve/mask
  maths are real over marker/patch data.
- 2026-12-27: 3D parity slice 36 scripting & add-ons core
  (`docs/plans/blender-scripting.md`): sandboxed Python-subset
  interpreter `scripting-interpreter.ts` (import allowlist,
  step/output/time caps) + engine `scripting.ts` /
  `scripting-operators.ts` (bpy facade data/context/ops/types/
  props/utils/path/app, class/handler/timer/keymap registry,
  console namespace + autocomplete, templates, add-on manager +
  extension manifest validation, Node Wrangler core, driver
  functions, auto-run trust gate, headless jobs),
  `blender.scripting/scriptingEvaluate/scriptingOperator`
  auto-MCP, Scripting sidebar section EN/CS/SK.
  Unit tests 11/11; blender-smoke scripting + MCP checks.
  Compound parity boxes stay unchecked (715 open), §18 annotated.
  No CPython/remote add-on download yet — interpreter and
  management model are real over scene data.
- 2026-12-27: Image slice 31 layers & compositing verification §46
  (docs/plans/image-layers-compositing.md): pure engine
  src/lib/image-layers/ (12-case catalogue, 27 blend modes +
  behind/clear, Porter-Duff, opacity/fill, dissolve, clipping
  chains, groups pass-through vs isolated, adjustment scoping,
  merge/flatten equivalence, blend-if, channel restrictions,
  knockout), server src/server/image-layers.ts (live stack report,
  blend preview over real composite, probes 12/12), 5 image.*
  auto-MCP (373 image tools), Layers & compositing panel section;
  unit tests 8/8 new. Compound boxes stay unchecked (0/664).
- 2026-12-27: Image slice 32 transform & warp verification (§47):
  affine compose/invert/reference-point/numeric fields, nearest/
  bilinear/bicubic resampling, lossless flips, perspective
  homography, 10 warp presets, puppet pins (IDW), seam-carving
  content-aware scale, repeat transform; `image.transform*` +
  `image.warpPreview` auto-MCP (378 image tools), Transform panel
  section, probes 12/12, unit tests 10/10. Compound boxes 0/676.
- 2026-12-27: Image slice 33 type & shape verification (§48):
  point/paragraph wrap + overflow, character metrics, paragraph
  justify/indents, hyphenation + justification limits, type on a
  path, warp text fields, live shape outlines (per-corner radii,
  star, arrowheads), path-operation grid coverage, frame fit,
  copy SVG/CSS; `image.typeShape*` auto-MCP (383 image tools),
  Type & shape verification panel section, probes 12/12, unit
  tests 11/11. Compound boxes 0/688.
- 2026-12-27: Image slice 34 painting & brush verification (§49):
  tip profile (hardness/roundness/angle/flip, pencil, wet edges),
  dab spacing arc-length, seeded shape/colour dynamics + scattering,
  texture modes + dual brush, transfer build-up, pulled-string
  smoothing, symmetry transforms, mixer reservoir, eraser/bucket
  tolerance flood, gradient/pattern maths; `image.painting*`
  auto-MCP (388 image tools), Painting & brush verification panel
  section (EN/CS/SK strings), probes 12/12, unit tests 13/13.
  Compound boxes 0/700.
- 2026-12-28: Image slice 35 adjustments & tone verification (§50):
  brightness/contrast modern + legacy, levels LUT/auto clip/
  eyedropper solve, monotone curves + presets + pencil-to-points,
  exposure HDR float, hue/saturation ranges + colourize + vibrance,
  colour balance preserve-luminosity, black & white mix/tint +
  photo filter, channel mixer/selective colour/trilinear LUT,
  invert/posterize/threshold/gradient map, shadows/highlights +
  HDR toning, match/replace/equalize/auto/variations, apply image/
  calculations + adjustment-layer mix; `image.adjustments*`
  auto-MCP (393 image tools), Adjustments & tone verification panel
  section (EN/CS/SK strings), probes 12/12, unit tests 15/15.
  Compound boxes 0/712.
- 2026-12-27 CI tests required (Patrik 23:25-23:26): CI provisions
  Postgres + API/dev server + Chrome, seeds e2e account with host
  access (`scripts/ci-seed-e2e.ts`), runs
  `verify --require-headless` so unit + e2e always run (missing
  Chrome/server fails, never skips; `scripts/chrome-bin.ts` env
  resolution). Verify required status check on `main` (strict).

- 2026-12-27 CI four checks: named Typecheck/Lint/Format/Dead code jobs in `.github/workflows/ci.yml` running the identical package scripts as `scripts/verify.ts` (knip logic extracted to `scripts/dead-code.ts`, shared); required on `main` with Verify. Format/lint errors on dev fixed in the same branch.

- 2026-12-28: Video parity slice 38 video codecs (§3): 22-family
  catalogue (H.264/Hi10P, HEVC, AV1/VP9/VP8, MPEG-4/2/1, H.263,
  VC-1/WMV, RealVideo/Dirac/CineForm/Lagarith/Flash status, Theora,
  ProRes, DNx, FFV1, MJPEG, JPEG 2000, lossless), pix_fmt
  bit-depth/chroma/alpha classification, direct-vs-transparent-
  transcode plan, HDR10/HDR10+/HLG/Dolby-Vision plan, BT.601/709/2020
  primaries, 4K/8K/HFR caps, anamorphic/rotation/3D geometry;
  `src/lib/video-codecs.ts`, `video.codecsCatalogue/codec*` auto-MCP
  (5 procedures), Codecs sidebar section, EN/CS/SK; parity 354/120 →
  367/107 (13 boxes; HDR dynamic metadata, frame-packed MVC and
  alpha-preserving transport partial); unit 7/7 new, smoke check added.
- 2026-12-28: Document Accessibility §17 (`agent/document-parity-slice17`,
  stacked on §16 Equations): pure `src/lib/document/accessibility.ts`
  (checker errors/warnings/tips + guidance over 18 rules, alt-text model
  for picture/shape/textbox/chart/SmartArt/ink/table/equation/video/
  audio/3D, generated descriptions, heading tree, reading order,
  table-header designation, title/language metadata, tagged structure
  manifest, WebVTT captions, announcements, save/export gate),
  `document.accessibility.*` auto-MCP, Accessibility bar (Review menu +
  status bar), high-contrast/focus CSS, EN/CS/SK. 9 parity boxes flipped
  (327 checked / 462 open on branch); 6 honest partials annotated
  (vision-AI alt, tagged-PDF binary, app-wide keyboard/announcements,
  captions node, save/export gate wiring).

- 2026-12-27: Icon sizes consolidated to exactly three shared tokens (`--icon-size-sm`/`--icon-size`/`--icon-size-lg`, small/large derive from base unless pinned); surface-specific icon-size vars removed, numeric/class sizes bucket, gate `tests/unit/icon-size-tokens.test.ts`, contract `docs/plans/icon-size-tokens.md`.
- 2026-12-27: App version display (Patrik 22:47,
  `docs/plans/app-version-display.md`): version single-sourced from
  package.json via `APP_VERSION` (About/diagnostics/Settings/shell
  element/ACP/LSP/MCP identities; Tauri config sync unit-tested);
  `app-version` shell element (placeable anywhere, click opens
  Settings, `general.appVersionFormat` name-version|version|plain|
  hidden, theme-managed) placed by default in the Dockflow title bar
  (profile layout now explicit, title bar visible) and VS Code status
  bar, other profiles skip; Settings header shows the version
  EN/CS/SK. Unit tests `tests/unit/app-version.test.ts`.
- 2026-12-27: Commit-count versioning (Patrik 23:24,
  `docs/plans/commit-count-versioning.md`): version is
  `MAJOR.MINOR.<total git commit count>` and never resets on
  major/minor bump. Client count injected by rsbuild at dev/build
  start, server derives live for ACP/LSP/MCP identities, stamped
  package.json/Tauri version is the no-.git fallback;
  `bun run version:print|version:stamp` (stamp on dev->main
  promotion). Stacked on `agent/app-version-display`.
- 2026-12-27: Styling §N rail overflow menu
  (`docs/plans/styling-rail-overflow-menu.md`): `general.railOverflow`
  gains `menu`; pure partition engine
  (`src/lib/dock-rail/partition-rail-overflow.ts`, active panel swaps
  into the visible set, menu slot reserved only on overflow) wired
  into vertical activity bar, horizontal bar/taskbar and floating
  dock with a count-badged more button + dropdown (icon/title/badge/
  open dot), EN/CS/SK label. Also unfused a duplicated
  PinnedAppButton merge artefact (file did not parse), a fused
  `chat.sendKey`/`chat.messageAlignment` settings.json entry, and
  regenerated settings-defaults (9 missing keys). Unit tests 11/11
  (dock-rail + i18n-parity + settings-defaults); Biome error-level
  clean on touched code. STYLING-ENGINE §N box flipped (stale
  duplicate block flipped with it).
- 2026-12-27 22:55 Patrik: every commit goes straight to GitHub.
  `scripts/github-push.ts` pushes branches (direct, else via Mac
  bare mirror + gh credentials); merge-queue pushes main + merged
  branch after gates. AGENTS rule updated.
- 2026-12-27 autonomy item 17: merge-artefact gate
  (`scripts/merge-artefacts.ts`, in verify, no baseline) — conflict
  markers, fused whats-new entries (duplicate/missing
  date/title/surface), duplicate JSON keys + invalid JSON in tracked
  files; `--staged`/paths/`--json`. First run caught
  `profiles/macos/color.json` invalid on main (fused merge, missing
  comma), repaired same-change. Unit tests
  `tests/unit/merge-artefacts.test.ts` + autonomy-smoke checks.
  Tier 3 (verify gate) — flag for Patrik review at merge.
- 2026-12-27: Code quality: `src/server/sheet.ts` (298 → 11) split
  one function per file into `src/server/sheet/` (inputs, workbook
  serialiser renamed `workbookToClient`, owned-workbook lookup, xlsx
  path assertion, workbook-or-id resolution deduplicated from three
  copies into `resolveWorkbookInput`, workbook/conversion/template/
  file procedure groups composed in original order by
  `sheet-router.ts`); migration barrel keeps the public API and MCP
  projection (17 procedures, same names/order). Behaviour identical;
  new helper unit tests 5/5, sheet smoke all ok, Biome clean.
- 2026-12-27: Setup modal + panel menu redesign
  (`docs/plans/setup-panel-redesign.md`, Patrik verdict via Annie):
  SetupChecklist card with per-step icon chips, next-step emphasis,
  progress header; pinned-list sidebar rows compact with active
  indicator, badge pill, open dot (icon stays first child for the
  collapsed-rail contract). All paint is --setup-* / --panel-menu-*
  theme vars registered in theme-registry (Setup / Panel menu
  groups), defaults chaining into the palette.
- 2026-12-27: Setup readability fix (Patrik: unreadable): wider
  (36rem), measured 19px title / 16px labels / 14px hint in new
  --setup-hint-foreground (80% foreground) instead of 12px muted,
  short hints (next step only), no card-in-dialog, bigger padding.

- 2026-12-27 assistant generalisation: Percy special case removed — kind/router/files renamed to assistant, display name via DOCKFLOW_ASSISTANT_NAME, owner rule DOCKFLOW_OWNER_EMAIL/isMachineOwner, legacy kind/env fallbacks kept.
- 2026-12-27: Canonical todo list moved from repo-root `TODO.md` to
  `.agents/TODO.md`, symlinked at the root as `PLAN.md` (exact case,
  Patrik 22:54). AGENTS rule and todo header updated same-change.
- 2026-12-27: Music parity slice 31 queue context & timing
  (docs/plans/music-queue-context.md): queue item origins
  (context/queued/autoplay, persisted via setQueue zod, legacy =
  context), manual queue as FIFO block after current so context
  resumes unskipped, queueTiming engine (total/remaining/ends-at,
  repeat + unknown durations stated), queue view header + origin
  badges + resume line, EN/CS/SK. Parity 259 → 262 checked / 226 open.
  Unit tests 5/5 new, i18n parity green.
- 2026-12-27 UX phase 48: form-error adoption wave 6 — PDF split range, Repository release tag, CAD branch name explain blank instead of disabled buttons; `document.splitPages` EN/CS/SK; wiring pins in form-adoption tests.

- 2026-12-27: Document §8 Mailings slice: pure engine (CSV recipients, filter/sort/dedupe/validate, match fields, address/greeting, merge rules, envelopes/labels), `document.mailings.*` auto-MCP, Mailings bar EN/CS/SK; 11 boxes flipped.

- 2026-12-27 Zed profile: built-in `profiles/zed/` (One Dark/One Light
  exact hex from Zed's one.json, project panel, flat tabs, no activity
  bar, Zed keybindings) as layer data, no profile special cases;
  `parseZedTheme` imports Zed theme family JSON via theme-import.
  Plan `docs/plans/zed-profile.md`.
- 2026-12-27: TODO.md table format (Patrik 22:07–22:09): one table
  (# | Item | Section | Priority | Active | Branch | Related
  artefacts | Status/counts), shared P0–P3 priority rating across
  sections (— done), Active yes/no with Priority-track items active,
  Branch and plan/ADR/parity artefacts per row; stable numbers
  1–87 kept. AGENTS rule updated.
- 2026-12-27: Database design rules landed (research 2026-12-27):
  binding § Database design in `.agents/AGENTS.md` + full contract
  `docs/plans/database-design.md` — shared schema, workspace tenant +
  composite FKs + RLS defense-in-depth, `nodes` identity + subtypes,
  normalized columns vs versioned JSONB, CRUD + selective append logs,
  UUIDv7/identity ids, timestamptz, constraints, object-storage blobs,
  trash-only soft delete, Drizzle generate/migrate expand–contract,
  outbox+NOTIFY, PG-first search, measured scaling ladder, PITR +
  restore drills, real-Postgres integration tests; existing per-user
  JSONB tables migrate when touched/planned slice. AGENTS.md pruned
  475 -> 451 lines (parity/toolbar/autonomy detail to contract docs),
  ratchet baseline agentsMdLines 460 -> 452.
- 2026-12-28 styling: profile-identity ratchet completed (windows-xp/zed ids, startsWith, switch/case, lookup tables; baseline stays 0, tier-3 gate strengthened not weakened) + STYLING-ENGINE stale duplicate open boxes deduped (239 checked / 7 open); unit tests 9/9 in parity-count.
- Code-quality: `src/server/music-social.ts` (776 → 12) split one function per file into `src/server/music-social/` (helpers + profile/share/interaction procedure groups, original order, 17 procedures); migration barrel, importers untouched. Verified unit 11/11 combined, music-social smoke all ok, Biome clean apart from pre-existing complexity warning.
- 2026-12-27 anyone audit (`docs/ANYONE-AUDIT.md`, TODO 89):
  inventoried not-designed-for-anyone surfaces (Percy identity/
  owner rule, shared workspace/data, operator ops paths, auth
  origin defaults, locale/timezone). Fixed obvious defaults:
  context-bus destination Chat not Percy, review author empty not
  Patrik, SSH username placeholder generic, music user-agent
  de-personalised, i18n first-run browser-language detection.
- 2026-12-27: Multipackage workspace plan prep (Patrik 22:44,
  plan only): audit + decision-ready contract in
  `docs/plans/multipackage-workspace.md` (Bun workspaces/catalogs,
  coarse apps+engines, source-first packages, strangler migration
  on dev, D1-D8 decisions pending); TODO 88. No migration yet.

- 2026-12-27 shell compact polish: sidebar auto-collapse threshold sidebarWidth+780 (was +640) so narrow windows get the icon rail instead of clipped labels/cramped welcome; sidebar menu rows 28px/13px with explicit 16px account-stack icons; welcome/profile/checklist denser, shortcut watermark hidden on short windows; status bar overflow-hidden and sheds clock/health/active-panel/git segments at narrow widths.

- 2026-12-28: PCB parity slice 42 schematic canvas
  (`.agents/notes/plans/kicad-schematic-canvas.md`, stacked on
  slice 41): pan/zoom-to-cursor/pinch/wheel view transforms,
  viewport-clipped dot/line grid (mil/mm/inch spacing, density
  doubling), Alt snap override, drawn cursor geometry, rulers +
  absolute/relative readout; grid style/visibility/ruler prefs;
  9 new `kicad.schematicCanvas.*` procedures (444 kicad tools),
  Canvas section EN/CS/SK. Parity 435/96.

- 2026-12-28: PCB parity slice 43 schematic clipboard
  (`.agents/notes/plans/kicad-schematic-clipboard.md`, stacked on
  slice 42): versioned clipboard payload (items + embedded symbol
  defs) as system-clipboard text + per-account slot fallback,
  copy/cut/paste at cursor, paste special keep/re-annotate
  (multi-unit packages together, collision warnings), selection drag
  stretching attached wires with orthogonal elbows; 5 new
  `kicad.schematicClipboard.*` procedures (449 kicad tools),
  Clipboard block EN/CS/SK. Parity 438/93.
- 2026-12-27: Document §13 Styles & style sets slice (branch
  `agent/document-stylesets`): 83-style built-in catalogue (Heading/
  TOC/Index 1–9, latent until used), linked paragraph↔character
  twins, 12 style sets with apply/reset/save-as persisted per
  document, precedence + clear-direct/clear-style semantics, style
  separator, `document.styles.*` auto-MCP, styles.xml emit/parse
  round-trip. Parity 304→319 checked (table/list galleries stay
  with §14/§15).

- 2026-12-27: UX phase 50 form-error adoption wave 8
  (docs/plans/ux-phase50.md): Source Control new branch,
  Database rename table and Video new playlist get visible
  labels + required markers, submit explains a blank name
  (summary + inline + focus) instead of disabling; wiring
  pins in form-adoption tests (11/11).
- 2026-12-27: UX phase 49 form-error adoption wave 7
  (`docs/plans/ux-phase49.md`): 3D brush-asset save name labelled
  + blank explained, point-cloud attribute blank/duplicate
  explained, CAD add-in manifest labelled with blank + server
  parse errors on the field; shared summary/inline/focus pattern,
  no new deps/keys. Wiring pins form-adoption 11/11. Also removed
  a pre-existing duplicate `NumberField` import in
  PointCloudProperties (local component already existed).

- 2026-12-28 database design research integrated (`docs/plans/database-design.md`): 46-table audit vs research (shared schema/user_id tenancy aligned; gaps: no workspace/RLS, 33 serial PKs, unindexed FKs, no schema_version/audit/outbox/search projection). Slice 1: FK/owner + (user_id, updated_at) indexes on 23 tables, bounded pool with statement/idle-in-tx timeouts (env-tunable), `scripts/db-audit.ts` gate green (0 errors). PLAN rows 114-122. db:push + API restart on merge.
- 2026-12-28: 3D parity slice 37 workspaces/editors/customisation
  (`docs/plans/blender-workspaces.md`): engine `workspaces.ts` /
  `workspaces-operators.ts` (15 built-in workspace layouts, 23
  editor types, area split/join/swap/duplicate + regions,
  context-sensitive properties tabs, preferences model, theme
  presets + JSON/XML codec, studio-light library, quick
  favourites, 7 pie menus, fuzzy search, tooltips, status bar,
  layout undo/redo + persistence, multi-panel revision sync),
  `blender.workspaces/workspacesEvaluate/workspacesOperator`
  auto-MCP, Workspaces sidebar section EN/CS/SK.
  Unit tests 6/6; blender-smoke workspaces + MCP checks.
  Compound parity boxes stay unchecked (715 open), §19 annotated.
  No drag splitters/full editor surfaces yet — model, codec,
  search and sync are real over scene data.
- 2026-12-28: 3D parity slice 38 keyboard/mouse/input
  (`docs/plans/blender-input.md`): engine `input.ts` /
  `input-operators.ts` (blender + industry-compatible keymap
  presets, 87-binding catalogue §2–§19, chord algebra, context
  resolution + panel-focus scoping, duplicate/shell conflict
  detection, modal keymaps, input preferences, numeric field
  expressions with units + driver prefix, drag-scrub maths,
  RGB/HSV/HSL/hex + gamma colour fields, palette/eyedropper),
  `blender.input/inputEvaluate/inputOperator` auto-MCP, Input
  sidebar section EN/CS/SK. Unit tests 9/9; blender-smoke input
  + MCP checks. Compound parity boxes stay unchecked (715 open),
  §20 annotated. No OS hotkey capture/tablet hardware events yet
  — model, resolution and field maths are real over scene data.
- 2026-12-28: 3D parity slice 39 performance & large scenes
  (`docs/plans/blender-performance.md`): engine `performance.ts` /
  `performance-operators.ts` (scene statistics + instancing
  draw-call analysis, frame-budget cost model, simplify plan,
  streaming chunks/compression/LOD bands, progressive load,
  depsgraph tagged updates + parallel batches, delta-undo
  budgeting/eviction, job queue scheduling, texture-cache
  LRU/LFU eviction, deterministic hash, WebGPU/WebGL2 matrix,
  presence + conflict resolution),
  `blender.performance/performanceEvaluate/performanceOperator`
  auto-MCP, Performance sidebar section EN/CS/SK. Unit tests
  12/12; blender-smoke performance + MCP checks. Compound parity
  boxes stay unchecked (715 open), §21 annotated. No live fps
  measurement/GPU instancing/socket streaming yet — statistics,
  plans, tagging, budgeting and scheduling are real over scene
  data.
- 2026-12-27: CAD parity slice 31 draft/combine/move/align depth
  (§4, off main tip 416524ff since dev lags 105 commits): draft pull
  axis/flip + parting plane + split-face both-ways (halve, opposite
  drafts, fuse), combine join/cut/intersect vs primitive tool with
  keepTool compound, move point-to-point + rotation point, align
  bbox min/max/centre onto target; `cad.modify.catalogue/
  resolveDraft/resolveMove/resolveAlign/resolveCombine` (auto-MCP),
  Draft & modify sidebar section EN/CS/SK, pure
  `src/lib/cad/modify.ts`. Unit 5/5 new + i18n parity, cad-smoke
  analytic volumes. 5 parity boxes flipped (533 checked / 185 open
  of 718).
- 2026-12-28: CAD parity slice 33 form / T-spline sculpting (§6,
  stacked on slice 32 surface depth): `form` timeline feature
  (primitive control nets box/cylinder/sphere/torus/quadball/plane/
  pipe, sourceFace B-rep seed, replayed operations edit/insertEdge/
  insertPoint/subdivide/bridge/fillHole/crease/weld/mergeEdges/
  symmetry/circularSymmetry/thicken/pull/convert), pure engine
  `src/lib/cad/form.ts` (Catmull-Clark smooth surface, star-point/
  T-junction/self-intersection analysis), kernel net sewing +
  finish-form solid/surface, `cad.form.catalogue/resolve/primitive/
  analyze/interpolate` auto-MCP (verified in tool registry), Form
  sidebar section EN/CS/SK. Unit 7/7 new + i18n parity; cad-smoke
  form checks added but kernel smoke skipped on desktop (no OCCT
  venv), kernel net logic stub-verified against the TS engine.
  20 parity boxes flipped (553 checked / 165 open of 718); pull-to-
  scan-mesh and viewport display modes stay open.
- 2026-12-27 Document §14 Tables (`agent/document-tables` off dev):
  properties/style-options model, 7-style gallery with resolved
  shading, grid ops (insert/delete rows/columns/cells with shift,
  merge/split, split table, multi-key sort, distribute/AutoFit),
  Word formulas (positional/range/bookmark, formats, error results);
  `document.tables.*` auto-MCP, table-bar UI, EN/CS/SK. Parity
  304 -> 318 checked / 471 open. Nested tables, border painter,
  custom style authoring stay open.
- 2026-12-27 Document §15 Lists (`agent/document-lists` stacked on
  tables): 9-level multilevel definitions + gallery (legal/headings/
  outline/bullets/decimal), bullet font/size/colour/picture, numbering
  value new/continue/set, promote/demote, list styles CRUD, heading
  outline numbering, abstractNum/num XML round-trip with overrides;
  `document.lists.*` auto-MCP, gallery submenu, EN/CS/SK. Parity
  318 -> 330 checked / 461 open. In-table/caption numbering wiring
  stays open.
- 2026-12-27: Document §12 Sections (docs/plans/document-sections.md):
  pure engine src/lib/document/sections.ts (Word sectPr semantics,
  insert/delete/start-type/link-to-previous with unlink-copies,
  per-section page numbering with even/odd filler, Typst clauses,
  docx sectPr generate/parse round-trip, master-document
  subdocument ops), sectionBreak block node, Layout → Breaks section
  controls, document.sections.* auto-MCP, EN/CS/SK; unit tests 9/9
  new. Parity 304 → 317 checked / 472 open.
- 2026-12-27 UX phase 47: form-error adoption wave 5 — Database add/rename column + Music smart playlist name (visible labels, required marks, summary + inline error + focus on blank submit, submit no longer disabled for invalid input); contract docs/plans/ux-phase47.md, wiring pins in form-adoption tests. Client-only.

- 2026-12-27 workflow (Patrik 22:43/22:55/23:03): protected `dev`
  integration branch from `main`, worktrees branch off `dev`, every
  commit pushed straight to GitHub (`scripts/github-push.ts` via Mac
  mirror), ALL merges through PRs (slice -> `dev`, promotion
  `dev` -> `main`), `main` + `dev` branch-protected PR-only.
  merge-queue now verifies locally, pushes, PR-merges, syncs `dev`.
- 2026-12-28: `.data/` folder + resource packs (Patrik): built-in
  profiles renamed to resource packs under
  `.data/resourcepacks/<pack>/` with subfolders languages/layouts/
  profiles/icons/{file,ui}/themes, files named per pack
  (`<pack>.json` default, `<pack>-<option>.json` further options,
  multiple options each; languages empty `.gitkeep` today);
  user-profile mirror `data/profiles/` -> `.data/user-profiles/`
  (gitignored, apart from shipped packs so a user id cannot collide
  with a pack). All imports, scripts, tests and current docs updated;
  contract `docs/plans/data-folder.md`, PLAN row 124.

- 2026-12-28 layout-edit-everything: edit mode forces chrome visible
  (zen/hidden/collapsed sidebar editable, region list with draggable
  rows, sidebar visibility toggle restored), tab bar click-select +
  drag-to-edge (`appearance.tabBarPosition`), generated forms for all
  settings fields and theme variables, descriptor-driven element
  styles, placeable chevrons. Plan `docs/plans/layout-edit-everything.md`.
- 2026-12-28: CAD parity slice 32 surface depth (§5, stacked on
  slice 31): surfaceSweep with guide-rail scale, patch edgeCondition
  + guidePoints dome, ruledSurface direction types, trimSurface
  keep sides, extendSurface natural/linear, surfaceFillet/Chamfer,
  splitSurface; pure `src/lib/cad/surface.ts` continuity G0/G1/G2,
  zebra plan, project/wrap curve, silhouette split line, surface
  browser; `cad.surface.*` auto-MCP (8 tools), Surface sidebar
  section EN/CS/SK. Unit 8/8 new + i18n parity, cad-smoke analytic
  areas. 13 parity boxes flipped (546 checked / 172 open of 718).
  Honest partials: untrim, boundary fill beyond stitch-to-solid,
  true tangent/curvature patch solving.
- 2026-12-28: CAD parity slice 33 form / T-spline sculpting (§6,
  stacked on slice 32): `form` timeline feature with quad control
  net (vertices/faces/creases/symmetry/displayMode), seven
  primitives, face/edge/vertex selection, edit-form triad + soft
  falloff, insert edge/point, Catmull-Clark subdivide, bridge, fill
  hole, crease/uncrease, weld/merge edges, mirror + circular
  symmetry expand/clear, thicken, pull to reference, interpolate,
  face-grid conversion, star/T-junction + self-intersection
  validation; kernel finish subdivides/facets/sews to solid or
  surface, thicken wall; `cad.form.*` auto-MCP (11 tools), Form
  sidebar section EN/CS/SK. Unit 8/8 new + i18n parity, cad-smoke
  analytic solid/sheet/thicken. 19 parity boxes flipped (565
  checked / 153 open of 718). Honest partials: T-junction-local
  insert-edge refinement, trimmed B-rep face conversion,
  defect-free star/T-junction guarantee.
- 2026-12-27: Integration verify 7: verify --quick on main HEAD
  34234fa0: 57 pass/40 fail, of which 29 smoke fails were a
  mid-run environment break (ENOENT bun after worktree removal),
  not code. Real fails fixed: --min-target-size root default
  restored (theme drift + unit), stale style-var tests
  (breadcrumb quote style, tree guide vars, chrome-control-height
  token), color-mix hsl test (supported polar space; xyz rejected),
  video preference catalogue gained networkMetadataFetch +
  parentalRatingCap (settings.json drift gate), 12 files formatted
  (format gate green), 13 lint errors fixed (stable keys, section
  landmarks + EN/CS/SK pageSurface, unused SETTINGS_SCHEMA import,
  icc forEach returns; lint gate green). Unit 3117 pass/12 fail at
  base: 6 fixed here, 5 timeouts under parallel load, 1 error.
  Remaining known: typecheck OOM (exit 137) under load, ratchets
  over baseline, knip 42 new, coverage 84.33/85.54 above floor,
  blender/image/music-metadata-depth smokes failing pre-existing.
  API health verified {"ok":true,"database":"connected"} on
  3001 + 5173 proxy (flapped during merge/API restarts).
- 2026-12-27: Integration verify 8 (stacked on verify 7, load
  43-73): cheap gates re-run — theme drift ok (128 baseline, no new),
  docs drift ok, import boundaries ok, secret scan 0 findings/3689
  files, contrast ok. Fixed contrast-audit gate bugs (tier 3, flag
  review): duplicated report loop printed alias failures as NEW, and
  --write-baseline would have grown the baseline 35→52 with alias
  entries; it is now shrink-only and the baseline shrank 35→34
  (macos/dark window-control pair fixed). Full verify --quick and
  ratchets did not finish under parallel load (timeout, not a code
  result); typecheck/knip/smoke debt from verify 7 remains.
  API health {"ok":true,"database":"connected"} verified.
- 2026-12-27 login polish + 2FA (Patrik 23:07, `agent/login-polish`,
  plan `docs/plans/login-2fa.md`): sign-up confirm-password field,
  zxcvbn strength meter (lazy-loaded, shared keychain scorer),
  Better Auth `twoFactor` plugin (TOTP + backup codes, email OTP
  off — no mail sender), `user.two_factor_enabled` + `two_factor`
  table (**db:push on merge**, already applied to the dev DB),
  sign-in TOTP/backup-code step, account-menu enrollment dialog
  (QR + manual key + one-time backup codes), auth rate limits.
  Passkeys planned only (`@better-auth/passkey` dep + RP ID/origin
  decision). Verified: unit 6/6, live API flow sign-up → enable →
  verify → sign-in redirect → verify → session, headless sign-up
  mismatch + Weak meter + screenshot.
- 2026-12-27: Document parity §7 References slice: derived TOC
  (styles/levels/leader/hyperlinks/TC marks), footnotes/endnotes
  (formats, custom marks, convert/swap), captions (chapter numbering,
  table of figures), citations + bibliography (APA/MLA/Chicago/
  Harvard/IEEE/Turabian, sources carried in-document), index
  (marks, concordance AutoMark), table of authorities (passim);
  reference nodes, References bar, server `document.references.*`
  auto-MCP, Typst export (#outline/#footnote/captions/bibliography,
  compile-verified), EN/CS/SK. Unit 5/5 new. 30 parity boxes flipped
  (192 checked / 599 remain on this base). Also repaired fused
  imports in server/document.ts, WysiwygEditor, settings.ts and a
  fused JSX fragment in DocumentHeaderFooterBar from parallel merges.
- 2026-12-28: Document §18 Printing slice 18 (stacked on §17):
  printing engine (`src/lib/document/printing.ts` — printer
  catalogue/capabilities, settings normalisation, page-range parser
  incl. section ranges p1s2, job planner with copies/collate,
  duplex side pairing, pages-per-sheet + booklet saddle-stitch
  imposition, scale-to-paper, print-what listings, print
  preparation with field/linked update + hidden-text stripping,
  render manifest shared with PDF pagination, preview model),
  `document.printing.*` auto-MCP, Print bar (toolbar + status bar)
  with Backstage-style preview, EN/CS/SK. 9 parity boxes flipped
  (336 checked / 453 open on branch); 5 honest partials annotated
  (OS printer enumeration, per-section sources, booklet page-setup
  integration, imposed-PDF binary, Print-to-PDF binary parity).

- 2026-12-27: Language-pack format plan (`docs/plans/language-pack-format.md`,
  TODO 113): Dockflow language packs are VS Code language-pack extensions
  (`contributes.localizations`, `translations/*.i18n.json`) extended under a
  `dockflow.localization` manifest block; `package.nls`/`bundle.l10n`
  import/export, per-key layering, live switching, code-free validator,
  EN/CS/SK migration. Planning only.
- 2026-12-27: TODO.md moved to `.agents/TODO.md`; root `plan.md` is a
  symlink to it (Patrik 22:54). AGENTS.md reference updated; no script
  referenced the old path.
- 2026-12-27 desktop tiling slice 7: named layout presets
  (`layout-presets.ts` engine + meta, save/apply/rename/delete,
  overview mini-map cards, `window.save-layout-preset` /
  `apply-layout-preset-1..9` commands, EN/CS/SK); unit
  window-manager 4 new tests (44/44). Client-only.
- 2026-12-27 desktop tiling slice 8: display zones
  (`display-zones.ts` engine + meta, single/halves/thirds/quadrants/
  main+side virtual monitors, snap-to-display-1..4 +
  move-to-next/previous-display mod+alt+shift+[/] preserving
  relative geometry, overview picker, EN/CS/SK); unit
  window-manager 4 new tests (48/48). Client-only.

- 2026-12-27: Desktop tiling slice 9 focus policy + history (`focus-policy.ts`): `general.windowFocusMode` click|sloppy|strict + `general.windowAutoRaiseDelayMs`, hover wiring in layout.ts (drag never steals, strict clears, autoraise cancellable), focus history cap 50 with back/forward commands mod+alt+,/. , overview picker EN/CS/SK, settings.json + defaults + theme-managed keys; unit tests 4 new.

- 2026-12-27: Desktop tiling slice 10 modal move/resize modes
  (`window-mode.ts`): `window.move-mode` mod+alt+shift+m /
  `window.resize-mode` mod+alt+shift+r, arrows/hjkl fine 16px /
  Shift coarse 64px, Tab switches kind, Enter/Escape exits, junk
  swallowed, badge indicator EN/CS/SK; move swaps tiled / translates
  floating, mode follows its window; unit tests 3 new (55/55).
  Client-only.

- 2026-12-27: Desktop tiling slice 11 stacking order
  (`stacking-order.ts`): persisted `stackingOrder` in windows meta
  replaces the unbounded z-counter; raise/lower/front/back commands
  (mod+alt+PageUp/PageDown, +Shift for ends) + context-menu actions,
  always-on-top as a band above normal windows, overview stack
  position EN/CS/SK; unit tests 5 new (60/60). Client-only.

- 2026-12-27: Desktop tiling slice 12 layouts: `bsp` (balanced
  binary-space partition, axis alternates by depth from the longer
  side, split tree mirrors rects), `center-main` (centred main,
  alternating left/right stacks, 2 windows degrade to main-stack),
  `main-bottom` (main + bottom row) in `compute-tiling-rects.ts` +
  `TILING_LAYOUTS`; cycle/overview/presets/rules pick them up via
  the registry. Unit tests 3 new (63/63). Client-only.
- 2026-12-28: Sheet slice 16 Page Layout > Page Setup & Scale to
  Fit (docs/plans/sheet-page-setup.md): per-worksheet pageSetup model
  (orientation, 14 paper sizes, margins presets/custom, fit/scale,
  page order, first page number, multi-range print area, print
  titles, column breaks, odd/even/first header-footer with server
  code renderer, sheet print properties, view toggles), pure engine
  src/lib/sheet-page-setup.ts, 10 sheet.* procedures auto-MCP, Page
  setup sidebar section (Page/Margins/Header & Footer/Sheet groups)
  EN/CS/SK, pageSetup preserved across Univer snapshots, xlsx
  round-trip via ExcelJS pageSetup/headerFooter plus zip
  post-processing for colBreaks (no ExcelJS writer) and multi-range
  Print_Area (ExcelJS mangles it); print area read back from
  workbook.xml defined names. Stacks on slice 15 (unmerged).
  17 parity boxes flipped (161 checked / 693 open).
- 2026-12-28: Sheet slice 17 Page Layout > Themes
  (docs/plans/sheet-themes.md): workbook theme model (12 colour
  slots, major/minor fonts, effects) + saved custom themes, pure
  engine src/lib/sheet-themes.ts (24-theme gallery, Excel tint math,
  slot/tint colour + major/minor font remap across cells/styles/
  rules/table styles/tab colours), theme XML build/parse
  src/lib/sheet-theme-xml.ts, 9 sheet.* procedures auto-MCP incl.
  .thmx export/import (src/server/sheet-theme-file.ts), Themes
  sidebar section EN/CS/SK, theme preserved across Univer snapshots,
  xlsx round-trip via xl/theme/theme1.xml zip overwrite on export +
  JSZip read on import. Stacks on slice 16 (unmerged).
  6 parity boxes flipped (167 checked / 687 open).
- 2026-12-27: Document parity §5 Design complete (20 boxes, 163 checked /
  626 remain): `PageSetup.design` model + pure engine
  `src/lib/document/design.ts` (8 themes, 10 colour sets, 6 font pairs,
  effects/style/spacing sets, watermark + page background/border,
  derived style overrides, .thmx OOXML XML round-trip, saved-theme
  library, CSS variables, Typst clauses with print-background gating
  and first-page border counter gate), Design bar with galleries/live
  previews/custom colours+fonts/.thmx browse+export (jszip), editor
  page background/watermark/border overlay + `--doc-*` variables,
  set-as-default seeding new untitled documents, server
  `document.design.*` auto-MCP, EN/CS/SK strings. Verified unit
  14/14 + i18n parity, real Typst compile (gradient + diagonal
  watermark + double first-page border). Partials: picture
  watermark/background and texture/pattern export as fill colour
  (image bytes stay in document state), art border exports dotted.

- 2026-12-27: Code-quality split `src/server/video.ts` (1788 → 29-line
  barrel) one function per file into `src/server/video/` (31 files:
  probe/pipeline/segments/snapshots/storyboard/session/router/HTTP
  handler; `run` renamed `runVideoCommand`). Public API and 157
  procedure names/order identical to main (diffed live); new helper
  unit tests 4/4; Biome error-level clean on touched files.

- 2026-12-27: console fixes — `animateOnHover` is an AnimatedIcon
  wrapper prop; PanelIcon must not spread it into the static
  lucide-react pack (unknown DOM prop warning). Layout save 409
  (stale `baseUpdatedAt`) recovers silently via
  `saveWithConflictRetry` (re-read base, bounded retry) instead of
  surfacing a sync conflict.
- 2026-12-27: Setup readability fix (Patrik: unreadable): card
  28rem -> 34rem, title 18px, labels 15px, hints 14px/1.5 in new
  --setup-hint-foreground (80% foreground) instead of 12px muted;
  bigger chips/padding, dialog type bumped to match.
- 2026-12-27: Setup simplified (Patrik: ugly nested card, too much
  text): checklist is a flat list (transparent --setup-* defaults),
  dialog header/description and duplicate attention details removed,
  single-line steps, hint only on the next step, short labels.
- 2026-12-27: Music slice 38 dynamic mixes: pure engine
  (`music-dynamic-mixes.ts`) — daily/weekly day/week-seeded affinity,
  on-repeat, repeat-rewind, discover (unplayed + external candidates),
  release radar (followed), blend (two taste profiles, fair
  alternation), time capsule/decade, mood from audio features,
  smart shuffle seed; `music.dynamicMix*`/`tasteProfile`/
  `saveDynamicMix` auto-MCP, Mixes section, EN/CS/SK.
  8 boxes flipped (322/166).

- 2026-12-27: Music slice 39 library sources & ingestion: pure `music-library-sources` engine (10-kind catalogue, junk-tolerant source records with credentials never retained, ingest classification, incremental/full manifest scan diff, watch-event debounce coalescing, scan progress/ETA, chunked resumable-upload plan, Subsonic/Jellyfin/WebDAV/S3/SMB config validation with endpoints + redaction, viewer/player/editor share access + isolation), `music.librarySourceCatalogue/classifyIngest/planLibraryScan/watchPlan/scanProgress/uploadPlan/validateRemoteSource/libraryShareAccess` auto-MCP, Music → Sources sidebar section with drag-and-drop import; unit 9/9, smoke ok; 8 parity boxes flipped (330 checked / 158 open). Live remote mirror/watcher/chunk transport remain stated partials.

- 2026-12-27: Music slice 40 lyrics depth: pure `music-lyrics-depth` engine (A2 enhanced word-tag LRC parse with metadata/offset, karaoke active-word progress, USLT/SYLT/LYRICS/©lyr embedded extraction, sidecar `.lrc` naming/validation, translation alignment with coverage, Cyrillic/Greek romanisation + script detection with CJK honesty, availability badge, snippet card, LRC serialise + tag/sidecar save plan), `music.parseLyrics/embeddedLyrics/sidecarLyrics/alignLyricsTranslation/romaniseLyrics/lyricsAvailability/shareLyricSnippet/planLyricsSave` auto-MCP, Music → Lyrics sidebar section, EN/CS/SK; unit 9/9, smoke ok; 8 parity boxes flipped (338 checked / 150 open). Vocal reduction/stem separation and mini-player lyrics remain open.
- 2026-12-27: Music slice 41 podcast depth: pure `music-podcast-depth` engine (Podcasting 2.0 chapters, SRT/VTT/JSON transcripts + folded search, retention/auto-download plans with reasons, episode queue, speech parameters, audiobook plan), 8 `music.*` auto-MCP procedures, Podcasts depth section EN/CS/SK; unit 6/6, smoke ok; 5 parity boxes flipped (343 checked / 145 open). Auto-download/retention transport remains open.

- 2026-12-27 music slice 42: radio depth — seeded song/artist/genre/mood radio (artist spacing, endless refill), ICY artwork lookup, recording-plan validation; parity 347/141.
- 2026-12-28: Image slice 36 retouching & repair verification (§51):
  spot healing proximity/create-texture/content-aware scoring,
  healing diffusion + aligned source, patch transparent/adaptation,
  content-aware move/fill candidates, clone stamp transform/sample
  modes/overlay, red eye, blur/sharpen/smudge, dodge/burn
  protect-tones + airbrush, sponge vibrance, dust/despeckle/reduce
  noise, sampling/output targets + remove-after-stroke state;
  `image.retouch*` auto-MCP (398 image tools), Retouching & repair
  verification panel section (EN/CS/SK strings), probes 12/12, unit
  tests 12/12. Compound boxes 0/724.
- 2026-12-28: Image slice 37 history, undo & snapshots verification
  (§52): pure generic history machine (labelled stacks, clamped jump,
  toggle vs step, cap eviction, non-linear branch, visibility toggle,
  snapshot kinds/rename/delete/restore, auto-first/snapshot-on-save,
  new document/duplicate state, history + art-history brush source,
  purge reclaim estimate, edit log, persistence + legacy
  normalisation); `image.history*` auto-MCP (403 image tools),
  History, undo & snapshots verification panel section (EN/CS/SK
  strings), probes 12/12, unit tests 14/14. Compound boxes 0/736.
- 2026-12-27: UX phase 51 form-error adoption wave 9 (docs/plans/ux-phase51.md): Code untitled Save as, Diagram rename and Image preset create group gain required markers, inline + summary errors and focus-to-first-error; Enter and button share one submit, no silent disabled/no-op. Also split fused imports in EditorPanel/FlowPanel and the fused form-adoption test file. Unit tests form-adoption 15/15.
- Code quality: `src/server/github.ts` (2277 → 11) split into
  `src/server/github/` (client/run-github/inputs/mappers + 9 procedure
  groups in original order, 61 procedures identical); migration barrel,
  importers untouched. Helper unit tests 4/4, github-smoke 64/64.
- 2026-12-27 code-quality: `src/server/github-wiki.ts` (547) split one function per file into `src/server/github-wiki/` (17 files, migration barrel, procedure names/order identical 6, helpers renamed descriptively); new unit tests 4/4, github-smoke wiki wiring updated to split files.
- 2026-12-27: Canonical todo is now a table (#/Item/Section/Priority/Active/Branch/Related/Status, rows 1–100) at `.agents/TODO.md`, symlinked at root as `PLAN.md`; AGENTS rule updated same-change.
- 2026-12-27: Settings menu + shortcut chips polish: `ShortcutChips` (pure `splitShortcutLabel`, unit-tested) renders per-key chips in dropdown/menubar/context shortcuts, account Settings item, command palette, tooltips and shortcut sheet; new adjustable `--kbd-border/shadow/gap/chord-gap`, `--menu-shortcut-gap/border-color`, `--account-menu-width` theme vars (registry + usage index regenerated), coordinating with shell compact polish (account rows already compact on main).
- 2026-12-27 VS Code colour keys batch (§29): extracted
  `VSCODE_COLOR_MAP` to `src/lib/vscode-color-map.ts`, expanded
  35 -> 107 keys (activity bar/badge, sidebar, editor/find, tabs,
  panel/status/title bars, list, input/button/badge, scrollbar,
  terminal + 16 ANSI, diff, menu/notifications/quick-input/
  breadcrumb, git decorations, global); VS Code profile colour
  layer gained exact Dark Modern ANSI/diff/menu-separator/link/
  activity-bar-active values; unit tests 5/5
  (`tests/unit/vscode-color-keys.test.ts`: every mapped var real in
  index.css + set by profile, import conversion). 73 §29 boxes
  flipped where exact; mapped-but-shared and no-var keys annotated
  open. Parity 170 -> 243 checked / 408 open.
- 2026-12-27 VS Code commands batch 2 (§30, plan
  `docs/plans/vscode-commands-batch2.md`): general editor-action bus
  (`src/lib/editor-actions.ts`, panel-keyed Monaco runners, unknown
  actions decline), 19 editor commands registered canonically under
  their Monaco/VS Code ids, `runToolbarAction(panelId, …)` +
  `file.save-all`, sidebar show-view commands, fullscreen +
  activity-bar toggles, settings JSON/keybindings/profiles deep
  links; 10 new workbench aliases + VS Code profile keymap entries
  (f11, mod+shift+f, shift+alt+f, f2/f12/f8, …). No-handler commands
  (debug/tasks/extensions/git stash-merge-checkout) stay out.
  Unit tests 8/8 (editor-actions + command-aliases). 29 §30 boxes
  flipped. Parity 243 -> 272 checked / 379 open.
- 2026-12-27 VS Code commands batch 3 (§30, plan
  `docs/plans/vscode-commands-batch3.md`, stacked on next8): general
  panel activation history (`src/lib/panel-history.ts`, capped
  back/forward, shell-recorded), gotoLine/quickOutline editor
  actions, search show/show-replace canonicals (SearchView replace
  row reveal+focus), terminal.new/window.new/window.close,
  focus-first-group + move-panel-to-secondary-sidebar layout
  commands, git branch/checkout toolbar delegation, openRecent →
  frecency palette; 15 new aliases + VS Code profile keymap
  (mod+g, mod+shift+o/h, mod+1, ctrl+-). No-handler commands
  (debug/tasks/extensions/snippets/sync/updates/open-folder/git
  stash-merge/workspace symbols) stay out. Unit tests 11/11
  (panel-history + command-aliases + editor-actions). 15 §30 boxes
  flipped. Parity 272 -> 287 checked / 364 open.
- 2026-12-27 VS Code editor options depth (§5, plan
  `docs/plans/vscode-editor-options.md`, stacked on next9): general
  `editor.wordWrap` enum (legacy booleans resolve) + wordWrapColumn/
  wrappingIndent, lineNumbers modes, glyphMargin, overviewRuler,
  renderLineHighlight, cursorWidth, minimap side/scale/slider +
  enabled, unicodeHighlightInvisible, guidesBracketPairsHorizontal,
  scrollBeyondLastColumn, dragAndDrop — pure resolver
  (`resolveEditorSettingsOptions`) into `useMonacoOptions` for every
  Monaco surface; EditorPanel bool overrides removed. Settings schema
  + defaults + theme-managed keys + VS Code profile layout data.
  Unit tests 7/7 editor-settings-options. 9 §5 boxes flipped.
  Parity 287 -> 296 checked / 355 open.
- 2026-12-27 VS Code git stash + merge (§30, plan
  `docs/plans/vscode-git-stash-merge.md`, stacked on next10):
  general `git.stashList/Push/Pop/Apply/Drop` + `git.merge`
  procedures (host-gated, local + SSH host argv, auto-MCP, pure
  `parse-stash-list`), Source Control stash/merge dialogs +
  stash-pop menu item (EN/CS/SK), canonical commands delegating to
  panel toolbar actions, VS Code aliases `git.stash`/`git.merge`.
  Unit tests parse-stash-list 2/2 + command-aliases + i18n-parity
  10/10 combined. 2 §30 boxes flipped. Parity 296 -> 298 checked /
  353 open.
- 2026-12-27: VS Code next12 Explorer file nesting: general
  `explorer.fileNesting.enabled/patterns/expand` (theme-managed,
  VS Code default patterns, profile ships VS Code defaults), pure
  `nest-explorer-entries.ts` + twistie parent rows in FileTree;
  parity 298 -> 302 checked / 349 open.
- 2026-12-27: VS Code next13 settings batch 2 (§28, plan
  `docs/plans/vscode-settings-batch2.md`, stacked on next12): general
  `files.associations` (pure `match-file-associations`, editor
  resolution picker > association > detected), `files.encoding`
  (utf8 = server detection, else forced default decoding),
  `window.titleBarStyle` custom/native, `workbench.editor.showTabs`
  multiple/single/none (`data-show-tabs` CSS), `git.autofetch` +
  `git.autofetchPeriod` (silent interval fetch while Source Control
  mounted). All theme-managed, VS Code profile ships VS Code
  defaults. Unit tests 10/10 vscode-settings-batch2. Parity
  302 -> 307 checked / 344 open.
- 2026-12-27: VS Code next14 settings batch 3 (§28, plan
  `docs/plans/vscode-settings-batch3.md`, stacked on next13): general
  `workbench.panel.alignment`, `workbench.preferredDark/LightColorTheme`
  (auto-detect publishes `data-preferred-color-theme`, name implies mode),
  `workbench.editor.editorActionsLocation`, `terminal.integrated.tabs.enabled`,
  `files.hotExit` (off prompts on leave with dirty editors). All
  theme-managed, VS Code profile ships VS Code defaults. Unit tests
  5/5 vscode-settings-batch3. Parity 307 -> 313 checked / 338 open.
- 2026-12-27: VS Code next15 colour keys batch 2 (§29, plan
  `docs/plans/vscode-color-keys-batch2.md`, stacked on next14): 18 keys
  that only resolved through shared vars get dedicated general theme
  vars + CSS consumers + registry entries + exact Dark Modern profile
  values (scrollbar hover/active, editorGroupHeader tabs, panelTitle,
  sideBarSectionHeader, list selection/focus, input
  background/placeholder, selection.background, errorForeground);
  stock defaults alias the replaced vars. Unit tests 6/6
  vscode-color-keys. Parity 313 -> 331 checked / 321 open.
- 2026-12-27: VS Code next16 colour keys batch 3 (§29, plan
  `docs/plans/vscode-color-keys-batch3.md`, stacked on next15): 14 keys
  that only resolved through shared vars get dedicated general theme
  vars + consumers + registry entries + exact Dark Modern profile
  values (list highlight, button hover, menu/quick-input selection,
  notification centre header, breadcrumbs, tree indent guides, six
  gitDecoration colours wired into Explorer names/badges, replacing
  hardcoded emerald/amber utilities); stock defaults alias the replaced
  vars; also repaired a fused comment fragment in the light CSS block.
  Unit tests 7/7 vscode-color-keys. Parity 331 -> 345 checked / 306 open.
- 2026-12-27: VS Code next17 colour keys batch 4 (§29, plan
  `docs/plans/vscode-color-keys-batch4.md`, stacked on next16): 18
  editor-surface keys get dedicated general theme vars + Monaco
  consumers (palette fields replace inline derivations in
  build-monaco-theme / build-monaco-widget-colors) + registry entries +
  exact Dark Modern profile values (inactive selection, word highlight,
  whitespace, active indent guide, bracket match, error/warning/info,
  gutter + change bars, minimap + slider, hover/suggest widgets);
  stock defaults alias the replaced derivations. Unit tests 8/8
  vscode-color-keys. Parity 345 -> 363 checked / 288 open.
- 2026-12-27: VS Code next18 colour keys batch 5 (§29, plan
  `docs/plans/vscode-color-keys-batch5.md`, stacked on next17): the
  seven §29 keys with a live consumer get dedicated general theme vars
  + registry entries + exact Dark Modern profile values — Monaco
  find-toggle/peek/merge headers via palette fields replacing inline
  derivations in build-monaco-widget-colors, and
  titleBar.inactiveBackground via a general window-activity stamp
  (html[data-window-active] from TitleBar focus/blur) painting
  --titlebar-inactive-background; stock defaults alias the replaced
  derivations. Remaining §29 keys (statusBar debugging/no-folder,
  debugToolBar, testing icons, chart.line, contrastBorder) stay open
  until their surfaces exist. Unit tests 9/9 vscode-color-keys,
  i18n-parity 3/3. Parity 363 -> 370 checked / 281 open.
- 2026-12-27: VS Code next19 settings batch 4 (§28, plan
  `docs/plans/vscode-settings-batch4.md`, stacked on next18): six more
  §28 keys as general theme-managed workspace settings with VS Code
  defaults in the profile layer — files.watcherExclude (live-watch
  client drops matching change paths before invalidating Explorer /
  Source Control), workbench.welcomePage.walkthroughs.openOnInstall
  (gates first-run welcome extras), telemetry.telemetryLevel
  (off/error/crash/all + telemetryAllows predicate; no sender yet),
  update.channel, extensions.autoUpdate and
  extensions.ignoreRecommendations (resolved + published as data
  attributes; no updater/extension host yet, annotated in parity).
  Remaining §28 keys stay open until their surfaces exist (product
  icon theme, git blame decoration / parent-folder repos, debug,
  workspace trust, port forwarding, inline chat, simple dialog).
  Unit tests 5/5 vscode-settings-batch4, i18n-parity + settings
  defaults green. Parity 370 -> 376 checked / 275 open.
- 2026-12-28: VS Code next20 commands batch 4 (§30, plan
  `docs/plans/vscode-commands-batch4.md`, stacked on next19): seven
  more §30 commands with real handlers — view.extensions (Settings
  language-servers tab), files.openFolder (Explorer + repo/workspace
  picker via dockflow:open-folder), tasks.runTask (package.json
  scripts + .vscode/tasks.json parsed purely, dynamic palette
  commands running in the terminal), configureSnippets
  (.vscode/dockflow.code-snippets opened/created, Monaco snippet
  completions scope-filtered), sync.configure (Settings sync state),
  checkForUpdates (update.channel + server health + version),
  showAllSymbols (server definition search, dynamic palette
  commands, reveal-line). General mechanisms: palette open-with-query
  and replaceable dynamic command groups. EN/CS/SK strings. The
  seven debug commands stay open (no debug-adapter surface). Unit
  tests 6/6 vscode-commands-batch4, command-aliases + i18n-parity
  green. Parity 376 -> 383 checked / 268 open.
- 2026-12-27: strict-plus exactOptionalPropertyTypes slice 9
  (stacked on slice 8): scripts chunk 12 -> 0 diagnostics measured
  with single-threaded chunked tsc (full-tree/panels/tests chunks
  OOM under parallel load); tests/acceptance chunk 0. Fixes: shell
  layout v8 check, image scripting imports from owning module,
  music fixture completion, webhook closure snapshot. Baseline held
  at 347 pending a quiet-tree full measurement.
- 2026-12-27: Dockflow profile floating-window setup unified with macOS/Windows as layer data (rounded corners already shared; added custom window controls, scale minimise, minimise-into-icon, liquid-glass material) and the shared default titlebar now places window-controls + window-title for every profile (controls render only when a profile enables them). Regression tests in theme-stack + shell-layout.

- 2026-12-28 Remote host-shell: per-host authMethod (agent/identity-file/keychain-key/keychain-password) + credentialItemId, in-memory credential session (15m TTL, temp 0600 key/askpass), per-host terminal hostId, Remote UI auth+keychain picker+Shell. db:push additive on merge.
- 2026-12-27 styling (Annie relay): window controls + shared tooltip
  production polish — tooltip background/foreground/border/shadow/
  line-height/gap/arrow/shortcut-chip are registered `--tooltip-*`
  vars (hardcoded inverted colours + kbd classes removed from
  `ui/tooltip`/`Tip`); window discs gain inset border/highlight
  shadow, active press scale/filter, focus ring and shell-spacing
  cluster padding as registered `--window-control-*` vars (Windows
  preset stays flush/shadowless as data). Theme-var usage index
  regenerated (517 vars). Headless screenshot-verified on worktree
  dev (macOS layout seed, tooltip + shortcut chip, 0 pageerrors).

- Slide parity slice 4 (§1 File/Backstage): properties/final/pin in deck model, PPTX core-properties round-trip, presentations.info/inspect/clean/setPinned/clearRecent/rename/saveAs/exportPdf (auto-MCP), server PDF export, mark-final server enforcement, File section in inspector, AutoRecover snapshots. Parity 23→31 checked / 565 open. slide-smoke + slide-file unit 5/5.
- Slide parity slice 5 (§2.1 Clipboard + §2.2 thumbnails): clipboard engine (`src/lib/slide-clipboard.ts`), Paste Special modes, paste options + default mode, Format Painter (lock/Esc), clipboard pane (24-item history, paste/clear all), copy as picture (SVG), Ctrl-drag copy, cross-app text/HTML/image paste, thumbnail Ctrl/Shift multi-select + block drag + context entry, slides between presentations with destination-theme remap; server `presentations.paste`/`clipboardProbe` (auto-MCP). Parity 31→39 checked / 557 open. Unit 9/9, slide-smoke ok.
- Slide parity slice 6 (§2.3 Font): character-format model fields (baseline/highlight/spacing/caps/effects/kerning/ligatures/number forms/stylistic sets), pure `src/lib/slide-font.ts`, Font inspector section + Font dialog, Ctrl+]/[ size ladder, missing-font substitution warning, Format Painter carries character format; server `presentations.fontCatalogue`/`missingFonts`/`applyCharacterFormat`/`changeCase`/`clearFormatting`/`stepFontSize` (auto-MCP); PPTX baseline/spacing/highlight/shadow/glow/outline export + baseline/spc/cap/highlight import. Parity 39→52 checked / 544 open. Unit slide-font 6/6, slide-smoke ok.
- Slide parity slice 7 (§2.4 Paragraph): paragraph model fields (list type/levels, bullet char/colour/size/indent/picture, number style/start/custom format, spacing, direction, columns, indents, tab stops, AutoFit, wrap, margins, RTL), pure `src/lib/slide-paragraph.ts`, Paragraph inspector section + dialog + ruler, Ctrl+L/E/R/J, Tab/Alt+Shift+arrow levels; server `presentations.paragraphCatalogue`/`listMarkers`/`applyParagraphFormat`/`setListLevel` (auto-MCP); PPTX per-paragraph runs (buChar/buAutoNum/lvl) + XML injection (columns/distributed/tabLst/indents/buClr/buSzPct) and import parsing; decodeXml numeric entities. Parity 52→66 checked / 530 open. Unit slide-paragraph 9/9, slide-smoke ok.
- 2026-12-27: Slide parity slice 8 (§2.5 Drawing): 100+ shape gallery
  by category with search + recently used, Quick Styles, fill
  (solid/gradient/picture/texture/none), outline (dashes/cap/join/
  arrows), effects (shadow/reflection/glow/soft edges/bevel/3-D),
  align/distribute/rotate/group/regroup, selection pane, Shift-click
  multi-select, free-rotate handle; `presentations.shapeGallery`/
  `insertShape`/`applyShapeStyle`/`arrangeShapes` auto-MCP; PPTX
  prst/gradFill/dash/cap/join/arrowheads/effectLst/scene3d
  round-trip in slide-smoke. 11 parity boxes flipped (77/519).
- 2026-12-27: Slide parity slice 9 (§2.6 Editing): find/replace
  engine (`src/lib/slide-editing.ts`, shapes/tables/notes, match
  case/whole word, replace one/all), Editing inspector section with
  results navigation + canvas highlighting, context-aware Select All /
  Select Objects, labelled undo history dropdown + Repeat (F4/Ctrl+Y),
  spellcheck as-you-type toggle, AutoCorrect (capitalisation, two
  initial capitals, days, replace-as-you-type table + user entries +
  exceptions, smart quotes/dashes/ellipsis/symbols), AutoFormat
  (bullets/numbering/fractions/ordinals/hyperlinks), smart cut/paste
  spacing, drag text move/copy, double/triple-click word/paragraph
  selection; `presentations.findText`/`replaceText`/`autoCorrect`/
  `editingCatalogue` auto-MCP. 9 parity boxes flipped (86/510).
  Unit slide-editing 10/10, slide-smoke ok.
- 2026-12-27: Slide slice 10 Insert §3.1 (plan `docs/plans/slide-insert.md`):
  New Slide entry, table grid picker + dialog, Draw Table (drag border,
  divider clicks, eraser, unequal col/row geometry in model + PPTX),
  embedded spreadsheet with formula evaluation (PPTX computed table,
  OLE open), pictures multi-select aspect-fit, built-in licence-safe
  stock catalogue, Openverse CC online search (Bing needs-key stated),
  icons-as-pictures (cloud open), screenshot + screen clipping, photo
  album builder, picture placeholder + replace keeping crop/format
  (crop/filters/frame in model, canvas + PPTX srcRect round-trip);
  `presentations.insertCatalogue`/`insertTable`/`insertPicture`/
  `photoAlbum`/`onlinePictures` auto-MCP. 11 parity boxes flipped
  (97 checked / 499 open). Unit slide-insert 9/9, slide-smoke ok.
- 2026-12-27 integration verify 5 (ratchet reduction): ambient
  declarations for clipper2-wasm + wisp-js (`src/untyped-packages.d.ts`)
  and boolean `inert` remove 6 of 7 `@ts-expect-error` (only the Bun
  WS-upgrade fetch remains); palette classes 39→5 via semantic
  success/warning/destructive vars (remaining 5 are paper/content
  colours in Document/Slide/PDF previews); AGENTS.md parity enumeration
  pruned to pointers (468→449 lines). Baselines shrunk to match
  (tsExpectError 4→1, paletteColorClasses 11→5, agentsMdLines 460→450)
  — tier-3 gate/baseline edits flagged for Patrik review on merge.
- 2026-12-27 integration verify 5 results: `verify.ts --quick` 71 pass /
  6 fail (lint, typecheck OOM 137 under load, ratchets, coverage,
  knip, image smoke). Fixed fresh: duplicate `useSetting` import in
  ShellLayout (lint error-level now clean), 6 knip dead exports covered
  by unit tests (appearance stack ops, search labels, metadata merge —
  which exposed and fixed genre-patch being ignored), image-smoke
  document-health assertion used a stale pre-develop layer count
  (smoke now all-ok, knip 60 baseline / 0 fresh). Remaining:
  typecheck OOM under parallel load, coverage unit run failing under
  coverage+load (plain unit step passed; coverage itself 83.62% lines /
  84.96% functions, above floors), ratchets biomeIgnore 132/93 and
  god-files (maxFileLines 6402/2236, filesOver800 105/31,
  filesOver1200 36/12) pre-existing. Full verify (build/bundle/
  headless) not run — load.
- 2026-12-27 integration verify 5 (main sync): typecheck on merged main
  surfaced 59 syntax errors from merge fusions — eaten `import {`
  openings (App, ShellLayout, SourceControl, github code/refs,
  FlowPanel, VideoPanel), NumericInput adoption leaving old raw inputs
  fused into new controls (DocumentHeaderFooterBar, refs,
  settings-actions, VideoTransport jump fields), fused duplicate
  describe/test openings in 3 unit files, missing commas in
  profiles/macos/color.json, duplicate `fail`/object keys, and the
  dead pre-extraction ShellLayout edit panel (PaletteItem/Inspector/
  RegionVisibility/EditPanel, superseded by lazy ShellEditPanel)
  removed. Repaired files biome error-level clean; the 3 unit files
  pass (38 tests). Full tsc still OOMs under parallel load (137).

- 2026-12-28: Video parity slice 39 audio codecs & tracks (§4):
  18-family catalogue (AAC/HE-AAC, MP3/MP2, Opus, Vorbis, FLAC, ALAC,
  AC-3/E-AC-3, DTS/DTS-HD MA/DTS:X status, TrueHD/Atmos status, PCM,
  ADPCM, WMA, RealAudio status, AMR, GSM, Speex), sample-format
  bit-depth/float classification, direct-vs-transparent-transcode
  plan, mono→7.1 layout + ITU downmix coefficients, track labels +
  language-preference/default selection, audio disable wired
  (`audioStream: -1`, toolbar None), external-audio delay +
  ReplayGain plans, passthrough status; `src/lib/video-audio-codecs.ts`,
  `video.audioCodecsCatalogue/audioCodec*` auto-MCP (7 procedures),
  Audio codecs sidebar section, EN/CS/SK; parity 367/107 → 378/96
  (11 boxes; seamless switch + external-audio transport partial);
  unit 9/9 new + i18n-parity, smoke check added.
- 2026-12-27: UX phase 53 form-error adoption wave 11
  (`docs/plans/ux-phase53.md`): GitHub team dialog and Actions
  secret/variable forms gain visible labels, required markers,
  inline + summary errors, focus-on-first-error, Enter submit for
  team; unfused leftover `<Input type="number">` tag in
  settings-actions (broke parsing on main). Wiring pins in
  form-adoption tests (16/16).

- 2026-12-28 explorer header fix: stacked section title = workspace label (no duplicate Explorer), files.list/remoteList report symlink + tree link marker, account stack border separator, status-bar elements shrink-0/overflow-visible, tree bottom padding, compact-folder aria-label.
- 2026-12-28: Patrik's Dockflow messages recorded verbatim in
  `.agents/requests/` (one file per day, format in its README; skill
  `record_dockflow_requests`); binding rule added to AGENTS.md,
  Stack paragraph rewrapped to offset lines (475 -> 467, ratchet 460
  still pre-existing red).

- 2026-12-27: Slide slice 11 Draw (§4): ink shape kind + points
  (pressure/tilt/time), pure `src/lib/slide-ink.ts` (simplify, stroke/
  point erase, lasso, recognise line/rect/ellipse/triangle, replay,
  ruler snap), canvas draw overlay + Draw inspector section, PPTX
  custGeom export/import round-trip; verified `scripts/slide-smoke.ts`.
  12 parity boxes flipped (110 checked / 487 open).

- 2026-12-27: Slide slice 12 Illustrations + Links (§3.2/§3.3):
  icon shape kind + 36-icon categorised library (search/recolour,
  PPTX SVG round-trip), SmartArt shape + 16 layouts/8 categories
  (editable items, PPTX preset-shape export), 18-type chart gallery
  (15 canvas-rendered; stock/surface/map status §15) + data-grid
  editor, hyperlink kinds web/email/slide/file/new-document/
  bookmark/custom-show + ScreenTip (PPTX tooltip), action settings
  recorded never executed, Slide/Section/Summary Zoom present
  jump/return; `presentations.illustrationsCatalogue`/
  `insertIllustration`/`chartData`/`linkResolve` auto-MCP.
  11 parity boxes flipped (120 checked / 476 open).
  Unit slide-illustrations 7/7, i18n-parity 3/3, slide-smoke ok.
- 2026-12-27: Slide slice 13 Comments + Text (§3.4/§3.5, plan
  `docs/plans/slide-comments-text.md`, stacked on slice 12):
  comment threads (slide/object/text-range anchors, reply,
  resolve/reopen, delete, counts), horizontal/vertical text boxes,
  Header & Footer resolution (fixed/auto date, footer, number,
  don't-show-on-title, notes/handout variants), 12 WordArt styles,
  date/time + slide-number fields (calendars/languages), OLE record
  never executed, equation gallery/structures + linear→professional
  (ink status-only), symbol subsets/code/recents, emoji search;
  `presentations.commentsTextCatalogue`/`commentOp`/
  `insertTextObject`/`fieldRender` auto-MCP.
  12 parity boxes flipped (132 checked / 464 open).
  Unit slide-comments-text 6/6, i18n-parity 3/3, slide-smoke ok.
- 2026-12-27: Slide slice 14 Media (§3.6, plan
  `docs/plans/slide-media.md`, stacked on slice 13):
  video/audio/cameo shapes, device + YouTube/Vimeo/direct online
  insert (unsafe refused), stock catalogue/search status-only,
  record audio + screen recording, playback controls, trim/fade,
  poster image/reset, playback options plan, WebVTT captions,
  alt text, GIF insert, SVG convert to shapes, linked/embedded
  inventory + break link; `presentations.mediaCatalogue`/
  `insertMedia`/`mediaOp` auto-MCP; PPTX addMedia.
  9 parity boxes flipped (141 checked / 455 open).
  Unit slide-media 4/4, i18n-parity 3/3, slide-smoke ok.

- 2026-12-27 Slide slice 15 Design: 12-theme gallery + custom themes,
  .thmx/.potx browse (server unzip/theme-XML parse) + save, colour/font/
  effect/background variants, 12 theme colours, slide-size presets +
  custom/orientation/maximize-fit, Format Background solid/gradient/
  picture/texture/pattern, hide background graphics, reset, theme scope
  selected vs all, rule-based Design Ideas; `presentations.designCatalogue`/
  `designOp`/`importTheme` auto-MCP. 17 parity boxes flipped
  (158 checked / 438 open). Unit slide-design 7/7, i18n-parity 3/3.

- 2026-12-28 Slide slice 16 Transitions (§6, plan
  `docs/plans/slide-transitions.md`, stacked on slice 15):
  Subtle 12 + Exciting 24 gallery, per-kind Effect Options,
  preview/auto-preview, sound (synthesised built-ins/custom/loop),
  apply all/section, remove, Transition Painter + lock, thumbnail
  star + sorter label, Morph pairing, reduced-motion fallback;
  `presentations.transitionsCatalogue`/`transitionOp` auto-MCP;
  PPTX DrawingML all kinds + Morph p14 extension + sound.
  8 parity boxes flipped (166 checked / 430 open).
  Unit slide-transitions 4/4, i18n-parity 3/3, slide-smoke ok.

- 2026-12-28 Slide slice 17 Animations (§7, plan
  `docs/plans/slide-animations.md`, stacked on slice 16):
  Entrance 47 + Emphasis 26 + Exit 47 + Motion Paths 21 catalogue
  with tiers/search, multiple effects per object (legacy single
  mirrored), Animation Pane click groups + numbered tags, effect
  options/timing/enhancement/triggers, Animation Painter + lock,
  motion-path point editing/reverse/close/lock, preview,
  present click-step playback; `presentations.animationsCatalogue`/
  `animationOp` auto-MCP; PPTX preset timing round-trip.
  24 parity boxes flipped (190 checked / 406 open).
  Unit slide-animations 8/8, i18n-parity 3/3, slide-smoke ok.

- 2026-12-28: Slide slice 18 Slide Show (§8): setup/custom shows/sequence/rehearse/presenter/pointer ink/captions; `presentations.showCatalogue`/`showOp` auto-MCP; 212 checked / 385 open.

- 2026-12-28: Slide slice 19 Record (§9, plan `docs/plans/slide-record.md`, stacked on slice 18): studio camera/mic/notes/teleprompter, per-slide narration retake/clear + timings, timed ink, pause/resume/advance, captions from transcript + cue edit, video export quality/format/use-timings/seconds-per-slide with cameo overlay + progress/cancel, screen recording, audio insert; `presentations.recordCatalogue`/`recordOp` auto-MCP; 11 parity boxes flipped (223 checked / 374 open). WMV encode, Stream publish, server transcription partial.
- 2026-12-27: Repository parity slice 47 comment minimize/hide
  (`docs/plans/github-comment-minimize.md`): pure classifier/state
  engine (`src/lib/github-comment-minimize.ts`), GraphQL
  minimizeComment/unminimizeComment procedures (auto-MCP), minimized
  state in issue/PR/review detail via batched `nodes(ids:)`
  Minimizable fetch and discussion detail directly, shared
  `CommentMinimize` collapsed rendering with peek + reason picker,
  EN/CS/SK. Parity stays 171/5 (remaining boxes have no GitHub API).
- 2026-12-28: Document §11 content controls (plan
  `docs/plans/document-content-controls.md`): pure engine
  `src/lib/document/content-controls.ts` (10 kinds, properties,
  repeating section, group lock propagation, in-model XML mapping
  both ways, protection interplay via `review.ts` canEdit, Typst
  marker round-trip), inline atom node view + Content Controls bar
  (insert gallery, properties, design mode, XML mapping pane,
  EN/CS/SK), protection `filterTransaction` plugin (form-filling:
  only control values + legacy form field results change),
  `document.contentControls.*` auto-MCP. 3 parity boxes flipped
  (307 checked / 482 open on dev; 320/469 built); box 720 legacy
  form-field protection built + unit-tested, stays open pending
  live-editor verification. No new deps, no schema change.
- 2026-12-28: Sheet slice 15 Home Styles cell styles core
  (`docs/plans/sheet-cell-styles.md`): built-in gallery catalogue
  (Good/Bad/Neutral, Data and Model, Headings/Title/Total,
  Currency/Percent/Comma, Accent1-6 + tints), apply/modify/
  duplicate/delete, new style from selection, merge styles from
  another workbook (skip/overwrite/rename), sidebar gallery
  section, `sheet.cellStyle*`/`applyCellStyle`/`mergeCellStyles`
  auto-MCP, named-style definitions + assignments round-trip via
  OOXML styles.xml. Workbook-level assignments survive Univer via
  panel sidecar. 4 parity boxes flipped (116/738 in tree,
  130/724 built incl. slices 12-14).
- 2026-12-28: Document §11 content controls (plan
  `docs/plans/document-content-controls.md`): pure engine
  `src/lib/document/content-controls.ts` (10 kinds, properties,
  repeating section, group lock propagation, in-model XML mapping
  both ways, protection interplay via `review.ts` canEdit, Typst
  marker round-trip), inline atom node view + Content Controls bar
  (insert gallery, properties, design mode, XML mapping pane,
  EN/CS/SK), protection `filterTransaction` plugin (form-filling:
  only control values + legacy form field results change),
  `document.contentControls.*` auto-MCP. 3 parity boxes flipped
  (307 checked / 482 open on dev; 320/469 built); box 720 legacy
  form-field protection built + unit-tested, stays open pending
  live-editor verification. No new deps, no schema change.
- 2026-12-28: theme CI track — registered activitybar-start radius/width/label, stock `--min-target-size`, completed windows-xp foreground palette (contrast green), theme-stack smoke 7 profiles, palette/shell literals routed to theme tokens (ratchet baselines shrunk).
- 2026-12-28: Document §11 content controls (plan
  `docs/plans/document-content-controls.md`): pure engine
  `src/lib/document/content-controls.ts` (10 kinds, properties,
  repeating section, group lock propagation, in-model XML mapping
  both ways, protection interplay via `review.ts` canEdit, Typst
  marker round-trip), inline atom node view + Content Controls bar
  (insert gallery, properties, design mode, XML mapping pane,
  EN/CS/SK), protection `filterTransaction` plugin (form-filling:
  only control values + legacy form field results change),
  `document.contentControls.*` auto-MCP. 3 parity boxes flipped
  (307 checked / 482 open on dev; 320/469 built); box 720 legacy
  form-field protection built + unit-tested, stays open pending
  live-editor verification. No new deps, no schema change.
- 2026-12-28: Slide slice 20 Review (§10, plan `.agents/notes/plans/slide-review.md`, off dev): spelling ignore/add/change/AutoCorrect, thesaurus, statistics, accessibility checker + alt/reading-order fixes, Smart Lookup glossary/web, glossary translate selection/deck/insert, proofing language + detect, comments new/delete/prev/next/show, compare deck-JSON revisions accept/reject/end review, ink hide/delete, restrict editing blocked authors, proofing options, Editor scores, compatibility/inspect clean; `presentations.reviewCatalogue`/`reviewOp` auto-MCP; 10 parity boxes flipped (232 checked / 364 open). Built-in dictionary/glossary, Insights, PPTX compare, presence locks partial.

- 2026-12-28: Video chapters depth (§14 + §13 chapters list, rebased onto dev after slices 38+39 landed):
  chapter normalisation with issue report, navigation/menu/hotkey
  catalogue with conflicts, manual skip-marker editing (manual-wins
  merge, JSON export/import), combined scene index + thumbnail
  schedule, MKV edition selection + ordered-chapter virtual timelines
  (missing-segment gaps, virtual→source mapping), ffmetadata/WebVTT
  export/import; `src/lib/video-chapters.ts`, `video.chapters*`
  auto-MCP (13 procedures), Chapters sidebar section, EN/CS/SK;
  parity 378/96 → 382/92 (4 boxes; ordered segment-linking
  transport, DVD menu VM, audio fingerprint partial); unit 10/10 new,
  smoke check added.
- 2026-12-28: PCB slice 41 (§6 3D viewer models & presentation, plan
  `docs/plans/kicad-view3d-models.md`): server-side STEP AP203/AP214
  faceted/edge-loop + VRML97 parsers into triangulated meshes
  (`src/lib/kicad/step-model.ts`, `vrml-model.ts`, `model-mesh.ts`),
  model/enclosure scene kinds, paste boxes, presentation settings
  (lighting/shadows/reflections/background gradient/axes/bboxes,
  fast vs high-quality shaded — not raytraced), pan/flip/click-measure,
  cross-probe to footprint+symbol, filtered board STEP export with
  re-parse round-trip, VRML export corrected to KiCad mm convention,
  `kicad.view3d.model/resolveModel/enclosure/exportStep/crossProbe/
  presentation` auto-MCP. 7 parity boxes flipped (407 checked / 124
  open on dev; 428/103 built incl. merge-pending slices).
- 2026-12-28: VS Code blame exact key + i18n (plan `docs/plans/vscode-blame-exact-key-i18n.md`, branch `agent/annie2-vscode-blame-i18n` off dev; stacked original on next20 `agent/annie2-vscode-git-blame`): renamed `git.blameEditorDecorationEnabled` to exact `git.blame.editorDecoration.enabled`, Intl relative age + `editorBlameUncommitted` EN/CS/SK, repaired orphaned tail of workspace-setting-keys (union damage) + restored files.hotExit/watcherExclude keys. Parity counts unchanged 405/270. Note: dev union has pre-existing syntax damage (i18n cs/sk/en, resolve-files-encoding) blocking unit tests.

- 2026-12-28: Image slice 38 export extras (§1, plan
  `docs/plans/image-export-extras.md`): colour lookup tables baked
  from the visible adjustment stack (.cube/.3dl, size 2–64,
  mask/clip/blend warnings, .look status-only, .icc slice 29),
  Package/collect linked+embedded assets with manifest and fonts
  report (font files not copied), paths to Illustrator (.ai
  PDF-compatible + .eps); `src/lib/image-export-extras.ts`,
  `image.exportExtrasCatalogue/exportColourLookup/packageDocument/
  exportPaths` auto-MCP, panel section EN/CS/SK; unit 14/14 new,
  smoke block added; compound parity boxes stay unchecked.
  Slices 32–37 (§47–§52) already on dev; generators also numbered 35.
- 2026-12-28: Video OpenSubtitles user-setting (parity §7/§28 row 40):
  per-account API key + account saved server-side only
  (data/video-subtitle-provider, 0600, status booleans only, env
  fallback, no hardcoded key), Subtitles panel config + honest
  unconfigured state, EN/CS/SK. Unit 10/10; video-smoke blocked by
  pre-existing union corruption in src/server/video.ts:1878; live
  provider search/download not verified (no real key). Boxes stay
  unchecked.

- 2026-12-28: UX phase 56 form-error adoption wave 14
  (`.agents/notes/plans/ux-phase56.md`): CAD viewport named view,
  selection set and rename node gain visible labels, required
  markers, inline + summary errors (blank and missing selection
  explained in field order) and focus-on-first-error; missing
  `cadViewport` i18n keys added EN/CS/SK; silent-disabled submits
  115 → 112 measured; form-adoption 31/31, i18n-parity 4/4.
- 2026-12-28: UX phase 54 form-error adoption wave 12
  (`.agents/notes/plans/ux-phase54.md`): GitHub thread new
  label/milestone, Sheet custom theme name, Music artwork URL +
  genre rename gain visible labels, required markers, inline +
  summary errors and focus-on-first-error; silent-disabled submits
  107 → 102 measured; form-adoption unit tests 33/33.

- 2026-12-28: UX phase 55 form-error adoption wave 13
  (`.agents/notes/plans/ux-phase55.md`): Document open-by-path/URL
  and new style-set name gain visible labels, required markers,
  inline + summary errors and focus-on-first-error; silent-disabled
  submits 102 → 99 measured; form-adoption unit tests 35/35.
- 2026-12-28 styling/UX land wave: 28 P0 slices batch-landed via
  `agent/p0-ux-wave-land` (prompt/confirm dialogs, DatePicker,
  native-title→Tip, a11y names, focus ring, forced colours,
  colour-vision palette, contrast AA, scrollbars, truncation,
  tabular numbers, transient viewport caps, SearchView names,
  UX phase 56 forms, appearance/preferences, default layout,
  layout-editor tab, decorative chevrons, secondary sidebar,
  account submenu, theme-var gates, screenshot diff, geometry
  probe, shell compact, omnibar stacking, UX checklist audit).
  Union artefacts reconciled (TODO dedupe 72→44 rows, rows 88/196
  removed done, UX 28/182, styling 262/3); merge-artefacts clean,
  preflight PASS, changed unit tests 127/127, theme-drift ok.
  Excluded PR #546 (competing secondary-sidebar implementation,
  superseded by #551).
