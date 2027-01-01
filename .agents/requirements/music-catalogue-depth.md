# Music catalogue depth — Discogs, artist/album pages, wishlist (slice 35) <!-- req:music-catalogue-depth-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:music-catalogue-depth-0002 -->
parity state and open clauses live in the owning checklist
[music.md](music.md) §Catalogue search & acquisition (measured
10/, at conversion) and §Artist/album enrichment
(measured 8/, . No new dependencies, no schema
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

## Preserved contract detail (former plan: music-catalogue-depth.md; disposition: preserved) <!-- req:music-catalogue-depth-0013 -->

Contract detail from the former plan that the rows above do not carry <!-- req:music-catalogue-depth-0014 -->
verbatim, preserved here so deleting the plans directory loses no
contract content. The rows above are the current state; this section
is the preserved detail behind them.

Contract for the Catalogue search & acquisition parity section depth. <!-- req:music-catalogue-depth-0015 -->

`plugins/music/functions/music-catalogue-depth.ts` so panel, server procedures <!-- req:music-catalogue-depth-0016 -->
(auto-MCP) and tests share one implementation; network fetchers stay
server-side behind the existing privacy-gated remote fetch.

  search results (release/master) into catalogue tracks (artist split <!-- req:music-catalogue-depth-0017 -->
  from `Artist - Title`, year, label, catno, cover, community

  `catalogueProviders` reports every provider honestly <!-- req:music-catalogue-depth-0018 -->
  (ready / needs-key with the env name), never faked.

  id) so a catalogue album is inspectable before acquiring. <!-- req:music-catalogue-depth-0019 -->

  `wishlistStatus` matches entries against the owned library <!-- req:music-catalogue-depth-0020 -->
  (ISRC first, then folded artist+title) and reports
  owned / wanted plus the newly-available list — the notify surface
  when a source appears in the library. Server procedure
  `wishlistCheck` runs the same match against the account library.

- **Panel**: new **Catalogue** section (sidebar-customisable) — <!-- req:music-catalogue-depth-0021 -->
  provider status chips, artist search → artist page with
  discography, album page with tracklist, wishlist list with
  owned/wanted badges and remove, add-to-wishlist from search
  results. EN/CS/SK.

Out of scope, stated plainly: Discogs without a token (their API <!-- req:music-catalogue-depth-0022 -->
requires auth for search), Genius lyrics body (terms — LRCLIB
synced/plain is the lyrics route), wishlist push notifications
(the newly-available list is the in-app notify surface), and
acquisition-pipeline boxes (magnet/YouTube/HTTP import already
exist; their parity boxes stay open until the full pipeline audit).

Unit tests over Discogs parsing, artist/discography parsing and <!-- req:music-catalogue-depth-0023 -->
grouping, release tracklist parsing, wishlist dedupe/matching,
hit-action resolution and provider status; smoke checks procedure
presence; i18n parity EN/CS/SK; live MusicBrainz artist/album
fetch where the network allows.
