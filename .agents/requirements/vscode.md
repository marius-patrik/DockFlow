# VS Code — Full Parity Checklist

> **Status (2026-12-29): parity deferred.** Freeze until the TODO issues are zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. GitHub issues are canonical for sequencing. A box flips only when implemented + verified.

> **Parity = every box below checked + verified.** The VS Code profile is
> the test case for Dockflow's customisation system: in this profile
> Dockflow must look and behave exactly like VS Code, including the
> customisation options VS Code itself offers (activity bar position
> variants, layout menu, profiles, themes). Reference screenshots:
> Reference set: activity bar left / top-horizontal / hidden,
> command centre title bar, Explorer + Browser tab).
>
> Contract: §31.1 below. Flip boxes in the same
> change that lands + verifies the item, with verification method/date.
> Partial existing Dockflow capability is noted, never pre-checked:
> a box flips only on exact-match verification in the VS Code profile.
>
> **Hard rule: everything through customisation.**
> No profile special-case components, no `if (profile === 'vscode')`
> branches, no VS-Code-only chrome code. Every visual/behavioural
> difference is expressed as profile layer settings (layout / color /
> ui-icons / file-icons / context-menu JSON) over the same components
> every profile uses. If VS Code needs something the customisation
> system cannot express, the fix is a new general customisation
> capability available to all profiles — that is the test case.

## 1. Workbench layout & shell

- [ ] Full-window workbench: title bar / activity bar / primary sidebar / editor area / panel / secondary sidebar / status bar regions
- [ ] Regions flush edge-to-edge, 1px separator borders, no inset card, no rounded main corners, no gap between regions
- [ ] Primary sidebar left or right (workbench.sideBar.location)
- [ ] Primary sidebar hide/show (Ctrl+B), drag-resize with min/max width, width persisted per workspace
- [ ] Secondary sidebar (auxiliary bar) right/left, hide/show (Ctrl+Alt+B), drag-resize
- [ ] Panel bottom / left / right / top (workbench.panel.defaultLocation), hide/show (Ctrl+J), drag-resize
- [ ] Panel maximised/restored (chevron), panel alignment centre/left/right/justify (workbench.panel.alignment)
- [x] Zen mode (Ctrl+K Z): all chrome hidden, centred editor, Esc exit, zenMode settings (hideLineNumbers, centerLayout, fullScreen, restore, silentNotifications) — 2026-12-27 general `general.zen*` settings + chord keybindings (`mod+k z`), edge areas snapshot/restore, unit-tested chords
- [x] Centred editor layout toggle — 2026-12-27 `general.centeredLayout` + `general.centeredLayoutWidth`, `view.toggle-centered-layout` command, theme-managed
- [ ] Full screen toggle (F11), window zoom in/out/reset (Ctrl+=/-/0) persisted
- [x] Layout presets via Customize Layout menu (activity bar, primary/secondary sidebar, panel, status bar toggles + positions) — 2026-12-27 general `layout-controls` shell element (`LayoutControls.tsx`): show/hide + position for primary/secondary sidebar, panel, activity bar placement/side, title/status bars, shell-layout edit entry; unit-tested region helper + v8 migration
- [x] Layout control in title bar (layout icon with region toggles, customise layout entry) — 2026-12-27 VS Code profile places `layout-controls` at the title bar's right end; default layout places it in the status bar
- [ ] Workbench layout remembered per workspace and restored on reload
- [ ] Sash (splitter) hover highlight, drag cursor, double-click reset where applicable
- [ ] Hover/focus states use theme colours only, no Dockflow accent leakage in VS Code profile
- [ ] Font: Segoe UI / system UI stack at 13px workbench, codicon glyphs for chrome icons
- [ ] Density exactly VS Code (no compact/comfortable scaling in this profile)
- [ ] Notifications: bottom-right toasts, progress, actions, dismiss, notification centre (bell in status bar), do-not-disturb (2026-12-27: centre + bell + DND live, suppressed toasts still record; progress toasts remain)
- [ ] Progress indicators: window progress bar in title/activity area, badge counts — partial 2026-12-30 (PLAN row 49): extension Progress engine `packages/client/src/lib/vscode-extension-progress.ts` (`window.withProgress` option normalisation fail-closed by name incl. numeric `ProgressLocation` 1/10/15 and cancellable-only-on-notification, indeterminate until first increment then accumulation capped at 100, message updates/clearing, cancel-button token semantics — request does not end the task, return after request ends cancelled, throw ends failed — completed determinate reads 100, ended-task/invalid-increment/empty-report refusals, per-location aggregation with mean percent only when every active task is determinate, toast/window/SCM indicator and bell-badge projections; unit-tested, `settings.extensionsProgress`); rendering the progress toasts, window bar and badge counts, and running an extension task remain
- [ ] Context menus: VS Code menu styling, separators, checkmarks, submenu arrows, keyboard navigation, mnemonics
- [ ] Quick pick / command palette styling: centred overlay, input, list, highlights, keybinding hints right-aligned (match-highlight ranges engine `packages/client/src/lib/palette/fuzzy-match-ranges.ts`: best-alignment ranges folding like the ranker, diacritic/expansion-safe offsets, unit + property tested; row rendering wiring remains)
- [ ] Quick pick / command palette styling: centred overlay, input, list, highlights, keybinding hints right-aligned — partial 2026-12-30 (PLAN row 49): extension Quick Pick engine `packages/client/src/lib/vscode-quick-pick.ts` (`showQuickPick`/`createQuickPick` item+option normalisation fail-closed by name incl. string shorthand, duplicate ids, picked-without-canPickMany; label substring/subsequence filter with highlight ranges + scores, opt-in matchOnDescription/matchOnDetail, alwaysShow, separator group headers collapsing when their group filters out, sortByLabel dropping separators; canPickMany toggle/toggleAll over visible, active navigation wrapping and skipping separators, accept resolving active/checked ids, hide cancelling, closed-state refusals; unit-tested, `settings.extensionsQuickPick`); rendering the centred overlay, keybinding hints and dispatching to an extension host remain
- [ ] Dialogs: modal confirm with VS Code button styling, file/folder pickers — partial 2026-12-30 (PLAN row 49): extension Input Box engine `packages/client/src/lib/vscode-input-box.ts` (`showInputBox`/`createInputBox` option normalisation fail-closed by name incl. valueSelection bounds in code points and paired step/totalSteps, password masking projection, declarative validateInput rules required/min/max-length/pattern/forbidden/oneOf with info/warning/error severities and highest-severity message, error blocks accept while warning/info allow, quick-input buttons incl. back with duplicate/unknown refusals, enabled/busy, focus-out cancel unless ignoreFocusOut, accept/hide outcomes, closed-state refusals; unit-tested, `settings.extensionsInputBox`); rendering the centred overlay, modal confirm and file/folder pickers, and dispatching to an extension host remain
- [ ] Welcome tab: getting-started walkthroughs, recent workspaces, start actions
- [ ] Empty editor watermark: logo + keybinding hints (Show All Commands, Go to File, Find in Files, Start Debugging, Toggle Terminal) — hints for commands/go-to-file/terminal/sidebar/zen landed 2026-12-27 (`data-empty-watermark`); logo, find-in-files and debug hints remain
- [ ] Settings Sync / accounts gear at activity bar bottom
- [ ] Manage gear menu: Command Palette, Settings, Keyboard Shortcuts, Snippets, Themes, Language, Extensions, Profiles, Backup/Sync, Check for Updates, About
- [ ] Accounts menu: sign in, sync status, profile switching

## 2. Activity bar — variants & behaviour

- [ ] Default: vertical activity bar far left, 48px wide, icon buttons 48x48, 24px codicons
- [ ] Activity bar on right side (workbench.activityBar.location: right)
- [ ] Activity bar hidden (workbench.activityBar.location: hidden) — views reachable via palette/menus
- [ ] Activity bar horizontal at top, next to title bar controls (workbench.activityBar.location: top) — ref screenshot 2
- [ ] Activity bar horizontal at bottom (workbench.activityBar.location: bottom)
- [ ] Compact activity bar icons option (workbench.activityBar.compact)
- [ ] Active view indicator: 2px left (or top in horizontal) accent bar + full-opacity icon, inactive icons dimmed
- [ ] Badge on activity icons: count pill (SCM changes, extensions updates, problems), badge colours from theme
- [ ] Drag to reorder view containers in activity bar, persisted
- [ ] Right-click activity bar: toggle each view container visibility, move activity bar position, hide activity bar
- [ ] Views: Explorer, Search, Source Control, Run and Debug, Extensions, Testing, Accounts, Manage — default order and icons
- [ ] Extension-contributed view containers appear in activity bar with their icons
- [ ] Clicking active icon toggles sidebar visibility; clicking inactive switches view and opens sidebar
- [ ] Keyboard: Ctrl+Shift+E/F/G/D/X switch views, focus moves into view
- [ ] Activity bar background/foreground/border/activeBorder/badge colours from theme (activityBar.*)
- [ ] Horizontal activity bar: icons inline with title bar, overflow behaviour, accounts/manage placement
- [ ] Activity bar in secondary sidebar position variant

## 3. Primary sidebar & views framework

- [ ] Sidebar title header: view name uppercase 11px, actions toolbar right, ellipsis (Views and More Actions)
- [ ] View sections (pane headers): uppercase title, twistie, section actions on hover, collapse/expand, drag to reorder sections
- [ ] Section visibility toggles from sidebar ellipsis menu, persisted per view
- [ ] Tree views: 22px row height, indent guides, twisties, hover background, selection background (focused/unfocused variants) — partial 2026-12-30 (PLAN row 49): extension Tree View engine `packages/client/src/lib/vscode-extension-tree-view.ts` (`createTreeView`/`registerTreeDataProvider` TreeItem tree normalisation fail-closed by name incl. label highlights, duplicate ids, children-on-leaf, lazy collapsible nodes; visible-row preorder projection, expand/collapse/expandAll/collapseAll gated on showCollapseAll, single/canSelectMany selection in tree order, checkbox cascade + parent recompute unless manageCheckboxStateManually, reveal expanding ancestors, activate resolving the item command, focus movement clamped, title/description/message/badge/visibility, refresh preserving surviving expanded/selected/checked state, events as data; unit-tested incl. seeded property test, `settings.extensionsTreeView`); rendering rows/twisties/indent guides in a live sidebar view, drag-and-drop, type-ahead find and dispatching to an extension host remain
- [ ] Tree keyboard navigation: arrows, type-ahead find (tree find mode), Enter, Space, PageUp/Down, Home/End
- [ ] Tree multi-select (Ctrl/Shift click), drag and drop within/between trees with drop indicators
- [ ] View badges, welcome content in empty views (links, buttons)
- [ ] View context menus per item type
- [ ] Sidebar background/foreground/border/sectionHeader colours from theme (sideBar.*)
- [ ] Scrollbars: thin overlay, hover expansion, scrollbar slider colours
- [ ] Focus border on focused view, focus outline colour from theme

## 4. Explorer

- [ ] File tree: workspace root section(s), folders before files, alphabetical sort options (files.sortOrder: default/mixed/filesFirst/foldersNestsFiles/type/modified)
- [ ] File/folder icons from file icon theme (Seti default), folder expanded/collapsed variants
- [ ] Indent guides per level, compact folders (single-child chains collapsed, explorer.compactFolders)
- [ ] Git decorations: modified/added/deleted/untracked/ignored/conflict colours + letters, folder roll-up dots
- [ ] Problem decorations: error/warning counts and colours on files and folders
- [ ] Open Editors section: list, dirty dot, close buttons (2026-12-27, `general.explorerOpenEditors`), drag reorder, group labels
- [ ] Outline section: symbol tree for active editor (2026-12-27 stacked, `general.explorerOutline`), follows cursor, sort by position/name/kind
- [ ] Timeline section: local history + git commits for active file (git commits 2026-12-27, `general.explorerTimeline`; local history open)
- [ ] NPM Scripts / other contributed sections framework
- [ ] New File / New Folder inline input with validation, rename inline (F2), delete to trash with confirm option
- [ ] Cut/copy/paste files, duplicate via copy-paste, drag-move with modifier copy
- [ ] Reveal in OS file manager, copy path / relative path — tab-menu copy path/relative + reveal in Explorer landed 2026-12-28 (see §6); OS file-manager reveal and Explorer-menu copy-relative remain
- [x] File nesting (explorer.fileNesting): patterns, expandable parent files — 2026-12-27 general `explorer.fileNesting.enabled/patterns/expand` (theme-managed, VS Code default pattern set, VS Code profile ships VS Code defaults); pure `nest-explorer-entries.ts`, twistie parent rows in Explorer
- [ ] Exclude patterns (files.exclude, search.exclude respected separately), hide/show excluded toggle
- [ ] Auto-reveal active file (explorer.autoReveal), follow symlinks option
- [ ] Explorer actions: refresh, collapse all, new file/folder at root, find in folder
- [ ] Multi-root workspace: multiple root sections, add/remove folder
- [ ] Empty workspace state: Open Folder / Clone Repository buttons

## 5. Editor — core

- [ ] Monaco editor with VS Code default options: font Consolas/Cascadia/monospace 14px, line height, ligatures option
- [x] Line numbers on, gutter, folding controls, glyph margin (breakpoints, decorations) — 2026-12-27 general `editor.lineNumbers` on/off/relative/interval + `editor.glyphMargin` + folding/showFoldingControls settings resolved into Monaco for every surface; VS Code profile ships on/true as layout data
- [x] Minimap: right, scale, render characters option, slider, autohide option, max column — 2026-12-27 `editor.minimap` + `editor.minimapSide/Scale/ShowSlider/RenderCharacters/MaxColumn/Autohide` settings (scale 0 = theme var); VS Code profile right/mouseover/120 as data
- [ ] Breadcrumbs: file path + symbol path, click navigation, toggle (breadcrumbs.enabled)
- [x] Sticky scroll: scope headers pinned at top of editor — `editor.stickyScroll` setting resolved into Monaco stickyScroll
- [x] Indent guides, bracket pair colourisation + guides, matching bracket highlight — `editor.guidesIndentation/BracketPairs/BracketPairsHorizontal/HighlightActiveIndentation`, `editor.bracketPairColorization`, `editor.matchBrackets` settings
- [x] Whitespace rendering options, control character rendering, unicode highlight (ambiguous/invisible) — `editor.renderWhitespace` (none/boundary/selection/trailing/all), `editor.renderControlCharacters`, `editor.unicodeHighlightAmbiguous/Invisible` settings
- [x] Word wrap options (off/on/wordWrapColumn/bounded), wrapping indent — 2026-12-27 `editor.wordWrap` is the VS Code enum (legacy booleans still resolve) + `editor.wordWrapColumn` + `editor.wrappingIndent`; VS Code profile ships off as data
- [x] Cursor styles (line/block/underline, blink phases, width, smooth caret animation) — `editor.cursorStyle/Blinking/SmoothCaretAnimation/Width` settings (width 0 = theme var); reduced motion forces solid/off
- [ ] Selection: multiple cursors (Alt+click, Ctrl+Alt+Up/Down, Ctrl+D add next, Ctrl+Shift+L all occurrences), column selection
- [ ] Find/Replace widget: Ctrl+F/H, regex, case, whole word, preserve case, in selection, replace all, match count, find history
- [ ] Go to line (Ctrl+G), go to symbol in editor (Ctrl+Shift+O), go to definition/declaration/implementation/type definition, peek variants
- [ ] Hover: type info, docs, links, hover delay/sticky
- [ ] IntelliSense: suggestions widget, trigger characters, snippets in suggestions, sort/filter, accept on Enter/commit characters, parameter hints, signature help
- [ ] Quick fix lightbulb + Ctrl+., code actions menu (fix, refactor, source actions)
- [ ] Refactoring: rename symbol F2 with preview, extract function/variable, inline, move
- [ ] Formatting: format document/selection, format on save/type/paste, formatter selection per language
- [ ] Diagnostics: squiggles, problems in gutter/minimap/overview ruler, hover, F8 next problem
- [ ] Inlay hints: parameter names, types, toggle
- [ ] Code lens: references, implementations, run/debug test lenses
- [ ] Semantic highlighting, token colour customisations, TextMate grammars per language
- [ ] Folding: regions, fold all/unfold all, fold by level, folding ranges from language
- [ ] Comments: toggle line/block comment per language
- [ ] Emmet abbreviations expansion in HTML/CSS/JSX
- [ ] Link detection + Ctrl+click open, colour decorators + colour picker in CSS
- [ ] Diff editor: side-by-side/inline toggle, unchanged region folding, gutter actions stage/revert hunk
- [ ] Merge editor: 3-way merge UI, accept current/incoming/both, conflict navigation
- [ ] Notebook editor (.ipynb): cells, run, outputs, kernel picker — framework level
- [ ] Hex editor / binary file handling, large file optimisations warning
- [x] Readonly editors, preview editors (italic tab), pinned editors — readonly landed 2026-12-27 (per-file toggle via tab context menu `tab.toggle-readonly`, `editor.toggle-readonly` command, File menu; Monaco readOnly, lock glyph `data-readonly-tab`, Save/undo/redo disabled, dirty files refuse, persisted locally, pure `packages/client/src/lib/readonly-editor.ts` unit-tested); preview editors landed 2026-12-27 (`editor.previewTabs`); pinned editors landed 2026-12-27 (Dockview PinnedTabs, `editor.pinnedTabSizing` normal/compact, pin glyph in close slot, bulk-close spares pinned, pinning ends preview); - [ ] Editor decorations API surface for extensions (gutter icons, inline text, overview ruler)
- [x] Overview ruler: errors/warnings/find matches/cursor markers right edge — 2026-12-27 `editor.overviewRuler` setting (3 lanes + border, Monaco markers)
- [x] Scroll behaviour: smooth scrolling, scroll beyond last line, mouse wheel zoom (Ctrl+wheel option), fast scroll sensitivity — `editor.smoothScrolling/ScrollBeyondLastLine/ScrollBeyondLastColumn/MouseWheelZoom/FastScrollSensitivity` settings
- [ ] Accessibility: screen reader mode, aria labels, accessible view for hover/terminal/output

## 6. Tabs & editor groups

- [ ] Tab bar: 35px height, rounded pill tabs (28px, 6px radius), active pill editor background, inactive transparent dimmed
- [ ] Tab close X on hover/active, dirty dot replaces X, middle-click close, pin tab (compact pinned area) — pin tab landed 2026-12-27 (context menu + `window.toggle-pin-tab` command, compact sizing setting); middle-click close landed 2026-12-27 (pinned spared, dirty confirm honoured)
- [x] Preview tab italic title, preview replaced on next open, double-click/ edit makes permanent — 2026-12-27 general `editor.previewTabs` setting (theme-managed, VS Code profile enables as data): single preview slot, clean preview replaced on next open, dirty preview never auto-closed, italic tab (`data-preview-tab`), double-click file/tab, edit, or tab context-menu Keep Open makes permanent; pure `packages/client/src/lib/preview-tabs.ts` unit-tested 8/8
- [x] Tab icons from file icon theme, label with path disambiguation for same-name files — next25: general `disambiguatedTabLabel` (`packages/client/src/lib/disambiguated-tab-label.ts`, unit-tested incl. uniqueness invariant): short label format prepends parent dirs until unique among open editor/document/pdf tabs, medium/long pass through; DockviewTab wires open panel ids, file icon by basename
- [x] Tab sizing options: fit/shrink/fixed, wrap tabs option, tab height density option — 2026-12-27 general theme-managed `editor.tabSizing`/`editor.wrapTabs`/`editor.tabHeight` (default/compact/spacious, html data attributes drive CSS, bar = pill + 2x spacing so margins stay uniform; VS Code profile ships fit/off/default as layout data)
- [ ] Editor groups: split right/down/left/up (Ctrl+\), drag tab to split/move between groups, group focus navigation
- [x] Group layout presets (2 columns, 3 columns, grid 2x2, etc.) via View > Editor Layout — 2026-12-27 general: 8 presets (single, two/three columns, two/three rows, grid 2x2, two rows right, two columns bottom) as slot data in `packages/client/src/lib/editor-group-layout.ts`, applied to main-grid groups by `applyEditorGroupLayout` (panels redistributed in tab order, edge/floating untouched), `view.editor-layout-*` commands (palette + rebindable); pure distribution unit-tested
- [x] Tab context menu: close, close others/right/saved, pin, split, copy path, reveal, reopen closed — close/others/right/pin/split/reopen-closed landed 2026-12-27; close-saved (`tab.close-saved`, spares dirty/pinned/non-editor, closed editors join reopen stack), copy path + copy relative path (editor tabs; client paths are workspace-relative, same stored path as Explorer `file.copy-path`, no faked absolute), reveal in Explorer (`tab.reveal-in-explorer`, one-shot expand/scroll even with `explorer.autoReveal` off) landed 2026-12-28 as general customisation (context-menu catalog entries, no profile branches), unit-tested (`savedClosableTabIds`, catalog, menu gating); live/headless client check still pending
- [x] Recently closed editors reopen (Ctrl+Shift+T) — 2026-12-27 general: explicit editor closes (tab X, Close, Close others/right, mod+w) push onto a persisted recently-closed stack (cap 20, preview auto-close excluded); `window.reopen-closed` (mod+shift+t, rebindable) + tab context-menu entry reopen the newest not-already-open path as a permanent tab; pure `packages/client/src/lib/pinned-tabs.ts` unit-tested
- [x] Working files MRU quick open (Ctrl+Tab switcher with preview) — 2026-12-27 general: `window.next-editor`/`window.previous-editor` (mod+tab / mod+shift+tab, rebindable) open an MRU switcher over open panels (activation order mirrored in store `panelMru`, pure `packages/client/src/lib/mru-tabs.ts` unit-tested); hold modifier + tap Tab or arrows to cycle, release/Enter/click activates, Esc cancels; rows show title, path, dirty dot
- [ ] Tab bar actions right: split editor, more actions (ellipsis), layout controls
- [ ] Breadcrumbs row under tabs, editor title actions per file type (preview, run, split)
- [ ] Tabs background/border/active/inactive/hover colours from theme (tab.*, editorGroupHeader.*)
- [ ] No tab pill radius, no gaps between tabs in VS Code profile

## 7. Title bar

- [ ] Custom title bar: window controls, menu bar (Windows/Linux) or native (macOS), centred search/command centre
- [x] Command centre: search box centre title bar showing workspace name, click opens quick open, chat/sparkle action (ref screenshots) — 2026-12-27 general `command-centre` shell element, VS Code profile titlebar
- [ ] Title bar layout controls right: primary sidebar, panel, secondary sidebar, customise layout icons
- [ ] Window title format configurable (window.title variables: activeEditor, rootName, appName, dirty)
- [ ] Menu bar: File/Edit/Selection/View/Go/Run/Terminal/Help with full VS Code menu contents and mnemonics
- [ ] Menu bar visibility options (classic/toggle/hidden/compact), Alt toggles
- [ ] Title bar colours from theme (titleBar.*), inactive window dimming
- [ ] Traffic-light / window control placement per OS variant in profile options
- [ ] Drag region behaviour, double-click maximise

## 8. Status bar

- [ ] Status bar 22px, Dark Modern dark #181818 (not classic blue), #cccccc text
- [x] Left items: remote indicator, branch name + sync ahead/behind, errors/warnings counts, accounts/sync where applicable (slice 6: host-switcher + git-status + problems-status + sync-status as layout data)
- [x] Right items: line/column, indentation (spaces/tabs + size), encoding, EOL, language mode, feedback/bell — 2026-12-27 slice 6 complete: editor status contributions + notifications-status bell element (centre, unread count, do-not-disturb) as layout data
- [x] Item hover background, click actions (branch picker, problems panel, go to line, indentation picker, encoding picker, language picker) — 2026-12-27 general ToolbarStatusItem.menu pickers; branch picker incl. remote tracking checkout, encoding reopen/save via server codec (UTF-8/BOM, UTF-16 LE/BE, Windows-1250/1252, ISO-8859-1/2), language per-file override
- [x] Right-click status bar: toggle each item visibility, persisted — 2026-12-27 Status bar items submenu (bar elements + active panel items, checked = visible) writing general.hiddenStatusItems per profile
- [ ] Extension status bar items with priority ordering, alignment left/right — partial 2026-12-30 (PLAN row 49): extension status bar engine `packages/client/src/lib/vscode-extension-statusbar.ts` (raw `createStatusBarItem` payload normalisation fail-closed by name incl. extension/item id, alignment left/right or 1/2, finite priority, command, hex/theme colour, accessibility label, duplicate key per extension; `$(codicon)`/`$(icon~spin)` text parsing with malformed/unclosed refusal and plain-text projection; layout higher-priority-further-left within left/right groups, deterministic owner/id tie-break, hidden items excluded and named, shared width budget dropping lowest priority first into named overflow; hover/aria/click-command resolution with fallbacks; show/hide/setText/setTooltip/setCommand/dispose mutations with unknown/disposed named refusals and dispose terminal; unit-tested, `settings.extensionsStatusBar`); rendering extension items in the live status bar and dispatching clicks to an extension host remain
- [ ] Status bar colours from theme (statusBar.* incl. debugging/noFolder/offline variants)
- [x] No Dockflow elements (repo selector, omnibar, clipboard) in VS Code profile status bar (slice 6 layout data)

## 9. Panel (bottom)

- [ ] Panel tabs: Problems, Output, Debug Console, Terminal, Ports, plus extension panels — uppercase tab labels, active underline
- [ ] Problems panel: grouped by file, severity icons, counts, filter input, click navigates, quick fix action (panel shipped LSP slice 2; quick-fix action in panel remains)
- [ ] Output panel: channel picker, log levels, word wrap, clear, lock scroll, open log file — partial 2026-12-30 (PLAN row 49): extension output channels engine `packages/client/src/lib/vscode-output-channels.ts` (`createOutputChannel(name, {log})` normalisation fail-closed by name incl. extension id, duplicate channel; append continuing a partial tail line/appendLine/replace/clear/show(preserveFocus)/hide/dispose-terminal with unknown/disposed named refusals; log channels with VS Code `[level]` timestamp formatting, level filtering + setLogLevel, plain-channel level refusal; bounded buffer with named truncation; picker active-first then most-recently-touched; view projection text filter/word wrap/tail/lock-scroll; unit-tested, `settings.extensionsOutputChannels`); rendering channels in the live Output panel, open-log-file and dispatching to an extension host remain
- [ ] Debug Console: REPL input, evaluated output, coloured types — partial: console engine `packages/client/src/lib/debug-console.ts` (per-category line-buffered output, REPL completeness/history/submit refusal by name, evaluated-value kind classification, source links, filter/copy/summary, junk-tolerant restore, unit-tested); panel rendering + adapter evaluate wiring remain
- [ ] Ports panel: forwarded ports list, visibility, open in browser, copy address
- [ ] Panel actions: maximise, close, move panel position, alignment, new terminal etc. per tab
- [ ] Panel colours from theme (panel.*, panelTitle.*), border top
- [ ] Badge counts on panel tabs (problems count)

## 10. Search view

- [x] Search input with case/whole-word/regex toggles, replace input with replace-all (2026-12-27: SearchView Aa/ab|/.* toggles, replace preview + replace-all via files.replaceInFiles, regex $1 captures)
- [x] Files to include / files to exclude inputs, use .gitignore/exclude settings toggle, search in open editors only (2026-12-27: include/exclude glob inputs + use-ignore + follow-symlinks toggles live local+SSH; open-editors-only filter over open editor tabs; defaults from `search.exclude`/`search.useIgnoreFiles`/`search.followSymlinks` settings)
- [x] Results tree grouped by file, match highlighting, line preview, count summary, collapse/expand all (2026-12-27: grouped by file with count badge, highlighted matches, summary + truncated flag, per-file collapse chevron + collapse/expand all)
- [x] Replace preview diff per match, dismiss match/file, replace single (2026-12-27: dry-run preview counts + dismiss match/file; per-match replaced-line diff in results + replace-single via `files.replaceInFiles` `single {path,line}`, CRLF-safe)
- [x] Search history dropdown, clear search results, refresh (2026-12-27: history datalist persisted; clear results + refresh controls in the Search view)
- [x] Search editors: open search results as editor, rerun, context lines option (2026-12-27: dynamic `search:<id>` editor tab from Search view / `search.open-editor` command / `search.action.openNewEditor` alias, editable query/toggles/include/exclude/context-lines 0-10, rerun, spec in layout params + localStorage mirror, server contextLines local rg JSON + SSH rg/grep, `search.searchEditor.defaultNumberOfContextLines` theme-managed setting)
- [x] Ripgrep-backed server search, follow symlinks, max results, unicode handling (2026-12-27: files.search options incl. follow-symlinks/maxResults, local + SSH rg/grep fallback)
- [x] Search colours from theme, match highlight in editor on open (2026-12-27: registered `--search-match-*`/`--search-context-foreground`/`--search-results-info-foreground`/`--editor-find-match-*` theme vars with CSS defaults, VS Code Dark/Light Modern values as colour-layer data, Monaco find/peek/minimap/overview colours read the vars, opening a result selects + decorates matches on the line)

## 11. Source Control (SCM)

- [ ] SCM view: repositories section, changes tree (merge/staged/unstaged/untracked groups), count badge on activity icon
- [ ] Commit message input with validation, commit button + dropdown (commit, commit amend, commit & push/sync)
- [ ] Stage/unstage file/hunk/line, discard changes, open diff, open file
- [ ] Branch indicator + checkout/create branch picker, publish branch, sync pull/push with counts
- [ ] Incoming/outgoing changes sections, graph view (source control graph with commits, branches, tags)
- [ ] Stashes, tags, remotes management via commands/menus
- [ ] Merge conflict handling: open merge editor, accept options
- [ ] Git blame annotations (toggle), timeline integration — 2026-12-27: current-line blame annotation done via `git.blame.editorDecoration.enabled` (exact VS Code key renamed 2026-12-28, EN/CS/SK relative age); timeline remains
- [ ] SCM input colours, decoration colours (gitDecoration.*)
- [ ] Multiple repositories, repository picker, submodules

## 12. Run and Debug

- [ ] Run and Debug view: launch config picker, run/debug buttons, variables, watch, call stack, breakpoints, loaded scripts sections — partial: variables/scopes depth engine `packages/client/src/lib/debug-variables.ts` (full DAP scope/variable normalisation incl. presentationHint + named/indexed counts + memoryReference, expensive-scope collapse, paged variables request plans + duplicate-safe merge, changed-value diff, capability-gated set/copy/watch/memory/data-breakpoint actions, setVariable/setExpression plans, call-stack totalFrames paging + frame presentation, unit-tested); view rendering and adapter transport remain; also: partial 2026-12-30: session engine `packages/client/src/lib/debug-session.ts` (lifecycle state machine with named illegal-transition refusal, threads/call stack/scopes/variables tree with cycle guard, watch add/remove/reorder, loaded-scripts dedupe/sort, compound stopAll, unit-tested); view rendering and debug adapter remain; also: partial: view engine `packages/client/src/lib/debug-view.ts` (section catalogue/order/visibility/collapse/weights + layout allocation, launch-config picker with hidden/presentation-order/recents/selection fallback by name, run-vs-debug start plans incl. create-launch-json, header/badges/empty-states/focus order, junk-tolerant restore, unit-tested); view rendering + adapter start wiring remain
- [ ] Breakpoints: line, conditional, hit count, logpoints, exception breakpoints, function breakpoints, data breakpoints — partial 2026-12-29: breakpoints engine `packages/client/src/lib/debug-breakpoints.ts` (line/conditional/hit-count/logpoint/function/exception/data model, named validation, hit-count parse/eval, logpoint interpolation, fail-closed hit decision, unit-tested); DAP wire engine `packages/client/src/lib/debug-adapter-protocol.ts` (Content-Length framing, incremental decoder, message validation, seq allocation, request/response correlation with timeout/drain, reverse-request recognition, error-format substitution, unit-tested) — adapter process/session wiring and Run and Debug view remain; also: partial 2026-12-29: breakpoints engine `packages/client/src/lib/debug-breakpoints.ts` (line/conditional/hit-count/logpoint/function/exception/data model, named validation, hit-count parse/eval, logpoint interpolation, fail-closed hit decision, unit-tested); debug adapter and Run and Debug view remain
- [ ] Debug toolbar floating: continue, step over/into/out, restart, stop, drag position — partial: toolbar engine `packages/client/src/lib/debug-toolbar.ts` (VS Code action order/icons/keybindings, continue/pause + stop/disconnect slots, state+capability enablement with named disabled reasons, fail-closed DAP request plans incl. terminate-vs-disconnect and restart-vs-relaunch, drag-position clamp/default/normalise, unit-tested); floating rendering + adapter send remain; also: partial 2026-12-30: `debugToolbarActions` in `debug-session.ts` (VS Code order, continue/pause toggle, per-state enablement, `workbench.action.debug.*` command ids, unit-tested); floating toolbar rendering + drag position remain; also: partial: stepping engine `packages/client/src/lib/debug-stepping.ts` (phase/capability-gated continue/pause/step over/into/out/back, reverse continue, restart frame, goto/run-to-cursor and step-into targets with named refusals, DAP request building, target validation/ordering/selection, unit-tested); floating toolbar UI, restart/stop session control and adapter transport remain; also: partial: session/toolbar engine `packages/client/src/lib/debug-session.ts` (fail-closed session state machine, VS Code-ordered continue/pause + step/restart/stop actions with `workbench.action.debug.*` ids and per-status enablement, dragged-position viewport clamping, unit/property-tested); floating toolbar UI, adapter wiring and keybindings remain
- [ ] Inline values in editor while debugging, hover evaluation, debug console REPL — partial: inline-values engine `packages/client/src/lib/debug-inline-values.ts` (auto/on/off gate with adapter support, per-line deduped/capped decorations up to the frame line, unknown/below-frame skip counts, member-chain hover extraction with keyword/string refusal, DAP hover evaluate plan, frame-scoped hover cache, junk-tolerant settings, unit-tested); editor decoration rendering, adapter evaluate wiring and console REPL (queued separately) remain; also: partial 2026-12-30: `inlineValuesForLine` (active-frame scope variables matched as whole words, appearance order) + debug-console REPL model in `debug-session.ts` (frame-scoped evaluation, refusal without paused frame, console entries with cap/monotonic seq, unit-tested); editor rendering, hover and adapter evaluation remain; also: partial: debug-console input engine `packages/client/src/lib/debug-console.ts` (Enter evaluates / continues on unclosed bracket, string, template, block comment or regex / ignores blank, named openers, history navigation with draft stash + cap, unit-tested); inline values, hover evaluation, adapter evaluation and console view remain
- [ ] launch.json schema + IntelliSense, compound configs, preLaunchTask — engine on branch `agent/annie-even-80-82`: `debug-launch.ts` parse/validate (named issues, duplicate names, compound references), compound resolution with preLaunchTask order + stopAll, variable substitution with unresolved refusal, `settings.debugLaunch`; IntelliSense + adapter start remain; preLaunchTask/postDebugTask plan engine `packages/client/src/lib/plan-debug-tasks.ts` (compound-before-member preLaunch order or `ResolvedLaunch.preLaunchTasks` verbatim, per-configuration + compound postDebug, per-phase dedupe, block-launch vs report-only failure policy, unknown/duplicate/empty/command-less/cycle/unresolved-variable named issues failing closed with no steps, dependency-closure validation, run-plan-shaped steps label/type/command/args/dependsOn/dependsOrder, unit-tested); terminal execution wiring + adapter start remain
- [ ] Attach configs, remote debugging framework — partial on branch `agent/annie-even-80-82`: attach configurations validated (processId/port/url target required, named issue otherwise) and resolvable like launch configs; remote debugging framework remains; DAP wire engine `packages/client/src/lib/debug-adapter-protocol.ts` (Content-Length framing, incremental decode, validation, request correlation/cancel, reverse-request refusal, initialize→launch/attach→initialized→configurationDone lifecycle, unit-tested), adapter process/socket plumbing remains; also: partial on branch `agent/annie-even-80-82`: attach configurations validated (processId/port/url target required, named issue otherwise) and resolvable like launch configs; partial 2026-12-30: process-picker engine `packages/client/src/lib/debug-process-picker.ts` (`ps`/`tasklist` parsing with named issues, system/excluded filtering, query ranking, process-tree rows, `${command:pickProcess}` resolution plan, unit-tested); host process enumeration, picker UI and remote debugging framework remain
- [ ] Debug colours from theme (debugToolBar.*, editor stack frame highlight) — partial: debug colours engine `packages/client/src/lib/debug-colors.ts` (full debug colour-key catalogue with css-var contract + named fallback chains, hex parse/normalise, unknown/invalid/transparent-highlight/low-contrast named issues, breakpoint/toolbar/console/token key helpers, stopped-only top/focused stack-frame decoration plan with glyph precedence; unit-tested); theme vars/consumers for keys beyond debugToolBar.background + statusBar.debuggingBackground and editor decoration wiring remain
- [ ] Debug settings behaviour (debug.*) — partial: engine `packages/client/src/lib/debug-settings.ts` (24-key catalogue with VS Code defaults, layered folder>workspace>remote>user resolution with provenance, invalid values named+dropped, start/break/end plans, onTaskErrors decision, allowBreakpointsEverywhere gate, console presentation inheritance, unit-tested); settings-store wiring + performing the plans remain

## 13. Testing

- [x] Testing view: test explorer tree, run/debug/profile per node, continuous run toggle — 2026-12-28 next18: discovery via files.search + `packages/client/src/lib/vscode-testing.ts`, sidebar Testing view, run/debug/profile sent to integrated terminal, continuous re-run on dirty test file (debounced, adjustable runner/args/sort/indent); results read in terminal, no invented statuses; result-ingestion engine `packages/client/src/lib/test-results.ts` (bun/vitest/jest/node-TAP output parse, apply-to-tree with ambiguous/unmatched named and unapplied, summary+exit-code reconciliation, run compare/merge-flaky/rerun-failed, unit-tested) — wiring parsed results into the view remains
- [ ] Test gutter icons (run/debug), inline results, test output panel
- [ ] Test coverage: gutter decorations, coverage in explorer, summary — partial: coverage engine `packages/client/src/lib/test-coverage.ts` (LCOV parse with named issues, multi-run merge, covered/uncovered/partial gutter decorations, uncovered ranges + navigation, file/directory rollups, explorer badge, threshold verdict, unit-tested); running with coverage and rendering remain
- [ ] Test message diffs for assertion failures — partial: engine `packages/client/src/lib/test-assertion-diff.ts` (expected/actual line diff with LCS + hunks + inline word segments + unified render, named validation, assertion-message parsing for Jest/Vitest/JUnit/chai formats with null on unrecognised, unit-tested); Testing view diff-editor wiring remains

## 14. Extensions

- [ ] Extensions view: search marketplace, installed/recommended/disabled sections, categories, sort/filter (@installed, @recommended, @builtin, @updates) — partial 2026-12-30 (PLAN row 49): query/filter engine `packages/client/src/lib/vscode-extensions.ts` (@installed/@recommended/@builtin/@updates/@enabled/@disabled, @category:, @sort:installs/rating/name, free text, unknown filter/sort named issues, catalogue filter+sort, unit-tested, `settings.extensionsRecommendations`); Extensions view UI and marketplace search remain
- [ ] Extension detail page: readme, changelog, dependencies, contribution points, settings link, disable/uninstall, version picker — partial 2026-12-30 (PLAN row 49): detail-page engine `packages/client/src/lib/vscode-extension-detail.ts` (header with normalised id/installed-version label/categories/keywords/links/rating validation, DETAILS/FEATURE CONTRIBUTIONS/CHANGELOG/DEPENDENCIES tab availability, contribution-point summary with unknown/duplicate named, dependency + extension-pack status vs installed set with self/duplicate/malformed named, `@ext:publisher.name` settings link with sorted keys, offered install/uninstall/enable/disable/switch-version actions with named reasons incl. built-in refusal, version picker semver-sorted with current/latest/prerelease and malformed/duplicate named, unit-tested, `settings.extensionsDetail`); detail view UI, marketplace fetch and extension host remain
- [ ] Install/uninstall/enable/disable per workspace, workspace recommendations (.vscode/extensions.json) — partial 2026-12-30 (PLAN row 49): lifecycle engine `packages/client/src/lib/vscode-extension-lifecycle.ts` (effective enablement workspace-override > global > default with Enabled/Disabled (Workspace) labels, install/uninstall/enable/disable/enable-workspace/disable-workspace/clear-override actions with named refusals incl. built-in uninstall, install plan expanding extensionDependencies + extensionPack transitively with cycle/missing named, uninstall plan naming dependents, unit-tested, `settings.extensionsLifecycle`); Extensions view UI, marketplace download/install and extension host remain; also: partial 2026-12-30 (PLAN row 49): extensions.json engine in `vscode-extensions.ts` (publisher.name[@version] id parse/normalise, recommendations + unwantedRecommendations validation with named invalid/duplicate/conflicting/unknown-key issues, unwanted wins, resolution vs installed set: toInstall/satisfied/pinned-version mismatch/unwantedInstalled, extensions.ignoreRecommendations suppression, unit-tested); install/uninstall/enable/disable actions and extension host remain
- [ ] Extension updates: auto-update options, update all, ignore update — partial 2026-12-30 (PLAN row 49): update-plan engine `packages/client/src/lib/vscode-extension-updates.ts` (semver precedence incl. pre-release/build, `extensions.autoUpdate` all/onlyEnabledExtensions/never via canonical resolver, Update All set + badge count, ignore-version state suppressing that release with newer offered again, pre-release channel opt-in, builtin updates-with-product, malformed/duplicate named issues, unit-tested, `settings.extensionsUpdatePlan`); marketplace fetch, download/install and extension host remain
- [ ] Extension host model: activation events, contribution points (commands, views, menus, languages, grammars, themes, snippets, keybindings, debuggers, tasks, formatters, linters) — partial 2026-12-30 (PLAN row 49): host-model engine `packages/client/src/lib/vscode-extension-host.ts` (engines.vscode range check incl. caret/tilde/partial/hyphen/|| with unsupported named, activation-event parsing with unknown/duplicate named, implicit events generated from contributed commands/views/languages/custom editors/notebooks/terminal profiles/auth/walkthroughs/chat/tools, contribution-point inventory with unknown/duplicate named and cross-extension conflicts on exclusive points, extensionKind + entry-point validation with declarative manifests allowed, workspaceContains glob, activate/defer/refuse plan per trigger with eager-first ordering, unit-tested, `settings.extensionsHostPlan`); actually loading/running extension code in a host process remains; also: partial 2026-12-30 (PLAN row 49): extension commands engine `packages/client/src/lib/vscode-extension-commands.ts` (contributes.commands parse with duplicate/bad-id/missing-title/bad-icon/bad-enablement named, register/dispose with duplicate-registration and owner-only dispose refusals, executeCommand plan incl. onCommand activation-first, text-editor no-editor refusal, setContext, non-JSON args refused by path, enablement reported not enforced, getCommands internal filtering, palette projection with category label + themed icon, command: URI round-trip, unit-tested, `settings.extensionsCommands`); running extension handlers in a host remains; also: partial 2026-12-30 (PLAN row 49): extension menus engine `packages/client/src/lib/vscode-extension-menus.ts` (contributes.menus/submenus parse over the known VS Code locations with unknown-location, both/neither command-submenu, undeclared-submenu, submenu-cycle, bad when/group/alt and exact-duplicate items named and dropped; resolve per location+context with navigation→default→named group order, @order, separators, view/item/context inline flag, alt substitution, commandPalette when:false hiding, unit-tested, `settings.extensionsMenus`); rendering contributed menus in the shell remains; also: partial 2026-12-30 (PLAN row 49): extension diagnostics engine `packages/client/src/lib/vscode-extension-diagnostics.ts` (`languages.createDiagnosticCollection` contract: diagnostic normalisation with range/message/severity refusal and source/code+http(s) target/tags/related-information field refusal, collection state with set-replaces/delete/clear/dispose-refuses-publishing operations, Problems model grouped by URI with severity counts and severity/query/URI filter, unit-tested, `settings.extensionsDiagnostics`); publishing from a running extension host and squiggle rendering remain
- [ ] Webview panels framework with theme variables — partial 2026-12-30 (PLAN row 49): webview contract engine `packages/client/src/lib/vscode-extension-webview.ts` (panel-options validation with invalid viewType/title/resource-roots/port-mapping/command-URI allowlist named, `--vscode-*` theme variables from resolved Dockflow vars via VSCODE_COLOR_MAP with missing keys named plus font vars, body class + theme-kind/name attributes, CSP template default-src 'none' with nonce-only scripts and scripts-without-nonce refused, document shell with escaped title, asWebviewUri-style resource resolution confined to localResourceRoots with escapes/schemes refused, host↔webview message validation with command allowlist + size cap, serializer restore planning with duplicate/unregistered named, unit-tested, `settings.extensionsWebviewPlan`); actually hosting an extension webview document in a sandboxed frame remains
- [ ] Extension settings UI integration, extension badges/notifications — partial 2026-12-30 (PLAN row 49): settings contract engine `packages/client/src/lib/vscode-extension-settings.ts` (contributed configuration sections/properties parsed with duplicate/invalid-type/scope/enum/range/pattern/default violations named, value validation incl. enum/range/pattern/length/array items, scope-gated layer writes application/machine/machine-overridable/window/resource/language-overridable, default<user<remote<workspace<folder<language resolution with inspect + modified state and bad layers excluded by name, settings-editor row model with control kinds and @ext:/@modified/text search, activity badge sum with 99+ cap and per-kind tooltip, notification coalescing + severity order + visible cap/overflow + progress/action validation; unit-tested, `settings.extensionsSettingsPlan`); rendering the settings editor rows, badge and toasts in the shell remains
- [ ] Built-in extensions set: language basics, themes, git, debug adapters, markdown, JSON, etc. equivalents — partial 2026-12-30 (PLAN row 49): built-in catalogue engine `packages/client/src/lib/vscode-builtin-extensions.ts` (bundled set as data with upstream ids across language-basics/language-features/themes/git/debug-adapters/markdown/json/notebooks/productivity, catalogue self-audit naming duplicate/foreign-publisher/missing-category/duplicate-language-basics/contribution mismatches, `@builtin` query by text/category/language/state with Built-in badge and no uninstall, persisted disabled-id resolution fail-closed by name incl. non-disableable foundational built-ins, per-language basics vs feature-provider resolution, enable/disable action planning with uninstall and individual update refused by name, category/language coverage audit; unit-tested, `settings.extensionsBuiltinPlan`); shipping/rendering each equivalent in the shell remains
- [ ] Marketplace trust: publisher verification, pre-release versions, rating/downloads display — partial 2026-12-30 (PLAN row 49): marketplace trust engine `packages/client/src/lib/vscode-marketplace-trust.ts` (listing normalisation fail-closed by name incl. publisher/id mismatch, verified-without-domain and domain-verified-not-verified, duplicate/invalid versions, invalid rating/downloads/dates; publisher trust assessment with Verified Publisher badge only on marketplace verification, blocked-publisher refusal, typosquat/confusable lookalike of known publishers forcing confirmation, require-verified policy refusal, no-repository/no-license/low-rating warnings; semver ordering, stable channel never selecting a pre-release, pre-release channel taking the newest of either kind, channel-switch planning with already-on-channel/no-version refusals and named downgrades; rating stars to nearest half, compact rating/download counts, display rows with badges, verified-only/min-rating filtering and downloads/rating/trust/name sorting; unit-tested, `settings.extensionsMarketplaceTrust`); fetching the marketplace and rendering trust in the Extensions view remains
- [ ] Extension host model: activation events, contribution points (commands, views, menus, languages, grammars, themes, snippets, keybindings, debuggers, tasks, formatters, linters) (contributes.viewsContainers pure engine `packages/client/src/lib/vscode-views-containers/`: activitybar/panel/secondarySidebar parse fail-closed with named issues, codicon/path icon rules, reserved built-in ids, cross-extension merge first-wins, empty-container/unknown-view-target audit, focus command id; unit-tested, shell rendering remains)
- [ ] Custom editors contribution (`contributes.customEditors`) — partial: engine `packages/client/src/lib/vscode-extension-custom-editors.ts` (parse/validate with named issues, duplicate viewType first-wins, selector glob matching `*`/`**`/`?`/`{a,b}`, priority vs user-association resolution, Reopen With options, unit-tested), gated by switch `extensions.customEditors` (default on, `extensionCustomEditorsEnabled()`); rendering a custom editor and the reopen picker UI remain

## 15. Settings

- [ ] Settings editor UI: search, modified filter, TOC tree, per-setting controls (checkbox, dropdown, number, text, list, object edit-in-JSON)
- [ ] Settings scopes: user, remote, workspace, folder, language-specific overrides [lang]
- [ ] settings.json editing with schema IntelliSense, validation, hover docs, snippet defaults
- [ ] Default settings view (read-only), modified settings indicator, reset setting
- [ ] Sync settings across devices (Settings Sync: settings, keybindings, snippets, tasks, UI state, extensions, profiles)
- [ ] Workbench settings: colorTheme, iconTheme, productIconTheme, activityBar location, sideBar location, panel location/alignment, statusBar visible, editor tabs options, tree indent, list keyboard navigation, hover delays, font family/size, zoom level, window title, menu bar visibility, command centre
- [ ] Editor settings: full editor.* namespace (font, minimap, cursor, suggest, find, folding, guides, inlay hints, sticky scroll, bracket colourisation, format on save, tab size, insert spaces, detect indentation, word wrap, rulers, render whitespace, unicode highlight, accessibility)
- [ ] Files settings: autoSave modes + delay, exclude, associations, encoding, EOL, trim trailing whitespace, final newline, hot exit, watcher exclude, simple file dialog
- [ ] Explorer settings: compact folders, file nesting, sort order, auto reveal, decorations, confirm delete/drag-drop, open editors visible
- [ ] Search settings: exclude, use ignore files, follow symlinks, max results, smart case, seed from editor
- [ ] Terminal settings: profiles, default profile, font, cursor, scrollback, copy on selection, shell integration, env, tabs (2026-12-27: profiles/default profile/shell integration/font/cursor/scrollback/copy-on-selection done as general keys; env + tabs remain)
- [ ] SCM/git settings: autofetch, confirm sync, enable smart commit, decorations, blame, graph
- [ ] Debug settings, extensions settings, telemetry/privacy settings, update channel
- [ ] Customisation settings VS Code itself offers are all present and functional (see section 19)

## 16. Keybindings

- [x] Keybindings editor: search by command/key, record keys, when-clause editing, conflict detection, copy command id (search by command/id/key/when-clause, record + conflict replace-swap + reset, when-clause edit with live validation, copy-id button; aliases listed with VS Code ids)
- [x] keybindings.json with schema, user overrides over defaults, remove binding (Settings → Keybindings JSON view: VS Code-format document, JSONC comments/trailing commas, schema validation with [index].field errors, `-command` removal, when clauses, unknown/args/duplicate warnings, apply replaces user layer over profile stack, download/import/copy-schema; engine `packages/client/src/lib/keybindings-json/`, unit tests 11/11)
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+,, mod+k mod+s/t; next22: +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; next23 groups mod+2..9 (focus second..eighth/last editor group commands + keymap); next24 editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; next26 editor long-tail: copy/move line up, block comment, insert line above/below, fold/unfold, indent/outdent, trim trailing whitespace, format selection, find/replace, word wrap in keymap yaml+json with editorTextFocus when-clauses on shared mod+enter/mod+f/mod+h, canonical alt+shift/arrow-key spelling so shell dispatch matches, unit-tested; debug/F5 + Ctrl+Shift+D + Ctrl+K M remain) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme)
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+,, mod+k mod+s/t; next22: +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; next23 groups mod+2..9 (focus second..eighth/last editor group commands + keymap); next24 editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; next29 editor long-tail: find next/previous + selection-match f3/shift+f3/mod+f3/mod+shift+f3, refactor mod+shift+r, tab-focus mod+m, inline suggest alt+\\, fold block comments/regions mod+k mod+//8/9, scroll line/page mod+arrows/alt+pageup/pagedown in keymap yaml+json with editorTextFocus when-clauses on shared keys, unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme)
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+,, mod+k mod+s/t; next22: +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; next23 groups mod+2..9 (focus second..eighth/last editor group commands + keymap); next24 editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; next30 folding/cursor long-tail: fold/unfold-all-except mod+k mod+-/=, manual folding ranges mod+k mod+,/., cursor home/end/top/bottom/page/word + delete-word mod+backspace/delete in keymap yaml+json with editorTextFocus when-clauses on shared cursor keys, unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme)
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+,, mod+k mod+s/t; next22: +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; next23 groups mod+2..9 (focus second..eighth/last editor group commands + keymap); next24 editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; next31 cursor-selection long-tail: select-all mod+a, shift+arrows/home/end/pageup/pagedown, mod+shift+home/end/arrowleft/arrowright in keymap yaml+json with editorTextFocus when-clauses on every shared selection key, unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme)
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+,, mod+k mod+s/t; next22: +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; next23 groups mod+2..9 (focus second..eighth/last editor group commands + keymap); next24 editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; next32 anchor/context/bracket/fold/linked-editing/cursor/delete long-tail: mod+k mod+b/k, shift+f10, mod+alt+backspace, mod+k mod+shift+l, mod+shift+f2, arrows, backspace/delete in keymap yaml+json with editorTextFocus when-clauses on every shared key, unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme)
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+,, mod+k mod+s/t; next22: +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; next23 groups mod+2..9 (focus second..eighth/last editor group commands + keymap); next24 editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; next33 undo/redo, column-select page, find-widget toggles/replace/select-all-matches and reference navigation long tail: mod+z, mod+shift+z, mod+alt+shift+pageup/pagedown, alt+c/w/r/l/p, mod+shift+1, mod+alt+enter, alt+enter, f4/shift+f4 in keymap yaml+json with editorTextFocus when-clauses on every shared key, unit-tested; editor-action dispatch runs listed core commands through editor.trigger, since Monaco getAction only covers editor actions) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme)
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+,, mod+k mod+s/t; next22: +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; next23 groups mod+2..9 (focus second..eighth/last editor group commands + keymap); next24 editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; next34 column-select arrows, in-place replace, symbol-highlight and clipboard long tail: mod+alt+shift+arrowup/down/left/right, mod+shift+,/., f7/shift+f7, mod+c/x/v in keymap yaml+json with editorTextFocus when-clauses on every shared key, unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme)
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+,, mod+k mod+s/t; next22: +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; next23 groups mod+2..9 (focus second..eighth/last editor group commands + keymap); next24 editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; next35 fold levels 1-7, peek implementations and inline-suggestion cycling: mod+k mod+1..7, mod+shift+f12, alt+]/alt+[ in keymap yaml+json with editorTextFocus when-clauses on every shared key, unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme)
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+,, mod+k mod+s/t; next22: +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; next23 groups mod+2..9 (focus second..eighth/last editor group commands + keymap); next24 editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; next36 word-part cursor/selection/delete, organize imports, auto fix, suggestion focus, find with selection and peek-widget focus: mod+alt+arrowleft/arrowright (+shift select), mod+alt+delete, alt+shift+o, alt+shift+., mod+alt+space, mod+e, mod+k f2 in keymap yaml+json with editorTextFocus when-clauses on every shared key, unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme)
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+,, mod+k mod+s/t; next22: +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; next23 groups mod+2..9 (focus second..eighth/last editor group commands + keymap); next24 editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; next37 tab/outdent, cancel selection, remove secondary cursors, accept (alternative) selected suggestion, select to line start and editor command palette: tab, shift+tab, escape, shift+escape, enter, shift+enter, mod+shift+a, f1 in keymap yaml+json with editorTextFocus when-clauses on every shared key, unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme)
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+,, mod+k mod+s/t; next22: +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; next23 groups mod+2..9 (focus second..eighth/last editor group commands + keymap); next24 editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; next38 macOS Ctrl editor tail: select to line end mod+shift+e, insert line break mod+o, join lines mod+j, transpose letters mod+t in keymap yaml+json with editorTextFocus when-clauses (the ungated explorer/open-file/panel/symbols commands keep those keys off-editor), unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme)
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+,, mod+k mod+s/t; next22: +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; next23 groups mod+2..9 (focus second..eighth/last editor group commands + keymap); next24 editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; next39 editor quick-access tail: goto line mod+g, quick outline mod+shift+o in keymap yaml+json with editorTextFocus when-clauses (the ungated workbench goto-line/goto-symbol commands keep those keys off-editor), unit-tested; bundled Monaco primary defaults then exhausted against dev + queued next26/27/29-38, shared-key/unbound omissions recorded in the next39 test) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme)
- [x] Chord keybindings support, when-clause context keys (editorTextFocus, sideBarVisible, panelVisible, etc.) (chords incl. mod+k mod+s/t; when-clauses: !/&&/||/==/!=/=~/in over shell context keys sideBarVisible/panelVisible/auxiliaryBarVisible/statusBarVisible/titleBarVisible/zenMode/activePanelId/openPanelIds/editorTextFocus/inputFocus/terminalFocus, disjoint clauses share a key without conflict)
- [ ] Keybinding hints in menus, palette, tooltips, welcome watermark (welcome watermark: rows resolve a profile-bound alias id before the canonical command — VS Code keymap shows mod+shift+p Show All Commands / mod+p Go to File / mod+` Toggle Terminal instead of the shared canonical palette/panel keys, unbound rows drop; engine `packages/client/src/lib/launchpad/resolve-welcome-watermark-hints.ts`, unit-tested; menus/palette/tooltips hints exist via `bindingLabel`, full-surface audit remains)
- [ ] Accessibility: keybinding for every command, no mouse-only actions

## 17. Themes & icons

- [ ] Colour themes: Dark Modern (default), Dark+, Light Modern, Light+, Dark High Contrast, Light High Contrast, plus bundled others — Light Modern headless suite on branch `agent/annie-even-80-82`: `vscode-light-modern-suite.ts` audits resolved vars for 8 Light Modern surfaces (light background, contrast floors, exact editor hex), `settings.lightModernAudit`, plus screenshot pixel-diff engine `diffScreenshots` on branch `agent/annie-even-82-86` (tolerance/threshold parameters, changed bounds, tile worst-region, mismatched/truncated frames refused by name); theme catalogue + reference-frame capture remain — catalogue partial 2026-12-29: `packages/client/src/lib/vscode-theme-catalogue.ts` (six bundled themes as data, catalogue validation, picker groups, colour-key audit vs VSCODE_COLOR_MAP, unit-tested); shipping each theme colour set as a selectable profile remains
- [ ] Theme token colours: TextMate scopes + semantic tokens per theme, exact hex values — TextMate resolution partial: `packages/client/src/lib/vscode-textmate-scopes.ts` (comma/descendant/exclusion selectors, dotted-prefix atom match, TextMate depth/segment ranking, independent foreground/background/fontStyle cascade with empty-fontStyle reset, global-rule floor, named refusals; `settings.tokenStyle` auto-MCP, unit-tested); per-theme exact hex sets + painting Monaco from resolved rules remain
- [ ] Workbench colour keys: full color registry (activityBar, sideBar, editor, tab, panel, statusBar, titleBar, list, tree, input, button, badge, scrollbar, minimap, terminal ANSI, diff, merge, debug, testing, charts, notebook, chat, etc.) — batch 11: symbolIcon family (33 keys, every symbol kind foreground from microsoft/vscode symbolIcons.ts; coloured kinds class/enumerator/event, constructor/function/method, enumeratorMember/field/interface/variable take upstream dark defaults, the rest resolve through Dark Modern `foreground` #CCCCCC, no symbolIcon overrides in the Dark Modern include chain) dedicated vars + consumers, exact Dark Modern/registry values, 183 keys mapped on this branch (batches 7 debugIcon/testing/charts, 8 notebook, 9 chat, 10 inlineChat queued separately, not in dev); remaining families stay open; also: batch 7: debugIcon (15) + testing remainder (iconErrored/iconQueued/iconUnset/iconSkipped/runAction) + charts (foreground/red/blue/yellow/orange/green/purple) dedicated vars + consumers, exact registry values verified against microsoft/vscode source, 177 keys mapped; notebook/chat and remaining families stay open; also: batch 8: notebook family (24 keys incl. notebookStatus*/notebookScrollbarSlider/notebookEditorOverviewRuler) dedicated vars + consumers, exact Dark Modern/registry values verified against microsoft/vscode notebookEditorWidget registerColor defaults, 174 keys mapped on this branch (batch 7 debugIcon/testing/charts queued separately, not in dev); chat and remaining families stay open; also: batch 9: chat family (27 keys incl. agentStatusIndicator.background, sessionStateIndicator, voice/dictation glow; deprecated inputWorkingBorderColor2/3 + voiceSpeakingGlow excluded) dedicated vars + consumers, exact Dark Modern/registry values verified against microsoft/vscode chatColors.ts registerColor defaults resolved against Dark Modern, 177 keys mapped on this branch (batches 7 debugIcon/testing/charts + 8 notebook queued separately, not in dev); inlineChat and remaining families stay open; also: batch 10: inlineChat family (13 keys: inlineChat, inlineChatInput, inlineChatDiff, editorOverviewRuler/editorMinimap inlineChat markers; upstream has no minimap removed marker) dedicated vars + consumers, exact Dark Modern/registry values verified against microsoft/vscode inlineChat.ts registerColor defaults resolved against Dark Modern (transparent() transforms resolved to alpha hex), 163 keys mapped on this branch (batches 7 debugIcon/testing/charts, 8 notebook, 9 chat queued separately, not in dev); remaining families stay open
- [ ] workbench.colorCustomizations overrides per theme, editor.tokenColorCustomizations
- [ ] File icon themes: Seti (default), Minimal, None; folder/file/extension/language associations, light/high-contrast variants — variant tables apply live: resolved colour mode (incl. system/scheduled) selects `light`, `appearance.increaseContrast` selects `highContrast` over it, folder resolution falls through variant→base per key like files (`resolve-icon-theme-variant.ts`, unit-tested); Seti/Minimal/None picker remains
- [ ] Product icon themes: Default codicons, customisable via extensions
- [ ] Theme picker with live preview (Ctrl+K Ctrl+T), icon theme picker, product icon picker — session engine partial: `packages/client/src/lib/vscode-theme-picker.ts` (bundled colour/file-icon/product-icon entries, highlight previews without persisting, commit applies, cancel reverts to theme in effect on open, wrap-around arrows, type-ahead filter, named refusals; `settings.themePicker` auto-MCP, unit-tested); rendering the picker surface + Ctrl+K Ctrl+T binding remain
- [x] Auto-detect colour scheme from OS — Theme = System (single source; duplicate auto-detect toggle removed 2026-12-28, stored value migrates), preferred dark/light themes activate on OS scheme
- [ ] Import VS Code theme JSON into Dockflow profile (existing) + export

## 18. Command palette, quick open & navigation

- [x] Command palette Ctrl+Shift+P: all commands, fuzzy match, recently used first, keybinding hints, categories (Commands group: canonical + alias ids searchable by title/category/id, frecency, binding hints; query-only resting state)
- [ ] Quick open Ctrl+P: files fuzzy, recent editors first, symbols @, line :, commands >, tasks task, help ? (prefix engine `packages/client/src/lib/quick-open/`: parse/format/help-filter + go-to-line target parse with named refusals, `@:` category grouping, `task ` needs its trailing space, unit-tested; palette wiring + recent-editors ordering remain)
- [ ] Quick open Ctrl+P: files fuzzy, recent editors first, symbols @, line :, commands >, tasks task, help ? (recent-editors ordering engine `packages/client/src/lib/palette/order-quick-open-files.ts`: empty query lists recent editors in MRU order then remaining files, active editor omitted; typed query fuzzy-matches path/basename with bounded recency boost, exact matches still win; unit tests 11/11 incl. property; palette wiring remains)
- [ ] Workspace symbol search Ctrl+T, editor symbol Ctrl+Shift+O with kind icons
- [ ] Go back/forward navigation history (Alt+Left/Right), cursor undo/redo
- [ ] Breadcrumbs navigation, outline navigation, call hierarchy, type hierarchy
- [ ] Peek definition/references inline zone widget with list + preview

## 19. Customisation options VS Code itself offers

- [ ] Customize Layout menu: toggle/position activity bar (left/right/top/bottom/hidden), primary sidebar side, secondary sidebar, panel position/alignment, status bar, centred layout
- [ ] View > Appearance: full screen, zen mode, centred layout, menu bar, activity bar, primary/secondary sidebar, panel, status bar, minimap, breadcrumbs, render whitespace, word wrap
- [ ] Editor layout presets and custom group arrangements
- [ ] Drag views between sidebar/panel/secondary sidebar/activity bar (view containers movable)
- [ ] Move panel views to secondary sidebar and back, create new view containers by dragging
- [ ] Profiles: create/switch/export/import profiles bundling settings, keybindings, snippets, tasks, extensions, UI state; profile templates (e.g. Python, Angular, Data Science)
- [ ] Settings profiles per workspace association
- [ ] Window zoom, font sizes (workbench + editor + terminal independently)
- [ ] Custom title bar / native title bar option, traffic light position (macOS)
- [ ] Compact mode options: activity bar compact, tab height compact, tree indent, list row height density
- [ ] workbench.editor.labelFormat, tab close button placement, pinned tab sizing
- [ ] Custom menu visibility: hide activity bar items, status bar items, panel tabs, view sections
- [ ] Terminal tabs position, panel tab order drag
- [ ] Notebook, chat, and secondary sidebar view placement options
- [ ] All of the above reachable in Dockflow VS Code profile and persisted as profile settings, not hard-coded

## 20. Terminal

- [ ] Integrated terminal panel + editor-area terminals, tabs list, split terminals, terminal groups
- [ ] Shell profiles per OS (PowerShell, cmd, Git Bash, bash, zsh, fish), default profile picker (2026-12-27: `terminal.profiles` + `terminal.defaultProfile` + panel-menu launcher for local POSIX shells; per-OS catalogue remains)
- [ ] Shell integration: command decorations, cwd detection, command navigation, sticky scroll commands (2026-12-27: OSC 633 injection bash/zsh/fish + cwd/exit readout; decorations/navigation/sticky remain)
- [ ] Terminal find, links (file:line, URLs), copy on selection, paste protection, bracketed paste
- [ ] ANSI colours from theme (terminal.*), font, cursor styles, scrollback, ligatures
- [ ] Tasks integration: run task in terminal, problem matchers
- [ ] Kill/restart terminal, rename, icon/colour per terminal

## 21. Languages, IntelliSense & tooling

- [ ] Language detection by extension/filename/first line, language mode picker, files.associations
- [ ] TextMate grammars + semantic tokens for bundled languages (TS/JS, JSON, HTML, CSS, Markdown, Python, Rust, Go, Java, C#, C++, YAML, TOML, shell, SQL, etc.)
- [ ] Language server protocol client: completion, hover, definition, references, rename, diagnostics, formatting, code actions, inlay hints, call hierarchy, workspace symbols
- [ ] Snippets: built-in per language, user snippets (global + per language + per project), snippet syntax (tabstops, placeholders, choices, variables, transforms)
- [ ] Emmet, bracket matching per language configuration (comments, brackets, auto-closing, indentation rules)
- [ ] Markdown preview (side-by-side, sync scroll, themes, extensions), JSON schema validation, HTML/CSS language features
- [ ] Tasks: tasks.json, task types (shell/process/npm/typescript), problem matchers, background tasks, run build/test task keybindings — partial: npm/typescript task-type expansion engine `packages/client/src/lib/tasks/task-type-expansion.ts` (npm script/path/packageManager npm-yarn-pnpm arg forwarding, typescript build/watch $tsc/$tsc-watch defaults, shell/process pass-through, extension types refused by name, auto-detect from package.json scripts + tsconfigs, fail-closed named issues, duplicate-label refusal; unit-tested); terminal execution wiring, preLaunchTask consuming the run plan and keybindings remain; also: partial: problem-matcher engine `packages/client/src/lib/tasks/problem-matchers.ts` (built-in $tsc/$tsc-watch/$gcc/$msCompile/$eslint-compact/$jshint/$lessCompile/$sassCompile, custom matcher named validation, multi-line loop patterns, fileLocation resolution, background begins/ends watch cycles replacing prior problems, dedupe/sort/summarize, unit-tested); task types, background task runner and keybindings remain; also: partial: tasks run-plan engine `packages/client/src/lib/tasks/task-run-plan.ts` (compound dependsOn/dependsOrder sequence+parallel staging incl. nested compounds and diamonds, cycle/unknown/duplicate named issues fail-closed, default build/test resolution, presentation/runOptions defaults, hidden/background/folderOpen, picker rows; unit-tested); terminal execution, problem matchers and keybindings remain; also: partial: debug task plan above consumes shell/process/npm/typescript definitions (npm/typescript command synthesis left to the task run-plan layer, composite dependsOn tasks valid); problem matchers, background tasks, terminal execution wiring and run build/test keybindings remain; also: partial 2026-12-30 row48an: problem-matcher engine `packages/client/src/lib/tasks/problem-matcher.ts` (built-ins $tsc/$tsc-watch/$gcc/$msCompile, custom single/multi-line + looping patterns, fileLocation, background begins/ends tracking, named fail-closed validation, unit-tested); live terminal-output feeding into Problems and the remaining task surface remain

## 22. Workspace, window & files

- [ ] Open folder/file/workspace, multi-root .code-workspace files, recent workspaces, trust prompt (workspace trust / restricted mode)
- [ ] Hot exit: unsaved buffers restored, backup of dirty files
- [ ] Auto save modes, save all, revert file, save as, save with encoding/EOL
- [ ] File operations: new, open, rename, move, delete, duplicate, reveal, copy path
- [ ] Remote development framework: SSH/containers/WSL/tunnels concepts mapped to Dockflow host access
- [ ] Window management: new window, duplicate workspace, move editor to new window (auxiliary windows)

## 23. Accounts, sync & profiles

- [ ] Accounts menu, sign-in providers (GitHub/Microsoft equivalents), avatar in activity bar
- [ ] Settings Sync categories toggle, sync status, conflict resolution, sync activity log
- [ ] Profiles editor: create from current/template, switch, rename, delete, export/import (file + gist), workspace profile association

## 24. Chat / AI (Copilot surface)

- [ ] Secondary sidebar chat view, inline chat in editor (Ctrl+I), quick chat, chat participants and slash commands framework
- [ ] Edit mode / agent mode concepts mapped to Dockflow chat + MCP tools
- [ ] Inline completions (ghost text) accept/dismiss/partial accept

## 25. Accessibility & i18n

- [ ] Screen reader support, accessible views, high contrast themes, focus indicators everywhere
- [ ] Keyboard-only operation of all workbench parts, focus order, skip links equivalents
- [ ] Display language packs framework, locale setting, RTL considerations
- [ ] Reduced motion respect, zoom to 200%+ usable

## 26. Exact-match visual test

- [ ] Side-by-side screenshot diff vs reference VS Code at same window size, same workspace fixture, Dark Modern — headless colour half (Light Modern surface luminance/contrast/exact-hex audit over resolved vars) plus pixel-diff engine `diffScreenshots` on branch `agent/annie-even-82-86`; reference VS Code capture at same window size remains
- [ ] Geometry assertions: activity bar 48px, sidebar 300px default, tab bar 35px, status bar 22px, title bar height, tree row 22px, panel header height
- [ ] Colour sampling: activityBar/sideBar/editor/tab/panel/statusBar/titleBar backgrounds and borders equal theme hex within 0 delta
- [ ] Typography: workbench 13px system font, editor 14px mono, sidebar title 11px uppercase letterspaced
- [ ] Icon set: codicon glyphs/shapes for all chrome actions, Seti file icons in explorer/tabs
- [ ] Activity bar variants screenshot-matched: left, right, top (horizontal), bottom, hidden
- [ ] No Dockflow-only chrome visible in VS Code profile (no omnibar pill, no repo selector, no rounded card, no floating dock)
- [ ] Interaction parity spot checks: Ctrl+P, Ctrl+Shift+P, Ctrl+B, Ctrl+J, Ctrl+`, drag sidebar resize, tab drag split, context menus
- [ ] Profile switch away and back restores exact layout; user tweaks preserved on top of profile stack

## 27. Hard rule — customisation only, no special cases

- [ ] Zero profile-conditional rendering branches in shell/panel components (grep-verifiable)
- [ ] Zero VS-Code-only components; activity bar, tabs, status bar, title bar are the shared components themed/placed by settings
- [ ] Every VS Code dimension (48px activity bar, 35px tabs, 22px status bar, 22px tree rows) is a settings value, not a constant in a vscode branch
- [ ] Every VS Code colour is a color.json layer value over the shared --shell-*/theme vars
- [ ] Codicon/Seti icon sets are ui-icons/file-icons layer packs selectable by any profile
- [ ] Activity bar top/bottom/left/right/hidden is a general pinned-placement setting, usable by any profile
- [x] Command centre title bar is a general shell-layout element arrangement, usable by any profile — 2026-12-27
- [ ] Menu bar contents/order are context-menu/menubar layer data, not hard-coded per profile
- [ ] Missing capability discovered by exact-match test lands as general customisation feature + setting, documented in AGENTS.md
- [ ] Switching profile changes only resolved settings; component tree identical across profiles
- [ ] User tweaks layer on top of VS Code profile and survive profile switches (stack resolution)
- [ ] Exporting the VS Code profile folder and re-importing reproduces exact match on a fresh account

## 28. Settings keys (each present, functional, in Settings UI + JSON)

- [x] Setting `workbench.colorTheme` — 2026-12-27 slice 9 as general `appearance.theme` dark/light/system + profile colour layer (theme-managed)
- [x] Setting `workbench.iconTheme` — 2026-12-27 slice 9 as general `appearance.uiIconPack` + `appearance.fileIconPack` (theme-managed icon layers)
- [x] Setting `workbench.productIconTheme` — 2026-12-27 slice 9 long tail 7 as general `workbench.productIconTheme` default/animated/static (theme-managed); animated/static override `appearance.uiIconPack`, default follows it
- [x] Setting `workbench.activityBar.location` — 2026-12-27 slice 9 as general `general.pinnedPlacement` activity-bar/-top/-bottom/hidden + `general.activityBarSide` (theme-managed)
- [x] Setting `workbench.activityBar.compact` — 2026-12-27 slice 9 long tail 6 as general `workbench.activityBarCompact` (theme-managed); vertical + horizontal activity bars shrink to 0.75x themed geometry
- [x] Setting `workbench.sideBar.location` — 2026-12-27 slice 9 as general `appearance.sidebarPosition` left/right (theme-managed; VS Code profile ships left)
- [x] Setting `workbench.panel.defaultLocation` — 2026-12-27 slice 9 as general `general.secondaryPanelLocation` bottom/right/left/top (theme-managed; VS Code profile ships bottom)
- [x] Setting `workbench.panel.alignment` — 2026-12-27 slice 9 long tail 8 as general `workbench.panelAlignment` justify/center/left/right (theme-managed); bottom/top secondary panel insets to 75% aligned, justify is stock full width
- [x] Setting `workbench.statusBar.visible` — 2026-12-27 slice 9 long tail 5 as general `workbench.statusBarVisible` (theme-managed); status bar footer master switch, edit mode still shows it
- [x] Setting `workbench.editor.showTabs` — 2026-12-27 settings batch 2 as general `workbench.editor.showTabs` multiple/single/none (theme-managed; VS Code profile ships multiple); `data-show-tabs` CSS hides inactive tabs or whole tab bars
- [x] Setting `workbench.editor.tabSizing` — 2026-12-27 as general `editor.tabSizing` fit/shrink/fixed (theme-managed; VS Code profile ships fit as layout data)
- [x] Setting `workbench.editor.wrapTabs` — 2026-12-27 as general `editor.wrapTabs` (theme-managed; VS Code profile ships off as layout data)
- [x] Setting `workbench.editor.labelFormat` — 2026-12-27 slice 9 as general `workbench.editorLabelFormat` short/medium/long (theme-managed); Dockview file tabs render it
- [x] Setting `workbench.editor.enablePreview` — 2026-12-27 as general `editor.previewTabs` (theme-managed; VS Code profile enables as layout data)
- [x] Setting `workbench.editor.pinnedTabSizing` — 2026-12-27 as general `editor.pinnedTabSizing` normal/compact (theme-managed; VS Code profile ships normal as layout data)
- [x] Setting `workbench.tree.indent` — 2026-12-27 slice 9 as general `workbench.treeIndent` px (theme-managed; VS Code profile ships 8); Explorer rows indent by it
- [x] Setting `workbench.tree.renderIndentGuides` — 2026-12-27 slice 9 as general `workbench.treeRenderIndentGuides` none/always/onHover (theme-managed; VS Code profile ships always); Explorer paints per-level guides
- [x] Setting `workbench.list.keyboardNavigation` — 2026-12-27 slice 9 long tail 6 as general `workbench.listKeyboardNavigation` simple/highlight/filter (theme-managed); Explorer type-ahead (diacritics-folded), filter writes the search field
- [x] Setting `workbench.fontAliasing` — 2026-12-27 slice 9 as general `workbench.fontAliasing` default/antialiased/none (theme-managed; VS Code profile ships antialiased); applied as shell font smoothing
- [x] Setting `workbench.zoomLevel` — 2026-12-27 slice 9 as general `appearance.uiScale` 80-150% slider + zoom commands (theme-managed)
- [x] Setting `window.title` — 2026-12-27 slice 9 as general `window.title` template with ${activeEditorShort}/${activeEditorMedium}/${activeEditorLong}/${rootName}/${appName} (theme-managed; VS Code profile ships its default template); re-expands on tab switch
- [x] Setting `window.titleBarStyle` — 2026-12-27 settings batch 2 as general `window.titleBarStyle` custom/native (theme-managed; VS Code profile ships custom); native hides Dockflow titlebar chrome, edit mode still shows it
- [x] Setting `window.menuBarVisibility` — 2026-12-27 slice 9 long tail 5 as general `window.menuBarVisibility` classic/compact/toggle/hidden (theme-managed); menubar element renders accordingly, Alt toggles, edit mode shows classic
- [x] Setting `window.commandCenter` — 2026-12-27 slice 9 long tail 5 as general `window.commandCenter` (theme-managed); master switch over the placed command-centre element
- [x] Setting `window.customTitleBarVisibility` — 2026-12-27 slice 9 long tail 6 as general `window.customTitleBarVisibility` auto/never/windowed (theme-managed); windowed hides while fullscreen, edit mode still shows it
- [x] Setting `window.autoDetectColorScheme` — 2026-12-27 slice 9 as general `window.autoDetectColorScheme` (theme-managed); overrides Theme to follow the OS scheme
- [x] Setting `workbench.preferredDarkColorTheme` — 2026-12-27 slice 9 long tail 8 as general `workbench.preferredDarkColorTheme` (profile id, account-level outside profile buckets); Theme System + OS dark activates that profile
- [x] Setting `workbench.preferredLightColorTheme` — 2026-12-27 slice 9 long tail 8 as general `workbench.preferredLightColorTheme` (profile id, account-level outside profile buckets); Theme System + OS light activates that profile
- [x] Setting `editor.fontFamily` — 2026-12-27 slice 9 as general `editor.fontFamily` (empty = theme mono; VS Code profile mono stack in color layer); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.fontSize` — 2026-12-27 slice 9 as general `editor.fontSize` (VS Code profile ships 14 as layout data); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.fontLigatures` — 2026-12-27 slice 9 as general `editor.fontLigatures`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.lineHeight` — 2026-12-27 slice 9 as general `editor.lineHeight` (0 = density/theme automatic); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.tabSize` — 2026-12-27 slice 9 as general `editor.tabSize` (VS Code profile ships 4; status-bar picker writes it); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.insertSpaces` — 2026-12-27 slice 9 as general `editor.insertSpaces` (VS Code profile ships true; status-bar picker writes it); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.detectIndentation` — 2026-12-27 slice 9 as general `editor.detectIndentation` (VS Code profile ships true); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.wordWrap` — 2026-12-27 slice 9 as general `editor.wordWrap` boolean; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.minimap.enabled` — 2026-12-27 slice 9 as general `editor.minimap` (VS Code profile ships true); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.minimap.renderCharacters` — 2026-12-27 slice 9 as general `editor.minimapRenderCharacters` (VS Code profile ships true); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.minimap.maxColumn` — 2026-12-27 slice 9 as general `editor.minimapMaxColumn` (0 = theme variable; VS Code profile ships 120); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.minimap.autohide` — 2026-12-27 slice 9 as general `editor.minimapAutohide` none/mouseover/scroll; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.cursorStyle` — 2026-12-27 slice 9 long tail as general `editor.cursorStyle` line/block/underline/line-thin/block-outline/underline-thin (theme-managed); wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.cursorBlinking` — 2026-12-27 slice 9 long tail as general `editor.cursorBlinking` blink/smooth/phase/expand/solid (theme-managed, VS Code profile ships blink; reduced motion forces solid); wired in `useMonacoOptions`
- [x] Setting `editor.cursorSmoothCaretAnimation` — 2026-12-27 slice 9 as general `editor.cursorSmoothCaretAnimation` on/explicit/off (reduced motion forces off); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.smoothScrolling` — 2026-12-27 slice 9 as general `editor.smoothScrolling` (reduced motion forces off); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.scrollBeyondLastLine` — 2026-12-27 slice 9 as general `editor.scrollBeyondLastLine` (VS Code profile ships true); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.renderWhitespace` — 2026-12-27 slice 9 as general `editor.renderWhitespace` none/boundary/selection/trailing/all; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.renderControlCharacters` — 2026-12-27 slice 9 as general `editor.renderControlCharacters` (VS Code profile ships true); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.unicodeHighlight.ambiguousCharacters` — 2026-12-27 slice 9 as general `editor.unicodeHighlightAmbiguous`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.bracketPairColorization.enabled` — 2026-12-27 slice 9 as general `editor.bracketPairColorization`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.guides.bracketPairs` — 2026-12-27 slice 9 as general `editor.guidesBracketPairs`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.guides.indentation` — 2026-12-27 slice 9 as general `editor.guidesIndentation`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.stickyScroll.enabled` — 2026-12-27 slice 9 as general `editor.stickyScroll`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.inlayHints.enabled` — 2026-12-27 slice 9 as general `editor.inlayHints` on/off/onUnlessPressed/offUnlessPressed; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.codeLens` — 2026-12-27 slice 9 as general `editor.codeLens`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.hover.delay` — 2026-12-27 slice 9 as general `editor.hoverDelay` ms; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.suggest.showSnippets` — 2026-12-27 slice 9 as general `editor.suggestShowSnippets`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.quickSuggestions` — 2026-12-27 slice 9 as general `editor.quickSuggestions` boolean; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.parameterHints.enabled` — 2026-12-27 slice 9 as general `editor.parameterHints`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.formatOnSave` — 2026-12-27 slice 9 as general `editor.formatOnSave`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.formatOnType` — 2026-12-27 slice 9 as general `editor.formatOnType`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.formatOnPaste` — 2026-12-27 slice 9 as general `editor.formatOnPaste`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.folding` — 2026-12-27 slice 9 as general `editor.folding`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.showFoldingControls` — 2026-12-27 slice 9 as general `editor.showFoldingControls` mouseover/always/never; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.links` — 2026-12-27 slice 9 as general `editor.links`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.colorDecorators` — 2026-12-27 slice 9 as general `editor.colorDecorators`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.occurrencesHighlight` — 2026-12-27 slice 9 as general `editor.occurrencesHighlight` off/singleFile/multiFile; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.selectionHighlight` — 2026-12-27 slice 9 as general `editor.selectionHighlight`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.matchBrackets` — 2026-12-27 slice 9 as general `editor.matchBrackets` always/near/never; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.rulers` — 2026-12-27 slice 9 as general `editor.rulers` multiselect columns; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver
- [x] Setting `editor.guides.highlightActiveIndentation` — 2026-12-27 slice 9 as general `editor.guidesHighlightActiveIndentation` always/on/off (theme-managed); wired in `useMonacoOptions`
- [x] Setting `editor.accessibilitySupport` — 2026-12-27 slice 9 as general `editor.accessibilitySupport` auto/on/off (theme-managed); wired in `useMonacoOptions`
- [x] Setting `editor.screenReaderAnnounceInlineSuggestion` — 2026-12-27 slice 9 as general `editor.screenReaderAnnounceInlineSuggestion` (theme-managed); wired in `useMonacoOptions`
- [x] Setting `breadcrumbs.enabled` — 2026-12-27 slice 9 long tail as general `breadcrumbs.enabled` (theme-managed, VS Code profile ships true); Code panel path breadcrumb bar, folder segments open Explorer, EN/CS/SK
- [x] Setting `files.autoSave` — 2026-12-27 slice 9 as general `files.autoSave` off/afterDelay/onFocusChange/onWindowChange (theme-managed); editor panel saves dirty files accordingly
- [x] Setting `files.autoSaveDelay` — 2026-12-27 slice 9 as general `files.autoSaveDelay` ms (theme-managed); after-delay debounce
- [x] Setting `files.exclude` — 2026-12-27 slice 9 long tail as general `files.exclude` comma-separated globs (theme-managed, VS Code profile ships **/.git,**/.DS_Store,**/node_modules); Explorer tree filter, pure `match-files-exclude` unit-tested
- [x] Setting `files.associations` — 2026-12-27 slice 9 long tail 2 as general `files.associations` comma-separated pattern=language pairs (theme-managed); Code panel language resolution, per-file status-bar override wins, pure engines unit-tested
- [x] Setting `files.encoding` — 2026-12-27 slice 9 long tail 3 as general `files.encoding` (theme-managed, codec set utf8/utf8bom/utf16le/be/windows1250/1252/iso88591/2); non-UTF-8 default reads/writes with it until the encoding picker overrides
- [x] Setting `files.eol` — 2026-12-27 slice 9 as general `files.eol` auto/lf/crlf (theme-managed); applied on every editor save, auto keeps existing endings
- [x] Setting `files.trimTrailingWhitespace` — 2026-12-27 slice 9 as general `files.trimTrailingWhitespace` (theme-managed); applied on every editor save
- [x] Setting `files.insertFinalNewline` — 2026-12-27 slice 9 as general `files.insertFinalNewline` (theme-managed); applied on every editor save
- [x] Setting `files.hotExit` — 2026-12-27 slice 9 long tail 3 as general `files.hotExit` off/onExit/onExitAndWindowClose (theme-managed, VS Code profile ships onExit); dirty drafts persist per path (1 MB cap) and restore on reopen/reload, cleared on save
- [x] Setting `explorer.compactFolders` — 2026-12-27 slice 9 long tail as general `explorer.compactFolders` (theme-managed, VS Code profile ships true); single-child folder chains render as one a/b/c row, pure `compact-folder-chain` unit-tested
- [x] Setting `explorer.fileNesting.enabled` — 2026-12-27 slice 9 long tail 2 as general `explorer.fileNesting.enabled` (theme-managed, VS Code profile ships true); Explorer parent file rows with collapsible nested children, auto-reveal expands
- [x] Setting `explorer.fileNesting.patterns` — 2026-12-27 slice 9 long tail 2 as general `explorer.fileNesting.patterns` semicolon-separated parent = child globs with ${capture} (theme-managed, VS Code default table); nesting chains a.ts > a.js > a.js.map, pure engine unit-tested
- [x] Setting `files.watcherExclude` — 2026-12-27 settings batch 4 (§31.5/§31.10): comma-glob text setting (theme-managed; VS Code profile ships VS Code's default list); live-watch client drops matching change paths before invalidating Explorer/Source Control
- [x] Setting `explorer.sortOrder` — 2026-12-27 slice 9 as general `explorer.sortOrder` default/filesFirst/type/modified/foldersNestsFiles (theme-managed); Explorer sorts client-side, numeric name order
- [x] Setting `explorer.autoReveal` — 2026-12-27 slice 9 as general `explorer.autoReveal` (theme-managed); Explorer expands ancestors and scrolls to the active file
- [x] Setting `explorer.decorations.colors` — 2026-12-27 slice 9 as general `explorer.decorationsColors` (theme-managed); Explorer names coloured by git status
- [x] Setting `explorer.decorations.badges` — 2026-12-27 slice 9 as general `explorer.decorationsBadges` (theme-managed); Explorer shows git status letters incl. folder roll-up
- [x] Setting `explorer.confirmDelete` — 2026-12-27 slice 9 as general `explorer.confirmDelete` (theme-managed), ANDed with the general destructive confirmation
- [x] Setting `explorer.confirmDragAndDrop` — 2026-12-27 slice 9 long tail as general `explorer.confirmDragAndDrop` (theme-managed); Explorer drag-and-drop move (rows draggable, folder/root drop targets, self/subtree refused) asks first when on
- [x] Setting `explorer.openEditors.visible` — 2026-12-27 slice 9 as general `explorer.openEditorsVisible` (0 = all; theme-managed; VS Code profile ships 9); caps the Open Editors section
- [x] Setting `search.exclude` (2026-12-27: general theme-managed setting, Settings UI + JSON, consumed by Search view defaults/smart-case/seed; VS Code profile ships differing values as layout data where applicable)
- [x] Setting `search.useIgnoreFiles` (2026-12-27: general theme-managed setting, Settings UI + JSON, consumed by Search view defaults/smart-case/seed; VS Code profile ships differing values as layout data where applicable)
- [x] Setting `search.followSymlinks` (2026-12-27: general theme-managed setting, Settings UI + JSON, consumed by Search view defaults/smart-case/seed; VS Code profile ships differing values as layout data where applicable)
- [x] Setting `search.maxResults` — 2026-12-27 slice 9 as general `search.maxResults` (theme-managed; VS Code profile ships 20000); workspace search results capped
- [x] Setting `search.smartCase` (2026-12-27: general theme-managed setting, Settings UI + JSON, consumed by Search view defaults/smart-case/seed; VS Code profile ships differing values as layout data where applicable)
- [x] Setting `search.seedOnFocus` (2026-12-27: general theme-managed setting, Settings UI + JSON, consumed by Search view defaults/smart-case/seed; VS Code profile ships differing values as layout data where applicable)
- [x] Setting `terminal.integrated.defaultProfile.linux` — 2026-12-27 slice 9 long tail 4 as general `terminal.defaultProfile` (theme-managed); named profile wins over `terminal.shell`, unknown names fall through
- [x] Setting `terminal.integrated.profiles.linux` — 2026-12-27 slice 9 long tail 4 as general `terminal.profiles` text form `name=path [args...]` (theme-managed); panel-menu launcher per profile, argv-only spawn with validated args, local terminals
- [x] Setting `terminal.integrated.fontFamily` — 2026-12-27 slice 9 as general `terminal.fontFamily` (empty = theme mono; theme-managed); applied live to xterm
- [x] Setting `terminal.integrated.fontSize` — 2026-12-27 slice 9 as general `terminal.fontSize` (theme-managed; VS Code profile ships 14); applied live to xterm
- [x] Setting `terminal.integrated.cursorStyle` — 2026-12-27 slice 9 as general `terminal.cursorStyle` block/bar/underline; applied live to xterm
- [x] Setting `terminal.integrated.scrollback` — 2026-12-27 slice 9 as general `terminal.scrollback` (capped 100-50000); applied live to xterm
- [x] Setting `terminal.integrated.copyOnSelection` — 2026-12-27 slice 9 as general `terminal.copyOnSelection` (theme-managed); selection copies via the clipboard system
- [x] Setting `terminal.integrated.shellIntegration.enabled` — 2026-12-27 slice 9 long tail 4 as general `terminal.shellIntegration` (theme-managed, VS Code profile ships true); server prompt-hook injection for local bash/zsh/fish (OSC 633), client OSC 633/7 parsing with cwd + last-exit readout
- [x] Setting `terminal.integrated.tabs.enabled` — already implemented (settings batch 3); duplicate row ticked next21
- [x] Setting `git.autofetch` — 2026-12-27 slice 9 long tail 2 as general `git.autofetch` + `git.autofetchPeriod` minutes (theme-managed, VS Code profile ships true/180); Source Control silent fetch on mount + period, manual fetch keeps its toast
- [x] Setting `git.confirmSync` — 2026-12-27 slice 9 as general `git.confirmSync` (theme-managed); Source Control Sync (pull then push) asks first
- [x] Setting `git.enableSmartCommit` — 2026-12-27 slice 9 as general `git.enableSmartCommit` (theme-managed; VS Code profile ships true); commit with nothing staged stages all first
- [x] Setting `git.decorations.enabled` — 2026-12-27 slice 9 long tail as general `git.decorationsEnabled` (theme-managed); master switch ANDed with explorer decoration badges/colours in Explorer
- [x] Setting `git.blame.editorDecoration.enabled` — 2026-12-27 slice 9 long tail 3, renamed to exact key 2026-12-28 (theme-managed, stock default off); current-line author/age/summary annotation from host-gated `git.blame` (local + SSH, auto-MCP), age + uncommitted label EN/CS/SK
- [x] Setting `git.openRepositoryInParentFolders` (never/always/prompt, stock never; no parent-folder repo discovery surface yet) — settings batch 5: general theme-managed key in settings.yaml + defaults + VS Code profile layout value, resolver junk-to-stock, resolved value published as html data-* contract for the surface that does not exist yet; batch5 test reads settings.yaml (settings.json deleted)
- [x] Setting `debug.toolBarLocation` (floating/docked/commandCenter/hidden, stock floating; no debug session surface yet) — settings batch 5: general theme-managed key in settings.yaml + defaults + VS Code profile layout value, resolver junk-to-stock, resolved value published as html data-* contract for the surface that does not exist yet; batch5 test reads settings.yaml (settings.json deleted)
- [x] Setting `debug.openDebug` (never/openOnDebugBreak/openOnFirstSessionStart/openOnSessionStart, stock openOnDebugBreak; no debug session surface yet) — settings batch 5: general theme-managed key in settings.yaml + defaults + VS Code profile layout value, resolver junk-to-stock, resolved value published as html data-* contract for the surface that does not exist yet; batch5 test reads settings.yaml (settings.json deleted)
- [x] Setting `git.openRepositoryInParentFolders` — next21 settings batch 5 (§31.10)
- [x] Setting `debug.toolBarLocation` — next21 settings batch 5
- [x] Setting `debug.openDebug` — next21 settings batch 5
- [x] Setting `extensions.autoUpdate` — 2026-12-27 settings batch 4: true/false/onlyEnabledExtensions (theme-managed; VS Code profile ships true), resolved + published as `data-extensions-auto-update`; no extension host yet, so nothing updates from it
- [x] Setting `extensions.ignoreRecommendations` — 2026-12-27 settings batch 4: boolean (theme-managed; VS Code profile ships false), published as `data-extensions-ignore-recommendations`; no recommendations surface yet
- [x] Setting `telemetry.telemetryLevel` — 2026-12-27 settings batch 4: off/error/crash/all (theme-managed; stock off, VS Code profile ships all), `telemetryAllows` predicate + `data-telemetry-level`; Dockflow sends no telemetry at any level yet
- [x] Setting `update.channel` — 2026-12-27 settings batch 4: none/stable/insider (theme-managed; VS Code profile ships stable), published as `data-update-channel`; no self-updater yet
- [x] Setting `workbench.startupEditor` — 2026-12-27 slice 9 as general `general.startPanel` (panel opened on launch, none = empty workspace)
- [x] Setting `workbench.welcomePage.walkthroughs.openOnInstall` — 2026-12-27 settings batch 4: boolean (theme-managed; VS Code profile ships true); gates first-run welcome extras (profile picker + setup checklist) on the empty workspace
- [x] Setting `security.workspace.trust.enabled` — next21 settings batch 5; no trust prompt yet, resolved data contract
- [x] Setting `remote.autoForwardPorts` — next21 settings batch 5; no forwarding yet, resolved data contract
- [x] Setting `chat.commandCenter.enabled` — 2026-12-27 slice 9 long tail 6 as general `chat.commandCenterEnabled` (theme-managed); governs the chat sparkle beside the command centre
- [x] Setting `inlineChat.enabled` — next21 settings batch 5; no inline chat yet, resolved data contract
- [x] Setting `editor.inlineSuggest.enabled` — 2026-12-27 slice 9 as general `editor.inlineSuggestEnabled` (theme-managed); wired in `useMonacoOptions`
- [x] Setting `workbench.secondarySideBar.defaultVisibility` — 2026-12-27 slice 9 long tail 6 as general `workbench.secondarySideBarDefaultVisibility` hidden/visible (theme-managed); restored layout wins on load, changing it shows/hides now
- [x] Setting `workbench.editor.editorActionsLocation` — 2026-12-27 slice 9 long tail 7 as general `workbench.editorActionsLocation` default/titleBar/hidden (theme-managed); titleBar suppresses the per-panel toolbar fallback, hidden also hides the global toolbar actions
- [x] Setting `workbench.view.alwaysShowHeaderActions` — 2026-12-27 slice 9 long tail 6 as general `workbench.viewAlwaysShowHeaderActions` (theme-managed); hover-revealed view action clusters stay visible
- [x] Setting `explorer.fileNesting.expand` — 2026-12-27 general theme-managed key, functional in Explorer
- [x] Setting `explorer.incrementalNaming` — 2026-12-27 slice 9 long tail 5 as general `explorer.incrementalNaming` simple/smart/disabled (theme-managed, VS Code profile ships simple); create-dialog prefill mode
- [x] Setting `files.simpleDialog.enable` — next21 settings batch 5; no simple dialog yet, resolved data contract
- [x] Setting `workbench.tree.expandMode` — 2026-12-27 slice 9 long tail 5 as general `workbench.treeExpandMode` singleClick/doubleClick (theme-managed); Explorer folders, twistie always single-click
- [x] Setting `workbench.list.horizontalScrolling` — 2026-12-27 slice 9 long tail 5 as general `workbench.listHorizontalScrolling` (theme-managed); Explorer list scrolls horizontally, names untruncated
- [x] Setting `editor.mouseWheelZoom` — 2026-12-27 slice 9 as general `editor.mouseWheelZoom` (theme-managed); wired in `useMonacoOptions`
- [x] Setting `editor.fastScrollSensitivity` — 2026-12-27 slice 9 as general `editor.fastScrollSensitivity` (theme-managed); wired in `useMonacoOptions`
- [x] Setting `editor.multiCursorModifier` — 2026-12-27 slice 9 as general `editor.multiCursorModifier` alt/ctrlCmd (theme-managed); wired in `useMonacoOptions`
- [x] Setting `editor.find.seedSearchStringFromSelection` — 2026-12-27 slice 9 as general `editor.findSeedSearchStringFromSelection` (theme-managed); wired in `useMonacoOptions`
- [x] Setting `editor.find.autoFindInSelection` — 2026-12-27 slice 9 as general `editor.findAutoFindInSelection` (theme-managed; VS Code profile ships never); wired in `useMonacoOptions`

## 29. Theme colour keys (each resolved from color layer, exact Dark Modern hex)

2026-12-27 batch (§31.2): 107 keys mapped in
`packages/client/src/lib/vscode-color-map.ts`; 73 flipped below where the profile sets
the exact Dark Modern hex. Mapped-but-shared-var keys (list selection/
focus/highlight, input background/placeholder, button hover, scrollbar
hover/active, menu/quick-input selection, breadcrumb fg, git
decorations, selection.background, errorForeground, notification
header) resolve through shared status/surface vars and stay open
until they get dedicated vars with exact values; 42 keys have no var
yet (minimap, peek, debug, testing, merge, gutter, bracket match…).

- [x] Colour key `activityBar.background` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `activityBar.foreground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `activityBar.inactiveForeground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `activityBar.border` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `activityBar.activeBorder` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `activityBar.activeBackground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `activityBarBadge.background` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `activityBarBadge.foreground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `sideBar.background` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `sideBar.foreground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `sideBar.border` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `sideBarTitle.foreground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `sideBarSectionHeader.background` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `sideBarSectionHeader.foreground` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `sideBarSectionHeader.border` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `editor.background` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `editor.foreground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `editorLineNumber.foreground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `editorLineNumber.activeForeground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `editorCursor.foreground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `editor.selectionBackground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `editor.inactiveSelectionBackground` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `editor.wordHighlightBackground` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `editor.findMatchBackground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `editor.findMatchHighlightBackground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `editor.lineHighlightBackground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `editorWhitespace.foreground` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `editorIndentGuide.background1` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `editorIndentGuide.activeBackground1` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `editorBracketMatch.background` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `editorBracketMatch.border` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `editorBracketHighlight.foreground1` — colour batch 15: dedicated general var + Monaco consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `editorBracketHighlight.foreground2` — colour batch 15: dedicated general var + Monaco consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `editorBracketHighlight.foreground3` — colour batch 15: dedicated general var + Monaco consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `editorBracketHighlight.foreground4` — colour batch 15: dedicated general var + Monaco consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `editorBracketHighlight.foreground5` — colour batch 15: dedicated general var + Monaco consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `editorBracketHighlight.foreground6` — colour batch 15: dedicated general var + Monaco consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `editorBracketHighlight.unexpectedBracket.foreground` — colour batch 15: dedicated general var + Monaco consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `editorError.foreground` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `editorWarning.foreground` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `editorInfo.foreground` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `editorGutter.background` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `editorGutter.modifiedBackground` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `editorGutter.addedBackground` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `editorGutter.deletedBackground` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `tab.activeBackground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `tab.inactiveBackground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `tab.activeForeground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `tab.inactiveForeground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `tab.border` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `tab.hoverBackground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `tab.activeBorderTop` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `editorGroupHeader.tabsBackground` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `editorGroupHeader.tabsBorder` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `editorGroup.border` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `panel.background` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `panel.border` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `panelTitle.activeForeground` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `panelTitle.inactiveForeground` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `panelTitle.activeBorder` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `statusBar.background` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `statusBar.foreground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `statusBar.border` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `statusBar.debuggingBackground` — next21 colour batch 6: dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `statusBar.noFolderBackground` — next21 colour batch 6: dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `statusBarItem.hoverBackground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `titleBar.activeBackground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `titleBar.activeForeground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `titleBar.inactiveBackground` — 2026-12-27 next18 batch 5: dedicated general theme var + inactive-window title bar consumer, exact Dark Modern value
- [x] Colour key `titleBar.border` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `list.activeSelectionBackground` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `list.activeSelectionForeground` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `list.inactiveSelectionBackground` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `list.hoverBackground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `list.focusBackground` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `list.highlightForeground` — 2026-12-27 next16 batch 3: dedicated general theme var + consumer, exact Dark Modern value
- [x] Colour key `tree.indentGuidesStroke` — 2026-12-27 next16 batch 3: dedicated general theme var + consumer, exact Dark Modern value
- [x] Colour key `input.background` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `input.foreground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `input.border` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `input.placeholderForeground` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `inputOption.activeBackground` — 2026-12-27 next18 batch 5: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `button.background` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `button.foreground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `button.hoverBackground` — 2026-12-27 next16 batch 3: dedicated general theme var + consumer, exact Dark Modern value
- [x] Colour key `badge.background` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `badge.foreground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `scrollbarSlider.background` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `scrollbarSlider.hoverBackground` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `scrollbarSlider.activeBackground` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `minimap.background` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `minimapSlider.background` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `terminal.background` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `terminal.foreground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `terminalCursor.foreground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `terminal.ansiBlack` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `terminal.ansiRed` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `terminal.ansiGreen` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `terminal.ansiYellow` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `terminal.ansiBlue` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `terminal.ansiMagenta` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `terminal.ansiCyan` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `terminal.ansiWhite` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `diffEditor.insertedTextBackground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `diffEditor.removedTextBackground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `merge.currentHeaderBackground` — 2026-12-27 next18 batch 5: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `merge.incomingHeaderBackground` — 2026-12-27 next18 batch 5: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `notifications.background` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `notifications.foreground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `notificationCenterHeader.background` — 2026-12-27 next16 batch 3: dedicated general theme var + consumer, exact Dark Modern value
- [x] Colour key `quickInput.background` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `quickInput.foreground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `quickInputList.focusBackground` — 2026-12-27 next16 batch 3: dedicated general theme var + consumer, exact Dark Modern value
- [x] Colour key `menu.background` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `menu.foreground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `menu.selectionBackground` — 2026-12-27 next16 batch 3: dedicated general theme var + consumer, exact Dark Modern value
- [x] Colour key `menu.separatorBackground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `gitDecoration.modifiedResourceForeground` — 2026-12-27 next16 batch 3: dedicated general theme var + consumer, exact Dark Modern value
- [x] Colour key `gitDecoration.deletedResourceForeground` — 2026-12-27 next16 batch 3: dedicated general theme var + consumer, exact Dark Modern value
- [x] Colour key `gitDecoration.untrackedResourceForeground` — 2026-12-27 next16 batch 3: dedicated general theme var + consumer, exact Dark Modern value
- [x] Colour key `gitDecoration.ignoredResourceForeground` — 2026-12-27 next16 batch 3: dedicated general theme var + consumer, exact Dark Modern value
- [x] Colour key `gitDecoration.conflictingResourceForeground` — 2026-12-27 next16 batch 3: dedicated general theme var + consumer, exact Dark Modern value
- [x] Colour key `gitDecoration.addedResourceForeground` — 2026-12-27 next16 batch 3: dedicated general theme var + consumer, exact Dark Modern value
- [x] Colour key `breadcrumb.background` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `breadcrumb.foreground` — 2026-12-27 next16 batch 3: dedicated general theme var + consumer, exact Dark Modern value
- [x] Colour key `breadcrumb.focusForeground` — 2026-12-27 next16 batch 3: dedicated general theme var + consumer, exact Dark Modern value
- [x] Colour key `editorWidget.background` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `editorWidget.border` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `editorHoverWidget.background` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `editorSuggestWidget.background` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `editorSuggestWidget.selectedBackground` — 2026-12-27 next17 batch 4: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `peekView.border` — 2026-12-27 next18 batch 5: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `peekViewEditor.background` — 2026-12-27 next18 batch 5: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `peekViewResult.background` — 2026-12-27 next18 batch 5: dedicated general theme var + Monaco consumer, exact Dark Modern value
- [x] Colour key `debugToolBar.background` — next21 colour batch 6: dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `testing.iconPassed` — next21 colour batch 6: dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `testing.iconFailed` — next21 colour batch 6: dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chart.line` — next21 colour batch 6: dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `focusBorder` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `contrastBorder` — next21 colour batch 6: dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `selection.background` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `textLink.foreground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `errorForeground` — 2026-12-27 colour keys batch 2: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested
- [x] Colour key `descriptionForeground` — 2026-12-27 mapped in `packages/client/src/lib/vscode-color-map.ts`, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested
- [x] Colour key `debugIcon.breakpointForeground` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `debugIcon.breakpointDisabledForeground` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `debugIcon.breakpointUnverifiedForeground` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `debugIcon.breakpointCurrentStackframeForeground` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `debugIcon.breakpointStackframeForeground` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `debugIcon.startForeground` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `debugIcon.pauseForeground` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `debugIcon.stopForeground` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `debugIcon.disconnectForeground` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `debugIcon.restartForeground` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `debugIcon.stepOverForeground` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `debugIcon.stepIntoForeground` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `debugIcon.stepOutForeground` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `debugIcon.continueForeground` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `debugIcon.stepBackForeground` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `testing.iconErrored` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `testing.iconQueued` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `testing.iconUnset` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `testing.iconSkipped` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `testing.runAction` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `charts.foreground` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `charts.red` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `charts.blue` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `charts.yellow` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `charts.orange` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `charts.green` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `charts.purple` — colour keys batch 7: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested

- [x] Colour key `notebook.cellBorderColor` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebook.focusedEditorBorder` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebookStatusSuccessIcon.foreground` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebookEditorOverviewRuler.runningCellForeground` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebookStatusErrorIcon.foreground` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebookStatusRunningIcon.foreground` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebook.outputContainerBorderColor` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebook.outputContainerBackgroundColor` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebook.cellToolbarSeparator` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebook.focusedCellBackground` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebook.selectedCellBackground` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebook.cellHoverBackground` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebook.selectedCellBorder` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebook.inactiveSelectedCellBorder` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebook.focusedCellBorder` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebook.inactiveFocusedCellBorder` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebook.cellStatusBarItemHoverBackground` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebook.cellInsertionIndicator` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebookScrollbarSlider.background` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebookScrollbarSlider.hoverBackground` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebookScrollbarSlider.activeBackground` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebook.symbolHighlightBackground` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebook.cellEditorBackground` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `notebook.editorBackground` — colour keys batch 8: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested

- [x] Colour key `agentStatusIndicator.background` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.requestBorder` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.requestBackground` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.statusBackground` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.sessionStateIndicator.inProgressBorder` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.sessionStateIndicator.unvisitedBorder` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.sessionStateIndicator.needsInputBorder` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.slashCommandBackground` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.slashCommandForeground` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.avatarBackground` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.avatarForeground` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.editedFileForeground` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.requestCodeBorder` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.requestBubbleBackground` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.requestBubbleHoverBackground` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.checkpointSeparator` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.linesAddedForeground` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.linesRemovedForeground` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.findMatchHighlightBackground` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.findMatchBackground` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.thinkingShimmer` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.workingProgressStableIconForeground` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.workingProgressInsidersIconForeground` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.inputWorkingBorderColor1` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.voiceGlowBaseColor` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.voiceListeningGlow` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `chat.dictationActiveMicGlow` — colour keys batch 9: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested


- [x] Colour key `inlineChat.foreground` — colour keys batch 10: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `inlineChat.background` — colour keys batch 10: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `inlineChat.border` — colour keys batch 10: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `inlineChat.shadow` — colour keys batch 10: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `inlineChatInput.border` — colour keys batch 10: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `inlineChatInput.focusBorder` — colour keys batch 10: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `inlineChatInput.placeholderForeground` — colour keys batch 10: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `inlineChatInput.background` — colour keys batch 10: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `inlineChatDiff.inserted` — colour keys batch 10: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `editorOverviewRuler.inlineChatInserted` — colour keys batch 10: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `editorMinimap.inlineChatInserted` — colour keys batch 10: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `inlineChatDiff.removed` — colour keys batch 10: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `editorOverviewRuler.inlineChatRemoved` — colour keys batch 10: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested

- [x] Colour key `symbolIcon.arrayForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.booleanForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.classForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.colorForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.constantForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.constructorForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.enumeratorForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.enumeratorMemberForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.eventForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.fieldForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.fileForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.folderForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.functionForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.interfaceForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.keyForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.keywordForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.methodForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.moduleForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.namespaceForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.nullForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.numberForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.objectForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.operatorForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.packageForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.propertyForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.referenceForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.snippetForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.stringForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.structForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.textForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.typeParameterForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.unitForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `symbolIcon.variableForeground` — colour keys batch 11: dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.headerForeground` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.settingsHeaderHoverForeground` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.modifiedItemIndicator` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.headerBorder` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.sashBorder` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.dropdownBackground` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.dropdownForeground` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.dropdownBorder` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.dropdownListBorder` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.checkboxBackground` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.checkboxForeground` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.checkboxBorder` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.textInputBackground` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.textInputForeground` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.textInputBorder` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.numberInputBackground` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.numberInputForeground` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.numberInputBorder` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.focusedRowBackground` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.rowHoverBackground` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `settings.focusedRowBorder` — colour keys batch 12: dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `peekViewTitle.background` — colour keys batch 13: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `peekViewTitleLabel.foreground` — colour keys batch 13: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `peekViewTitleDescription.foreground` — colour keys batch 13: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `peekViewResult.fileForeground` — colour keys batch 13: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `peekViewResult.lineForeground` — colour keys batch 13: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `peekViewResult.selectionBackground` — colour keys batch 13: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `peekViewResult.selectionForeground` — colour keys batch 13: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `peekViewResult.matchHighlightBackground` — colour keys batch 13: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `peekViewEditorGutter.background` — colour keys batch 13: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `peekViewEditorStickyScroll.background` — colour keys batch 13: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `peekViewEditorStickyScrollGutter.background` — colour keys batch 13: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `peekViewEditor.matchHighlightBackground` — colour keys batch 13: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `peekViewEditor.matchHighlightBorder` — colour keys batch 13: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `diffEditor.insertedLineBackground` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `diffEditor.removedLineBackground` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `diffEditor.insertedTextBorder` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `diffEditor.removedTextBorder` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `diffEditorGutter.insertedLineBackground` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `diffEditorGutter.removedLineBackground` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `diffEditorOverview.insertedForeground` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `diffEditorOverview.removedForeground` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `diffEditor.border` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `diffEditor.diagonalFill` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `diffEditor.unchangedRegionBackground` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `diffEditor.unchangedRegionForeground` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `diffEditor.unchangedCodeBackground` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `diffEditor.unchangedRegionShadow` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `diffEditor.move.border` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `diffEditor.moveActive.border` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `multiDiffEditor.headerBackground` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `multiDiffEditor.background` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `multiDiffEditor.border` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `merge.currentContentBackground` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `merge.incomingContentBackground` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `merge.commonHeaderBackground` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `merge.commonContentBackground` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `merge.border` — colour keys batch 14: dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested
- [x] Colour key `dropdown.background` — colour batch 15 (form controls): dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `dropdown.foreground` — colour batch 15 (form controls): dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `dropdown.border` — colour batch 15 (form controls): dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `dropdown.listBackground` — colour batch 15 (form controls): dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `checkbox.background` — colour batch 15 (form controls): dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `checkbox.foreground` — colour batch 15 (form controls): dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `checkbox.border` — colour batch 15 (form controls): dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `progressBar.background` — colour batch 15 (form controls): dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested
- [x] Colour key `textBlockQuote.background` — colour batch 16 (text surfaces): dedicated general var + consumer, VS Code profile exact Dark Modern value, unit-tested
- [x] Colour key `textBlockQuote.border` — colour batch 16 (text surfaces): dedicated general var + consumer, VS Code profile exact Dark Modern value, unit-tested
- [x] Colour key `textCodeBlock.background` — colour batch 16 (text surfaces): dedicated general var + consumer, VS Code profile exact Dark Modern value, unit-tested
- [x] Colour key `textLink.activeForeground` — colour batch 16 (text surfaces): dedicated general var + consumer, VS Code profile exact Dark Modern value, unit-tested
- [x] Colour key `textPreformat.foreground` — colour batch 16 (text surfaces): dedicated general var + consumer, VS Code profile exact Dark Modern value, unit-tested
- [x] Colour key `textPreformat.background` — colour batch 16 (text surfaces): dedicated general var + consumer, VS Code profile exact Dark Modern value, unit-tested
- [x] Colour key `textSeparator.foreground` — colour batch 16 (text surfaces): dedicated general var + consumer, VS Code profile exact Dark Modern value, unit-tested

## 30. Commands (each in palette with VS Code id, title, category, keybinding)

- [x] Command `workbench.action.showCommands`
- [x] Command `workbench.action.quickOpen`
- [x] Command `workbench.action.toggleSidebarVisibility`
- [x] Command `workbench.action.togglePanel`
- [x] Command `workbench.action.toggleAuxiliaryBar`
- [x] Command `workbench.action.toggleZenMode`
- [x] Command `workbench.action.toggleFullScreen`
- [x] Command `workbench.action.zoomIn`
- [x] Command `workbench.action.zoomOut`
- [x] Command `workbench.action.zoomReset`
- [x] Command `workbench.view.explorer`
- [x] Command `workbench.view.search`
- [x] Command `workbench.view.scm`
- [ ] Command `workbench.view.debug` — partial: debug-commands engine `packages/client/src/lib/debug-commands.ts` (catalogue, stock keybindings, when-clause enablement, DAP/launch/workbench dispatch plans, F5 start-vs-continue resolution, unit-tested); palette/keymap registration and adapter dispatch remain
- [x] Command `workbench.view.extensions` — 2026-12-28 commands batch 4 (§31.3): Settings → Language servers (install/manage language tooling, Dockflow's extension surface); no VS Code extension host
- [x] Command `workbench.action.files.newUntitledFile` (opens Code panel untitled buffer)
- [x] Command `workbench.action.files.openFile`
- [x] Command `workbench.action.files.openFolder` — 2026-12-28 commands batch 4: opens Explorer + the workspace/repo picker (workspace folders, clones, GitHub repos); switching sets the active workspace context
- [x] Command `workbench.action.files.save`
- [x] Command `workbench.action.files.saveAs`
- [x] Command `workbench.action.files.saveAll`
- [x] Command `workbench.action.closeActiveEditor`
- [x] Command `workbench.action.reopenClosedEditor`
- [x] Command `workbench.action.splitEditor`
- [x] Command `workbench.action.focusFirstEditorGroup`
- [x] Command `workbench.action.focusSecondEditorGroup` — 2026-12-28 next23
- [x] Command `workbench.action.focusThirdEditorGroup` — 2026-12-28 next23
- [x] Command `workbench.action.focusFourthEditorGroup` — 2026-12-28 next23
- [x] Command `workbench.action.focusFifthEditorGroup` — 2026-12-28 next23
- [x] Command `workbench.action.focusSixthEditorGroup` — 2026-12-28 next23
- [x] Command `workbench.action.focusSeventhEditorGroup` — 2026-12-28 next23
- [x] Command `workbench.action.focusEighthEditorGroup` — 2026-12-28 next23
- [x] Command `workbench.action.focusLastEditorGroup` — 2026-12-28 next23 (mod+9)
- [x] Command `workbench.action.navigateBack` (panel activation history)
- [x] Command `workbench.action.navigateForward` (panel activation history)
- [x] Command `editor.action.formatDocument`
- [x] Command `editor.action.rename`
- [x] Command `editor.action.revealDefinition`
- [x] Command `editor.action.peekDefinition`
- [x] Command `editor.action.goToReferences`
- [x] Command `editor.action.quickFix`
- [x] Command `editor.action.commentLine`
- [x] Command `editor.action.addSelectionToNextFindMatch`
- [x] Command `editor.action.selectHighlights`
- [x] Command `editor.action.insertCursorAbove`
- [x] Command `editor.action.insertCursorBelow`
- [x] Command `editor.action.copyLinesDownAction`
- [x] Command `editor.action.moveLinesDownAction`
- [x] Command `editor.action.deleteLines`
- [x] Command `workbench.action.terminal.toggleTerminal`
- [x] Command `workbench.action.terminal.new` (opens terminal panel in editor area; one terminal panel)
- [x] Command `workbench.action.tasks.runTask` — 2026-12-28 commands batch 4: package.json scripts + .vscode/tasks.json as dynamic palette commands, run in the terminal panel; mod+shift+b in VS Code profile (VS Code's build-task binding; runTask is unbound there)
- [ ] Command `workbench.action.debug.start` — partial: debug-commands engine `packages/client/src/lib/debug-commands.ts` (catalogue, stock keybindings, when-clause enablement, DAP/launch/workbench dispatch plans, F5 start-vs-continue resolution, unit-tested); palette/keymap registration and adapter dispatch remain
- [ ] Command `workbench.action.debug.stop` — partial: debug-commands engine `packages/client/src/lib/debug-commands.ts` (catalogue, stock keybindings, when-clause enablement, DAP/launch/workbench dispatch plans, F5 start-vs-continue resolution, unit-tested); palette/keymap registration and adapter dispatch remain
- [ ] Command `workbench.action.debug.continue` — partial: debug-commands engine `packages/client/src/lib/debug-commands.ts` (catalogue, stock keybindings, when-clause enablement, DAP/launch/workbench dispatch plans, F5 start-vs-continue resolution, unit-tested); palette/keymap registration and adapter dispatch remain
- [ ] Command `workbench.action.debug.stepOver` — partial: debug-commands engine `packages/client/src/lib/debug-commands.ts` (catalogue, stock keybindings, when-clause enablement, DAP/launch/workbench dispatch plans, F5 start-vs-continue resolution, unit-tested); palette/keymap registration and adapter dispatch remain
- [ ] Command `workbench.action.debug.stepInto` — partial: debug-commands engine `packages/client/src/lib/debug-commands.ts` (catalogue, stock keybindings, when-clause enablement, DAP/launch/workbench dispatch plans, F5 start-vs-continue resolution, unit-tested); palette/keymap registration and adapter dispatch remain
- [ ] Command `workbench.action.debug.stepOut` — partial: debug-commands engine `packages/client/src/lib/debug-commands.ts` (catalogue, stock keybindings, when-clause enablement, DAP/launch/workbench dispatch plans, F5 start-vs-continue resolution, unit-tested); palette/keymap registration and adapter dispatch remain
- [x] Command `workbench.action.openSettings`
- [x] Command `workbench.action.openSettingsJson`
- [x] Command `workbench.action.openKeybindings`
- [x] Command `workbench.action.openKeybindingsJson`
- [x] Command `workbench.action.selectTheme` (Settings → Profiles picker)
- [x] Command `workbench.action.selectIconTheme`
- [x] Command `workbench.action.configureSnippets` — 2026-12-28 commands batch 4: opens/creates `.vscode/dockflow.code-snippets` (VS Code format); snippets expand as Monaco completions, scope-filtered
- [x] Command `workbench.action.openWalkthrough`
- [x] Command `workbench.action.manageProfiles`
- [x] Command `workbench.profiles.switchProfile`
- [x] Command `workbench.action.sync.configure` — 2026-12-28 commands batch 4: Settings form where account sync state is shown (per-account/profile sync when signed in, browser-local when signed out)
- [x] Command `workbench.action.checkForUpdates` — 2026-12-28 commands batch 4: honours update.channel (none = off), checks server health and reports running version/channel; self-hosted, no self-updater
- [x] Command `workbench.action.about`
- [x] Command `workbench.action.customizeLayout`
- [x] Command `workbench.action.toggleActivityBarVisibility`
- [x] Command `workbench.action.movePanelToSecondarySideBar` (plain panels; file/browser/document tabs stay)
- [x] Command `workbench.action.createTerminalEditor` (terminal panel in editor area)
- [x] Command `git.stage` (stage-all; per-file stage in Source Control context actions)
- [x] Command `git.unstage` (unstage-all)
- [x] Command `git.commit`
- [x] Command `git.checkout` (Source Control branches menu)
- [x] Command `git.branch` (Source Control new-branch flow)
- [x] Command `git.pull`
- [x] Command `git.push`
- [x] Command `git.sync`
- [x] Command `git.stash` — 2026-12-27 next11: general `git.stashPush/List/Pop/Apply/Drop` procedures (host-gated, local + SSH host, auto-MCP), Source Control stash dialog (message + include-untracked) and stash-pop menu item, palette alias `git.stash` delegating to the panel action; parser unit-tested
- [x] Command `git.merge` — 2026-12-27 next11: general `git.merge` procedure (validated branch, `--no-edit`, conflicts surface as errors), Source Control merge-branch dialog, palette alias `git.merge`
- [x] Command `editor.action.triggerSuggest`
- [x] Command `editor.action.triggerParameterHints`
- [x] Command `editor.action.showHover`
- [x] Command `editor.action.marker.next`
- [x] Command `editor.action.marker.prev`
- [x] Command `editor.action.jumpToBracket` — next27
- [x] Command `editor.action.addCommentLine` — next27
- [x] Command `editor.action.removeCommentLine` — next27
- [x] Command `editor.foldAll` — next27
- [x] Command `editor.unfoldAll` — next27
- [x] Command `editor.toggleFold` — next27
- [x] Command `editor.foldRecursively` — next27
- [x] Command `editor.unfoldRecursively` — next27
- [x] Command `editor.action.insertCursorAtEndOfEachLineSelected` — next27
- [x] Command `editor.action.changeAll` — next27
- [x] Command `editor.action.moveSelectionToNextFindMatch` — next27
- [x] Command `editor.action.revealDefinitionAside` — next27
- [x] Command `editor.action.goToImplementation` — next27
- [x] Command `editor.action.marker.nextInFiles` — next27
- [x] Command `editor.action.marker.prevInFiles` — next27
- [x] Command `editor.action.smartSelect.expand` — next27
- [x] Command `editor.action.smartSelect.shrink` — next27
- [x] Command `expandLineSelection` — next27
- [x] Command `cursorUndo` — next27
- [x] Command `workbench.action.gotoLine` (Monaco goto-line quick access)
- [x] Command `workbench.action.gotoSymbol` (Monaco quick outline)
- [x] Command `workbench.action.showAllSymbols` — 2026-12-28 commands batch 4: server definition search across the workspace as dynamic palette commands; picking one opens the file at the line
- [x] Command `workbench.action.findInFiles` (Search view)
- [x] Command `workbench.action.replaceInFiles` (Search view replace row, focused)
- [x] Command `workbench.action.openRecent` (palette, frecency-ordered)
- [x] Command `workbench.action.newWindow` (new browser window on the app)
- [x] Command `workbench.action.closeWindow` (closes the app window)
- [x] Command `editor.action.copyLinesUpAction` — next26
- [x] Command `editor.action.moveLinesUpAction` — next26
- [x] Command `editor.action.blockComment` — next26
- [x] Command `editor.action.insertLineAfter` — next26
- [x] Command `editor.action.insertLineBefore` — next26
- [x] Command `editor.fold` — next26
- [x] Command `editor.unfold` — next26
- [x] Command `editor.action.indentLines` — next26
- [x] Command `editor.action.outdentLines` — next26
- [x] Command `editor.action.trimTrailingWhitespace` — next26
- [x] Command `editor.action.formatSelection` — next26
- [x] Command `actions.find` — next26
- [x] Command `editor.action.startFindReplaceAction` — next26
- [x] Command `editor.action.toggleWordWrap` — next26

- [x] Command `editor.action.nextMatchFindAction` — next29
- [x] Command `editor.action.previousMatchFindAction` — next29
- [x] Command `editor.action.nextSelectionMatchFindAction` — next29
- [x] Command `editor.action.previousSelectionMatchFindAction` — next29
- [x] Command `editor.action.refactor` — next29
- [x] Command `editor.action.toggleTabFocusMode` — next29
- [x] Command `editor.action.inlineSuggest.trigger` — next29
- [x] Command `editor.foldAllBlockComments` — next29
- [x] Command `editor.foldAllMarkerRegions` — next29
- [x] Command `editor.unfoldAllMarkerRegions` — next29
- [x] Command `scrollLineUp` — next29
- [x] Command `scrollLineDown` — next29
- [x] Command `scrollPageUp` — next29
- [x] Command `scrollPageDown` — next29


- [x] Command `editor.foldAllExcept` — next30
- [x] Command `editor.unfoldAllExcept` — next30
- [x] Command `editor.createFoldingRangeFromSelection` — next30
- [x] Command `editor.removeManualFoldingRanges` — next30
- [x] Command `cursorHome` — next30
- [x] Command `cursorEnd` — next30
- [x] Command `cursorTop` — next30
- [x] Command `cursorBottom` — next30
- [x] Command `cursorPageUp` — next30
- [x] Command `cursorPageDown` — next30
- [x] Command `cursorWordLeft` — next30
- [x] Command `cursorWordEndRight` — next30
- [x] Command `deleteWordLeft` — next30
- [x] Command `deleteWordRight` — next30


- [x] Command `editor.action.selectAll` — next31
- [x] Command `cursorLeftSelect` — next31
- [x] Command `cursorRightSelect` — next31
- [x] Command `cursorUpSelect` — next31
- [x] Command `cursorDownSelect` — next31
- [x] Command `cursorHomeSelect` — next31
- [x] Command `cursorEndSelect` — next31
- [x] Command `cursorTopSelect` — next31
- [x] Command `cursorBottomSelect` — next31
- [x] Command `cursorPageUpSelect` — next31
- [x] Command `cursorPageDownSelect` — next31
- [x] Command `cursorWordLeftSelect` — next31
- [x] Command `cursorWordEndRightSelect` — next31


- [x] Command `editor.action.setSelectionAnchor` — next32
- [x] Command `editor.action.selectFromAnchorToCursor` — next32
- [x] Command `editor.action.showContextMenu` — next32
- [x] Command `editor.action.removeBrackets` — next32
- [x] Command `editor.toggleFoldRecursively` — next32
- [x] Command `editor.action.linkedEditing` — next32
- [x] Command `cursorLeft` — next32
- [x] Command `cursorRight` — next32
- [x] Command `cursorUp` — next32
- [x] Command `cursorDown` — next32
- [x] Command `deleteLeft` — next32
- [x] Command `deleteRight` — next32


- [x] Command `undo` — next33
- [x] Command `redo` — next33
- [x] Command `cursorColumnSelectPageUp` — next33
- [x] Command `cursorColumnSelectPageDown` — next33
- [x] Command `toggleFindCaseSensitive` — next33
- [x] Command `toggleFindWholeWord` — next33
- [x] Command `toggleFindRegex` — next33
- [x] Command `toggleFindInSelection` — next33
- [x] Command `togglePreserveCase` — next33
- [x] Command `editor.action.replaceOne` — next33
- [x] Command `editor.action.replaceAll` — next33
- [x] Command `editor.action.selectAllMatches` — next33
- [x] Command `goToNextReference` — next33
- [x] Command `goToPreviousReference` — next33


- [x] Command `cursorColumnSelectUp` — next34
- [x] Command `cursorColumnSelectDown` — next34
- [x] Command `cursorColumnSelectLeft` — next34
- [x] Command `cursorColumnSelectRight` — next34
- [x] Command `editor.action.inPlaceReplace.up` — next34
- [x] Command `editor.action.inPlaceReplace.down` — next34
- [x] Command `editor.action.wordHighlight.next` — next34
- [x] Command `editor.action.wordHighlight.prev` — next34
- [x] Command `editor.action.clipboardCopyAction` — next34
- [x] Command `editor.action.clipboardCutAction` — next34
- [x] Command `editor.action.clipboardPasteAction` — next34


- [x] Command `editor.foldLevel1` — next35
- [x] Command `editor.foldLevel2` — next35
- [x] Command `editor.foldLevel3` — next35
- [x] Command `editor.foldLevel4` — next35
- [x] Command `editor.foldLevel5` — next35
- [x] Command `editor.foldLevel6` — next35
- [x] Command `editor.foldLevel7` — next35
- [x] Command `editor.action.peekImplementation` — next35
- [x] Command `editor.action.inlineSuggest.showNext` — next35
- [x] Command `editor.action.inlineSuggest.showPrevious` — next35


- [x] Command `cursorWordPartLeft` — next36
- [x] Command `cursorWordPartRight` — next36
- [x] Command `cursorWordPartLeftSelect` — next36
- [x] Command `cursorWordPartRightSelect` — next36
- [x] Command `deleteWordPartRight` — next36
- [x] Command `editor.action.organizeImports` — next36
- [x] Command `editor.action.autoFix` — next36
- [x] Command `toggleSuggestionFocus` — next36
- [x] Command `actions.findWithSelection` — next36
- [x] Command `togglePeekWidgetFocus` — next36


- [x] Command `tab` — next37
- [x] Command `outdent` — next37
- [x] Command `cancelSelection` — next37
- [x] Command `removeSecondaryCursors` — next37
- [x] Command `acceptSelectedSuggestion` — next37
- [x] Command `acceptAlternativeSelectedSuggestion` — next37
- [x] Command `cursorLineStartSelect` — next37
- [x] Command `editor.action.quickCommand` — next37


- [x] Command `cursorLineEndSelect` — next38
- [x] Command `lineBreakInsert` — next38
- [x] Command `editor.action.joinLines` — next38
- [x] Command `editor.action.transposeLetters` — next38


- [x] Command `editor.action.gotoLine` — next39
- [x] Command `editor.action.quickOutline` — next39


## 31. Converted plan contracts (exact semantics)

Step 2 of the plans conversion (2026-12-30, base `origin/dev`
`e27992a78`): the exact, deduplicated requirements from the 17
`.agents/plans/vscode-*.md` plans live in this section; the LSP plan
lives in [`lsp.md`](lsp.md). The plan files themselves are unchanged
by this step; deleting them and owning the future remainder in
issues is step 3. Status words below are checked against code at
that base, not live-verified in the client: **implemented** means
the named code/consumer exists, **gates-nothing** means the resolved
value is published but no surface consumes it yet (a checked §28 box
for such a key is not a finished feature), and **excluded** means
future remainder listed in §31.11 for step 3, not a current
requirement. The parity freeze in the header and the checkbox state
in §1–§30 are unchanged by this section, which carries no boxes.
Batch completion does not close the broad sections: the checklist
total at this base is 763 checked / 265 open, and at this base
§28 is 143 checked / 0 open (including 3 duplicate rows, so 140
unique keys), §29 is 341/0, §30 is 236 checked / 7 open (the debug
commands), while §15 Settings is 0/14, §16 Keybindings 3/14 (the 14
include near-identical repeated "Default keymap exactly VS Code"
rows), §17 Themes & icons 1/8, §20 Terminal 0/7 and §26 Exact-match
visual test 0/9.

| Source plan | Class | Converted to |
| --- | --- | --- |
| `vscode-profile.md` | governing contract, live residual | §31.1, residual §31.11 |
| `vscode-color-keys.md` | implemented | §31.2 |
| `vscode-commands-batch3.md`, `vscode-commands-batch4.md` | implemented | §31.3 |
| `vscode-keybindings-json.md`, `vscode-when-clauses.md` | implemented | §31.4 |
| `vscode-settings-batch2.md`, `vscode-panel-preferred-themes.md`, `vscode-settings-batch4.md`, `vscode-settings-batch5.md` | implemented, gates-nothing parts named | §31.5, §31.10 |
| `vscode-terminal-profiles.md` | implemented | §31.6 |
| `vscode-workbench-behaviour.md`, `vscode-workbench-chrome.md`, `vscode-workbench-chrome-2.md` | implemented | §31.7 |
| `vscode-format-extended.md`, `vscode-theme-format.md` | live; built cores implemented | §31.8, remainder §31.11 |
| `vscode-settings-batch3.md` | superseded, not a current requirement | §31.9 |

### 31.1 VS Code profile contract

Governing contract for the whole checklist (formerly
`.agents/plans/vscode-profile.md`):

- **Hard rule: everything through customisation.** No profile
  special-case components, no `if (profile === 'vscode')` branches,
  no VS-Code-only chrome code. Every visual/behavioural difference
  is profile layer data (layout / colour / ui-icons / file-icons /
  context-menu) over the same components every profile uses. If
  exact match needs something the customisation system cannot
  express, the deliverable is a new general customisation capability
  available to all profiles, documented same-change. Verification
  includes a grep gate: no profile-id conditionals in shell
  component/panel code.
- Dimensions are settings values, never profile-gated constants:
  48px activity bar, 35px tab bar, 22px status bar, 22px tree rows,
  13px workbench font in the VS Code profile layer. Colours are
  colour-layer values over the shared theme variables (§29 keys map
  onto Dockflow variables, adding a general variable where one is
  missing). Codicon-style chrome icons and Seti file icons are icon
  packs in the ui-icons / file-icons layers, selectable by any
  profile. Activity bar position (left/right/top-horizontal/bottom/
  hidden), command-centre title bar, menu bar contents, status bar
  item set and order, and panel position/alignment are general shell
  settings / shell-layout arrangements.
- Profile layer contents (target): layout (sidebar left 300px,
  activity bar pinned left with variants as settings, flat square
  tabs, straight corners, no main inset/gap, VS Code metrics,
  menubar + command centre in title bar, VS Code status bar element
  set/order, secondary panel bottom, secondary sidebar right, editor
  defaults 14px/minimap/breadcrumbs/sticky scroll); colour (Dark
  Modern exact hex for every §29 key, Monaco token colours matching
  Dark Modern); ui-icons (Codicon mapping for every chrome slot);
  file-icons (Seti mapping incl. folder/root variants);
  context-menu (VS Code contents/order for explorer, tabs, editor,
  SCM, activity bar, status bar, panel tabs, title bar).
- General capabilities this profile may require, each a setting for
  all profiles with Settings UI: (1) pinned placement top/bottom/
  hidden; (2) shell metrics settings or a density preset resolving
  to exactly VS Code metrics; (3) main inset/gap = 0 with flush
  borders and no double spacing at junctions; (4) command centre
  shell element; (5) menu bar contents as data incl.
  compact/hidden/toggle; (6) status bar item set/order/visibility
  per profile; (7) view container drag between sidebar/panel/
  secondary sidebar and section reorder; (8) colour-key registry
  coverage for every §29 key; (9) icon pack format for Codicon/Seti
  glyphs with per-slot mapping, size, colour inheritance;
  (10) Customize Layout menu writing the same settings the profile
  sets.
- Behaviour parity: commands keep VS Code ids/titles/categories/
  keybindings (§30, §16) through the existing registries as data;
  editor behaviour is Monaco configured by settings (§5);
  explorer/search/SCM/debug/extensions/settings surfaces are
  Dockflow panels themed and placed by the profile, and a missing
  surface is built as a general panel first, then themed.
- **Exact-match test** (acceptance, comparative): fixture workspace
  (small TS repo, dirty file, git changes, problems) at 1600×1000,
  Dark Modern, default layout, reference screenshots from real
  VS Code; geometry assertions (activity bar 48px, sidebar 300px,
  tab bar 35px, status bar 22px, tree rows 22px, title/panel header
  heights, icon sizes 24px activity / 16px chrome, zero gap at every
  junction); colour sampling equal to Dark Modern hex at 0 delta;
  typography (workbench 13px system stack, sidebar title 11px
  uppercase, editor 14px mono, status bar 12px); screenshot diff
  triaged into profile-data fix / missing general capability /
  missing panel feature, never profile special case; variants
  (activity bar left/right/top/bottom/hidden, panel bottom/right,
  sidebar right, zen, Light Modern); interaction spot checks
  (Ctrl+P, Ctrl+Shift+P, Ctrl+B, Ctrl+J, Ctrl+`, tab drag split,
  sidebar resize, activity toggle, context menus, Customize
  Layout); no-special-case gate plus profile export/import,
  switch away/back, and user tweaks surviving. A §1–§30 box flips
  only when its item passes the relevant part in the live client,
  with method/date noted.
- Status against code: slices 1/2/4/5/6/7/8 and much of 9 are
  recorded done in the source plan (metrics/zero-gap, Dark/Light
  Modern colour layers, activity-bar variants, command centre,
  Customize Layout, status bar item set, Explorer sections,
  preview/pinned tabs, settings/keybindings/commands data, Search
  view); that record is plan/requirements evidence, not a live
  exact-match pass. Theme data rule: Dark/Light Modern values are
  transcribed data; no VS Code code or branding assets ship.
  Remaining slices and dependency picks are excluded in §31.11.

### 31.2 Colour keys

Implemented (formerly `vscode-color-keys.md`, plus later colour
batches 6–11 closing the keys that batch left open; §29 is 341/0):

- Every §29 colour key Dockflow's theme system can express resolves
  through the general colour layer: `VSCODE_COLOR_MAP` in
  `packages/lib/src/vscode-color-map.ts` (re-exported from
  `packages/client/src/lib/vscode-color-map.ts`) maps VS Code colour
  key → Dockflow theme var, the VS Code profile sets the exact Dark
  Modern hex on the mapped var, and importing a VS Code theme JSON
  maps the key onto the same var. No profile branches.
- A §29 box flips only when both hold: the key is in
  `VSCODE_COLOR_MAP` and the VS Code profile colour layer sets the
  mapped var, verified by unit test reading the real profile file;
  every mapped var is a known theme var and junk values are ignored.
- Groups covered include activity bar/badge, side bar and section
  headers, editor core, tabs and editor-group header, panel, status
  bar, title bar, lists, inputs, buttons, badges, scrollbar slider,
  terminal incl. ANSI, diff editor, menus, notifications, quick
  input, breadcrumbs, editor widgets, focus/selection/text-link/
  error/description foregrounds, git decorations, and the batch-5/6
  additions (status-bar state backgrounds, debug toolbar, testing
  icons, chart line, high-contrast `contrastBorder`, which is
  null/transparent in normal themes; `chart.line`/`charts.lines`
  share `--chart-line`). Exact key→var pairs live in the map file,
  which is the canonical list; this section does not duplicate it.

### 31.3 Commands

Implemented (formerly `vscode-commands-batch3.md` and
`vscode-commands-batch4.md`). Governing rule for §30: only commands
with a real Dockflow handler, or one general mechanism away, enter
the catalogue under their VS Code id; commands with no handler stay
out and are never faked. The seven debug commands
(`workbench.view.debug`, `workbench.action.debug.*`) are exactly
§30's 7 open boxes; they belong to the debug surface (§12), and a
debug-commands engine exists in code while palette/keymap
registration and adapter dispatch remain open there.

General mechanisms (usable by every profile):

- Panel activation history (`packages/client/src/lib/panel-history.ts`):
  capped back/forward stack of activated panel ids; the shell records
  every `activePanelId` change, navigating moves the cursor without
  recording, a fresh activation truncates the forward stack.
- Editor actions `editor.action.gotoLine` and
  `editor.action.quickOutline` are real Monaco actions; VS Code
  workbench ids alias onto them. Search replace reveal: canonical
  `search.show-replace` shows the Search view and fires
  `dockflow:search-replace` so the view opens and focuses its replace
  row; `search.show` is the find twin.
- Layout commands: `view.focus-first-group` activates the first
  non-edge group's active panel;
  `view.move-panel-to-secondary-sidebar` moves the active panel into
  the secondary sidebar (plain panel ids only; file/browser/document
  tabs stay put).
- `terminal.new` opens the terminal panel in the editor area (one
  terminal panel, annotated), `window.new`/`window.close` open/close
  a browser window on the app, `git.branch-command`/
  `git.checkout-command` delegate to Source Control toolbar actions,
  and Open Recent aliases onto the palette's frecency ordering.
- Palette open-with-query
  (`packages/client/src/lib/palette/palette-open-request.ts`): any
  command opens the palette prefilled (sessionStorage park + window
  event); the palette consumes the query instead of clearing input.
  Dynamic palette commands
  (`packages/client/src/lib/palette/replace-dynamic-commands.ts`): a
  named runtime group replaces its previous registration wholesale;
  entries are ordinary registry commands (palette-visible,
  rebindable, aliasable).
- Workspace tasks (`packages/client/src/lib/tasks/parse-workspace-tasks.ts`):
  pure parser over `package.json` scripts (`bun run <script>`) and
  `.vscode/tasks.json` (`label` + `command` + `args`, shell-quoted);
  junk/missing files yield no tasks, never throw. User snippets
  (`packages/client/src/lib/snippets/parse-code-snippets.ts`):
  VS Code-format `.vscode/dockflow.code-snippets`, parsed purely
  (name/prefix/body/description/scope), offered as Monaco snippet
  completions scope-filtered by language. Workspace symbols
  (`packages/client/src/lib/symbols/parse-workspace-symbol-results.ts`):
  definition lines from server ripgrep search parsed into
  name/kind/path/line entries.
- Canonical commands: `file.open-folder` (Explorer + repo selector
  picker; switching sets the active workspace context),
  `general.extensions` (Settings → Language servers; no VS Code
  extension host is claimed), `general.sync-configure` (Settings
  account sync state), `general.check-for-updates` (honours
  `update.channel`: `none` reports updates off, otherwise reports
  running version/channel from the server; no self-updater faked),
  `editor.configure-snippets` (opens/creates the snippets file with
  a template), `tasks.run` (registers `Run Task: <label>` dynamic
  commands running in the terminal, palette prefilled `Run Task`;
  no tasks → toast, palette stays closed), `editor.show-all-symbols`
  (registers `Symbol: <name>` dynamic commands opening file + line,
  palette prefilled `Symbol:`; no hits → toast).
- Aliases: batch 3 added 15 (gotoLine, gotoSymbol, findInFiles,
  replaceInFiles, terminal.new, createTerminalEditor,
  focusFirstEditorGroup, navigateBack, navigateForward, openRecent,
  newWindow, closeWindow, movePanelToSecondarySideBar, git.branch,
  git.checkout); batch 4 added 7 (`workbench.view.extensions`,
  `workbench.action.files.openFolder`,
  `workbench.action.tasks.runTask`,
  `workbench.action.configureSnippets`,
  `workbench.action.sync.configure`,
  `workbench.action.checkForUpdates`,
  `workbench.action.showAllSymbols`). VS Code profile keymap data:
  mod+g, mod+shift+o, mod+shift+h, mod+shift+`, mod+1,
  ctrl+- / ctrl+shift+- , mod+r, mod+shift+n, mod+shift+x,
  mod+k mod+o, mod+shift+b (VS Code's build-task binding; runTask
  itself is unbound in VS Code, annotated), mod+t; snippets/sync/
  updates stay unbound as in VS Code.

### 31.4 Keybindings and when clauses

Implemented (formerly `vscode-keybindings-json.md` and
`vscode-when-clauses.md`; §16 editor, keybindings.json and chord/
when-clause boxes are checked, default-keymap exactness stays open):

- `keybindings.json` document: JSONC array (comments and trailing
  commas accepted) of `{key, command, when?, args?}` entries, the
  general format for every profile/user keymap.
  `packages/client/src/lib/keybindings-json/` owns
  `keybindingsJsonSchema` (JSON Schema draft 2020-12, shown/copyable
  for external tooling), `parseKeybindingsJson(text, known)` (JSONC
  parse + validation; per-entry errors as `[index].field: message`;
  warnings for unknown command — kept, applies if the command
  registers later — ignored `args`, and duplicate command entries
  where last wins), `applyKeybindingsEntries(entries, base)` (folds
  in order over the profile-stack base into the user-layer
  `keybindings.overrides` + `keybindings.whenClauses` records;
  applying replaces the user layer, stack bindings not mentioned
  stay), and `serializeKeybindingsJson(...)` (one entry per
  override, removal form for unbinding a bound default/stack
  binding, effective `when` included; export → parse → apply
  round-trips).
- Key normalisation both ways: `+`-joined modifiers
  (`ctrl`/`cmd`/`meta`/`win` → platform `mod`, `alt`/`option`,
  `shift`) plus one key; chords are space-joined strokes; names
  normalise VS Code → Dockflow (`esc`→`escape`, `up`→`arrowup`,
  `oem_2`→`/`) and back on export (`mod` exports as `cmd` on macOS,
  `ctrl` elsewhere). A leading `-` on `command` is the removal form:
  it unbinds that command when the key matches its effective/default
  binding. `when` is validated with the when-clause parser;
  malformed clauses are errors. Current `args` semantics: Dockflow
  commands take no arguments, so an entry carrying `args` applies
  without them and reports a warning, never silently; first-class
  `args` is excluded future work (§31.11).
- Editor UI: Settings → Keybindings JSON view toggle, monospace
  editor seeded with the exported user layer, live validation
  (errors block Apply, warnings listed), Format, Apply (replaces
  user layer through the same settings records: localStorage +
  Postgres + per-profile snapshots), Download `keybindings.json`,
  Import from file, Copy JSON Schema; the list editor stays default.
- When-clause language (`packages/client/src/lib/keybinding-when/`):
  bare key, `!` negation, `&&`/`||`/parentheses (`&&` binds
  tighter), `==`/`!=` against single-quoted strings, numbers,
  `true`/`false`, `=~` regex with optional flags, and
  `'value' in contextKey` membership over an array-valued key.
  Unknown keys are undefined (falsy); a malformed expression never
  throws at keydown, evaluates false, and the editor surfaces the
  parse error; empty/absent clause is always true.
- Context keys: module registry (`setContextKey`, `getContextKeys`)
  any surface can publish into; the shell publishes on every keydown
  `sideBarVisible`, `panelVisible`, `auxiliaryBarVisible`,
  `statusBarVisible`, `titleBarVisible`, `zenMode`, `activePanelId`,
  `openPanelIds`, `editorTextFocus`, `inputFocus`, `terminalFocus`.
- Persistence: `keybindings.whenClauses` is a
  `{commandId: whenExpression}` theme-managed record like
  `keybindings.overrides` (profile layer ships it, layers merge per
  command, user layer diffs per command with empty string clearing a
  stack clause, snapshots/buckets/save-as-profile/profile-diff carry
  it). A command may declare a default `whenClause` at registration;
  the settings record overrides it per command (empty clears). The
  function gate `KeyCommand.when` keeps working alongside; both must
  pass.
- Behaviour: a binding whose clause is false never consumes the key;
  the next command on the same key whose clause passes runs; chord
  prefixes respect clauses the same way. Conflict detection: two
  commands sharing a binding conflict only when their clauses can
  both be true (identical, or either unconditional); provably
  disjoint clauses (negation, or `key == 'a'` vs `key == 'b'`) do
  not; the editor duplicate warning uses the same rule. Editor rows
  show the editable when-clause with live validation, a
  copy-command-id button, and search filters by command id / label /
  category / binding / when-clause text.

### 31.5 Settings keys exact semantics

Implemented unless marked gates-nothing in §31.10 (formerly settings
batches 2/4/5 and panel-preferred-themes). Common contract: general
settings usable by every profile, schema in `settings.yaml`,
defaults in `packages/lib/src/settings-defaults.ts`, theme-managed
workspace keys listed in `WORKSPACE_SETTING_KEYS` (preferred-theme
keys excepted below), the VS Code profile ships VS Code's defaults
as layout-layer data, junk values resolve to the stock default and
never throw, and settings persist localStorage + Postgres per
account/profile. Canonical key names below are the names in code at
this base; retired Dockflow names are read aliases only
(`packages/lib/src/setting-key-aliases.ts`: an explicit current value
wins, the alias is dropped so storage self-heals).

- `files.associations` (text, stock `''`): editor language
  resolution is per-file picker override
  (`editor.languageOverrides`) > `files.associations` >
  server-detected language. Survivor semantics from code: **both**
  text syntaxes are accepted and concatenated, comma
  `pattern=language` pairs first
  (`parse-file-associations.ts`, cap 64, language lowercased and
  shape-checked) then semicolon `pattern: language` entries or a
  verbatim JSON object string (`match-file-associations.ts`, cap
  128, pattern ≤256 chars, language must be a known
  `EDITOR_LANGUAGES` id); each parser drops the other's entries and
  junk (non-string, empty segments, missing separator, empty glob
  or language) without throwing. Glob: `*` within a segment, `**`
  across segments, `?` one non-separator character; a pattern
  without `/` matches the file name at any depth, a pattern with
  `/` matches the full path with an implied leading `**/` unless it
  starts with `/` or `**/`; later entries win.
- `files.encoding` (select, stock/VS Code `utf8`): default text
  encoding for opened files, one of the status-bar picker ids;
  `utf8` keeps server detection (BOM sniffing, UTF-8 fallback), any
  other value decodes opened files with that encoding unless the
  picker reopens explicitly; save encoding follows the decoded
  encoding; junk resolves to `utf8` (`resolveFilesEncoding`).
- `window.titleBarStyle` (`custom`/`native`, stock/VS Code
  `custom`): `native` hides Dockflow titlebar chrome (web shell:
  simply removes the custom bar; Tauri: native frame), composing
  with `window.customTitleBarVisibility` and hidden regions (any
  hiding wins); shell-layout edit mode always shows the bar; junk
  resolves to `custom`.
- `workbench.editor.showTabs` (`multiple`/`single`/`none`, stock
  `multiple`; retired alias `workbench.editorShowTabs`): stamped as
  `data-show-tabs` on `<html>`; `single` shows only each group's
  active tab (pinned tabs stay visible), `none` hides tab bars
  entirely while groups keep their content and switching back
  restores them; junk resolves to `multiple`.
- `git.autofetch` (boolean, stock `false`, VS Code profile `true`)
  and `git.autofetchPeriod` (seconds, stock/VS Code `180`, clamped
  30–3600, junk → 180): while Source Control is mounted, a silent
  `git.fetch` runs per period when on, invalidating git queries
  without toasts; errors stay silent; manual fetch keeps its toast.
- `workbench.panel.alignment` (`justify`/`center`/`left`/`right`,
  stock `justify`; retired alias `workbench.panelAlignment`):
  survivor semantics are the panel-preferred-themes contract —
  theme-managed; while the secondary panel sits at bottom or top,
  `center`/`left`/`right` inset it to 75% width aligned accordingly
  and `justify` is full-width stock geometry; left/right panel
  positions keep their sash width. Mechanism:
  `html[data-panel-alignment]` plus the panel edge group tagged
  `data-dockflow-edge-area="panel"`, so only the panel group insets,
  never the sidebar; junk resolves to `justify`
  (`resolvePanelAlignment`).
- `workbench.preferredDarkColorTheme` /
  `workbench.preferredLightColorTheme` (text, stock `''`):
  survivor semantics are profile-id activation — each names a
  profile id (built-in or user; empty keeps the active profile,
  unknown ids ignored) activated when auto-detect colour scheme
  resolves dark/light, through the same `profileActivationPatch`
  path as the profile picker (lazy built-in chain pre-loaded,
  per-profile buckets captured/restored), guarded against re-entry
  and firing only on a real mismatch; turning auto-detect off stops
  switching immediately. The keys and auto-detect live outside every
  profile settings bucket (`PROFILE_META_KEYS`, preserved across
  profile switches by `stackPatch`) and are not theme-managed: a
  profile layer cannot set them; they are account preferences.
  Junk/empty/same-id values resolve to no switch
  (`preferredProfileForScheme`).
- `files.watcherExclude` (comma-separated globs, stock `''`, VS Code
  profile ships `**/.git/objects/**,**/.git/subtree-cache/**,**/node_modules/*/**`):
  the live-watch client drops change paths matching the globs (same
  glob engine as `files.exclude`) and invalidates Explorer/Source
  Control only when at least one reported path survives; frames
  without a path list still invalidate; stock empty is prior
  behaviour (the server watcher already skips `node_modules`/`.git`
  globally).
- `workbench.welcomePage.walkthroughs.openOnInstall` (boolean,
  stock/VS Code `true`; retired alias
  `workbench.walkthroughsOpenOnInstall`): first-run empty-workspace
  welcome shows the onboarding profile picker + setup checklist only
  while on; off leaves plain welcome actions + watermark; returning
  users (launchpad) are unaffected.
- `terminal.integrated.tabs.enabled` (boolean, stock/VS Code
  `true`): `false` stamps `data-terminal-tabs="off"` and hides the
  Terminal panel's tab in tab strips; the panel stays openable via
  palette/pinned rail.
- `files.hotExit` (`off`/`onExit`/`onExitAndWindowClose`, stock/VS
  Code `onExit`): dirty editor drafts persist per path (1 MB cap)
  and restore on reopen/reload, cleared on save; with `off`,
  closing/reloading with dirty editors triggers the browser
  leave-confirmation (`beforeunload`); `onExit`/
  `onExitAndWindowClose` never prompt. Junk resolves to `onExit`.
- Batch 4/5 resolved-value keys (`telemetry.telemetryLevel`,
  `update.channel`, `extensions.autoUpdate`,
  `extensions.ignoreRecommendations`,
  `git.openRepositoryInParentFolders`, `debug.toolBarLocation`,
  `debug.openDebug`, `security.workspace.trust.enabled`,
  `remote.autoForwardPorts`, `inlineAgent.enabled`,
  `files.simpleDialog.enable`): exact values, defaults and
  gates-nothing status are in §31.10; they are not repeated here.

### 31.6 Terminal profiles and shell integration

Implemented (formerly `vscode-terminal-profiles.md`; broad §20
Terminal remains 0/7 — per-OS profile catalogue, command
decorations/navigation and tasks/problem matchers are not closed by
this batch). Keys are general, theme-managed, stock defaults
reproduce prior behaviour:

- `terminal.profiles` (text, stock `''`; VS Code
  `terminal.integrated.profiles.linux`): semicolon-separated
  `name=path [args...]` entries; args split on whitespace with
  single/double quotes grouping one arg; junk entries (no `=`,
  empty name/path, duplicate name — first wins) are dropped, never
  thrown; caps 32 profiles, 16 args, 256 chars per arg. The panel
  menu gains one "New terminal: <name>" item per profile plus
  "New terminal: Default"; no profiles → menu unchanged.
- `terminal.defaultProfile` (text, stock `''`): resolution
  precedence for a new local terminal is explicit panel-menu pick >
  `terminal.defaultProfile` when it names a defined profile >
  `terminal.shell` > server default shell; an unknown default name
  falls through silently. Profiles apply to local terminals; an
  SSH-selected host keeps its remote login shell.
- Server contract: the terminal WebSocket `args` param is a JSON
  array validated server-side (≤16 strings, ≤256 chars each, no
  NUL; invalid → no args); spawn is argv-only
  (`[shell, ...args, '-i']`), the shell path keeps the
  `/bin|/usr/bin` allowlist, and the PTY env stays the allowlist.
- `terminal.shellIntegration` (boolean, stock `false`, VS Code
  profile `true`): local shells get prompt hooks emitting OSC 633
  (`D;<exit>`, `A`, `P;Cwd=<cwd>`) — bash via generated `--init-file`
  sourcing `~/.bashrc` first, zsh via generated `ZDOTDIR` whose
  `.zshrc` sources the user's, fish via `--init-command`; generated
  files live in a per-session temp dir removed on socket close;
  other shells get `DOCKFLOW_SHELL_INTEGRATION=1` env only; SSH
  sessions are not injected but client parsing still applies. The
  client registers xterm OSC 633/7 handlers; the pure state machine
  (`shell-integration-state.ts`) folds events into
  `{cwd, lastExitCode, promptSeen}` ignoring the first `D` before
  any prompt, with `P;Cwd=` and OSC 7 (`file://host/path`,
  percent-decoded) setting cwd; the panel shows a cwd + last-exit
  chip while integration is on and cwd is known. Toggling the
  setting or changing the resolved profile reconnects the session.

### 31.7 Workbench chrome and behaviour settings

Implemented (formerly `vscode-workbench-chrome.md`,
`vscode-workbench-chrome-2.md`, `vscode-workbench-behaviour.md`).
Common contract as §31.5: general theme-managed settings, stock
default = prior Dockflow behaviour unless noted, pure resolvers in
`packages/client/src/lib/workbench-options/`, junk/missing resolves
to stock, shell-layout `settingsKeys` declare the keys so
Configure… edits them inline. Menubar contents-as-data is separate
residual work (§31.11), not the visibility setting below.

- `window.menuBarVisibility` (stock `classic`): governs the placed
  `menubar` element wherever it lives; removing the element or
  hiding its region wins. `hidden` renders nothing outside
  shell-layout edit mode (edit mode shows the classic row);
  `toggle` starts hidden and Alt (keydown, no repeat, no other
  modifier chord consumed) flips it; `compact` collapses the menus
  into one hamburger whose submenus carry the same items.
- `window.commandCenter` (boolean, stock `true`) and
  `appearance.statusbarVisible` (boolean, stock `true`; retired
  alias `workbench.statusBarVisible`): master switches over the
  placed command-centre element / status bar region, ANDed with
  hidden-region and placement data; edit mode still shows the
  status bar.
- `workbench.treeExpandMode` (stock `singleClick`): in
  `doubleClick`, a folder row click only focuses, double click
  toggles, and the twistie toggles on single click; auto-reveal
  expansion is unaffected.
- `workbench.listHorizontalScrolling` (boolean, stock `false`):
  Explorer viewport gains horizontal overflow and rows size to
  content untruncated; off keeps truncating rows exactly.
- `explorer.incrementalNaming` (stock `smart`, VS Code profile
  `simple`): create-dialog prefill only — `smart` sibling/active-file
  inference, `simple` uniquified `untitled`/`new-folder` with no
  extension inference, `disabled` empty; a late sibling fetch never
  replaces user typing.
- `window.titleBarStyle` and `workbench.editor.showTabs`: §31.5
  (duplicate contracts, same semantics).
- `workbench.editor.editorActionsLocation`
  (`default`/`titleBar`/`hidden`, stock `default`; retired alias
  `workbench.editorActionsLocation`): survivor semantics are the
  chrome-2 contract — `default` is stock (global toolbar plus
  per-panel fallback per `general.panelToolbar`); `titleBar`
  suppresses the per-panel fallback even when the global toolbar is
  not visible or panelToolbar is `always`; `hidden` additionally
  suppresses the global toolbar action row. In code the global
  toolbar reads the key and CSS hides group right-actions for both
  `titleBar` and `hidden`. Menus are not editor actions; palette and
  context menus still reach every command.
- Product icon theme: the chrome-2 key `workbench.productIconTheme`
  (`default`/`animated`/`static` overriding
  `appearance.uiIconPack`) is **retired in code**: a stored
  `animated`/`static`/`codicons` value migrates into
  `appearance.uiIconPack` and the legacy key is deleted
  (`migrate-setting-keys.ts`). The current requirement is
  `appearance.uiIconPack` as the product (UI) icon pack, separate
  from `appearance.fileIconPack`; the §28 productIconTheme box is
  historical. Product-icon document format is §31.8.
- `workbench.welcomePage.walkthroughs.openOnInstall`: §31.5
  (duplicate contract; batch-4 key name is canonical).
- `workbench.activityBarCompact` (boolean, stock `false`): vertical
  and horizontal activity bars multiply resolved width/button/icon
  sizes by 0.75 at the surface (VS Code 48/48/24 → 36/36/18),
  composing with `--activitybar-*` vars; labels, badges, drag
  reorder and context actions unchanged.
- `workbench.listKeyboardNavigation` (stock `highlight`, VS Code's
  default, new for every profile): Explorer type-ahead, printable
  keys with no modifier outside inputs accumulate a buffer resetting
  after 800 ms; `simple` focuses the first visible row whose name
  starts with the buffer (diacritics-folded, case-insensitive),
  `highlight` also stamps `data-keyboard-nav-match` until reset,
  `filter` writes the buffer into Explorer search (comfortable
  density; compact density falls back to highlight); Escape clears.
- `workbench.secondarySideBarDefaultVisibility` (stock `hidden`): a
  default, not a lock — restored layout wins on load; changing the
  setting afterwards shows/hides the secondary sidebar through the
  edge-area toggle, respecting `general.secondarySidebarEnabled`.
- `workbench.viewAlwaysShowHeaderActions` (boolean, stock `false`):
  hover-revealed view action clusters stay visible (opacity only;
  focus visibility unchanged).
- `chat.commandCenterEnabled` (boolean, stock `true`): the chat
  sparkle beside the command centre renders only when on, ANDed
  with `window.commandCenter` and element placement.
- `window.customTitleBarVisibility` (stock `auto`): `never` hides
  the title bar, `windowed` hides it while fullscreen, ANDed with
  hidden regions and zen mode; shell-layout edit mode always shows
  it; fullscreen tracked from `document.fullscreenElement` +
  `fullscreenchange`.

### 31.8 Document formats built cores

Live programmes (formerly `vscode-format-extended.md`, approved
2026-12-28, and its companion `vscode-theme-format.md`); where they
overlap, format-extended is the authority. Only the built cores
below are current requirements; the canonical-document migration
and every open decision are excluded in §31.11. The direction these
cores serve: a VS Code document plus a namespaced `dockflow`
extension object, lossless by the five-part definition — unknown
keys preserved verbatim and re-exported, import → export and
export → import deep-equal modulo key order/whitespace (property
tests over fixtures), JSONC comments/trailing commas parse, assets
travel at the same relative paths with missing assets reported
exactly while definitions are kept, and export keeps Dockflow-only
data in `dockflow` while deriving the best VS Code-native subset
with a report naming what VS Code will ignore.

- File icon themes (built): `parse-vscode-icon-theme.ts` imports
  every table (`iconDefinitions`, `file`, `folder`,
  `folderExpanded`, `rootFolder`, `rootFolderExpanded`, `fileNames`
  incl. parent-path prefixed, `fileExtensions`, `languageIds`,
  `folderNames`, `folderNamesExpanded`, `rootFolderNames`,
  `rootFolderNamesExpanded`, `light`, `highContrast`,
  `hidesExplorerArrows`, `fonts`) into mappings, keeps the document
  verbatim per account (`appearance.vscodeIconThemeDocuments`), and
  reports missing assets and preserved parts;
  `serialize-vscode-file-icon-theme.ts` exports the VS Code document
  plus `icons/*.svg` assets as a zip bundle with Dockflow-only
  mappings in `dockflow`, round-trip tested (unit + seeded
  property). Resolution follows VS Code order — `fileNames` →
  longest `fileExtensions` match → `languageIds` → `file`; folders
  `folderNamesExpanded`/`folderNames` → `folderExpanded`/`folder`;
  root variants at workspace root; `light`/`highContrast` override
  per key by active theme type with fallthrough to base. Font
  glyphs render via `@font-face` (`fontCharacter`/`fontColor`/
  `fontSize` honoured) and `hidesExplorerArrows` hides the tree
  chevron keeping the indent spacer. Selection pointer:
  `workbench.iconTheme`.
- Product icon themes (built): import/export on the same document
  core — panel mappings ride in `dockflow.panelMappings`, preserved
  font-glyph definitions and `fonts` re-export verbatim so Codicons
  stay valid in VS Code, SVG definitions travel inline for lossless
  Dockflow re-import, glyph themes render via `@font-face`, and
  export generates WOFF from SVG definitions with no dependency
  (`svg-glyph-contours.ts` + `build-woff-font.ts`, deterministic PUA
  codepoints from U+E000; paths/shapes/transforms and
  stroke-to-outline convert, and an SVG a single-colour glyph cannot
  express — gradient, text, `<use>`, dash, clip — keeps its
  `iconPath` definition and is named in export warnings). Icon ids
  are VS Code product icon ids; unknown imported ids are preserved.
- Settings import/export (built): `parse-vscode-settings.ts` maps
  known keys, imports `dockflow.*` back to Dockflow keys, and keeps
  unknown/extension/language/theme-pointer keys verbatim in
  `preserved` (persisted per account);
  `serialize-vscode-settings.ts` exports every present key under its
  VS Code name via the shared `vscode-settings-key-map.ts` table
  (Dockflow-only under `dockflow.*`) plus preserved keys verbatim;
  import → export and export → import round-trip losslessly (unit +
  seeded property tests); the launchpad import card carries both
  directions.
- Colour themes (partly built, projection complete): §29
  `colors` → `--var` projection is complete (341/0, §31.2), so the
  theme-format plan's "36 keys mapped" starting point is stale.
  Current import maps `colors` through `VSCODE_COLOR_MAP`; keys with
  no Dockflow surface, `tokenColors`/`semanticTokenColors` as a
  canonical document, lossless unknown-key round-trip, include
  chains, `.vsix` import/export and built-in profile migration to
  theme documents are excluded remainder (§31.11), as are the
  format decisions. `.code-profile` reader/writer code exists
  (`packages/client/src/lib/code-profile/`); its full contract
  (built-in migration, packaging, extension list handling) is
  likewise remainder, not stated here as done.

### 31.9 Superseded and duplicate contracts

`vscode-settings-batch3.md` is **superseded and is not a current
requirement**. Its six keys survive only under the contracts named
here; do not reintroduce batch-3 semantics from that file:

| Key | Superseded batch-3 semantics | Survivor semantics (current) |
| --- | --- | --- |
| `workbench.panel.alignment` | tab-strip alignment inside the bottom panel edge group | §31.5: bottom/top panel insets to 75% (`center`/`left`/`right`), `justify` full width |
| `workbench.preferredDark/LightColorTheme` | theme-name → mode inference publishing `data-preferred-color-theme`; empty/junk fell back to Default Dark/Light Modern names | §31.5: profile-id activation under auto-detect, account-level meta keys, empty = keep active profile |
| `workbench.editor.editorActionsLocation` | `hidden`/`titleBar` both hide group right-actions | §31.7 chrome-2: `titleBar` suppresses per-panel fallback, `hidden` also suppresses global toolbar actions |
| `terminal.integrated.tabs.enabled`, `files.hotExit` | batch-3 behaviour text | §31.5 semantics as credited to long-tail work (tab hide; draft persist/restore + `off` prompt) |

Code discrepancy recorded honestly: at this base `index.css` still
also aligns edge-group tab strips from `data-panel-alignment`, and
`packages/lib/src/settings.ts` still resolves system theme mode
through the batch-3 name inference
(`resolvePreferredThemeName`/`preferredThemeMode`, publishing
`data-preferred-color-theme`) alongside App-level profile-id
activation. Those remnants are code state to reconcile in step 3,
not requirements; the survivor column governs.

Other duplicates, deduplicated above: `window.titleBarStyle` and
`workbench.editor.showTabs` (batch 2 vs chrome-2, same semantics;
canonical VS Code key names, §31.5); walkthroughs (batch 4 vs
chrome-2; batch-4 key canonical, §31.5); `files.associations`
(comma vs semicolon/JSON syntax; both accepted, §31.5);
keybindings `args` (ignored-with-warning now, first-class later,
§31.4/§31.11); `workbench.productIconTheme` (chrome-2 key retired
into `appearance.uiIconPack`, §31.7); §28 duplicate rows for
`git.openRepositoryInParentFolders`, `debug.toolBarLocation`,
`debug.openDebug` (one requirement each, §31.10; the duplicate
checklist rows are untouched by this step).

### 31.10 Gates-nothing settings

These keys are present, functional in Settings UI + JSON, persisted
per account/profile, and publish their resolved value as an
`html[data-*]` contract (`packages/lib/src/settings.ts`); junk
resolves to the stock default. **A checked §28 box here means the
resolved-value contract exists, not that the named surface works.**
Each future consumer is excluded remainder (§31.11) unless a
consumer is named below.

| Key | Values / stock default | Published | Consumer status |
| --- | --- | --- | --- |
| `telemetry.telemetryLevel` | `off`/`error`/`crash`/`all`, stock `off`, VS Code profile `all` | `data-telemetry-level`, `telemetryAllows(level, kind)` predicate (`off` sends nothing, `error`/`crash` only their kind, `all` everything) | gates nothing: Dockflow sends no telemetry at any level |
| `update.channel` | `none`/`stable`/`insider`, stock/VS Code `stable` | `data-update-channel` | partly consumed since batch 4: check-for-updates command and native update check read it (`none` off, `insider` opt-in only); no web self-updater |
| `extensions.autoUpdate` | `true`/`false`/`onlyEnabledExtensions`, stock/VS Code `true` | `data-extensions-auto-update` | consumed by the extension-updates engine; no VS Code extension host is claimed |
| `extensions.ignoreRecommendations` | boolean, stock/VS Code `false` | `data-extensions-ignore-recommendations` | consumed by extension recommendation resolution (suppressed list); no recommendations UI surface claimed |
| `git.openRepositoryInParentFolders` | `never`/`always`/`prompt`, stock `never` | `data-open-repository-in-parent-folders` | gates nothing: no parent-folder repo discovery surface |
| `debug.toolBarLocation` | `floating`/`docked`/`commandCenter`/`hidden`, stock `floating` | `data-debug-tool-bar-location` | gates nothing: no debug session surface (debug settings engine reads it; §12/§30 debug tail open) |
| `debug.openDebug` | `never`/`openOnDebugBreak`/`openOnFirstSessionStart`/`openOnSessionStart`, stock `openOnDebugBreak` | `data-debug-open-debug` | gates nothing: same debug surface |
| `security.workspace.trust.enabled` | boolean, stock `true` | `data-workspace-trust-enabled` | gates nothing: no trust prompt |
| `remote.autoForwardPorts` | boolean, stock `true` | `data-auto-forward-ports` | gates nothing: no port forwarding |
| `inlineAgent.enabled` (batch-5 name `inlineChat.enabled`, read alias) | boolean, stock `true` | `data-inline-agent-enabled` | gates nothing: no inline chat/agent surface |
| `files.simpleDialog.enable` | boolean, stock `false` | `data-simple-dialog-enable` | gates nothing: no simple file dialog |

### 31.11 Excluded future remainder for step 3

Not current requirements; step 3 owns these in issues (existing
issue state from the step-1 inventory: theme format has a proper
issue, format-extended and profile have stubs, LSP had none — issue
edits are outside this step). The parity freeze gates all of it.

- Profile: slice 3 Codicon/Seti dependency pick (official
  `@vscode/codicons` font vs hand-drawn SVG; `seti-ui` data/font vs
  extracted mappings) and icon slot audit; slice 10 debug, testing,
  extensions, profiles/sync, chat surfaces as general panels; slice
  11 Light Modern + high-contrast + variant screenshot suite in
  verify; menubar-as-data; extension status items; drag
  reorder/group labels; outline follow-cursor/sort; local-history
  timeline; live/headless check for the 2026-12-28 tab-menu work;
  exact-match test execution (§31.1) and §26 boxes.
- Format-extended: mapping UI editing the file-icon document
  directly; keybindings document migration (array form canonical,
  first-class `args`, overrides migration); `.code-profile`
  import/export contract completion and built-in profile migration
  from 7-layer folders; extension-layout packaging / `.vsix`;
  migration steps 4–7 (settings scopes incl. workspace
  `.vscode/settings.json` and folder/language scopes, JSONC CST
  editing preserving comments/formatting, generated JSON Schema for
  `dockflow.*`, unknown-key Settings UI, storage migration, legacy
  cleanup); decisions D1 (namespace), D3 (extensions in profiles),
  D4 (settings keys canonical vs mapping layer), D5 (JSONC parser),
  D6 (workspace settings auto-apply). D2 is decided and built
  (§31.8).
- Theme format: canonical colour-theme document (`colors` +
  `tokenColors`/`semanticTokenColors` authoritative, `--vars` as
  projection), lossless unknown-key round-trip, full projection
  fallback derivation, Monaco token/semantic wiring, built-in/user
  theme migration with golden projection test, import
  file/drop/paste/URL/`.vsix` with include chains, export JSON/
  `.vsix`, theme editor on the document model, ADR superseding the
  colour-layer part of ADR-0024; decisions D1–D7 (scope, light/dark
  pairing, extension shape, export stripping, layer naming,
  marketplace import, canonical direction). Note the D-numbering
  collides with format-extended D1–D6; settle jointly, with
  format-extended winning overlaps.
- Gates-nothing consumers (§31.10): telemetry sender, debug
  session surface (also §30's 7 debug commands), trust prompt,
  port forwarding, inline chat/agent, simple file dialog,
  parent-folder repo discovery, recommendations UI, web
  self-updater.
- Reconciliation: batch-3 code remnants (§31.9), §28 duplicate rows
  and §16 repeated keymap rows, stale counts/figures in programme
  issues (e.g. theme-format "36 keys mapped").
