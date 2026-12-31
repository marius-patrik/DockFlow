# Music free & legal remote sources (slice 33) <!-- req:music-remote-sources-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:music-remote-sources-0002 -->
parity state and open clauses live in the owning checklist
[music.md](music.md) §Free & legal remote sources (measured 10/14
checked, 4 open at conversion) and §Catalogue search & acquisition
(measured 10/21, 11 open). No new dependencies: direct REST clients
over the shared SSRF-guarded `fetchUpstream`; pure
parsing/ranking/licence logic in
`packages/client/src/lib/music-remote-sources.ts` so panel, server
procedures (auto-MCP) and tests share one implementation.

## Contract <!-- req:music-remote-sources-0003 -->

- **Source plugin registry**: every source is a descriptor (`id`, <!-- req:music-remote-sources-0004 -->
  name, kind `catalogue|link-out`, capabilities
  search/browse/stream/download, licence model, attribution,
  `requiresEnv`). Adding a legal free source = one descriptor + one
  parser + one fetcher; panel/search/download code is
  source-agnostic.
- **Internet Archive** (no key): advancedsearch over audio mediatype <!-- req:music-remote-sources-0005 -->
  (search + browse by collection/popularity), item metadata
  expansion to playable files, stream from
  `archive.org/download/…`, licence from item `licenseurl`.
- **Jamendo** (CC catalogue): search/browse/stream; gated on <!-- req:music-remote-sources-0006 -->
  `JAMENDO_CLIENT_ID` in `.env` — absent key reports an honest
  `needs-key` status, never a fake result. Download only when the
  track's `audiodownload_allowed` flag says so.
- **Audius** (no key): search/trending/stream via the public API; <!-- req:music-remote-sources-0007 -->
  download only when the track is marked downloadable.
- **Link-out sources**: Bandcamp, SoundCloud, Free Music Archive — <!-- req:music-remote-sources-0008 -->
  descriptor + guidance + search link-out (terms do not allow in-app
  streaming); owned-purchase import guidance for Bandcamp.
- **Per-source enable/disable** persisted locally per account device <!-- req:music-remote-sources-0009 -->
  (localStorage pref, junk-tolerant parse), attribution line per
  source and per track.
- **Licence display per remote track**: CC badge + deed link via the <!-- req:music-remote-sources-0010 -->
  `ccLicenceBadge` parser, public-domain detection, honest "licence
  not stated" state.
- **Download where licence permits**: host-gated <!-- req:music-remote-sources-0011 -->
  `music.remoteDownload` re-resolves the track server-side, verifies
  download eligibility from the source's own metadata (never the
  client's claim), then runs the existing acquisition pipeline into
  the server library.
- **Unified search**: one query fans out to enabled catalogue <!-- req:music-remote-sources-0012 -->
  sources, results deduped/ranked with source badges; per-source
  failures surface as status lines, not a failed search. Local
  library matches are shown alongside with a Local badge.
- Panel: **Free sources** section (sidebar-customisable like every <!-- req:music-remote-sources-0013 -->
  section) — source toggles with status/attribution, unified search,
  browse (Archive collections / Audius trending / Jamendo popular),
  play (stream), download-to-library, link-out cards. EN/CS/SK
  strings.

`RemoteTrack`: `{ source, externalId, title, artist, album, <!-- req:music-remote-sources-0014 -->
durationSec, artworkUrl, streamUrl|null, pageUrl, licence,
licenceBadge, downloadable, attribution, needsResolve }`. Archive
search returns item-level tracks with `needsResolve: true`;
`music.remoteResolve` expands an item to file-level tracks.
Procedures (auto-MCP): `music.remoteSources`, `music.remoteSearch`,
`music.remoteBrowse`, `music.remoteResolve`, `music.remoteDownload`
(host-gated). Download eligibility is decided by
`downloadEligibility(track)` from source metadata: explicit
downloadable flag, or a CC/public-domain licence on a direct file.

## Honest limits <!-- req:music-remote-sources-0015 -->

Key-gated sources (Jamendo) report needs-key and return no results <!-- req:music-remote-sources-0016 -->
without the key. Link-out sources do not stream in-app; their terms
are the boundary. Magnatune has no public catalogue API; the plugin
registry is the path in. YouTube embed/auto-match is owned by the
catalogue contract ([music-catalogue-depth.md](music-catalogue-depth.md),
[music-acquisition.md](music-acquisition.md)).
