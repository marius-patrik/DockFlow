# Music library residency depth — client-device sources (slice 44)

Contract for the Library residency parity section depth on top of
slice 34 (`.agents/notes/plans/music-residency.md`). No new dependencies, no
schema change. Pure logic in `plugins/music/functions/music-residency-depth.ts`;
procedures in `packages/server/src/music-residency-depth.ts` (auto-MCP);
panel surface in the existing Residency view.

## Scope

- **Client-device folder source (File System Access)**: the panel
  picks a folder with `showDirectoryPicker`, persists the directory
  handle in IndexedDB (`dockflow-music` / `client-folders`) with its
  manifest, and re-grants permission with one click when the browser
  drops it (`queryPermission` / `requestPermission`). Rescan walks
  the folder recursively (adjustable max files / max depth /
  auto-rescan-on-open / mark-missing prefs, persisted locally),
  builds the relative manifest and syncs it. Absolute paths never
  leave the device; the server sees `sourceName/relative/path` only.
- **Firefox/Safari fallback**: where the picker is absent, a
  `webkitdirectory` input imports the folder manifest the same way
  (no handle persistence, so no rescan), and the picked files can
  instead be uploaded to the server library through the existing
  host-gated upload. Capability detection is a pure descriptor
  (`clientSourceCapability`) so the UI states exactly what this
  browser can do.
- **Manifest sync (server)**: `music.clientSourceSync` diffs the
  previous manifest against the current one, registers added audio
  files as client-resident tracks (title/artist/album/track number
  parsed from the relative path), updates sizes of changed files,
  and marks removed files missing instead of deleting them (never
  lose data). Client state persists in `external_refs` as a
  `dockflow-client-state` entry (device id/name, source name,
  present/missing, last seen); `locationsForTrack` honours it, so
  the resolver's same-device and missing rules apply to primary
  client rows. Reappearing files clear the missing mark.
- **Client-device playback**: a client track whose folder handle is
  granted plays straight from the device file (object URL through
  the same audio graph); no bytes go to the server.
- **Per-device source registry**: `music.deviceSources` derives the
  registry (device, source name, track count, missing count, last
  seen) from client locations across the library; the panel lists
  this device's saved folders with permission state, last scan,
  track count, rescan / re-grant / remove.
- **Recovery actions**: unavailable copies get named one-click
  recovery actions (`recoveryActionsFor`): re-grant permission,
  rescan folder, pick folder again, play another copy, remove copy.
- **Copy/move + delete-copy plans**: `copyMovePlan` and
  `deleteCopyPlan` validate a client ⇄ server copy/move or a
  copy deletion (quota, device-online, hash-verify steps,
  only-copy confirmation gate) and return the ordered steps.
  Execution transport (chunked upload of the chosen file, queued
  server → client writes) stays open and is stated as such.

Out of scope, stated plainly: Tauri native folder source (no Rust
on the VM), owner-device relay transport, transient transcode of
exotic client codecs, tag write-back through a client handle, and
shell-level playback (the audio element still lives in the panel;
that is shell work, not music files). Their boxes stay open.

## Verification

Unit tests over capability detection, path parsing, manifest sync
planning, prefs/source normalisation, recovery actions, copy/delete
plans and the device registry; smoke checks procedure presence;
i18n parity EN/CS/SK; scoped typecheck of touched files.
