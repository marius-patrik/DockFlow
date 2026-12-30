/**
 * Music catalogue depth (slice 35, .agents/notes/plans/music-catalogue-depth.md):
 * Discogs result parsing, MusicBrainz artist/discography and release
 * tracklist models, wishlist dedupe/matching, catalogue hit actions
 * and provider status. Pure and junk-tolerant so panel, server
 * procedures (auto-MCP) and tests share one implementation.
 */
// ---------------------------------------------------------------- providers

export interface CatalogueProviderStatus {
  id: 'musicbrainz' | 'deezer' | 'itunes' | 'discogs' | 'lrclib';
  state: 'ready' | 'needs-key';
  /** Env var that unlocks it, when needs-key. */
  env: string | null;
  note: string;
}
// ------------------------------------------------------------------ Discogs

export interface DiscogsCatalogueHit {
  title: string;
  artist: string;
  album: string;
  year: number | null;
  label: string;
  catalogueNumber: string;
  format: string;
  artworkUrl: string | null;
  have: number | null;
  want: number | null;
  externalRef: { provider: 'discogs'; id: string; url: string };
}
// ------------------------------------------------------------- artist page

export interface CatalogueArtist {
  id: string;
  name: string;
  sortName: string;
  type: string;
  country: string;
  area: string;
  beginYear: string;
  endYear: string;
  ended: boolean;
  disambiguation: string;
  aliases: string[];
  tags: string[];
  score: number | null;
}
export interface DiscographyEntry {
  id: string;
  title: string;
  primaryType: string;
  secondaryTypes: string[];
  firstReleaseDate: string;
  year: number | null;
  group: 'album' | 'single' | 'ep' | 'other';
}
// -------------------------------------------------------------- album page

export interface CatalogueAlbumTrack {
  medium: number;
  position: number;
  title: string;
  artist: string;
  lengthMs: number | null;
  recordingId: string;
}
export interface CatalogueAlbum {
  id: string;
  title: string;
  artist: string;
  date: string;
  country: string;
  status: string;
  packaging: string;
  barcode: string;
  label: string;
  catalogueNumber: string;
  artworkUrl: string;
  tracks: CatalogueAlbumTrack[];
  totalLengthMs: number | null;
}
// ---------------------------------------------------------------- wishlist

export interface WishlistEntry {
  key: string;
  title: string;
  artist: string;
  album: string;
  isrc: string | null;
  providers: string[];
  externalRefs: { provider: string; id: string; url: string }[];
  addedAt: number;
  note: string;
}
export interface WishlistStatusEntry extends WishlistEntry {
  state: 'owned' | 'wanted';
  ownedTrackId: number | null;
}
// ------------------------------------------------------------- hit actions

export type CatalogueHitActionId =
  | 'preview'
  | 'freeStream'
  | 'youtubeMatch'
  | 'importLocal'
  | 'acquireLink'
  | 'addToPlaylist'
  | 'addToWishlist'
  | 'artistPage'
  | 'albumPage'
  | 'lyrics';
export interface CatalogueHitAction {
  id: CatalogueHitActionId;
  enabled: boolean;
  reason: string;
}
