# VS Code profile — exact-match plan + contract <!-- req:vscode-profile-0001 -->

Preserved contract detail (former plan: vscode-profile.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:vscode-profile-0002 -->

> Parity checklist: `.agents/requirements/vscode.md` (652 boxes at creation, <!-- req:vscode-profile-0003 -->
> 2026-12-27). This plan is the contract for making the VS Code profile
> look and behave **exactly** like VS Code. Decision: "vs code
> mode should look exactly like vscode thats the test case for the
> customization system being good enough — this is not it", with reference
> screenshots of VS Code itself (activity bar left / top-horizontal /
> hidden, command-centre title bar, Explorer + Browser tab) and the note
> that VS Code itself has many customisation options.

## Hard rule: all through customisation, no special cases <!-- req:vscode-profile-0004 -->

**No profile special-case components. No `if (profile === 'vscode')` <!-- req:vscode-profile-0005 -->
branches. No VS-Code-only chrome code.** Every difference between the
VS Code profile and the Dockflow profile is expressed as data in the
profile layer stack (`.data/resourcepacks/vscode/{layout,color,ui-icons,file-icons,
context-menu}.json`) resolved over the same components every profile
uses (ADR-0024 stacking themes/profiles, ADR-0025 pinned placement).

Consequences: <!-- req:vscode-profile-0006 -->

- Dimensions (48px activity bar, 35px tab bar, 22px status bar, 22px <!-- req:vscode-profile-0007 -->
  tree rows, 13px workbench font) are settings values, never constants
  gated on a profile id.
- Colours are `color.json` values over the shared theme variables; <!-- req:vscode-profile-0008 -->
  the full VS Code colour-key registry (parity §29) maps onto Dockflow
  variables, adding general variables where one is missing.
- Codicon-style chrome icons and Seti file icons are icon packs in the <!-- req:vscode-profile-0009 -->
  `ui-icons` / `file-icons` layers, selectable by any profile.
- Activity bar position (left / right / top-horizontal / bottom / <!-- req:vscode-profile-0010 -->
  hidden), command-centre title bar, menu bar contents, status bar item
  set and order, panel position/alignment: all general shell settings /
  shell-layout element arrangements, usable by any profile.
- When exact match needs something the customisation system cannot <!-- req:vscode-profile-0011 -->
  express, the deliverable is a **new general customisation capability**
  (setting + renderer support for all profiles), documented same-change
  in `.agents/AGENTS.md`. That is the point of the test case: the
  profile proves the system, it does not bypass it.
- Verification includes a grep gate: no profile-id conditionals in <!-- req:vscode-profile-0012 -->
  `packages/client/src/components` / `packages/client/src/panels` shell code.

## Contract <!-- req:vscode-profile-0013 -->

### Profile layer contents (target state) <!-- req:vscode-profile-0014 -->

- `layout.json`: sidebar left 300px, activity-bar pinned placement left <!-- req:vscode-profile-0015 -->
  (variants as settings), flat square tabs, straight corners, no main
  inset/gap, compact density equivalent to VS Code metrics, menubar +
  command centre in title bar, VS Code status bar element set/order,
  secondary panel bottom, secondary sidebar right, editor defaults
  (14px, minimap on, breadcrumbs on, sticky scroll on).
- `color.json`: Dark Modern exact hex values for every colour key in <!-- req:vscode-profile-0016 -->
  parity §29, mapped to Dockflow variables; token colours for Monaco
  matching Dark Modern TextMate/semantic colours.
- `ui-icons.json`: Codicon pack mapping for every chrome icon slot <!-- req:vscode-profile-0017 -->
  (activity bar views, toolbar actions, tree twisties, status bar,
  panel tabs, menus).
- `file-icons.json`: Seti pack mapping (file/folder/extension/language), <!-- req:vscode-profile-0018 -->
  folder expanded/collapsed, root folder variants.
- `context-menu.json`: VS Code menu contents/order for explorer, tabs, <!-- req:vscode-profile-0019 -->
  editor, SCM, activity bar, status bar, panel tabs, title bar.

### Customisation capabilities this profile may require (general) <!-- req:vscode-profile-0020 -->

Each lands as a setting available to all profiles, with Settings UI: <!-- req:vscode-profile-0021 -->

1. Pinned placement: activity bar top/bottom horizontal + hidden <!-- req:vscode-profile-0022 -->
   (left/right exist, ADR-0025).
2. Shell metrics settings: activity bar width, tab bar height, status <!-- req:vscode-profile-0023 -->
   bar height, tree row height, workbench font size/family — or a
   density preset that resolves to exactly these.
3. Main inset/gap = 0 with flush region borders (straight corners <!-- req:vscode-profile-0024 -->
   exist; zero-gap junction must not double-space — margin XOR padding
   rule, 2026-12-27).
4. Command centre shell element (centred search box in title bar <!-- req:vscode-profile-0025 -->
   showing workspace name) — general element, any region.
5. Menu bar contents as data (menubar layer), incl. compact/hidden/ <!-- req:vscode-profile-0026 -->
   toggle visibility modes.
6. Status bar item set/order/visibility per profile (shell-layout <!-- req:vscode-profile-0027 -->
   regions already data-driven; item visibility toggles general).
7. View container drag between sidebar/panel/secondary sidebar and <!-- req:vscode-profile-0028 -->
   section reorder — general shell behaviour.
8. Colour-key registry coverage: any parity §29 key without a Dockflow <!-- req:vscode-profile-0029 -->
   variable gets a general variable.
9. Icon pack format sufficient for Codicon/Seti glyphs (font or SVG <!-- req:vscode-profile-0030 -->
   sprite) with per-slot mapping, size, colour inheritance.
10. Customize Layout menu: general shell menu toggling/positioning <!-- req:vscode-profile-0031 -->
    regions, writing the same settings the profile sets.

### Behaviour parity <!-- req:vscode-profile-0032 -->

Commands keep VS Code ids/titles/categories/keybindings (parity §30, <!-- req:vscode-profile-0033 -->
§16) through the existing command/keybinding registries — data, not
profile branches. Editor behaviour is Monaco configured by settings
(parity §5). Explorer/search/SCM/debug/extensions/settings surfaces
(parity §4, §10–§15) are Dockflow panels themed and placed by the
profile; where a surface does not exist yet (debug, testing, extensions
marketplace), it is built as a general Dockflow panel first, then
themed — never as a VS-Code-profile-only panel.

## Exact-match test <!-- req:vscode-profile-0034 -->

The acceptance test is comparative, not impressionistic: <!-- req:vscode-profile-0035 -->

1. **Fixture**: fixed workspace (small TS repo with folders, dirty file, <!-- req:vscode-profile-0036 -->
   git changes, problems), fixed window size (1600×1000), Dark Modern,
   default VS Code layout. Reference screenshots from real VS Code
   (the reference set covers activity-bar variants; capture the
   fixture set once, store under `.agents/requirements/vscode-reference/`).
2. **Geometry assertions** (headless, measured DOM): activity bar 48px, <!-- req:vscode-profile-0037 -->
   sidebar 300px, tab bar 35px, status bar 22px, tree rows 22px,
   title bar height, panel header height, icon sizes 24px activity /
   16px chrome, zero gap at every region junction.
3. **Colour sampling**: computed background/border/foreground of <!-- req:vscode-profile-0038 -->
   activity bar, sidebar, editor, active/inactive tab, panel, status
   bar, title bar equals Dark Modern hex exactly (0 delta).
4. **Typography**: workbench 13px system stack, sidebar title 11px <!-- req:vscode-profile-0039 -->
   uppercase, editor 14px mono, status bar 12px.
5. **Screenshot diff**: headless capture vs reference, perceptual diff <!-- req:vscode-profile-0040 -->
   budget per region; differences triaged into (a) profile data fix,
   (b) missing general customisation capability, (c) missing panel
   feature — never (d) profile special case.
6. **Variants**: repeat geometry/colour/screenshot checks for activity <!-- req:vscode-profile-0041 -->
   bar left / right / top / bottom / hidden, panel bottom/right,
   sidebar right, zen mode, light theme (Light Modern).
7. **Interaction spot checks**: Ctrl+P, Ctrl+Shift+P, Ctrl+B, Ctrl+J, <!-- req:vscode-profile-0042 -->
   Ctrl+`, tab drag split, sidebar resize, activity icon toggle,
   context menus, Customize Layout toggles.
8. **No-special-case gate**: grep for profile-id conditionals in shell <!-- req:vscode-profile-0043 -->
   components returns nothing; profile export → fresh account import
   reproduces exact match; switching away/back restores layout; user
   tweaks on top survive.

Boxes in `.agents/requirements/vscode.md` flip only when their item passes the <!-- req:vscode-profile-0044 -->
relevant part of this test in the live client, with method/date noted.

## Slices <!-- req:vscode-profile-0045 -->

0. Verify parity counter includes `vscode` (.dev/scripts/verify.ts list). <!-- req:vscode-profile-0046 -->
1. Metrics + zero-gap flush shell via settings; geometry assertions. <!-- req:vscode-profile-0047 -->
2. Dark Modern colour layer complete (§29 keys); colour sampling. <!-- req:vscode-profile-0048 -->
3. Codicon + Seti icon packs as layers; icon slot audit. <!-- req:vscode-profile-0049 -->
4. Activity bar variants (top/bottom/hidden) as general placement. <!-- req:vscode-profile-0050 -->
5. Command centre element + menubar-as-data + Customize Layout menu. <!-- req:vscode-profile-0051 -->
6. Status bar item set/order/visibility; panel tabs exact styling. <!-- req:vscode-profile-0052 -->
7. Explorer/tree exact styling + sections (Open Editors/Outline/Timeline). <!-- req:vscode-profile-0053 -->
8. Tabs/groups exact styling + preview/pinned behaviour. <!-- req:vscode-profile-0054 -->
9. Settings/keybindings/commands data completeness (§16, §28, §30). <!-- req:vscode-profile-0055 -->
10. Remaining surfaces: debug, testing, extensions, profiles/sync, <!-- req:vscode-profile-0056 -->
    chat — general panels, themed.
11. Light Modern + high contrast themes; variant screenshot suite in <!-- req:vscode-profile-0057 -->
    verify (visual regression budget).

## Dependency options (for the maintainer, per dependency rule) <!-- req:vscode-profile-0058 -->

- **Codicons**: `@vscode/codicons` font (MIT) vs hand-drawn SVG subset <!-- req:vscode-profile-0059 -->
  in-repo. Recommendation: official font package — exact glyphs, tiny,
  licence-clean; loaded only when the pack is selected.
- **Seti icons**: `seti-ui` icon font/theme data (MIT) vs extracting <!-- req:vscode-profile-0060 -->
  mappings into our file-icons layer format with our own glyphs.
  Recommendation: import mapping data + font, convert to layer format
  at build time so the layer stays data-only.
- **Theme data**: Dark Modern/Light Modern colour + token values are <!-- req:vscode-profile-0061 -->
  data files in the VS Code repo (MIT); transcribe values into
  `color.json`, do not ship VS Code code or branding assets. Profile
  name "VS Code" is descriptive of the layout it reproduces; no
  Microsoft logos/trade dress beyond functional layout/colours.

Nothing installed by this plan; picks needed before slices 3/11. <!-- req:vscode-profile-0062 -->

## Status <!-- req:vscode-profile-0063 -->

- 2026-12-27: plan + checklist created (652 boxes, all unchecked). <!-- req:vscode-profile-0064 -->
- 2026-12-27: profile layers rebuilt (slices 1/2/4 core): Dark/Light <!-- req:vscode-profile-0065 -->
  Modern colour layers, layout metrics (48px activity bar, 300px
  sidebar, 35px title/tab bars, 22px dark status bar (#181818 Dark Modern, not classic blue), 13px Segoe
  stack), Codicon-like SVG ui-icons, activity-bar top/bottom/hidden
  as general placements, general theme vars for activity bar / tab
  top border / sidebar header / omnibar / bar heights. Headless
  geometry + colour verified at 1600x1000 (side/top/bottom/hidden,
  signed-in tabs). Remaining: file-tree rows (host-access fixture),
  Seti file icons + Codicons dependency pick, command centre element,
  menubar-as-data, Customize Layout, parity boxes flip per item.
- 2026-12-27: pill (rounded) tabs per maintainer reference + dark status <!-- req:vscode-profile-0066 -->
  bar; general `--tab-radius`/`--tab-pill-*` parameters added, pill
  shape owns its active fill over highlight styles.
- 2026-12-27: command centre general shell element (workspace name, <!-- req:vscode-profile-0067 -->
  quick open, chat sparkle) in VS Code titlebar; stacked Explorer
  sections Open Editors/Outline/Timeline via general
  `general.explorer*` settings (theme-managed), timeline = git log
  for active file (`git.log` path filter). Remaining: drag reorder/
  group labels, outline follow-cursor/sort, local-history timeline.
- 2026-12-27: Zen mode + centred layout as general customisation: <!-- req:vscode-profile-0068 -->
  chord keybindings in the registry (`mod+k z`, prefix command runs
  after 500ms or on non-matching key), `general.zen*` /
  `general.centeredLayout*` theme-managed settings, chrome + edge
  areas hidden with snapshot restore, Esc exit, optional full
  screen/restore/silent notifications, Monaco line numbers follow
  zen. Empty-workspace watermark keybinding hints added.
- 2026-12-27: Customize Layout menu as general `layout-controls` <!-- req:vscode-profile-0069 -->
  shell element (slice 5 remainder): region show/hide + positions
  (primary/secondary sidebar, panel, activity bar, title/status
  bars) through the same settings Settings edits, EN/CS/SK;
  VS Code titlebar + default status bar placement, shell-layout
  v8 migration appends it to saved layouts once. Remaining slice 5:
  menubar-as-data.
- 2026-12-27: preview (ephemeral) editor tabs as general customisation <!-- req:vscode-profile-0070 -->
  (slice 8): `editor.previewTabs` theme-managed setting (default off,
  VS Code profile enables as layout-layer data), single preview slot
  replaced on next single-click open, dirty preview never auto-closed,
  italic tab, double-click file/tab + edit + Keep Open context action
  make permanent. Pure decision logic `packages/client/src/lib/preview-tabs.ts`,
  unit-tested. Remaining slice 8: pinned tabs, tab sizing/wrap,
  group layout presets, recently-closed reopen.
- 2026-12-27: pinned tabs + recently-closed reopen (slice 8) and <!-- req:vscode-profile-0071 -->
  working-files MRU switcher: Dockview PinnedTabs module for every
  profile with `editor.pinnedTabSizing` theme-managed setting, pin/
  unpin + reopen-closed tab context actions, persisted closed stack
  (mod+shift+t); Ctrl+Tab MRU quick open (`window.next-editor` /
  `window.previous-editor`, hold-modifier cycling, release commits)
  over activation order (`panelMru`). Remaining slice 8: tab sizing/
  wrap, group layout presets, readonly editors, middle-click close.
- 2026-12-27: pinned tabs + recently-closed reopen as general <!-- req:vscode-profile-0072 -->
  customisation (slice 8): Dockview PinnedTabs enabled for every
  profile (pinned first in group, flag serialises with layout),
  `editor.pinnedTabSizing` normal/compact theme-managed setting,
  tab context-menu Pin/Unpin + Reopen closed editor (both
  customisable via context-menu layer), `window.toggle-pin-tab` and
  `window.reopen-closed` (mod+shift+t) commands, pin glyph in the
  close slot, Close others/right spare pinned tabs, pinning ends
  preview state. Explicit editor closes push a persisted
  recently-closed stack (cap 20; preview auto-close excluded).
  Pure bookkeeping `packages/client/src/lib/pinned-tabs.ts`, unit-tested 6/6.
  Remaining slice 8: tab sizing/wrap, group layout presets, MRU
  Ctrl+Tab switcher, middle-click close.
- 2026-12-27: tab sizing/wrap + middle-click close (slice 8 <!-- req:vscode-profile-0073 -->
  continued, on pinned/MRU branch): general theme-managed
  `editor.tabSizing` fit/shrink/fixed + `editor.wrapTabs`, stamped
  as html data attributes, `--tab-fixed-width` theme var; middle-
  click closes unpinned tabs with the dirty confirm. Pure
  `packages/client/src/lib/tab-sizing.ts` unit-tested. Remaining slice 8: group
  layout presets, readonly editors, tab height density.
- 2026-12-27: editor group layout presets (slice 8 continued, on <!-- req:vscode-profile-0074 -->
  tab-sizing branch): 8 presets as slot data
  (`packages/client/src/lib/editor-group-layout.ts`), `applyEditorGroupLayout`
  rearranges main-grid groups and redistributes panels in tab order,
  `view.editor-layout-*` commands. Remaining slice 8: readonly
  editors, tab height density.
- 2026-12-27: slice 8 complete — pinned tabs, recently-closed reopen, <!-- req:vscode-profile-0075 -->
  MRU Ctrl+Tab switcher, tab sizing/wrap + middle-click close, editor
  group layout presets, readonly editors (per-file toggle, dirty
  refusal, lock glyph, Monaco readOnly) and tab height density
  (`editor.tabHeight` default/compact/spacious), all general
  customisation. Remaining slices: 3 (Codicon/Seti dependency pick),
  6 (status bar item set), 9 (settings/commands data), 10 (debug/
  testing/extensions surfaces), 11 (Light Modern + visual suite).
- 2026-12-27: slice 6 status bar item set — editor status <!-- req:vscode-profile-0076 -->
  contributions (Ln/Col live cursor + selection, click go-to-line;
  indentation click cycles tab size; UTF-8; EOL click converts
  LF/CRLF; language mode) via `ToolbarStatusItem.onSelect`, new
  general `problems-status` shell element (LSP error/warning counts,
  click opens Problems), VS Code profile status bar = host/remote +
  branch/sync + problems + sync + spacer + editor items as layout
  data (no repo selector/omnibar/clipboard). Pure
  `packages/client/src/lib/editor-status.ts` unit-tested 5/5. Remaining slice 6:
  feedback/bell, branch/encoding/language pickers, right-click item
  toggle menu, extension items. Remaining slices: 3, 9, 10, 11.
- 2026-12-27: slice 6 complete — status pickers + bell + item toggles, <!-- req:vscode-profile-0077 -->
  all general customisation: `ToolbarStatusItem.menu` picker mechanism
  rendered by panel-status; branch picker on git-status (local +
  remote-tracking checkout); indentation picker (spaces/tabs × 2/4/8,
  convert indentation, `editor.insertSpaces`); encoding picker with
  real server codec (`packages/server/src/file-encoding.ts`: UTF-8/BOM,
  UTF-16 LE/BE, Windows-1250/1252, ISO-8859-1/2, detection, local +
  SSH, unrepresentable = error) for reopen/save; EOL picker; language
  picker with per-file `editor.languageOverrides`; notifications bell
  element + centre history (every toast records, DND/zen-suppressed
  included) with unread count and `general.notificationsDoNotDisturb`;
  right-click Status bar items toggle submenu persisted in
  `general.hiddenStatusItems`. VS Code profile: bell at bar right end,
  tabSize 4 + insertSpaces as layout data. Parity 18 -> 21/652.
  Remaining slice 6: extension status items only. Remaining slices:
  3 (Codicon/Seti dependency pick), 9, 10, 11.
- 2026-12-27: slice 9 (settings data, editor namespace) — 32 new <!-- req:vscode-profile-0078 -->
  general `editor.*` settings (font family/ligatures, line height,
  detect indentation, smooth scrolling, scroll beyond last line,
  render whitespace/control characters, bracket colourisation +
  guides, sticky scroll, inlay hints, code lens, hover delay,
  parameter hints, quick/snippet suggestions, folding + controls,
  links, colour decorators, occurrences/selection highlight, match
  brackets, format on type/paste, smooth caret, ambiguous-Unicode
  highlight, minimap characters/max column/autohide), all
  theme-managed and resolved by the pure, unit-tested
  `packages/client/src/lib/editor-options/resolve-editor-settings-options.ts` into
  `useMonacoOptions` (stock defaults < settings < caller; reduced
  motion still wins). Schema defaults reproduce stock Dockflow; the
  VS Code profile ships its differing defaults (detect indentation,
  control characters, scroll beyond last line, minimap characters,
  max column 120) as layout data. Parity §28: 39 editor keys flipped
  (incl. pre-existing fontSize/tabSize/insertSpaces/wordWrap/minimap/
  formatOnSave/rulers), 21 -> 60 checked / 591 open. Remaining
  slice 9: workbench/window/files/explorer/search/terminal/scm keys,
  keybindings editor + VS Code keymap data, command id/title data
  (§30). Remaining slices: 3 (Codicon/Seti dependency pick), 10, 11.
- 2026-12-27: slice 9 continued (settings data, workspace namespaces) <!-- req:vscode-profile-0079 -->
  — 31 new general settings across workbench/window/files/explorer/
  search/git/terminal plus the remaining editor keys (guides highlight,
  accessibility, inline suggest, mouse-wheel zoom, fast scroll,
  multi-cursor modifier, find seeding), all theme-managed with pure
  unit-tested resolvers (`lib/workbench-options`, editor-options).
  Consumers are real: file auto-save (delay/focus/window) + save
  transforms (trim/final-newline/EOL) in the editor panel, Explorer
  sort/confirm-delete/auto-reveal/git decorations/open-editors cap,
  tree indent + indent guides, tab label format, window title template
  + OS colour-scheme detection + font aliasing in `applySettings`, <!-- req:vscode-profile-0080 -->
  search result cap, terminal font family + copy-on-selection, and <!-- req:vscode-profile-0081 -->
  Source Control Sync (pull then push, confirmable) + smart commit.
  Schema defaults reproduce stock Dockflow; the VS Code profile ships
  its differing defaults (tree indent 8, guides always, antialiased,
  title template, open editors 9, search 20000, smart commit, find
  auto-find never) as layout data. Parity §28: 41 keys flipped (incl.
  pre-existing colour/icon theme, activity-bar/sidebar/panel location,
  zoom, startup editor, terminal font size/cursor/scrollback now
  evidenced), 60 -> 101 checked / 550 open. Remaining slice 9:
  keybindings editor + VS Code keymap data, command id/title data
  (§30), and the long-tail keys (files.exclude/associations/encoding,
  explorer nesting, search exclude/ignore, debug/extensions/telemetry).
  Remaining slices: 3 (Codicon/Seti dependency pick), 10, 11.
- 2026-12-27: slice 9 continued (command data + keymap) — general <!-- req:vscode-profile-0082 -->
  command-alias registry (`registerCommandAlias` in
  `lib/keybindings.ts`: alias id/title/category resolves to an existing
  command, overrides may bind either id, alias/target sharing a binding
  is not a conflict, orphan aliases never swallow keys, aliases appear
  in palette/shortcut sheet/keybindings editor). VS Code catalogue
  (`lib/vscode-command-aliases.ts`) lists only the 30 §30 commands with
  real Dockflow handlers (workbench toggles/zoom/views, file
  save/save-as/new-untitled, close/reopen/split editor, terminal
  toggle, settings/keybindings/theme/walkthrough/about/customize
  layout, git stage-all/unstage-all/commit/pull/push/sync); debug,
  tasks, extensions and editor-action commands stay unlisted until
  handlers exist. Aliases carry no default binding:
  `keybindings.overrides` is now theme-managed, so any profile can ship
  a keymap as layer data; the VS Code profile ships its keymap in
  `.data/resourcepacks/vscode/profiles/keybindings.yaml` (mod+shift+p, mod+p, mod+b/j/alt+b,
  mod+k z, zoom, mod+shift+e/g, mod+n/s/shift+s/w/shift+t, mod+\,
  mod+`, mod+,, mod+k mod+s/t) and unbinds conflicting Dockflow
  defaults in that profile only. Palette gains a searchable Commands
  group (title/category/id, frecency, binding hints). New canonical
  commands: file.save-as, git.*-command toolbar delegations,
  git.sync-command (Source Control), terminal.toggle,
  general.keybindings / general.select-theme (Settings tab deep-link).
  Parity 101 -> 132 checked / 520 open. Remaining slice 9: keybindings
  editor when-clauses/copy-id + keybindings.json schema, long-tail
  settings keys, editor/debug/extensions command handlers. Remaining
  slices: 3 (Codicon/Seti dependency pick), 10, 11.
- 2026-12-27: slice 10 started (§10 Search view) — general workspace <!-- req:vscode-profile-0083 -->
  search options on `files.search` (case/whole-word/regex,
  include/exclude globs, use-ignore, follow-symlinks, maxResults,
  truncated flag; local ripgrep + SSH rg/grep fallback) and
  `files.replaceInFiles` (dry-run preview counts, path-restricted,
  same guards as files.write, regex $1 captures, auto-MCP). SearchView
  extracted from SidebarSection: Aa/ab|/.* toggles, replace +
  preview/replace-all, include/exclude inputs, grouped highlighted
  results with dismiss match/file, count summary, persisted history.
  Pure engine `plugins/explorer/functions/workspace-search/` unit-tested 8/8. Parity
  132 -> 134 checked / 518 open (§10 partials annotated: open-editors
  only, collapse/expand all, per-match replace diff/single,
  clear/refresh, search editors remain). Remaining slices: 3
  (Codicon/Seti dependency pick), 9 remainder, 10 remainder
  (debug/testing/extensions), 11.
- 2026-12-27: slice 10 continued (§10 Search view completion + §28 <!-- req:vscode-profile-0084 -->
  search keys) — open-editors-only filter, per-file collapse +
  collapse/expand all, clear results + refresh, per-match replace
  preview diff + replace-single (`files.replaceInFiles` `single
  {path,line}`, CRLF-safe line engine), and five general
  theme-managed settings (`search.exclude`, `search.useIgnoreFiles`,
  `search.followSymlinks`, `search.smartCase`, `search.seedOnFocus`)
  consumed as Search view defaults (stock defaults reproduce
  Dockflow; VS Code profile ships exclude/follow/seed as layout
  data); `search.maxResults` now honoured by the view instead of a
  hardcoded cap. Pure engines in `plugins/explorer/functions/workspace-search/`
  (resolve-search-settings, effective-case-sensitive,
  filter-open-editors, apply-replacement-on-line), unit tests 14/14.
  Parity 134 -> 143 checked / 508 open. Remaining §10: search
  editors, theme colours/editor match highlight. Remaining slices:
  3 (Codicon/Seti dependency pick), 9 remainder, 10 remainder
  (debug/testing/extensions), 11.
- 2026-12-27: slice 10 continued (§10 complete: search editors + <!-- req:vscode-profile-0085 -->
  search colours) — dynamic `search:<id>` editor tab (spec in layout
  params + localStorage mirror) opened from the Search view, the
  `search.open-editor` command and the `search.action.openNewEditor`
  alias; editable query/toggles/include/exclude/context lines, rerun,
  grouped results with context. `files.search` gains `contextLines`
  (0-10, auto-MCP): local ripgrep JSON context events and SSH
  rg/grep `-C`, pure parsers unit-tested, env/internal guards on
  context paths. Registered `--search-match-*` /
  `--search-context-foreground` / `--search-results-info-foreground` /
  `--editor-find-match-*` theme vars (registry + CSS defaults, VS Code
  Dark/Light Modern values as colour-layer data); Monaco
  find/peek/minimap/overview colours read the vars; opening a result
  selects and decorates the matches on the line. New theme-managed
  `search.searchEditor.defaultNumberOfContextLines` setting (VS Code
  profile ships 1 as layout data). Parity 143 -> 145 checked /
  506 open; §10 complete. Remaining slices: 3 (Codicon/Seti dependency
  pick), 9 remainder (when-clauses/long-tail keys), 10 remainder
  (debug/testing/extensions), 11.
- 2026-12-27: slice 9 continued (when-clause keybindings, contract <!-- req:vscode-profile-0086 -->
  `.agents/requirements/vscode-when-clauses.md`) — general when-clause engine
  (`packages/client/src/lib/keybinding-when/`: !/&&/||/parens/==/!=/=~/in, malformed
  never matches), context-key registry with shell keys published on
  keydown (sideBarVisible/panelVisible/auxiliaryBarVisible/
  statusBarVisible/titleBarVisible/zenMode/activePanelId/
  openPanelIds/editorTextFocus/inputFocus/terminalFocus),
  `keybindings.whenClauses` theme-managed per-command layer data
  (merge/diff/snapshot/save-as-profile/profile-diff), disjoint
  clauses share a key without conflict (registry + editor duplicate
  warning), keybindings editor search + when-clause editing with
  live validation + copy command id. Parity 145 -> 147 checked /
  504 open (§16 editor + chords/when-clauses flipped). Remaining
  slice 9: long-tail settings keys + keybindings.json schema/editor.
  Remaining slices: 3 (Codicon/Seti dependency pick), 10 remainder
  (debug/testing/extensions), 11.
- 2026-12-27: slice 9 continued (keybindings.json schema/editor, <!-- req:vscode-profile-0087 -->
  contract `.agents/requirements/vscode-keybindings-json.md`) — general
  `packages/client/src/lib/keybindings-json/` engine (JSONC parse, JSON Schema,
  VS Code key normalisation both ways incl. chords/oem/numpad,
  `-command` removal, when validation, unknown/args/duplicate
  warnings, apply-over-stack, export round-trip) + Settings →
  Keybindings JSON view (live validation, apply/format/download/
  import/copy-schema). Parity 147 -> 148 checked / 503 open.
  Remaining slice 9: long-tail settings keys. Remaining slices:
  3 (Codicon/Seti dependency pick), 10 remainder
  (debug/testing/extensions), 11.
- 2026-12-27: slice 9 continued (settings long tail) — 7 more general <!-- req:vscode-profile-0088 -->
  theme-managed keys with real consumers: `editor.cursorStyle` /
  `editor.cursorBlinking` (Monaco, reduced motion solid),
  `breadcrumbs.enabled` (Code panel path bar), `files.exclude`
  (Explorer glob filter), `explorer.compactFolders` (a/b/c chain
  rows), `explorer.confirmDragAndDrop` (new Explorer drag-and-drop
  move with confirm), `git.decorationsEnabled` (decorations master
  switch). Stock defaults reproduce Dockflow; VS Code profile ships
  blink/breadcrumbs/exclude/compact as layout data. Parity
  148 -> 155 checked / 496 open. Remaining slice 9: long-tail keys
  (files.associations/encoding/hotExit/watcherExclude, explorer
  nesting, terminal profiles/shell integration, git autofetch/blame,
  debug/extensions/telemetry/update/trust/remote/chat keys).
  Remaining slices: 3 (Codicon/Seti dependency pick), 10 remainder
  (debug/testing/extensions), 11.
- 2026-12-27: slice 9 continued (terminal profiles + shell <!-- req:vscode-profile-0089 -->
  integration, contract `.agents/requirements/vscode-terminal-profiles.md`) —
  `terminal.profiles` text form with panel-menu launcher,
  `terminal.defaultProfile` precedence over `terminal.shell`,
  `terminal.shellIntegration` OSC 633 injection (bash/zsh/fish) +
  cwd/exit readout; VS Code profile ships shell integration on.
  Parity 155 -> 158 checked / 493 open.
- 2026-12-27: slice 9 long tail 5 (workbench chrome + tree, <!-- req:vscode-profile-0090 -->
  contract `.agents/requirements/vscode-workbench-chrome.md`) —
  `window.menuBarVisibility` classic/compact/toggle/hidden,
  `window.commandCenter`, `workbench.statusBarVisible`,
  `workbench.treeExpandMode`, `workbench.listHorizontalScrolling`,
  `explorer.incrementalNaming` (VS Code profile ships simple);
  all general theme-managed settings, stock defaults reproduce
  Dockflow. Parity 158 -> 164 checked / 487 open.
- 2026-12-27: slice 9 long tail 6 (workbench behaviour, contract <!-- req:vscode-profile-0091 -->
  `.agents/requirements/vscode-workbench-behaviour.md`) —
  `workbench.activityBarCompact`, `workbench.listKeyboardNavigation`
  (Explorer type-ahead simple/highlight/filter),
  `workbench.secondarySideBarDefaultVisibility`,
  `workbench.viewAlwaysShowHeaderActions`, `chat.commandCenterEnabled`,
  `window.customTitleBarVisibility` auto/never/windowed; all general
  theme-managed settings, stock defaults reproduce Dockflow.
  Parity 164 -> 170 checked / 481 open.
- 2026-12-27: slice 9 continued (settings long tail 2) — 5 more general <!-- req:vscode-profile-0092 -->
  theme-managed keys with real consumers: `files.associations`
  (pattern=language editor language resolution),
  `explorer.fileNesting.enabled`/`patterns` (Explorer nested file
  rows, VS Code default pattern table, chained), `git.autofetch`/
  `git.autofetchPeriod` (Source Control silent fetch). Stock defaults
  reproduce Dockflow; VS Code profile ships nesting + autofetch as
  layout data. Parity 155 -> 159 checked / 492 open. Remaining
  slice 9: long-tail keys (files.encoding/hotExit/watcherExclude,
  terminal profiles/shell integration, git blame, debug/extensions/
  telemetry/update/trust/remote/chat keys). Remaining slices: 3
  (Codicon/Seti dependency pick), 10 remainder
- 2026-12-27: slice 9 continued (settings long tail 3) — `files.encoding`, <!-- req:vscode-profile-0093 -->
  `files.hotExit` (VS Code profile ships onExit), `files.watcherExclude`
  (VS Code .git/node_modules defaults as data) and
  `git.blameEditorDecorationEnabled` (new host-gated `git.blame`,
  current-line annotation) as general theme-managed keys with pure
  unit-tested engines. Parity 155 -> 159 checked / 492 open on this
  base (associations/nesting/autofetch on unmerged `agent/vscode-next`
  flip 4 more when it lands). Remaining slice 9: terminal
  profiles/shell integration, git blame graph/open-parent, debug/
  extensions/telemetry/update/trust/remote/chat keys. Remaining
  slices: 3 (Codicon/Seti dependency pick), 10 remainder
  (debug/testing/extensions), 11.
- 2026-12-27: slice 9 long tail 7 (workbench chrome 2, contract <!-- req:vscode-profile-0094 -->
  `.agents/requirements/vscode-workbench-chrome-2.md`) —
  `window.titleBarStyle` custom/native,
  `workbench.editorShowTabs` multiple/single/none,
  `workbench.editorActionsLocation` default/titleBar/hidden,
  `workbench.productIconTheme` default/animated/static,
  `workbench.walkthroughsOpenOnInstall`; all general theme-managed
  settings, stock defaults reproduce Dockflow.
  Parity 170 -> 175 checked / 476 open.
- 2026-12-27: slice 9 long tail 8 (panel alignment + preferred <!-- req:vscode-profile-0095 -->
  colour themes, contract `.agents/requirements/vscode-panel-preferred-themes.md`)
  — `workbench.panelAlignment` justify/center/left/right (theme-managed;
  bottom/top secondary panel insets to 75% aligned),
  `workbench.preferredDarkColorTheme` /
  `workbench.preferredLightColorTheme` profile ids activated by
  auto-detect colour scheme (account-level meta keys outside profile
  buckets, with auto-detect itself now surviving profile switches).
  Parity 170 -> 173 checked / 478 open.
- 2026-12-28: §6 tab context menu remainder (slice 8 follow-up) — <!-- req:vscode-profile-0096 -->
  `tab.close-saved` (closes clean unpinned editors in the clicked
  tab's group, spares dirty/pinned/non-editor, closed editors join
  the reopen stack; pure `savedClosableTabIds` in
  `packages/client/src/lib/pinned-tabs.ts`), `tab.copy-path` +
  `tab.copy-relative-path` (editor tabs; client paths are
  workspace-relative, so both copy the stored path like Explorer
  `file.copy-path` — no faked absolute path), and
  `tab.reveal-in-explorer` (opens Files, transient
  `explorerRevealRequest` in the store expands ancestors + scrolls
  one-shot even with `explorer.autoReveal` off, cleared when a
  different editor activates). All general customisation: built-in
  tab actions + `CONTEXT_MENU_CATALOG.tab` entries, no profile
  branches. Unit-tested (pinned-tabs, context-menu config/actions;
  the actions test file's stale layout mock/expectations repaired).
  Parity on this dev base 186 -> 187 checked / 467 -> 466 open.
  Live/headless client check still pending.
