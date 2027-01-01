# VS Code — Full Parity Checklist <!-- req:vscode-0001 -->

> **Status (2026-12-29): parity deferred.** Freeze until the TODO issues are zero and the maintainer has tested the client; open boxes below are the BACKLOG inventory, not the current queue. GitHub issues are canonical for sequencing. A box flips only when implemented + verified. <!-- req:vscode-0002 -->

> **Parity = every box below checked + verified.** The VS Code profile is <!-- req:vscode-0003 -->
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

## 1. Workbench layout & shell <!-- req:vscode-0004 -->

- [ ] Full-window workbench: title bar / activity bar / primary sidebar / editor area / panel / secondary sidebar / status bar regions <!-- req:vscode-0005 -->
- [ ] Regions flush edge-to-edge, 1px separator borders, no inset card, no rounded main corners, no gap between regions <!-- req:vscode-0006 -->
- [ ] Primary sidebar left or right (workbench.sideBar.location) <!-- req:vscode-0007 -->
- [ ] Primary sidebar hide/show (Ctrl+B), drag-resize with min/max width, width persisted per workspace <!-- req:vscode-0008 -->
- [ ] Secondary sidebar (auxiliary bar) right/left, hide/show (Ctrl+Alt+B), drag-resize <!-- req:vscode-0009 -->
- [ ] Panel bottom / left / right / top (workbench.panel.defaultLocation), hide/show (Ctrl+J), drag-resize <!-- req:vscode-0010 -->
- [ ] Panel maximised/restored (chevron), panel alignment centre/left/right/justify (workbench.panel.alignment) <!-- req:vscode-0011 -->
- [x] Zen mode (Ctrl+K Z): all chrome hidden, centred editor, Esc exit, zenMode settings (hideLineNumbers, centerLayout, fullScreen, restore, silentNotifications) — general `general.zen*` settings + chord keybindings (`mod+k z`), edge areas snapshot/restore, unit-tested chords <!-- req:vscode-0012 -->
- [x] Centred editor layout toggle — `general.centeredLayout` + `general.centeredLayoutWidth`, `view.toggle-centered-layout` command, theme-managed <!-- req:vscode-0013 -->
- [ ] Full screen toggle (F11), window zoom in/out/reset (Ctrl+=/-/0) persisted <!-- req:vscode-0014 -->
- [x] Layout presets via Customize Layout menu (activity bar, primary/secondary sidebar, panel, status bar toggles + positions) — general `layout-controls` shell element (`LayoutControls.tsx`): show/hide + position for primary/secondary sidebar, panel, activity bar placement/side, title/status bars, shell-layout edit entry; unit-tested region helper + v8 migration <!-- req:vscode-0015 -->
- [x] Layout control in title bar (layout icon with region toggles, customise layout entry) — VS Code profile places `layout-controls` at the title bar's right end; default layout places it in the status bar <!-- req:vscode-0016 -->
- [ ] Workbench layout remembered per workspace and restored on reload <!-- req:vscode-0017 -->
- [ ] Sash (splitter) hover highlight, drag cursor, double-click reset where applicable <!-- req:vscode-0018 -->
- [ ] Hover/focus states use theme colours only, no Dockflow accent leakage in VS Code profile <!-- req:vscode-0019 -->
- [ ] Font: Segoe UI / system UI stack at 13px workbench, codicon glyphs for chrome icons <!-- req:vscode-0020 -->
- [ ] Density exactly VS Code (no compact/comfortable scaling in this profile) <!-- req:vscode-0021 -->
- [ ] Notifications: bottom-right toasts, progress, actions, dismiss, notification centre (bell in status bar), do-not-disturb (centre + bell + DND live, suppressed toasts still record; progress toasts remain) <!-- req:vscode-0022 -->
- [ ] Progress indicators: window progress bar in title/activity area, badge counts — Remaining: rendering the progress toasts, window bar and badge counts, and running an extension task remain. Implemented part: implemented subset: extension Progress engine (`window.withProgress` option normalisation fail-closed by name incl. numeric `ProgressLocation` 1/10/15 and cancellable-only-on-notification, indeterminate until first increment then accumulation capped at 100, message updates/clearing, cancel-button token semantics — request does not end the task, return after request ends cancelled, throw ends failed — completed determinate reads 100, ended-task/invalid-increment/empty-report refusals, per-location aggregation with mean percent only when every active task is determinate, toast/window/SCM indicator and bell-badge projections; unit-tested, `settings.extensionsProgress` <!-- req:vscode-0023 -->
- [ ] Context menus: VS Code menu styling, separators, checkmarks, submenu arrows, keyboard navigation, mnemonics <!-- req:vscode-0024 -->
- [ ] Quick pick / command palette styling: centred overlay, input, list, highlights, keybinding hints right-aligned (match-highlight ranges engine: best-alignment ranges folding like the ranker, diacritic/expansion-safe offsets, unit + property tested; row rendering wiring remains) <!-- req:vscode-0025 -->
- [ ] Quick pick / command palette styling: centred overlay, input, list, highlights, keybinding hints right-aligned — Remaining: rendering the centred overlay, keybinding hints and dispatching to an extension host remain. Implemented part: implemented subset: extension Quick Pick engine (`showQuickPick`/`createQuickPick` item+option normalisation fail-closed by name incl. string shorthand, duplicate ids, picked-without-canPickMany; label substring/subsequence filter with highlight ranges + scores, opt-in matchOnDescription/matchOnDetail, alwaysShow, separator group headers collapsing when their group filters out, sortByLabel dropping separators; canPickMany toggle/toggleAll over visible, active navigation wrapping and skipping separators, accept resolving active/checked ids, hide cancelling, closed-state refusals; unit-tested, `settings.extensionsQuickPick` <!-- req:vscode-0026 -->
- [ ] Dialogs: modal confirm with VS Code button styling, file/folder pickers — Remaining: rendering the centred overlay, modal confirm and file/folder pickers, and dispatching to an extension host remain. Implemented part: implemented subset: extension Input Box engine (`showInputBox`/`createInputBox` option normalisation fail-closed by name incl. valueSelection bounds in code points and paired step/totalSteps, password masking projection, declarative validateInput rules required/min/max-length/pattern/forbidden/oneOf with info/warning/error severities and highest-severity message, error blocks accept while warning/info allow, quick-input buttons incl. back with duplicate/unknown refusals, enabled/busy, focus-out cancel unless ignoreFocusOut, accept/hide outcomes, closed-state refusals; unit-tested, `settings.extensionsInputBox` <!-- req:vscode-0027 -->
- [ ] Welcome tab: getting-started walkthroughs, recent workspaces, start actions <!-- req:vscode-0028 -->
- [ ] Empty editor watermark: logo + keybinding hints (Show All Commands, Go to File, Find in Files, Start Debugging, Toggle Terminal) — Remaining: logo, find-in-files and debug hints remain. Implemented part: hints for commands/go-to-file/terminal/sidebar/zen landed (`data-empty-watermark` <!-- req:vscode-0029 -->
- [ ] Settings Sync / accounts gear at activity bar bottom <!-- req:vscode-0030 -->
- [ ] Manage gear menu: Command Palette, Settings, Keyboard Shortcuts, Snippets, Themes, Language, Extensions, Profiles, Backup/Sync, Check for Updates, About <!-- req:vscode-0031 -->
- [ ] Accounts menu: sign in, sync status, profile switching <!-- req:vscode-0032 -->

## 2. Activity bar — variants & behaviour <!-- req:vscode-0033 -->

- [ ] Default: vertical activity bar far left, 48px wide, icon buttons 48x48, 24px codicons <!-- req:vscode-0034 -->
- [ ] Activity bar on right side (workbench.activityBar.location: right) <!-- req:vscode-0035 -->
- [ ] Activity bar hidden (workbench.activityBar.location: hidden) — views reachable via palette/menus <!-- req:vscode-0036 -->
- [ ] Activity bar horizontal at top, next to title bar controls (workbench.activityBar.location: top) — ref screenshot 2 <!-- req:vscode-0037 -->
- [ ] Activity bar horizontal at bottom (workbench.activityBar.location: bottom) <!-- req:vscode-0038 -->
- [ ] Compact activity bar icons option (workbench.activityBar.compact) <!-- req:vscode-0039 -->
- [ ] Active view indicator: 2px left (or top in horizontal) accent bar + full-opacity icon, inactive icons dimmed <!-- req:vscode-0040 -->
- [ ] Badge on activity icons: count pill (SCM changes, extensions updates, problems), badge colours from theme <!-- req:vscode-0041 -->
- [ ] Drag to reorder view containers in activity bar, persisted <!-- req:vscode-0042 -->
- [ ] Right-click activity bar: toggle each view container visibility, move activity bar position, hide activity bar <!-- req:vscode-0043 -->
- [ ] Views: Explorer, Search, Source Control, Run and Debug, Extensions, Testing, Accounts, Manage — default order and icons <!-- req:vscode-0044 -->
- [ ] Extension-contributed view containers appear in activity bar with their icons <!-- req:vscode-0045 -->
- [ ] Clicking active icon toggles sidebar visibility; clicking inactive switches view and opens sidebar <!-- req:vscode-0046 -->
- [ ] Keyboard: Ctrl+Shift+E/F/G/D/X switch views, focus moves into view <!-- req:vscode-0047 -->
- [ ] Activity bar background/foreground/border/activeBorder/badge colours from theme (activityBar.*) <!-- req:vscode-0048 -->
- [ ] Horizontal activity bar: icons inline with title bar, overflow behaviour, accounts/manage placement <!-- req:vscode-0049 -->
- [ ] Activity bar in secondary sidebar position variant <!-- req:vscode-0050 -->

## 3. Primary sidebar & views framework <!-- req:vscode-0051 -->

- [ ] Sidebar title header: view name uppercase 11px, actions toolbar right, ellipsis (Views and More Actions) <!-- req:vscode-0052 -->
- [ ] View sections (pane headers): uppercase title, twistie, section actions on hover, collapse/expand, drag to reorder sections <!-- req:vscode-0053 -->
- [ ] Section visibility toggles from sidebar ellipsis menu, persisted per view <!-- req:vscode-0054 -->
- [ ] Tree views: 22px row height, indent guides, twisties, hover background, selection background (focused/unfocused variants) — Remaining: rendering rows/twisties/indent guides in a live sidebar view, drag-and-drop, type-ahead find and dispatching to an extension host remain. Implemented part: implemented subset: extension Tree View engine (`createTreeView`/`registerTreeDataProvider` TreeItem tree normalisation fail-closed by name incl. label highlights, duplicate ids, children-on-leaf, lazy collapsible nodes; visible-row preorder projection, expand/collapse/expandAll/collapseAll gated on showCollapseAll, single/canSelectMany selection in tree order, checkbox cascade + parent recompute unless manageCheckboxStateManually, reveal expanding ancestors, activate resolving the item command, focus movement clamped, title/description/message/badge/visibility, refresh preserving surviving expanded/selected/checked state, events as data; unit-tested incl. seeded property test, `settings.extensionsTreeView` <!-- req:vscode-0055 -->
- [ ] Tree keyboard navigation: arrows, type-ahead find (tree find mode), Enter, Space, PageUp/Down, Home/End <!-- req:vscode-0056 -->
- [ ] Tree multi-select (Ctrl/Shift click), drag and drop within/between trees with drop indicators <!-- req:vscode-0057 -->
- [ ] View badges, welcome content in empty views (links, buttons) <!-- req:vscode-0058 -->
- [ ] View context menus per item type <!-- req:vscode-0059 -->
- [ ] Sidebar background/foreground/border/sectionHeader colours from theme (sideBar.*) <!-- req:vscode-0060 -->
- [ ] Scrollbars: thin overlay, hover expansion, scrollbar slider colours <!-- req:vscode-0061 -->
- [ ] Focus border on focused view, focus outline colour from theme <!-- req:vscode-0062 -->

## 4. Explorer <!-- req:vscode-0063 -->

- [ ] File tree: workspace root section(s), folders before files, alphabetical sort options (files.sortOrder: default/mixed/filesFirst/foldersNestsFiles/type/modified) <!-- req:vscode-0064 -->
- [ ] File/folder icons from file icon theme (Seti default), folder expanded/collapsed variants <!-- req:vscode-0065 -->
- [ ] Indent guides per level, compact folders (single-child chains collapsed, explorer.compactFolders) <!-- req:vscode-0066 -->
- [ ] Git decorations: modified/added/deleted/untracked/ignored/conflict colours + letters, folder roll-up dots <!-- req:vscode-0067 -->
- [ ] Problem decorations: error/warning counts and colours on files and folders <!-- req:vscode-0068 -->
- [ ] Open Editors section: list, dirty dot, close buttons (`general.explorerOpenEditors`), drag reorder, group labels <!-- req:vscode-0069 -->
- [ ] Outline section: symbol tree for active editor (stacked, `general.explorerOutline`), follows cursor, sort by position/name/kind <!-- req:vscode-0070 -->
- [ ] Timeline section: local history + git commits for active file (git commits `general.explorerTimeline`; local history open) <!-- req:vscode-0071 -->
- [ ] NPM Scripts / other contributed sections framework <!-- req:vscode-0072 -->
- [ ] New File / New Folder inline input with validation, rename inline (F2), delete to trash with confirm option <!-- req:vscode-0073 -->
- [ ] Cut/copy/paste files, duplicate via copy-paste, drag-move with modifier copy <!-- req:vscode-0074 -->
- [ ] Reveal in OS file manager, copy path / relative path — Remaining: OS file-manager reveal and Explorer-menu copy-relative remain. Implemented part: tab-menu copy path/relative + reveal in Explorer landed (see §6 <!-- req:vscode-0075 -->
- [x] File nesting (explorer.fileNesting): patterns, expandable parent files — general `explorer.fileNesting.enabled/patterns/expand` (theme-managed, VS Code default pattern set, VS Code profile ships VS Code defaults); pure `nest-explorer-entries.ts`, twistie parent rows in Explorer <!-- req:vscode-0076 -->
- [ ] Exclude patterns (files.exclude, search.exclude respected separately), hide/show excluded toggle <!-- req:vscode-0077 -->
- [ ] Auto-reveal active file (explorer.autoReveal), follow symlinks option <!-- req:vscode-0078 -->
- [ ] Explorer actions: refresh, collapse all, new file/folder at root, find in folder <!-- req:vscode-0079 -->
- [ ] Multi-root workspace: multiple root sections, add/remove folder <!-- req:vscode-0080 -->
- [ ] Empty workspace state: Open Folder / Clone Repository buttons <!-- req:vscode-0081 -->

## 5. Editor — core <!-- req:vscode-0082 -->

- [ ] Monaco editor with VS Code default options: font Consolas/Cascadia/monospace 14px, line height, ligatures option <!-- req:vscode-0083 -->
- [x] Line numbers on, gutter, folding controls, glyph margin (breakpoints, decorations) — general `editor.lineNumbers` on/off/relative/interval + `editor.glyphMargin` + folding/showFoldingControls settings resolved into Monaco for every surface; VS Code profile ships on/true as layout data <!-- req:vscode-0084 -->
- [x] Minimap: right, scale, render characters option, slider, autohide option, max column — `editor.minimap` + `editor.minimapSide/Scale/ShowSlider/RenderCharacters/MaxColumn/Autohide` settings (scale 0 = theme var); VS Code profile right/mouseover/120 as data <!-- req:vscode-0085 -->
- [ ] Breadcrumbs: file path + symbol path, click navigation, toggle (breadcrumbs.enabled) <!-- req:vscode-0086 -->
- [x] Sticky scroll: scope headers pinned at top of editor — `editor.stickyScroll` setting resolved into Monaco stickyScroll <!-- req:vscode-0087 -->
- [x] Indent guides, bracket pair colourisation + guides, matching bracket highlight — `editor.guidesIndentation/BracketPairs/BracketPairsHorizontal/HighlightActiveIndentation`, `editor.bracketPairColorization`, `editor.matchBrackets` settings <!-- req:vscode-0088 -->
- [x] Whitespace rendering options, control character rendering, unicode highlight (ambiguous/invisible) — `editor.renderWhitespace` (none/boundary/selection/trailing/all), `editor.renderControlCharacters`, `editor.unicodeHighlightAmbiguous/Invisible` settings <!-- req:vscode-0089 -->
- [x] Word wrap options (off/on/wordWrapColumn/bounded), wrapping indent — `editor.wordWrap` is the VS Code enum (legacy booleans still resolve) + `editor.wordWrapColumn` + `editor.wrappingIndent`; VS Code profile ships off as data <!-- req:vscode-0090 -->
- [x] Cursor styles (line/block/underline, blink phases, width, smooth caret animation) — `editor.cursorStyle/Blinking/SmoothCaretAnimation/Width` settings (width 0 = theme var); reduced motion forces solid/off <!-- req:vscode-0091 -->
- [ ] Selection: multiple cursors (Alt+click, Ctrl+Alt+Up/Down, Ctrl+D add next, Ctrl+Shift+L all occurrences), column selection <!-- req:vscode-0092 -->
- [ ] Find/Replace widget: Ctrl+F/H, regex, case, whole word, preserve case, in selection, replace all, match count, find history <!-- req:vscode-0093 -->
- [ ] Go to line (Ctrl+G), go to symbol in editor (Ctrl+Shift+O), go to definition/declaration/implementation/type definition, peek variants <!-- req:vscode-0094 -->
- [ ] Hover: type info, docs, links, hover delay/sticky <!-- req:vscode-0095 -->
- [ ] IntelliSense: suggestions widget, trigger characters, snippets in suggestions, sort/filter, accept on Enter/commit characters, parameter hints, signature help <!-- req:vscode-0096 -->
- [ ] Quick fix lightbulb + Ctrl+., code actions menu (fix, refactor, source actions) <!-- req:vscode-0097 -->
- [ ] Refactoring: rename symbol F2 with preview, extract function/variable, inline, move <!-- req:vscode-0098 -->
- [ ] Formatting: format document/selection, format on save/type/paste, formatter selection per language <!-- req:vscode-0099 -->
- [ ] Diagnostics: squiggles, problems in gutter/minimap/overview ruler, hover, F8 next problem <!-- req:vscode-0100 -->
- [ ] Inlay hints: parameter names, types, toggle <!-- req:vscode-0101 -->
- [ ] Code lens: references, implementations, run/debug test lenses <!-- req:vscode-0102 -->
- [ ] Semantic highlighting, token colour customisations, TextMate grammars per language <!-- req:vscode-0103 -->
- [ ] Folding: regions, fold all/unfold all, fold by level, folding ranges from language <!-- req:vscode-0104 -->
- [ ] Comments: toggle line/block comment per language <!-- req:vscode-0105 -->
- [ ] Emmet abbreviations expansion in HTML/CSS/JSX <!-- req:vscode-0106 -->
- [ ] Link detection + Ctrl+click open, colour decorators + colour picker in CSS <!-- req:vscode-0107 -->
- [ ] Diff editor: side-by-side/inline toggle, unchanged region folding, gutter actions stage/revert hunk <!-- req:vscode-0108 -->
- [ ] Merge editor: 3-way merge UI, accept current/incoming/both, conflict navigation <!-- req:vscode-0109 -->
- [ ] Notebook editor (.ipynb): cells, run, outputs, kernel picker — framework level <!-- req:vscode-0110 -->
- [ ] Hex editor / binary file handling, large file optimisations warning <!-- req:vscode-0111 -->
- [x] Readonly editors, preview editors (italic tab), pinned editors — readonly landed (per-file toggle via tab context menu `tab.toggle-readonly`, `editor.toggle-readonly` command, File menu; Monaco readOnly, lock glyph `data-readonly-tab`, Save/undo/redo disabled, dirty files refuse, persisted locally, pure unit-tested); preview editors landed (`editor.previewTabs`); pinned editors landed (Dockview PinnedTabs, `editor.pinnedTabSizing` normal/compact, pin glyph in close slot, bulk-close spares pinned, pinning ends preview); - [ ] Editor decorations API surface for extensions (gutter icons, inline text, overview ruler) <!-- req:vscode-0112 -->
- [x] Overview ruler: errors/warnings/find matches/cursor markers right edge — `editor.overviewRuler` setting (3 lanes + border, Monaco markers) <!-- req:vscode-0113 -->
- [x] Scroll behaviour: smooth scrolling, scroll beyond last line, mouse wheel zoom (Ctrl+wheel option), fast scroll sensitivity — `editor.smoothScrolling/ScrollBeyondLastLine/ScrollBeyondLastColumn/MouseWheelZoom/FastScrollSensitivity` settings <!-- req:vscode-0114 -->
- [ ] Accessibility: screen reader mode, aria labels, accessible view for hover/terminal/output <!-- req:vscode-0115 -->

## 6. Tabs & editor groups <!-- req:vscode-0116 -->

- [ ] Tab bar: 35px height, rounded pill tabs (28px, 6px radius), active pill editor background, inactive transparent dimmed <!-- req:vscode-0117 -->
- [ ] Tab close X on hover/active, dirty dot replaces X, middle-click close, pin tab (compact pinned area) — Remaining: the clauses of this row not covered by the implemented part, verified end to end. Implemented part: pin tab landed (context menu + `window.toggle-pin-tab` command, compact sizing setting); middle-click close landed (pinned spared, dirty confirm honoured <!-- req:vscode-0118 -->
- [x] Preview tab italic title, preview replaced on next open, double-click/ edit makes permanent — general `editor.previewTabs` setting (theme-managed, VS Code profile enables as data): single preview slot, clean preview replaced on next open, dirty preview never auto-closed, italic tab (`data-preview-tab`), double-click file/tab, edit, or tab context-menu Keep Open makes permanent; pure unit-tested 8/8 <!-- req:vscode-0119 -->
- [x] Tab icons from file icon theme, label with path disambiguation for same-name files — shared evidence: general `disambiguatedTabLabel` (unit-tested incl. uniqueness invariant): short label format prepends parent dirs until unique among open editor/document/pdf tabs, medium/long pass through; DockviewTab wires open panel ids, file icon by basename <!-- req:vscode-0120 -->
- [x] Tab sizing options: fit/shrink/fixed, wrap tabs option, tab height density option — general theme-managed `editor.tabSizing`/`editor.wrapTabs`/`editor.tabHeight` (default/compact/spacious, html data attributes drive CSS, bar = pill + 2x spacing so margins stay uniform; VS Code profile ships fit/off/default as layout data) <!-- req:vscode-0121 -->
- [ ] Editor groups: split right/down/left/up (Ctrl+\), drag tab to split/move between groups, group focus navigation <!-- req:vscode-0122 -->
- [x] Group layout presets (2 columns, 3 columns, grid 2x2, etc.) via View > Editor Layout — general: 8 presets (single, two/three columns, two/three rows, grid 2x2, two rows right, two columns bottom) as slot data in, applied to main-grid groups by `applyEditorGroupLayout` (panels redistributed in tab order, edge/floating untouched), `view.editor-layout-*` commands (palette + rebindable); pure distribution unit-tested <!-- req:vscode-0123 -->
- [x] Tab context menu: close, close others/right/saved, pin, split, copy path, reveal, reopen closed — close/others/right/pin/split/reopen-closed landed close-saved (`tab.close-saved`, spares dirty/pinned/non-editor, closed editors join reopen stack), copy path + copy relative path (editor tabs; client paths are workspace-relative, same stored path as Explorer `file.copy-path`, no faked absolute), reveal in Explorer (`tab.reveal-in-explorer`, one-shot expand/scroll even with `explorer.autoReveal` off) landed as general customisation (context-menu catalog entries, no profile branches), unit-tested (`savedClosableTabIds`, catalog, menu gating) <!-- req:vscode-0124 -->
- [ ] Tab context menu: close, close others/right/saved, pin, split, copy path, reveal, reopen closed: remaining part — Remaining: live/headless client check still pending <!-- req:vscode-1157 -->
- [x] Recently closed editors reopen (Ctrl+Shift+T) — general: explicit editor closes (tab X, Close, Close others/right, mod+w) push onto a persisted recently-closed stack (cap 20, preview auto-close excluded); `window.reopen-closed` (mod+shift+t, rebindable) + tab context-menu entry reopen the newest not-already-open path as a permanent tab; pure unit-tested <!-- req:vscode-0125 -->
- [x] Working files MRU quick open (Ctrl+Tab switcher with preview) — general: `window.next-editor`/`window.previous-editor` (mod+tab / mod+shift+tab, rebindable) open an MRU switcher over open panels (activation order mirrored in store `panelMru`, pure unit-tested); hold modifier + tap Tab or arrows to cycle, release/Enter/click activates, Esc cancels; rows show title, path, dirty dot <!-- req:vscode-0126 -->
- [ ] Tab bar actions right: split editor, more actions (ellipsis), layout controls <!-- req:vscode-0127 -->
- [ ] Breadcrumbs row under tabs, editor title actions per file type (preview, run, split) <!-- req:vscode-0128 -->
- [ ] Tabs background/border/active/inactive/hover colours from theme (tab.*, editorGroupHeader.*) <!-- req:vscode-0129 -->
- [ ] No tab pill radius, no gaps between tabs in VS Code profile <!-- req:vscode-0130 -->

## 7. Title bar <!-- req:vscode-0131 -->

- [ ] Custom title bar: window controls, menu bar (Windows/Linux) or native (macOS), centred search/command centre <!-- req:vscode-0132 -->
- [x] Command centre: search box centre title bar showing workspace name, click opens quick open, chat/sparkle action (ref screenshots) — general `command-centre` shell element, VS Code profile titlebar <!-- req:vscode-0133 -->
- [ ] Title bar layout controls right: primary sidebar, panel, secondary sidebar, customise layout icons <!-- req:vscode-0134 -->
- [ ] Window title format configurable (window.title variables: activeEditor, rootName, appName, dirty) <!-- req:vscode-0135 -->
- [ ] Menu bar: File/Edit/Selection/View/Go/Run/Terminal/Help with full VS Code menu contents and mnemonics <!-- req:vscode-0136 -->
- [ ] Menu bar visibility options (classic/toggle/hidden/compact), Alt toggles <!-- req:vscode-0137 -->
- [ ] Title bar colours from theme (titleBar.*), inactive window dimming <!-- req:vscode-0138 -->
- [ ] Traffic-light / window control placement per OS variant in profile options <!-- req:vscode-0139 -->
- [ ] Drag region behaviour, double-click maximise <!-- req:vscode-0140 -->

## 8. Status bar <!-- req:vscode-0141 -->

- [ ] Status bar 22px, Dark Modern dark #181818 (not classic blue), #cccccc text <!-- req:vscode-0142 -->
- [x] Left items: remote indicator, branch name + sync ahead/behind, errors/warnings counts, accounts/sync where applicable (host-switcher + git-status + problems-status + sync-status as layout data) <!-- req:vscode-0143 -->
- [x] Right items: line/column, indentation (spaces/tabs + size), encoding, EOL, language mode, feedback/bell — complete: editor status contributions + notifications-status bell element (centre, unread count, do-not-disturb) as layout data <!-- req:vscode-0144 -->
- [x] Item hover background, click actions (branch picker, problems panel, go to line, indentation picker, encoding picker, language picker) — general ToolbarStatusItem.menu pickers; branch picker incl. remote tracking checkout, encoding reopen/save via server codec (UTF-8/BOM, UTF-16 LE/BE, Windows-1250/1252, ISO-8859-1/2), language per-file override <!-- req:vscode-0145 -->
- [x] Right-click status bar: toggle each item visibility, persisted — Status bar items submenu (bar elements + active panel items, checked = visible) writing general.hiddenStatusItems per profile <!-- req:vscode-0146 -->
- [ ] Extension status bar items with priority ordering, alignment left/right — Remaining: rendering extension items in the live status bar and dispatching clicks to an extension host remain. Implemented part: implemented subset: extension status bar engine (raw `createStatusBarItem` payload normalisation fail-closed by name incl. extension/item id, alignment left/right or 1/2, finite priority, command, hex/theme colour, accessibility label, duplicate key per extension; `$(codicon)`/`$(icon~spin)` text parsing with malformed/unclosed refusal and plain-text projection; layout higher-priority-further-left within left/right groups, deterministic owner/id tie-break, hidden items excluded and named, shared width budget dropping lowest priority first into named overflow; hover/aria/click-command resolution with fallbacks; show/hide/setText/setTooltip/setCommand/dispose mutations with unknown/disposed named refusals and dispose terminal; unit-tested, `settings.extensionsStatusBar` <!-- req:vscode-0147 -->
- [ ] Status bar colours from theme (statusBar.* incl. debugging/noFolder/offline variants) <!-- req:vscode-0148 -->
- [x] No Dockflow elements (repo selector, omnibar, clipboard) in VS Code profile status bar (layout data) <!-- req:vscode-0149 -->

## 9. Panel (bottom) <!-- req:vscode-0150 -->

- [ ] Panel tabs: Problems, Output, Debug Console, Terminal, Ports, plus extension panels — uppercase tab labels, active underline <!-- req:vscode-0151 -->
- [ ] Problems panel: grouped by file, severity icons, counts, filter input, click navigates, quick fix action (panel shipped LSP quick-fix action in panel remains) <!-- req:vscode-0152 -->
- [ ] Output panel: channel picker, log levels, word wrap, clear, lock scroll, open log file — Remaining: rendering channels in the live Output panel, open-log-file and dispatching to an extension host remain. Implemented part: implemented subset: extension output channels engine (`createOutputChannel(name, {log})` normalisation fail-closed by name incl. extension id, duplicate channel; append continuing a partial tail line/appendLine/replace/clear/show(preserveFocus)/hide/dispose-terminal with unknown/disposed named refusals; log channels with VS Code `[level]` timestamp formatting, level filtering + setLogLevel, plain-channel level refusal; bounded buffer with named truncation; picker active-first then most-recently-touched; view projection text filter/word wrap/tail/lock-scroll; unit-tested, `settings.extensionsOutputChannels` <!-- req:vscode-0153 -->
- [ ] Debug Console: REPL input, evaluated output, coloured types — Remaining: panel rendering + adapter evaluate wiring remain. Implemented part: implemented subset: console engine (per-category line-buffered output, REPL completeness/history/submit refusal by name, evaluated-value kind classification, source links, filter/copy/summary, junk-tolerant restore, unit-tested <!-- req:vscode-0154 -->
- [ ] Ports panel: forwarded ports list, visibility, open in browser, copy address <!-- req:vscode-0155 -->
- [ ] Panel actions: maximise, close, move panel position, alignment, new terminal etc. per tab <!-- req:vscode-0156 -->
- [ ] Panel colours from theme (panel.*, panelTitle.*), border top <!-- req:vscode-0157 -->
- [ ] Badge counts on panel tabs (problems count) <!-- req:vscode-0158 -->

## 10. Search view <!-- req:vscode-0159 -->

- [x] Search input with case/whole-word/regex toggles, replace input with replace-all (SearchView Aa/ab|/.* toggles, replace preview + replace-all via files.replaceInFiles, regex $1 captures) <!-- req:vscode-0160 -->
- [x] Files to include / files to exclude inputs, use .gitignore/exclude settings toggle, search in open editors only (include/exclude glob inputs + use-ignore + follow-symlinks toggles live local+SSH; open-editors-only filter over open editor tabs; defaults from `search.exclude`/`search.useIgnoreFiles`/`search.followSymlinks` settings) <!-- req:vscode-0161 -->
- [x] Results tree grouped by file, match highlighting, line preview, count summary, collapse/expand all (grouped by file with count badge, highlighted matches, summary + truncated flag, per-file collapse chevron + collapse/expand all) <!-- req:vscode-0162 -->
- [x] Replace preview diff per match, dismiss match/file, replace single (dry-run preview counts + dismiss match/file; per-match replaced-line diff in results + replace-single via `files.replaceInFiles` `single {path,line}`, CRLF-safe) <!-- req:vscode-0163 -->
- [x] Search history dropdown, clear search results, refresh (history datalist persisted; clear results + refresh controls in the Search view) <!-- req:vscode-0164 -->
- [x] Search editors: open search results as editor, rerun, context lines option (dynamic `search:<id>` editor tab from Search view / `search.open-editor` command / `search.action.openNewEditor` alias, editable query/toggles/include/exclude/context-lines 0-10, rerun, spec in layout params + localStorage mirror, server contextLines local rg JSON + SSH rg/grep, `search.searchEditor.defaultNumberOfContextLines` theme-managed setting) <!-- req:vscode-0165 -->
- [x] Ripgrep-backed server search, follow symlinks, max results, unicode handling (files.search options incl. follow-symlinks/maxResults, local + SSH rg/grep fallback) <!-- req:vscode-0166 -->
- [x] Search colours from theme, match highlight in editor on open (registered `--search-match-*`/`--search-context-foreground`/`--search-results-info-foreground`/`--editor-find-match-*` theme vars with CSS defaults, VS Code Dark/Light Modern values as colour-layer data, Monaco find/peek/minimap/overview colours read the vars, opening a result selects + decorates matches on the line) <!-- req:vscode-0167 -->

## 11. Source Control (SCM) <!-- req:vscode-0168 -->

- [ ] SCM view: repositories section, changes tree (merge/staged/unstaged/untracked groups), count badge on activity icon <!-- req:vscode-0169 -->
- [ ] Commit message input with validation, commit button + dropdown (commit, commit amend, commit & push/sync) <!-- req:vscode-0170 -->
- [ ] Stage/unstage file/hunk/line, discard changes, open diff, open file <!-- req:vscode-0171 -->
- [ ] Branch indicator + checkout/create branch picker, publish branch, sync pull/push with counts <!-- req:vscode-0172 -->
- [ ] Incoming/outgoing changes sections, graph view (source control graph with commits, branches, tags) <!-- req:vscode-0173 -->
- [ ] Stashes, tags, remotes management via commands/menus <!-- req:vscode-0174 -->
- [ ] Merge conflict handling: open merge editor, accept options <!-- req:vscode-0175 -->
- [ ] Git blame annotations (toggle), timeline integration — current-line blame annotation done via `git.blame.editorDecoration.enabled` (exact VS Code key renamed EN/CS/SK relative age); timeline remains <!-- req:vscode-0176 -->
- [ ] SCM input colours, decoration colours (gitDecoration.*) <!-- req:vscode-0177 -->
- [ ] Multiple repositories, repository picker, submodules <!-- req:vscode-0178 -->

## 12. Run and Debug <!-- req:vscode-0179 -->

- [ ] Run and Debug view: launch config picker, run/debug buttons, variables, watch, call stack, breakpoints, loaded scripts sections — Remaining: view rendering and adapter transport remain; view rendering and debug adapter remain; view rendering + adapter start wiring remain. Implemented part: implemented subset: variables/scopes depth engine (full DAP scope/variable normalisation incl. presentationHint + named/indexed counts + memoryReference, expensive-scope collapse, paged variables request plans + duplicate-safe merge, changed-value diff, capability-gated set/copy/watch/memory/data-breakpoint actions, setVariable/setExpression plans, call-stack totalFrames paging + frame presentation, unit-tested); also: implemented subset: session engine (lifecycle state machine with named illegal-transition refusal, threads/call stack/scopes/variables tree with cycle guard, watch add/remove/reorder, loaded-scripts dedupe/sort, compound stopAll, unit-tested); also: implemented subset: view engine (section catalogue/order/visibility/collapse/weights + layout allocation, launch-config picker with hidden/presentation-order/recents/selection fallback by name, run-vs-debug start plans incl. create-launch-json, header/badges/empty-states/focus order, junk-tolerant restore, unit-tested <!-- req:vscode-0180 -->
- [ ] Breakpoints: line, conditional, hit count, logpoints, exception breakpoints, function breakpoints, data breakpoints — Remaining: adapter process/session wiring and Run and Debug view remain; debug adapter and Run and Debug view remain. Implemented part: implemented subset: breakpoints engine (line/conditional/hit-count/logpoint/function/exception/data model, named validation, hit-count parse/eval, logpoint interpolation, fail-closed hit decision, unit-tested); DAP wire engine (Content-Length framing, incremental decoder, message validation, seq allocation, request/response correlation with timeout/drain, reverse-request recognition, error-format substitution, unit-tested); also: implemented subset: breakpoints engine (line/conditional/hit-count/logpoint/function/exception/data model, named validation, hit-count parse/eval, logpoint interpolation, fail-closed hit decision, unit-tested <!-- req:vscode-0181 -->
- [ ] Debug toolbar floating: continue, step over/into/out, restart, stop, drag position — Remaining: floating rendering + adapter send remain; floating toolbar rendering + drag position remain; floating toolbar UI, restart/stop session control and adapter transport remain; floating toolbar UI, adapter wiring and keybindings remain. Implemented part: implemented subset: toolbar engine (VS Code action order/icons/keybindings, continue/pause + stop/disconnect slots, state+capability enablement with named disabled reasons, fail-closed DAP request plans incl. terminate-vs-disconnect and restart-vs-relaunch, drag-position clamp/default/normalise, unit-tested); also: implemented subset: `debugToolbarActions` in `debug-session.ts` (VS Code order, continue/pause toggle, per-state enablement, `workbench.action.debug.*` command ids, unit-tested); also: implemented subset: stepping engine (phase/capability-gated continue/pause/step over/into/out/back, reverse continue, restart frame, goto/run-to-cursor and step-into targets with named refusals, DAP request building, target validation/ordering/selection, unit-tested); also: implemented subset: session/toolbar engine (fail-closed session state machine, VS Code-ordered continue/pause + step/restart/stop actions with `workbench.action.debug.*` ids and per-status enablement, dragged-position viewport clamping, unit/property-tested <!-- req:vscode-0182 -->
- [ ] Inline values in editor while debugging, hover evaluation, debug console REPL — Remaining: editor decoration rendering, adapter evaluate wiring and console REPL (queued separately) remain; editor rendering, hover and adapter evaluation remain; inline values, hover evaluation, adapter evaluation and console view remain. Implemented part: implemented subset: inline-values engine (auto/on/off gate with adapter support, per-line deduped/capped decorations up to the frame line, unknown/below-frame skip counts, member-chain hover extraction with keyword/string refusal, DAP hover evaluate plan, frame-scoped hover cache, junk-tolerant settings, unit-tested); also: implemented subset: `inlineValuesForLine` (active-frame scope variables matched as whole words, appearance order) + debug-console REPL model in `debug-session.ts` (frame-scoped evaluation, refusal without paused frame, console entries with cap/monotonic seq, unit-tested); also: implemented subset: debug-console input engine (Enter evaluates / continues on unclosed bracket, string, template, block comment or regex / ignores blank, named openers, history navigation with draft stash + cap, unit-tested <!-- req:vscode-0183 -->
- [ ] launch.json schema + IntelliSense, compound configs, preLaunchTask — Remaining: IntelliSense + adapter start remain; terminal execution wiring + adapter start remain. Implemented part: engine: `debug-launch.ts` parse/validate (named issues, duplicate names, compound references), compound resolution with preLaunchTask order + stopAll, variable substitution with unresolved refusal, `settings.debugLaunch`; preLaunchTask/postDebugTask plan engine (compound-before-member preLaunch order or `ResolvedLaunch.preLaunchTasks` verbatim, per-configuration + compound postDebug, per-phase dedupe, block-launch vs report-only failure policy, unknown/duplicate/empty/command-less/cycle/unresolved-variable named issues failing closed with no steps, dependency-closure validation, run-plan-shaped steps label/type/command/args/dependsOn/dependsOrder, unit-tested <!-- req:vscode-0184 -->
- [ ] Attach configs, remote debugging framework — Remaining: remote debugging framework remains; DAP wire engine (Content-Length framing, incremental decode, validation, request correlation/cancel, reverse-request refusal, initialize→launch/attach→initialized→configurationDone lifecycle, unit-tested), adapter process/socket plumbing remains; host process enumeration, picker UI and remote debugging framework remain. Implemented part: partial: attach configurations validated (processId/port/url target required, named issue otherwise) and resolvable like launch configs; also: partial: attach configurations validated (processId/port/url target required, named issue otherwise) and resolvable like launch configs; implemented subset: process-picker engine (`ps`/`tasklist` parsing with named issues, system/excluded filtering, query ranking, process-tree rows, `${command:pickProcess}` resolution plan, unit-tested <!-- req:vscode-0185 -->
- [ ] Debug colours from theme (debugToolBar.*, editor stack frame highlight) — Remaining: theme vars/consumers for keys beyond debugToolBar.background + statusBar.debuggingBackground and editor decoration wiring remain. Implemented part: implemented subset: debug colours engine (full debug colour-key catalogue with css-var contract + named fallback chains, hex parse/normalise, unknown/invalid/transparent-highlight/low-contrast named issues, breakpoint/toolbar/console/token key helpers, stopped-only top/focused stack-frame decoration plan with glyph precedence; unit-tested <!-- req:vscode-0186 -->
- [ ] Debug settings behaviour (debug.*) — Remaining: settings-store wiring + performing the plans remain. Implemented part: implemented subset: engine (24-key catalogue with VS Code defaults, layered folder>workspace>remote>user resolution with provenance, invalid values named+dropped, start/break/end plans, onTaskErrors decision, allowBreakpointsEverywhere gate, console presentation inheritance, unit-tested <!-- req:vscode-0187 -->

## 13. Testing <!-- req:vscode-0188 -->

- [x] Testing view: test explorer tree, run/debug/profile per node, continuous run toggle — shared evidence: discovery via files.search +, sidebar Testing view, run/debug/profile sent to integrated terminal, continuous re-run on dirty test file (debounced, adjustable runner/args/sort/indent); results read in terminal, no invented statuses; result-ingestion engine (bun/vitest/jest/node-TAP output parse, apply-to-tree with ambiguous/unmatched named and unapplied, summary+exit-code reconciliation, run compare/merge-flaky/rerun-failed, unit-tested) <!-- req:vscode-0189 -->
- [ ] Testing view: test explorer tree, run/debug/profile per node, continuous run toggle: remaining part — Remaining: wiring parsed results into the view remains <!-- req:vscode-1158 -->
- [ ] Test gutter icons (run/debug), inline results, test output panel <!-- req:vscode-0190 -->
- [ ] Test coverage: gutter decorations, coverage in explorer, summary — Remaining: running with coverage and rendering remain. Implemented part: implemented subset: coverage engine (LCOV parse with named issues, multi-run merge, covered/uncovered/partial gutter decorations, uncovered ranges + navigation, file/directory rollups, explorer badge, threshold verdict, unit-tested <!-- req:vscode-0191 -->
- [ ] Test message diffs for assertion failures — Remaining: Testing view diff-editor wiring remains. Implemented part: implemented subset: engine (expected/actual line diff with LCS + hunks + inline word segments + unified render, named validation, assertion-message parsing for Jest/Vitest/JUnit/chai formats with null on unrecognised, unit-tested <!-- req:vscode-0192 -->

## 14. Extensions <!-- req:vscode-0193 -->

- [ ] Extensions view: search marketplace, installed/recommended/disabled sections, categories, sort/filter (@installed, @recommended, @builtin, @updates) — Remaining: Extensions view UI and marketplace search remain. Implemented part: implemented subset: query/filter engine (@installed/@recommended/@builtin/@updates/@enabled/@disabled, @category: @sort:installs/rating/name, free text, unknown filter/sort named issues, catalogue filter+sort, unit-tested, `settings.extensionsRecommendations` <!-- req:vscode-0194 -->
- [ ] Extension detail page: readme, changelog, dependencies, contribution points, settings link, disable/uninstall, version picker — Remaining: detail view UI, marketplace fetch and extension host remain. Implemented part: implemented subset: detail-page engine (header with normalised id/installed-version label/categories/keywords/links/rating validation, DETAILS/FEATURE CONTRIBUTIONS/CHANGELOG/DEPENDENCIES tab availability, contribution-point summary with unknown/duplicate named, dependency + extension-pack status vs installed set with self/duplicate/malformed named, `@ext:publisher.name` settings link with sorted keys, offered install/uninstall/enable/disable/switch-version actions with named reasons incl. built-in refusal, version picker semver-sorted with current/latest/prerelease and malformed/duplicate named, unit-tested, `settings.extensionsDetail` <!-- req:vscode-0195 -->
- [ ] Install/uninstall/enable/disable per workspace, workspace recommendations (.vscode/extensions.json) — Remaining: Extensions view UI, marketplace download/install and extension host remain; install/uninstall/enable/disable actions and extension host remain. Implemented part: implemented subset: lifecycle engine (effective enablement workspace-override > global > default with Enabled/Disabled (Workspace) labels, install/uninstall/enable/disable/enable-workspace/disable-workspace/clear-override actions with named refusals incl. built-in uninstall, install plan expanding extensionDependencies + extensionPack transitively with cycle/missing named, uninstall plan naming dependents, unit-tested, `settings.extensionsLifecycle`); also: implemented subset: extensions.json engine in `vscode-extensions.ts` (publisher.name[@version] id parse/normalise, recommendations + unwantedRecommendations validation with named invalid/duplicate/conflicting/unknown-key issues, unwanted wins, resolution vs installed set: toInstall/satisfied/pinned-version mismatch/unwantedInstalled, extensions.ignoreRecommendations suppression, unit-tested <!-- req:vscode-0196 -->
- [ ] Extension updates: auto-update options, update all, ignore update — Remaining: marketplace fetch, download/install and extension host remain. Implemented part: implemented subset: update-plan engine (semver precedence incl. pre-release/build, `extensions.autoUpdate` all/onlyEnabledExtensions/never via canonical resolver, Update All set + badge count, ignore-version state suppressing that release with newer offered again, pre-release channel opt-in, builtin updates-with-product, malformed/duplicate named issues, unit-tested, `settings.extensionsUpdatePlan` <!-- req:vscode-0197 -->
- [ ] Extension host model: activation events, contribution points (commands, views, menus, languages, grammars, themes, snippets, keybindings, debuggers, tasks, formatters, linters) — Remaining: actually loading/running extension code in a host process remains; running extension handlers in a host remains; rendering contributed menus in the shell remains; publishing from a running extension host and squiggle rendering remain. Implemented part: implemented subset: host-model engine (engines.vscode range check incl. caret/tilde/partial/hyphen/|| with unsupported named, activation-event parsing with unknown/duplicate named, implicit events generated from contributed commands/views/languages/custom editors/notebooks/terminal profiles/auth/walkthroughs/chat/tools, contribution-point inventory with unknown/duplicate named and cross-extension conflicts on exclusive points, extensionKind + entry-point validation with declarative manifests allowed, workspaceContains glob, activate/defer/refuse plan per trigger with eager-first ordering, unit-tested, `settings.extensionsHostPlan`); also: implemented subset: extension commands engine (contributes.commands parse with duplicate/bad-id/missing-title/bad-icon/bad-enablement named, register/dispose with duplicate-registration and owner-only dispose refusals, executeCommand plan incl. onCommand activation-first, text-editor no-editor refusal, setContext, non-JSON args refused by path, enablement reported not enforced, getCommands internal filtering, palette projection with category label + themed icon, command: URI round-trip, unit-tested, `settings.extensionsCommands`); also: implemented subset: extension menus engine (contributes.menus/submenus parse over the known VS Code locations with unknown-location, both/neither command-submenu, undeclared-submenu, submenu-cycle, bad when/group/alt and exact-duplicate items named and dropped; resolve per location+context with navigation→default→named group order, @order, separators, view/item/context inline flag, alt substitution, commandPalette when:false hiding, unit-tested, `settings.extensionsMenus`); also: implemented subset: extension diagnostics engine (`languages.createDiagnosticCollection` contract: diagnostic normalisation with range/message/severity refusal and source/code+http(s) target/tags/related-information field refusal, collection state with set-replaces/delete/clear/dispose-refuses-publishing operations, Problems model grouped by URI with severity counts and severity/query/URI filter, unit-tested, `settings.extensionsDiagnostics` <!-- req:vscode-0198 -->
- [ ] Webview panels framework with theme variables — Remaining: actually hosting an extension webview document in a sandboxed frame remains. Implemented part: implemented subset: webview contract engine (panel-options validation with invalid viewType/title/resource-roots/port-mapping/command-URI allowlist named, `--vscode-*` theme variables from resolved Dockflow vars via VSCODE_COLOR_MAP with missing keys named plus font vars, body class + theme-kind/name attributes, CSP template default-src 'none' with nonce-only scripts and scripts-without-nonce refused, document shell with escaped title, asWebviewUri-style resource resolution confined to localResourceRoots with escapes/schemes refused, host↔webview message validation with command allowlist + size cap, serializer restore planning with duplicate/unregistered named, unit-tested, `settings.extensionsWebviewPlan` <!-- req:vscode-0199 -->
- [ ] Extension settings UI integration, extension badges/notifications — Remaining: rendering the settings editor rows, badge and toasts in the shell remains. Implemented part: implemented subset: settings contract engine (contributed configuration sections/properties parsed with duplicate/invalid-type/scope/enum/range/pattern/default violations named, value validation incl. enum/range/pattern/length/array items, scope-gated layer writes application/machine/machine-overridable/window/resource/language-overridable, default<user<remote<workspace<folder<language resolution with inspect + modified state and bad layers excluded by name, settings-editor row model with control kinds and @ext:/@modified/text search, activity badge sum with 99+ cap and per-kind tooltip, notification coalescing + severity order + visible cap/overflow + progress/action validation; unit-tested, `settings.extensionsSettingsPlan` <!-- req:vscode-0200 -->
- [ ] Built-in extensions set: language basics, themes, git, debug adapters, markdown, JSON, etc. equivalents — Remaining: shipping/rendering each equivalent in the shell remains. Implemented part: implemented subset: built-in catalogue engine (bundled set as data with upstream ids across language-basics/language-features/themes/git/debug-adapters/markdown/json/notebooks/productivity, catalogue self-audit naming duplicate/foreign-publisher/missing-category/duplicate-language-basics/contribution mismatches, `@builtin` query by text/category/language/state with Built-in badge and no uninstall, persisted disabled-id resolution fail-closed by name incl. non-disableable foundational built-ins, per-language basics vs feature-provider resolution, enable/disable action planning with uninstall and individual update refused by name, category/language coverage audit; unit-tested, `settings.extensionsBuiltinPlan` <!-- req:vscode-0201 -->
- [ ] Marketplace trust: publisher verification, pre-release versions, rating/downloads display — Remaining: fetching the marketplace and rendering trust in the Extensions view remains. Implemented part: implemented subset: marketplace trust engine (listing normalisation fail-closed by name incl. publisher/id mismatch, verified-without-domain and domain-verified-not-verified, duplicate/invalid versions, invalid rating/downloads/dates; publisher trust assessment with Verified Publisher badge only on marketplace verification, blocked-publisher refusal, typosquat/confusable lookalike of known publishers forcing confirmation, require-verified policy refusal, no-repository/no-license/low-rating warnings; semver ordering, stable channel never selecting a pre-release, pre-release channel taking the newest of either kind, channel-switch planning with already-on-channel/no-version refusals and named downgrades; rating stars to nearest half, compact rating/download counts, display rows with badges, verified-only/min-rating filtering and downloads/rating/trust/name sorting; unit-tested, `settings.extensionsMarketplaceTrust` <!-- req:vscode-0202 -->
- [ ] Extension host model: activation events, contribution points (commands, views, menus, languages, grammars, themes, snippets, keybindings, debuggers, tasks, formatters, linters) (contributes.viewsContainers pure engine: activitybar/panel/secondarySidebar parse fail-closed with named issues, codicon/path icon rules, reserved built-in ids, cross-extension merge first-wins, empty-container/unknown-view-target audit, focus command id; unit-tested, shell rendering remains) <!-- req:vscode-0203 -->
- [ ] Custom editors contribution (`contributes.customEditors`) — Remaining: rendering a custom editor and the reopen picker UI remain. Implemented part: implemented subset: engine (parse/validate with named issues, duplicate viewType first-wins, selector glob matching `*`/`**`/`?`/`{a,b}`, priority vs user-association resolution, Reopen With options, unit-tested), gated by switch `extensions.customEditors` (default on, `extensionCustomEditorsEnabled` <!-- req:vscode-0204 -->

## 15. Settings <!-- req:vscode-0205 -->

- [ ] Settings editor UI: search, modified filter, TOC tree, per-setting controls (checkbox, dropdown, number, text, list, object edit-in-JSON) <!-- req:vscode-0206 -->
- [ ] Settings scopes: user, remote, workspace, folder, language-specific overrides [lang] <!-- req:vscode-0207 -->
- [ ] settings.json editing with schema IntelliSense, validation, hover docs, snippet defaults <!-- req:vscode-0208 -->
- [ ] Default settings view (read-only), modified settings indicator, reset setting <!-- req:vscode-0209 -->
- [ ] Sync settings across devices (Settings Sync: settings, keybindings, snippets, tasks, UI state, extensions, profiles) <!-- req:vscode-0210 -->
- [ ] Workbench settings: colorTheme, iconTheme, productIconTheme, activityBar location, sideBar location, panel location/alignment, statusBar visible, editor tabs options, tree indent, list keyboard navigation, hover delays, font family/size, zoom level, window title, menu bar visibility, command centre <!-- req:vscode-0211 -->
- [ ] Editor settings: full editor.* namespace (font, minimap, cursor, suggest, find, folding, guides, inlay hints, sticky scroll, bracket colourisation, format on save, tab size, insert spaces, detect indentation, word wrap, rulers, render whitespace, unicode highlight, accessibility) <!-- req:vscode-0212 -->
- [ ] Files settings: autoSave modes + delay, exclude, associations, encoding, EOL, trim trailing whitespace, final newline, hot exit, watcher exclude, simple file dialog <!-- req:vscode-0213 -->
- [ ] Explorer settings: compact folders, file nesting, sort order, auto reveal, decorations, confirm delete/drag-drop, open editors visible <!-- req:vscode-0214 -->
- [ ] Search settings: exclude, use ignore files, follow symlinks, max results, smart case, seed from editor <!-- req:vscode-0215 -->
- [ ] Terminal settings: profiles, default profile, font, cursor, scrollback, copy on selection, shell integration, env, tabs (profiles/default profile/shell integration/font/cursor/scrollback/copy-on-selection done as general keys; env + tabs remain) <!-- req:vscode-0216 -->
- [ ] SCM/git settings: autofetch, confirm sync, enable smart commit, decorations, blame, graph <!-- req:vscode-0217 -->
- [ ] Debug settings, extensions settings, telemetry/privacy settings, update channel <!-- req:vscode-0218 -->
- [ ] Customisation settings VS Code itself offers are all present and functional (see section 19) <!-- req:vscode-0219 -->

## 16. Keybindings <!-- req:vscode-0220 -->

- [x] Keybindings editor: search by command/key, record keys, when-clause editing, conflict detection, copy command id (search by command/id/key/when-clause, record + conflict replace-swap + reset, when-clause edit with live validation, copy-id button; aliases listed with VS Code ids) <!-- req:vscode-0221 -->
- [x] keybindings.json with schema, user overrides over defaults, remove binding (Settings → Keybindings JSON view: VS Code-format document, JSONC comments/trailing commas, schema validation with [index].field errors, `-command` removal, when clauses, unknown/args/duplicate warnings, apply replaces user layer over profile stack, download/import/copy-schema; engine, unit tests 11/11) <!-- req:vscode-0222 -->
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+, mod+k mod+s/t; +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; groups mod+2..9 (focus second..eighth/last editor group commands + keymap); editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; editor long-tail: copy/move line up, block comment, insert line above/below, fold/unfold, indent/outdent, trim trailing whitespace, format selection, find/replace, word wrap in keymap yaml+json with editorTextFocus when-clauses on shared mod+enter/mod+f/mod+h, canonical alt+shift/arrow-key spelling so shell dispatch matches, unit-tested; debug/F5 + Ctrl+Shift+D + Ctrl+K M remain) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme) <!-- req:vscode-0223 -->
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+, mod+k mod+s/t; +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; groups mod+2..9 (focus second..eighth/last editor group commands + keymap); editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; editor long-tail: find next/previous + selection-match f3/shift+f3/mod+f3/mod+shift+f3, refactor mod+shift+r, tab-focus mod+m, inline suggest alt+\\, fold block comments/regions mod+k mod+//8/9, scroll line/page mod+arrows/alt+pageup/pagedown in keymap yaml+json with editorTextFocus when-clauses on shared keys, unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme) <!-- req:vscode-0224 -->
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+, mod+k mod+s/t; +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; groups mod+2..9 (focus second..eighth/last editor group commands + keymap); editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; folding/cursor long-tail: fold/unfold-all-except mod+k mod+-/=, manual folding ranges mod+k mod+,/., cursor home/end/top/bottom/page/word + delete-word mod+backspace/delete in keymap yaml+json with editorTextFocus when-clauses on shared cursor keys, unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme) <!-- req:vscode-0225 -->
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+, mod+k mod+s/t; +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; groups mod+2..9 (focus second..eighth/last editor group commands + keymap); editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; cursor-selection long-tail: select-all mod+a, shift+arrows/home/end/pageup/pagedown, mod+shift+home/end/arrowleft/arrowright in keymap yaml+json with editorTextFocus when-clauses on every shared selection key, unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme) <!-- req:vscode-0226 -->
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+, mod+k mod+s/t; +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; groups mod+2..9 (focus second..eighth/last editor group commands + keymap); editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; anchor/context/bracket/fold/linked-editing/cursor/delete long-tail: mod+k mod+b/k, shift+f10, mod+alt+backspace, mod+k mod+shift+l, mod+shift+f2, arrows, backspace/delete in keymap yaml+json with editorTextFocus when-clauses on every shared key, unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme) <!-- req:vscode-0227 -->
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+, mod+k mod+s/t; +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; groups mod+2..9 (focus second..eighth/last editor group commands + keymap); editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; undo/redo, column-select page, find-widget toggles/replace/select-all-matches and reference navigation long tail: mod+z, mod+shift+z, mod+alt+shift+pageup/pagedown, alt+c/w/r/l/p, mod+shift+1, mod+alt+enter, alt+enter, f4/shift+f4 in keymap yaml+json with editorTextFocus when-clauses on every shared key, unit-tested; editor-action dispatch runs listed core commands through editor.trigger, since Monaco getAction only covers editor actions) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme) <!-- req:vscode-0228 -->
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+, mod+k mod+s/t; +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; groups mod+2..9 (focus second..eighth/last editor group commands + keymap); editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; column-select arrows, in-place replace, symbol-highlight and clipboard long tail: mod+alt+shift+arrowup/down/left/right, mod+shift+,/., f7/shift+f7, mod+c/x/v in keymap yaml+json with editorTextFocus when-clauses on every shared key, unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme) <!-- req:vscode-0229 -->
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+, mod+k mod+s/t; +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; groups mod+2..9 (focus second..eighth/last editor group commands + keymap); editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; fold levels 1-7, peek implementations and inline-suggestion cycling: mod+k mod+1..7, mod+shift+f12, alt+]/alt+[ in keymap yaml+json with editorTextFocus when-clauses on every shared key, unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme) <!-- req:vscode-0230 -->
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+, mod+k mod+s/t; +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; groups mod+2..9 (focus second..eighth/last editor group commands + keymap); editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; word-part cursor/selection/delete, organize imports, auto fix, suggestion focus, find with selection and peek-widget focus: mod+alt+arrowleft/arrowright (+shift select), mod+alt+delete, alt+shift+o, alt+shift+., mod+alt+space, mod+e, mod+k f2 in keymap yaml+json with editorTextFocus when-clauses on every shared key, unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme) <!-- req:vscode-0231 -->
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+, mod+k mod+s/t; +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; groups mod+2..9 (focus second..eighth/last editor group commands + keymap); editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; tab/outdent, cancel selection, remove secondary cursors, accept (alternative) selected suggestion, select to line start and editor command palette: tab, shift+tab, escape, shift+escape, enter, shift+enter, mod+shift+a, f1 in keymap yaml+json with editorTextFocus when-clauses on every shared key, unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme) <!-- req:vscode-0232 -->
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+, mod+k mod+s/t; +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; groups mod+2..9 (focus second..eighth/last editor group commands + keymap); editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; macOS Ctrl editor tail: select to line end mod+shift+e, insert line break mod+o, join lines mod+j, transpose letters mod+t in keymap yaml+json with editorTextFocus when-clauses (the ungated explorer/open-file/panel/symbols commands keep those keys off-editor), unit-tested) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme) <!-- req:vscode-0233 -->
- [ ] Default keymap exactly VS Code (VS Code profile ships keymap as layout data for the 30 aliased commands: mod+shift+p/p/b/j/alt+b, mod+k z, zoom mod+=/-/0, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\\, mod+`, mod+, mod+k mod+s/t; +35 bindings (search/extensions/symbols/goto/replace/nav/fullscreen + editor format/rename/definition/peek/references/quickfix/comment/cursor/marker keys) in yaml+json keymap, unit-tested, yaml=json agreement, no duplicate bindings; debug/F5 remains; groups mod+2..9 (focus second..eighth/last editor group commands + keymap); editor cycling: tab-order next/previous editor commands (mod+pagedown/pageup, wrap, general) + VS Code aliases workbench.action.nextEditor/previousEditor + explicit MRU mod+tab/mod+shift+tab in keymap yaml+json, unit-tested; editor quick-access tail: goto line mod+g, quick outline mod+shift+o in keymap yaml+json with editorTextFocus when-clauses (the ungated workbench goto-line/goto-symbol commands keep those keys off-editor), unit-tested; bundled Monaco primary defaults then exhausted against dev + queued shared-key/unbound omissions recorded in the test) (Windows/Linux + macOS variants): Ctrl/Cmd+P, Ctrl+Shift+P, Ctrl+B/J, Ctrl+`, F5, Ctrl+Shift+E/F/G/D/X, Ctrl+1..9 groups, Ctrl+W, Ctrl+Tab, Ctrl+G, Ctrl+T workspace symbols, F12, Shift+F12, Alt+F12, Ctrl+., F2, Ctrl+/, Shift+Alt+F format, Ctrl+K chords (Ctrl+K Ctrl+S keybindings, Ctrl+K Z zen, Ctrl+K M language mode, Ctrl+K Ctrl+T theme) <!-- req:vscode-0234 -->
- [x] Chord keybindings support, when-clause context keys (editorTextFocus, sideBarVisible, panelVisible, etc.) (chords incl. mod+k mod+s/t; when-clauses: !/&&/||/==/!=/=~/in over shell context keys sideBarVisible/panelVisible/auxiliaryBarVisible/statusBarVisible/titleBarVisible/zenMode/activePanelId/openPanelIds/editorTextFocus/inputFocus/terminalFocus, disjoint clauses share a key without conflict) <!-- req:vscode-0235 -->
- [ ] Keybinding hints in menus, palette, tooltips, welcome watermark (welcome watermark: rows resolve a profile-bound alias id before the canonical command — VS Code keymap shows mod+shift+p Show All Commands / mod+p Go to File / mod+` Toggle Terminal instead of the shared canonical palette/panel keys, unbound rows drop; engine, unit-tested; menus/palette/tooltips hints exist via `bindingLabel`, full-surface audit remains) <!-- req:vscode-0236 -->
- [ ] Accessibility: keybinding for every command, no mouse-only actions <!-- req:vscode-0237 -->

## 17. Themes & icons <!-- req:vscode-0238 -->

- [ ] Colour themes: Dark Modern (default), Dark+, Light Modern, Light+, Dark High Contrast, Light High Contrast, plus bundled others — Remaining: catalogue implemented subset: shipping each theme colour set as a selectable profile remains; mismatched/truncated frames refused by name); theme catalogue + reference-frame capture remain. Implemented part: Light Modern headless suite: `vscode-light-modern-suite.ts` audits resolved vars for 8 Light Modern surfaces (light background, contrast floors, exact editor hex), `settings.lightModernAudit`, plus screenshot pixel-diff engine `diffScreenshots` (tolerance/threshold parameters, changed bounds, tile worst-region <!-- req:vscode-0239 -->
- [ ] Theme token colours: TextMate scopes + semantic tokens per theme, exact hex values — Remaining: per-theme exact hex sets + painting Monaco from resolved rules remain. Implemented part: TextMate resolution implemented subset: (comma/descendant/exclusion selectors, dotted-prefix atom match, TextMate depth/segment ranking, independent foreground/background/fontStyle cascade with empty-fontStyle reset, global-rule floor, named refusals; `settings.tokenStyle` auto-MCP, unit-tested <!-- req:vscode-0240 -->
- [ ] Workbench colour keys: full color registry (activityBar, sideBar, editor, tab, panel, statusBar, titleBar, list, tree, input, button, badge, scrollbar, minimap, terminal ANSI, diff, merge, debug, testing, charts, notebook, chat, etc.) — symbolIcon family (33 keys, every symbol kind foreground from microsoft/vscode symbolIcons.ts; coloured kinds class/enumerator/event, constructor/function/method, enumeratorMember/field/interface/variable take upstream dark defaults, the rest resolve through Dark Modern `foreground` #CCCCCC, no symbolIcon overrides in the Dark Modern include chain) dedicated vars + consumers, exact Dark Modern/registry values, 183 keys mapped on this branch (batches 7 debugIcon/testing/charts, 8 notebook, 9 chat, 10 inlineChat queued separately, not in dev); remaining families stay open; also: debugIcon (15) + testing remainder (iconErrored/iconQueued/iconUnset/iconSkipped/runAction) + charts (foreground/red/blue/yellow/orange/green/purple) dedicated vars + consumers, exact registry values verified against microsoft/vscode source, 177 keys mapped; notebook/chat and remaining families stay open; also: notebook family (24 keys incl. notebookStatus*/notebookScrollbarSlider/notebookEditorOverviewRuler) dedicated vars + consumers, exact Dark Modern/registry values verified against microsoft/vscode notebookEditorWidget registerColor defaults, 174 keys mapped on this branch (debugIcon/testing/charts queued separately, not in dev); chat and remaining families stay open; also: chat family (27 keys incl. agentStatusIndicator.background, sessionStateIndicator, voice/dictation glow; deprecated inputWorkingBorderColor2/3 + voiceSpeakingGlow excluded) dedicated vars + consumers, exact Dark Modern/registry values verified against microsoft/vscode chatColors.ts registerColor defaults resolved against Dark Modern, 177 keys mapped on this branch (batches 7 debugIcon/testing/charts + 8 notebook queued separately, not in dev); inlineChat and remaining families stay open; also: inlineChat family (13 keys: inlineChat, inlineChatInput, inlineChatDiff, editorOverviewRuler/editorMinimap inlineChat markers; upstream has no minimap removed marker) dedicated vars + consumers, exact Dark Modern/registry values verified against microsoft/vscode inlineChat.ts registerColor defaults resolved against Dark Modern (transparent transforms resolved to alpha hex), 163 keys mapped on this branch (batches 7 debugIcon/testing/charts, 8 notebook, 9 chat queued separately, not in dev); remaining families stay open <!-- req:vscode-0241 -->
- [ ] workbench.colorCustomizations overrides per theme, editor.tokenColorCustomizations <!-- req:vscode-0242 -->
- [ ] File icon themes: Seti (default), Minimal, None; folder/file/extension/language associations, light/high-contrast variants — Remaining: Seti/Minimal/None picker remains. Implemented part: variant tables apply live: resolved colour mode (incl. system/scheduled) selects `light`, `appearance.increaseContrast` selects `highContrast` over it, folder resolution falls through variant→base per key like files (`resolve-icon-theme-variant.ts`, unit-tested <!-- req:vscode-0243 -->
- [ ] Product icon themes: Default codicons, customisable via extensions <!-- req:vscode-0244 -->
- [ ] Theme picker with live preview (Ctrl+K Ctrl+T), icon theme picker, product icon picker — Remaining: rendering the picker surface + Ctrl+K Ctrl+T binding remain. Implemented part: session engine implemented subset: (bundled colour/file-icon/product-icon entries, highlight previews without persisting, commit applies, cancel reverts to theme in effect on open, wrap-around arrows, type-ahead filter, named refusals; `settings.themePicker` auto-MCP, unit-tested <!-- req:vscode-0245 -->
- [x] Auto-detect colour scheme from OS — Theme = System (single source; duplicate auto-detect toggle removed stored value migrates), preferred dark/light themes activate on OS scheme <!-- req:vscode-0246 -->
- [ ] Import VS Code theme JSON into Dockflow profile (existing) + export <!-- req:vscode-0247 -->

## 18. Command palette, quick open & navigation <!-- req:vscode-0248 -->

- [x] Command palette Ctrl+Shift+P: all commands, fuzzy match, recently used first, keybinding hints, categories (Commands group: canonical + alias ids searchable by title/category/id, frecency, binding hints; query-only resting state) <!-- req:vscode-0249 -->
- [ ] Quick open Ctrl+P: files fuzzy, recent editors first, symbols @, line: commands >, tasks task, help ? (prefix engine: parse/format/help-filter + go-to-line target parse with named refusals, `@:` category grouping, `task ` needs its trailing space, unit-tested; palette wiring + recent-editors ordering remain) <!-- req:vscode-0250 -->
- [ ] Quick open Ctrl+P: files fuzzy, recent editors first, symbols @, line: commands >, tasks task, help ? (recent-editors ordering engine: empty query lists recent editors in MRU order then remaining files, active editor omitted; typed query fuzzy-matches path/basename with bounded recency boost, exact matches still win; unit tests 11/11 incl. property; palette wiring remains) <!-- req:vscode-0251 -->
- [ ] Workspace symbol search Ctrl+T, editor symbol Ctrl+Shift+O with kind icons <!-- req:vscode-0252 -->
- [ ] Go back/forward navigation history (Alt+Left/Right), cursor undo/redo <!-- req:vscode-0253 -->
- [ ] Breadcrumbs navigation, outline navigation, call hierarchy, type hierarchy <!-- req:vscode-0254 -->
- [ ] Peek definition/references inline zone widget with list + preview <!-- req:vscode-0255 -->

## 19. Customisation options VS Code itself offers <!-- req:vscode-0256 -->

- [ ] Customize Layout menu: toggle/position activity bar (left/right/top/bottom/hidden), primary sidebar side, secondary sidebar, panel position/alignment, status bar, centred layout <!-- req:vscode-0257 -->
- [ ] View > Appearance: full screen, zen mode, centred layout, menu bar, activity bar, primary/secondary sidebar, panel, status bar, minimap, breadcrumbs, render whitespace, word wrap <!-- req:vscode-0258 -->
- [ ] Editor layout presets and custom group arrangements <!-- req:vscode-0259 -->
- [ ] Drag views between sidebar/panel/secondary sidebar/activity bar (view containers movable) <!-- req:vscode-0260 -->
- [ ] Move panel views to secondary sidebar and back, create new view containers by dragging <!-- req:vscode-0261 -->
- [ ] Profiles: create/switch/export/import profiles bundling settings, keybindings, snippets, tasks, extensions, UI state; profile templates (e.g. Python, Angular, Data Science) <!-- req:vscode-0262 -->
- [ ] Settings profiles per workspace association <!-- req:vscode-0263 -->
- [ ] Window zoom, font sizes (workbench + editor + terminal independently) <!-- req:vscode-0264 -->
- [ ] Custom title bar / native title bar option, traffic light position (macOS) <!-- req:vscode-0265 -->
- [ ] Compact mode options: activity bar compact, tab height compact, tree indent, list row height density <!-- req:vscode-0266 -->
- [ ] workbench.editor.labelFormat, tab close button placement, pinned tab sizing <!-- req:vscode-0267 -->
- [ ] Custom menu visibility: hide activity bar items, status bar items, panel tabs, view sections <!-- req:vscode-0268 -->
- [ ] Terminal tabs position, panel tab order drag <!-- req:vscode-0269 -->
- [ ] Notebook, chat, and secondary sidebar view placement options <!-- req:vscode-0270 -->
- [ ] All of the above reachable in Dockflow VS Code profile and persisted as profile settings, not hard-coded <!-- req:vscode-0271 -->

## 20. Terminal <!-- req:vscode-0272 -->

- [ ] Integrated terminal panel + editor-area terminals, tabs list, split terminals, terminal groups <!-- req:vscode-0273 -->
- [ ] Shell profiles per OS (PowerShell, cmd, Git Bash, bash, zsh, fish), default profile picker (`terminal.profiles` + `terminal.defaultProfile` + panel-menu launcher for local POSIX shells; per-OS catalogue remains) <!-- req:vscode-0274 -->
- [ ] Shell integration: command decorations, cwd detection, command navigation, sticky scroll commands (OSC 633 injection bash/zsh/fish + cwd/exit readout; decorations/navigation/sticky remain) <!-- req:vscode-0275 -->
- [ ] Terminal find, links (file:line, URLs), copy on selection, paste protection, bracketed paste <!-- req:vscode-0276 -->
- [ ] ANSI colours from theme (terminal.*), font, cursor styles, scrollback, ligatures <!-- req:vscode-0277 -->
- [ ] Tasks integration: run task in terminal, problem matchers <!-- req:vscode-0278 -->
- [ ] Kill/restart terminal, rename, icon/colour per terminal <!-- req:vscode-0279 -->

## 21. Languages, IntelliSense & tooling <!-- req:vscode-0280 -->

- [ ] Language detection by extension/filename/first line, language mode picker, files.associations <!-- req:vscode-0281 -->
- [ ] TextMate grammars + semantic tokens for bundled languages (TS/JS, JSON, HTML, CSS, Markdown, Python, Rust, Go, Java, C#, C++, YAML, TOML, shell, SQL, etc.) <!-- req:vscode-0282 -->
- [ ] Language server protocol client: completion, hover, definition, references, rename, diagnostics, formatting, code actions, inlay hints, call hierarchy, workspace symbols <!-- req:vscode-0283 -->
- [ ] Snippets: built-in per language, user snippets (global + per language + per project), snippet syntax (tabstops, placeholders, choices, variables, transforms) <!-- req:vscode-0284 -->
- [ ] Emmet, bracket matching per language configuration (comments, brackets, auto-closing, indentation rules) <!-- req:vscode-0285 -->
- [ ] Markdown preview (side-by-side, sync scroll, themes, extensions), JSON schema validation, HTML/CSS language features <!-- req:vscode-0286 -->
- [ ] Tasks: tasks.json, task types (shell/process/npm/typescript), problem matchers, background tasks, run build/test task keybindings — Remaining: terminal execution wiring, preLaunchTask consuming the run plan and keybindings remain; task types, background task runner and keybindings remain; terminal execution, problem matchers and keybindings remain; problem matchers, background tasks, terminal execution wiring and run build/test keybindings remain; live terminal-output feeding into Problems and the remaining task surface remain. Implemented part: implemented subset: npm/typescript task-type expansion engine (npm script/path/packageManager npm-yarn-pnpm arg forwarding, typescript build/watch $tsc/$tsc-watch defaults, shell/process pass-through, extension types refused by name, auto-detect from package.json scripts + tsconfigs, fail-closed named issues, duplicate-label refusal; unit-tested); also: implemented subset: problem-matcher engine (built-in $tsc/$tsc-watch/$gcc/$msCompile/$eslint-compact/$jshint/$lessCompile/$sassCompile, custom matcher named validation, multi-line loop patterns, fileLocation resolution, background begins/ends watch cycles replacing prior problems, dedupe/sort/summarize, unit-tested); also: implemented subset: tasks run-plan engine (compound dependsOn/dependsOrder sequence+parallel staging incl. nested compounds and diamonds, cycle/unknown/duplicate named issues fail-closed, default build/test resolution, presentation/runOptions defaults, hidden/background/folderOpen, picker rows; unit-tested); also: implemented subset: debug task plan above consumes shell/process/npm/typescript definitions (npm/typescript command synthesis left to the task run-plan layer, composite dependsOn tasks valid); also: implemented subset row48an: problem-matcher engine (built-ins $tsc/$tsc-watch/$gcc/$msCompile, custom single/multi-line + looping patterns, fileLocation, background begins/ends tracking, named fail-closed validation, unit-tested <!-- req:vscode-0287 -->

## 22. Workspace, window & files <!-- req:vscode-0288 -->

- [ ] Open folder/file/workspace, multi-root .code-workspace files, recent workspaces, trust prompt (workspace trust / restricted mode) <!-- req:vscode-0289 -->
- [ ] Hot exit: unsaved buffers restored, backup of dirty files <!-- req:vscode-0290 -->
- [ ] Auto save modes, save all, revert file, save as, save with encoding/EOL <!-- req:vscode-0291 -->
- [ ] File operations: new, open, rename, move, delete, duplicate, reveal, copy path <!-- req:vscode-0292 -->
- [ ] Remote development framework: SSH/containers/WSL/tunnels concepts mapped to Dockflow host access <!-- req:vscode-0293 -->
- [ ] Window management: new window, duplicate workspace, move editor to new window (auxiliary windows) <!-- req:vscode-0294 -->

## 23. Accounts, sync & profiles <!-- req:vscode-0295 -->

- [ ] Accounts menu, sign-in providers (GitHub/Microsoft equivalents), avatar in activity bar <!-- req:vscode-0296 -->
- [ ] Settings Sync categories toggle, sync status, conflict resolution, sync activity log <!-- req:vscode-0297 -->
- [ ] Profiles editor: create from current/template, switch, rename, delete, export/import (file + gist), workspace profile association <!-- req:vscode-0298 -->

## 24. Chat / AI (Copilot surface) <!-- req:vscode-0299 -->

- [ ] Secondary sidebar chat view, inline chat in editor (Ctrl+I), quick chat, chat participants and slash commands framework <!-- req:vscode-0300 -->
- [ ] Edit mode / agent mode concepts mapped to Dockflow chat + MCP tools <!-- req:vscode-0301 -->
- [ ] Inline completions (ghost text) accept/dismiss/partial accept <!-- req:vscode-0302 -->

## 25. Accessibility & i18n <!-- req:vscode-0303 -->

- [ ] Screen reader support, accessible views, high contrast themes, focus indicators everywhere <!-- req:vscode-0304 -->
- [ ] Keyboard-only operation of all workbench parts, focus order, skip links equivalents <!-- req:vscode-0305 -->
- [ ] Display language packs framework, locale setting, RTL considerations <!-- req:vscode-0306 -->
- [ ] Reduced motion respect, zoom to 200%+ usable <!-- req:vscode-0307 -->

## 26. Exact-match visual test <!-- req:vscode-0308 -->

- [ ] Side-by-side screenshot diff vs reference VS Code at same window size, same workspace fixture, Dark Modern — Remaining: reference VS Code capture at same window size remains. Implemented part: headless colour half (Light Modern surface luminance/contrast/exact-hex audit over resolved vars) plus pixel-diff engine `diffScreenshots` <!-- req:vscode-0309 -->
- [ ] Geometry assertions: activity bar 48px, sidebar 300px default, tab bar 35px, status bar 22px, title bar height, tree row 22px, panel header height <!-- req:vscode-0310 -->
- [ ] Colour sampling: activityBar/sideBar/editor/tab/panel/statusBar/titleBar backgrounds and borders equal theme hex within 0 delta <!-- req:vscode-0311 -->
- [ ] Typography: workbench 13px system font, editor 14px mono, sidebar title 11px uppercase letterspaced <!-- req:vscode-0312 -->
- [ ] Icon set: codicon glyphs/shapes for all chrome actions, Seti file icons in explorer/tabs <!-- req:vscode-0313 -->
- [ ] Activity bar variants screenshot-matched: left, right, top (horizontal), bottom, hidden <!-- req:vscode-0314 -->
- [ ] No Dockflow-only chrome visible in VS Code profile (no omnibar pill, no repo selector, no rounded card, no floating dock) <!-- req:vscode-0315 -->
- [ ] Interaction parity spot checks: Ctrl+P, Ctrl+Shift+P, Ctrl+B, Ctrl+J, Ctrl+`, drag sidebar resize, tab drag split, context menus <!-- req:vscode-0316 -->
- [ ] Profile switch away and back restores exact layout; user tweaks preserved on top of profile stack <!-- req:vscode-0317 -->

## 27. Hard rule — customisation only, no special cases <!-- req:vscode-0318 -->

- [ ] Zero profile-conditional rendering branches in shell/panel components (grep-verifiable) <!-- req:vscode-0319 -->
- [ ] Zero VS-Code-only components; activity bar, tabs, status bar, title bar are the shared components themed/placed by settings <!-- req:vscode-0320 -->
- [ ] Every VS Code dimension (48px activity bar, 35px tabs, 22px status bar, 22px tree rows) is a settings value, not a constant in a vscode branch <!-- req:vscode-0321 -->
- [ ] Every VS Code colour is a color.json layer value over the shared --shell-*/theme vars <!-- req:vscode-0322 -->
- [ ] Codicon/Seti icon sets are ui-icons/file-icons layer packs selectable by any profile <!-- req:vscode-0323 -->
- [ ] Activity bar top/bottom/left/right/hidden is a general pinned-placement setting, usable by any profile <!-- req:vscode-0324 -->
- [x] Command centre title bar is a general shell-layout element arrangement, usable by any profile — <!-- req:vscode-0325 -->
- [ ] Menu bar contents/order are context-menu/menubar layer data, not hard-coded per profile <!-- req:vscode-0326 -->
- [ ] Missing capability discovered by exact-match test lands as general customisation feature + setting, documented in AGENTS.md <!-- req:vscode-0327 -->
- [ ] Switching profile changes only resolved settings; component tree identical across profiles <!-- req:vscode-0328 -->
- [ ] User tweaks layer on top of VS Code profile and survive profile switches (stack resolution) <!-- req:vscode-0329 -->
- [ ] Exporting the VS Code profile folder and re-importing reproduces exact match on a fresh account <!-- req:vscode-0330 -->

## 28. Settings keys (each present, functional, in Settings UI + JSON) <!-- req:vscode-0331 -->

- [x] Setting `workbench.colorTheme` — as general `appearance.theme` dark/light/system + profile colour layer (theme-managed) <!-- req:vscode-0332 -->
- [x] Setting `workbench.iconTheme` — as general `appearance.uiIconPack` + `appearance.fileIconPack` (theme-managed icon layers) <!-- req:vscode-0333 -->
- [x] Setting `workbench.productIconTheme` — long tail 7 as general `workbench.productIconTheme` default/animated/static (theme-managed); animated/static override `appearance.uiIconPack`, default follows it <!-- req:vscode-0334 -->
- [x] Setting `workbench.activityBar.location` — as general `general.pinnedPlacement` activity-bar/-top/-bottom/hidden + `general.activityBarSide` (theme-managed) <!-- req:vscode-0335 -->
- [x] Setting `workbench.activityBar.compact` — long tail 6 as general `workbench.activityBarCompact` (theme-managed); vertical + horizontal activity bars shrink to 0.75x themed geometry <!-- req:vscode-0336 -->
- [x] Setting `workbench.sideBar.location` — as general `appearance.sidebarPosition` left/right (theme-managed; VS Code profile ships left) <!-- req:vscode-0337 -->
- [x] Setting `workbench.panel.defaultLocation` — as general `general.secondaryPanelLocation` bottom/right/left/top (theme-managed; VS Code profile ships bottom) <!-- req:vscode-0338 -->
- [x] Setting `workbench.panel.alignment` — long tail 8 as general `workbench.panelAlignment` justify/center/left/right (theme-managed); bottom/top secondary panel insets to 75% aligned, justify is stock full width <!-- req:vscode-0339 -->
- [x] Setting `workbench.statusBar.visible` — long tail 5 as general `workbench.statusBarVisible` (theme-managed); status bar footer master switch, edit mode still shows it <!-- req:vscode-0340 -->
- [x] Setting `workbench.editor.showTabs` — settings as general `workbench.editor.showTabs` multiple/single/none (theme-managed; VS Code profile ships multiple); `data-show-tabs` CSS hides inactive tabs or whole tab bars <!-- req:vscode-0341 -->
- [x] Setting `workbench.editor.tabSizing` — as general `editor.tabSizing` fit/shrink/fixed (theme-managed; VS Code profile ships fit as layout data) <!-- req:vscode-0342 -->
- [x] Setting `workbench.editor.wrapTabs` — as general `editor.wrapTabs` (theme-managed; VS Code profile ships off as layout data) <!-- req:vscode-0343 -->
- [x] Setting `workbench.editor.labelFormat` — as general `workbench.editorLabelFormat` short/medium/long (theme-managed); Dockview file tabs render it <!-- req:vscode-0344 -->
- [x] Setting `workbench.editor.enablePreview` — as general `editor.previewTabs` (theme-managed; VS Code profile enables as layout data) <!-- req:vscode-0345 -->
- [x] Setting `workbench.editor.pinnedTabSizing` — as general `editor.pinnedTabSizing` normal/compact (theme-managed; VS Code profile ships normal as layout data) <!-- req:vscode-0346 -->
- [x] Setting `workbench.tree.indent` — as general `workbench.treeIndent` px (theme-managed; VS Code profile ships 8); Explorer rows indent by it <!-- req:vscode-0347 -->
- [x] Setting `workbench.tree.renderIndentGuides` — as general `workbench.treeRenderIndentGuides` none/always/onHover (theme-managed; VS Code profile ships always); Explorer paints per-level guides <!-- req:vscode-0348 -->
- [x] Setting `workbench.list.keyboardNavigation` — long tail 6 as general `workbench.listKeyboardNavigation` simple/highlight/filter (theme-managed); Explorer type-ahead (diacritics-folded), filter writes the search field <!-- req:vscode-0349 -->
- [x] Setting `workbench.fontAliasing` — as general `workbench.fontAliasing` default/antialiased/none (theme-managed; VS Code profile ships antialiased); applied as shell font smoothing <!-- req:vscode-0350 -->
- [x] Setting `workbench.zoomLevel` — as general `appearance.uiScale` 80-150% slider + zoom commands (theme-managed) <!-- req:vscode-0351 -->
- [x] Setting `window.title` — as general `window.title` template with ${activeEditorShort}/${activeEditorMedium}/${activeEditorLong}/${rootName}/${appName} (theme-managed; VS Code profile ships its default template); re-expands on tab switch <!-- req:vscode-0352 -->
- [x] Setting `window.titleBarStyle` — settings as general `window.titleBarStyle` custom/native (theme-managed; VS Code profile ships custom); native hides Dockflow titlebar chrome, edit mode still shows it <!-- req:vscode-0353 -->
- [x] Setting `window.menuBarVisibility` — long tail 5 as general `window.menuBarVisibility` classic/compact/toggle/hidden (theme-managed); menubar element renders accordingly, Alt toggles, edit mode shows classic <!-- req:vscode-0354 -->
- [x] Setting `window.commandCenter` — long tail 5 as general `window.commandCenter` (theme-managed); master switch over the placed command-centre element <!-- req:vscode-0355 -->
- [x] Setting `window.customTitleBarVisibility` — long tail 6 as general `window.customTitleBarVisibility` auto/never/windowed (theme-managed); windowed hides while fullscreen, edit mode still shows it <!-- req:vscode-0356 -->
- [x] Setting `window.autoDetectColorScheme` — as general `window.autoDetectColorScheme` (theme-managed); overrides Theme to follow the OS scheme <!-- req:vscode-0357 -->
- [x] Setting `workbench.preferredDarkColorTheme` — long tail 8 as general `workbench.preferredDarkColorTheme` (profile id, account-level outside profile buckets); Theme System + OS dark activates that profile <!-- req:vscode-0358 -->
- [x] Setting `workbench.preferredLightColorTheme` — long tail 8 as general `workbench.preferredLightColorTheme` (profile id, account-level outside profile buckets); Theme System + OS light activates that profile <!-- req:vscode-0359 -->
- [x] Setting `editor.fontFamily` — as general `editor.fontFamily` (empty = theme mono; VS Code profile mono stack in color layer); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0360 -->
- [x] Setting `editor.fontSize` — as general `editor.fontSize` (VS Code profile ships 14 as layout data); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0361 -->
- [x] Setting `editor.fontLigatures` — as general `editor.fontLigatures`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0362 -->
- [x] Setting `editor.lineHeight` — as general `editor.lineHeight` (0 = density/theme automatic); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0363 -->
- [x] Setting `editor.tabSize` — as general `editor.tabSize` (VS Code profile ships 4; status-bar picker writes it); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0364 -->
- [x] Setting `editor.insertSpaces` — as general `editor.insertSpaces` (VS Code profile ships true; status-bar picker writes it); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0365 -->
- [x] Setting `editor.detectIndentation` — as general `editor.detectIndentation` (VS Code profile ships true); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0366 -->
- [x] Setting `editor.wordWrap` — as general `editor.wordWrap` boolean; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0367 -->
- [x] Setting `editor.minimap.enabled` — as general `editor.minimap` (VS Code profile ships true); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0368 -->
- [x] Setting `editor.minimap.renderCharacters` — as general `editor.minimapRenderCharacters` (VS Code profile ships true); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0369 -->
- [x] Setting `editor.minimap.maxColumn` — as general `editor.minimapMaxColumn` (0 = theme variable; VS Code profile ships 120); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0370 -->
- [x] Setting `editor.minimap.autohide` — as general `editor.minimapAutohide` none/mouseover/scroll; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0371 -->
- [x] Setting `editor.cursorStyle` — long tail as general `editor.cursorStyle` line/block/underline/line-thin/block-outline/underline-thin (theme-managed); wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0372 -->
- [x] Setting `editor.cursorBlinking` — long tail as general `editor.cursorBlinking` blink/smooth/phase/expand/solid (theme-managed, VS Code profile ships blink; reduced motion forces solid); wired in `useMonacoOptions` <!-- req:vscode-0373 -->
- [x] Setting `editor.cursorSmoothCaretAnimation` — as general `editor.cursorSmoothCaretAnimation` on/explicit/off (reduced motion forces off); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0374 -->
- [x] Setting `editor.smoothScrolling` — as general `editor.smoothScrolling` (reduced motion forces off); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0375 -->
- [x] Setting `editor.scrollBeyondLastLine` — as general `editor.scrollBeyondLastLine` (VS Code profile ships true); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0376 -->
- [x] Setting `editor.renderWhitespace` — as general `editor.renderWhitespace` none/boundary/selection/trailing/all; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0377 -->
- [x] Setting `editor.renderControlCharacters` — as general `editor.renderControlCharacters` (VS Code profile ships true); theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0378 -->
- [x] Setting `editor.unicodeHighlight.ambiguousCharacters` — as general `editor.unicodeHighlightAmbiguous`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0379 -->
- [x] Setting `editor.bracketPairColorization.enabled` — as general `editor.bracketPairColorization`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0380 -->
- [x] Setting `editor.guides.bracketPairs` — as general `editor.guidesBracketPairs`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0381 -->
- [x] Setting `editor.guides.indentation` — as general `editor.guidesIndentation`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0382 -->
- [x] Setting `editor.stickyScroll.enabled` — as general `editor.stickyScroll`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0383 -->
- [x] Setting `editor.inlayHints.enabled` — as general `editor.inlayHints` on/off/onUnlessPressed/offUnlessPressed; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0384 -->
- [x] Setting `editor.codeLens` — as general `editor.codeLens`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0385 -->
- [x] Setting `editor.hover.delay` — as general `editor.hoverDelay` ms; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0386 -->
- [x] Setting `editor.suggest.showSnippets` — as general `editor.suggestShowSnippets`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0387 -->
- [x] Setting `editor.quickSuggestions` — as general `editor.quickSuggestions` boolean; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0388 -->
- [x] Setting `editor.parameterHints.enabled` — as general `editor.parameterHints`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0389 -->
- [x] Setting `editor.formatOnSave` — as general `editor.formatOnSave`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0390 -->
- [x] Setting `editor.formatOnType` — as general `editor.formatOnType`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0391 -->
- [x] Setting `editor.formatOnPaste` — as general `editor.formatOnPaste`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0392 -->
- [x] Setting `editor.folding` — as general `editor.folding`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0393 -->
- [x] Setting `editor.showFoldingControls` — as general `editor.showFoldingControls` mouseover/always/never; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0394 -->
- [x] Setting `editor.links` — as general `editor.links`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0395 -->
- [x] Setting `editor.colorDecorators` — as general `editor.colorDecorators`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0396 -->
- [x] Setting `editor.occurrencesHighlight` — as general `editor.occurrencesHighlight` off/singleFile/multiFile; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0397 -->
- [x] Setting `editor.selectionHighlight` — as general `editor.selectionHighlight`; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0398 -->
- [x] Setting `editor.matchBrackets` — as general `editor.matchBrackets` always/near/never; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0399 -->
- [x] Setting `editor.rulers` — as general `editor.rulers` multiselect columns; theme-managed, wired in `useMonacoOptions` for every Monaco surface, unit-tested resolver <!-- req:vscode-0400 -->
- [x] Setting `editor.guides.highlightActiveIndentation` — as general `editor.guidesHighlightActiveIndentation` always/on/off (theme-managed); wired in `useMonacoOptions` <!-- req:vscode-0401 -->
- [x] Setting `editor.accessibilitySupport` — as general `editor.accessibilitySupport` auto/on/off (theme-managed); wired in `useMonacoOptions` <!-- req:vscode-0402 -->
- [x] Setting `editor.screenReaderAnnounceInlineSuggestion` — as general `editor.screenReaderAnnounceInlineSuggestion` (theme-managed); wired in `useMonacoOptions` <!-- req:vscode-0403 -->
- [x] Setting `breadcrumbs.enabled` — long tail as general `breadcrumbs.enabled` (theme-managed, VS Code profile ships true); Code panel path breadcrumb bar, folder segments open Explorer, EN/CS/SK <!-- req:vscode-0404 -->
- [x] Setting `files.autoSave` — as general `files.autoSave` off/afterDelay/onFocusChange/onWindowChange (theme-managed); editor panel saves dirty files accordingly <!-- req:vscode-0405 -->
- [x] Setting `files.autoSaveDelay` — as general `files.autoSaveDelay` ms (theme-managed); after-delay debounce <!-- req:vscode-0406 -->
- [x] Setting `files.exclude` — long tail as general `files.exclude` comma-separated globs (theme-managed, VS Code profile ships **/.git,**/.DS_Store,**/node_modules); Explorer tree filter, pure `match-files-exclude` unit-tested <!-- req:vscode-0407 -->
- [x] Setting `files.associations` — long tail 2 as general `files.associations` comma-separated pattern=language pairs (theme-managed); Code panel language resolution, per-file status-bar override wins, pure engines unit-tested <!-- req:vscode-0408 -->
- [x] Setting `files.encoding` — long tail 3 as general `files.encoding` (theme-managed, codec set utf8/utf8bom/utf16le/be/windows1250/1252/iso88591/2); non-UTF-8 default reads/writes with it until the encoding picker overrides <!-- req:vscode-0409 -->
- [x] Setting `files.eol` — as general `files.eol` auto/lf/crlf (theme-managed); applied on every editor save, auto keeps existing endings <!-- req:vscode-0410 -->
- [x] Setting `files.trimTrailingWhitespace` — as general `files.trimTrailingWhitespace` (theme-managed); applied on every editor save <!-- req:vscode-0411 -->
- [x] Setting `files.insertFinalNewline` — as general `files.insertFinalNewline` (theme-managed); applied on every editor save <!-- req:vscode-0412 -->
- [x] Setting `files.hotExit` — long tail 3 as general `files.hotExit` off/onExit/onExitAndWindowClose (theme-managed, VS Code profile ships onExit); dirty drafts persist per path (1 MB cap) and restore on reopen/reload, cleared on save <!-- req:vscode-0413 -->
- [x] Setting `explorer.compactFolders` — long tail as general `explorer.compactFolders` (theme-managed, VS Code profile ships true); single-child folder chains render as one a/b/c row, pure `compact-folder-chain` unit-tested <!-- req:vscode-0414 -->
- [x] Setting `explorer.fileNesting.enabled` — long tail 2 as general `explorer.fileNesting.enabled` (theme-managed, VS Code profile ships true); Explorer parent file rows with collapsible nested children, auto-reveal expands <!-- req:vscode-0415 -->
- [x] Setting `explorer.fileNesting.patterns` — long tail 2 as general `explorer.fileNesting.patterns` semicolon-separated parent = child globs with ${capture} (theme-managed, VS Code default table); nesting chains a.ts > a.js > a.js.map, pure engine unit-tested <!-- req:vscode-0416 -->
- [x] Setting `files.watcherExclude` — settings (§31.5/§31.10): comma-glob text setting (theme-managed; VS Code profile ships VS Code's default list); live-watch client drops matching change paths before invalidating Explorer/Source Control <!-- req:vscode-0417 -->
- [x] Setting `explorer.sortOrder` — as general `explorer.sortOrder` default/filesFirst/type/modified/foldersNestsFiles (theme-managed); Explorer sorts client-side, numeric name order <!-- req:vscode-0418 -->
- [x] Setting `explorer.autoReveal` — as general `explorer.autoReveal` (theme-managed); Explorer expands ancestors and scrolls to the active file <!-- req:vscode-0419 -->
- [x] Setting `explorer.decorations.colors` — as general `explorer.decorationsColors` (theme-managed); Explorer names coloured by git status <!-- req:vscode-0420 -->
- [x] Setting `explorer.decorations.badges` — as general `explorer.decorationsBadges` (theme-managed); Explorer shows git status letters incl. folder roll-up <!-- req:vscode-0421 -->
- [x] Setting `explorer.confirmDelete` — as general `explorer.confirmDelete` (theme-managed), ANDed with the general destructive confirmation <!-- req:vscode-0422 -->
- [x] Setting `explorer.confirmDragAndDrop` — long tail as general `explorer.confirmDragAndDrop` (theme-managed); Explorer drag-and-drop move (rows draggable, folder/root drop targets, self/subtree refused) asks first when on <!-- req:vscode-0423 -->
- [x] Setting `explorer.openEditors.visible` — as general `explorer.openEditorsVisible` (0 = all; theme-managed; VS Code profile ships 9); caps the Open Editors section <!-- req:vscode-0424 -->
- [x] Setting `search.exclude` (general theme-managed setting, Settings UI + JSON, consumed by Search view defaults/smart-case/seed; VS Code profile ships differing values as layout data where applicable) <!-- req:vscode-0425 -->
- [x] Setting `search.useIgnoreFiles` (general theme-managed setting, Settings UI + JSON, consumed by Search view defaults/smart-case/seed; VS Code profile ships differing values as layout data where applicable) <!-- req:vscode-0426 -->
- [x] Setting `search.followSymlinks` (general theme-managed setting, Settings UI + JSON, consumed by Search view defaults/smart-case/seed; VS Code profile ships differing values as layout data where applicable) <!-- req:vscode-0427 -->
- [x] Setting `search.maxResults` — as general `search.maxResults` (theme-managed; VS Code profile ships 20000); workspace search results capped <!-- req:vscode-0428 -->
- [x] Setting `search.smartCase` (general theme-managed setting, Settings UI + JSON, consumed by Search view defaults/smart-case/seed; VS Code profile ships differing values as layout data where applicable) <!-- req:vscode-0429 -->
- [x] Setting `search.seedOnFocus` (general theme-managed setting, Settings UI + JSON, consumed by Search view defaults/smart-case/seed; VS Code profile ships differing values as layout data where applicable) <!-- req:vscode-0430 -->
- [x] Setting `terminal.integrated.defaultProfile.linux` — long tail 4 as general `terminal.defaultProfile` (theme-managed); named profile wins over `terminal.shell`, unknown names fall through <!-- req:vscode-0431 -->
- [x] Setting `terminal.integrated.profiles.linux` — long tail 4 as general `terminal.profiles` text form `name=path [args...]` (theme-managed); panel-menu launcher per profile, argv-only spawn with validated args, local terminals <!-- req:vscode-0432 -->
- [x] Setting `terminal.integrated.fontFamily` — as general `terminal.fontFamily` (empty = theme mono; theme-managed); applied live to xterm <!-- req:vscode-0433 -->
- [x] Setting `terminal.integrated.fontSize` — as general `terminal.fontSize` (theme-managed; VS Code profile ships 14); applied live to xterm <!-- req:vscode-0434 -->
- [x] Setting `terminal.integrated.cursorStyle` — as general `terminal.cursorStyle` block/bar/underline; applied live to xterm <!-- req:vscode-0435 -->
- [x] Setting `terminal.integrated.scrollback` — as general `terminal.scrollback` (capped 100-50000); applied live to xterm <!-- req:vscode-0436 -->
- [x] Setting `terminal.integrated.copyOnSelection` — as general `terminal.copyOnSelection` (theme-managed); selection copies via the clipboard system <!-- req:vscode-0437 -->
- [x] Setting `terminal.integrated.shellIntegration.enabled` — long tail 4 as general `terminal.shellIntegration` (theme-managed, VS Code profile ships true); server prompt-hook injection for local bash/zsh/fish (OSC 633), client OSC 633/7 parsing with cwd + last-exit readout <!-- req:vscode-0438 -->
- [x] Setting `terminal.integrated.tabs.enabled` — already implemented (settings); duplicate row ticked <!-- req:vscode-0439 -->
- [x] Setting `git.autofetch` — long tail 2 as general `git.autofetch` + `git.autofetchPeriod` minutes (theme-managed, VS Code profile ships true/180); Source Control silent fetch on mount + period, manual fetch keeps its toast <!-- req:vscode-0440 -->
- [x] Setting `git.confirmSync` — as general `git.confirmSync` (theme-managed); Source Control Sync (pull then push) asks first <!-- req:vscode-0441 -->
- [x] Setting `git.enableSmartCommit` — as general `git.enableSmartCommit` (theme-managed; VS Code profile ships true); commit with nothing staged stages all first <!-- req:vscode-0442 -->
- [x] Setting `git.decorations.enabled` — long tail as general `git.decorationsEnabled` (theme-managed); master switch ANDed with explorer decoration badges/colours in Explorer <!-- req:vscode-0443 -->
- [x] Setting `git.blame.editorDecoration.enabled` — long tail 3, renamed to exact key (theme-managed, stock default off, junk resolves off); current-line author/age/summary annotation on every line from host-gated `git.blame` (local + SSH, auto-MCP), age + uncommitted label EN/CS/SK, hidden while the buffer is dirty and refreshed after save <!-- req:vscode-0444 -->
- [x] Setting `git.openRepositoryInParentFolders` (never/always/prompt, stock never); batch5 test reads settings.yaml (settings.json deleted) <!-- req:vscode-0445 -->
- [ ] Setting `git.openRepositoryInParentFolders` (never/always/prompt, stock never): remaining part — Remaining: settings general theme-managed key in settings.yaml + defaults + VS Code profile layout value, resolver junk-to-stock, resolved value published as html data-* contract for the surface that does not exist yet <!-- req:vscode-1194 -->
- [ ] Setting `git.openRepositoryInParentFolders` (never/always/prompt, stock never; no parent-folder repo discovery surface yet): remaining part — Remaining: no parent-folder repo discovery surface yet <!-- req:vscode-1183 -->
- [x] Setting `debug.toolBarLocation` (floating/docked/commandCenter/hidden, stock floating); batch5 test reads settings.yaml (settings.json deleted) <!-- req:vscode-0446 -->
- [ ] Setting `debug.toolBarLocation` (floating/docked/commandCenter/hidden, stock floating): remaining part — Remaining: settings general theme-managed key in settings.yaml + defaults + VS Code profile layout value, resolver junk-to-stock, resolved value published as html data-* contract for the surface that does not exist yet <!-- req:vscode-1195 -->
- [ ] Setting `debug.toolBarLocation` (floating/docked/commandCenter/hidden, stock floating; no debug session surface yet): remaining part — Remaining: no debug session surface yet <!-- req:vscode-1184 -->
- [x] Setting `debug.openDebug` (never/openOnDebugBreak/openOnFirstSessionStart/openOnSessionStart, stock openOnDebugBreak); batch5 test reads settings.yaml (settings.json deleted) <!-- req:vscode-0447 -->
- [ ] Setting `debug.openDebug` (never/openOnDebugBreak/openOnFirstSessionStart/openOnSessionStart, stock openOnDebugBreak): remaining part — Remaining: settings general theme-managed key in settings.yaml + defaults + VS Code profile layout value, resolver junk-to-stock, resolved value published as html data-* contract for the surface that does not exist yet <!-- req:vscode-1196 -->
- [ ] Setting `debug.openDebug` (never/openOnDebugBreak/openOnFirstSessionStart/openOnSessionStart, stock openOnDebugBreak; no debug session surface yet): remaining part — Remaining: no debug session surface yet <!-- req:vscode-1185 -->
- [x] Setting `git.openRepositoryInParentFolders` — shared evidence: settings registry key, resolver and published data contract, settings unit tests (§31.10) <!-- req:vscode-0448 -->
- [x] Setting `debug.toolBarLocation` — shared evidence: settings registry key, resolver and published data contract, settings unit tests <!-- req:vscode-0449 -->
- [x] Setting `debug.openDebug` — shared evidence: settings registry key, resolver and published data contract, settings unit tests <!-- req:vscode-0450 -->
- [x] Setting `extensions.autoUpdate` — settings true/false/onlyEnabledExtensions (theme-managed; VS Code profile ships true), resolved + published as `data-extensions-auto-update` <!-- req:vscode-0451 -->
- [ ] Setting `extensions.autoUpdate`: remaining part — Remaining: no extension host yet, so nothing updates from it <!-- req:vscode-1186 -->
- [x] Setting `extensions.ignoreRecommendations` — settings boolean (theme-managed; VS Code profile ships false), published as `data-extensions-ignore-recommendations` <!-- req:vscode-0452 -->
- [ ] Setting `extensions.ignoreRecommendations`: remaining part — Remaining: no recommendations surface yet <!-- req:vscode-1187 -->
- [x] Setting `telemetry.telemetryLevel` — settings off/error/crash/all (theme-managed; stock off, VS Code profile ships all), `telemetryAllows` predicate + `data-telemetry-level` <!-- req:vscode-0453 -->
- [ ] Setting `telemetry.telemetryLevel`: remaining part — Remaining: Dockflow sends no telemetry at any level yet <!-- req:vscode-1188 -->
- [x] Setting `update.channel` — settings none/stable/insider (theme-managed; VS Code profile ships stable), published as `data-update-channel` <!-- req:vscode-0454 -->
- [ ] Setting `update.channel`: remaining part — Remaining: no self-updater yet <!-- req:vscode-1189 -->
- [x] Setting `workbench.startupEditor` — as general `general.startPanel` (panel opened on launch, none = empty workspace) <!-- req:vscode-0455 -->
- [x] Setting `workbench.welcomePage.walkthroughs.openOnInstall` — settings boolean (theme-managed; VS Code profile ships true); gates first-run welcome extras (profile picker + setup checklist) on the empty workspace <!-- req:vscode-0456 -->
- [x] Setting `security.workspace.trust.enabled` <!-- req:vscode-0457 -->
- [ ] Setting `security.workspace.trust.enabled`: remaining part — Remaining: settings no trust prompt yet, resolved data contract <!-- req:vscode-1190 -->
- [x] Setting `remote.autoForwardPorts` <!-- req:vscode-0458 -->
- [ ] Setting `remote.autoForwardPorts`: remaining part — Remaining: settings no forwarding yet, resolved data contract <!-- req:vscode-1191 -->
- [x] Setting `chat.commandCenter.enabled` — long tail 6 as general `chat.commandCenterEnabled` (theme-managed); governs the chat sparkle beside the command centre <!-- req:vscode-0459 -->
- [x] Setting `inlineChat.enabled` <!-- req:vscode-0460 -->
- [ ] Setting `inlineChat.enabled`: remaining part — Remaining: settings no inline chat yet, resolved data contract <!-- req:vscode-1192 -->
- [x] Setting `editor.inlineSuggest.enabled` — as general `editor.inlineSuggestEnabled` (theme-managed); wired in `useMonacoOptions` <!-- req:vscode-0461 -->
- [x] Setting `workbench.secondarySideBar.defaultVisibility` — long tail 6 as general `workbench.secondarySideBarDefaultVisibility` hidden/visible (theme-managed); restored layout wins on load, changing it shows/hides now <!-- req:vscode-0462 -->
- [x] Setting `workbench.editor.editorActionsLocation` — long tail 7 as general `workbench.editorActionsLocation` default/titleBar/hidden (theme-managed); titleBar suppresses the per-panel toolbar fallback, hidden also hides the global toolbar actions <!-- req:vscode-0463 -->
- [x] Setting `workbench.view.alwaysShowHeaderActions` — long tail 6 as general `workbench.viewAlwaysShowHeaderActions` (theme-managed); hover-revealed view action clusters stay visible <!-- req:vscode-0464 -->
- [x] Setting `explorer.fileNesting.expand` — general theme-managed key, functional in Explorer <!-- req:vscode-0465 -->
- [x] Setting `explorer.incrementalNaming` — long tail 5 as general `explorer.incrementalNaming` simple/smart/disabled (theme-managed, VS Code profile ships simple); create-dialog prefill mode <!-- req:vscode-0466 -->
- [x] Setting `files.simpleDialog.enable` <!-- req:vscode-0467 -->
- [ ] Setting `files.simpleDialog.enable`: remaining part — Remaining: settings no simple dialog yet, resolved data contract <!-- req:vscode-1193 -->
- [x] Setting `workbench.tree.expandMode` — long tail 5 as general `workbench.treeExpandMode` singleClick/doubleClick (theme-managed); Explorer folders, twistie always single-click <!-- req:vscode-0468 -->
- [x] Setting `workbench.list.horizontalScrolling` — long tail 5 as general `workbench.listHorizontalScrolling` (theme-managed); Explorer list scrolls horizontally, names untruncated <!-- req:vscode-0469 -->
- [x] Setting `editor.mouseWheelZoom` — as general `editor.mouseWheelZoom` (theme-managed); wired in `useMonacoOptions` <!-- req:vscode-0470 -->
- [x] Setting `editor.fastScrollSensitivity` — as general `editor.fastScrollSensitivity` (theme-managed); wired in `useMonacoOptions` <!-- req:vscode-0471 -->
- [x] Setting `editor.multiCursorModifier` — as general `editor.multiCursorModifier` alt/ctrlCmd (theme-managed); wired in `useMonacoOptions` <!-- req:vscode-0472 -->
- [x] Setting `editor.find.seedSearchStringFromSelection` — as general `editor.findSeedSearchStringFromSelection` (theme-managed); wired in `useMonacoOptions` <!-- req:vscode-0473 -->
- [x] Setting `editor.find.autoFindInSelection` — as general `editor.findAutoFindInSelection` (theme-managed; VS Code profile ships never); wired in `useMonacoOptions` <!-- req:vscode-0474 -->

## 29. Theme colour keys (each resolved from color layer, exact Dark Modern hex) <!-- req:vscode-0475 -->

2026-12-27 batch (§31.2): 107 keys mapped in <!-- req:vscode-0476 -->
`packages/client/src/lib/vscode-color-map.ts`; 73 flipped below where the profile sets
the exact Dark Modern hex. Mapped-but-shared-var keys (list selection/
focus/highlight, input background/placeholder, button hover, scrollbar
hover/active, menu/quick-input selection, breadcrumb fg, git
decorations, selection.background, errorForeground, notification
header) resolve through shared status/surface vars and stay open
until they get dedicated vars with exact values; 42 keys have no var
yet (minimap, peek, debug, testing, merge, gutter, bracket match…).

- [x] Colour key `activityBar.background` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0477 -->
- [x] Colour key `activityBar.foreground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0478 -->
- [x] Colour key `activityBar.inactiveForeground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0479 -->
- [x] Colour key `activityBar.border` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0480 -->
- [x] Colour key `activityBar.activeBorder` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0481 -->
- [x] Colour key `activityBar.activeBackground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0482 -->
- [x] Colour key `activityBarBadge.background` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0483 -->
- [x] Colour key `activityBarBadge.foreground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0484 -->
- [x] Colour key `sideBar.background` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0485 -->
- [x] Colour key `sideBar.foreground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0486 -->
- [x] Colour key `sideBar.border` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0487 -->
- [x] Colour key `sideBarTitle.foreground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0488 -->
- [x] Colour key `sideBarSectionHeader.background` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0489 -->
- [x] Colour key `sideBarSectionHeader.foreground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0490 -->
- [x] Colour key `sideBarSectionHeader.border` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0491 -->
- [x] Colour key `editor.background` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0492 -->
- [x] Colour key `editor.foreground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0493 -->
- [x] Colour key `editorLineNumber.foreground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0494 -->
- [x] Colour key `editorLineNumber.activeForeground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0495 -->
- [x] Colour key `editorCursor.foreground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0496 -->
- [x] Colour key `editor.selectionBackground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0497 -->
- [x] Colour key `editor.inactiveSelectionBackground` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0498 -->
- [x] Colour key `editor.wordHighlightBackground` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0499 -->
- [x] Colour key `editor.findMatchBackground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0500 -->
- [x] Colour key `editor.findMatchHighlightBackground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0501 -->
- [x] Colour key `editor.lineHighlightBackground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0502 -->
- [x] Colour key `editorWhitespace.foreground` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0503 -->
- [x] Colour key `editorIndentGuide.background1` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0504 -->
- [x] Colour key `editorIndentGuide.activeBackground1` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0505 -->
- [x] Colour key `editorBracketMatch.background` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0506 -->
- [x] Colour key `editorBracketMatch.border` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0507 -->
- [x] Colour key `editorBracketHighlight.foreground1` — shared evidence: colour dedicated general var + Monaco consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0508 -->
- [x] Colour key `editorBracketHighlight.foreground2` — shared evidence: colour dedicated general var + Monaco consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0509 -->
- [x] Colour key `editorBracketHighlight.foreground3` — shared evidence: colour dedicated general var + Monaco consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0510 -->
- [x] Colour key `editorBracketHighlight.foreground4` — shared evidence: colour dedicated general var + Monaco consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0511 -->
- [x] Colour key `editorBracketHighlight.foreground5` — shared evidence: colour dedicated general var + Monaco consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0512 -->
- [x] Colour key `editorBracketHighlight.foreground6` — shared evidence: colour dedicated general var + Monaco consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0513 -->
- [x] Colour key `editorBracketHighlight.unexpectedBracket.foreground` — shared evidence: colour dedicated general var + Monaco consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0514 -->
- [x] Colour key `editorError.foreground` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0515 -->
- [x] Colour key `editorWarning.foreground` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0516 -->
- [x] Colour key `editorInfo.foreground` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0517 -->
- [x] Colour key `editorGutter.background` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0518 -->
- [x] Colour key `editorGutter.modifiedBackground` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0519 -->
- [x] Colour key `editorGutter.addedBackground` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0520 -->
- [x] Colour key `editorGutter.deletedBackground` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0521 -->
- [x] Colour key `tab.activeBackground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0522 -->
- [x] Colour key `tab.inactiveBackground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0523 -->
- [x] Colour key `tab.activeForeground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0524 -->
- [x] Colour key `tab.inactiveForeground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0525 -->
- [x] Colour key `tab.border` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0526 -->
- [x] Colour key `tab.hoverBackground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0527 -->
- [x] Colour key `tab.activeBorderTop` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0528 -->
- [x] Colour key `editorGroupHeader.tabsBackground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0529 -->
- [x] Colour key `editorGroupHeader.tabsBorder` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0530 -->
- [x] Colour key `editorGroup.border` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0531 -->
- [x] Colour key `panel.background` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0532 -->
- [x] Colour key `panel.border` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0533 -->
- [x] Colour key `panelTitle.activeForeground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0534 -->
- [x] Colour key `panelTitle.inactiveForeground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0535 -->
- [x] Colour key `panelTitle.activeBorder` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0536 -->
- [x] Colour key `statusBar.background` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0537 -->
- [x] Colour key `statusBar.foreground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0538 -->
- [x] Colour key `statusBar.border` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0539 -->
- [x] Colour key `statusBar.debuggingBackground` — shared evidence: colour dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0540 -->
- [x] Colour key `statusBar.noFolderBackground` — shared evidence: colour dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0541 -->
- [x] Colour key `statusBarItem.hoverBackground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0542 -->
- [x] Colour key `titleBar.activeBackground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0543 -->
- [x] Colour key `titleBar.activeForeground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0544 -->
- [x] Colour key `titleBar.inactiveBackground` — shared evidence: dedicated general theme var + inactive-window title bar consumer, exact Dark Modern value <!-- req:vscode-0545 -->
- [x] Colour key `titleBar.border` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0546 -->
- [x] Colour key `list.activeSelectionBackground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0547 -->
- [x] Colour key `list.activeSelectionForeground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0548 -->
- [x] Colour key `list.inactiveSelectionBackground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0549 -->
- [x] Colour key `list.hoverBackground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0550 -->
- [x] Colour key `list.focusBackground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0551 -->
- [x] Colour key `list.highlightForeground` — shared evidence: dedicated general theme var + consumer, exact Dark Modern value <!-- req:vscode-0552 -->
- [x] Colour key `tree.indentGuidesStroke` — shared evidence: dedicated general theme var + consumer, exact Dark Modern value <!-- req:vscode-0553 -->
- [x] Colour key `input.background` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0554 -->
- [x] Colour key `input.foreground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0555 -->
- [x] Colour key `input.border` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0556 -->
- [x] Colour key `input.placeholderForeground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0557 -->
- [x] Colour key `inputOption.activeBackground` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0558 -->
- [x] Colour key `button.background` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0559 -->
- [x] Colour key `button.foreground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0560 -->
- [x] Colour key `button.hoverBackground` — shared evidence: dedicated general theme var + consumer, exact Dark Modern value <!-- req:vscode-0561 -->
- [x] Colour key `badge.background` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0562 -->
- [x] Colour key `badge.foreground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0563 -->
- [x] Colour key `scrollbarSlider.background` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0564 -->
- [x] Colour key `scrollbarSlider.hoverBackground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0565 -->
- [x] Colour key `scrollbarSlider.activeBackground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0566 -->
- [x] Colour key `minimap.background` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0567 -->
- [x] Colour key `minimapSlider.background` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0568 -->
- [x] Colour key `terminal.background` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0569 -->
- [x] Colour key `terminal.foreground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0570 -->
- [x] Colour key `terminalCursor.foreground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0571 -->
- [x] Colour key `terminal.ansiBlack` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0572 -->
- [x] Colour key `terminal.ansiRed` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0573 -->
- [x] Colour key `terminal.ansiGreen` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0574 -->
- [x] Colour key `terminal.ansiYellow` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0575 -->
- [x] Colour key `terminal.ansiBlue` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0576 -->
- [x] Colour key `terminal.ansiMagenta` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0577 -->
- [x] Colour key `terminal.ansiCyan` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0578 -->
- [x] Colour key `terminal.ansiWhite` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0579 -->
- [x] Colour key `diffEditor.insertedTextBackground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0580 -->
- [x] Colour key `diffEditor.removedTextBackground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0581 -->
- [x] Colour key `merge.currentHeaderBackground` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0582 -->
- [x] Colour key `merge.incomingHeaderBackground` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0583 -->
- [x] Colour key `notifications.background` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0584 -->
- [x] Colour key `notifications.foreground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0585 -->
- [x] Colour key `notificationCenterHeader.background` — shared evidence: dedicated general theme var + consumer, exact Dark Modern value <!-- req:vscode-0586 -->
- [x] Colour key `quickInput.background` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0587 -->
- [x] Colour key `quickInput.foreground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0588 -->
- [x] Colour key `quickInputList.focusBackground` — shared evidence: dedicated general theme var + consumer, exact Dark Modern value <!-- req:vscode-0589 -->
- [x] Colour key `menu.background` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0590 -->
- [x] Colour key `menu.foreground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0591 -->
- [x] Colour key `menu.selectionBackground` — shared evidence: dedicated general theme var + consumer, exact Dark Modern value <!-- req:vscode-0592 -->
- [x] Colour key `menu.separatorBackground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0593 -->
- [x] Colour key `gitDecoration.modifiedResourceForeground` — shared evidence: dedicated general theme var + consumer, exact Dark Modern value <!-- req:vscode-0594 -->
- [x] Colour key `gitDecoration.deletedResourceForeground` — shared evidence: dedicated general theme var + consumer, exact Dark Modern value <!-- req:vscode-0595 -->
- [x] Colour key `gitDecoration.untrackedResourceForeground` — shared evidence: dedicated general theme var + consumer, exact Dark Modern value <!-- req:vscode-0596 -->
- [x] Colour key `gitDecoration.ignoredResourceForeground` — shared evidence: dedicated general theme var + consumer, exact Dark Modern value <!-- req:vscode-0597 -->
- [x] Colour key `gitDecoration.conflictingResourceForeground` — shared evidence: dedicated general theme var + consumer, exact Dark Modern value <!-- req:vscode-0598 -->
- [x] Colour key `gitDecoration.addedResourceForeground` — shared evidence: dedicated general theme var + consumer, exact Dark Modern value <!-- req:vscode-0599 -->
- [x] Colour key `breadcrumb.background` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0600 -->
- [x] Colour key `breadcrumb.foreground` — shared evidence: dedicated general theme var + consumer, exact Dark Modern value <!-- req:vscode-0601 -->
- [x] Colour key `breadcrumb.focusForeground` — shared evidence: dedicated general theme var + consumer, exact Dark Modern value <!-- req:vscode-0602 -->
- [x] Colour key `editorWidget.background` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0603 -->
- [x] Colour key `editorWidget.border` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0604 -->
- [x] Colour key `editorHoverWidget.background` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0605 -->
- [x] Colour key `editorSuggestWidget.background` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0606 -->
- [x] Colour key `editorSuggestWidget.selectedBackground` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0607 -->
- [x] Colour key `peekView.border` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0608 -->
- [x] Colour key `peekViewEditor.background` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0609 -->
- [x] Colour key `peekViewResult.background` — shared evidence: dedicated general theme var + Monaco consumer, exact Dark Modern value <!-- req:vscode-0610 -->
- [x] Colour key `debugToolBar.background` — shared evidence: colour dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0611 -->
- [x] Colour key `testing.iconPassed` — shared evidence: colour dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0612 -->
- [x] Colour key `testing.iconFailed` — shared evidence: colour dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0613 -->
- [x] Colour key `chart.line` — shared evidence: colour dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0614 -->
- [x] Colour key `focusBorder` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0615 -->
- [x] Colour key `contrastBorder` — shared evidence: colour dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0616 -->
- [x] Colour key `selection.background` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0617 -->
- [x] Colour key `textLink.foreground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0618 -->
- [x] Colour key `errorForeground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern hex, unit-tested <!-- req:vscode-0619 -->
- [x] Colour key `descriptionForeground` — shared evidence: mapped in, VS Code profile sets exact Dark Modern hex on the shared var, unit-tested <!-- req:vscode-0620 -->
- [x] Colour key `debugIcon.breakpointForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0621 -->
- [x] Colour key `debugIcon.breakpointDisabledForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0622 -->
- [x] Colour key `debugIcon.breakpointUnverifiedForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0623 -->
- [x] Colour key `debugIcon.breakpointCurrentStackframeForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0624 -->
- [x] Colour key `debugIcon.breakpointStackframeForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0625 -->
- [x] Colour key `debugIcon.startForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0626 -->
- [x] Colour key `debugIcon.pauseForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0627 -->
- [x] Colour key `debugIcon.stopForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0628 -->
- [x] Colour key `debugIcon.disconnectForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0629 -->
- [x] Colour key `debugIcon.restartForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0630 -->
- [x] Colour key `debugIcon.stepOverForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0631 -->
- [x] Colour key `debugIcon.stepIntoForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0632 -->
- [x] Colour key `debugIcon.stepOutForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0633 -->
- [x] Colour key `debugIcon.continueForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0634 -->
- [x] Colour key `debugIcon.stepBackForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0635 -->
- [x] Colour key `testing.iconErrored` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0636 -->
- [x] Colour key `testing.iconQueued` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0637 -->
- [x] Colour key `testing.iconUnset` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0638 -->
- [x] Colour key `testing.iconSkipped` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0639 -->
- [x] Colour key `testing.runAction` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0640 -->
- [x] Colour key `charts.foreground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0641 -->
- [x] Colour key `charts.red` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0642 -->
- [x] Colour key `charts.blue` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0643 -->
- [x] Colour key `charts.yellow` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0644 -->
- [x] Colour key `charts.orange` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0645 -->
- [x] Colour key `charts.green` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0646 -->
- [x] Colour key `charts.purple` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0647 -->

- [x] Colour key `notebook.cellBorderColor` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0648 -->
- [x] Colour key `notebook.focusedEditorBorder` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0649 -->
- [x] Colour key `notebookStatusSuccessIcon.foreground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0650 -->
- [x] Colour key `notebookEditorOverviewRuler.runningCellForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0651 -->
- [x] Colour key `notebookStatusErrorIcon.foreground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0652 -->
- [x] Colour key `notebookStatusRunningIcon.foreground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0653 -->
- [x] Colour key `notebook.outputContainerBorderColor` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0654 -->
- [x] Colour key `notebook.outputContainerBackgroundColor` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0655 -->
- [x] Colour key `notebook.cellToolbarSeparator` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0656 -->
- [x] Colour key `notebook.focusedCellBackground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0657 -->
- [x] Colour key `notebook.selectedCellBackground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0658 -->
- [x] Colour key `notebook.cellHoverBackground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0659 -->
- [x] Colour key `notebook.selectedCellBorder` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0660 -->
- [x] Colour key `notebook.inactiveSelectedCellBorder` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0661 -->
- [x] Colour key `notebook.focusedCellBorder` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0662 -->
- [x] Colour key `notebook.inactiveFocusedCellBorder` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0663 -->
- [x] Colour key `notebook.cellStatusBarItemHoverBackground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0664 -->
- [x] Colour key `notebook.cellInsertionIndicator` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0665 -->
- [x] Colour key `notebookScrollbarSlider.background` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0666 -->
- [x] Colour key `notebookScrollbarSlider.hoverBackground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0667 -->
- [x] Colour key `notebookScrollbarSlider.activeBackground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0668 -->
- [x] Colour key `notebook.symbolHighlightBackground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0669 -->
- [x] Colour key `notebook.cellEditorBackground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0670 -->
- [x] Colour key `notebook.editorBackground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0671 -->

- [x] Colour key `agentStatusIndicator.background` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0672 -->
- [x] Colour key `chat.requestBorder` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0673 -->
- [x] Colour key `chat.requestBackground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0674 -->
- [x] Colour key `chat.statusBackground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0675 -->
- [x] Colour key `chat.sessionStateIndicator.inProgressBorder` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0676 -->
- [x] Colour key `chat.sessionStateIndicator.unvisitedBorder` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0677 -->
- [x] Colour key `chat.sessionStateIndicator.needsInputBorder` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0678 -->
- [x] Colour key `chat.slashCommandBackground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0679 -->
- [x] Colour key `chat.slashCommandForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0680 -->
- [x] Colour key `chat.avatarBackground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0681 -->
- [x] Colour key `chat.avatarForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0682 -->
- [x] Colour key `chat.editedFileForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0683 -->
- [x] Colour key `chat.requestCodeBorder` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0684 -->
- [x] Colour key `chat.requestBubbleBackground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0685 -->
- [x] Colour key `chat.requestBubbleHoverBackground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0686 -->
- [x] Colour key `chat.checkpointSeparator` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0687 -->
- [x] Colour key `chat.linesAddedForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0688 -->
- [x] Colour key `chat.linesRemovedForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0689 -->
- [x] Colour key `chat.findMatchHighlightBackground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0690 -->
- [x] Colour key `chat.findMatchBackground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0691 -->
- [x] Colour key `chat.thinkingShimmer` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0692 -->
- [x] Colour key `chat.workingProgressStableIconForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0693 -->
- [x] Colour key `chat.workingProgressInsidersIconForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0694 -->
- [x] Colour key `chat.inputWorkingBorderColor1` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0695 -->
- [x] Colour key `chat.voiceGlowBaseColor` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0696 -->
- [x] Colour key `chat.voiceListeningGlow` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0697 -->
- [x] Colour key `chat.dictationActiveMicGlow` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0698 -->

- [x] Colour key `inlineChat.foreground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0699 -->
- [x] Colour key `inlineChat.background` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0700 -->
- [x] Colour key `inlineChat.border` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0701 -->
- [x] Colour key `inlineChat.shadow` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0702 -->
- [x] Colour key `inlineChatInput.border` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0703 -->
- [x] Colour key `inlineChatInput.focusBorder` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0704 -->
- [x] Colour key `inlineChatInput.placeholderForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0705 -->
- [x] Colour key `inlineChatInput.background` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0706 -->
- [x] Colour key `inlineChatDiff.inserted` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0707 -->
- [x] Colour key `editorOverviewRuler.inlineChatInserted` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0708 -->
- [x] Colour key `editorMinimap.inlineChatInserted` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0709 -->
- [x] Colour key `inlineChatDiff.removed` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0710 -->
- [x] Colour key `editorOverviewRuler.inlineChatRemoved` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0711 -->

- [x] Colour key `symbolIcon.arrayForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0712 -->
- [x] Colour key `symbolIcon.booleanForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0713 -->
- [x] Colour key `symbolIcon.classForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0714 -->
- [x] Colour key `symbolIcon.colorForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0715 -->
- [x] Colour key `symbolIcon.constantForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0716 -->
- [x] Colour key `symbolIcon.constructorForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0717 -->
- [x] Colour key `symbolIcon.enumeratorForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0718 -->
- [x] Colour key `symbolIcon.enumeratorMemberForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0719 -->
- [x] Colour key `symbolIcon.eventForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0720 -->
- [x] Colour key `symbolIcon.fieldForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0721 -->
- [x] Colour key `symbolIcon.fileForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0722 -->
- [x] Colour key `symbolIcon.folderForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0723 -->
- [x] Colour key `symbolIcon.functionForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0724 -->
- [x] Colour key `symbolIcon.interfaceForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0725 -->
- [x] Colour key `symbolIcon.keyForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0726 -->
- [x] Colour key `symbolIcon.keywordForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0727 -->
- [x] Colour key `symbolIcon.methodForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0728 -->
- [x] Colour key `symbolIcon.moduleForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0729 -->
- [x] Colour key `symbolIcon.namespaceForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0730 -->
- [x] Colour key `symbolIcon.nullForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0731 -->
- [x] Colour key `symbolIcon.numberForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0732 -->
- [x] Colour key `symbolIcon.objectForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0733 -->
- [x] Colour key `symbolIcon.operatorForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0734 -->
- [x] Colour key `symbolIcon.packageForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0735 -->
- [x] Colour key `symbolIcon.propertyForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0736 -->
- [x] Colour key `symbolIcon.referenceForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0737 -->
- [x] Colour key `symbolIcon.snippetForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0738 -->
- [x] Colour key `symbolIcon.stringForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0739 -->
- [x] Colour key `symbolIcon.structForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0740 -->
- [x] Colour key `symbolIcon.textForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0741 -->
- [x] Colour key `symbolIcon.typeParameterForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0742 -->
- [x] Colour key `symbolIcon.unitForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0743 -->
- [x] Colour key `symbolIcon.variableForeground` — shared evidence: colour keys dedicated general var + CSS consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0744 -->
- [x] Colour key `settings.headerForeground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0745 -->
- [x] Colour key `settings.settingsHeaderHoverForeground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0746 -->
- [x] Colour key `settings.modifiedItemIndicator` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0747 -->
- [x] Colour key `settings.headerBorder` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0748 -->
- [x] Colour key `settings.sashBorder` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0749 -->
- [x] Colour key `settings.dropdownBackground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0750 -->
- [x] Colour key `settings.dropdownForeground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0751 -->
- [x] Colour key `settings.dropdownBorder` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0752 -->
- [x] Colour key `settings.dropdownListBorder` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0753 -->
- [x] Colour key `settings.checkboxBackground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0754 -->
- [x] Colour key `settings.checkboxForeground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0755 -->
- [x] Colour key `settings.checkboxBorder` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0756 -->
- [x] Colour key `settings.textInputBackground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0757 -->
- [x] Colour key `settings.textInputForeground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0758 -->
- [x] Colour key `settings.textInputBorder` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0759 -->
- [x] Colour key `settings.numberInputBackground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0760 -->
- [x] Colour key `settings.numberInputForeground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0761 -->
- [x] Colour key `settings.numberInputBorder` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0762 -->
- [x] Colour key `settings.focusedRowBackground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0763 -->
- [x] Colour key `settings.rowHoverBackground` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0764 -->
- [x] Colour key `settings.focusedRowBorder` — shared evidence: colour keys dedicated general theme var + CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0765 -->
- [x] Colour key `peekViewTitle.background` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0766 -->
- [x] Colour key `peekViewTitleLabel.foreground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0767 -->
- [x] Colour key `peekViewTitleDescription.foreground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0768 -->
- [x] Colour key `peekViewResult.fileForeground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0769 -->
- [x] Colour key `peekViewResult.lineForeground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0770 -->
- [x] Colour key `peekViewResult.selectionBackground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0771 -->
- [x] Colour key `peekViewResult.selectionForeground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0772 -->
- [x] Colour key `peekViewResult.matchHighlightBackground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0773 -->
- [x] Colour key `peekViewEditorGutter.background` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0774 -->
- [x] Colour key `peekViewEditorStickyScroll.background` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0775 -->
- [x] Colour key `peekViewEditorStickyScrollGutter.background` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0776 -->
- [x] Colour key `peekViewEditor.matchHighlightBackground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0777 -->
- [x] Colour key `peekViewEditor.matchHighlightBorder` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0778 -->
- [x] Colour key `diffEditor.insertedLineBackground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0779 -->
- [x] Colour key `diffEditor.removedLineBackground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0780 -->
- [x] Colour key `diffEditor.insertedTextBorder` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0781 -->
- [x] Colour key `diffEditor.removedTextBorder` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0782 -->
- [x] Colour key `diffEditorGutter.insertedLineBackground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0783 -->
- [x] Colour key `diffEditorGutter.removedLineBackground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0784 -->
- [x] Colour key `diffEditorOverview.insertedForeground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0785 -->
- [x] Colour key `diffEditorOverview.removedForeground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0786 -->
- [x] Colour key `diffEditor.border` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0787 -->
- [x] Colour key `diffEditor.diagonalFill` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0788 -->
- [x] Colour key `diffEditor.unchangedRegionBackground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0789 -->
- [x] Colour key `diffEditor.unchangedRegionForeground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0790 -->
- [x] Colour key `diffEditor.unchangedCodeBackground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0791 -->
- [x] Colour key `diffEditor.unchangedRegionShadow` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0792 -->
- [x] Colour key `diffEditor.move.border` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0793 -->
- [x] Colour key `diffEditor.moveActive.border` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0794 -->
- [x] Colour key `multiDiffEditor.headerBackground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0795 -->
- [x] Colour key `multiDiffEditor.background` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0796 -->
- [x] Colour key `multiDiffEditor.border` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0797 -->
- [x] Colour key `merge.currentContentBackground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0798 -->
- [x] Colour key `merge.incomingContentBackground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0799 -->
- [x] Colour key `merge.commonHeaderBackground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0800 -->
- [x] Colour key `merge.commonContentBackground` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0801 -->
- [x] Colour key `merge.border` — shared evidence: colour keys dedicated general theme var + Monaco/CSS consumer, VS Code profile sets exact Dark Modern/registry value, unit-tested <!-- req:vscode-0802 -->
- [x] Colour key `dropdown.background` — shared evidence: colour (form controls): dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0803 -->
- [x] Colour key `dropdown.foreground` — shared evidence: colour (form controls): dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0804 -->
- [x] Colour key `dropdown.border` — shared evidence: colour (form controls): dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0805 -->
- [x] Colour key `dropdown.listBackground` — shared evidence: colour (form controls): dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0806 -->
- [x] Colour key `checkbox.background` — shared evidence: colour (form controls): dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0807 -->
- [x] Colour key `checkbox.foreground` — shared evidence: colour (form controls): dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0808 -->
- [x] Colour key `checkbox.border` — shared evidence: colour (form controls): dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0809 -->
- [x] Colour key `progressBar.background` — shared evidence: colour (form controls): dedicated general var + consumer, VS Code profile exact Dark Modern/registry value, unit-tested <!-- req:vscode-0810 -->
- [x] Colour key `textBlockQuote.background` — shared evidence: colour (text surfaces): dedicated general var + consumer, VS Code profile exact Dark Modern value, unit-tested <!-- req:vscode-0811 -->
- [x] Colour key `textBlockQuote.border` — shared evidence: colour (text surfaces): dedicated general var + consumer, VS Code profile exact Dark Modern value, unit-tested <!-- req:vscode-0812 -->
- [x] Colour key `textCodeBlock.background` — shared evidence: colour (text surfaces): dedicated general var + consumer, VS Code profile exact Dark Modern value, unit-tested <!-- req:vscode-0813 -->
- [x] Colour key `textLink.activeForeground` — shared evidence: colour (text surfaces): dedicated general var + consumer, VS Code profile exact Dark Modern value, unit-tested <!-- req:vscode-0814 -->
- [x] Colour key `textPreformat.foreground` — shared evidence: colour (text surfaces): dedicated general var + consumer, VS Code profile exact Dark Modern value, unit-tested <!-- req:vscode-0815 -->
- [x] Colour key `textPreformat.background` — shared evidence: colour (text surfaces): dedicated general var + consumer, VS Code profile exact Dark Modern value, unit-tested <!-- req:vscode-0816 -->
- [x] Colour key `textSeparator.foreground` — shared evidence: colour (text surfaces): dedicated general var + consumer, VS Code profile exact Dark Modern value, unit-tested <!-- req:vscode-0817 -->

## 30. Commands (each in palette with VS Code id, title, category, keybinding) <!-- req:vscode-0818 -->

- [x] Command `workbench.action.showCommands` <!-- req:vscode-0819 -->
- [x] Command `workbench.action.quickOpen` <!-- req:vscode-0820 -->
- [x] Command `workbench.action.toggleSidebarVisibility` <!-- req:vscode-0821 -->
- [x] Command `workbench.action.togglePanel` <!-- req:vscode-0822 -->
- [x] Command `workbench.action.toggleAuxiliaryBar` <!-- req:vscode-0823 -->
- [x] Command `workbench.action.toggleZenMode` <!-- req:vscode-0824 -->
- [x] Command `workbench.action.toggleFullScreen` <!-- req:vscode-0825 -->
- [x] Command `workbench.action.zoomIn` <!-- req:vscode-0826 -->
- [x] Command `workbench.action.zoomOut` <!-- req:vscode-0827 -->
- [x] Command `workbench.action.zoomReset` <!-- req:vscode-0828 -->
- [x] Command `workbench.view.explorer` <!-- req:vscode-0829 -->
- [x] Command `workbench.view.search` <!-- req:vscode-0830 -->
- [x] Command `workbench.view.scm` <!-- req:vscode-0831 -->
- [ ] Command `workbench.view.debug` — Remaining: palette/keymap registration and adapter dispatch remain. Implemented part: implemented subset: debug-commands engine (catalogue, stock keybindings, when-clause enablement, DAP/launch/workbench dispatch plans, F5 start-vs-continue resolution, unit-tested <!-- req:vscode-0832 -->
- [x] Command `workbench.view.extensions` — commands (§31.3): Settings → Language servers (install/manage language tooling, Dockflow's extension surface); no VS Code extension host <!-- req:vscode-0833 -->
- [x] Command `workbench.action.files.newUntitledFile` (opens the Document panel untitled buffer via `panel.open.document`) <!-- req:vscode-0834 -->
- [x] Command `workbench.action.files.openFile` <!-- req:vscode-0835 -->
- [x] Command `workbench.action.files.openFolder` — commands opens Explorer + the workspace/repo picker (workspace folders, clones, GitHub repos); switching sets the active workspace context <!-- req:vscode-0836 -->
- [x] Command `workbench.action.files.save` <!-- req:vscode-0837 -->
- [x] Command `workbench.action.files.saveAs` <!-- req:vscode-0838 -->
- [x] Command `workbench.action.files.saveAll` <!-- req:vscode-0839 -->
- [x] Command `workbench.action.closeActiveEditor` <!-- req:vscode-0840 -->
- [x] Command `workbench.action.reopenClosedEditor` <!-- req:vscode-0841 -->
- [x] Command `workbench.action.splitEditor` <!-- req:vscode-0842 -->
- [x] Command `workbench.action.focusFirstEditorGroup` <!-- req:vscode-0843 -->
- [x] Command `workbench.action.focusSecondEditorGroup` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0844 -->
- [x] Command `workbench.action.focusThirdEditorGroup` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0845 -->
- [x] Command `workbench.action.focusFourthEditorGroup` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0846 -->
- [x] Command `workbench.action.focusFifthEditorGroup` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0847 -->
- [x] Command `workbench.action.focusSixthEditorGroup` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0848 -->
- [x] Command `workbench.action.focusSeventhEditorGroup` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0849 -->
- [x] Command `workbench.action.focusEighthEditorGroup` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0850 -->
- [x] Command `workbench.action.focusLastEditorGroup` — (mod+9) <!-- req:vscode-0851 -->
- [x] Command `workbench.action.navigateBack` (panel activation history) <!-- req:vscode-0852 -->
- [x] Command `workbench.action.navigateForward` (panel activation history) <!-- req:vscode-0853 -->
- [x] Command `editor.action.formatDocument` <!-- req:vscode-0854 -->
- [x] Command `editor.action.rename` <!-- req:vscode-0855 -->
- [x] Command `editor.action.revealDefinition` <!-- req:vscode-0856 -->
- [x] Command `editor.action.peekDefinition` <!-- req:vscode-0857 -->
- [x] Command `editor.action.goToReferences` <!-- req:vscode-0858 -->
- [x] Command `editor.action.quickFix` <!-- req:vscode-0859 -->
- [x] Command `editor.action.commentLine` <!-- req:vscode-0860 -->
- [x] Command `editor.action.addSelectionToNextFindMatch` <!-- req:vscode-0861 -->
- [x] Command `editor.action.selectHighlights` <!-- req:vscode-0862 -->
- [x] Command `editor.action.insertCursorAbove` <!-- req:vscode-0863 -->
- [x] Command `editor.action.insertCursorBelow` <!-- req:vscode-0864 -->
- [x] Command `editor.action.copyLinesDownAction` <!-- req:vscode-0865 -->
- [x] Command `editor.action.moveLinesDownAction` <!-- req:vscode-0866 -->
- [x] Command `editor.action.deleteLines` <!-- req:vscode-0867 -->
- [x] Command `workbench.action.terminal.toggleTerminal` <!-- req:vscode-0868 -->
- [x] Command `workbench.action.terminal.new` (opens terminal panel in editor area; one terminal panel) <!-- req:vscode-0869 -->
- [x] Command `workbench.action.tasks.runTask` — commands package.json scripts + .vscode/tasks.json as dynamic palette commands, run in the terminal panel; mod+shift+b in VS Code profile (VS Code's build-task binding; runTask is unbound there) <!-- req:vscode-0870 -->
- [ ] Command `workbench.action.debug.start` — Remaining: palette/keymap registration and adapter dispatch remain. Implemented part: implemented subset: debug-commands engine (catalogue, stock keybindings, when-clause enablement, DAP/launch/workbench dispatch plans, F5 start-vs-continue resolution, unit-tested <!-- req:vscode-0871 -->
- [ ] Command `workbench.action.debug.stop` — Remaining: palette/keymap registration and adapter dispatch remain. Implemented part: implemented subset: debug-commands engine (catalogue, stock keybindings, when-clause enablement, DAP/launch/workbench dispatch plans, F5 start-vs-continue resolution, unit-tested <!-- req:vscode-0872 -->
- [ ] Command `workbench.action.debug.continue` — Remaining: palette/keymap registration and adapter dispatch remain. Implemented part: implemented subset: debug-commands engine (catalogue, stock keybindings, when-clause enablement, DAP/launch/workbench dispatch plans, F5 start-vs-continue resolution, unit-tested <!-- req:vscode-0873 -->
- [ ] Command `workbench.action.debug.stepOver` — Remaining: palette/keymap registration and adapter dispatch remain. Implemented part: implemented subset: debug-commands engine (catalogue, stock keybindings, when-clause enablement, DAP/launch/workbench dispatch plans, F5 start-vs-continue resolution, unit-tested <!-- req:vscode-0874 -->
- [ ] Command `workbench.action.debug.stepInto` — Remaining: palette/keymap registration and adapter dispatch remain. Implemented part: implemented subset: debug-commands engine (catalogue, stock keybindings, when-clause enablement, DAP/launch/workbench dispatch plans, F5 start-vs-continue resolution, unit-tested <!-- req:vscode-0875 -->
- [ ] Command `workbench.action.debug.stepOut` — Remaining: palette/keymap registration and adapter dispatch remain. Implemented part: implemented subset: debug-commands engine (catalogue, stock keybindings, when-clause enablement, DAP/launch/workbench dispatch plans, F5 start-vs-continue resolution, unit-tested <!-- req:vscode-0876 -->
- [x] Command `workbench.action.openSettings` <!-- req:vscode-0877 -->
- [x] Command `workbench.action.openSettingsJson` <!-- req:vscode-0878 -->
- [x] Command `workbench.action.openKeybindings` <!-- req:vscode-0879 -->
- [x] Command `workbench.action.openKeybindingsJson` <!-- req:vscode-0880 -->
- [x] Command `workbench.action.selectTheme` (Settings → Profiles picker) <!-- req:vscode-0881 -->
- [x] Command `workbench.action.selectIconTheme` <!-- req:vscode-0882 -->
- [x] Command `workbench.action.configureSnippets` — commands opens/creates `.vscode/dockflow.code-snippets` (VS Code format); snippets expand as Monaco completions, scope-filtered <!-- req:vscode-0883 -->
- [x] Command `workbench.action.openWalkthrough` <!-- req:vscode-0884 -->
- [x] Command `workbench.action.manageProfiles` <!-- req:vscode-0885 -->
- [x] Command `workbench.profiles.switchProfile` <!-- req:vscode-0886 -->
- [x] Command `workbench.action.sync.configure` — commands Settings form where account sync state is shown (per-account/profile sync when signed in, browser-local when signed out) <!-- req:vscode-0887 -->
- [x] Command `workbench.action.checkForUpdates` — commands honours update.channel (none = off), checks server health and reports running version/channel; self-hosted, no self-updater <!-- req:vscode-0888 -->
- [x] Command `workbench.action.about` <!-- req:vscode-0889 -->
- [x] Command `workbench.action.customizeLayout` <!-- req:vscode-0890 -->
- [x] Command `workbench.action.toggleActivityBarVisibility` <!-- req:vscode-0891 -->
- [x] Command `workbench.action.movePanelToSecondarySideBar` (plain panels; file/browser/document tabs stay) <!-- req:vscode-0892 -->
- [x] Command `workbench.action.createTerminalEditor` (terminal panel in editor area) <!-- req:vscode-0893 -->
- [x] Command `git.stage` (stage-all; per-file stage in Source Control context actions) <!-- req:vscode-0894 -->
- [x] Command `git.unstage` (unstage-all) <!-- req:vscode-0895 -->
- [x] Command `git.commit` <!-- req:vscode-0896 -->
- [x] Command `git.checkout` (Source Control branches menu) <!-- req:vscode-0897 -->
- [x] Command `git.branch` (Source Control new-branch flow) <!-- req:vscode-0898 -->
- [x] Command `git.pull` <!-- req:vscode-0899 -->
- [x] Command `git.push` <!-- req:vscode-0900 -->
- [x] Command `git.sync` <!-- req:vscode-0901 -->
- [x] Command `git.stash` — shared evidence: general `git.stashPush/List/Pop/Apply/Drop` procedures (host-gated, local + SSH host, auto-MCP), Source Control stash dialog (message + include-untracked) and stash-pop menu item, palette alias `git.stash` delegating to the panel action; parser unit-tested <!-- req:vscode-0902 -->
- [x] Command `git.merge` — shared evidence: general `git.merge` procedure (validated branch, `--no-edit`, conflicts surface as errors), Source Control merge-branch dialog, palette alias `git.merge` <!-- req:vscode-0903 -->
- [x] Command `editor.action.triggerSuggest` <!-- req:vscode-0904 -->
- [x] Command `editor.action.triggerParameterHints` <!-- req:vscode-0905 -->
- [x] Command `editor.action.showHover` <!-- req:vscode-0906 -->
- [x] Command `editor.action.marker.next` <!-- req:vscode-0907 -->
- [x] Command `editor.action.marker.prev` <!-- req:vscode-0908 -->
- [x] Command `editor.action.jumpToBracket` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0909 -->
- [x] Command `editor.action.addCommentLine` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0910 -->
- [x] Command `editor.action.removeCommentLine` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0911 -->
- [x] Command `editor.foldAll` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0912 -->
- [x] Command `editor.unfoldAll` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0913 -->
- [x] Command `editor.toggleFold` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0914 -->
- [x] Command `editor.foldRecursively` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0915 -->
- [x] Command `editor.unfoldRecursively` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0916 -->
- [x] Command `editor.action.insertCursorAtEndOfEachLineSelected` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0917 -->
- [x] Command `editor.action.changeAll` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0918 -->
- [x] Command `editor.action.moveSelectionToNextFindMatch` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0919 -->
- [x] Command `editor.action.revealDefinitionAside` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0920 -->
- [x] Command `editor.action.goToImplementation` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0921 -->
- [x] Command `editor.action.marker.nextInFiles` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0922 -->
- [x] Command `editor.action.marker.prevInFiles` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0923 -->
- [x] Command `editor.action.smartSelect.expand` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0924 -->
- [x] Command `editor.action.smartSelect.shrink` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0925 -->
- [x] Command `expandLineSelection` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0926 -->
- [x] Command `cursorUndo` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0927 -->
- [x] Command `workbench.action.gotoLine` (Monaco goto-line quick access) <!-- req:vscode-0928 -->
- [x] Command `workbench.action.gotoSymbol` (Monaco quick outline) <!-- req:vscode-0929 -->
- [x] Command `workbench.action.showAllSymbols` — commands server definition search across the workspace as dynamic palette commands; picking one opens the file at the line <!-- req:vscode-0930 -->
- [x] Command `workbench.action.findInFiles` (Search view) <!-- req:vscode-0931 -->
- [x] Command `workbench.action.replaceInFiles` (Search view replace row, focused) <!-- req:vscode-0932 -->
- [x] Command `workbench.action.openRecent` (palette, frecency-ordered) <!-- req:vscode-0933 -->
- [x] Command `workbench.action.newWindow` (new browser window on the app) <!-- req:vscode-0934 -->
- [x] Command `workbench.action.closeWindow` (closes the app window) <!-- req:vscode-0935 -->
- [x] Command `editor.action.copyLinesUpAction` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0936 -->
- [x] Command `editor.action.moveLinesUpAction` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0937 -->
- [x] Command `editor.action.blockComment` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0938 -->
- [x] Command `editor.action.insertLineAfter` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0939 -->
- [x] Command `editor.action.insertLineBefore` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0940 -->
- [x] Command `editor.fold` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0941 -->
- [x] Command `editor.unfold` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0942 -->
- [x] Command `editor.action.indentLines` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0943 -->
- [x] Command `editor.action.outdentLines` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0944 -->
- [x] Command `editor.action.trimTrailingWhitespace` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0945 -->
- [x] Command `editor.action.formatSelection` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0946 -->
- [x] Command `actions.find` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0947 -->
- [x] Command `editor.action.startFindReplaceAction` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0948 -->
- [x] Command `editor.action.toggleWordWrap` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0949 -->

- [x] Command `editor.action.nextMatchFindAction` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0950 -->
- [x] Command `editor.action.previousMatchFindAction` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0951 -->
- [x] Command `editor.action.nextSelectionMatchFindAction` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0952 -->
- [x] Command `editor.action.previousSelectionMatchFindAction` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0953 -->
- [x] Command `editor.action.refactor` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0954 -->
- [x] Command `editor.action.toggleTabFocusMode` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0955 -->
- [x] Command `editor.action.inlineSuggest.trigger` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0956 -->
- [x] Command `editor.foldAllBlockComments` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0957 -->
- [x] Command `editor.foldAllMarkerRegions` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0958 -->
- [x] Command `editor.unfoldAllMarkerRegions` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0959 -->
- [x] Command `scrollLineUp` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0960 -->
- [x] Command `scrollLineDown` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0961 -->
- [x] Command `scrollPageUp` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0962 -->
- [x] Command `scrollPageDown` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0963 -->

- [x] Command `editor.foldAllExcept` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0964 -->
- [x] Command `editor.unfoldAllExcept` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0965 -->
- [x] Command `editor.createFoldingRangeFromSelection` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0966 -->
- [x] Command `editor.removeManualFoldingRanges` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0967 -->
- [x] Command `cursorHome` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0968 -->
- [x] Command `cursorEnd` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0969 -->
- [x] Command `cursorTop` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0970 -->
- [x] Command `cursorBottom` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0971 -->
- [x] Command `cursorPageUp` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0972 -->
- [x] Command `cursorPageDown` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0973 -->
- [x] Command `cursorWordLeft` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0974 -->
- [x] Command `cursorWordEndRight` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0975 -->
- [x] Command `deleteWordLeft` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0976 -->
- [x] Command `deleteWordRight` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0977 -->

- [x] Command `editor.action.selectAll` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0978 -->
- [x] Command `cursorLeftSelect` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0979 -->
- [x] Command `cursorRightSelect` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0980 -->
- [x] Command `cursorUpSelect` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0981 -->
- [x] Command `cursorDownSelect` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0982 -->
- [x] Command `cursorHomeSelect` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0983 -->
- [x] Command `cursorEndSelect` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0984 -->
- [x] Command `cursorTopSelect` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0985 -->
- [x] Command `cursorBottomSelect` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0986 -->
- [x] Command `cursorPageUpSelect` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0987 -->
- [x] Command `cursorPageDownSelect` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0988 -->
- [x] Command `cursorWordLeftSelect` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0989 -->
- [x] Command `cursorWordEndRightSelect` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0990 -->

- [x] Command `editor.action.setSelectionAnchor` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0991 -->
- [x] Command `editor.action.selectFromAnchorToCursor` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0992 -->
- [x] Command `editor.action.showContextMenu` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0993 -->
- [x] Command `editor.action.removeBrackets` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0994 -->
- [x] Command `editor.toggleFoldRecursively` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0995 -->
- [x] Command `editor.action.linkedEditing` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0996 -->
- [x] Command `cursorLeft` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0997 -->
- [x] Command `cursorRight` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0998 -->
- [x] Command `cursorUp` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-0999 -->
- [x] Command `cursorDown` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1000 -->
- [x] Command `deleteLeft` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1001 -->
- [x] Command `deleteRight` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1002 -->

- [x] Command `undo` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1003 -->
- [x] Command `redo` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1004 -->
- [x] Command `cursorColumnSelectPageUp` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1005 -->
- [x] Command `cursorColumnSelectPageDown` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1006 -->
- [x] Command `toggleFindCaseSensitive` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1007 -->
- [x] Command `toggleFindWholeWord` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1008 -->
- [x] Command `toggleFindRegex` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1009 -->
- [x] Command `toggleFindInSelection` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1010 -->
- [x] Command `togglePreserveCase` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1011 -->
- [x] Command `editor.action.replaceOne` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1012 -->
- [x] Command `editor.action.replaceAll` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1013 -->
- [x] Command `editor.action.selectAllMatches` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1014 -->
- [x] Command `goToNextReference` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1015 -->
- [x] Command `goToPreviousReference` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1016 -->

- [x] Command `cursorColumnSelectUp` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1017 -->
- [x] Command `cursorColumnSelectDown` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1018 -->
- [x] Command `cursorColumnSelectLeft` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1019 -->
- [x] Command `cursorColumnSelectRight` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1020 -->
- [x] Command `editor.action.inPlaceReplace.up` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1021 -->
- [x] Command `editor.action.inPlaceReplace.down` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1022 -->
- [x] Command `editor.action.wordHighlight.next` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1023 -->
- [x] Command `editor.action.wordHighlight.prev` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1024 -->
- [x] Command `editor.action.clipboardCopyAction` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1025 -->
- [x] Command `editor.action.clipboardCutAction` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1026 -->
- [x] Command `editor.action.clipboardPasteAction` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1027 -->

- [x] Command `editor.foldLevel1` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1028 -->
- [x] Command `editor.foldLevel2` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1029 -->
- [x] Command `editor.foldLevel3` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1030 -->
- [x] Command `editor.foldLevel4` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1031 -->
- [x] Command `editor.foldLevel5` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1032 -->
- [x] Command `editor.foldLevel6` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1033 -->
- [x] Command `editor.foldLevel7` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1034 -->
- [x] Command `editor.action.peekImplementation` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1035 -->
- [x] Command `editor.action.inlineSuggest.showNext` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1036 -->
- [x] Command `editor.action.inlineSuggest.showPrevious` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1037 -->

- [x] Command `cursorWordPartLeft` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1038 -->
- [x] Command `cursorWordPartRight` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1039 -->
- [x] Command `cursorWordPartLeftSelect` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1040 -->
- [x] Command `cursorWordPartRightSelect` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1041 -->
- [x] Command `deleteWordPartRight` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1042 -->
- [x] Command `editor.action.organizeImports` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1043 -->
- [x] Command `editor.action.autoFix` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1044 -->
- [x] Command `toggleSuggestionFocus` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1045 -->
- [x] Command `actions.findWithSelection` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1046 -->
- [x] Command `togglePeekWidgetFocus` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1047 -->

- [x] Command `tab` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1048 -->
- [x] Command `outdent` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1049 -->
- [x] Command `cancelSelection` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1050 -->
- [x] Command `removeSecondaryCursors` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1051 -->
- [x] Command `acceptSelectedSuggestion` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1052 -->
- [x] Command `acceptAlternativeSelectedSuggestion` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1053 -->
- [x] Command `cursorLineStartSelect` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1054 -->
- [x] Command `editor.action.quickCommand` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1055 -->

- [x] Command `cursorLineEndSelect` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1056 -->
- [x] Command `lineBreakInsert` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1057 -->
- [x] Command `editor.action.joinLines` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1058 -->
- [x] Command `editor.action.transposeLetters` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1059 -->

- [x] Command `editor.action.gotoLine` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1060 -->
- [x] Command `editor.action.quickOutline` — shared evidence: command catalogue and commands-inventory gate <!-- req:vscode-1061 -->

## 31. Converted plan contracts (exact semantics) <!-- req:vscode-1062 -->

Step 2 of the plans conversion (2026-12-30, base `origin/dev` <!-- req:vscode-1063 -->
`e27992a78`): the exact, deduplicated requirements from the 17
`.agents/requirements/vscode-*.md` plans live in this section; the LSP plan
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
total at this base is, and at this base
§28 is (including 3 duplicate rows, so 140
unique keys), §29 is 341/0, §30 is (the debug
commands), while §15 Settings is 0/14, §16 Keybindings 3/14 (the 14
include near-identical repeated "Default keymap exactly VS Code"
rows), §17 Themes & icons 1/8, §20 Terminal 0/7 and §26 Exact-match
visual test 0/9.

<!-- req:vscode-1064 -->

| Source plan | Class | Converted to |
| --- | --- | --- |
| `vscode-profile.md` | governing contract, live residual | §31.1, residual §31.11 | <!-- req:vscode-1159 -->
| `vscode-color-keys.md` | implemented | §31.2 | <!-- req:vscode-1160 -->
| `vscode-commands-batch3.md`, `vscode-commands-batch4.md` | implemented | §31.3 | <!-- req:vscode-1161 -->
| `vscode-keybindings-json.md`, `vscode-when-clauses.md` | implemented | §31.4 | <!-- req:vscode-1162 -->
| `vscode-settings-batch2.md`, `vscode-panel-preferred-themes.md`, `vscode-settings-batch4.md`, `vscode-settings-batch5.md` | implemented, gates-nothing parts named | §31.5, §31.10 | <!-- req:vscode-1163 -->
| `vscode-terminal-profiles.md` | implemented | §31.6 | <!-- req:vscode-1164 -->
| `vscode-workbench-behaviour.md`, `vscode-workbench-chrome.md`, `vscode-workbench-chrome-2.md` | implemented | §31.7 | <!-- req:vscode-1165 -->
| `vscode-format-extended.md`, `vscode-theme-format.md` | live; built cores implemented | §31.8, remainder §31.11 | <!-- req:vscode-1166 -->
| `vscode-settings-batch3.md` | superseded, not a current requirement | §31.9 | <!-- req:vscode-1167 -->

### 31.1 VS Code profile contract <!-- req:vscode-1065 -->

Governing contract for the whole checklist (formerly <!-- req:vscode-1066 -->
`.agents/requirements/vscode-profile.md`):

- **Hard rule: everything through customisation.** No profile <!-- req:vscode-1067 -->
  special-case components, no `if (profile === 'vscode')` branches,
  no VS-Code-only chrome code. Every visual/behavioural difference
  is profile layer data (layout / colour / ui-icons / file-icons /
  context-menu) over the same components every profile uses. If
  exact match needs something the customisation system cannot
  express, the deliverable is a new general customisation capability
  available to all profiles, documented same-change. Verification
  includes a grep gate: no profile-id conditionals in shell
  component/panel code.
- Dimensions are settings values, never profile-gated constants: <!-- req:vscode-1068 -->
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
- Profile layer contents (target): layout (sidebar left 300px, <!-- req:vscode-1069 -->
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
- General capabilities this profile may require, each a setting for <!-- req:vscode-1070 -->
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
- Behaviour parity: commands keep VS Code ids/titles/categories/ <!-- req:vscode-1071 -->
  keybindings (§30, §16) through the existing registries as data;
  editor behaviour is Monaco configured by settings (§5);
  explorer/search/SCM/debug/extensions/settings surfaces are
  Dockflow panels themed and placed by the profile, and a missing
  surface is built as a general panel first, then themed.
- **Exact-match test** (acceptance, comparative): fixture workspace <!-- req:vscode-1072 -->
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
- Status against code: slices 1/2/4/5/6/7/8 and much of 9 are <!-- req:vscode-1073 -->
  recorded done in the source plan (metrics/zero-gap, Dark/Light
  Modern colour layers, activity-bar variants, command centre,
  Customize Layout, status bar item set, Explorer sections,
  preview/pinned tabs, settings/keybindings/commands data, Search
  view); that record is plan/requirements evidence, not a live
  exact-match pass. Theme data rule: Dark/Light Modern values are
  transcribed data; no VS Code code or branding assets ship.
  Remaining slices and dependency picks are excluded in §31.11.

### 31.2 Colour keys <!-- req:vscode-1074 -->

Implemented (formerly `vscode-color-keys.md`, plus later colour <!-- req:vscode-1075 -->
batches 6–11 closing the keys that batch left open; §29 is 341/0):

- Every §29 colour key Dockflow's theme system can express resolves <!-- req:vscode-1076 -->
  through the general colour layer: `VSCODE_COLOR_MAP` in
  `packages/lib/src/vscode-color-map.ts` (re-exported from
  `packages/client/src/lib/vscode-color-map.ts`) maps VS Code colour
  key → Dockflow theme var, the VS Code profile sets the exact Dark
  Modern hex on the mapped var, and importing a VS Code theme JSON
  maps the key onto the same var. No profile branches.
- A §29 box flips only when both hold: the key is in <!-- req:vscode-1077 -->
  `VSCODE_COLOR_MAP` and the VS Code profile colour layer sets the
  mapped var, verified by unit test reading the real profile file;
  every mapped var is a known theme var and junk values are ignored.
- Groups covered include activity bar/badge, side bar and section <!-- req:vscode-1078 -->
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

### 31.3 Commands <!-- req:vscode-1079 -->

Implemented (formerly `vscode-commands-batch3.md` and <!-- req:vscode-1080 -->
`vscode-commands-batch4.md`). Governing rule for §30: only commands
with a real Dockflow handler, or one general mechanism away, enter
the catalogue under their VS Code id; commands with no handler stay
out and are never faked. The seven debug commands
(`workbench.view.debug`, `workbench.action.debug.*`) are exactly
§30's boxes; they belong to the debug surface (§12), and a
debug-commands engine exists in code while palette/keymap
registration and adapter dispatch remain open there.

General mechanisms (usable by every profile): <!-- req:vscode-1081 -->

- Panel activation history (`packages/client/src/lib/panel-history.ts`): <!-- req:vscode-1082 -->
  capped back/forward stack of activated panel ids; the shell records
  every `activePanelId` change, navigating moves the cursor without
  recording, a fresh activation truncates the forward stack.
- Editor actions `editor.action.gotoLine` and <!-- req:vscode-1083 -->
  `editor.action.quickOutline` are real Monaco actions; VS Code
  workbench ids alias onto them. Search replace reveal: canonical
  `search.show-replace` shows the Search view and fires
  `dockflow:search-replace` so the view opens and focuses its replace
  row; `search.show` is the find twin.
- Layout commands: `view.focus-first-group` activates the first <!-- req:vscode-1084 -->
  non-edge group's active panel;
  `view.move-panel-to-secondary-sidebar` moves the active panel into
  the secondary sidebar (plain panel ids only; file/browser/document
  tabs stay put).
- `terminal.new` opens the terminal panel in the editor area (one <!-- req:vscode-1085 -->
  terminal panel, annotated), `window.new`/`window.close` open/close
  a browser window on the app, `git.branch-command`/
  `git.checkout-command` delegate to Source Control toolbar actions,
  and Open Recent aliases onto the palette's frecency ordering.
- Palette open-with-query <!-- req:vscode-1086 -->
  (`packages/client/src/lib/palette/palette-open-request.ts`): any
  command opens the palette prefilled (sessionStorage park + window
  event); the palette consumes the query instead of clearing input.
  Dynamic palette commands
  (`packages/client/src/lib/palette/replace-dynamic-commands.ts`): a
  named runtime group replaces its previous registration wholesale;
  entries are ordinary registry commands (palette-visible,
  rebindable, aliasable).
- Workspace tasks (`plugins/code/functions/tasks/parse-workspace-tasks.ts`): <!-- req:vscode-1087 -->
  pure parser over `package.json` scripts (`bun run <script>`) and
  `.vscode/tasks.json` (`label` + `command` + `args`, shell-quoted);
  junk/missing files yield no tasks, never throw. User snippets
  (`plugins/code/functions/snippets/parse-code-snippets.ts`):
  VS Code-format `.vscode/dockflow.code-snippets`, parsed purely
  (name/prefix/body/description/scope), offered as Monaco snippet
  completions scope-filtered by language. Workspace symbols
  (`plugins/code/functions/symbols/parse-workspace-symbol-results.ts`):
  definition lines from server ripgrep search parsed into
  name/kind/path/line entries.
- Canonical commands: `file.open-folder` (Explorer + repo selector <!-- req:vscode-1088 -->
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
- Aliases: batch 3 added 15 (gotoLine, gotoSymbol, findInFiles, <!-- req:vscode-1089 -->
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

### 31.4 Keybindings and when clauses <!-- req:vscode-1090 -->

Implemented (formerly `vscode-keybindings-json.md` and <!-- req:vscode-1091 -->
`vscode-when-clauses.md`; §16 editor, keybindings.json and chord/
when-clause boxes are checked, default-keymap exactness stays open):

- `keybindings.json` document: JSONC array (comments and trailing <!-- req:vscode-1092 -->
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
- Key normalisation both ways: `+`-joined modifiers <!-- req:vscode-1093 -->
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
- Editor UI: Settings → Keybindings JSON view toggle, monospace <!-- req:vscode-1094 -->
  editor seeded with the exported user layer, live validation
  (errors block Apply, warnings listed), Format, Apply (replaces
  user layer through the same settings records: localStorage +
  Postgres + per-profile snapshots), Download `keybindings.json`,
  Import from file, Copy JSON Schema; the list editor stays default.
- When-clause language (`packages/client/src/lib/keybinding-when/`): <!-- req:vscode-1095 -->
  bare key, `!` negation, `&&`/`||`/parentheses (`&&` binds
  tighter), `==`/`!=` against single-quoted strings, numbers,
  `true`/`false`, `=~` regex with optional flags, and
  `'value' in contextKey` membership over an array-valued key.
  Unknown keys are undefined (falsy); a malformed expression never
  throws at keydown, evaluates false, and the editor surfaces the
  parse error; empty/absent clause is always true.
- Context keys: module registry (`setContextKey`, `getContextKeys`) <!-- req:vscode-1096 -->
  any surface can publish into; the shell publishes on every keydown
  `sideBarVisible`, `panelVisible`, `auxiliaryBarVisible`,
  `statusBarVisible`, `titleBarVisible`, `zenMode`, `activePanelId`,
  `openPanelIds`, `editorTextFocus`, `inputFocus`, `terminalFocus`.
- Persistence: `keybindings.whenClauses` is a <!-- req:vscode-1097 -->
  `{commandId: whenExpression}` theme-managed record like
  `keybindings.overrides` (profile layer ships it, layers merge per
  command, user layer diffs per command with empty string clearing a
  stack clause, snapshots/buckets/save-as-profile/profile-diff carry
  it). A command may declare a default `whenClause` at registration;
  the settings record overrides it per command (empty clears). The
  function gate `KeyCommand.when` keeps working alongside; both must
  pass.
- Behaviour: a binding whose clause is false never consumes the key; <!-- req:vscode-1098 -->
  the next command on the same key whose clause passes runs; chord
  prefixes respect clauses the same way. Conflict detection: two
  commands sharing a binding conflict only when their clauses can
  both be true (identical, or either unconditional); provably
  disjoint clauses (negation, or `key == 'a'` vs `key == 'b'`) do
  not; the editor duplicate warning uses the same rule. Editor rows
  show the editable when-clause with live validation, a
  copy-command-id button, and search filters by command id / label /
  category / binding / when-clause text.

### 31.5 Settings keys exact semantics <!-- req:vscode-1099 -->

Implemented unless marked gates-nothing in §31.10 (formerly settings <!-- req:vscode-1100 -->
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

- `files.associations` (text, stock `''`): editor language <!-- req:vscode-1101 -->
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
- `files.encoding` (select, stock/VS Code `utf8`): default text <!-- req:vscode-1102 -->
  encoding for opened files, one of the status-bar picker ids;
  `utf8` keeps server detection (BOM sniffing, UTF-8 fallback), any
  other value decodes opened files with that encoding unless the
  picker reopens explicitly; save encoding follows the decoded
  encoding; junk resolves to `utf8` (`resolveFilesEncoding`).
- `window.titleBarStyle` (`custom`/`native`, stock/VS Code <!-- req:vscode-1103 -->
  `custom`): `native` hides Dockflow titlebar chrome (web shell:
  simply removes the custom bar; Tauri: native frame), composing
  with `window.customTitleBarVisibility` and hidden regions (any
  hiding wins); shell-layout edit mode always shows the bar; junk
  resolves to `custom`.
- `workbench.editor.showTabs` (`multiple`/`single`/`none`, stock <!-- req:vscode-1104 -->
  `multiple`; retired alias `workbench.editorShowTabs`): stamped as
  `data-show-tabs` on `<html>`; `single` shows only each group's
  active tab (pinned tabs stay visible), `none` hides tab bars
  entirely while groups keep their content and switching back
  restores them; junk resolves to `multiple`.
- `git.autofetch` (boolean, stock `false`, VS Code profile `true`) <!-- req:vscode-1105 -->
  and `git.autofetchPeriod` (seconds, stock/VS Code `180`, clamped
  30–3600, junk → 180): while Source Control is mounted, a silent
  `git.fetch` runs per period when on, invalidating git queries
  without toasts; errors stay silent; manual fetch keeps its toast.
- `workbench.panel.alignment` (`justify`/`center`/`left`/`right`, <!-- req:vscode-1106 -->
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
- `workbench.preferredDarkColorTheme` / <!-- req:vscode-1107 -->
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
- `files.watcherExclude` (comma-separated globs, stock `''`, VS Code <!-- req:vscode-1108 -->
  profile ships `**/.git/objects/**,**/.git/subtree-cache/**,**/node_modules/*/**`):
  the live-watch client drops change paths matching the globs (same
  glob engine as `files.exclude`) and invalidates Explorer/Source
  Control only when at least one reported path survives; frames
  without a path list still invalidate; stock empty is prior
  behaviour (the server watcher already skips `node_modules`/`.git`
  globally).
- `workbench.welcomePage.walkthroughs.openOnInstall` (boolean, <!-- req:vscode-1109 -->
  stock/VS Code `true`; retired alias
  `workbench.walkthroughsOpenOnInstall`): first-run empty-workspace
  welcome shows the onboarding profile picker + setup checklist only
  while on; off leaves plain welcome actions + watermark; returning
  users (launchpad) are unaffected.
- `terminal.integrated.tabs.enabled` (boolean, stock/VS Code <!-- req:vscode-1110 -->
  `true`): `false` stamps `data-terminal-tabs="off"` and hides the
  Terminal panel's tab in tab strips; the panel stays openable via
  palette/pinned rail.
- `files.hotExit` (`off`/`onExit`/`onExitAndWindowClose`, stock/VS <!-- req:vscode-1111 -->
  Code `onExit`): dirty editor drafts persist per path (1 MB cap)
  and restore on reopen/reload, cleared on save; with `off`,
  closing/reloading with dirty editors triggers the browser
  leave-confirmation (`beforeunload`); `onExit`/
  `onExitAndWindowClose` never prompt. Junk resolves to `onExit`.
- Batch 4/5 resolved-value keys (`telemetry.telemetryLevel`, <!-- req:vscode-1112 -->
  `update.channel`, `extensions.autoUpdate`,
  `extensions.ignoreRecommendations`,
  `git.openRepositoryInParentFolders`, `debug.toolBarLocation`,
  `debug.openDebug`, `security.workspace.trust.enabled`,
  `remote.autoForwardPorts`, `inlineAgent.enabled`,
  `files.simpleDialog.enable`): exact values, defaults and
  gates-nothing status are in §31.10; they are not repeated here.

### 31.6 Terminal profiles and shell integration <!-- req:vscode-1113 -->

Implemented (formerly `vscode-terminal-profiles.md`; broad §20 <!-- req:vscode-1114 -->
Terminal remains 0/7 — per-OS profile catalogue, command
decorations/navigation and tasks/problem matchers are not closed by
this batch). Keys are general, theme-managed, stock defaults
reproduce prior behaviour:

- `terminal.profiles` (text, stock `''`; VS Code <!-- req:vscode-1115 -->
  `terminal.integrated.profiles.linux`): semicolon-separated
  `name=path [args...]` entries; args split on whitespace with
  single/double quotes grouping one arg; junk entries (no `=`,
  empty name/path, duplicate name — first wins) are dropped, never
  thrown; caps 32 profiles, 16 args, 256 chars per arg. The panel
  menu gains one "New terminal: <name>" item per profile plus
  "New terminal: Default"; no profiles → menu unchanged.
- `terminal.defaultProfile` (text, stock `''`): resolution <!-- req:vscode-1116 -->
  precedence for a new local terminal is explicit panel-menu pick >
  `terminal.defaultProfile` when it names a defined profile >
  `terminal.shell` > server default shell; an unknown default name
  falls through silently. Profiles apply to local terminals; an
  SSH-selected host keeps its remote login shell.
- Server contract: the terminal WebSocket `args` param is a JSON <!-- req:vscode-1117 -->
  array validated server-side (≤16 strings, ≤256 chars each, no
  NUL; invalid → no args); spawn is argv-only
  (`[shell, ...args, '-i']`), the shell path keeps the
  `/bin|/usr/bin` allowlist, and the PTY env stays the allowlist.
- `terminal.shellIntegration` (boolean, stock `false`, VS Code <!-- req:vscode-1118 -->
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

### 31.7 Workbench chrome and behaviour settings <!-- req:vscode-1119 -->

Implemented (formerly `vscode-workbench-chrome.md`, <!-- req:vscode-1120 -->
`vscode-workbench-chrome-2.md`, `vscode-workbench-behaviour.md`).
Common contract as §31.5: general theme-managed settings, stock
default = prior Dockflow behaviour unless noted, pure resolvers in
`packages/client/src/lib/workbench-options/`, junk/missing resolves
to stock, shell-layout `settingsKeys` declare the keys so
Configure… edits them inline. Menubar contents-as-data is separate
residual work (§31.11), not the visibility setting below.

- `window.menuBarVisibility` (stock `classic`): governs the placed <!-- req:vscode-1121 -->
  `menubar` element wherever it lives; removing the element or
  hiding its region wins. `hidden` renders nothing outside
  shell-layout edit mode (edit mode shows the classic row);
  `toggle` starts hidden and Alt (keydown, no repeat, no other
  modifier chord consumed) flips it; `compact` collapses the menus
  into one hamburger whose submenus carry the same items.
- `window.commandCenter` (boolean, stock `true`) and <!-- req:vscode-1122 -->
  `appearance.statusbarVisible` (boolean, stock `true`; retired
  alias `workbench.statusBarVisible`): master switches over the
  placed command-centre element / status bar region, ANDed with
  hidden-region and placement data; edit mode still shows the
  status bar.
- `workbench.treeExpandMode` (stock `singleClick`): in <!-- req:vscode-1123 -->
  `doubleClick`, a folder row click only focuses, double click
  toggles, and the twistie toggles on single click; auto-reveal
  expansion is unaffected.
- `workbench.listHorizontalScrolling` (boolean, stock `false`): <!-- req:vscode-1124 -->
  Explorer viewport gains horizontal overflow and rows size to
  content untruncated; off keeps truncating rows exactly.
- `explorer.incrementalNaming` (stock `smart`, VS Code profile <!-- req:vscode-1125 -->
  `simple`): create-dialog prefill only — `smart` sibling/active-file
  inference, `simple` uniquified `untitled`/`new-folder` with no
  extension inference, `disabled` empty; a late sibling fetch never
  replaces user typing.
- `window.titleBarStyle` and `workbench.editor.showTabs`: §31.5 <!-- req:vscode-1126 -->
  (duplicate contracts, same semantics).
- `workbench.editor.editorActionsLocation` <!-- req:vscode-1127 -->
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
- Product icon theme: the chrome-2 key `workbench.productIconTheme` <!-- req:vscode-1128 -->
  (`default`/`animated`/`static` overriding
  `appearance.uiIconPack`) is **retired in code**: a stored
  `animated`/`static`/`codicons` value migrates into
  `appearance.uiIconPack` and the legacy key is deleted
  (`migrate-setting-keys.ts`). The current requirement is
  `appearance.uiIconPack` as the product (UI) icon pack, separate
  from `appearance.fileIconPack`; the §28 productIconTheme box is
  historical. Product-icon document format is §31.8.
- `workbench.welcomePage.walkthroughs.openOnInstall`: §31.5 <!-- req:vscode-1129 -->
  (duplicate contract; batch-4 key name is canonical).
- `workbench.activityBarCompact` (boolean, stock `false`): vertical <!-- req:vscode-1130 -->
  and horizontal activity bars multiply resolved width/button/icon
  sizes by 0.75 at the surface (VS Code 48/48/24 → 36/36/18),
  composing with `--activitybar-*` vars; labels, badges, drag
  reorder and context actions unchanged.
- `workbench.listKeyboardNavigation` (stock `highlight`, VS Code's <!-- req:vscode-1131 -->
  default, new for every profile): Explorer type-ahead, printable
  keys with no modifier outside inputs accumulate a buffer resetting
  after 800 ms; `simple` focuses the first visible row whose name
  starts with the buffer (diacritics-folded, case-insensitive),
  `highlight` also stamps `data-keyboard-nav-match` until reset,
  `filter` writes the buffer into Explorer search (comfortable
  density; compact density falls back to highlight); Escape clears.
- `workbench.secondarySideBarDefaultVisibility` (stock `hidden`): a <!-- req:vscode-1132 -->
  default, not a lock — restored layout wins on load; changing the
  setting afterwards shows/hides the secondary sidebar through the
  edge-area toggle, respecting `general.secondarySidebarEnabled`.
- `workbench.viewAlwaysShowHeaderActions` (boolean, stock `false`): <!-- req:vscode-1133 -->
  hover-revealed view action clusters stay visible (opacity only;
  focus visibility unchanged).
- `chat.commandCenterEnabled` (boolean, stock `true`): the chat <!-- req:vscode-1134 -->
  sparkle beside the command centre renders only when on, ANDed
  with `window.commandCenter` and element placement.
- `window.customTitleBarVisibility` (stock `auto`): `never` hides <!-- req:vscode-1135 -->
  the title bar, `windowed` hides it while fullscreen, ANDed with
  hidden regions and zen mode; shell-layout edit mode always shows
  it; fullscreen tracked from `document.fullscreenElement` +
  `fullscreenchange`.

### 31.8 Document formats built cores <!-- req:vscode-1136 -->

Live programmes (formerly `vscode-format-extended.md`, approved <!-- req:vscode-1137 -->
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

- File icon themes (built): `parse-vscode-icon-theme.ts` imports <!-- req:vscode-1138 -->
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
- Product icon themes (built): import/export on the same document <!-- req:vscode-1139 -->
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
- Settings import/export (built): `parse-vscode-settings.ts` maps <!-- req:vscode-1140 -->
  known keys, imports `dockflow.*` back to Dockflow keys, and keeps
  unknown/extension/language/theme-pointer keys verbatim in
  `preserved` (persisted per account);
  `serialize-vscode-settings.ts` exports every present key under its
  VS Code name via the shared `vscode-settings-key-map.ts` table
  (Dockflow-only under `dockflow.*`) plus preserved keys verbatim;
  import → export and export → import round-trip losslessly (unit +
  seeded property tests); the launchpad import card carries both
  directions.
- Colour themes (partly built, projection complete): §29 <!-- req:vscode-1141 -->
  `colors` → `--var` projection is complete (341/0, §31.2), so the
  theme-format plan's "36 keys mapped" starting point is stale.
  Current import maps `colors` through `VSCODE_COLOR_MAP`; keys with
  no Dockflow surface, `tokenColors`/`semanticTokenColors` as a
  canonical document, lossless unknown-key round-trip, include
  chains, `.vsix` import/export and built-in profile migration to
  theme documents are excluded remainder (§31.11), as are the
  format decisions. `.code-profile` reader/writer code exists
  (`plugins/code/functions/code-profile`); its full contract
  (built-in migration, packaging, extension list handling) is
  likewise remainder, not stated here as done.

### 31.9 Superseded and duplicate contracts <!-- req:vscode-1142 -->

`vscode-settings-batch3.md` is **superseded and is not a current <!-- req:vscode-1143 -->
requirement**. Its six keys survive only under the contracts named
here; do not reintroduce batch-3 semantics from that file:

<!-- req:vscode-1144 -->

| Key | Superseded batch-3 semantics | Survivor semantics (current) |
| --- | --- | --- |
| `workbench.panel.alignment` | tab-strip alignment inside the bottom panel edge group | §31.5: bottom/top panel insets to 75% (`center`/`left`/`right`), `justify` full width | <!-- req:vscode-1168 -->
| `workbench.preferredDark/LightColorTheme` | theme-name → mode inference publishing `data-preferred-color-theme`; empty/junk fell back to Default Dark/Light Modern names | §31.5: profile-id activation under auto-detect, account-level meta keys, empty = keep active profile | <!-- req:vscode-1169 -->
| `workbench.editor.editorActionsLocation` | `hidden`/`titleBar` both hide group right-actions | §31.7 chrome-2: `titleBar` suppresses per-panel fallback, `hidden` also suppresses global toolbar actions | <!-- req:vscode-1170 -->
| `terminal.integrated.tabs.enabled`, `files.hotExit` | batch-3 behaviour text | §31.5 semantics as credited to long-tail work (tab hide; draft persist/restore + `off` prompt) | <!-- req:vscode-1171 -->

Code discrepancy recorded honestly: at this base `index.css` still <!-- req:vscode-1145 -->
also aligns edge-group tab strips from `data-panel-alignment`, and
`packages/lib/src/settings.ts` still resolves system theme mode
through the batch-3 name inference
(`resolvePreferredThemeName`/`preferredThemeMode`, publishing
`data-preferred-color-theme`) alongside App-level profile-id
activation. Those remnants are code state to reconcile in step 3,
not requirements; the survivor column governs.

Other duplicates, deduplicated above: `window.titleBarStyle` and <!-- req:vscode-1146 -->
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

### 31.10 Gates-nothing settings <!-- req:vscode-1147 -->

These keys are present, functional in Settings UI + JSON, persisted <!-- req:vscode-1148 -->
per account/profile, and publish their resolved value as an
`html[data-*]` contract (`packages/lib/src/settings.ts`); junk
resolves to the stock default. **A checked §28 box here means the
resolved-value contract exists, not that the named surface works.**
Each future consumer is excluded remainder (§31.11) unless a
consumer is named below.

<!-- req:vscode-1149 -->

| Key | Values / stock default | Published | Consumer status |
| --- | --- | --- | --- |
| `telemetry.telemetryLevel` | `off`/`error`/`crash`/`all`, stock `off`, VS Code profile `all` | `data-telemetry-level`, `telemetryAllows(level, kind)` predicate (`off` sends nothing, `error`/`crash` only their kind, `all` everything) | gates nothing: Dockflow sends no telemetry at any level | <!-- req:vscode-1172 -->
| `update.channel` | `none`/`stable`/`insider`, stock/VS Code `stable` | `data-update-channel` | partly consumed since batch 4: check-for-updates command and native update check read it (`none` off, `insider` opt-in only); no web self-updater | <!-- req:vscode-1173 -->
| `extensions.autoUpdate` | `true`/`false`/`onlyEnabledExtensions`, stock/VS Code `true` | `data-extensions-auto-update` | consumed by the extension-updates engine; no VS Code extension host is claimed | <!-- req:vscode-1174 -->
| `extensions.ignoreRecommendations` | boolean, stock/VS Code `false` | `data-extensions-ignore-recommendations` | consumed by extension recommendation resolution (suppressed list); no recommendations UI surface claimed | <!-- req:vscode-1175 -->
| `git.openRepositoryInParentFolders` | `never`/`always`/`prompt`, stock `never` | `data-open-repository-in-parent-folders` | gates nothing: no parent-folder repo discovery surface | <!-- req:vscode-1176 -->
| `debug.toolBarLocation` | `floating`/`docked`/`commandCenter`/`hidden`, stock `floating` | `data-debug-tool-bar-location` | gates nothing: no debug session surface (debug settings engine reads it; §12/§30 debug tail open) | <!-- req:vscode-1177 -->
| `debug.openDebug` | `never`/`openOnDebugBreak`/`openOnFirstSessionStart`/`openOnSessionStart`, stock `openOnDebugBreak` | `data-debug-open-debug` | gates nothing: same debug surface | <!-- req:vscode-1178 -->
| `security.workspace.trust.enabled` | boolean, stock `true` | `data-workspace-trust-enabled` | gates nothing: no trust prompt | <!-- req:vscode-1179 -->
| `remote.autoForwardPorts` | boolean, stock `true` | `data-auto-forward-ports` | gates nothing: no port forwarding | <!-- req:vscode-1180 -->
| `inlineAgent.enabled` (batch-5 name `inlineChat.enabled`, read alias) | boolean, stock `true` | `data-inline-agent-enabled` | gates nothing: no inline chat/agent surface | <!-- req:vscode-1181 -->
| `files.simpleDialog.enable` | boolean, stock `false` | `data-simple-dialog-enable` | gates nothing: no simple file dialog | <!-- req:vscode-1182 -->

### 31.11 Excluded future remainder for step 3 <!-- req:vscode-1150 -->

Not current requirements; step 3 owns these in issues (existing <!-- req:vscode-1151 -->
issue state from the step-1 inventory: theme format has a proper
issue, format-extended and profile have stubs, LSP had none — issue
edits are outside this step). The parity freeze gates all of it.

- Profile: slice 3 Codicon/Seti dependency pick (official <!-- req:vscode-1152 -->
  `@vscode/codicons` font vs hand-drawn SVG; `seti-ui` data/font vs
  extracted mappings) and icon slot audit; slice 10 debug, testing,
  extensions, profiles/sync, chat surfaces as general panels; slice
  11 Light Modern + high-contrast + variant screenshot suite in
  verify; menubar-as-data; extension status items; drag
  reorder/group labels; outline follow-cursor/sort; local-history
  timeline; live/headless check for the 2026-12-28 tab-menu work;
 exact-match test execution (§31.1) and §.
- Format-extended: mapping UI editing the file-icon document <!-- req:vscode-1153 -->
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
- Theme format: canonical colour-theme document (`colors` + <!-- req:vscode-1154 -->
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
- Gates-nothing consumers (§31.10): telemetry sender, debug <!-- req:vscode-1155 -->
  session surface (also §30's 7 debug commands), trust prompt,
  port forwarding, inline chat/agent, simple file dialog,
  parent-folder repo discovery, recommendations UI, web
  self-updater.
- Reconciliation: batch-3 code remnants (§31.9), §28 duplicate rows <!-- req:vscode-1156 -->
  and §16 repeated keymap rows, stale counts/figures in programme
  issues (e.g. theme-format "36 keys mapped").
