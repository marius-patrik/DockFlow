# Music catalogue depth — Discogs, artist/album pages, wishlist (slice 35)

Contract for the Catalogue search & acquisition parity section depth.
No new dependencies, no schema change. Pure logic in
`plugins/music/functions/music-catalogue-depth.ts` so panel, server procedures
(auto-MCP) and tests share one implementation; network fetchers stay
server-side behind the existing privacy-gated remote fetch.

## Scope

- **Discogs provider**: `parseDiscogsResults` maps Discogs database
  search results (release/master) into catalogue tracks (artist split
  from `Artist - Title`, year, label, catno, cover, community
  have/want). Discogs search needs a personal token, so it joins
  `searchCatalogue` only when `DISCOGS_TOKEN` is set in `.env`;
  `catalogueProviders` reports every provider honestly
  (ready / needs-key with the env name), never faked.
- **Artist catalogue page**: MusicBrainz artist search + detail —
  name, sort name, type, country/area, life-span, aliases, tags,
  disambiguation — plus discography from release-groups grouped
  album / single / EP / other, newest first, with first-release
  dates and secondary types. Works with nothing owned.
- **Album/track catalogue page**: MusicBrainz release detail —
  title, artist credits, date, country, label + catalogue number,
  barcode, status, packaging, artwork URL, and the full tracklist
  (medium/track position, title, artist credit, length, recording
  id) so a catalogue album is inspectable before acquiring.
- **Wishlist / wanted list**: entries (title/artist/album/isrc/
  providers/refs, added-at, note) with dedupe by ISRC or folded
  artist+title, persisted client-side like other music prefs;
  `wishlistStatus` matches entries against the owned library
  (ISRC first, then folded artist+title) and reports
  owned / wanted plus the newly-available list — the notify surface
  when a source appears in the library. Server procedure
  `wishlistCheck` runs the same match against the account library.
- **Catalogue hit actions**: `catalogueHitActions` resolves, per
  hit, which actions are real: preview stream, free-provider
  stream/download (licence-gated upstream), YouTube match/embed,
  import local, acquire via link, add to playlist, add to wishlist,
  artist page, album page, lyrics — each with an enabled flag and a
  plain reason when unavailable, so the UI never shows dead actions.
- **Panel**: new **Catalogue** section (sidebar-customisable) —
  provider status chips, artist search → artist page with
  discography, album page with tracklist, wishlist list with
  owned/wanted badges and remove, add-to-wishlist from search
  results. EN/CS/SK.
- Procedures (auto-MCP): `music.catalogueProviders`,
  `music.catalogueArtist`, `music.catalogueAlbum`,
  `music.wishlistCheck`, `music.catalogueActions`.

Out of scope, stated plainly: Discogs without a token (their API
requires auth for search), Genius lyrics body (terms — LRCLIB
synced/plain is the lyrics route), wishlist push notifications
(the newly-available list is the in-app notify surface), and
acquisition-pipeline boxes (magnet/YouTube/HTTP import already
exist; their parity boxes stay open until the full pipeline audit).

## Verification

Unit tests over Discogs parsing, artist/discography parsing and
grouping, release tracklist parsing, wishlist dedupe/matching,
hit-action resolution and provider status; smoke checks procedure
presence; i18n parity EN/CS/SK; live MusicBrainz artist/album
fetch where the network allows.
