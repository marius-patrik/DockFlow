# Settings cleanup

Decision: "settings need a big cleanup".

## Audit findings (2026-12-27)

- 94 schema fields in 10 sections; every schema key has a live consumer
  (no dead keys to remove). Non-schema extras ride in the same record by
  design (`general.pinnedPanels`, `general.shellLayout`,
  `general.contextMenu`, `keybindings.overrides`, `appearance.themeVars`,
  `appearance.profileState`, icon mappings/custom icons).
- `general` is a 30-field grab-bag: shell layout, pinned apps, omnibar,
  secondary areas and button locations sit next to language/autosave.
- Misnamed keys: `general.pinnedDockLabels` controls activity-bar labels;
  `general.pinnedActivityBarSide` breaks the `activityBar*` family;
  `pdf.defaultZoom` / `pdf.invertInDarkMode` live in the Document
  section under a `pdf.*` namespace nothing else uses.
- Stale labels: start-panel and sidebar-section options still say
  Files/Git/GitHub (panels are Explorer/Source Control/Repository) and
  the start-panel list misses the newer panels.
- 20 fields have no description; field property order in
  `settings.json` is inconsistent (key-first vs default-first).
- Settings nav mixes schema sections with editor views in one flat list;
  nothing shows which fields differ from their default, and resetting
  one field means resetting its whole section.

## Contract

- Sections regroup logically; a field's section is presentation only.
  New `layout` section (shell layout, sidebar, secondary areas, pinned
  apps/activity bar/dock, omnibar, toolbar, button locations) and
  `appearance` keeps visual styling (theme, density, tabs, highlight,
  icons, motion, tooltips, corners, window controls). `general` keeps
  language, autosave, confirmations, start panel, prefetch.
- Renamed keys (old name is a permanent read alias, never written):
  - `general.pinnedDockLabels` -> `general.activityBarLabels`
  - `general.pinnedActivityBarSide` -> `general.activityBarSide`
  - `pdf.defaultZoom` -> `document.pdfDefaultZoom`
  - `pdf.invertInDarkMode` -> `document.pdfInvertInDarkMode`
- Alias migration is one pure function
  (`packages/client/src/lib/migrate-setting-keys.ts`, map in
  `packages/client/src/lib/setting-key-aliases.ts`) applied at every ingress:
  stored record merge (`mergeWithDefaults`), profile layer documents
  and per-profile snapshots/base (`parseLayerDoc`, `parseProfileState`
  in theme-stack). An explicit new-key value wins over the alias.
  Built-in profile JSONs and all code consumers use the new names;
  `THEME_MANAGED_KEYS` carries the new names only (aliases are
  normalised before the managed-key filter).
- Every field has a description; labels use current panel names;
  start-panel options cover every panel id; `settings.json` field
  property order is uniform (key, label, description, type, default,
  options, min, max, step, placeholder).
- Settings UI: nav groups (Settings / Customise / Advanced), a
  modified-from-default dot per field plus per-section modified
  count, per-field reset, and search that also matches section titles.
  Per-profile scope banner stays; modified state is computed against
  schema defaults within the active profile's live values.
- No behaviour/default changes: same defaults, same option values,
  same persistence record shape (aliases only on read).

## Verification

- Unit tests for alias migration (new wins, alias fills, unknown keys
  untouched, snapshot/layer ingress).
- Schema sanity: unique keys, every field described, start-panel
  options match panel ids.
- Typecheck + biome on touched files; headless screenshot of the
  Settings panel (test account) for nav grouping/modified dots.

## Status

Done 2026-12-27 (plan, schema+aliases, UI commits). Verified: unit
tests (alias ingress + schema sanity), headless Settings screenshot
with legacy-key seed (Layout modified count 2 from aliased values).
Full verify/typecheck carry parallel-tree errors outside this change.

## Group C dead-keys audit (2026-12-28)

Scope: `music.*`, `video.*`, `browser.*`, `database.*`, `chat.*` plus
notification keys (`general.notificationsDoNotDisturb`, `general.notify*`)
— 104 schema keys. There are no `media.*`/`repository.*`/`agents.*`/
`advanced.*`/`remote.*`/`privacy.*` settings keys; those areas have no
settings section. Browser/chat/database/notification keys all had live
consumers. Music/video keys that only resolved into a settings record
now drive behaviour (playback gain/crossfade/gapless/automix advance,
offline download quality + storage cap, visualizer/artwork/density/
artwork-size, home-section order, lyrics/metadata source priority,
auto-tag on import; video OSD position, resume policy, subtitle
auto-load/encoding/style seeds, audio-language selection, cache sizes,
network proxy, stream muxer/TTL/SAP seeds, playlist-in-sidebar,
mini-player/background playback, fullscreen/window decorations,
deinterlace/EQ/normalisation/resample seeds, default directory,
metadata-fetch policy). `video.skipWatchedDefault` and
`video.rememberRecent` are wired in PR #92. Removed as obsolete (no
consumer or backend exists): `music.scrobbleServices` (no token store
or scrobble sender), `video.hotkeyProfile` (Settings → Keybindings is
canonical), `video.clockSync` (the playback engine owns A/V sync),
`video.hardwareAcceleration` (no decode/encode path consumes it;
stream-out catalogue reports hardware encoders separately),
`video.streamChain` (no sout-chain parser; arbitrary chain text would
be an ffmpeg-argument injection surface).
