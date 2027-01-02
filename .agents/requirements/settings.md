# Preferences (settings) — panel requirements <!-- req:settings-0001 -->

Status: done (PRD §5.23, §4). Panel id `settings`, user-visible name <!-- req:settings-0002 -->
Preferences, component `plugins/preferences/components/SettingsPanel.tsx`.
This is the one Settings app: Appearance and the Layout editor are
sections/views inside it ([appearance.md](appearance.md),
[layout.md](layout.md)), enumerated once in the canonical definition
`packages/lib/src/settings-app.ts`.

## Purpose <!-- req:settings-0003 -->

The one place every preference is edited — appearance and shell <!-- req:settings-0004 -->
layout included: a schema-driven form system that makes Dockflow
ultracustomizable through general mechanisms, identical for every
profile and user.

## Behaviour <!-- req:settings-0005 -->

- Sections today: general, layout, appearance, labs, editor, <!-- req:settings-0006 -->
  workspace, terminal, browser, agent, document, diagram, database,
  keychain, clipboard, music and video, plus profiles, theme, pinned,
  layout-editor, window-rules, keybindings, context-menu, workspaces,
  host-access, account, remote-servers, language-servers, plugins,
  history and JSON views — all derived from the canonical definition,
  search covering every section in the one app. The navigation column
  is adjustable (drag its edge, arrow keys, double-click resets) and
  persists as the `--settings-nav-width` theme variable (registry
  default 10rem, Theme editor and profile-layer data set the same
  variable); grouping is
  `general.settingsNavGrouping`. Legacy `appearance`/`layout` tabs,
  pins, start-panel values and deep links restore into this app at
  the matching section/view.
- The form renders from the `settings.yaml` schema with a custom <!-- req:settings-0007 -->
  renderer, in-panel section navigation, search, modified indicators
  and per-key reset; sections load lazily so the panel opens
  instantly.
- Values apply live across the shell; profile layers supply defaults <!-- req:settings-0008 -->
  and the user's choices override them. Switching profiles restores
  each profile's own settings.
- Keybindings are rebindable with when-clauses; the context-menu <!-- req:settings-0009 -->
  editor customises menus per target type; the JSON view edits the
  same record the form edits.
- Tools live in the global toolbar, menus and omnibar contributions <!-- req:settings-0010 -->
  (preference search included); the panel body stays content-focused,
  with no secondary header: profile scope and app version register
  as status-bar contributions. Nav, search and content columns are
  left-aligned at a capped measure; scrolling is the canonical
  native edge scrollbar (stable gutter), and editor rows wrap
  instead of clipping horizontally.

## API / data <!-- req:settings-0011 -->

- tRPC router `settings` (`packages/server/src/settings.ts`): `get`/`save` <!-- req:settings-0012 -->
  over the per-account `user_settings` record, session-gated,
  256 KB bound, optimistic concurrency via `baseUpdatedAt`.
- The client stores flat dotted key/value JSON; the server treats it <!-- req:settings-0013 -->
  as an opaque object, stripping server-protected keys (revealing
  app-internal database tables stays machine-owner-only).
- Saves ride the revisioned save queue (single-flight, coalescing, <!-- req:settings-0014 -->
  account-epoch guards); a localStorage mirror keeps the newer copy
  winning on sign-in. Procedures auto-project as MCP tools.
- Non-schema extras ride the same record by design <!-- req:settings-0015 -->
  (`general.pinnedPanels`, `general.shellLayout`,
  `general.contextMenu`, `keybindings.overrides`,
  `appearance.themeVars`, `appearance.profileState`, icon mappings).

## Configuration <!-- req:settings-0016 -->

- `settings.yaml` at the repo root is the schema: sections, fields, <!-- req:settings-0017 -->
  labels, descriptions and defaults. Adding a preference means adding
  a schema field plus its live consumer in the same change.
- Settings scope per profile through the stacking profile system; <!-- req:settings-0018 -->
  the schema itself is profile-independent.

## Invariants <!-- req:settings-0019 -->

- One app, one definition: `settings` is the only registered <!-- req:settings-0020 -->
  settings panel and `SETTINGS_APP_VIEWS`
  (`packages/lib/src/settings-app.ts`, gate-tested) is the only view
  enumeration — navigation, omnibar, toolbar and deep links derive
  from it, and no setting or view is duplicated.
- Every schema key has a live consumer; a setting that changes <!-- req:settings-0021 -->
  nothing is a bug, and one token applies identically on every
  surface it governs.
- No profile or person special cases: a profile look is data <!-- req:settings-0022 -->
  (layers and defaults), never a branch in this panel.
- A stale-base save conflicts honestly instead of overwriting a <!-- req:settings-0023 -->
  newer record.

## Verification <!-- req:settings-0024 -->

- `.dev/scripts/settings-dead-keys.ts` checks every key has a consumer; <!-- req:settings-0025 -->
  unit tests run under `bun test ./.dev/tests/unit`.
- The signed-in client smoke renders the panel with a clean console; <!-- req:settings-0026 -->
  UI changes carry screenshots.

## Links <!-- req:settings-0027 -->

- PRD §4, §5.23: [`../../PRD.md`](../PRD.md) <!-- req:settings-0028 -->
- Contracts: dangerous settings, aliases and dead keys above; <!-- req:settings-0029 -->
  per-profile scoping in [settings-theme.md](settings-theme.md)
- Decisions: [`../decisions/0019-settings-schema-custom-renderer.md`](../decisions/0019-settings-schema-custom-renderer.md), <!-- req:settings-0030 -->
  [`../decisions/0024-stacking-themes-profiles.md`](../decisions/0024-stacking-themes-profiles.md),
  [`../decisions/0027-async-ownership-save-queue-account-epoch.md`](../decisions/0027-async-ownership-save-queue-account-epoch.md)
- Sibling contracts: [`appearance.md`](appearance.md), <!-- req:settings-0031 -->
  [`layout.md`](layout.md)

## Dangerous settings confirm on enable <!-- req:settings-0032 -->

- Schema-driven, no per-field code: a field in `settings.yaml` may <!-- req:settings-0033 -->
  carry `danger: { when, consequence }`. `when` is the exact value
  that is dangerous (boolean `true`/`false` or number `0`); entering
  that value from any other value requires confirmation, leaving it
  never does. `consequence` is one plain-language sentence naming
  what becomes possible / stops being protected, shown in the dialog.
- Pure decision logic `packages/client/src/lib/dangerous-setting/`: <!-- req:settings-0034 -->
  `dangerousSettingChange(field, previous, next)` returns the danger
  descriptor when the change enters the dangerous value, else `null`.
  No change (previous === next) never prompts, so re-rendering or
  re-applying a stored dangerous value is silent — only the act of
  choosing it asks.
- Settings panel wiring: `updateValue` consults the decision logic <!-- req:settings-0035 -->
  before applying. A dangerous change is held as pending state and an
  `AlertDialog` names the setting (title is the question: "Turn on
  X?" / "Set X to never?"), shows the consequence, and offers Cancel
  (default focus, value unchanged) and a destructive-styled confirm.
  Confirming applies through the same `updateValue` path (autosave,
  validation, persistence unchanged). Every other write path (JSON
  tab, profile layers, MCP) is data, not a user gesture, and stays
  unprompted — the guard is on the human action. Dialog chrome is
  i18n EN/CS/SK; consequence copy lives in the schema beside the
  label/description.
- Fields carrying `danger` in `settings.yaml` today (dangerous value <!-- req:settings-0036 -->
  in parentheses): `database.showInternalTables` (`true`, default
  `false`), `browser.allowLocalNetwork` (`true`, default `false`),
  `clipboard.persist` (`true`, default `true`),
  `general.confirmDestructive` (`false`, default `true`),
  `general.confirmCloseDirty` (`false`, default `true`),
  `general.notifyError` (`false`, default `true`),
  `database.docSnapshotPruneUpdates` (`true`, default `false`),
  `keychain.autoLockMinutes` (`0`, default 15, range 0–240),
  `keychain.clipboardClearSeconds` (`0`, default 30, range 0–600).
  New dangerous fields opt in by adding the schema block.
- Verification: `.dev/tests/unit/dangerous-setting.test.ts` (entering <!-- req:settings-0037 -->
  prompts for boolean on / boolean off / number zero, leaving and
  no-op do not, fields without `danger` never prompt).

## Schema organisation, renamed keys, dead keys <!-- req:settings-0038 -->

- Sections regroup logically; a field's section is presentation only. <!-- req:settings-0039 -->
  The `layout` section holds shell layout, sidebar, secondary areas,
  pinned apps/activity bar/dock, omnibar, toolbar and button
  locations; `appearance` keeps visual styling (theme, density, tabs,
  highlight, icons, motion, tooltips, corners, window controls);
  `general` keeps language, autosave, confirmations, start panel and
  prefetch. Every field has a description; labels use current panel
  names (Explorer/Source Control/Repository); start-panel options
  cover every panel id; `settings.yaml` field property order is
  uniform (key, label, description, type, default, options, min, max,
  step, placeholder). No behaviour/default changes ride along with a
  regrouping: same defaults, same option values, same persistence
  record shape (aliases only on read).
- Settings UI: nav groups (Settings / Customise / Advanced), a <!-- req:settings-0040 -->
  modified-from-default dot per field plus per-section modified
  count, per-field reset, and search that also matches section
  titles. The per-profile scope banner stays; modified state is
  computed against schema defaults within the active profile's live
  values.
- Renamed keys: the old name is a permanent read alias, never <!-- req:settings-0041 -->
  written. Alias migration is one pure function
  (`packages/client/src/lib/migrate-setting-keys.ts`, map in
  `packages/client/src/lib/setting-key-aliases.ts`, canonical in
  `@dockflow/lib/setting-key-aliases`, frozen at runtime) applied at
  every ingress: stored record merge (`mergeWithDefaults`), profile
  layer documents and per-profile snapshots/base (`parseLayerDoc`,
  `parseProfileState` in theme-stack). An explicit new-key value wins
  over the alias. Built-in profile files and all code consumers use
  the new names; `THEME_MANAGED_KEYS` carries the new names only
  (aliases are normalised before the managed-key filter). Current
  alias table (old → current):

<!-- req:settings-0042 -->

  | Old | Current |
  | --- | --- |
  | `general.pinnedDockLabels` | `general.activityBarLabels` | <!-- req:settings-0046 -->
  | `general.pinnedActivityBarSide` | `general.activityBarSide` | <!-- req:settings-0047 -->
  | `pdf.defaultZoom` | `document.pdfDefaultZoom` | <!-- req:settings-0048 -->
  | `pdf.invertInDarkMode` | `document.pdfInvertInDarkMode` | <!-- req:settings-0049 -->
  | `git.blameEditorDecorationEnabled` | `git.blame.editorDecoration.enabled` | <!-- req:settings-0050 -->
  | `workbench.editorShowTabs` | `workbench.editor.showTabs` | <!-- req:settings-0051 -->
  | `workbench.panelAlignment` | `workbench.panel.alignment` | <!-- req:settings-0052 -->
  | `workbench.editorActionsLocation` | `workbench.editor.editorActionsLocation` | <!-- req:settings-0053 -->
  | `workbench.walkthroughsOpenOnInstall` | `workbench.welcomePage.walkthroughs.openOnInstall` | <!-- req:settings-0054 -->
  | `workbench.statusBarVisible` | `appearance.statusbarVisible` | <!-- req:settings-0055 -->
  | `chat.defaultModel` | `agent.defaultModel` | <!-- req:settings-0056 -->
  | `chat.systemPrompt` | `agent.systemPrompt` | <!-- req:settings-0057 -->
  | `chat.composerLayout` | `agent.composerLayout` | <!-- req:settings-0058 -->
  | `chat.sendKey` | `agent.sendKey` | <!-- req:settings-0059 -->
  | `chat.messageAlignment` | `agent.messageAlignment` | <!-- req:settings-0060 -->
  | `chat.temperature` | `agent.temperature` | <!-- req:settings-0061 -->
  | `inlineChat.enabled` | `inlineAgent.enabled` | <!-- req:settings-0062 -->

- Dead keys: every schema key has a live consumer <!-- req:settings-0043 -->
  (`.dev/scripts/settings-dead-keys.ts`). Group C audit scope
  (2026-12-28): `music.*`, `video.*`, `browser.*`, `database.*`,
  `chat.*` plus notification keys
  (`general.notificationsDoNotDisturb`, `general.notify*`) — 104
  schema keys; there are no `media.*`/`repository.*`/`agents.*`/
  `advanced.*`/`remote.*`/`privacy.*` settings keys (those areas
  have no settings section), and the browser/chat/database/
  notification keys all had live consumers. `video.skipWatchedDefault`
  (default `false`) and `video.rememberRecent` (default `true`) are
  wired behaviour (PR #92; consumed via
  `packages/client/src/lib/video-preferences/`), not dead keys.
  Non-schema extras ride in the same record by design (`general.pinnedPanels`,
  `general.shellLayout`, `general.contextMenu`,
  `keybindings.overrides`, `appearance.themeVars`,
  `appearance.profileState`, icon mappings/custom icons). Removed as
  obsolete (no consumer or backend): `music.scrobbleServices`,
  `video.hotkeyProfile` (Settings → Keybindings is canonical),
  `video.clockSync` (the playback engine owns A/V sync),
  `video.hardwareAcceleration` (no decode/encode path consumes it),
  `video.streamChain` (no sout-chain parser; arbitrary chain text
  would be an ffmpeg-argument injection surface). Music/video keys
  that only resolved into a settings record drive behaviour instead
  (playback gain/crossfade/gapless/automix advance, offline download
  quality + storage cap, visualizer/artwork/density/artwork-size,
  home-section order, lyrics/metadata source priority, auto-tag on
  import; video OSD position, resume policy, subtitle
  auto-load/encoding/style seeds, audio-language selection, cache
  sizes, network proxy, stream muxer/TTL/SAP seeds,
  playlist-in-sidebar, mini-player/background playback, fullscreen/
  window decorations, deinterlace/EQ/normalisation/resample seeds,
  default directory, metadata-fetch policy).
- Verification: unit tests for alias migration (new wins, alias <!-- req:settings-0044 -->
  fills, unknown keys untouched, snapshot/layer ingress); schema
  sanity (unique keys, every field described, start-panel options
  match panel ids).

Per-profile scoping detail: [settings-theme.md](settings-theme.md). <!-- req:settings-0045 -->
