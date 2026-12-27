# Dockflow headless browser audit — raw findings

- When: 2026-12-27 ~14:26–14:35 CET (run timestamps in JSON are UTC).
- Target: `http://127.0.0.1:5173` (dev, Rsbuild HMR), viewport 1600×1000, chrome-headless-shell 159.0.8154.112 via playwright-core (`--no-sandbox`).
- Scripts: `~/workspace/tools/pwtest/audit.mjs` (main run), `audit2.mjs` (terminal/browser/context retry, 2nd test account), `audit3.mjs`/`audit4.mjs` (diagram/document/settings retries — contaminated, see churn caveat).
- Raw data: `~/workspace/tools/pwtest/audit/results.json`, `results2.json`, `results3.json`, `results4.json`.
- Screenshots: `~/workspace/tools/pwtest/audit/<panel>.png` per panel plus extras listed below. All screenshots were viewed by the auditor.
- Auth: signed up **test accounts only** via UI: `audit-test@example.com` / (password redacted, account deleted) (name "Audit Test"), then `audit-test2@example.com` (same password, "Audit Test Two"). Patrik's credentials were not used. Signup worked first try, dialog closed, sidebar footer switched to account chip (AT avatar + name + email). No console/page errors during boot or auth.
- No fixes, no commit. Audit only.

## ⚠ Concurrent-edit churn caveat (important)

The working tree was being edited live by other agents throughout the audit: the Git badge climbed **38 → 42 → 43 → 52 → 53 → 55 → 56 → 58 changed** across screenshots. Consequences observed mid-run:

- Run 1, Document phase: `pageerror: ReferenceError: SecondaryEmptyHint is not defined` (in `<DockflowShell>`), whole viewport went **black** (`audit/document-crash-black.png`); shell recovered by the Terminal phase, where `ReferenceError: isSecondary is not defined` ×2 (in `<GroupHeaderActions>`) plus 7× `WebSocket connection to ws://127.0.0.1:5173/api/watch failed` warnings occurred. Terminal therefore did not open in run 1 (it opened fine in run 2).
- Run 2: repeated `[HMR] unexpected require(...lazy-compilation-proxy) from disposed module ./src/lib/layout.ts` warnings (Diagram/Terminal phases), a 404 `hot-update.json`, aborted mermaid chunk.
- Run 3/4 (~14:33–14:35 CET): dev build actually **broken** — Rsbuild "Build failed" overlay, syntax errors `Expected ',', got '}'` in `src/components/WorkspaceSearch.tsx:127`, `src/components/GitHubBrowser.tsx:234`, `src/panels/ChatPanel.tsx:564` (`audit/account-menu.png`, `audit/audit4-boot.png`). Palette/account-menu/floating retries in run 3/4 are invalid for that reason.
- Load times for lazy panels include dev chunk compile + possible HMR recompiles; treat as upper bounds, not production numbers. Defects below are marked **[reproduced]** (seen in a clean phase or twice) vs **[churn?]**.

## Panel load times + errors (run 1, fresh account, sequential tab opens)

Definition: click → active tab = panel AND active content matches panel marker AND lazy skeleton gone (poll 50 ms). Screenshot after +1.8 s settle (browser 2.5 s, terminal 3 s).

| Panel | Via | Load ms | Console err/warn | Pageerrors | Reqfail/HTTP | Screenshot |
|---|---|---:|---|---|---|---|
| Files | sidebar | 278 | 0/0 | 0 | 0/0 | `audit/files.png` |
| Git | sidebar | 1554 | 0/0 | 0 | 0/0 | `audit/git.png` |
| GitHub | sidebar | 378 | 0/0 | 0 | 0/0 | `audit/github.png` |
| Code | sidebar | 1177 | 0/0 | 0 | 0/0 | `audit/code.png` |
| Diagram | sidebar | **1706** | 0/0 | 0 | 0/0 | `audit/diagram.png` |
| Database | sidebar | 2947 | 0/0 | 0 | 0/0 | `audit/database.png` |
| Chat | sidebar | 1993 | 0/0 | 0 | 0/0 | `audit/chat.png` |
| Browser | sidebar | 2389 | 0/0 | 0 | 0/0 | `audit/browser.png` (= new tab), `browser-newtab.png`, `browser-example.png` |
| Keychain | sidebar | **5112** | 0/0 | 0 | 1 aborted scramjet req (leftover from browser) | `audit/keychain.png` |
| Document | palette "Open Document" | 4873 to black screen **[churn?]** | 0/1 | 1 (`SecondaryEmptyHint`) | 0/0 | `audit/document.png` (start screen, from recovery), `document-crash-black.png`, `document-start.png` |
| Terminal | sidebar (run 2) | 1389 | 0/10 HMR warns **[churn?]** | 0 | 0/0 | `audit/terminal.png` |
| Settings | palette "Open Settings" | **9002 total palette flow** (Ctrl+K + type + search + click + content; click→content not isolated) | 0/0 | 0 | 0/0 | `audit/settings.png`, `palette-typed.png` |

Boot: 3798 ms goto→empty-state+2.5 s settle (includes fixed sleep; shell itself appeared well before).

Settings/Diagram specifically:
- Diagram: 1706 ms run 1 (full canvas). Run 2 (fresh account): marker at 2912 ms but screenshot at ~+2 s still showed **"Loading visual editor…"** skeleton boxes. Run 3 (layout restore after login, click Diagram tab): **5972 ms** to "Add a shape…" canvas. Diagram is consistently the slowest-feeling panel after Keychain.
- Settings: no sidebar entry after sign-in (see defects), so palette is the path. Run 1 palette flow 9002 ms end-to-end; palette search for "Settings" first surfaces **files** (`docs/adr/0019-settings-schema…`, `settings.json`, `SettingsPanel.tsx`, … in `palette-typed.png`), "Open Settings" is below the fold/in DOM. Clean click→content re-measure was blocked by the broken build in run 3/4.

## Shell geometry (getBoundingClientRect, 1600×1000, all 11 tabs open)

- Titlebar `header`: x0 y0 w1344 h33. Statusbar `footer`: x0 y967 w1344 h33. Right sidebar container: x1344 w256 h1000. Inset: x0 w1344.
- Main card `.dockflow-main-card`: x2 y35 w1340 h930 (right 1342, bottom 965). Card parent padding `2px`; `--main-inset: 4px` on root.
- **Card gaps: top 2 (vs titlebar bottom), bottom 2 (vs statusbar top), left 2, right 2 (vs sidebar left)** — uniform, but note `--main-inset` reads 4px and AGENTS.md says shell spacing token is 4px at default; measured card gap is 2px (parent padding 2px). Possible half-token/border accounting worth checking. Vs viewport: top/bottom 35, left 2, right 258 (sidebar 256 + 2).
- Group header: x4 y37 w1336 h33; content x4 y70 w1336 h893 (2 px inset inside card on all sides).
- Titlebar vertical centering: toggle + File/Edit/View/Settings/Window/Help all h25 y4, **center ΔY = 0.0** for every element.
- Statusbar vertical centering: panel button, omnibar pill, input, Ctrl+K kbd, git button, clipboard/secondary buttons all **center ΔY = 0.0**. Oddity: two identical `Ctrl+K` `<kbd>` elements at the exact same rect (x1084 y975 w38.6 h17) in DOM — visually one.
- Tab pills (11 tabs, y41 h25): **edge→icon 6, icon→text 6, text→close 6, close→edge 6 px on every tab** (computed gap 6px, padding 4.5px 5px). Widths: Files 70.4, Git 62.1, GitHub 84.5, Code 74.2, Diagram 92.8, Database 97.1, Chat 71.4, Browser 90.7, Keychain 94.6, Document 102.5, Settings 90. Tabs end at x978; header actions right-aligned; no tab overflow at 11 tabs.
- Body scroll size = viewport exactly (1600×1000), no page-level scrollbars.

## Collapsed sidebar (Ctrl+B, `audit/sidebar-collapsed.png`)

- Container x1564 w36; card widens to w1560 (right gap still 2).
- 10 pinned buttons 28×28 at x1568 (4 px margins), icons 14×14 at x1575: **icon center Δ vs button = 0, vs sidebar = 0** for all 10.
- Labels: span `display:none`, width 0 — fully hidden. Account chip collapses to AT avatar only.
- Defects/notes: the lower "Files" section (file tree) vanishes entirely when collapsed (no section icon); there is no Settings icon in collapsed (or expanded, post-auth) sidebar. Ctrl+B re-expand restored w256 correctly.

## Secondary panel (`audit/secondary-open.png`, `secondary-closed.png`)

- Toggle: statusbar button aria-label `Show secondary panel (bottom)` → `Close secondary panel`.
- Open: main group h690 (y35–725), edge group x2 y725 w1340 h240 (header y727 h33, content y760 h203). **Gap between main group bottom and secondary top = 0 px** (they touch; visually reads as two stacked cards only via header band). Empty state: "Secondary panel is empty. Drag a tab here, or add one:" + `+ Add tab`, header actions present.
- Close: main group back to h930. Collapsed edge group remains in DOM h0 at y35 with header rect h33 overlapping the main header (clipped/not visible in screenshot).

## Floating window (`audit/floating-initial.png`, `floating-drag-topleft.png`, `floating-drag-bottomright.png`, `floating2-initial.png`)

- View → Float panel works. Initial window ≈ x24 y24 w720 h480 — already **overlaps the titlebar** (y24 < titlebar bottom 33) and covers main tabs.
- Drag header to (15,12): header rect x1 y1 w718 — clamped to viewport edge (1 px), covering titlebar/menus entirely.
- Drag header to (1585,985): header x881 y521 w718 (right 1599, bottom ≈1001) — covers sidebar + statusbar, bottom row (`components.json`) clipped at viewport bottom.
- **Conclusion: floating window can leave the main card completely; bounds are the viewport (~1 px clamp), not the main area.** It can cover titlebar, sidebar and statusbar. (Per repo AGENTS.md this viewport-float behaviour is intentional design; flagging the chrome-covering consequence, incl. initial position overlapping the titlebar.)
- Run 2: floating the Browser panel left the main group **empty with no tabs visible** (`floating2-initial.png`) although Diagram/Terminal tabs existed in that group before — **[reproduced once; churn?]**.

## Context menu (`audit/context-menu.png`, `context-menu-clipboard.png`, `context-menu-input2.png`)

- Right-click in Settings content: menu 210×211 at click point, 8 top items: `Save settings` (disabled), `Clipboard ›`, `Panel ›`, `Settings ›`, `Window ›`, `Layout ›`, `View ›`, `App ›` (titlebar menus File/Edit/View/Settings/Window/Help also match `[role=menuitem]`, counted separately in JSON).
- Clipboard submenu: Cut Ctrl+X (disabled), Copy Ctrl+C (disabled), Paste Ctrl+V (disabled), Select all Ctrl+A (enabled), Clipboard history… — **shortcut text clipped at submenu right edge: renders "Ctrl+Shift" (the "+V" is cut off)**. **[reproduced]**
- Right-click inside a real text input (statusbar "Run command in terminal…" input, selection "audit"): top-level clipboard menu Cut/Copy/Paste/Select all/Clipboard history…, all enabled. Menu opens upward over the statusbar and its **bottom item shortcut is again clipped ("Ctrl+Shift")**, menu bottom edge sits on/below the statusbar. **[reproduced]**
- Escape closes menus cleanly. No console errors.

## Browser panel + example.com **[reproduced, top defect]**

- New tab page fine: nav buttons, "New tab", autofocused pill input "Search or enter address…" (a second identical-placeholder input exists in the statusbar omnibar).
- Service worker: registered and **activated**, scope `http://127.0.0.1:5173/scramjet/`, script `/scramjet/sw.js`; `navigator.serviceWorker.controller === false` on `/` (expected, outside scope).
- Navigating to `https://example.com`: **fails**. `GET /scramjet/p/https%3A%2F%2Fexample.com` → **502**. Error page in iframe: "Could not load page / Cannot read properties of undefined (reading 'history') / Retry", **plus a duplicate toast** with the same text bottom-right (`browser-example.png`).
- Run 1 was worse: 6× 502 retries over ~40 s, panel stuck on full-panel skeleton with **no toolbar/address bar** (only toast visible), active content text empty, iframe not found in DOM at end. Run 2 failed fast (1× 502, error page + toolbar present, address shows example.com).
- Console: 502 resource errors + repeated warning "An iframe which has both allow-scripts and allow-same-origin for its sandbox attribute can escape its sandboxing."

## Per-panel visual notes (from screenshots)

- **Files**: tree + search render cleanly; sidebar duplicates the same file tree below pinned panels (two trees on screen). `.venv-litellm` shown at workspace root. No overflow.
- **Git**: branch `main`, `38 changed`, STAGED (0)/CHANGES (13)/UNTRACKED (25) with M/? badges; long paths truncated mid-name (`src/components/GlobalCon…`) — tooltip not verified; "Stage all" also offered for UNTRACKED; list bottom row clipped mid-row at card edge (scroll region); empty diff state "No file selected" good. Overflow scan hits are scroll-content only.
- **GitHub**: clean empty state "GitHub not connected" + Connect GitHub button (device-code copy). No errors.
- **Code**: blank Monaco buffer, faint line number `1`, **no empty state, no filename/untitled label**, an unexplained lighter empty band under the tab bar. Content text is just "1". Monaco aria container sits at x=-13987 (offscreen a11y, harmless) and a 16777216×16777216 layer (Monaco internals).
- **Diagram**: shape palette (unlabeled icons) left, dotted canvas, right "Canvas" panel (Flow direction TD, Auto-layout, help text) mostly empty below. **Minimap bottom-right is a blank grey block** on empty canvas. Help text shortcut glyphs render oddly in headless (`⌘D`, `⌘C/⌘V` show as boxed glyphs — may be headless font). "React Flow" attribution bottom-right.
- **Database**: `builtin`/`public` selectors, search, table list: account, browser_bookmarks, browser_downloads, browser_history, browser_sessions, chat_messages, clipboard_items, conversations, db_connections, diagrams, document_states, github_connections, keychain_items, keychain_vaults, layouts (~1), pdf_annotations, session, user, user_settings (~1), verification. "No table selected" empty state. Note: a fresh test account can enumerate **all app tables incl. `user`, `session`, `keychain_vaults`** (rows not opened in this audit).
- **Chat**: empty state with New chat / Claude Code / Codex / Gemini CLI / Mock agent (test) / Percy buttons. **"Percy is unavailable for this account" appears 3×** (conversations sidebar, under buttons, Percy button disabled). Footer: "Gateway up · 9 models". No conversations.
- **Keychain**: fresh account → **Create your vault** (not lock screen): lock icon, explanation, Vault password (autofocused, focus ring), Confirm password, disabled Create vault button. Clean, centered. Slowest panel (5112 ms).
- **Document**: start screen clean: Blank document / Report / Letter / Resume cards, Upload document, workspace-path + URL open rows. Cards' text centered; large empty margins.
- **Terminal**: xterm works; prompt `root@htch-runtime:/home/hatch/workspace/projects/dockflow#`; `echo dockflow-audit-ok` round-tripped. **Every shell starts with `bash: cannot set terminal process group (29805): Inappropriate ioctl for device` + `bash: no job control in this shell`** — no job control (Ctrl+Z/fg/bg won't work properly).
- **Settings**: left section nav (General…JSON values), content column max-w-2xl (~560 px) leaving a large empty right void; raw setting keys shown under each description (`general.language` etc.); language select shows `en`; toggles on. Bottom row clipped mid-text at card edge (scroll). Overflow hits are scroll content only.

## Other defects / observations

1. **[reproduced] Ctrl+K palette vs terminal focus**: with Terminal focused, Ctrl+K opens the palette but **typed query goes into the shell** — prompt literally received `DocumentSettings` (`palette-document.png`, `palette-settings.png`); palette stayed unfiltered with empty query. Dangerous: typing + Enter in that state would execute shell text.
2. **[reproduced] Document & Settings discoverability**: pinned sidebar = Files, Git, GitHub, Code, Diagram, Database, Chat, Browser, Keychain, Terminal — **no Document**. Pre-auth sidebar footer had Settings/Language/Edit shell layout/Sign in; **post-auth footer is only the account chip** (Settings/Language/Edit gone from sidebar). Account-menu contents could not be verified (build broken in run 3/4).
3. Ctrl+K from Diagram (run 3) produced no visible palette (statusbar omnibar is panel-scoped "Search diagrams…") — **[churn?/scoped-by-design?]**, worth verifying.
4. Layout persistence: run 3 login restored only the Diagram tab for audit-test2 (Terminal/Browser/floating from run 2 not restored) — **[churn?]**.
5. Duplicate DOM: two `Ctrl+K` kbd at same rect in statusbar; two "Search or enter address…" inputs (browser new tab + omnibar).
6. Selection highlight: Ctrl+A in settings selected the whole panel text (context-menu input test artifact in run 1; screenshots after that show purple selection — not a defect).
7. No horizontal viewport overflow in any panel; overflow-scan hits were scroll content (Git/Settings bottom) and Monaco internals only.

## Screenshot index (`~/workspace/tools/pwtest/audit/`)

Panels: `files.png git.png github.png code.png diagram.png database.png chat.png browser.png keychain.png document.png terminal.png settings.png`
Extras: `00-initial.png 00-signin.png 00-signup.png 00-after-auth.png browser-newtab.png browser-example.png document-start.png document-crash-black.png palette-open.png palette-typed.png palette-document.png context-menu.png context-menu-clipboard.png context-menu-input2.png sidebar-collapsed.png sidebar-expanded-again.png secondary-open.png secondary-closed.png floating-initial.png floating-drag-topleft.png floating-drag-bottomright.png floating2-initial.png view-menu.png shell-all-tabs.png account-menu.png audit4-boot.png` (last two = build-failed overlay evidence).
