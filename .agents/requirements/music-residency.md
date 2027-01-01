# Music library residency — locations model (slice 34) <!-- req:music-residency-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:music-residency-0002 -->
parity state and open clauses live in the owning checklist
[music.md](music.md) §Library residency (measured 8/
 at conversion). Client-device depth on top of this model is
[music-residency-depth.md](music-residency-depth.md); the umbrella
residency contract is [music-app.md](music-app.md) §2.1. No new
dependencies, no schema change: a track row stays the recording,
and its copies are a derived + stored locations list. The primary
copy is the row itself (`residency` + `location` + `source`);
additional copies persist in the existing `external_refs` jsonb as
`{provider:'dockflow-location', id, url, location:{…}}` entries,
junk-repaired on read. Pure logic in
`packages/client/src/lib/music-residency.ts` so panel, server
procedures (auto-MCP) and tests share one implementation.

## Contract <!-- req:music-residency-0003 -->

- **Track locations model**: `TrackLocation` — kind <!-- req:music-residency-0004 -->
  `client|server|remote|relay|youtube`, device id/name, source,
  uri/path, format, size, bitrate, lossless, availability
  (`available|offline|permission-needed|missing|unknown`), preferred
  flag, content hash, last-seen. `locationsForTrack` derives the
  primary copy plus stored extra copies, deduped; exactly one
  preferred copy survives normalisation.
- **Playback resolver**: `resolvePlaybackLocation(locations, context)` <!-- req:music-residency-0005 -->
  scores copies for this device — same-device client copy first,
  then server original, remote stream, owner-device relay, YouTube
  embed — honouring availability (offline device, permission-needed,
  missing and unreachable-server copies are skipped with a stated
  reason), preferred-copy override, lossless preference and a
  bitrate cap (server transcode beats an over-cap original). Returns
  the winner plus every candidate with its score/reason, so the UI
  can explain the choice instead of silently picking.
- **Residency badges + storage filters**: per-track badge summary <!-- req:music-residency-0006 -->
  (this device / server / remote / relay / YouTube, copy count,
  playable-here state) and a filter predicate
  (`all|this-device|server|remote|multi-copy|unavailable`) used by
  the panel Residency view and the summary procedure. Album badge =
  union of its tracks' kinds.
- **Client scan manifest diff**: `diffClientManifest(previous, <!-- req:music-residency-0007 -->
  current)` over `{relPath, sizeBytes, mtimeMs, hash?}` entries —
  added / removed / changed (size, mtime or hash moved) / unchanged,
  diacritics-folded path keys, junk-tolerant. Bytes stay on the
  device; the server sees relative manifest entries only.
- **Unified source abstraction**: `SOURCE_CAPABILITIES` descriptor <!-- req:music-residency-0008 -->
  per kind — `scan`, `openRange`, `watch`, `writeTags`, `deleteCopy`,
  `relay` booleans plus a plain-language note — so client, server
  and remote sources present one capability surface.
- **Quota/usage**: `residencyUsage(tracks, quotaBytes)` — bytes and <!-- req:music-residency-0009 -->
  track counts per kind against the account server quota, percent
  used, over-quota flag. Client storage estimate is read in the
  panel via `navigator.storage.estimate()` where available.
- **Panel**: **Residency** section (sidebar-customisable like every <!-- req:music-residency-0010 -->
  section) — usage bars per kind + client estimate, storage filter
  chips, track list with residency badges, per-track location list
  with availability, preferred-copy toggle, add/remove extra copy
  (remote URL / relay / YouTube / other-device client path), and a
  resolver readout for this device. EN/CS/SK strings.
- Procedures (auto-MCP): `music.residencyCatalogue`, <!-- req:music-residency-0011 -->
  `music.residencySummary`, `music.trackLocations`,
  `music.resolvePlayback`, `music.setPreferredLocation`,
  `music.addTrackLocation`, `music.removeTrackLocation`,
  `music.clientManifestDiff`. Mutations are owner-scoped; the primary
  copy cannot be removed here (library removal owns that).

## Honest limits <!-- req:music-residency-0012 -->

A location kind in the model (relay, YouTube) is a scored candidate <!-- req:music-residency-0013 -->
with stated availability, not a claim that every transport behind it
executes; unavailable copies are skipped with a reason and explain
themselves in the resolver readout.

## Preserved contract detail (former plan: music-residency.md; disposition: preserved) <!-- req:music-residency-0014 -->

Contract detail from the former plan that the rows above do not carry <!-- req:music-residency-0015 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

Contract for the Library residency parity section core. No new <!-- req:music-residency-0016 -->
dependencies, no schema change: a track row stays the recording, and
its copies are a derived + stored locations list. The primary copy is
the row itself (`residency` + `location` + `source`); additional
copies persist in the existing `external_refs` jsonb as

junk-repaired on read. Pure logic in `plugins/music/functions/music-residency.ts` so <!-- req:music-residency-0017 -->
panel, server procedures (auto-MCP) and tests share one
implementation.

  scores copies for this device — same-device client copy first, then <!-- req:music-residency-0018 -->
  server original, remote stream, owner-device relay, YouTube embed —
  honouring availability (offline device, permission-needed, missing
  and unreachable-server copies are skipped with a stated reason),
  preferred-copy override, lossless preference and a bitrate cap
  (server transcode beats an over-cap original). Returns the winner
  plus every candidate with its score/reason, so the UI can explain
  the choice instead of silently picking.

  diacritics-folded path keys, junk-tolerant. This is the contract a <!-- req:music-residency-0019 -->
  File System Access / Tauri scan feeds; bytes stay on the device.

- **Panel**: new **Residency** section (sidebar-customisable like <!-- req:music-residency-0020 -->
  every section) — usage bars per kind + client estimate, storage
  filter chips, track list with residency badges, per-track location
  list with availability, preferred-copy toggle, add/remove extra
  copy (remote URL / relay / YouTube / other-device client path),
  and a resolver readout for this device. EN/CS/SK.

  `music.clientManifestDiff`. Mutations are owner-scoped; the
  primary copy cannot be removed here (library removal owns that).

Out of scope, stated plainly: the File System Access folder picker <!-- req:music-residency-0021 -->
and handle persistence, Tauri native source, resumable chunked
upload, owner-device relay transport, copy/move execution and
tag write-back through a client handle. Their boxes stay open; this
slice lands the model, resolver, badges/filters, manifest contract
and capability surface they build on.

Unit tests over normalisation/dedupe/preferred repair, resolver <!-- req:music-residency-0022 -->
ordering + availability skips + bitrate cap, badges/filters, manifest
diff, usage/quota and capability descriptors; smoke checks procedure
presence; i18n parity EN/CS/SK.
