# Music library residency — locations model (slice 34)

Contract for the Library residency parity section core. No new
dependencies, no schema change: a track row stays the recording, and
its copies are a derived + stored locations list. The primary copy is
the row itself (`residency` + `location` + `source`); additional
copies persist in the existing `external_refs` jsonb as
`{provider:'dockflow-location', id, url, location:{…}}` entries,
junk-repaired on read. Pure logic in `plugins/music/functions/music-residency.ts` so
panel, server procedures (auto-MCP) and tests share one
implementation.

## Scope

- **Track locations model**: `TrackLocation` — kind
  `client|server|remote|relay|youtube`, device id/name, source,
  uri/path, format, size, bitrate, lossless, availability
  (`available|offline|permission-needed|missing|unknown`), preferred
  flag, content hash, last-seen. `locationsForTrack` derives the
  primary copy plus stored extra copies, deduped; exactly one
  preferred copy survives normalisation.
- **Playback resolver**: `resolvePlaybackLocation(locations, context)`
  scores copies for this device — same-device client copy first, then
  server original, remote stream, owner-device relay, YouTube embed —
  honouring availability (offline device, permission-needed, missing
  and unreachable-server copies are skipped with a stated reason),
  preferred-copy override, lossless preference and a bitrate cap
  (server transcode beats an over-cap original). Returns the winner
  plus every candidate with its score/reason, so the UI can explain
  the choice instead of silently picking.
- **Residency badges + storage filters**: per-track badge summary
  (this device / server / remote / relay / YouTube, copy count,
  playable-here state) and a filter predicate
  (`all|this-device|server|remote|multi-copy|unavailable`) used by
  the panel Residency view and the summary procedure. Album badge =
  union of its tracks' kinds.
- **Client scan manifest diff**: `diffClientManifest(previous,
  current)` over `{relPath, sizeBytes, mtimeMs, hash?}` entries —
  added / removed / changed (size, mtime or hash moved) / unchanged,
  diacritics-folded path keys, junk-tolerant. This is the contract a
  File System Access / Tauri scan feeds; bytes stay on the device.
- **Unified source abstraction**: `SOURCE_CAPABILITIES` descriptor
  per kind — `scan`, `openRange`, `watch`, `writeTags`, `deleteCopy`,
  `relay` booleans plus a plain-language note — so client, server
  and remote sources present one capability surface.
- **Quota/usage**: `residencyUsage(tracks, quotaBytes)` — bytes and
  track counts per kind against the account server quota, percent
  used, over-quota flag. Client storage estimate is read in the
  panel via `navigator.storage.estimate()` where available.
- **Panel**: new **Residency** section (sidebar-customisable like
  every section) — usage bars per kind + client estimate, storage
  filter chips, track list with residency badges, per-track location
  list with availability, preferred-copy toggle, add/remove extra
  copy (remote URL / relay / YouTube / other-device client path),
  and a resolver readout for this device. EN/CS/SK.
- Procedures (auto-MCP): `music.residencyCatalogue`,
  `music.residencySummary`, `music.trackLocations`,
  `music.resolvePlayback`, `music.setPreferredLocation`,
  `music.addTrackLocation`, `music.removeTrackLocation`,
  `music.clientManifestDiff`. Mutations are owner-scoped; the
  primary copy cannot be removed here (library removal owns that).

Out of scope, stated plainly: the File System Access folder picker
and handle persistence, Tauri native source, resumable chunked
upload, owner-device relay transport, copy/move execution and
tag write-back through a client handle. Their boxes stay open; this
slice lands the model, resolver, badges/filters, manifest contract
and capability surface they build on.

## Verification

Unit tests over normalisation/dedupe/preferred repair, resolver
ordering + availability skips + bitrate cap, badges/filters, manifest
diff, usage/quota and capability descriptors; smoke checks procedure
presence; i18n parity EN/CS/SK.
