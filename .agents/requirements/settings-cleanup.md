# Settings cleanup — contract <!-- req:settings-cleanup-0001 -->

Preserved contract detail (former plan: settings-cleanup.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:settings-cleanup-0002 -->

Status: implemented. This file is the contract code links to for <!-- req:settings-cleanup-0003 -->
section grouping, key aliases and dead-key removal; current settings
behaviour lives in `.agents/notes/requirements/settings.md`.

## Contract <!-- req:settings-cleanup-0004 -->

- Sections regroup logically; a field's section is presentation only. <!-- req:settings-cleanup-0005 -->
  New `layout` section (shell layout, sidebar, secondary areas, pinned
  apps/activity bar/dock, omnibar, toolbar, button locations) and
  `appearance` keeps visual styling (theme, density, tabs, highlight,
  icons, motion, tooltips, corners, window controls). `general` keeps
  language, autosave, confirmations, start panel, prefetch.
- Renamed keys (old name is a permanent read alias, never written): <!-- req:settings-cleanup-0006 -->
  - `general.pinnedDockLabels` -> `general.activityBarLabels` <!-- req:settings-cleanup-0007 -->
  - `general.pinnedActivityBarSide` -> `general.activityBarSide` <!-- req:settings-cleanup-0008 -->
  - `pdf.defaultZoom` -> `document.pdfDefaultZoom` <!-- req:settings-cleanup-0009 -->
  - `pdf.invertInDarkMode` -> `document.pdfInvertInDarkMode` <!-- req:settings-cleanup-0010 -->
- Alias migration is one pure function <!-- req:settings-cleanup-0011 -->
  (`packages/client/src/lib/migrate-setting-keys.ts`, map in
  `packages/client/src/lib/setting-key-aliases.ts`) applied at every ingress:
  stored record merge (`mergeWithDefaults`), profile layer documents
  and per-profile snapshots/base (`parseLayerDoc`, `parseProfileState`
  in theme-stack). An explicit new-key value wins over the alias.
  Built-in profile JSONs and all code consumers use the new names;
  `THEME_MANAGED_KEYS` carries the new names only (aliases are
  normalised before the managed-key filter).
- Every field has a description; labels use current panel names; <!-- req:settings-cleanup-0012 -->
  start-panel options cover every panel id; `settings.json` field
  property order is uniform (key, label, description, type, default,
  options, min, max, step, placeholder).
- Settings UI: nav groups (Settings / Customise / Advanced), a <!-- req:settings-cleanup-0013 -->
  modified-from-default dot per field plus per-section modified
  count, per-field reset, and search that also matches section titles.
  Per-profile scope banner stays; modified state is computed against
  schema defaults within the active profile's live values.
- No behaviour/default changes: same defaults, same option values, <!-- req:settings-cleanup-0014 -->
  same persistence record shape (aliases only on read).

## Verification <!-- req:settings-cleanup-0015 -->

- Unit tests for alias migration (new wins, alias fills, unknown keys <!-- req:settings-cleanup-0016 -->
  untouched, snapshot/layer ingress).
- Schema sanity: unique keys, every field described, start-panel <!-- req:settings-cleanup-0017 -->
  options match panel ids.
- Typecheck + biome on touched files; headless screenshot of the <!-- req:settings-cleanup-0018 -->
  Settings panel (test account) for nav grouping/modified dots.

## Dead keys <!-- req:settings-cleanup-0019 -->

Every schema key has a live consumer. Music/video keys drive behaviour (playback gain/crossfade/gapless/automix advance, <!-- req:settings-cleanup-0020 -->
offline download quality + storage cap, visualizer/artwork/density/
artwork-size, home-section order, lyrics/metadata source priority,
auto-tag on import; video OSD position, resume policy, subtitle
auto-load/encoding/style seeds, audio-language selection, cache sizes,
network proxy, stream muxer/TTL/SAP seeds, playlist-in-sidebar,
mini-player/background playback, fullscreen/window decorations,
deinterlace/EQ/normalisation/resample seeds, default directory,
metadata-fetch policy). Removed keys stay removed (no consumer or backend): `music.scrobbleServices` (no token store
or scrobble sender), `video.hotkeyProfile` (Settings → Keybindings is
canonical), `video.clockSync` (the playback engine owns A/V sync),
`video.hardwareAcceleration` (no decode/encode path consumes it;
stream-out catalogue reports hardware encoders separately),
`video.streamChain` (no sout-chain parser; arbitrary chain text would
be an ffmpeg-argument injection surface).
