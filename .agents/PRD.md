# Dockflow — Product Requirements Document

> **Self-maintaining.** Every change that adds/removes a panel or feature,
> changes a requirement, a status, or the roadmap updates this file **in the
> same change**. Statuses must be honest: `done` = implemented + verified in
> the live client, `partial` = implemented with named gaps, `planned` = not
> built. Never mark `done` for stubs. Architecture decisions go in
> `.agents/notes/adr/` (new ADR, supersede old ones — don't rewrite history).
> Working conventions/gotchas go in `.agents/AGENTS.md`. Office parity detail lives
> in `.agents/notes/parity/`. Run `bun run verify` before reporting work done.
>
> Last backfilled: 2026-12-27, from `.agents/AGENTS.md`, `README.md`, `TODO.md`,
> `.agents/notes/parity/*`, git history (scaffold 2026-12-27 → `48401ab`), and the
> code. Owner: Patrik. Dockflow is the ratified target product and
> name (Patrik 2026-12-28), licensed AGPL-3.0-only (`LICENSE` at repo
> root); the native shell lives in `apps/native/`.

## 1. Vision

One desktop-style workspace, built for anyone, that replaces the pile of
separate apps its user works in: code editor, file explorer, git/GitHub client, terminal, database
client, diagram editor, AI chat + coding agents, web browser, password/
passkey keychain, and office documents (Word/Excel/PowerPoint parity) —
all in a single dockable shell, all state synced per account, all heavy
processing on the server so the client is a thin frontend that can run
anywhere (browser tab today, Tauri native shell in `apps/native/`).
Current target (Patrik 2026-12-28): finish everything already started,
start nothing new, and land a `main` release with `dev` green and the
live client verified panel by panel.

The bar is not "a demo of each": each app aims at parity with the best
dedicated tool (VS Code, TablePlus, 1Password, Word/Excel/PowerPoint),
tracked feature-by-feature where that matters (`docs/parity/`).

## 2. Users

- **Primary today: Patrik** (Hradec Králové, Europe/Prague — the
  timezone defaults and timestamps assume). Technical, terse, stacks
  requirements mid-task, pushes back on claimed limitations, wants
  dependency choices discussed before features are added. Works from
  his Mac; Dockflow dev runs on Muse's VM, live client at
  `http://127.0.0.1:5173` (reverse SSH tunnel) and tailnet-only
  `https://mac.taildbbf82.ts.net:8443`.
- The app is for anyone: per-account data separation and self-hosting
  are product requirements (AGPL-3.0-only), with no owner/assistant
  special cases; a public multi-tenant SaaS is still a non-goal (§10).

## 3. Product principles (binding, from Patrik)

1. **Discuss dependencies first.** Propose options with trade-offs and ask
   before adding libraries/features. Never pick unilaterally.
2. **Everything through the server; client is frontend only.** Formula
   calc, parsing/conversion/export, search, git, DB, AI, browser proxy,
   heavy rendering: server. Client renders UI, sends edits, receives
   results/diffs. Exceptions by design: keychain vault crypto
   (zero-knowledge) and UI state. See ADR-0017.
3. **Data everywhere.** Everything persists localStorage + Postgres per
   account; newer copy wins on sign-in.
4. **Content-only panels.** No secondary headers/toolbars inside panels.
   Tools live in the titlebar via hook/contribution systems (toolbar,
   context menu, keybindings, tooltips, omnibar). Apps may have their own
   sidebars, consistent with the main sidebar. ADR-0007, ADR-0008.
   The context menu is fully customisable per target type (show/hide/
   rename/reorder/regroup, submenu structure, custom command/panel/file/
   URL/shell actions) via Settings → Context menu and the stackable
   `context-menu.yaml` resource-pack layer.
5. **Unified chrome.** Sidebar/titlebar/statusbar are one shell surface,
   no borders between them; main area is a rounded inset card; one uniform
   spacing token governs every gap/margin/padding (no stacked
   margin+padding+gap). ADR-0009.
6. **Tab shape ≠ highlight.** Tab style chooses shape only; highlight
   style chooses the active indication, consistently across the whole UI.
   ADR-0010.
7. **Parity means verified.** A feature/parity box is done only when
   implemented and verified end-to-end, not when UI exists. ADR-0022.
8. **No silent limits.** Hard walls (DRM, antibot, Apple sign-in) are
   explained precisely with the mechanism, not waved away.
9. **Production commercial grade** (Patrik 2026-12-27). Dockflow targets
   Anthropic/OpenAI-grade UX: guided first run, designed empty/loading/
   error/success/offline states on every surface, deliberate microcopy,
   WCAG 2.2 AA, full keyboard operation, undo/data-loss protection,
   in-app help. The exhaustive prioritised checklist with acceptance
   criteria is `docs/UX-IMPROVEMENTS.md` (206 items, P0/P1/P2, screenshot
   audit evidence); boxes flip only with verification. Ultracustomizable
   is a feature: production polish works across all profiles/themes/
   placements and never removes customisation.

## 4. Shell / UX requirements

| Requirement | Status |
|---|---|
| Dockview workspace: split, float, maximise, drag tabs between main + secondary panel area (`mod+j`, configurable location, close-X closes all tabs + collapses) | done |
| Secondary sidebar tab area: Dockview edge group left/right, side independent of main sidebar, toggle element + `mod+alt+b` + View menu, drag tabs to/from main + secondary panel, +/layout controls, hover-only centred sash, uniform gaps, corners follow mainCorners, persisted per account, close-X closes tabs + collapses; side/width/toggle-location settings; same-side conflict flips the other area | done |
| Default layout = Patrik's screenshot (right sidebar: Pinned, Files tree, account; titlebar menubar; statusbar workspace switcher + omnibar + git status; empty main) | done |
| Layout remember/recover (localStorage + Postgres), corrupt blobs pruned, reset = close all; empty default layout | done |
| No pop-out windows (removed; saved popouts restore as floating) | done |
| Desktop window manager: first-class tiling (columns/rows/grid/main+stack/spiral/monocle, directional focus/swap/resize, equalize) AND first-class floating (drag/resize, z-order, always-on-top, snap halves/quarters/full with drag preview, picture-in-picture, minimize/restore) as peers; tile⇄float preserves geometry; workspaces (create/switch/move window, per-workspace layout + tiling-layout memory, overview mini-map thumbnails); window overview; drag tiled header to swap/snap; floating keyboard resize/move; window rules (panel glob → floating/tiled/snap/always-on-top/workspace, applied on open, Settings → Window rules editor with match tester); workspace rename/reorder/next-previous/move-and-follow; floating cascade/centre/cycle; sticky windows, show-desktop, duplicate workspace, floating grid arrange; scratchpad/special workspace (send/toggle-cycle/remove, centred floating peer over any workspace); commands/keybindings/context menu; settings + theme vars, profile defaults as data (contract docs/plans/desktop-tiling.md) | done |
| Pinned sidebar (not "Panels"), Settings unpinned by default, collapsed icon rail exactly centred, click empty rail expands, width 180–480 drag + slider, sidebar left/right, toggle icon flips with side and matches panel-toggle style | done |
| Pinned apps placement: sidebar / activity bar (left/right/top/bottom/hidden, independent of sidebar side) / macOS floating dock (magnification) / Windows bottom activity bar = taskbar (centred, start button, omnibar search, titlebar/statusbar hidden), drag-reorder, context Placement submenu, highlight style, profile defaults (VS Code/macos/Windows/Dockflow), persisted per account, live switch (ADR-0025) | done |
| Global toolbar: one titlebar toolbar for every tab (shell element `toolbar-actions`, movable in edit mode, overflow menu, icons/labels setting), focused-target actions first (file/folder, db cell, diagram node/edge, git change, document text) then active panel actions; no toolbars inside tabs — Browser nav, Document mode/formatting, PDF page bars are contributions (ADR-0026, `docs/plans/global-toolbar.md`) | done |
| Repo selector: status-bar dropdown (shell element `repo-selector`, shell-layout v4) over workspace folders + clones, ALL the user's GitHub repos (full pagination) and public GitHub search; uncloned repos offer clone & open or open in GitHub tab (in-app); active repo drives Files / Source Control / GitHub selection / new terminal cwd, persisted per account + recent list (`docs/plans/repo-selector.md`) | done |
| Sidebar lower-section dropdown: Files / Source Control / GitHub / Outline / Search; tab and sidebar views are unified components (density variant only) | done |
| One merged titlebar; titlebar/statusbar/sidebar placement settings; no logo/"Dockflow" text in toolbar; no titlebar layout button (layout controls in every tab bar) | done |
| Shell layout edit mode: 18 element types movable between titlebar/statusbar/sidebar (dnd-kit), inspector (flex/align/style), add-element palette, reset; reachable from View menu, `Cmd+Shift+L`, Settings, account menu, right-click chrome, palette | done |
| Omnibar contribution system: active panel drives omnibar (files, settings, chat send, DB tables, code+symbols, diagrams, git, GitHub, terminal, browser address, keychain, document); `Cmd+K` global palette, navigator select sets context (panel vs Workspace, no scope pill in the bar; actual selection icon right of the label by default, `general.locationSwitcherIconPosition` left|right), Escape returns, `mod+l` focus; placement header/statusbar/sidebar/hidden/floating | done |
| Omnibar backdrop: none (default, blur off) / blur / frosted / colour + amount/opacity | done |
| Tab styles (shape): pill (default) / molded / filled / flat; pill = solid button variables, button radius, equal gaps edge→icon→text→close→edge, identical geometry all states | done |
| Highlight styles: fill (default) / bottom-line / top-line / side-line / border / dot / glow, theme vars, applied UI-wide | done |
| `+` button in every tab bar (all tab types, opens in that group), alignment setting; layout controls flush right, no border | done |
| Parametric theming: 125+ variables, 9 groups + Shell, dark/light defaults, presets/import/export, react-colorful picker everywhere (no native colour inputs); Monaco/xterm/Mermaid/Dockview follow vars; Monaco chrome/syntax/widgets derived from shell palette + per-profile editor vars, shared `useMonacoOptions` (font/density/motion) on every Monaco surface | done |
| Stacking themes + profiles (ADR-0024): profile = resource pack of YAML layers in `.data/resourcepacks/<pack>/` (languages/layouts/profiles/icons/themes), built-in Dockflow/VS Code (Dark/Light Modern exact-match layers, plan `docs/plans/vscode-profile.md`, parity `docs/parity/vscode.md`)/Claude/ChatGPT/macOS/Windows/Windows XP/Zed, no profile special-case components (general customisation options only), ordered stack editor, settings scoped per profile (switch restores each profile's own settings, plan `docs/plans/settings-per-profile.md`), folder/zip import-export, VS Code theme import, icon packs/mappings/custom SVG uploads | partial (built + smoke/headless verified; server restart needed for data/profiles folder mirroring) |
| Density (compact/comfortable/spacious) actually scales rows/controls/menus/tables/bars; accent colour derives primary/ring/tints/selection | done |
| Animated icons (Lucide Animated) everywhere an equivalent exists, parent-hover trigger, reduced-motion, `appearance.animateIcons` toggle | done |
| i18n EN/CS/SK (i18next, `src/i18n/` today), language button location setting; translations migrate into resource packs (`.data/resourcepacks/<pack>/languages/`, plan `docs/plans/language-pack-format.md`) | done (pack migration planned) |
| Settings: schema in repo-root `settings.yaml`, custom renderer, shadcn field + zod, in-panel section nav, JSON view, keybindings rebindable, pinned editor, theme editor; lazy sections (instant open) | done |
| Async ownership (ADR-0027): revisioned save queue for Document/Diagram/Settings/Layout (single-flight, coalescing, delete tombstone), `baseUpdatedAt` optimistic concurrency on whole-record saves, per-account settings/clipboard mirrors + account epoch guards, vault lock epoch (key/plaintext cleared on vault change), deterministic shell-layout ids (settings writes keep shell mounted) | done (smoke 30/30; API restart needed for server precondition) |
| Clipboard: cut/copy/paste/select-all in right-click menus everywhere with correct enablement; history manager (text/rich/image, pin/search/delete/re-copy, `mod+shift+v`), persisted per account, sensitive copies excluded | done |
| Context menus, tooltips (custom, never native `title=`), keybinding registry — all contribution systems | done |
| Panel error boundaries; corrupt/unknown panels in saved layouts skipped | done |
| Right-clicking a non-active tab acts on that tab (by-id layout ops) | done |

## 5. Panels / apps

### 5.1 Files — done
Full tab + compact sidebar tree (shared `FileTree`), Simple Icons, ripgrep
search, @parcel/watcher live updates, real file CRUD, `.env` 403 (except
`.env.example`), path-traversal/symlink guards. Document-type files open in
Document tab. Sidebar highlight derives from active panel (clears on close).

### 5.2 Code (editor) — done
Monaco, per-file Dockview tabs `editor:<path>`, dirty dot, untitled buffer
with save-as, no internal header, Save via File menu + Cmd+S, outline/
symbol search via omnibar, reveal requests from sidebar search/outline.
LSP slices 1-3 live (ADR-0031, contract `docs/plans/lsp.md`): one
server-side LSP host per workspace shared by Monaco editor (native
`MonacoLspClient`, diagnostics/completion/hover/definition/rename/
code actions/formatting, Problems panel) and agents (`lsp.*` tRPC →
MCP tools incl. `lsp.install`); tier-1 registry of 16 servers
(TypeScript via `tsc --lsp`, Biome, ESLint, JSON/HTML/CSS, Tailwind,
Pyright, Ruff, rust-analyzer, gopls, clangd, YAML, Taplo, Bash,
Marksman), resolved workspace-local -> managed pinned install ->
bundled -> PATH. Settings → Language Servers (slice 5) browses the
registry with state/source/version, diagnostics totals, stderr logs,
explicit install, restart and stop (`lsp.stop`). SSH spawn is slice 4.

### 5.3 Git / Source Control — done
simple-git + dugite bundled git: status, stage/unstage/discard
(worktree/staged/untracked), commit, branches, fetch/pull/push, log,
Monaco DiffEditor + react-diff-view word diffs. Unified tab/sidebar
component; sidebar diff click opens Git tab with pending selection.

### 5.4 GitHub — partial (full-parity programme)
Full in-app GitHub client (`docs/plans/github-client.md`,
`docs/parity/github.md`): ALL accessible repos (paginated) with
search/sort/filter, repo detail (README, files, branches, commits,
issues, PRs, Actions runs/jobs, releases), issue/PR view + comment +
create + close/reopen + merge, review submission/pending reviews/
request reviewers, gists CRUD, orgs/teams, discussions, security alerts
(dependabot/code/secret scanning), notifications with mark-read, search,
Projects (ProjectV2 board/table/roadmap, fields, items/drafts, workflows,
status updates), security policy + private reporting, advisories
(create/publish/CVE), dependency graph + Dependabot config +
dependency review, CodeQL default setup, push-protection bypass
requests, Insights (pulse/contributors/activity/frequency/traffic/fork network), Packages (list/versions/delete/restore); issue/PR filters + templates (search syntax, issue forms, PR templates), PR merge readiness (mergeability guidance, update branch, auto-merge, merge queue, CODEOWNERS + required reviews, linked closing issues, check detail/annotations/re-run), issue relationships/development (sub-issues + progress, issue types, transfer, linked PRs/branches, saved replies, convert-to-discussion recreate), shell integration (route history + back/forward, route-following toolbar, keybindings, paste/omnibar deep links, clone into workspace, per-account last-route persistence, full-thread context capture for Chat/Assistant/ACP), repository-home completion (GeoJSON/STL previews, symbol navigation, About editor + environments, code-search jump to line), Actions completion (workflow file view/edit, starter workflows, usage/billing minutes, compare tags from a release), PR detail completion (full diff view split/unified + whitespace + file tree + viewed sync, Copilot assignee, project picker), organisation settings (profile, member privileges, Actions permissions/allowed patterns/workflow defaults, org secrets/variables, audit log, SAML/SSO state), wiki (server-cloned <repo>.wiki.git, page list/view/search/edit/rename/delete/history/revisions, sidebar/footer, wiki-link navigation), discovery (Explore trending/topics/Marketplace, mirror-clone repository import, social-preview display, pinned/pinnable state), revert/cherry-pick (server clone + real git, branch + PR, conflict reporting, local guidance), GitHub Enterprise hostname (per-account host, device flow + Octokit /api/v3 + clone URLs follow it, deep-link routing + canonical/permalink/raw/clone URLs follow the connected host, other-host URLs never route in-app), Codespaces + Copilot settings (codespace lifecycle + sealed-box user secrets, org Copilot billing/seats), i18n EN/CS/SK for shell/list/repo-header/tabs/shared plus Explore/Wiki/Discussions/Gists, issue/PR thread detail/meta, Actions/workflow-file, Security (alerts/policy/advisories/dependencies/CodeQL/bypass), Insights/Packages/Releases, Codespaces/Copilot/connect dialog, issue relations/PR readiness/PR files code/refs (file view modes/previews/edit-rename-delete, branches/tags/commits/compare/protection/revert-cherry-pick) global search/notifications/account (search types/sorts/syntax help/saved searches, notification grouping/reasons/watch level, SSH/GPG keys/emails/blocked/Sponsors/social) Projects (list scopes/search/create, board/table/roadmap, add draft/issue/PR, fields, settings/linked repositories/workflows/status updates, item cards) settings/admin (general/features/merge options, collaborators/invitations/teams, rulesets, webhooks/deliveries, Actions permissions, secrets/variables, environments, deploy keys, Pages, moderation, danger zone) and orgs (list/detail, people/teams/outside/invitations, team dialog/members/repositories, org settings profile/privileges/Actions/secrets/audit/SAML) and remaining chrome (repo-home, profile/social, repo-detail lists/create dialogs/create-file, thread filters) via the `repository.*` namespace (2165 keys, i18n parity box closed); parity 171/176 after slice 46 (discussion labels/reactions/upvote/poll/close-reopen-delete + comment/reply reactions, upvotes, edit/delete; review-thread resolve/unresolve + suggested-change apply + Copilot reviewer + review-comment edit/delete/reactions; Dependabot create fix PR)).
Nothing opens an external website; "Open in browser tab" is an explicit
context action targeting Dockflow's Browser tab. Login via `gh` CLI
device flow (no OAuth app; ADR-0018), verified working 2026-12-27.
OAuth-app provider also wired but unconfigured (see §7).

### 5.5 Terminal — done
xterm.js + Bun PTY over WebSocket, session-gated (unauthenticated WS
rejected). Cosmetic "no job control" bash warning known.

### 5.6 Database — partial
TanStack Table grid, server pagination/sort/filter, inline edit/insert/
delete (PK-validated), structure/DDL, Monaco SQL console with read-only
toggle default ON (single-statement, engine-enforced on every engine),
tables sidebar (collapsible, drag-resizable, persisted). Any database:
Postgres + MySQL/MariaDB (mysql2, **untested live — no server**) +
SQLite (bun:sqlite, files restricted to project `data/`), saved
connections, AES-256-GCM encrypted passwords, built-in Dockflow
Postgres default. App-internal tables stay hidden and unreachable
(raw SQL runs under a restricted role) until the machine-owner account
reveals them in Settings.

### 5.7 Diagram — partial
Interactive-first React Flow visual editor (shape palette, drag-connect
edges with labels/styles, grouping, alignment, minimap, undo/redo) +
Monaco Mermaid code view, bidirectional sync for the flowchart subset;
non-flowchart types code+preview with notice; unparsed lines preserved
verbatim, never dropped. Templates, SVG/PNG export, library
localStorage + Postgres, opens blank untitled, lazy-loaded (instant open).
Gaps: full Mermaid grammar ↔ visual round-trip beyond flowcharts.

### 5.8 Chat + AI — partial (rename to Agent decided, pending; code/layouts still say Chat)
- **Models:** LiteLLM gateway (127.0.0.1:4000, 9 placeholder models,
  starts with zero provider keys) + AI SDK streaming chat, conversation
  sidebar, attachments ≤10 MB, stop/regenerate/edit-last, model picker +
  free-text, XSS-safe markdown, localStorage + Postgres. **Blocked on
  Patrik adding a provider key to `.env`** (then restart gateway).
  Token-usage footer likely never shows; model not persisted per
  conversation.
- **ACP agents:** Claude Code/Codex/Gemini/Mock presets, spawn-on-action
  stdio, SSE with replay, permission queue UI, fs/terminal restricted to
  project root (`.env*` refused), env allowlist. Mock smoke-tested;
  **real agents untested** (CLIs/keys absent). Sessions in-memory.
- **Assistant bridge:** pinned Assistant conversation wired to this exact Muse
  chat via file mailbox (`ops/assistant-bridge.md`), owner-only, async
  (seconds, no token streaming). Proven end-to-end 2026-12-27. ADR-0013.
- **MCP app API:** entire tRPC API exposed as MCP tools at `/api/mcp`
  (router introspection; UI-intent tools for panel/command/toolbar
  actions; state resources; workflow prompts). Session-cookie or
  `DOCKFLOW_MCP_TOKEN` bearer (owner) auth; destructive/secret tools
  two-step confirmation-gated. Chat consumes via search/call
  meta-tools, ACP via `mcpServers`, Assistant via bridge payload.
  Contract `docs/plans/mcp-app-api.md`, ADR-0028.
- **Context bus + create-PR loop:** typed context items from any panel
  (selection/file/diff/terminal/DB/page/diagram/document/issue/PR) via
  Send-to (menu/toolbar/keybinding/omnibar/palette/@mentions) to Chat,
  Assistant or ACP with canonical rendering + caps + sensitive exclusion;
  Source Control branch card (PR state/checks/review), create-PR dialog
  (push-first, commit prefill, labels/reviewers, draft-with-agent),
  branch-from-issue, send-failing-checks, per-hunk accept/reject.
  Contract `docs/plans/context-bus.md`, ADR-0030.

### 5.9 Browser — partial
Scramjet rewriting proxy, native iframe rendering, per-page tabs, history/
bookmarks/downloads/session in Postgres + local, private tabs, ad/tracker
blocklist (~90 domains), find/zoom/view-source/eruda devtools, popup→tab,
PDF→Document handoff, clear-data, SSRF guard, keychain autofill +
`navigator.credentials` forwarding, auth-gated wisp endpoint for a future
TLS transport. Accepted hard limits: Widevine DRM (CDM attestation,
origin-bound licences — cannot forge), antibot (VM datacenter IP + server
TLS fingerprint), hardware-attestation sites refuse. Known gaps: buffered
transport (64 MB cap, no streaming), blob URLs, Content-Disposition
downloads not intercepted. Companion extension deferred (§9). ADR-0014.

### 5.10 Keychain — partial
Client-side envelope crypto (Argon2id KEK → wrapped vault key → per-item
XChaCha20-Poly1305, AAD-bound), recovery key, auto-lock, clipboard clear,
HIBP k-anonymity proxy. 7 item types (login+TOTP, passkey, OTP, card,
identity, note, API/SSH key), folders/tags/favourites/trash, generator +
zxcvbn, Bitwarden/CSV import, encrypted export, OTP QR enrol/scan.
Virtual passkey authenticator (ES256, fmt-`none` attestation, confirmation
dialog, injection into proxied pages); smoke-verified signature + wrong-RP
rejection. Bridge trust boundary: shell-mounted host, registered-frame
source binding, panel-read page identity, rpId/autofill host validation,
confirmation before every secret release, origin-pinned responses;
browser iframe sensitive permissions default-denied
(`docs/plans/browser-keychain-trust-boundary.md`). Metadata (title/username/urls) plaintext for search —
documented trade-off. **Real-RP passkey registration untested live.**
ADR-0015.

### 5.11 Document — partial
One editor for any file type. Tiptap WYSIWYG (styles/tables/tasks/images/
links/shapes+icons/SmartArt/charts/header-footer galleries + page numbering/text boxes + linked boxes/Quick Parts + Building Blocks Organizer/WordArt/drop cap/signature line/date & time/embedded objects/horizontal line/highlight/align/character formatting (font/size/underline styles/advanced/OpenType features/run language)/paragraph formatting (line spacing, space before/after, indent, shading, borders, text direction)/list formatting (bullet library + custom symbol, numbering formats, start-at/restart, legal multilevel)/find-replace/outline/comments/word count), Typst
links/shapes+icons/SmartArt/charts/header-footer galleries + page numbering/symbols+special characters+emoji/equations (gallery, Alt+=, ink)/highlight/align/character formatting (font/size/underline styles/advanced/OpenType features/run language)/paragraph formatting (line spacing, space before/after, indent, shading, borders, text direction)/list formatting (bullet library + custom symbol, numbering formats, start-at/restart, legal multilevel)/find-replace/outline/comments/word count), Typst
source (Monaco + server-compile PDF preview), LaTeX, Markdown;
WYSIWYG↔Typst serializer (server `document.typst.*`); DOCX/MD/LaTeX/HTML/ODT via server pandoc
`--sandbox`; PDF export via Typst. PDF mode: pdf.js render/annotations/
search (client rendering) + server pdf-lib form fill/merge/split/reorder/redact and server pdf.js text extraction (`document.pdf.*`, docs/plans/server-processing-phase-1.md). Templates,
page setup + header/footer, autosave workspace + account. Word parity
tracked in `docs/parity/document.md` (789 items, 327 checked on agent/document-parity-slice17; §6 Layout + Arrange, §9 Review, §10 View, §11 Fields landed, §16 Equations + §17 Accessibility merge-pending). ADR-0016.

### 5.12 Sheet (Excel parity) — slices 1-13
Univer grid panel, server formula engine (core + criteria/lookup/text/
date/statistical functions slice 2, defined names + conditional
formatting + data validation slice 3, Name Manager/rules editors
slice 4, extended function library + Insert Function catalogue
slice 5, workbook properties/custom properties/Mark as Final/
Inspect/Accessibility/Compatibility/Save As slice 6,
Find & Replace/Go To/Go To Special slice 7,
Sort & Filter/Advanced Filter/Remove Duplicates/Text to Columns slice 8,
Clipboard/Paste Special/Fill/Series/AutoSum slice 9,
Cells structural operations + reference rewriting slice 10,
Home Font/Alignment/Number formatting + merge slice 11,
Home Styles cell/table styles slice 12,
Insert Tables bound objects + structured references slice 13,
Data Outline groups/subtotals + SUBTOTAL hidden-row semantics slice 14,
Insert Links & Symbols hyperlinks/symbol-emoji catalogue slice 15), xlsx/CSV/TSV
round-trip, templates, Postgres persistence,
`sheet.*` auto-MCP. 854-item checklist in `docs/parity/sheet.md`
(144 checked / 710 open). Contract `docs/plans/sheet-app.md`.

### 5.13 Slide (PowerPoint parity) — slices 1-2
Custom canvas editor panel (`slide`): slide list + sorter, drag/resize
shapes, text/shape/image/table/chart insertion, 8 layouts, 6 themes,
slide sizes, transitions, entrance animations, hidden slides/shapes,
find & replace, undo/redo, format inspector, notes, present mode
(click-stepped animations, auto-advance, black/white screen); server
`presentations` router (CRUD, PptxGenJS export with transition/animation
XML injection, PresentationML import incl. tables/charts/notes/
transitions/animations; MCP tools automatic), Postgres + localStorage
persistence. Contract `docs/plans/slide-app.md`; 596-item checklist
`docs/parity/slide.md` (19 checked).

### 5.13b Image (Photoshop parity) — slices 1–35 built
712-item checklist in `docs/parity/photoshop.md` (compound boxes flip only
when every clause verifies); plan+contract `docs/plans/photoshop-editor.md`
(panel `image`, WebGPU tile renderer, server document, latency tiers).
Patrik chose WebGPU + ag-psd + sharp + custom brush. Slices: 1 layers/
brush/PSD, 2 selections/masks/adjustments/export, 3 non-destructive stack
(adjustment/fill layers, clipping, 27 blend modes, styles, comps),
4 retouch + 45 filters + smart filters, 5 colour modes/proof/print/actions,
6 type/shapes/paths/frames, 7 Camera Raw + HDR/photomerge/focus stack,
8 AI segmentation/generative/neural/provenance, 9 history states/snapshots/
history brush + analysis/measurement/samplers/count/stack modes/window-level,
10 frame/video timeline (tween/keyframes/clips/audio, GIF + MP4/WebM render),
normal-map/heightfield bridge, variables + data sets,
11 actions/batch/Image Processor/droplets, sandboxed scripting +
script events, declarative plugins, contact sheet/picture package/PDF
presentation, 12 workspaces/panel catalogue/menu+shortcut customisation,
full preferences model, performance readout, units/rulers, colour-blind
proof simulation, home-screen recents, 13 collaboration/cloud/sharing
(role-enforced shared editing, invites, share-for-review links, comment
pins, presence + edit lock, cloud versions, offline queue/sync, shared
libraries, document-font activation, local stock place/license,
web/mobile companion status), 14 accessibility/i18n/formats (preferences, keyboard catalogue, alt text/descriptions, contrast, format registry + BMP/TGA/PNM/ICO/WBMP/ACO/ASE/.cube codecs, fidelity report), 15 core engine/menus/shortcuts (tile+mip rendering,
deterministic checksum, journal/recovery, background export queue,
complete menu catalogue, default shortcut set with macOS mapping),
16 options bar & dialogs (every tool's options as data, dialog
catalogue, preset manager), 17 presets & content libraries (built-in
sets for all 15 preset types, groups/reorder/search/thumbnails,
preset-file export/import, procedural sample images, tutorials),
18 tool inventory verification (73 tools, executable probes),
19 verification matrices (blend/adjustment/export/panel/size),
20 filter-by-filter verification (115-filter catalogue, 68 gallery
filters implemented, destructive+smart+masked reference probes 115/115),
21 Camera Raw panel-by-panel verification (14-panel catalogue, point
colour, AI/depth masks, heal/red-eye spots, crop, lens profiles, guided
upright, AI denoise/enhance, reference-photo probes 14/14),
22 scripting/plugin API surface (object-model catalogue, expanded
sandboxed app/document/layer/selection/channel/path/guide/artboard/
metadata model, plugin permissions + lifecycle, fixture probes 12/12),
23 import workflows (15-source catalogue, place embedded/linked smart
objects + Replace Contents, load-into-stack, video frames, URL/clipboard
import with profile policy, PDF/SVG rasterisation, EPS/scanner status,
fixture probes 12/12), 24 error/empty/edge states (23-case catalogue,
PSD salvage ladder, document health, guards, conflict plans, probes
23/23), 25 print & prepress verification (proof/separations/overprint
previews, trap, ink limit + rich black, halftone screens, PDF/X export
with output intent + marks + spot plates, validation report, probes
11/11), 26 additional detail verification (justification/composer/
hyphenation, text-on-path, shape SVG/CSS + paste-SVG, Colour Table
`.act`, duotone `.ado` presets, dot gain, HDR histogram/exposure,
proof presets + colour-blind simulation, profile policy, layer
bounds/reveal-all, brush HUD/mandala symmetry, i18n coverage,
replay determinism, tile-memory ceiling, probes 20/20),
27 interactive surfaces & session verification (variable/colour
font rules, mixer-brush reservoir simulation over real pixels,
content-aware sampling mask, presence/follow model, EN/CS/SK
announcements, keyboard-only task, autosave/export queues,
restart recovery, progressive tiles, probes 14/14),
28 metadata & File Info verification (XMP/EXIF/IPTC codecs,
JPEG/PNG embedding + strip, export metadata policies, templates,
edit log + provenance manifest, probes 12/12),
29 colour management & ICC verification (binary ICC v2 matrix
profiles, JPEG APP2/PNG iCCP embedding, assign vs convert, mismatch
policy, proof presets, gamut statistics, probes 12/12),
30 selection & masking verification (selection algebra, feather/
expand/contract/smooth, refine edge + decontaminate, colour/focus
range, channel calculations, alpha channels, marching ants,
mask density + quick mask, probes 12/12),
31 layers & compositing verification (27 blend modes, Porter-Duff,
opacity/fill, clipping chains, groups pass-through vs isolated,
adjustment scoping, merge equivalence, blend-if, channel
restrictions, knockout, probes 12/12),
32 transform & warp verification (affine compose/invert, reference
point, numeric fields, nearest/bilinear/bicubic resampling, flips,
perspective homography, 10 warp presets, puppet pins, seam-carving
content-aware scale, repeat transform, probes 12/12),
33 type & shape verification (point/paragraph wrap + overflow,
character metrics, paragraph justify/indents, hyphenation,
type on a path, warp text, live shape outlines, path-operation
coverage, frame fit, copy SVG/CSS, probes 12/12),
34 painting & brush verification (tip profile, dab spacing, seeded
shape/colour dynamics, scattering, texture + dual brush, transfer
build-up, pulled-string smoothing, symmetry transforms, mixer
reservoir, eraser/bucket tolerance, gradient/pattern, probes
12/12),
35 adjustments & tone verification (brightness/contrast modern +
legacy, levels/curves LUTs + auto/eyedroppers, exposure HDR float,
hue/saturation ranges + colourize + vibrance, colour balance,
black & white/photo filter, channel mixer/selective colour/LUT,
invert/posterize/threshold/gradient map, shadows/highlights +
HDR toning, match/replace/equalize/auto/variations, apply image/
calculations, probes 12/12; 393 image tools).
All `image.*` tRPC procedures auto-expose as MCP tools; verified by
`scripts/image-smoke.ts` + unit tests.

### 5.13c Vector (Illustrator parity) — slices 1–33 built
714-item checklist in `docs/parity/illustrator.md` (468 checked / 246 open); core engine (§27 scene-graph audit, spatial index, hit test, undo coalescing, conflict/virtualisation/deterministic/performance models, `docs/plans/vector-core-engine.md`); preferences depth (§23 full catalogue/search/reset/export-import, `docs/plans/vector-preferences.md`), view system (§18 rulers/grid/guides/zoom/navigator/info/perspective define+presets, `docs/plans/vector-view-system.md`), plan +
### 5.13c Vector (Illustrator parity) — slices 1–29 built
714-item checklist in `docs/parity/illustrator.md` (469 checked / 245 open); preferences depth (§23 full catalogue/search/reset/export-import, `docs/plans/vector-preferences.md`), view system (§18 rulers/grid/guides/zoom/navigator/info/perspective define+presets, `docs/plans/vector-view-system.md`), plan +
### 5.13c Vector (Illustrator parity) — slices 1–33 merged, 35 built
714-item checklist in `docs/parity/illustrator.md` (477 checked / 237 open on the slice-35 branch); print & prepress depth (§21 placement/tiling, screening, summary, presets, flattener preview, Attributes, package links, `docs/plans/vector-print.md`); core engine (§27 scene-graph audit, spatial index, hit test, undo coalescing, conflict/virtualisation/deterministic/performance models, `docs/plans/vector-core-engine.md`); preferences depth (§23 full catalogue/search/reset/export-import, `docs/plans/vector-preferences.md`), view system (§18 rulers/grid/guides/zoom/navigator/info/perspective define+presets, `docs/plans/vector-view-system.md`), plan +
### 5.13c Vector (Illustrator parity) — slices 1–33 + 35 built
714-item checklist in `docs/parity/illustrator.md` (483 checked / 231 open after slice 35 union-merge); print & prepress depth (§21 placement/tiling, screening, summary, presets, flattener preview, Attributes, package links, `docs/plans/vector-print.md`); core engine (§27 scene-graph audit, spatial index, hit test, undo coalescing, conflict/virtualisation/deterministic/performance models, `docs/plans/vector-core-engine.md`); preferences depth (§23 full catalogue/search/reset/export-import, `docs/plans/vector-preferences.md`), view system (§18 rulers/grid/guides/zoom/navigator/info/perspective define+presets, `docs/plans/vector-view-system.md`), plan +
contract `docs/plans/illustrator-editor.md`. WebGPU renderer + Canvas2D
fallback, Clipper2 booleans, HarfBuzz shaping, appearance stacks, type,
brushes/symbols/masks, effects/envelopes/blends/repeats, formats/prepress, type depth (area-in-path, wrap, type-area rows/columns, paragraph composer, hyphenation/justification/keep/tabs, Touch Type, spellcheck, font status/substitution, ss01–ss20, named instances, CJK vertical metrics, text variables; `docs/plans/vector-type.md`),
trace/perspective/data/automation, 3D + web export, and artboards +
layers (presets, rearrange/fit/convert/release, paste-on-all, sublayers,
template/outline layers, release-to-layers, layer comps), and selection
(Select/Same/Object, Magic Wand, Lasso/marquee, group ascent, saved
selections, clipboard variants, bounding-box/Transform-panel maths,
smart snapping, named-step history), file/home lifecycle, live
shapes + primitives, and drawing tools (Pen/Curvature/Pencil,
anchor-point tools, Smooth/Path Eraser/Join/Knife/Blob/Eraser,
Draw Normal/Behind/Inside, snap/smart guides), and Shape Builder /
Live Paint / Shaper (planar face subdivision server-side via Clipper2
divide, face fill + edge stroke painting, gap options, expand/release,
scribble combine/delete), and drawing-tools completion
(intersection/tangent Smart Guides, snap in every discrete-point
tool, pencil stylus pressure width, exact stroke preview, Free
Transform tool), Live Shape canvas widgets (corner/pie/side/
star/line/transform, preview-bounds consumers), and selection
canvas completion (direct-selection anchor/handle/segment
dragging, selection overlay highlights, bounding-box handle
dragging, smart-snapped drags, named undo steps), and path
operations (Pathfinder options, live compound shapes, Simplify
with auto/angle-threshold/ghost, Average/Reverse + direction,
Split into Grid, path guides, trim marks, expand gradient), and
appearance/graphic styles (unified stack rows with drag/keyboard
reorder, object/group/layer targets painting over contained artwork,
graphic-style link/redefine/options/libraries, default appearance
for new art), and colour system depth (definition in
CMYK/RGB/HSB/Web/Lab/Grayscale with gamut warning, spot alternates,
tint/registration/None swatches, built-in + JSON swatch libraries,
harmony-linked colour groups, Colour Guide variations, Recolor
assign/reduce/convert/randomise, Edit Colours), and gradients depth
(stops/midpoint diamonds, annotator + Gradient tool vector/focal,
freeform points/lines with spread, gradient mesh + Mesh tool +
expand/release, stroke within/along/across, dither, global/spot
stops with tint), and align depth (selection/key-object/artboard, distribute centres/edges/fixed spacing, pixel grid, glyph bounds; `docs/plans/vector-align.md`). All
`illustrator.*` procedures auto-expose as MCP tools; verified by
`scripts/illustrator-smoke.ts` + unit tests.

### 5.14 PCB (KiCad parity) — slices 1-15 built
531-item checklist in `docs/parity/kicad.md`; plan + contract in
`docs/plans/kicad-editor.md`. Patrik approved the recommended stack
(Clipper2, custom router, ngspice, three.js/OCCT). Slice 1: panel `kicad`
schematic editor (place/move/rotate/delete symbols, orthogonal wires,
labels, pan/zoom, grid snap), s-expression parser/serialiser preserving
unknown nodes, built-in symbol library + `.kicad_sym` parsing, connectivity
compiler, basic ERC, `.kicad_sch` import/export, and `kicad.*` tRPC
procedures auto-projected as MCP tools. Slices 2-10 add the PCB layout
editor (placement incl. align/distribute/arrange/arrays, 45° routing,
zones, ratsnest, expanded DRC), manufacturing outputs, calculators,
annotation/ERC/netlists, project files/templates/archive, library file
formats, board setup/stackup/net classes, placement, 3D viewer,
symbol editor and footprint editor (wizards incl. QFN exposed pad/BGA
depopulation, pad arrays, courtyard/silk generators, checker,
IPC-7351 naming, pin/pad mapping). Slice 14 adds SPICE simulation
(ngspice server runs, OP/DC/AC/tran/noise/TF/PZ/disto, sweep/Monte
Carlo, tuner, waveform cursors/measurements/FFT). Slice 15 completes
manufacturing outputs §9 (fab presets, IPC-2581, ODB++, layer plots,
assembly/fabrication drawings, job sets + zip, stale detection,
variant DNP bundles, interactive HTML BOM; Outputs tab). Slice 16 adds
import/export §10 (Eagle/EasyEDA/gEDA/PADS/Altium-project/netlist
import with conversion reports, DXF/STEP/IDF/SVG interchange, scaled
image graphics; Transfer tab, 181 kicad MCP tools). Slice 17: libraries + content manager §11
(library tables, catalogue search, PCM, legacy migration; Libraries
tab, 201 kicad MCP tools). Slice 18: Python scripting, plugins +
headless CLI §12 (sandboxed server Python with `pcbnew` shim +
`dockflow` objects, ActionPlugin registration, PCM plugin discovery
project/account, `kicad-cli`-style ERC/DRC/export/upgrade/jobset
commands with exit codes; Scripting tab, 209 kicad MCP tools).
Slice 19: customisation/keyboard/accessibility/i18n §13 (60-command
catalogue with Dockflow + KiCad-default keymaps and per-editor
conflict detection, schematic/board themes incl. high-contrast and
colour-blind-safe, grid/snap/cursor/font/gesture preferences,
context-menu + omnibar contributions, locale units, EN/CS/SK
Preferences + announcements; Preferences tab, 222 kicad MCP tools).
Slice 20: file-format round-trip fidelity + verification §14/§15
(format/version detection with KiCad 7/8 upgrade reports, semantic
s-expression diff, parse/serialize/reparse harness for
sch/pcb/pro/sym/mod/dru/wks — inventory, UUID stability incl.
pad/property, unknown-node + stackup preservation, nanometre
precision, CS/SK diacritics — fixture corpus, ERC/DRC fixture
comparison, Gerber/drill/position/BOM golden hashes, SVG visual
structure diff; Verification tab, 229 kicad MCP tools).
Slice 21: project lifecycle §1 (new-project wizard, save-all/
save-as with library relink/save-a-copy, autosave + rotating
backups + crash recovery, external-change detection, read-only
outside workspace, legacy-format detection + library conversion
with migration report, path-variable scopes, embedded-file
inventory, project notes, version snapshots, lock presence,
revision diff, ERC/DRC change log; Project tab, 248 kicad MCP
tools). Slice 22: schematic fields/BOM/variants §2 (custom fields +
flags round-trip, fields table, bulk/regex edits, grouping, named
variants with DNP/value/field overrides, preset BOMs incl. JLCPCB/
PCBWay, supplier links; Fields tab, 256 kicad MCP tools).
Slice 23: routing + track editing §5 (45°/90°/free corner modes,
highlight/shove/walk-around router modes, typed vias with stackup span
rules, width/layer switching, diff pairs + polarity swap + skew,
length/delay readout + serpentine/sawtooth tuning, chain edit,
drag/break/heal, unroute scopes, cleanup, fanout, arc tracks,
teardrops, via stitching/shielding; Routing sidebar section,
287 kicad MCP tools). Slice 24: zones/keepouts/copper §5 (full zone
settings + filled-polygon round-trip, Clipper2 server fill with
thermal spokes/clearance cutouts/island removal, hatched fill,
keepout violations, zone manager, copper shapes/net ties; Zones
sidebar, 302 kicad MCP tools). Slice 25: board graphics/outline §5
(arc/textbox/dimension/barcode/image/table model + round-trip, outline
analysis + DXF/footprint/graphic sources, dimension engine, QR/Code39/
EAN-13 barcodes, stackup/drill tables, origins; Graphics sidebar,
313 kicad MCP tools). Slice 26: schematic editor depth §2
(multi/box selection with kind filter, find + replace, block
move/rotate/mirror/copy/delete, align/distribute, inspector,
hover net highlight, zoom presets, named undo/redo; Schematic
edit sidebar section, 322 kicad MCP tools). Slice 27: schematic
symbols depth §2 (chooser with search/preview/favourites/recents,
multi-unit + De Morgan body styles with `Logic:74HC00`, properties
dialog with custom-field reorder and flags, pin table with nets,
change symbol, update from library, link status, edit in symbol
editor, PWR_FLAG/net-tie/jumper/test-point/mounting-hole/logo
built-ins, U1A suffixes; 332 kicad MCP tools). Slice 28: schematic
wires/buses/labels §2 (orthogonal/45°/free routing, endpoint snapping,
auto T-join junctions, no-connect flags, thick buses + diagonal bus
entries, bus aliases/vector/group members joining member nets, local/
global/hierarchical labels with shapes and text properties, naming
precedence, per-net colours, wire drag/break/delete segment-vs-chain;
348 kicad MCP tools). Slice 29: schematic hierarchy §2 (sheet boxes +
pins round-trip, embedded subsheet documents, navigator tree + search,
enter/leave breadcrumb navigation, create-from-selection/import,
pin↔label synchronisation, project-wide nets, intersheet references,
reused subsheets with per-instance annotation; Hierarchy sidebar
section, 365 kicad MCP tools). Slice 30: annotation + ERC editor
depth §2 (hierarchy annotation scope/order/first-free/by-sheet
numbering with preview, multi-unit one reference, manual reference
rename with duplicate detection, project ERC with click-to-locate
markers + severity filter, editable 12×12 pin-conflict matrix,
stored exclusions/severities, live debounced server ERC;
Annotation & ERC sidebar section, 370 kicad MCP tools). Slice 31:
netlist/board synchronisation §2 (forward annotation dialog with
match-by-reference/path, reassign + delete-extra options, live
change-report preview, back-annotation with collision refusal,
cross-probing both ways, `(path …)` identity round-trip; Board sync
sidebar section, 374 kicad MCP tools). Slice 32: schematic graphics,
text, page setup and plot §2 (text/text boxes/shapes/image/table model
with KiCad node round-trip, hyperlinks opening in the Browser panel,
drawing-sheet frame + title block, paper/orientation/margins, plot to
PDF/SVG/DXF/HPGL/PostScript colour or BW per-sheet or all sheets with
scale; Graphics & page setup sidebar section, 379 kicad MCP tools).
Slice 33: board setup + stackup §5 (layer types/user names, technical
toggles, per-layer opacity/solo/favourites, colour themes with JSON
import/export, high-contrast dimming, layer presets, per-entry stackup
editor with finish/mask/silk, board/aux/grid origins, grid presets and
magnetic pad/track-end/graphic/origin snapping; Board setup section,
386 kicad MCP tools).
Slice 34: design blocks + cleanup §2 (save selection/sheet as
origin-normalised block with SVG preview + embedded symbol defs,
project/account library with search + JSON export/import, place with
re-annotation and per-instance field overrides, schematic cleanup of
dangling wires/labels/orphan junctions/no-connects/unused embedded
defs with dry-run report, grid alignment report + snap; Design
blocks & cleanup sidebar section EN/CS/SK, 391 kicad MCP tools).
Slice 35: custom design rules §5 (`.kicad_dru` parser with
line-numbered errors + canonical serializer, condition language over
item descriptors, 14-constraint catalogue, file-order resolution with
provenance, DRC enforcement for clearance/creepage/track width/via
diameter+count/hole size+clearance/edge/silk/courtyard/diff-pair
gap/length/skew/zone connection; Board Setup editor with highlighted
preview, import/export and item-pair tester EN/CS/SK, 395 kicad MCP
tools).
Slice 36: design-rule settings §5 (full global-constraint panel
fields incl. via/annular/silk/text, net class colour picker +
visibility, teardrop settings global/per-class/per-pad/per-via with
board teardrop plan, tuning profiles with per-layer delay and
per-net delay maths, via protection front/back + per-class
overrides; Design rule settings section EN/CS/SK, 398 kicad MCP
tools).
Slice 37: placement depth §5 (footprint properties/fields/DNP/
exclude flags with .kicad_pcb round-trip, change footprint keeping
position/nets, update from library per footprint/all with locked
skip report, edit in footprint editor from board, lock tracks/vias/
graphics, groups move/rotate/copy, footprint-local ratsnest with
net-class colour/visibility, courtyard clearance halos; Placement
depth section EN/CS/SK, 405 kicad MCP tools).
Slice 38: schematic directives §2 (pin swapping within a placed
unit with electrical-type eligibility + composed remap in net
compilation, auto-placement of remaining package units in an
occupancy-skipping grid, net-class directive labels
(`netclass_flag` round-trip) with custom rule parameters, priority
resolution and stated conflicts, SPICE-vs-net directive inventory;
Pins & directives section EN/CS/SK, 415 kicad MCP tools).
Slice 39: project settings §1 (project net classes with patterns/
assignments, board constraints, schematic+board text/graphics
defaults, field name templates, global+project library-table view
with pinned libraries, simulation model paths, 3D model search
paths — all persisted in the real `.kicad_pro` document with
unknown-key preservation; Project settings section EN/CS/SK,
420 kicad MCP tools).
Slice 40: board navigation §5 (item catalogue with rotation-aware
bounds, selection filter by kind/layer, smallest-first click
cycling, intersect/contain box select, diacritics-folded ranked
find with jump/highlight, measure with feature/grid snap,
net/length/clearance inspectors, zoom-to-fit, visibility toggles;
Navigate & inspect section EN/CS/SK, 430 kicad MCP tools).
Slice 41: project home §1 remainder (recent projects UI with
pin/remove/clear/search/missing, grouped project tree, templates
gallery with outline previews, user-templates directory scan,
title-block/page-settings editor applied to sheet + board with
`.kicad_pcb` paper/title_block round-trip; Project home section
EN/CS/SK, 435 kicad MCP tools).
Slice 42: schematic canvas §2 remainder (middle/space-drag + scroll
pan, wheel/pinch zoom anchored at cursor/midpoint, viewport-clipped
dot/line grid with mil/mm spacing + show/hide, Alt snap override for
placement/wires/dragging, drawn small-cross/full-sheet/dot cursor,
rulers + absolute/relative-origin readout; Canvas section EN/CS/SK,
444 kicad MCP tools).
Slice 43: schematic clipboard §2 remainder (versioned clipboard
payload with embedded symbol definitions as system-clipboard text +
per-account slot fallback, copy/cut/paste at cursor across sheets and
projects, paste special keep/re-annotate with multi-unit packages kept
together and collision warnings, selection drag stretching attached
wires with orthogonal elbows; Clipboard block EN/CS/SK, 449 kicad MCP
tools).
Verified by `scripts/kicad-smoke.ts` + unit tests (438 checked /
93 open).

### 5.15 CAD (Fusion 360 parity) — slices 1-11 done
718-item checklist in `docs/parity/fusion360.md`; plan + contract in
`docs/plans/fusion360-editor.md`. Patrik approved the recommended stack
(OpenCascade server-native, planegcs solver, CalculiX, three.js viewport;
ADR-0029). Slice 1: `cad` panel, sketch (line/arc/circle profiles) +
extrude (new/join/cut) feature program persisted per account
(`cad_designs`), OCCT kernel worker server-side (`ops/cad/kernel.py`),
tessellated three.js viewport, mass properties, STEP AP214 import/export,
`cad.*` tRPC procedures auto-projected as MCP tools. Verified by
`scripts/cad-smoke.ts` (analytic volume/area, STEP round-trip).
Slice 2: sketch constraint solver (`src/lib/cad/solve-sketch.ts`,
Levenberg-Marquardt over entity parameters, server-side via
`cad.solveSketch` + solve-before-recompute so driving dimensions drive
the solid): coincident/point-on-object/collinear/concentric/midpoint/
tangent/equal/parallel/perpendicular/horizontal/vertical/fix/symmetry
constraints, driving + driven dimensions (linear H/V/aligned, radius,
diameter, angle, point-line; inline units), DOF/redundant/conflicting
diagnostics from Jacobian rank, drag targets, constraint glyphs + list
in panel, inference on profile close. 27 parity boxes flipped.
Verified by `scripts/cad-solver-smoke.ts`. Solver note: implemented as
the plan's LM architecture in TypeScript; planegcs remains the fallback
if robustness stalls on spline/tangent chains. Slices 3–6: solid core,
sweep/loft/coil/pipe/split, construction geometry + surfaces, sheet
metal (rule library, flange/edge-flange/hem/contour/bend/punch/unfold,
flat pattern with DXF/bend table/nesting), assemblies (components,
joints, motion links, interference/clearance/BOM), parametric history
(timeline marker, feature groups, configurations/design table,
unit-aware + conditional parameter expressions, CSV), materials &
appearance (physical/appearance libraries, per-body/component/face
assignment, live mass, decals, calibrated reference canvases),
simulation (voxel hex-8 FEA studies), generative design (SIMP
topology optimisation outcomes per material × manufacturing method,
job progress/cancel, outcome exploration/scatter/insert), CAM
(setups/stock/WCS/machines, tool library + cutting presets, 2D
toolpaths as a cancellable job, stock-removal simulation,
Fanuc/Haas/Mazak/GRBL/Marlin G-code posts, setup sheet), CAM 3D
milling strategies + turning + probing + additive (orientation/
supports/slicing/3MF) + laser/plasma/waterjet cutting + nesting +
inspection/stock verification, drawings (ISO/ASME sheets, title blocks,
base/projected/section/detail/auxiliary/break/exploded/flat-pattern
views, driven dimensions + tolerances/fits, GD&T/datum/surface/weld/
balloon annotations, BOM/hole/bend tables, out-of-date update, PDF/DXF/
SVG export, print calibration), render & animation (render scenes,
environments, ground shadow/reflections, focal/DOF camera, batch
queue, turntable, gallery, storyboards with transform/explode/camera/
visibility/joint actions, trail lines, MP4/WebM publish), electronics
(linked PCB outline/components/keep-outs/enclosure fit/cooling/ECAD
STEP+IDF), customisation (toolbar pins, shortcut bar, marking menus,
Fusion keybindings, mouse presets, preferences, add-ins, script
console, macros, batch), accessibility (announcements, accessible
tree/timeline, colour-vision-safe colour maps, contrast check, alt
text, reduced motion, large targets) + i18n core (locale
number/date/plural/dimension formatting, EN/CS/SK terminology,
keyboard help, diagnostics), verification harness (fixture corpus
with analytic mass references, 19-kind feature matrix, STEP
round-trip, assembly/sheet-metal/simulation/CAM/drawing/sketch-solver
harnesses with stated tolerances, panel Verification section,
`cad.verification*` auto-MCP) —
documents & projects (7 templates incl. direct-modelling/sheet-metal/
drawing/manufacturing/electronics, searchable library with pinned/
recent/project/folder/trash, design + custom properties, document
settings with display units incl. fractional inches, server thumbnails,
autosave + crash-recovery snapshots, `cad.documents.*` auto-MCP),
versioning & branching (every save a version, preview/restore/
annotate/milestone, feature+parameter compare, copy-on-write branch,
feature-level three-way merge with conflict report + resolutions,
external-reference version pinning honoured at recompute,
out-of-date warning + update-all with change summary, where-used,
`cad.versioning.*` auto-MCP), collaboration (share by email with
view/comment/edit/admin enforced in get/save, expiring/password/public
links with hashed tokens, presence + author-coloured remote selection,
comments pinned to faces/edges/components with replies/@mentions/markup,
activity feed, exclusive check-out lock, offline queue sync with
conflict surfacing, `cad.collaboration.*` auto-MCP), import
(STEP/IGES solids via OCCT, DXF/SVG to layer sketches, STL/OBJ/PLY/3MF
mesh bodies with colours/materials, unit detection + override,
heal/stitch, import as base feature/new body/new component/new
design, editable `kind:import` timeline feature, insert linked
component from another design, ISO standard-part catalogue generated
as editable features, decoder-status catalogue for SAT/Parasolid/
Fusion/native/DWG/Rhino/SketchUp, `cad.import.*` auto-MCP), export
(STEP AP203/AP214/AP242 XCAF with assembly structure/names/colours,
IGES, STL binary/ASCII with deviation/angle/max-edge refinement,
3MF per-body colour/material, OBJ+MTL, glTF Y-up PBR, USDA, PLY,
selected-instance export, per-component batch ZIP, sketch DXF with
layers/units, flat-pattern DXF bend layers + bend table, BOM
CSV/XLSX with mass, parameters table CSV, CAM setup sheet + tool
list, simulation report + drawing PDF, writer-status catalogue for
SAT/Parasolid/Fusion/DWG/3D-PDF, `cad.export.*` auto-MCP) —
viewport/navigation/selection (§2: standard views, ViewCube,
named views + workspace bookmarks, home, perspective/orthographic
+ focal, display styles + hidden-line quality, section plane +
area analysis, visibility isolate/invert, selection filters/sets/
select-by, measure/inspect COM/bbox/draft/thickness/interference,
`cad.viewport.*` auto-MCP), sketch geometry (§3: rectangle/
circle/arc/ellipse/polygon/slot/spline/conic builders, mirror/
pattern/offset/trim/extend/break/fillet/chamfer/scale/move-copy,
profile/health analysis, snap candidates, `cad.sketch.*`
auto-MCP), sketch hosts/roles/text/projection (§3: origin
XY/XZ/YZ, planar-face, construction-plane and tangent-cylinder
hosts with orientation, lifecycle/visibility/auto-hide, entity
roles excluded from profiles, sketch points, stroke-font text
straight/on-path/exploded, project + mesh-section intersect,
DXF/SVG curve import into the active sketch), hole/thread depth, fillet/chamfer dress-up depth (variable/chord/face/full-round/setback, chamfer modes, tangent chains) and patterns/mirror depth (face/arbitrary mirror, rectangular extent, path pattern, target/compute types, nested) — 528/718 parity boxes, analytic verification in `scripts/cad-smoke.ts`.

### 5.16 3D Model (Blender parity) — slices 1–28 live, 29–34 built
Slice 34 (§16 video sequencer core, stacked on 33):
timeline/fps/preview-range/markers/snap settings, all strip types
(movie/image/sequence/sound/scene/mask/meta/adjustment/text/
colour/effect) with blend/alpha/fades/crop/transform/proxy/cache/
colour-space, retiming keys/freeze/speed/reverse, transitions +
effect strips, strip modifiers evaluated, sound volume/pan
keyframes + pitch + audio mix, text/scene/mask/meta strips,
scopes (histogram/waveform/vectorscope/luma), channel-overlap
conflicts, magnetic snapping, multicam select, copy/paste,
render/mixdown plan tied to §15, Video Sequencer sidebar section;
`blender.sequencer/sequencerEvaluate/sequencerOperator` auto-MCP.
Slice 36 (§18 scripting & add-ons, stacked on 35):
text data-blocks + highlight/find-replace/templates, sandboxed
Python-subset interpreter server-side (import allowlist bpy/math,
step/output/time limits) against a bpy facade
(data/context/ops/types/props/utils/path/app), script operators/
panels/menus/property groups/gizmo groups registered and callable
via bpy.ops, app handlers + timers + keymaps, console with
persistent namespace + autocomplete, add-on manager (27 bundled,
manifest install/update/enable/remove/search) + extension manifest
validation/repositories, Node Wrangler core, driver custom
functions, auto-run trust gate, headless jobs, Scripting sidebar
section (EN/CS/SK); `blender.scripting/scriptingEvaluate/
scriptingOperator` auto-MCP.
Slice 35 (§17 motion tracking & masking, stacked on 34):
clip/tracks/markers model, SAD+NCC pattern matching + search,
motion-model fits (translation/similarity/affine/perspective),
Brown distortion distort/undistort, camera-solve readout +
scene setup, 2D stabilization transform, spline masks with
feather/parent-track/layers/blends + raster coverage, JSON/USD
export + JSON import, Motion Tracking sidebar section;
`blender.tracking/trackingEvaluate/trackingOperator` auto-MCP.
Slice 33 (§15 rendering & compositor core, stacked on 32):
Eevee/Cycles/Workbench settings, output/colour-management/film/
performance/freestyle/light-linking/stereoscopy/camera settings,
view layers + full pass catalogue + AOVs, render plan (tiles/
frames/#### outputs/sample+memory estimates/warnings), AgX/Filmic/
PBR-Neutral/Raw/False-Colour transforms, compositor catalogue
(70+ nodes) with topological RGBA-buffer evaluation (colour/filter/
vector/converter/output subset live, rest catalogue + warnings),
job queue state machine, render slots + metadata stamp, freestyle
SVG, Rendering & Compositor sidebar section;
`blender.renderSettings/renderPlan/renderOperator` auto-MCP.
Slice 32 (§14 grease pencil core): blank/stroke/monkey/line-art
presets, 10 brushes + draw capture (stabilizer/jitter/pressure),
eraser point/stroke/soft, sculpt/vertex/weight paint strokes,
layers/materials, keyframes + interpolation + onion skinning,
24 modifiers + 8 shader effects evaluated, convert curve/mesh,
SVG import/export, Grease Pencil sidebar section with draw pad;
`blender.greasePencils/greasePencilEvaluate/greasePencilOperator`
auto-MCP.
Slice 31 (§13 animation core, stacked on 30): actions/F-curves
(constant/linear/Bézier + easings, modifiers, extrapolation),
keying sets + auto-key, NLA tracks/strips blending, drivers
(scripted expression parser + variables), markers, shape keys,
bake action, timeline Animation section; `blender.animation/
animationEvaluate/animationOperator` auto-MCP.
715-item checklist in `docs/parity/blender.md`; plan + contract in
`docs/plans/blender-editor.md`. Live: WebGPU viewport + object mode +
glTF import/export, edit mode with server mesh operators (extrude,
inset, subdivide, bridge, edge + vertex bevel, loop cut with
smoothness/even/flipped, bisect plane cut, knife (occlusion/cut-through/snap/axis/angle), proportional transform,
mirror, normals, statistics), modifier stack (Array/Mirror/
Subdivision/Solidify/Simple Deform/Triangulate/Smooth/Geometry Nodes) and constraint
stack evaluated server-side, curve objects (Bézier/NURBS/poly,
bevel tube + extruded profile evaluation, curve operators,
convert-to-mesh), metaball objects (five element types, implicit-field
marching-tetrahedra evaluation, family sharing, wire/bounds display),
text objects (HarfBuzz shaping, alignment/spacing/shear, text-box
wrap + justify, extrude/bevel/offset/fill, follow-curve,
convert to mesh/curve), NURBS surface objects (tensor-product
rational B-spline net, U/V order/resolution/cyclic/endpoint/weights,
patch/cylinder/sphere/torus presets, surface operators),
lattice objects (U/V/W grid, per-axis linear/cardinal/B-spline
interpolation, outside flag, resampling operators) with the Lattice
deform modifier (strength, both evaluated transforms, glTF applied),
empty/light/camera/speaker objects (8 empty display types + image
billboard, point/sun/spot/area lights with illuminance readout,
camera lens/sensor/shift/clip/DOF/passepartout with FOV readout,
speaker distance models + cone with gain readout; glTF cameras +
KHR_lights_punctual), volume objects (named voxel grids,
clipping/step rate/threshold volume-to-mesh/slice display,
Principled Volume binding) and point cloud objects (radius/colour,
typed attribute columns, distribution presets, glTF POINTS export),
sculpt mode (30 brushes incl. elastic/pose/boundary/cloth/
multiplane scrape/simplify/topology/plane over deterministic
server strokes — space/airbrush/anchored/line/curve methods,
seeded jitter, lazy mouse, hardness, pressure toggles,
falloff/mirror+radial+tile symmetry + symmetry lock — mask +
face sets + paint colour + hidden faces on the mesh,
mask/face-set (by normals/sharp edges, boundary smooth)/mask-by
(incl. box/lasso)/hide (incl. lasso, hide others)/trim operators,
10 filters incl. cloth, voxel remesh, dyntopo flood + per-dab
split/collapse, multiresolution levels with propagate/reshape/
apply-base/delete/unsubdivide/rebuild; viewport stroke capture +
brush ring + Alt-drag lasso), vertex + weight paint modes (draw/blur/smear/fill/
gradient tools, 8 blend modes, vertex groups with lock/
auto-normalize/mirror-weights, dirty vertex colours, palettes,
weight-ramp viewport), brush system completion (F/Shift+F
modal sizing, falloff + pressure curve editors, texture-masked
brushes procedural/image with tiled/stencil/3D mapping, normal
radius, stabilizer, per-mode brush assets in the scene
document), UV unwrapping & editing (seam-island rigid unfold,
smart/cube/cylinder/sphere/project-view/lightmap/follow-active-
quads/reset, seams from sharp edges/UV islands, island packing
with margin/rotation/UDIM, average island scale, minimize
stretch with pins, align/weld/stitch/mirror/flip/rotate/sort/
snap, multiple UV maps with active+render, distortion/coverage
statistics, layout + test-grid SVG export, generated-coordinate
fallback, glTF TEXCOORD_0 from the render map, island canvas in
the sidebar), shading/materials core (material data-blocks with
full Principled BSDF inputs, slots with per-face assignment +
select/copy/link/single-user/fake-user/purge, 14-preset library,
preview thumbnails, per-slot physical viewport materials,
glTF per-slot primitives + KHR transmission/ior/clearcoat/
sheen/specular/iridescence), shader node graph (60+ node
catalogue, validated graph operators, deterministic server-side
evaluation of procedural textures/closures driving Principled
inputs, evaluated viewport/glTF, shader editor section with
preview), image data-blocks + texture paint (generated/uploaded/
packed images with colour-space/alpha/interpolation/extension,
paint-slot channel layers with blend modes, UV-canvas painting,
viewport texture + glTF baseColorTexture), baking (14 bake
types in UV space from the evaluated graph, BVH shadow/AO,
margin/UDIM/selected-to-active/cage, bake-all naming pattern,
into image data-blocks), shader node groups (typed interface
with defaults/tooltips/panels, create-from-selection, nested
instances flattened for evaluation/viewport/glTF/baking,
ungroup/make-single-user, interface editor, JSON append/link
assets with dependencies), world + light shader nodes (world
data-blocks with active/multiple worlds, Background/Sky/volume
graph, Light Path camera-vs-shadow split, mist settings,
viewport + bake environment from the active world; node-based
lights with Emission/Light Falloff/IES driving colour/energy
per distance), geometry nodes core (node-group data-blocks +
geometryNodes modifier with exposed interface inputs, 56-node
catalogue, point/face/instance field evaluation, seeded
distribute-points + instance-on-points + realize, named
attributes, spreadsheet + warnings readout), particles & hair
core (per-object emitter/hair systems, deterministic seeded
emission faces/verts/volume, Newtonian/keyed/none physics,
children + kink, groom brushes, bake cache, convert to
curves/point cloud, viewport echo), physics & simulation core
(rigid-body world: gravity/steps/iterations/split-impulse/time
scale, active/passive bodies with shape proxies, friction/
restitution/damping/groups/margin/sleep, 13 force-field types
with falloff + effector weights, 8 constraint types with
limits/springs/motor/breakable, presets, deterministic bake
cache + bake-to-keyframes), rigging & armature core (bones
edit operators extrude/subdivide/duplicate/dissolve/separate,
collections solo/hide, pose mode + library with blend, FK
evaluation, rest/pose toggle, symmetrize/auto-name L/R, bone
constraint stack modelled, automatic/envelope/empty skinning
into vertex groups, weight tools, linear-blend deform +
motion paths),
all auto-projected as MCP tools.
Remaining: knife project/modal tools,
image editor scopes, geometry-node breadth/zones, rigging/animation,
soft body/cloth/fluid, IK solving/animation, rendering, quadriflow/retopology.

### 5.16b Music (Spotify + Apple Music parity) — slices 1-33 in code
Panel `music`; 488-item checklist in `docs/parity/music.md` (314 checked / 174 open); plan + contract in `docs/plans/music-app.md`. Catalogue
search (MusicBrainz/Deezer/iTunes), LRCLIB lyrics, YouTube matching,
magnet/YouTube/HTTP acquisition with rights attestation, client-device
or server-DB residency, queue/playlists/smart playlists, library
browsing/history/statistics/export, WebAudio EQ/speed/A-B loop/sleep
timer, and metadata power (album artist/composer/genre/year/track/disc/
rating/BPM/key tags, single + batch editor, genre/composer/year views),
and listening stats/history (period dashboard, heatmap, streaks,
taste profile, searchable/exportable history, private mode), and
internet radio (Radio Browser directory, custom stations, favourites/
recent, ICY now-playing, proxied Icecast/Shoutcast + direct HLS),
and podcasts (RSS/Atom subscribe + Apple directory, episode sync,
resume/played state, bookmarks, OPML import/export), and Now Playing
(full view, artwork palette + blurred backdrop, analyser visualizers
with presets/fps/FFT/reduced-motion, server waveform overview seek,
lyrics offset, track-change notifications), server audio analysis
(loudness/BPM/key-Camelot/energy), automix harmonic set builder,
DJ creation tools (clip/ringtone/convert/mixtape), and playlist
import/export + tools (M3U/PLS/XSPF/CSV/JSON/text/iTunes-XML import
with library matching report, XSPF/PLS export, merge/dedupe/sort/
stats), global search + discovery (typo-tolerant ranked search, browse
home, explained local recommendations), and artist/album enrichment
(Wikipedia/Wikidata artist pages, MusicBrainz discography completeness
+ missing albums, follow alerts, credits/booklet images, release
variants, explicit/clean badges, own-stats popularity), and social &
sharing (per-surface privacy profile, token share links with
timestamps/expiry/revocation, share-card PNGs, follows + activity
feed, likes/comments/reports/blocks, save-shared-to-library), and
devices & remote control (Connect registry with heartbeat presence,
remote transport/volume, queue+position transfer between clients,
car mode), and offline & downloads (client Cache Storage downloads
of albums/artists/playlists/favourites at original/256/128/64 kbps
server-transcode quality, storage cap + eviction, auto-download,
unmetered-only, portable ZIP export, phone-sync QR).
and MCP & automation (agent playback control + queue-by-search,
now-playing/queue/stats MCP resources, build-playlist/rediscover/
focus-mix prompts, confirmation gating for tag write-back and
playlist replacement, natural-language smart playlists EN/CS/SK,
HMAC-signed webhook hooks for track/playlist/queue changes),
and accessibility & input (roving-tabindex keyboard lists +
typeahead, aria-live track announcements, shell focus ring,
reduced-motion pref, high-contrast computed-scrim Now Playing,
large-target transport + car mode, EN/CS/SK voice commands via
Web Speech API with typed fallback, podcast captions/transcripts
with active-cue follow, Okabe–Ito/Tol/monochrome visualizer
palettes).
Library health (slice 30) adds duplicate keep-best, missing-file
relink, corrupt quarantine, per-source quota usage and
backup/restore. Playback engine depth (slice 32) executes
ReplayGain/loudness gain, tone/balance/mono/night DSP, buffered
seek bar, resume positions, context sleep timer, intro skip and
bounded error recovery. Free & legal remote sources (slice 33) add Internet Archive + Audius search/browse/stream, Jamendo (free client id), Bandcamp/SoundCloud/FMA link-outs, per-source toggles, licence badges and licence-verified download. Library residency (slice 34) adds the track-locations model (multiple copies per recording, preferred copy, availability), the scored playback resolver, residency badges + storage filters, client-scan manifest diff, source-capability descriptors and quota usage, with a Residency section. Browsing depth (slice 36) adds album/artist/genre/composer pages, artist grouping toggle, folder tree, filter chips, column chooser, alphabet scrubber and grid density, with a Pages section. Playlist depth (slice 37) adds playlist pages with collage/custom cover, description, folders, pin, visibility, collaborators with editor access and activity, enhance suggestions, playlist radio, trash with 30-day recovery and version history, with a Playlist pages section (details jsonb, db:push on merge). Catalogue depth (slice 35) adds Discogs to the merged catalogue search (token-gated, needs-key stated), artist catalogue pages with grouped discography, album pages with tracklists, a deduped wishlist with owned/wanted matching, and per-hit action resolution, with a Catalogue section. Every `music.*` procedure is an MCP tool. Acceptance verified:
catalogue search finds Yzomandias with metadata and lyrics.

### 5.16c Video (VLC parity) — slices 1–22 live in code
Panel `video` (2026-12-27): Shaka Player (HLS+DASH+DRM; hls.js
rejected as HLS-only after researched comparison in
`docs/plans/video-player.md`) + JASSUB libass-WASM ASS subtitles +
WebVTT tracks, transport overlay, toolbar actions, PiP/fullscreen/
rate. Server ffprobe + direct/remux/audio-transcode/transcode
decision from client capabilities, Range direct stream, ffmpeg HLS
fMP4 segment cache, subtitle conversion/extraction endpoints,
`video.*` tRPC auto-projected as MCP tools, host-gated file sources.
Slices 2–6 add ABR ladder/burn-in/effects, library/playlists, convert/
record/stream-out, network relay/podcast/radio, and disc (DVD/Blu-ray/
VCD/SVCD/audio-CD + ISO9660/Joliet, title extraction, freedb) + capture
(browser camera/screen/mic, server device capture to HLS).
474-item checklist in `docs/parity/video.md` (367 checked); smoke
`scripts/video-smoke.ts`. Slices 20–26 add UPnP/DLNA cast + media server, declarative extensions/control (manifests, Media Session, omnibar verbs, phone remote), disc navigation depth (MPLS playlist order/angles/chapters playable per angle, DVD IFO titles/chapters/angles/region with per-angle cell assembly), interface customisation (§26 view modes, toolbar/column/docked-section editors, status readout, reduced-motion/high-contrast/colour-blind-safe, EN/CS/SK interface strings), VLC hotkeys (§27 full rebindable catalogue scoped to the Video panel, conflict readout, medium jump tier), and privacy & safety (§28 network-metadata opt-in default off, redacted stream credentials in recents, clearable per-account watch history, parental rating cap + salted-hash PIN, SSRF/host-gating/isolation catalogue, malformed-media containment), and performance & reliability (§29 startup/seek budgets with p95 sample assessment, realtime-factor 4K ladder fallback, cache caps + LRU eviction, fair per-account transcode queue, crash recovery at position, heap-slope session health, transcode CPU/Wh cost estimate), hard limits stated in-app (§30 DRM/EME, Dolby/DTS:X, BD-J/AACS, DVD CSS/region, hardware codecs, bitstream passthrough, codec patents, capture/disc access — each with live client probe verdict + workaround), and server pipeline (§31 probe cache with hash+size+mtime invalidation, decision matrix, remux/ladder/audio-transcode, segment-cache LRU quota, prioritised fair job queue, worker caps, conditional Range serving, HMAC signed expiring URLs, revisioned watch merge, context-bus payload), and home/storage (§32 continue-watching row with progress/remaining/next-up/remove, storage prune policies by age/budget, cache-only), menus (§33 VLC menu tree as data with live disabled reasons), and effects & filters (§34 named catalogue, chain editor with bypass/presets/CPU cost, luma threshold, 2×8 channel remapping matrix, live adjustment preview), and encoding matrix (§35 muxer/encoder catalogue, CBR/maxrate/bufsize, GOP/B-frames/tune/profile/level, fragmented MP4, raw elementary, failed-job log + retry), access modules (§36 catalogue/classifier/error actions), and session & state (§37 snapshot/recovery, per-file state, audio-focus/ducking, sleep timer, wake status, state export/import), and-more depth (§32 multi-view grid + audio focus, theatre queue rail, per-profile defaults, release calendar, HDR MaxCLL/FALL readout, smart-download + phone-remote pairing plans), and playback/timeline depth (§5/§6 stop behaviour, seeded shuffle + loop modes, master volume, OSD style, renderer status, live-DVR window, timeshift buffer plan, timeline bookmarks, seek-strategy decision), and containers & formats (§2 23-family catalogue, ffprobe-sniffing-wins classification with documented probe ambiguities, playback plan with moov-at-end/AVI-index repairs, animated-image loop + image-sequence planners, SWF/Smooth-Streaming/torrent status stated in-app), and video codecs (§3 22-family catalogue, Hi10P/10-12-bit/chroma/alpha classification from pix_fmt, direct-vs-transparent-transcode plan, HDR10/HDR10+/HLG/Dolby-Vision handling, BT.601/709/2020 primaries, 4K/8K/HFR ladder caps, anamorphic SAR/DAR + rotation + 3D per-eye geometry). Remaining: AI subs/transcript,
menu program execution, fetched poster art, MKV editions.

### 5.17 Settings — done (see §4)
Sections: general, appearance, editor, terminal, chat, browser, keychain,
clipboard, document (+ theme/pinned/keybindings/JSON views).

### 5.18 Removed (do not resurrect without Patrik)
Overview, Components, Virtual, Data/notes, standalone PDF (merged into
Document), pop-out windows.

## 6. Architecture requirements

- Licence AGPL-3.0-only (`LICENSE`). Stack: Bun, React 19, TypeScript,
  Rsbuild, Tauri native shell in `apps/native/` (never Electron), Dockview, Zustand, i18next, Tailwind 4 + shadcn Base UI Nova
  (33 ui primitives in use; toast/field are the Base UI forms), Biome, tRPC 11 +
  TanStack Query, Drizzle. ADR-0001…0006.
- Plain PostgreSQL (embedded cluster on VM), never Supabase. ADR-0002.
- Dev topology: Rsbuild 127.0.0.1:5173 proxies `/api` → Bun API
  127.0.0.1:3001; LiteLLM 127.0.0.1:4000; everything binds VM localhost;
  Mac access via private tunnel + tailnet-only Tailscale Serve. No public
  exposure of the dev stack; every commit pushed straight to GitHub
  (local branches always match remote).
- Remote: managed per-account Tailscale client (userspace tailscaled,
  serve HTTPS share link/QR, funnel opt-in) merged with SSH host
  management in the Remote tab (docs/plans/remote-tailscale.md, ADR-0032);
  anyone running Dockflow can open it on any tailnet device. Slice 3:
  subnet routes, exit-node advertising, DNS status, serve mappings,
  peer whois. Slice 4: account switching, Tailnet Lock status,
  route-approval readout, SSH-server toggle, serve path. Slice 5:
  daemon health warnings, cert domains, per-peer connection detail
  (direct/DERP/traffic/last-seen), bug-report ID.
- Self-recovery: systemd `dockflow-db/api/dev/tunnel/litellm`
  (Restart=always), tunnel retry loop heals Mac sleep/wake, 10-min
  watchdog runs `ops/ensure-stack.sh` on health failure (silent when
  healthy; worst ~10 min after VM replacement).
- Vendor component libraries: Hairline UI 319/343 (24 Pro blocks need
  All-Access), React Bits 242 TS-Tailwind variants; lint-exempt.
- Verification: `bun run verify` (format, lint, typecheck, unit tests
  in `tests/unit/` for pure libs, build, smoke tests, headless
  screenshot + flow tests in `scripts/e2e-flow.ts` — sign in, open
  panels, settings change, terminal echo — parity counts, docs
  freshness; contract `docs/plans/test-floor.md`).
  Headless Chrome at `~/workspace/tools/pwtest/`; screenshot + measure
  geometry for visual fixes; never use Patrik's credentials.

## 7. Auth requirements

- Better Auth email/password: **live**. Notes/settings/layouts/etc.
  per-user, session-gated; terminal WS rejects unauthenticated.
- One account control only: sidebar footer; global sign-in dialog; every
  SignInRequired panel has a working Sign in button. The dialog validates
  inline per field (pure `src/lib/auth-form/`), offers show/hide password,
  a caps-lock hint and a sign-up strength meter, and maps server errors to
  honest copy without revealing account existence (UX phase 7).
- GitHub: `gh` CLI device flow (no OAuth app) primary; OAuth provider
  wired with service scopes + account linking, env-gated, unconfigured.
- Google: provider wired (Drive/Calendar/Gmail read scopes), env-gated,
  **pending Patrik creating OAuth client** (`TODO.md`).
- Apple: code ready, **cannot go live on 127.0.0.1** — paid developer
  account + verified HTTPS domain required.
- Social providers must use the services' APIs, not just authenticate.

## 8. Security requirements

- Secrets in `.env`, never chat; `.env*` refused by file APIs and ACP fs.
- Path traversal/symlink guards on all file access; SQLite files confined
  to `data/`; ACP fs/terminal confined to project root with env allowlist.
- DB connection passwords + GitHub token AES-256-GCM encrypted at rest;
  `gh` config per-user `0700`.
- Keychain zero-knowledge: server stores ciphertext only; sensitive copies
  never enter clipboard history; clipboard clears after keychain copy.
- Browser proxy SSRF guard (loopback/metadata refused); wisp + fetch
  routes auth-gated; private tabs never persisted.
- Database SQL console read-only by default, single-statement
  engine-enforced; built-in internal tables owner-reveal only, raw SQL
  under a restricted role otherwise. App-internal directories (`data/`
  incl. GitHub tokens, `.git/`, `.postgres-data/`) are unreachable
  through file/document/git/agent surfaces.
- No public exposure of dev/API/DB/terminal/gateway.

## 9. Roadmap

1. **Finish + release** (Patrik 2026-12-28): drain everything started,
   `dev` green, live client verified, `main` release. GitHub device-flow
   login is verified working (2026-12-27).
2. **Chat provider key** — Patrik adds key to `.env`; verify models +
   streaming end-to-end. ACP real agents once CLIs/keys exist.
   Chat → Agent rename lands as its own slice.
3. **Sheet + Slide + Document parity** — stacks chosen and built;
   continue top-down against `docs/parity/` (server processing).
4. **Companion browser extension** (deferred by Patrik, build later):
   strips X-Frame-Options/CSP frame-ancestors in his real browser →
   real-origin iframes; DRM/passkeys/antibot solved natively; bridges
   navigation/history/downloads/permissions/autofill; proxy fallback.
   Detection stub exists. Possible antibot egress via Mac companion.
5. **Social login credentials** — Google (and GitHub OAuth if wanted)
   per `TODO.md`; Apple when a verified HTTPS domain exists.
6. Hairline Pro blocks (needs All-Access token); MySQL first real
   connection as its live test; Tauri desktop build on Mac.
7. **Illustrator-parity vector editor** — plan + contract in
   `docs/plans/illustrator-editor.md`, checklist `docs/parity/illustrator.md`
   (714 boxes); Patrik picks renderer/scene-graph/boolean/PDF-interpreter
   dependencies (plan §9), then implement in slices (server processing).

## 9.5 Performance requirements (2026-12-27)

Patrik: everything too slow; **lag/input latency prioritised over load
time**. Budgets: typing/omnibar/tab switch < 50 ms to paint; panel open
instant from idle-prefetched chunk; shell interactive < 2 s; initial
initial JS ≤ 2.6 MB raw / 700 kB gzip, CSS ≤ 550 kB raw / 80 kB gzip
(single source `scripts/perf-budget.ts`, enforced in `bun run verify`
with headless latency medians). Rules in
AGENTS.md "Performance". 2026-12-27 pass: simple-icons subset (dev
initial decoded 16.8 → 9.4 MB), Tailwind vendor source exclusion (prod
initial CSS 1,095 → 438 kB), all panels/dialogs/palette lazy +
idle prefetch, per-key settings subscriptions, query caching defaults,
chat message memoization, Rsbuild lazyCompilation/buildCache (needs dev
restart to take effect).

## 10. Non-goals

- Electron. Supabase. Public/multi-tenant SaaS. Pop-out windows.
- Forging DRM licences / bypassing CDM attestation (impossible, not just
  unwanted). VBA macro execution parity is tracked in parity docs as a
  status item, not promised.
- Resurrecting removed panels (§5.18) without Patrik asking.

## Sheet

Spreadsheet app (Univer grid, server calculation + xlsx via ExcelJS,
Postgres persistence, MCP tools). Contract: `docs/plans/sheet-app.md`;
parity: `docs/parity/sheet.md`. Slice 1 landed 2026-12-27.

## 11. Open questions

- Whether `.md/.txt/.html` opening in Document (not Code) is wanted.
- Toolbar-actions element missing from default layout — wanted back?
- Audit 2026-12-27 (`docs/AUDIT.md`): browser tab load failure, security
  items, spacing leftovers, perf — fix order proposed there.
- Audit test accounts in DB — delete or keep as fixtures?
- Broader standards plan: deferred to later (Patrik 2026-12-28); the
  `standards-audit` gate in AGENTS.md binds today.
- Top-level `plugins/` tree: plan-only, no plugin runtime yet.

## Appendix — superseded status fragments

Historical fragments below duplicate §4/§5 headings with older counts;
the sections above are canonical. Kept until a dedupe slice merges any
unique slice inventory upward.

| App version display: Settings header + `app-version` shell element (Dockflow title bar, VS Code status bar by default, other profiles skip; `general.appVersionFormat`), version single-sourced from package.json (`docs/plans/app-version-display.md`) | done |
| Omnibar contribution system: active panel drives omnibar (files, settings, chat send, DB tables, code+symbols, diagrams, git, GitHub, terminal, browser address, keychain, document); `Cmd+K` global palette, navigator select sets context (panel vs Workspace, no scope pill in the bar), Escape returns, `mod+l` focus; placement header/statusbar/sidebar/hidden/floating | done |
tracked in `docs/parity/document.md` (789 items, 304 checked; §6 Layout + Arrange, §9 Review, §10 View, §11 Fields landed). ADR-0016.
### 5.12 Sheet (Excel parity) — slices 1-11
Home Font/Alignment/Number formatting + merge slice 11), xlsx/CSV/TSV
(112 checked / 742 open). Contract `docs/plans/sheet-app.md`.
### 5.13b Image (Photoshop parity) — slices 1–30 built
652-item checklist in `docs/parity/photoshop.md` (compound boxes flip only
mask density + quick mask, probes 12/12; 368 image tools).
### 5.13c Vector (Illustrator parity) — slices 1–28 built
714-item checklist in `docs/parity/illustrator.md` (431 checked / 283 open); view system (§18 rulers/grid/guides/zoom/navigator/info/perspective define+presets, `docs/plans/vector-view-system.md`), plan +
Verified by `scripts/kicad-smoke.ts` + unit tests (400 checked /
131 open).
auto-MCP) — 481/718 parity boxes, analytic verification in `scripts/cad-smoke.ts`.
### 5.16 3D Model (Blender parity) — slices 1–28 live, 29–31 built
474-item checklist in `docs/parity/video.md` (306 checked); smoke
`scripts/video-smoke.ts`. Slices 20–26 add UPnP/DLNA cast + media server, declarative extensions/control (manifests, Media Session, omnibar verbs, phone remote), disc navigation depth (MPLS playlist order/angles/chapters playable per angle, DVD IFO titles/chapters/angles/region with per-angle cell assembly), interface customisation (§26 view modes, toolbar/column/docked-section editors, status readout, reduced-motion/high-contrast/colour-blind-safe, EN/CS/SK interface strings), VLC hotkeys (§27 full rebindable catalogue scoped to the Video panel, conflict readout, medium jump tier), and privacy & safety (§28 network-metadata opt-in default off, redacted stream credentials in recents, clearable per-account watch history, parental rating cap + salted-hash PIN, SSRF/host-gating/isolation catalogue, malformed-media containment), and performance & reliability (§29 startup/seek budgets with p95 sample assessment, realtime-factor 4K ladder fallback, cache caps + LRU eviction, fair per-account transcode queue, crash recovery at position, heap-slope session health, transcode CPU/Wh cost estimate), hard limits stated in-app (§30 DRM/EME, Dolby/DTS:X, BD-J/AACS, DVD CSS/region, hardware codecs, bitstream passthrough, codec patents, capture/disc access — each with live client probe verdict + workaround), and server pipeline (§31 probe cache with hash+size+mtime invalidation, decision matrix, remux/ladder/audio-transcode, segment-cache LRU quota, prioritised fair job queue, worker caps, conditional Range serving, HMAC signed expiring URLs, revisioned watch merge, context-bus payload), and home/storage (§32 continue-watching row with progress/remaining/next-up/remove, storage prune policies by age/budget, cache-only), menus (§33 VLC menu tree as data with live disabled reasons), and effects & filters (§34 named catalogue, chain editor with bypass/presets/CPU cost, luma threshold, 2×8 channel remapping matrix, live adjustment preview). Remaining: AI subs/transcript,
> code. Owner: Patrik. Name "Dockflow" is a placeholder chosen by Percy;
| Stacking themes + profiles (ADR-0024): profile = folder of JSONs (profile/layout/color/ui-icons/file-icons/context-menu), built-in Dockflow/VS Code (Dark/Light Modern exact-match layers, plan `docs/plans/vscode-profile.md`, parity `docs/parity/vscode.md`)/Claude/ChatGPT/macOS/Windows/Zed (One Dark/One Light exact hex, plan `docs/plans/zed-profile.md`), no profile special-case components (general customisation options only), ordered stack editor, settings scoped per profile (switch restores each profile's own settings, plan `docs/plans/settings-per-profile.md`), folder/zip import-export, VS Code + Zed theme import, icon packs/mappings/custom SVG uploads | partial (built + smoke/headless verified; server restart needed for data/profiles folder mirroring) |
requests, Insights (pulse/contributors/activity/frequency/traffic/fork network), Packages (list/versions/delete/restore); issue/PR filters + templates (search syntax, issue forms, PR templates), PR merge readiness (mergeability guidance, update branch, auto-merge, merge queue, CODEOWNERS + required reviews, linked closing issues, check detail/annotations/re-run), issue relationships/development (sub-issues + progress, issue types, transfer, linked PRs/branches, saved replies, convert-to-discussion recreate), shell integration (route history + back/forward, route-following toolbar, keybindings, paste/omnibar deep links, clone into workspace, per-account last-route persistence, full-thread context capture for Chat/Percy/ACP), repository-home completion (GeoJSON/STL previews, symbol navigation, About editor + environments, code-search jump to line), Actions completion (workflow file view/edit, starter workflows, usage/billing minutes, compare tags from a release), PR detail completion (full diff view split/unified + whitespace + file tree + viewed sync, Copilot assignee, project picker), organisation settings (profile, member privileges, Actions permissions/allowed patterns/workflow defaults, org secrets/variables, audit log, SAML/SSO state), wiki (server-cloned <repo>.wiki.git, page list/view/search/edit/rename/delete/history/revisions, sidebar/footer, wiki-link navigation), discovery (Explore trending/topics/Marketplace, mirror-clone repository import, social-preview display, pinned/pinnable state), revert/cherry-pick (server clone + real git, branch + PR, conflict reporting, local guidance), GitHub Enterprise hostname (per-account host, device flow + Octokit /api/v3 + clone URLs follow it, deep-link routing + canonical/permalink/raw/clone URLs follow the connected host, other-host URLs never route in-app), Codespaces + Copilot settings (codespace lifecycle + sealed-box user secrets, org Copilot billing/seats), i18n EN/CS/SK for shell/list/repo-header/tabs/shared plus Explore/Wiki/Discussions/Gists, issue/PR thread detail/meta, Actions/workflow-file, Security (alerts/policy/advisories/dependencies/CodeQL/bypass), Insights/Packages/Releases, Codespaces/Copilot/connect dialog, issue relations/PR readiness/PR files code/refs (file view modes/previews/edit-rename-delete, branches/tags/commits/compare/protection/revert-cherry-pick) global search/notifications/account (search types/sorts/syntax help/saved searches, notification grouping/reasons/watch level, SSH/GPG keys/emails/blocked/Sponsors/social) Projects (list scopes/search/create, board/table/roadmap, add draft/issue/PR, fields, settings/linked repositories/workflows/status updates, item cards) settings/admin (general/features/merge options, collaborators/invitations/teams, rulesets, webhooks/deliveries, Actions permissions, secrets/variables, environments, deploy keys, Pages, moderation, danger zone) and orgs (list/detail, people/teams/outside/invitations, team dialog/members/repositories, org settings profile/privileges/Actions/secrets/audit/SAML) and remaining chrome (repo-home, profile/social, repo-detail lists/create dialogs/create-file, thread filters) via the `repository.*` namespace (2165 keys, i18n parity box closed); parity 171/176 after slice 46 (discussion labels/reactions/upvote/poll/close-reopen-delete + comment/reply reactions, upvotes, edit/delete; review-thread resolve/unresolve + suggested-change apply + Copilot reviewer + review-comment edit/delete/reactions; Dependabot create fix PR)).
- **Percy bridge:** pinned Percy conversation wired to this exact Muse
  chat via file mailbox (`ops/percy-bridge.md`), owner-only, async
  meta-tools, ACP via `mcpServers`, Percy via bridge payload.
  Percy or ACP with canonical rendering + caps + sensitive exclusion;
requests, Insights (pulse/contributors/activity/frequency/traffic/fork network), Packages (list/versions/delete/restore); issue/PR filters + templates (search syntax, issue forms, PR templates), PR merge readiness (mergeability guidance, update branch, auto-merge, merge queue, CODEOWNERS + required reviews, linked closing issues, check detail/annotations/re-run), issue relationships/development (sub-issues + progress, issue types, transfer, linked PRs/branches, saved replies, convert-to-discussion recreate), shell integration (route history + back/forward, route-following toolbar, keybindings, paste/omnibar deep links, clone into workspace, per-account last-route persistence, full-thread context capture for Chat/Percy/ACP), repository-home completion (GeoJSON/STL previews, symbol navigation, About editor + environments, code-search jump to line), Actions completion (workflow file view/edit, starter workflows, usage/billing minutes, compare tags from a release), PR detail completion (full diff view split/unified + whitespace + file tree + viewed sync, Copilot assignee, project picker), organisation settings (profile, member privileges, Actions permissions/allowed patterns/workflow defaults, org secrets/variables, audit log, SAML/SSO state), wiki (server-cloned <repo>.wiki.git, page list/view/search/edit/rename/delete/history/revisions, sidebar/footer, wiki-link navigation), discovery (Explore trending/topics/Marketplace, mirror-clone repository import, social-preview display, pinned/pinnable state), revert/cherry-pick (server clone + real git, branch + PR, conflict reporting, local guidance), GitHub Enterprise hostname (per-account host, device flow + Octokit /api/v3 + clone URLs follow it), Codespaces + Copilot settings (codespace lifecycle + sealed-box user secrets, org Copilot billing/seats), i18n EN/CS/SK for shell/list/repo-header/tabs/shared plus Explore/Wiki/Discussions/Gists, issue/PR thread detail/meta, Actions/workflow-file, Security (alerts/policy/advisories/dependencies/CodeQL/bypass), Insights/Packages/Releases, Codespaces/Copilot/connect dialog, issue relations/PR readiness/PR files code/refs (file view modes/previews/edit-rename-delete, branches/tags/commits/compare/protection/revert-cherry-pick) global search/notifications/account (search types/sorts/syntax help/saved searches, notification grouping/reasons/watch level, SSH/GPG keys/emails/blocked/Sponsors/social) and Projects (list scopes/search/create, board/table/roadmap, add draft/issue/PR, fields, settings/linked repositories/workflows/status updates, item cards) via the `repository.*` namespace (1549 keys; remaining deep surfaces annotated); parity 170/176 after slice 37).
links/shapes+icons/SmartArt/charts/header-footer galleries + page numbering/highlight/align/character formatting (font/size/underline styles/advanced/OpenType features/run language)/paragraph formatting (line spacing, space before/after, indent, shading, borders, text direction)/list formatting (bullet library + custom symbol, numbering formats, start-at/restart, legal multilevel)/find-replace/outline/comments/word count), Typst
tracked in `docs/parity/document.md` (789 items, 143 checked). ADR-0016.
### 5.12 Sheet (Excel parity) — planned
Not built. 854-item checklist in `docs/parity/sheet.md`. Stack choice
pending Patrik (Univer recommended vs FortuneSheet vs custom); server-side
formula engine + xlsx parse/export per ADR-0017/0021.
### 5.13b Image (Photoshop parity) — slices 1–24 built
602-item checklist in `docs/parity/photoshop.md` (compound boxes flip only
fixture probes 12/12).
### 5.13c Vector (Illustrator parity) — slices 1–22 built
714-item checklist in `docs/parity/illustrator.md` (372 checked); plan +
brushes/symbols/masks, effects/envelopes/blends/repeats, formats/prepress,
stops with tint). All
Annotation & ERC sidebar section, 370 kicad MCP tools).
Verified by `scripts/kicad-smoke.ts` + unit tests (354 checked /
177 open).
`cad.versioning.*` auto-MCP) —
381/720 parity boxes, analytic verification in `scripts/cad-smoke.ts`.
### 5.16 3D Model (Blender parity) — slices 1–24 live
Subdivision/Solidify/Simple Deform/Triangulate/Smooth) and constraint
into image data-blocks),
Remaining: knife project/modal tools, node groups,
geometry nodes, rigging/animation, physics, rendering,
quadriflow/retopology.
### 5.16b Music (Spotify + Apple Music parity) — slices 1-30 in code
Panel `music`; 488-item checklist in `docs/parity/music.md` (262 checked / 226 open); plan + contract in `docs/plans/music-app.md`. Catalogue
backup/restore. Every `music.*` procedure is an MCP tool. Acceptance verified:
474-item checklist in `docs/parity/video.md` (235 checked); smoke
`scripts/video-smoke.ts`. Slices 20–22 add UPnP/DLNA cast + media server, declarative extensions/control (manifests, Media Session, omnibar verbs, phone remote), and disc navigation depth (MPLS playlist order/angles/chapters playable per angle, DVD IFO titles/chapters/angles/region with per-angle cell assembly). Remaining: AI subs/transcript,
tracked in `docs/parity/document.md` (789 items, 319 checked; §6 Layout + Arrange, §9 Review, §10 View, §11 Fields, §13 Styles & style sets landed). ADR-0016.
Verified by `scripts/kicad-smoke.ts` + unit tests (430 checked /
101 open).
DXF/SVG curve import into the active sketch), hole/thread depth, fillet/chamfer dress-up depth (variable/chord/face/full-round/setback, chamfer modes, tangent chains) and patterns/mirror depth (face/arbitrary mirror, rectangular extent, path pattern, target/compute types, nested) and draft/combine/move/align depth (pull axis/parting/split-face draft, combine keep-tool, point-to-point move, face/centre align) and form/T-spline
sculpting depth (primitive control nets, edit triad + soft
falloff, insert/subdivide/bridge/fill/crease/weld, mirror +
circular symmetry, thicken, finish-form solid/surface,
star/T-junction/self-intersection analysis) — 553/718 parity boxes, analytic verification in `scripts/cad-smoke.ts`.
Slice 39 (§21 performance & large scenes, stacked on 38):
scene statistics (objects/vertices/faces/triangles/bytes) with
instancing analysis (100k identical instances = 1 draw call),
frame-budget estimate vs target fps + 1M-triangle reference,
simplify settings (subdivision caps, texture limit, child
particles, AO/volume steps, frustum culling), evaluated-geometry
streaming chunks + compression + LOD proxy bands, progressive
load batches with placeholder bounds, dependency-graph tagged
updates (transform-only edits skip geometry) with parallel
batches, delta-undo memory budgeting with eviction,
simulation/render/bake job queue (priority, concurrency,
pause/resume/cancel), texture-cache budget with LRU/LFU
eviction, WebGPU/WebGL2 feature matrix, deterministic
evaluated-geometry hash, collaboration presence + deterministic
conflict resolution, Performance sidebar section (EN/CS/SK);
`blender.performance/performanceEvaluate/performanceOperator`
auto-MCP.
Slice 38 (§20 keyboard, mouse & input, stacked on 37):
blender + industry-compatible keymap presets with an 87-binding
catalogue across §2–§19, keymap editor (search, rebind, add/
remove/toggle, JSON import/export, restore defaults), modal
keymaps, numpad/3-button-mouse emulation, select-mouse, drag/
tweak/continuous-grab, tablet pressure/tilt and touch gesture
preferences, spacebar action, pie-on-drag, OS-aware shortcut
display, duplicate + Dockflow-shell conflict detection, panel-
focus scoping, numeric field expressions (units, functions,
driver `#`), drag-scrub with shift precision/ctrl step/reset,
colour fields (RGB/HSV/HSL/hex, palette, eyedropper, gamma),
Input sidebar section (EN/CS/SK); `blender.input/inputEvaluate/
inputOperator` auto-MCP.
Slice 37 (§19 workspaces, editors & customisation, stacked on 36):
15 built-in workspaces with editor-area layouts (23 editor types,
split/join/swap/duplicate, regions collapse/flip), workspace
add/duplicate/delete/rename/reorder + scene pin + add-on filter,
context-sensitive properties tabs, full preferences model, theme
presets + JSON/XML import/export, studio-light/matcap library,
quick favourites per mode, 7 pie menus, fuzzy operator/menu/node
search, tooltips with Python calls, status bar readout,
save/autosave + layout undo/redo, layout persistence in the scene
document and multi-panel revision sync, Workspaces sidebar section
(EN/CS/SK); `blender.workspaces/workspacesEvaluate/
workspacesOperator` auto-MCP.
tracked in `docs/parity/document.md` (791 items, 330 checked; §6 Layout + Arrange, §9 Review, §10 View, §11 Fields, §14 Tables, §15 Lists landed). ADR-0016.
tracked in `docs/parity/document.md` (789 items, 317 checked; §6 Layout + Arrange, §9 Review, §10 View, §11 Fields, §12 Sections landed). ADR-0016.
474-item checklist in `docs/parity/video.md` (289 checked); smoke
`scripts/video-smoke.ts`. Slices 20–26 add UPnP/DLNA cast + media server, declarative extensions/control (manifests, Media Session, omnibar verbs, phone remote), disc navigation depth (MPLS playlist order/angles/chapters playable per angle, DVD IFO titles/chapters/angles/region with per-angle cell assembly), interface customisation (§26 view modes, toolbar/column/docked-section editors, status readout, reduced-motion/high-contrast/colour-blind-safe, EN/CS/SK interface strings), VLC hotkeys (§27 full rebindable catalogue scoped to the Video panel, conflict readout, medium jump tier), and privacy & safety (§28 network-metadata opt-in default off, redacted stream credentials in recents, clearable per-account watch history, parental rating cap + salted-hash PIN, SSRF/host-gating/isolation catalogue, malformed-media containment), and performance & reliability (§29 startup/seek budgets with p95 sample assessment, realtime-factor 4K ladder fallback, cache caps + LRU eviction, fair per-account transcode queue, crash recovery at position, heap-slope session health, transcode CPU/Wh cost estimate), hard limits stated in-app (§30 DRM/EME, Dolby/DTS:X, BD-J/AACS, DVD CSS/region, hardware codecs, bitstream passthrough, codec patents, capture/disc access — each with live client probe verdict + workaround), and server pipeline (§31 probe cache with hash+size+mtime invalidation, decision matrix, remux/ladder/audio-transcode, segment-cache LRU quota, prioritised fair job queue, worker caps, conditional Range serving, HMAC signed expiring URLs, revisioned watch merge, context-bus payload). Remaining: AI subs/transcript,
| Desktop window manager: first-class tiling (columns/rows/grid/main+stack/main+bottom/centre-main/BSP/spiral/monocle, directional focus/swap/resize, equalize) AND first-class floating (drag/resize, z-order, always-on-top, snap halves/quarters/full with drag preview, picture-in-picture, minimize/restore) as peers; tile⇄float preserves geometry; workspaces (create/switch/move window, per-workspace layout + tiling-layout memory, overview mini-map thumbnails); window overview; drag tiled header to swap/snap; floating keyboard resize/move; window rules (panel glob → floating/tiled/snap/always-on-top/workspace, applied on open, Settings → Window rules editor with match tester); workspace rename/reorder/next-previous/move-and-follow; floating cascade/centre/cycle; sticky windows, show-desktop, duplicate workspace, floating grid arrange; scratchpad/special workspace (send/toggle-cycle/remove, centred floating peer over any workspace); named layout presets (save/apply/rename/delete arrangement snapshots, overview mini-map cards); display zones (virtual monitors single/halves/thirds/quadrants/main+side, snap window to zone, move between zones preserving relative geometry); focus modes click/focus-follows-mouse/strict + autoraise delay, focus-history back/forward; modal move/resize keyboard modes (arrows/hjkl, Tab switch, badge); persisted floating stacking order (raise/lower/bring-to-front/send-to-back, always-on-top band above normal windows, overview stack readout); commands/keybindings/context menu; settings + theme vars, profile defaults as data (contract docs/plans/desktop-tiling.md) | done |
tracked in `docs/parity/document.md` (789 items, 336 checked on agent/document-parity-slice18; §6 Layout + Arrange, §9 Review, §10 View, §11 Fields landed, §16 Equations + §17 Accessibility + §18 Printing merge-pending). ADR-0016.
Insert Links & Symbols hyperlinks/symbol-emoji catalogue slice 15,
Page Layout Page Setup & Scale to Fit slice 16,
Page Layout Themes gallery/colours/fonts/effects/.thmx slice 17), xlsx/CSV/TSV
(167 checked / 687 open). Contract `docs/plans/sheet-app.md`.
DXF/SVG curve import into the active sketch), hole/thread depth, fillet/chamfer dress-up depth (variable/chord/face/full-round/setback, chamfer modes, tangent chains) and patterns/mirror depth (face/arbitrary mirror, rectangular extent, path pattern, target/compute types, nested), draft/combine/move/align depth (pull axis/parting/split-face draft, combine keep-tool, point-to-point move, face/centre align) and surface depth (sweep with guide rails, guide-point patch, ruled/trim/extend/split, surface fillet/chamfer, continuity/zebra/project/wrap/silhouette analysis, surface browser) and form/T-spline sculpting (seven primitives, edit-form triad + soft falloff, insert/subdivide/bridge/fill/crease/weld, mirror/circular symmetry, thicken/pull/interpolate, finish to solid/surface B-rep, self-intersection validation) and history depth (dependency-checked drag reorder, edit-feature inputs, delete healing preview, lost-reference re-pick, per-component timeline, capture position, base feature, direct↔parametric conversion, configured insert, linked-parameter sync) — 578/718 parity boxes, analytic verification in `scripts/cad-smoke.ts`.
requests, Insights (pulse/contributors/activity/frequency/traffic/fork network), Packages (list/versions/delete/restore); issue/PR filters + templates (search syntax, issue forms, PR templates), PR merge readiness (mergeability guidance, update branch, auto-merge, merge queue, CODEOWNERS + required reviews, linked closing issues, check detail/annotations/re-run), issue relationships/development (sub-issues + progress, issue types, transfer, linked PRs/branches, saved replies, convert-to-discussion recreate), shell integration (route history + back/forward, route-following toolbar, keybindings, paste/omnibar deep links, clone into workspace, per-account last-route persistence, full-thread context capture for Chat/Percy/ACP), repository-home completion (GeoJSON/STL previews, symbol navigation, About editor + environments, code-search jump to line), Actions completion (workflow file view/edit, starter workflows, usage/billing minutes, compare tags from a release), PR detail completion (full diff view split/unified + whitespace + file tree + viewed sync, Copilot assignee, project picker), organisation settings (profile, member privileges, Actions permissions/allowed patterns/workflow defaults, org secrets/variables, audit log, SAML/SSO state), wiki (server-cloned <repo>.wiki.git, page list/view/search/edit/rename/delete/history/revisions, sidebar/footer, wiki-link navigation), discovery (Explore trending/topics/Marketplace, mirror-clone repository import, social-preview display, pinned/pinnable state), revert/cherry-pick (server clone + real git, branch + PR, conflict reporting, local guidance), GitHub Enterprise hostname (per-account host, device flow + Octokit /api/v3 + clone URLs follow it), Codespaces + Copilot settings (codespace lifecycle + sealed-box user secrets, org Copilot billing/seats), i18n EN/CS/SK for shell/list/repo-header/tabs/shared plus Explore/Wiki/Discussions/Gists, issue/PR thread detail/meta, Actions/workflow-file, Security (alerts/policy/advisories/dependencies/CodeQL/bypass), Insights/Packages/Releases, Codespaces/Copilot/connect dialog, issue relations/PR readiness/PR files code/refs (file view modes/previews/edit-rename-delete, branches/tags/commits/compare/protection/revert-cherry-pick) and global search/notifications/account (search types/sorts/syntax help/saved searches, notification grouping/reasons/watch level, SSH/GPG keys/emails/blocked/Sponsors/social) via the `repository.*` namespace (1417 keys; remaining deep surfaces annotated); parity 170/176 after slice 36).
links/shapes+icons/SmartArt/charts/header-footer galleries + page numbering/Design themes, colours, fonts, effects, style/spacing sets, watermark, page colour/borders/highlight/align/character formatting (font/size/underline styles/advanced/OpenType features/run language)/paragraph formatting (line spacing, space before/after, indent, shading, borders, text direction)/list formatting (bullet library + custom symbol, numbering formats, start-at/restart, legal multilevel)/find-replace/outline/comments/word count), Typst
tracked in `docs/parity/document.md` (789 items, 163 checked). ADR-0016.
### 5.13c Vector (Illustrator parity) — slices 1–21 built
714-item checklist in `docs/parity/illustrator.md` (361 checked); plan +
assign/reduce/convert/randomise, Edit Colours). All
348 kicad MCP tools).
Verified by `scripts/kicad-smoke.ts` + unit tests (330 checked /
201 open).
### 5.16b Music (Spotify + Apple Music parity) — slices 1-29 in code
Panel `music`; 488-item checklist in `docs/parity/music.md` (254 checked / 234 open); plan + contract in `docs/plans/music-app.md`. Catalogue
Every `music.*` procedure is an MCP tool. Acceptance verified:
### 5.13 Slide (PowerPoint parity) — slices 1-10
persistence. Contract `.agents/notes/plans/slide-app.md`; 596-item checklist
`.agents/notes/parity/slide.md` (97 checked). Slice 3: template gallery, Save a Copy, reset/delete slides, statistics. Slice 4: File/Backstage — properties with PPTX core-props round-trip, Info, Save As (Dockflow/.pptx/PDF), mark as final, Document Inspector, pinned recents, AutoRecover. Slice 5: Clipboard — cut/copy/paste shapes/slides/text, Paste Special (keep source/destination theme/picture/unformatted), paste options + default mode, Format Painter, clipboard pane history, copy as picture, thumbnail multi-select/block drag, cross-app text/HTML/image paste; server `presentations.paste`/`clipboardProbe`. Slice 6: Font — family picker (recent/theme/search/preview), size ladder + Ctrl+]/[, strike/sub/superscript, text effects (shadow/outline/glow/reflection/3-D rotation), character spacing, kerning/ligatures/number forms/stylistic sets, change case, clear formatting, font colour (theme/standard/custom/recent/eyedropper), highlight, Font dialog, caps/baseline offset, missing-font substitution warning; server `presentations.fontCatalogue`/`missingFonts`/`applyCharacterFormat`/`changeCase`/`clearFormatting`/`stepFontSize`; PPTX baseline/spacing/highlight/shadow round-trip. Slice 7: Paragraph — bullets (gallery/custom char/picture/colour/size/indent), numbering (11 styles, start at, custom %1 format), multilevel per-line levels (Tab/Shift+Tab, Alt+Shift+arrows), line spacing (single/1.5/double/multiple/exact/at-least, space before/after), alignment incl. distributed (Ctrl+L/E/R/J), text direction (90°/270°/stacked), columns, Paragraph dialog, ruler with tab stops (align/leader), AutoFit shrink/resize, word wrap, internal margins, RTL; server `presentations.paragraphCatalogue`/`listMarkers`/`applyParagraphFormat`/`setListLevel`; PPTX buChar/buAutoNum/lvl/algn=dist/columns/vert/tabLst round-trip. Slice 8: Drawing — 100+ shape gallery (lines/rectangles/basic/block arrows/equation/flowchart/stars-banners/callouts, search, recently used), Quick Styles (12 theme-derived), Shape Fill (theme/standard/custom/picture/gradient/texture/none), Shape Outline (colour/weight/dashes/cap/join/arrows/none), Shape Effects (preset/shadow/reflection/glow/soft edges/bevel/3-D rotation), arrange align (slide/selection)/distribute/rotate/flip/group/ungroup/regroup, selection pane, Shift-click multi-select, free-rotate handle; server `presentations.shapeGallery`/`insertShape`/`applyShapeStyle`/`arrangeShapes`; PPTX prst/gradFill/dash/cap/join/arrowheads/effectLst/scene3d round-trip (picture/texture fill PPTX solid fallback). Slice 9: Editing — Find (Ctrl+F, results navigation, canvas highlighting across shapes/tables/notes), Replace (Ctrl+H, one/all, match case/whole word), Select All (context-aware)/Select Objects, labelled undo history dropdown + Repeat (F4), spellcheck as-you-type, AutoCorrect (capitalisation/two capitals/days/replace-as-you-type/user entries/exceptions/smart quotes/dashes/symbols), AutoFormat (bullets/numbering/fractions/ordinals/hyperlinks), smart cut/paste spacing, drag text move/copy, double/triple-click word/paragraph selection; server `presentations.findText`/`replaceText`/`autoCorrect`/`editingCatalogue`. Slice 10: Insert — New Slide entry, table grid picker (10×8) + Insert Table dialog, Draw Table (drag border, divider clicks, eraser, unequal geometry), embedded Excel spreadsheet (formula evaluation, PPTX computed table), pictures from device (multi-select, aspect fit), built-in licence-safe stock catalogue (search/categories), online Creative Commons search (Openverse server-side; Bing needs-key stated), icons-as-pictures, screenshot + screen clipping, photo album (layout/frame/captions/order/rotate/corrections), picture placeholder + replace keeping crop/format (PPTX srcRect round-trip); server `presentations.insertCatalogue`/`insertTable`/`insertPicture`/`photoAlbum`/`onlinePictures`.
### 5.13b Image (Photoshop parity) — slices 1–36 built
724-item checklist in `docs/parity/photoshop.md` (compound boxes flip only
calculations, probes 12/12),
36 retouching & repair verification (spot healing proximity/texture/
content-aware scoring, healing diffusion + aligned source, patch
transparent/adaptation, content-aware move/fill candidates, clone
stamp transform/sample modes/overlay, red eye, blur/sharpen/smudge,
dodge/burn protect-tones, sponge vibrance, dust/despeckle/reduce
noise, sampling/output targets, probes 12/12),
37 history, undo & snapshots verification (state list + clamped
click-to-revert jump, undo/redo toggle vs step backward/forward,
states cap eviction, non-linear branch, visibility-undoable,
snapshot kinds/rename/delete/restore, auto-first + snapshot-on-save,
new document/duplicate state, history + art-history brush source,
purge reclaim estimate, edit log session/detailed, persistence +
legacy normalisation, probes 12/12; 403 image tools).
### 5.16b Music (Spotify + Apple Music parity) — slices 1-40 in code
Panel `music`; 488-item checklist in `docs/parity/music.md` (343 checked / 145 open); plan + contract in `docs/plans/music-app.md`. Catalogue
or server-DB residency, queue/playlists/smart playlists + dynamic mixes (daily/weekly/on-repeat/discover/release-radar/blend/time-capsule/mood/smart-shuffle, slice 38), library sources & ingestion (source catalogue, drag-and-drop classification/import, incremental scan diff, watch coalescing, chunked-upload plan, Subsonic/Jellyfin/WebDAV/S3 config validation, share access model, slice 39), lyrics depth (enhanced word-synced karaoke, embedded/sidecar lyrics, translation alignment, romanisation, snippet sharing, save planning, slice 40), podcast depth (Podcasting 2.0 chapters, SRT/VTT/JSON transcripts with search + click-to-seek, retention/auto-download plans, episode queue, speech parameters, audiobook progress, slice 41), radio depth (song/artist/genre/mood seeded radio with artist spacing + endless refill, ICY artwork lookup, recording plan, slice 42), library
474-item checklist in `docs/parity/video.md` (378 checked); smoke
`scripts/video-smoke.ts`. Slices 20–26 add UPnP/DLNA cast + media server, declarative extensions/control (manifests, Media Session, omnibar verbs, phone remote), disc navigation depth (MPLS playlist order/angles/chapters playable per angle, DVD IFO titles/chapters/angles/region with per-angle cell assembly), interface customisation (§26 view modes, toolbar/column/docked-section editors, status readout, reduced-motion/high-contrast/colour-blind-safe, EN/CS/SK interface strings), VLC hotkeys (§27 full rebindable catalogue scoped to the Video panel, conflict readout, medium jump tier), and privacy & safety (§28 network-metadata opt-in default off, redacted stream credentials in recents, clearable per-account watch history, parental rating cap + salted-hash PIN, SSRF/host-gating/isolation catalogue, malformed-media containment), and performance & reliability (§29 startup/seek budgets with p95 sample assessment, realtime-factor 4K ladder fallback, cache caps + LRU eviction, fair per-account transcode queue, crash recovery at position, heap-slope session health, transcode CPU/Wh cost estimate), hard limits stated in-app (§30 DRM/EME, Dolby/DTS:X, BD-J/AACS, DVD CSS/region, hardware codecs, bitstream passthrough, codec patents, capture/disc access — each with live client probe verdict + workaround), and server pipeline (§31 probe cache with hash+size+mtime invalidation, decision matrix, remux/ladder/audio-transcode, segment-cache LRU quota, prioritised fair job queue, worker caps, conditional Range serving, HMAC signed expiring URLs, revisioned watch merge, context-bus payload), and home/storage (§32 continue-watching row with progress/remaining/next-up/remove, storage prune policies by age/budget, cache-only), menus (§33 VLC menu tree as data with live disabled reasons), and effects & filters (§34 named catalogue, chain editor with bypass/presets/CPU cost, luma threshold, 2×8 channel remapping matrix, live adjustment preview), and encoding matrix (§35 muxer/encoder catalogue, CBR/maxrate/bufsize, GOP/B-frames/tune/profile/level, fragmented MP4, raw elementary, failed-job log + retry), access modules (§36 catalogue/classifier/error actions), and session & state (§37 snapshot/recovery, per-file state, audio-focus/ducking, sleep timer, wake status, state export/import), and-more depth (§32 multi-view grid + audio focus, theatre queue rail, per-profile defaults, release calendar, HDR MaxCLL/FALL readout, smart-download + phone-remote pairing plans), and playback/timeline depth (§5/§6 stop behaviour, seeded shuffle + loop modes, master volume, OSD style, renderer status, live-DVR window, timeshift buffer plan, timeline bookmarks, seek-strategy decision), and containers & formats (§2 23-family catalogue, ffprobe-sniffing-wins classification with documented probe ambiguities, playback plan with moov-at-end/AVI-index repairs, animated-image loop + image-sequence planners, SWF/Smooth-Streaming/torrent status stated in-app), and video codecs (§3 22-family catalogue, Hi10P/10-12-bit/chroma/alpha classification from pix_fmt, direct-vs-transparent-transcode plan, HDR10/HDR10+/HLG/Dolby-Vision handling, BT.601/709/2020 primaries, 4K/8K/HFR ladder caps, anamorphic SAR/DAR + rotation + 3D per-eye geometry), and audio codecs & tracks (§4 18-family catalogue, HE-AAC/sample-format classification, direct-vs-transparent-transcode plan, mono→7.1 layout + ITU downmix, track labels + language-preference selection, audio disable, external-audio delay + ReplayGain plans, Atmos/DTS:X + passthrough status). Remaining: AI subs/transcript,
| Desktop window manager: first-class tiling (columns/rows/grid/main+stack/spiral/monocle, directional focus/swap/resize, equalize) AND first-class floating (drag/resize, z-order, always-on-top, snap halves/quarters/full with drag preview, picture-in-picture, minimize/restore) as peers; tile⇄float preserves geometry; workspaces (create/switch/move window, per-workspace layout + tiling-layout memory, overview mini-map thumbnails); window overview; drag tiled header to swap/snap; floating keyboard resize/move; window rules (panel glob → floating/tiled/snap/always-on-top/workspace, applied on open, Settings → Window rules editor with match tester); workspace rename/reorder/next-previous/move-and-follow; floating cascade/centre/cycle; sticky windows, show-desktop, duplicate workspace, floating grid arrange; scratchpad/special workspace (send/toggle-cycle/remove, centred floating peer over any workspace); commands/keybindings/context menu; settings + theme vars, profile defaults as data — Dockflow/macOS/Windows share the floating-window setup (rounded floating corners, window controls + title in the titlebar, minimise effect into the dock/taskbar icon, translucent material; each profile only varies the preset values: custom/scale/liquid-glass, macos/genie/vibrancy, windows/scale/mica) (contract docs/plans/desktop-tiling.md) | done |
### 5.13 Slide (PowerPoint parity) — slices 1-14
`docs/parity/slide.md` (223 checked). Slice 3: template gallery, Save a Copy, reset/delete slides, statistics. Slice 4: File/Backstage — properties with PPTX core-props round-trip, Info, Save As (Dockflow/.pptx/PDF), mark as final, Document Inspector, pinned recents, AutoRecover. Slice 5: Clipboard — cut/copy/paste shapes/slides/text, Paste Special (keep source/destination theme/picture/unformatted), paste options + default mode, Format Painter, clipboard pane history, copy as picture, thumbnail multi-select/block drag, cross-app text/HTML/image paste; server `presentations.paste`/`clipboardProbe`. Slice 6: Font — family picker (recent/theme/search/preview), size ladder + Ctrl+]/[, strike/sub/superscript, text effects (shadow/outline/glow/reflection/3-D rotation), character spacing, kerning/ligatures/number forms/stylistic sets, change case, clear formatting, font colour (theme/standard/custom/recent/eyedropper), highlight, Font dialog, caps/baseline offset, missing-font substitution warning; server `presentations.fontCatalogue`/`missingFonts`/`applyCharacterFormat`/`changeCase`/`clearFormatting`/`stepFontSize`; PPTX baseline/spacing/highlight/shadow round-trip. Slice 7: Paragraph — bullets (gallery/custom char/picture/colour/size/indent), numbering (11 styles, start at, custom %1 format), multilevel per-line levels (Tab/Shift+Tab, Alt+Shift+arrows), line spacing (single/1.5/double/multiple/exact/at-least, space before/after), alignment incl. distributed (Ctrl+L/E/R/J), text direction (90°/270°/stacked), columns, Paragraph dialog, ruler with tab stops (align/leader), AutoFit shrink/resize, word wrap, internal margins, RTL; server `presentations.paragraphCatalogue`/`listMarkers`/`applyParagraphFormat`/`setListLevel`; PPTX buChar/buAutoNum/lvl/algn=dist/columns/vert/tabLst round-trip. Slice 8: Drawing — 100+ shape gallery (lines/rectangles/basic/block arrows/equation/flowchart/stars-banners/callouts, search, recently used), Quick Styles (12 theme-derived), Shape Fill (theme/standard/custom/picture/gradient/texture/none), Shape Outline (colour/weight/dashes/cap/join/arrows/none), Shape Effects (preset/shadow/reflection/glow/soft edges/bevel/3-D rotation), arrange align (slide/selection)/distribute/rotate/flip/group/ungroup/regroup, selection pane, Shift-click multi-select, free-rotate handle; server `presentations.shapeGallery`/`insertShape`/`applyShapeStyle`/`arrangeShapes`; PPTX prst/gradFill/dash/cap/join/arrowheads/effectLst/scene3d round-trip (picture/texture fill PPTX solid fallback). Slice 9: Editing — Find (Ctrl+F, results navigation, canvas highlighting across shapes/tables/notes), Replace (Ctrl+H, one/all, match case/whole word), Select All (context-aware)/Select Objects, labelled undo history dropdown + Repeat (F4), spellcheck as-you-type, AutoCorrect (capitalisation/two capitals/days/replace-as-you-type/user entries/exceptions/smart quotes/dashes/symbols), AutoFormat (bullets/numbering/fractions/ordinals/hyperlinks), smart cut/paste spacing, drag text move/copy, double/triple-click word/paragraph selection; server `presentations.findText`/`replaceText`/`autoCorrect`/`editingCatalogue`. Slice 10: Insert — New Slide entry, table grid picker (10×8) + Insert Table dialog, Draw Table (drag border, divider clicks, eraser, unequal geometry), embedded Excel spreadsheet (formula evaluation, PPTX computed table), pictures from device (multi-select, aspect fit), built-in licence-safe stock catalogue (search/categories), online Creative Commons search (Openverse server-side; Bing needs-key stated), icons-as-pictures, screenshot + screen clipping, photo album (layout/frame/captions/order/rotate/corrections), picture placeholder + replace keeping crop/format (PPTX srcRect round-trip); server `presentations.insertCatalogue`/`insertTable`/`insertPicture`/`photoAlbum`/`onlinePictures`. Slice 11: Draw — ink shapes (pen/highlighter/pencil, pressure/tilt, colour/thickness/transparency, pen presets + custom sets), stroke/point erasers (point erase splits strokes), erase all, lasso select, move/resize ink, ruler line (15° snap + angle/length readout), Ink to Shape (line/rect/ellipse/triangle recognition) + convert to freeform, Ink Replay (play/pause/speed/scrub), touch mode + stylus-only toggle, ink formatting after drawing; PPTX custGeom round-trip. Ink to Text/Math stays open (no OCR dependency decision). Slice 12: Illustrations + Links — shapes search entry, 36-icon categorised SVG library (recolourable icon shape, PPTX round-trip), SmartArt gallery 16 layouts/8 categories with editable items (PPTX preset shapes), 18-type chart gallery (15 canvas-rendered, stock/surface/map status §15) + data-grid editor, hyperlinks web/email/slide/file/new-document/bookmark/custom-show with ScreenTip + Ctrl+click/present follow, action settings recorded (run/macro/OLE never executed), Slide/Section/Summary Zoom with present return; server `presentations.illustrationsCatalogue`/`insertIllustration`/`chartData`/`linkResolve`. Slice 13: Comments + Text — comment threads anchored to slide/object/text range with reply/resolve/reopen/delete, horizontal/vertical text boxes, Header & Footer (slide date fixed/auto + format/language, footer, slide number, don't-show-on-title, notes/handout variants recorded), 12 WordArt styles as data, date/time + slide-number field shapes (Gregorian/Buddhist/Hijri, en/cs/sk), OLE object record (never executed), equation gallery + structure palette with linear→professional conversion (ink recognition status-only), symbol subsets/fonts/character-code/recents, emoji search; server `presentations.commentsTextCatalogue`/`commentOp`/`insertTextObject`/`fieldRender`. Slice 14: Media — video/audio/cameo shapes, device + YouTube/Vimeo/direct online insert (unsafe refused, wmv/avi needs-conversion), stock catalogue/search (provider status-only), record audio + screen recording, playback controls, trim/fade, poster image/reset, playback options plan, WebVTT captions, alt text, GIF insert, SVG convert to shapes, linked/embedded inventory + break link; server `presentations.mediaCatalogue`/`insertMedia`/`mediaOp`; PPTX addMedia embedded/linked/online. Slice 15: Design — 12-theme gallery with live previews + custom themes, .thmx/.potx/theme-XML browse (server unzip/parse) + theme XML save, colour/font/effect/background variants, 12 theme colours customise, slide-size presets + custom/orientation/maximize-fit resize, Format Background solid/gradient/picture/texture/pattern with tiling, hide background graphics, reset to theme, apply theme selected vs all (per-slide override), rule-based Design Ideas apply/dismiss/refresh; server `presentations.designCatalogue`/`designOp`/`importTheme`. Slice 16: Transitions — full Subtle (12) + Exciting (24) gallery with per-kind Effect Options, preview + auto-preview, timing sound (synthesised built-ins/custom file/loop), apply all/section, remove, Transition Painter with lock, thumbnail star + sorter label, Morph pairing report, reduced-motion fallback; server `presentations.transitionsCatalogue`/`transitionOp`; PPTX all kinds DrawingML + Morph p14 extension round-trip (Morph interpolation §17, Dynamic Content placeholder animation open). Slice 17: Animations — full Entrance/Emphasis/Exit/Motion-Path catalogue (tiers, search), multiple effects per object, Animation Pane grouped by click sequence with numbered tags, effect options + timing (start/duration/delay/repeat/rewind/auto-reverse/smooth/bounce), enhancement (sound/after/dim), triggers (click-object, bookmark recorded), Animation Painter + lock, motion-path point editing/reverse/close/lock, preview, present-mode click-step playback; server `presentations.animationsCatalogue`/`animationOp`; PPTX preset timing round-trip (text/chart/SmartArt sub-shape timing §23). Slice 18: Slide Show — setup (speaker/individual/kiosk, loop, without narration/animation, range/custom, manual/timings, monitors/presenter/resolution), custom shows CRUD, hide slide, rehearse timings keep/discard, presenter view (next/notes/timer/grid/zoom/captions), pointer tools + ink keep/discard, black/white/pause, number jump, wheel/swipe, aria-live; server `presentations.showCatalogue`/`showOp` (live speech captions, cameo, Teams, true second screen open). Slice 19: Record — studio (camera/mic/notes/teleprompter), per-slide narration retake/clear, timings, timed ink, pause/resume/advance, captions from transcript with cue editing, video export 1080p/720p/480p with recorded timings/narrations, cameo overlay, progress/cancel, screen recording, audio insert; server `presentations.recordCatalogue`/`recordOp` (WMV encode, Stream publish, server transcription open).
requests, Insights (pulse/contributors/activity/frequency/traffic/fork network), Packages (list/versions/delete/restore); issue/PR filters + templates (search syntax, issue forms, PR templates), PR merge readiness (mergeability guidance, update branch, auto-merge, merge queue, CODEOWNERS + required reviews, linked closing issues, check detail/annotations/re-run), issue relationships/development (sub-issues + progress, issue types, transfer, linked PRs/branches, saved replies, convert-to-discussion recreate), shell integration (route history + back/forward, route-following toolbar, keybindings, paste/omnibar deep links, clone into workspace, per-account last-route persistence, full-thread context capture for Chat/Percy/ACP), repository-home completion (GeoJSON/STL previews, symbol navigation, About editor + environments, code-search jump to line), Actions completion (workflow file view/edit, starter workflows, usage/billing minutes, compare tags from a release), PR detail completion (full diff view split/unified + whitespace + file tree + viewed sync, Copilot assignee, project picker), organisation settings (profile, member privileges, Actions permissions/allowed patterns/workflow defaults, org secrets/variables, audit log, SAML/SSO state), wiki (server-cloned <repo>.wiki.git, page list/view/search/edit/rename/delete/history/revisions, sidebar/footer, wiki-link navigation), discovery (Explore trending/topics/Marketplace, mirror-clone repository import, social-preview display, pinned/pinnable state), revert/cherry-pick (server clone + real git, branch + PR, conflict reporting, local guidance), GitHub Enterprise hostname (per-account host, device flow + Octokit /api/v3 + clone URLs follow it, deep-link routing + canonical/permalink/raw/clone URLs follow the connected host, other-host URLs never route in-app), Codespaces + Copilot settings (codespace lifecycle + sealed-box user secrets, org Copilot billing/seats), i18n EN/CS/SK for shell/list/repo-header/tabs/shared plus Explore/Wiki/Discussions/Gists, issue/PR thread detail/meta, Actions/workflow-file, Security (alerts/policy/advisories/dependencies/CodeQL/bypass), Insights/Packages/Releases, Codespaces/Copilot/connect dialog, issue relations/PR readiness/PR files code/refs (file view modes/previews/edit-rename-delete, branches/tags/commits/compare/protection/revert-cherry-pick) global search/notifications/account (search types/sorts/syntax help/saved searches, notification grouping/reasons/watch level, SSH/GPG keys/emails/blocked/Sponsors/social) Projects (list scopes/search/create, board/table/roadmap, add draft/issue/PR, fields, settings/linked repositories/workflows/status updates, item cards) settings/admin (general/features/merge options, collaborators/invitations/teams, rulesets, webhooks/deliveries, Actions permissions, secrets/variables, environments, deploy keys, Pages, moderation, danger zone) and orgs (list/detail, people/teams/outside/invitations, team dialog/members/repositories, org settings profile/privileges/Actions/secrets/audit/SAML) and remaining chrome (repo-home, profile/social, repo-detail lists/create dialogs/create-file, thread filters) via the `repository.*` namespace (2165 keys, i18n parity box closed); parity 171/176 after slice 47 (comment minimize/hide with reason across issue/PR/review/discussion comments; discussion labels/reactions/upvote/poll/close-reopen-delete + comment/reply reactions, upvotes, edit/delete; review-thread resolve/unresolve + suggested-change apply + Copilot reviewer + review-comment edit/delete/reactions; Dependabot create fix PR)).
### 5.13c Vector (Illustrator parity) — slices 1–33 merged, 35 built
714-item checklist in `docs/parity/illustrator.md` (477 checked / 237 open on the slice-35 branch); print & prepress depth (§21 placement/tiling, screening, summary, presets, flattener preview, Attributes, package links, `docs/plans/vector-print.md`); core engine (§27 scene-graph audit, spatial index, hit test, undo coalescing, conflict/virtualisation/deterministic/performance models, `docs/plans/vector-core-engine.md`); preferences depth (§23 full catalogue/search/reset/export-import, `docs/plans/vector-preferences.md`), view system (§18 rulers/grid/guides/zoom/navigator/info/perspective define+presets, `docs/plans/vector-view-system.md`), plan +
Home Styles cell styles gallery/apply/modify/duplicate/delete/
new-from-selection/merge slice 15), xlsx/CSV/TSV
(116 checked / 738 open in tree; 130/724 built incl. slices 12–14). Contract `docs/plans/sheet-app.md`.
474-item checklist in `docs/parity/video.md` (382 checked); smoke
`scripts/video-smoke.ts`. Slices 20–26 add UPnP/DLNA cast + media server, declarative extensions/control (manifests, Media Session, omnibar verbs, phone remote), disc navigation depth (MPLS playlist order/angles/chapters playable per angle, DVD IFO titles/chapters/angles/region with per-angle cell assembly), interface customisation (§26 view modes, toolbar/column/docked-section editors, status readout, reduced-motion/high-contrast/colour-blind-safe, EN/CS/SK interface strings), VLC hotkeys (§27 full rebindable catalogue scoped to the Video panel, conflict readout, medium jump tier), and privacy & safety (§28 network-metadata opt-in default off, redacted stream credentials in recents, clearable per-account watch history, parental rating cap + salted-hash PIN, SSRF/host-gating/isolation catalogue, malformed-media containment), and performance & reliability (§29 startup/seek budgets with p95 sample assessment, realtime-factor 4K ladder fallback, cache caps + LRU eviction, fair per-account transcode queue, crash recovery at position, heap-slope session health, transcode CPU/Wh cost estimate), hard limits stated in-app (§30 DRM/EME, Dolby/DTS:X, BD-J/AACS, DVD CSS/region, hardware codecs, bitstream passthrough, codec patents, capture/disc access — each with live client probe verdict + workaround), and server pipeline (§31 probe cache with hash+size+mtime invalidation, decision matrix, remux/ladder/audio-transcode, segment-cache LRU quota, prioritised fair job queue, worker caps, conditional Range serving, HMAC signed expiring URLs, revisioned watch merge, context-bus payload), and home/storage (§32 continue-watching row with progress/remaining/next-up/remove, storage prune policies by age/budget, cache-only), menus (§33 VLC menu tree as data with live disabled reasons), and effects & filters (§34 named catalogue, chain editor with bypass/presets/CPU cost, luma threshold, 2×8 channel remapping matrix, live adjustment preview), and encoding matrix (§35 muxer/encoder catalogue, CBR/maxrate/bufsize, GOP/B-frames/tune/profile/level, fragmented MP4, raw elementary, failed-job log + retry), access modules (§36 catalogue/classifier/error actions), and session & state (§37 snapshot/recovery, per-file state, audio-focus/ducking, sleep timer, wake status, state export/import), and-more depth (§32 multi-view grid + audio focus, theatre queue rail, per-profile defaults, release calendar, HDR MaxCLL/FALL readout, smart-download + phone-remote pairing plans), and playback/timeline depth (§5/§6 stop behaviour, seeded shuffle + loop modes, master volume, OSD style, renderer status, live-DVR window, timeshift buffer plan, timeline bookmarks, seek-strategy decision), and containers & formats (§2 23-family catalogue, ffprobe-sniffing-wins classification with documented probe ambiguities, playback plan with moov-at-end/AVI-index repairs, animated-image loop + image-sequence planners, SWF/Smooth-Streaming/torrent status stated in-app), and video codecs (§3 22-family catalogue, Hi10P/10-12-bit/chroma/alpha classification from pix_fmt, direct-vs-transparent-transcode plan, HDR10/HDR10+/HLG/Dolby-Vision handling, BT.601/709/2020 primaries, 4K/8K/HFR ladder caps, anamorphic SAR/DAR + rotation + 3D per-eye geometry), and audio codecs & tracks (§4 18-family catalogue, HE-AAC/sample-format classification, direct-vs-transparent-transcode plan, mono→7.1 layout + ITU downmix, track labels + language-preference selection, audio disable, external-audio delay + ReplayGain plans, Atmos/DTS:X + passthrough status), and chapters depth (§14 chapter normalisation/navigation/menu/hotkeys, manual skip markers, combined scene index, MKV edition selection + ordered-chapter virtual timelines, ffmetadata/WebVTT export/import). Remaining: AI subs/transcript,
