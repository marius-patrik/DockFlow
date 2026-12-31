# Music catalogue depth — Discogs, artist/album pages, wishlist (slice 35) <!-- req:music-catalogue-depth-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:music-catalogue-depth-0002 -->
parity state and open clauses live in the owning checklist
[music.md](music.md) §Catalogue search & acquisition (measured
10/21 checked, 11 open at conversion) and §Artist/album enrichment
(measured 8/10 checked, 2 open). No new dependencies, no schema
change. Pure logic lives in
`packages/client/src/lib/music-catalogue-depth.ts` so panel, server
procedures (auto-MCP) and tests share one implementation; network
fetchers stay server-side behind the existing privacy-gated remote
fetch ([music-privacy.md](music-privacy.md)).

## Contract <!-- req:music-catalogue-depth-0003 -->

- **Discogs provider**: `parseDiscogsResults` maps Discogs database <!-- req:music-catalogue-depth-0004 -->
  search results (release/master) into catalogue tracks (artist
  split from `Artist - Title`, year, label, catno, cover, community
  have/want). Discogs search needs a personal token, so it joins
  `searchCatalogue` only when `DISCOGS_TOKEN` is set in `.env`;
  `catalogueProviders` reports every provider honestly (ready /
  needs-key with the env name), never faked.
- **Artist catalogue page**: MusicBrainz artist search + detail — <!-- req:music-catalogue-depth-0005 -->
  name, sort name, type, country/area, life-span, aliases, tags,
  disambiguation — plus discography from release-groups grouped
  album / single / EP / other, newest first, with first-release
  dates and secondary types. Works with nothing owned.
- **Album/track catalogue page**: MusicBrainz release detail — <!-- req:music-catalogue-depth-0006 -->
  title, artist credits, date, country, label + catalogue number,
  barcode, status, packaging, artwork URL, and the full tracklist
  (medium/track position, title, artist credit, length, recording
  id), so a catalogue album is inspectable before acquiring.
- **Wishlist / wanted list**: entries (title/artist/album/isrc/ <!-- req:music-catalogue-depth-0007 -->
  providers/refs, added-at, note) with dedupe by ISRC or folded
  artist+title, persisted client-side like other music prefs;
  `wishlistStatus` matches entries against the owned library (ISRC
  first, then folded artist+title) and reports owned / wanted plus
  the newly-available list — the in-app notify surface when a source
  appears in the library. Server procedure `music.wishlistCheck`
  runs the same match against the account library.
- **Catalogue hit actions**: `catalogueHitActions` resolves, per <!-- req:music-catalogue-depth-0008 -->
  hit, which actions are real: preview stream, free-provider
  stream/download (licence-gated upstream), YouTube match/embed,
  import local, acquire via link, add to playlist, add to wishlist,
  artist page, album page, lyrics — each with an enabled flag and a
  plain reason when unavailable, so the UI never shows dead actions.
- **Panel**: **Catalogue** section (sidebar-customisable) — provider <!-- req:music-catalogue-depth-0009 -->
  status chips, artist search → artist page with discography, album
  page with tracklist, wishlist list with owned/wanted badges and
  remove, add-to-wishlist from search results. EN/CS/SK strings.
- Procedures (auto-MCP): `music.catalogueProviders`, <!-- req:music-catalogue-depth-0010 -->
  `music.catalogueArtist`, `music.catalogueAlbum`,
  `music.wishlistCheck`, `music.catalogueActions`.

## Honest limits <!-- req:music-catalogue-depth-0011 -->

Discogs without a token does not search: their API requires auth <!-- req:music-catalogue-depth-0012 -->
for search, and the provider reports needs-key instead of faking
results. Genius lyrics body is not fetched (terms); LRCLIB
synced/plain is the lyrics route. The wishlist newly-available list
is the notify surface; there are no push notifications.
