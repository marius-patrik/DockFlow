# Settings cleanup — contract

Status: implemented. This file is the contract code links to for
section grouping, key aliases and dead-key removal; current settings
behaviour lives in `.agents/notes/requirements/settings.md`.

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

## Dead keys

Every schema key has a live consumer. Music/video keys drive behaviour (playback gain/crossfade/gapless/automix advance,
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
