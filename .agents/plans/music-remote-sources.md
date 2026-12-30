# Music free & legal remote sources (slice 33)

Contract for the Free & legal remote sources parity section. No new
dependencies: direct REST clients we write (music-app.md §862
recommendation) over the shared SSRF-guarded `fetchUpstream`; pure
parsing/ranking/licence logic in `plugins/music/functions/music-remote-sources.ts` so
panel, server procedures (auto-MCP) and tests share one implementation.

## Scope

- **Source plugin registry**: every source is a descriptor
  (`id`, name, kind `catalogue|link-out`, capabilities
  search/browse/stream/download, licence model, attribution,
  `requiresEnv`). Adding a legal free source = one descriptor + one
  parser + one fetcher; panel/search/download code is source-agnostic.
- **Internet Archive** (no key): advancedsearch over audio mediatype
  (search + browse by collection/popularity), item metadata expansion
  to playable files, stream from `archive.org/download/…`, licence
  from item `licenseurl`.
- **Jamendo** (CC catalogue): search/browse/stream; gated on
  `JAMENDO_CLIENT_ID` in `.env` — absent key reports an honest
  `needs-key` status, never a fake result. Download only when the
  track's `audiodownload_allowed` flag says so.
- **Audius** (no key): search/trending/stream via the public API;
  download only when the track is marked downloadable.
- **Link-out sources**: Bandcamp, SoundCloud, Free Music Archive —
  descriptor + guidance + search link-out (terms do not allow in-app
  streaming); owned-purchase import guidance for Bandcamp.
- **Per-source enable/disable** persisted locally per account device
  (localStorage pref, junk-tolerant parse), attribution line per
  source and per track.
- **Licence display per remote track**: CC badge + deed link via the
  slice-26 `ccLicenceBadge` parser, public-domain detection, honest
  "licence not stated" state. This lights up the slice-26 privacy box.
- **Download where licence permits**: host-gated
  `music.remoteDownload` re-resolves the track server-side, verifies
  download eligibility from the source's own metadata (never the
  client's claim), then runs the existing acquisition pipeline into
  the server library.
- **Unified search**: one query fans out to enabled catalogue
  sources, results deduped/ranked with source badges; per-source
  failures surface as status lines, not a failed search. Local
  library matches are shown alongside with a Local badge.
- Panel: new **Free sources** section (sidebar-customisable like every
  section) — source toggles with status/attribution, unified search,
  browse (Archive collections / Audius trending / Jamendo popular),
  play (stream), download-to-library, link-out cards. EN/CS/SK.

Out of scope, stated plainly: YouTube embed/auto-match (catalogue
section owns it), remote track as playlist stream-reference and
offline cache of remote streams (need the residency/location model),
Magnatune (no public catalogue API; plugin registry is the path in).
Their boxes stay open.

## Contracts

`RemoteTrack`: `{ source, externalId, title, artist, album,
durationSec, artworkUrl, streamUrl|null, pageUrl, licence,
licenceBadge, downloadable, attribution, needsResolve }`.
Archive search returns item-level tracks with `needsResolve: true`;
`music.remoteResolve` expands an item to file-level tracks.
Procedures (auto-MCP): `music.remoteSources`, `music.remoteSearch`,
`music.remoteBrowse`, `music.remoteResolve`, `music.remoteDownload`
(host-gated). Download eligibility is decided by
`downloadEligibility(track)` from source metadata: explicit
downloadable flag, or a CC/public-domain licence on a direct file.
