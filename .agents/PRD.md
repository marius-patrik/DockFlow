# Dockflow --- Product Requirements Document

Dockflow is a desktop-style web app suite for anyone: one dockable
workspace holding the apps its user works in, with per-account state and
server-side processing. This file states what the product is, what it
does now, and its intended direction. Rules and conventions live in
`.agents/AGENTS.md`; the work list is defined once in
`.agents/skills/issue-planning.md` (GitHub issues + project
status); architecture decisions live in `.agents/decisions/`;
reconstructable requirements (intended and implemented
behaviour, defined in `.agents/AGENTS.md` § Binding rules) and
feature-by-feature parity detail live in
`.agents/requirements/`. Every change that adds or removes a panel or feature,
or changes a requirement or product status, updates this file in the
same change. Statuses are honest: `done` = implemented and verified in
the live client, `partial` = implemented with named gaps, `planned` =
intended direction awaiting build or approval. Dockflow is licensed
AGPL-3.0-only (`LICENSE` at repo root), with a dual-licence commercial
option as later direction (§10).

## 1. Vision

One desktop-style workspace, built for anyone, that replaces the pile of
separate apps its user works in: code editor, file explorer, git/GitHub
client, terminal, database client, diagram editor, AI agents, web
browser, password/passkey keychain, office documents, image/vector/
video/music editors, and PCB/CAD/3D tools --- all in a single dockable
shell, all state synced per account, all heavy processing on the server
so the client is a thin frontend that runs in a browser tab or in the
Tauri native shell (`apps/native/`). Each app aims at parity with the
best dedicated tool for its job (VS Code, TablePlus, 1Password,
Word/Excel/PowerPoint, Photoshop, Illustrator, KiCad, Fusion 360,
Blender, Spotify/Apple Music, VLC), tracked feature-by-feature in
`.agents/requirements/`. Editor parity work is tracked on
GitHub issues like any other work (§10); the checklists remain
the parity record.

## 2. Users and access

Dockflow is for anyone, with no owner, assistant, or profile special
cases: every capability works through general mechanisms and per-account
or per-install configuration. Self-hosting is the primary deployment ---
the server runs anywhere its operator chooses, and anyone running
Dockflow can open it on their own devices. A hosted instance is
explicitly later work, not a primary target. Access is gated by
the host's login; an invite mechanism is under rethink and is not
approved product direction, so new access paths wait for that decision
(§10). The maintainer is the first user; locale, region, and timezone
are per-account product settings, with EN/CS/SK shipped today.

## 3. Product principles

1.  **Form follows function.** Every surface earns its shape from the
    job it does; decoration follows use, never the reverse.

2.  **Everything configurable.** Ultracustomizable is a feature: every
    visual and behavioural value is user-configurable through the
    preferences system and theme registry, with one setting or token
    applied consistently on every surface. A setting that changes
    nothing, or a style applied on only some surfaces, is a bug.
    Consistency means one configurable system everywhere, not one fixed
    look.

3.  **Content-focused panels, tools in the chrome.** Panels carry
    content; tools live in the titlebar through contribution systems
    (global toolbar, context menu, keybindings, tooltips, omnibar). Apps
    use the global toolbar; an app renders its own toolbar only when the
    global toolbar is not placed or visible (`general.panelToolbar`
    auto). App search inputs are a separate preference
    (`general.appSearchInputs`), so the omnibar and app inputs can both
    be used. Apps may have their own sidebars, consistent with the main
    sidebar. ADR-0007, ADR-0008, ADR-0026.

4.  **Everything through the server; client is frontend only.** Formula
    calculation, parsing/conversion/export, search, git, database, AI,
    browser proxy, and heavy rendering run on the server; the client
    renders UI, sends edits, and receives results. Exceptions by design:
    keychain vault crypto (zero-knowledge) and UI state. ADR-0017.

5.  **Data everywhere.** Everything persists in localStorage and
    Postgres per account; the newer copy wins on sign-in.

6.  **Whole API as MCP.** The entire app API is exposed as MCP tools, so
    agents get human-level control through the same API, permissions,
    and confirmation gates as the UI (§6).

7.  **Production commercial grade.** Guided first run, designed
    empty/loading/error/success/offline states on every surface,
    deliberate microcopy, WCAG 2.2 AA, full keyboard operation,
    undo/data-loss protection, and in-app help. The prioritised
    checklist is `.agents/requirements/ux.md`; boxes flip only with
    verification. Polish works across all profiles, themes, and
    placements and never removes customisation.

8.  **Parity means verified.** A feature or parity box is done only when
    implemented and verified end-to-end, not when UI exists. ADR-0022.

9.  **Honest limits.** Hard walls (DRM, antibot, platform sign-in
    requirements) are explained precisely with the mechanism and the
    available workaround, in the product where the user meets them.

10. **Theme and responsiveness are user choices.** Palette, contrast
    style, and layout density come from profiles, themes, and settings;
    the desktop-style shell is responsive to the window it is given. No
    single palette or form-factor-first doctrine is a product standard.

## 4. Shell and UX requirements

The shell is one unified chrome surface --- sidebar, titlebar, and
statusbar with no borders between them, the main area a rounded inset
card, and one uniform spacing token governing every gap (ADR-0009). Tab
style chooses shape only; highlight style chooses the active indication,
consistently across the whole UI (ADR-0010).

  -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- -------------------------------------------------------------------------------------------------------------------------
  Requirement                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            Status
  Dockview workspace: split, float, maximise, drag tabs between the main area and a secondary panel area (`mod+j`, configurable location, close-X closes all tabs and collapses)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         done
  Secondary sidebar tab area: Dockview edge group left/right, side independent of the main sidebar, toggle element + `mod+alt+b` + View menu, drag tabs to/from main and secondary panel, +/layout controls, hover-only centred sash, uniform gaps, corners follow the main card, persisted per account, close-X closes tabs and collapses; side/width/toggle-location settings; a same-side conflict flips the other area                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               done
  Default Dockflow layout: titlebar menubar, repo selector, separator, omnibar (location selector + chevron inside it), then the global toolbar, version, and layout controls; pinned apps and file tree in the sidebar with the account menu at its bottom; git/setup/sync status and sidebar toggle in the statusbar. Every element stays movable and removable                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        done
  Host selector in the account menu by default, placeable as a shell element instead; location selector and chevron are part of the omnibar in the titlebar after the separator, before the global toolbar (`general.omnibarLocationSelector`; selector icon position configurable, left by default)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     done
  Desktop window manager: first-class tiling (columns/rows/grid/main+stack/spiral/monocle, directional focus/swap/resize, equalize) and first-class floating (drag/resize, z-order, always-on-top, snap halves/quarters/full with drag preview, picture-in-picture, minimize/restore) as peers; tile⇄float preserves geometry; workspaces (create/switch/move window, per-workspace layout and tiling memory, overview mini-map thumbnails); window overview; drag a tiled header to swap/snap; floating keyboard resize/move; window rules (panel glob → floating/tiled/snap/always-on-top/workspace, applied on open, Appearance → Window rules editor with match tester); workspace rename/reorder/next-previous/move-and-follow; floating cascade/centre/cycle; sticky windows, show-desktop, duplicate workspace, floating grid arrange; scratchpad/special workspace; commands, keybindings, and context menu for all of it; settings and theme variables, profile defaults as data (contract `.agents/requirements/layout.md`)   done
  Layout remember/recover (localStorage + Postgres), corrupt blobs pruned, reset closes all; saved pop-out layouts restore as floating windows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           done
  Pinned sidebar (not "Panels"), collapsed icon rail exactly centred, click empty rail expands, width 180--480 by drag and slider, sidebar left/right, toggle icon flips with side and matches the panel-toggle style                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    done
  Pinned apps placement: sidebar / activity bar (left/right/top/bottom/hidden, independent of sidebar side) / macOS floating dock (magnification) / Windows bottom activity bar as taskbar (centred, start button, omnibar search, titlebar/statusbar hidden), drag-reorder, context Placement submenu, highlight style, profile defaults (VS Code/macOS/Windows/Dockflow), persisted per account, live switch (ADR-0025)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                done
  Global toolbar: one titlebar toolbar for every tab (shell element `toolbar-actions`, movable in edit mode, overflow menu, icons/labels setting, per-action hide/order), focused-target actions first (file/folder, database cell, diagram node/edge, git change, document text), then the active panel's actions. Browser navigation, Document mode/formatting, and PDF page controls are toolbar contributions. When the global toolbar is not placed or visible, each app renders its own toolbar from the same contributions                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        done
  Repo selector: titlebar dropdown (shell element `repo-selector`) over workspace folders and clones, all of the user's GitHub repos (full pagination), and public GitHub search; uncloned repos offer clone-and-open or open in an in-app Repository tab; the active repo drives Explorer, Source Control, Repository selection, and new-terminal working directory; persisted per account with a recent list (`.agents/requirements/repo-selector.md`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 done
  Sidebar lower-section dropdown: Explorer / Source Control / Repository / Outline / Search; tab and sidebar views are unified components differing only in density                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      done
  One merged titlebar; titlebar/statusbar/sidebar placement settings; layout controls in every tab bar; no decorative window-control buttons                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             done
  Shell layout edit mode: 34 element types movable between titlebar/statusbar/sidebar, inspector (flex/align/style), add-element palette, reset; reachable from the View menu, `Cmd+Shift+L`, Preferences → Layout editor view, the account menu, right-click on chrome, and the palette                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       done
  Omnibar contribution system: the active panel drives the omnibar (files, preferences, agent send, database tables, code and symbols, diagrams, git, Repository, terminal, browser address, keychain, document); `Cmd+K` global palette; the location selector sets context (panel vs Workspace); Escape returns; `mod+l` focuses; placement header/statusbar/sidebar/hidden/floating                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   done
  Omnibar backdrop: none (default) / blur / frosted / colour, with amount and opacity                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    done
  Tab styles (shape): pill (default) / molded / filled / flat; the pill uses solid button variables and button radius with equal gaps edge→icon→text→close→edge and identical geometry in all states                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     done
  Highlight styles: fill (default) / bottom-line / top-line / side-line / border / dot / glow, theme variables, applied UI-wide from one highlight token                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 done
  `+` button in every tab bar (all tab types, opens in that group) with an alignment setting; layout controls flush right                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                done
  Parametric theming: a theme-variable registry across grouped variables plus Shell, dark/light defaults, presets, import/export, and a colour picker everywhere colours are edited; Monaco, xterm, Mermaid, and Dockview follow the variables; Monaco chrome/syntax/widgets derive from the shell palette plus per-profile editor variables, with shared editor options (font/density/motion) on every Monaco surface                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   done
  Stacking themes and profiles (ADR-0024): a profile is a resource pack of YAML layers in `.data/resourcepacks/<pack>/` (languages/layouts/profiles/icons/themes); built-in packs are Dockflow, VS Code (Dark/Light Modern layers), Claude, ChatGPT, macOS, Windows, Windows XP, and Zed, with no profile special-case components --- general customisation options only. Ordered stack editor, settings scoped per profile (switching restores each profile's own settings), folder/zip import-export, VS Code theme import, icon packs/mappings/custom SVG uploads                                                                                                                                                                                                                                                                                                                                                                                                                                                                     partial (built and smoke/headless verified; data/profiles folder mirroring awaits a server restart on the serving host)
  Density (compact/comfortable/spacious) scales rows, controls, menus, tables, and bars; the accent colour derives primary/ring/tints/selection                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          done
  Animated icons wherever an equivalent exists, parent-hover trigger, reduced-motion support, `appearance.animateIcons` toggle; three adjustable icon-size tokens                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        done
  Languages EN/CS/SK (i18next, `packages/client/src/i18n/`) with a language-button location setting; runtime-editable language packs inside resource packs (ICU MessageFormat, import/export, installed-pack layering, `packages/client/src/lib/language-pack/`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         partial (pack payload/distribution and RTL constituents remain open issues)
  One Settings app (Preferences) holds every setting: Appearance (layout/appearance sections, profiles and themes, theme variables, pinned panels, window rules) and the Layout editor are views inside it, enumerated once in the canonical definition (`packages/lib/src/settings-app.ts`) that navigation, omnibar, toolbar and deep links derive from — nothing duplicated, no separate Appearance/Layout panels. The preferences system is schema-driven (`settings.yaml`) with a custom renderer, adjustable in-panel section navigation, JSON view, rebindable keybindings, pinned editor, and theme editor; sections load lazily so the panel opens instantly                                                                                                                                                                                                                                                                                                                                                                    done
  Context menu fully customisable per target type (show/hide/rename/reorder/regroup, submenu structure, custom command/panel/file/URL/shell actions) via Preferences → Context menu and the stackable `context-menu.yaml` resource-pack layer; clipboard actions always render at the root                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               done
  Revisioned save queue for Document/Diagram/Preferences/Layout (single-flight, coalescing, delete tombstone), optimistic concurrency on whole-record saves, per-account mirrors with account-epoch guards, vault lock epoch, deterministic shell-layout ids (ADR-0027)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  done
  Clipboard: cut/copy/paste/select-all in right-click menus everywhere with correct enablement; history manager (text/rich/image, pin/search/delete/re-copy, `mod+shift+v`), persisted per account, sensitive copies excluded                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            done
  Context menus, custom tooltips, and the keybinding registry are contribution systems; every feature is reachable through visible UI, the command palette, and the context menu                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         done
  Panel error boundaries; corrupt or unknown panels in saved layouts are skipped; right-clicking a non-active tab acts on that tab                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       done
  -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- -------------------------------------------------------------------------------------------------------------------------

## 5. Panels and apps

The registered panel set is the `PANEL_IDS` registry
(`packages/client/src/lib/layout/panel-ids.ts`), enumerated by every discovery surface
(tab-group `+` menu, command palette, context-menu View → Panels):
Explorer, Source Control, Repository, Diagram, Database, Agent,
Browser, Keychain, Document, Image, Slide, Sheet, Vector, Terminal,
Problems, Remote, 3D Model, PCB, CAD, Music, Video, and Preferences
(the one Settings app; Appearance and the Layout editor are views
inside it). Dynamic tabs add per-file editor tabs
(`editor:<path>`), per-page browser tabs, search editors, extra
terminal sessions, and per-file document tabs. Parity counts below are
the checklist state in `.agents/requirements/` at this revision;
compound boxes flip only when every clause verifies.

### 5.1 Explorer --- done

Full tab plus compact sidebar tree from one shared file-tree component,
file-type icons, ripgrep search, live filesystem updates, real file
CRUD, and path-traversal/symlink guards; `.env` files are refused except
`.env.example`. Document-type files open in a Document tab. The sidebar
highlight derives from the active panel and clears on close.

### 5.2 Code editor --- done

Monaco in per-file Dockview tabs with dirty indication, untitled buffers
with save-as, save via the File menu and Cmd+S, and outline/symbol
search through the omnibar. A server-side language-server host per
workspace serves the editor (diagnostics, completion, hover, definition,
rename, code actions, formatting, Problems panel) and agents (the same
operations as MCP tools, including server install), with a tier-1
registry of 16 servers (TypeScript, Biome, ESLint, JSON/HTML/CSS,
Tailwind, Pyright, Ruff, rust-analyzer, gopls, clangd, YAML, Taplo,
Bash, Marksman) resolved workspace-local, then managed pinned install,
then bundled, then PATH. Preferences → Language Servers browses the
registry with state/source/version, diagnostics totals, logs, explicit
install, restart, and stop. Contract `.agents/requirements/lsp.md`, ADR-0031.

### 5.3 Source Control --- done

Git status, stage/unstage/discard (worktree/staged/untracked), commit,
branches, fetch/pull/push, log, and Monaco plus word-level diffs, in one
unified tab/sidebar component; a sidebar diff click opens the Source
Control tab with the pending selection.

### 5.4 Repository (GitHub) --- partial

A full in-app GitHub client: all accessible repos (paginated) with
search/sort/filter; repo detail (README, files, branches, commits,
issues, pull requests, Actions, releases); issue/PR view, comment,
create, close/reopen, merge, review submission and pending reviews;
gists, orgs/teams, discussions, security alerts and policy, advisories,
dependency graph and review, CodeQL setup, notifications, global search,
Projects (board/table/roadmap), Insights, Packages, wiki, Explore
discovery, revert/cherry-pick, GitHub Enterprise hostname support,
Codespaces and Copilot settings, and EN/CS/SK throughout. Links open
in-app; "Open in browser tab" is an explicit context action targeting
Dockflow's Browser tab. Parity 171/176
(`.agents/requirements/github.md`); contract
`.agents/requirements/github-client.md`. GitHub connection (OAuth only)
is in §7.

### 5.5 Terminal --- done

xterm.js with a server PTY over WebSocket, session-gated, one PTY per
tab or split, with the active repo as the default working directory.

### 5.6 Database --- partial

A table grid with server pagination/sort/filter, inline
edit/insert/delete with primary-key validation, structure/DDL views, a
Monaco SQL console that is read-only by default with single-statement
engine enforcement on every engine, and a collapsible, resizable,
persisted tables sidebar. Engines: Postgres, MySQL/MariaDB (live
verification against a real server is an open gap), and SQLite (files
restricted to the project `data/` directory). Saved connections store
AES-256-GCM-encrypted passwords; the built-in Dockflow Postgres is the
default connection. App-internal tables stay hidden and unreachable ---
raw SQL runs under a restricted role --- until the machine-owner account
reveals them in Preferences. Parity 33/191
(`.agents/requirements/database.md`); the database-foundations wiring
programme is sequenced on its owning issues (§10).

### 5.7 Diagram --- partial

An interactive React Flow visual editor (shape palette, drag-connect
edges with labels/styles, grouping, alignment, minimap, undo/redo) plus
a Monaco Mermaid code view with bidirectional sync for the flowchart
subset; other Mermaid types edit as code with preview and a notice, and
unparsed lines are preserved verbatim. Templates, SVG/PNG export, a
library persisted in localStorage and Postgres, blank untitled start,
and lazy loading. Open gap: full Mermaid grammar round-trip beyond
flowcharts.

### 5.8 Agent --- partial

The Agent panel holds model conversations, coding agents, and a pinned
Assistant conversation in one surface with a conversation sidebar.

- **Models:** an AI SDK streaming chat over a LiteLLM gateway, with
  attachments, stop/regenerate/edit-last, a model picker plus free-text
  model entry, XSS-safe markdown, and localStorage + Postgres
  persistence. Live model replies need a provider key configured on the
  host; per-user provider keys belong in the Keychain (§6).

- **Coding agents (ACP):** Claude Code/Codex/Gemini/Mock presets spawned
  on action over stdio, streamed output with replay, a permission queue,
  and filesystem/terminal access restricted to the project root with an
  environment allowlist. The Mock agent is smoke-tested; real-agent runs
  depend on the host's installed CLIs and keys.

- **Assistant:** a pinned conversation wired to the user's own
  assistant agent over the direct API --- the persisted conversation
  is the queue, the assistant reads `assistant.pending` and answers
  with `assistant.reply` over MCP (owner bearer), display name
  per-install configuration. ADR-0040.

- **Context bus:** typed context items from any panel (selection, file,
  diff, terminal, database, page, diagram, document, issue/PR) sent via
  menu, toolbar, keybinding, omnibar, palette, or \@mentions to a model
  conversation, the Assistant, or a coding agent, with canonical
  rendering, caps, and sensitive-content exclusion. Source Control adds
  a branch card (PR state/checks/review), a create-PR dialog,
  branch-from-issue, send-failing-checks, and per-hunk accept/reject.
  Contract `.agents/requirements/context-bus.md`, ADR-0030.

### 5.9 Browser --- partial

A Scramjet rewriting proxy with native iframe rendering, per-page tabs,
history/bookmarks/downloads/session in Postgres and local storage,
private tabs, an ad/tracker blocklist, find/zoom/view-source/devtools,
popup-to-tab, PDF-to-Document handoff, clear-data, an SSRF guard,
keychain autofill with `navigator.credentials` forwarding, and an
auth-gated transport endpoint. Stated hard limits: Widevine DRM, antibot
defences against the server's network identity, and hardware-attestation
sites. Open gaps: buffered transport (no streaming), blob URLs, and some
download interception. A companion browser extension is later direction
(§10). ADR-0014.

### 5.10 Keychain --- partial

Client-side envelope crypto (Argon2id key-encryption key, wrapped vault
key, per-item XChaCha20-Poly1305 with AAD binding), recovery key,
auto-lock, clipboard clearing, and HIBP k-anonymity breach checks
through a server proxy. Seven item types (login+TOTP, passkey, OTP,
card, identity, note, API/SSH key), folders/tags/favourites/trash, a
generator with strength estimation, Bitwarden/CSV import, encrypted
export, and OTP QR enrolment/scan. A virtual passkey authenticator
(ES256) serves proxied pages behind a confirmation dialog, with a strict
bridge trust boundary: registered-frame source binding, panel-read page
identity, rpId/autofill host validation, confirmation before every
secret release, and origin-pinned responses. Item metadata
(title/username/URLs) is plaintext for search, a documented trade-off.
Live registration against a real relying party is an open verification
gap. ADR-0015.

### 5.11 Document --- partial

One editor for any file type: Tiptap WYSIWYG (styles, tables, tasks,
images, links, shapes and icons, SmartArt, charts, header/footer
galleries with page numbering, text boxes, Quick Parts, WordArt, drop
cap, signature line, embedded objects, character and paragraph
formatting, list formatting, symbols and equations, find/replace,
outline, comments, word count), Typst source with server-compiled PDF
preview, LaTeX, and Markdown, with a WYSIWYG↔︎Typst serializer.
DOCX/MD/LaTeX/HTML/ODT conversion runs server-side through sandboxed
pandoc; PDF export goes through Typst. PDF mode renders and annotates
with pdf.js and runs form fill, merge, split, reorder, and redaction on
the server. Templates, page setup with header/footer, and autosave to
workspace and account. Word parity 560/800
(`.agents/requirements/document.md`). ADR-0016.

### 5.12 Sheet --- partial

A Univer grid with a server formula engine (core, criteria/lookup/
text/date/statistical functions, defined names, conditional formatting,
data validation, Name Manager and rules editors, an Insert Function
catalogue, workbook properties and inspection, find/replace and Go To,
sort/filter and data tools, clipboard and fill operations, structural
cell operations with reference rewriting, Home formatting and styles,
bound tables with structured references, outline groups and subtotals,
hyperlinks and symbols), xlsx/CSV/TSV round-trip, templates, and
Postgres persistence. Excel parity 240/865
(`.agents/requirements/sheet.md`); contract
`.agents/requirements/sheet-app.md`.

### 5.13 Slide --- partial

A canvas presentation editor: slide list and sorter, drag/resize shapes,
text/shape/image/table/chart insertion, layouts, themes, slide sizes,
transitions, entrance animations, hidden slides/shapes, find and
replace, undo/redo, a format inspector, notes, and present mode with
click-stepped animations and auto-advance. The server exports PPTX
(including transition/animation XML) and imports PresentationML (tables,
charts, notes, transitions, animations); persistence is Postgres plus
localStorage. PowerPoint parity 267/596
(`.agents/requirements/slide.md`); contract
`.agents/requirements/slide-app.md`.

### 5.14 Image --- partial

A Photoshop-parity raster editor: WebGPU tile renderer, server-side
document, layers with masks, adjustment/fill layers, clipping, blend
modes and layer styles, brush and retouch tools, selections, filters
(destructive and smart), colour modes and proofing, type/shapes/paths,
Camera Raw, HDR/photomerge, AI segmentation and generative tools,
history states and snapshots, a video timeline, actions/batch and
scripting, workspaces and a panel catalogue, collaboration with
role-enforced shared editing and share-for-review links, print and
prepress, metadata and ICC colour management, and broad format support
including PSD. Photoshop parity checklist
`.agents/requirements/photoshop.md` (748 compound boxes, flipping as
each clause verifies); plan and contract
`.agents/requirements/photoshop-editor.md`.

### 5.15 Vector --- partial

An Illustrator-parity vector editor: WebGPU renderer with Canvas2D
fallback, Clipper2 booleans, HarfBuzz text shaping, appearance stacks,
type depth (area type, wrap, composer, hyphenation, OpenType features,
text variables), brushes/symbols/masks, effects/envelopes/blends/
repeats, artboards and layers, selection depth, drawing tools (Pen,
Curvature, Pencil, anchor-point tools, Shape Builder, Live Paint,
Shaper), path operations, colour and gradient depth, align depth,
trace/perspective/data/automation, 3D and web export, formats and
print/prepress depth, a view system (rulers/grid/guides/zoom/
navigator), and a full preferences catalogue. Illustrator parity 491/718
(`.agents/requirements/illustrator.md`); contract
`.agents/requirements/illustrator-editor.md`.

### 5.16 PCB --- partial

A KiCad-parity electronics editor: schematic editing (symbols, wires,
buses, labels, hierarchy, annotation, ERC with an editable pin-conflict
matrix), PCB layout (placement, routing with differential pairs and
length tuning, zones and keepouts, design rules including custom
`.kicad_dru` rules, DRC), symbol and footprint editors, libraries and a
content manager, SPICE simulation through server-side ngspice,
manufacturing outputs (Gerber, drill, BOM, IPC-2581, ODB++, assembly and
fabrication drawings, job sets), import/export for other EDA formats,
Python scripting and a headless CLI, project lifecycle with
autosave/backups/recovery, and file-format round-trip fidelity for
`.kicad_sch`/`.kicad_pcb`/`.kicad_pro`/`.kicad_sym`/`.kicad_mod`. KiCad
parity 456/531 (`.agents/requirements/kicad.md`); contract
`.agents/requirements/kicad-editor.md`.

### 5.17 CAD --- partial

A Fusion 360-parity CAD editor: sketching with a constraint solver
(driving/driven dimensions, DOF and conflict diagnostics), solid
modelling (extrude, sweep, loft, coil, pipe, split, holes, threads,
fillets, patterns), construction geometry and surfaces, sheet metal with
flat patterns, assemblies with joints and interference checks,
parametric history with configurations, materials and appearance,
simulation, generative design, CAM (2D/3D milling, turning, probing,
additive, laser/plasma/waterjet, nesting, inspection), drawings with
GD&T annotations, render and animation, electronics enclosure fit,
documents/projects with versioning and branching, collaboration with
share links and presence, and broad import/export (STEP, IGES, STL, 3MF,
OBJ, glTF, DXF, and more) through a server-side OpenCascade kernel.
Fusion 360 parity 627/749 (`.agents/requirements/fusion360.md`);
contract `.agents/requirements/fusion360-editor.md`, ADR-0029.

### 5.18 3D Model --- partial

A Blender-parity 3D editor: WebGPU viewport, object and edit modes with
server mesh operators, modifier and constraint stacks evaluated
server-side, curve/metaball/text/NURBS-surface/lattice/volume/
point-cloud objects, sculpt and paint modes with a full brush system, UV
unwrapping and editing, shading and materials with a shader node graph,
texture paint and baking, geometry nodes, particles and hair, rigid-body
physics, rigging and armature, animation (actions, F-curves, NLA,
drivers, shape keys), grease pencil, rendering and compositor settings
with pass catalogues, motion tracking and masking, a video sequencer,
and scripting/add-ons with a sandboxed Python-subset interpreter.
Blender parity checklist `.agents/requirements/blender.md` (731 compound
boxes, flipping as each clause verifies); contract
`.agents/requirements/blender-editor.md`.

### 5.19 Music --- partial

A Spotify/Apple Music-parity music app: catalogue search across
MusicBrainz/Deezer/iTunes/Discogs, lyrics, acquisition from the user's
own sources with rights attestation, client-device or server residency
with a scored playback resolver, queue/playlists/smart playlists,
library browsing with artist/album/genre/composer pages, metadata
editing, listening history and statistics, internet radio, podcasts, a
Now Playing view with visualizers and synced lyrics, server audio
analysis (loudness/BPM/key/energy), automix and DJ tools, playlist
import/export, discovery and enrichment, social sharing with privacy
controls, multi-device remote control, offline downloads with quality
tiers, free and legal remote sources with licence badges, library health
tools, and accessibility including voice commands and podcast
transcripts. Parity 364/492 (`.agents/requirements/music.md`); contract
`.agents/requirements/music-app.md`. Full MIDI parity is later direction (§10).

### 5.20 Video --- partial

A VLC-parity video player: Shaka Player (HLS/DASH/DRM) with libass ASS
subtitles and WebVTT tracks, transport overlay, picture-in-picture,
fullscreen, and rate control. The server probes media and chooses direct
stream, remux, audio transcode, or full transcode from client
capabilities, with an HLS segment cache and subtitle
conversion/extraction. Library and playlists, convert/record/stream,
network relay, disc playback (DVD/Blu-ray/VCD/audio-CD and ISO images),
capture, UPnP/DLNA cast and media server, interface customisation, VLC
hotkeys, privacy and safety controls, effects and filters, an encoding
matrix, and stated hard limits (DRM/EME, proprietary audio formats, disc
protection) with live client probe verdicts and workarounds. Parity
382/474 (`.agents/requirements/video.md`); contract
`.agents/requirements/video-player.md`.

### 5.21 Problems --- done

Diagnostics from the language-server host and other producers in one
panel, click-to-locate into the editor, sharing the omnibar and toolbar
contribution systems.

### 5.22 Remote --- partial

A managed per-account Tailscale client (userspace daemon, serve HTTPS
share link/QR, funnel opt-in) merged with SSH host management: subnet
routes, exit-node advertising, DNS status, serve mappings, peer whois,
account switching, Tailnet Lock status, route-approval readout,
SSH-server toggle, daemon health warnings, certificate domains, and
per-peer connection detail (direct/DERP/traffic/last-seen). Anyone
running Dockflow can open it on any of their tailnet devices. Contract
`.agents/requirements/remote-tailscale.md`, ADR-0032. A host-update mechanism
is under review (§10).

### 5.23 Preferences (the one Settings app) --- done

One Settings app (user-visible name Preferences) holds every setting:
Appearance and the Layout editor are sections/views inside it, not
separate panels (§4). The canonical definition
(`packages/lib/src/settings-app.ts`) enumerates its views once;
navigation, omnibar, toolbar and deep links derive from it. Sections
today: general, layout, appearance, labs, editor, workspace,
terminal, browser, agent, document, diagram, database, keychain,
clipboard, music, and video, plus profiles, theme, pinned,
layout-editor (shell layout as movable elements with an inspector),
window-rules, keybindings, context-menu, workspaces, host-access,
account, remote-servers, language-servers, plugins, history, and
JSON views. Legacy
Appearance/Layout tabs, pins and deep links restore into this app.

## 6. Data, server, and API requirements

Dockflow's data lives in plain PostgreSQL (never a hosted database
service as a requirement) plus per-account localStorage mirrors (§3).
The server runs anywhere the operator chooses --- a desktop, a home
server, a VPS --- and serves the client, the API, and all heavy
processing from that host. The stack is Bun, React, TypeScript, Rsbuild,
Dockview, Zustand, i18next, Tailwind with shadcn components, Biome, tRPC
with TanStack Query, and Drizzle, with a Tauri native shell in
`apps/native/`; stack rules and development topology live in
`.agents/AGENTS.md` and the ADRs.

The entire tRPC API is exposed as MCP tools at `/api/mcp` by router
introspection, with UI-intent tools for panel/command/toolbar actions,
state resources, and workflow prompts, so every panel's procedures are
agent-callable in the same change that adds them. Authentication is by
session cookie or a host-configured bearer token; destructive and secret
tools are two-step confirmation-gated. Model conversations consume the
tools through search/call meta-tools, coding agents through
`mcpServers`, and the Assistant directly (`assistant.pending`/`reply`). Contract
`.agents/requirements/mcp-app-api.md`, ADR-0028.

Per-user API keys (AI providers, media services) belong in the Keychain,
encrypted per user; `.env` holds server secrets only. That wiring is
open issue work (§10); today provider keys are host configuration.

## 7. Auth requirements

Email/password sign-in (Better Auth) is live, with per-account data
separation and session gating on every surface, including the terminal
WebSocket. One account control lives in the sidebar footer, with the
host selector in its menu (§4); a global sign-in dialog validates inline
per field, offers show/hide password, a caps-lock hint, and a sign-up
strength meter, and maps server errors to honest copy without revealing
account existence. Passkey sign-in is built; enrolment is each user's
optional action.

Social sign-in uses the services' APIs, not only authentication:

- **GitHub** connection is OAuth only (Patrik, 2026-12-31; issue
  #1839): the OAuth app (public client_id only, OAuth device flow
  over HTTPS, no client secret; host-configurable client_id,
  enable/disable, registered-host binding and scopes — see
  `.agents/requirements/auth.md`). The `gh` CLI login and the
  personal access token (PAT) login options are removed; a PAT is
  never accepted to connect an account. (PAT account-management
  web links in the GitHub account UI are a separate account
  surface, not a login path.)
- **Google** (Drive/Calendar/Gmail read scopes) and **Apple**
  providers are wired and enabled by host configuration; both are
  deferred direction (§10). Apple sign-in additionally requires a paid
  developer account and a verified HTTPS domain on the host.

## 8. Security requirements

Secrets live in host configuration and the Keychain, never in chat or in
the client bundle; `.env` files are refused by file APIs (except
`.env.example`) and by agent filesystem access. Path-traversal and
symlink guards cover all file access; SQLite files are confined to
`data/`; agent filesystem and terminal access are confined to the
project root with an environment allowlist. Database connection
passwords and GitHub OAuth tokens are AES-256-GCM encrypted at
rest, with no per-user `gh` configuration and no PAT stored for
login. The keychain is zero-knowledge — the
server stores ciphertext only — sensitive copies never enter clipboard
history, and the clipboard clears after a keychain copy. The browser
proxy refuses loopback and metadata addresses, its transport and fetch
routes are auth-gated, and private tabs are never persisted. The SQL
console is read-only by default with single-statement engine
enforcement; app-internal tables and directories (`data/`, `.git/`,
`.postgres-data/`) stay unreachable through file, document, git, and
agent surfaces, with internal-table reveal reserved to the machine-owner
account. The product exposes no public surface by default: reachability
is the operator's choice (for example a tailnet serve), gated by host
login (§2).

## 9. Performance requirements

Interaction latency comes first, load time second: typing, dragging, and
panel switching stay immediate, with panels opening instantly from
idle-prefetched chunks and heavy editors kept out of the initial bundle.
There are no performance budgets --- arbitrary numbers are the wrong
target; the requirement is to do the best, measure, and report real
numbers. Dragging writes to the DOM per frame and commits state once on
release; settings subscriptions are per-key; list rows are memoized;
server search is debounced. Verification measures input latency first
(`.dev/scripts/latency-check.ts`: palette keystroke, panel open, tab
switch, settings section, frame trace, CLS --- every planned sample must
be observed, and panel samples count only when the panel host rendered
selected), asserts shell spacing headlessly per profile
(`.dev/scripts/geometry-probe-headless.ts`: junction spacing on the
token, main-card inset, dock offset, rail pitch), and asserts every
panel renders signed in from its own host (`.dev/scripts/e2e-flow.ts`).

## 10. Direction and scope boundaries

Work is tracked as GitHub issues with project status (defined
once in `.agents/skills/issue-planning.md`, derivation in
`.agents/skills/reconcile-issues.md`): fixes and
landed-with-remaining work queue as Todo, human decisions wait
at Draft, other open work is Backlog, and parity or
explicitly-later work (companion browser extension, hosted
instance, dual licence) is expressed by labels and priority,
never by a separate section. This section records the product
direction those issues implement.

- **Sequence:** the human-run first-success check, auth/secrets
  foundations, database-foundations wiring (workspace tenancy, identity,
  search projection, and the contracts in
  `.agents/requirements/database-contracts.md`) and the remaining
  non-editor-parity programmes, ordered by priority and dependency
  on their owning issues. Editor parity checklists
  in `.agents/requirements/` remain the record for the parity
  issues.

- **Under review, approval deferred:** the Cordis plugin system (each
  plugin package removable, disableable, and addable at runtime, one
  manifest projecting its surfaces, typed services and events, core
  booting with any or all plugins absent), the multipackage tree,
  deep links, and a host-update mechanism. Planning for these is
  review material, not implementation approval.
- **Later direction:** a Project Management app, game development,
  full MIDI parity, a companion browser extension, language packs as
  runtime-editable locale files in resource packs, per-user API keys
  in the Keychain (§6), and a hosted Dockflow instance as a future
  option behind the self-hosting primary (§2).
- **Deferred sign-in:** Google and Apple sign-in stay deferred (§7);
  GitHub connection is OAuth only, with the `gh` CLI and PAT login
  options removed (§7).
- **Access model:** host login is the gate; anyone-invites are not
  approved and the invite mechanism is being rethought before any invite
  product ships (§2).

- **Licence and releases:** AGPL-3.0-only now, a dual-licence commercial
  option later. Unsigned releases are fine; signing is an optional later
  step. The native shell is Tauri; the database is plain PostgreSQL;
  windows live in the dockable shell.

- **Scope:** the panel set is §5; new panels arrive through owning GitHub issues.
  DRM content plays through licensed paths, and macro-execution parity
  is tracked as a status item in the parity checklists.

## Contributing

`dev` is the integration branch; finished work lands on it
only through a pull request — a single task's own PR, or one
book PR folding many finished branches (the one landing model
is defined in `.agents/skills/book-merge.md`). `main` is
promoted from `dev` on demand. External contributions come
through pull requests into `dev` and merge with the
maintainer's approval --- branch off `origin/dev`, keep the
change to one task, bind the owning GitHub issue in the PR
body with an Advances or Closes completed-vs-remaining
checklist, and open the PR against `dev`. A PR is ready only
when it is ready to merge (the one definition is in
`.agents/skills/branch-and-stack.md`); until then it stays a
draft. The pull request template
(`.github/pull_request_template.md`) asks for the binding,
summary, scope, risk tier, and exact verification run. Use the
issue templates (`.github/ISSUE_TEMPLATE/`) for bug reports,
feature requests, tasks, decisions and questions; secrets,
tokens and `.env` values stay out of issues and pull requests.

Before opening a PR:

    bun install
    bun run typecheck
    bun test ./.dev/tests/unit/<touched-area>.test.ts   # targeted tests
    bun run lint                                        # Biome

`bun run verify` is the full gate (docs, format, lint, typecheck, unit
tests, build, smokes, headless checks) and CI requires defect counts at
zero; size and latency measurements report real numbers. For UI changes,
the canonical screenshot for each changed surface lives at
`.dev/screenshots/<surface-id>.png` (one per surface, replaced in
place; ordering against exact-head CI is in `.agents/AGENTS.md`
§ Verification) --- or say plainly that the change is not verified in
the live app, since headless checks alone are not UI acceptance.
Update the owning GitHub issue (plan, acceptance, progress) and the
requirements in the same change when behaviour changes. Binding repo
rules live in `.agents/AGENTS.md` (symlinked as root `AGENTS.md` and
`CONTRIBUTING.md`; this PRD is symlinked as root `README.md`); never
commit secrets or `.env` values.

Security reports: see `SECURITY.md` for private reporting.

## Licence

Dockflow is free software licensed under the GNU Affero General Public
License v3.0 only (AGPL-3.0-only). See [`LICENSE`](LICENSE) at the repo root for the full text. In
short: you may use, study, modify and share Dockflow, but distributed
modifications --- and modified versions offered to users over a network
--- must make their complete source available under the same licence.
