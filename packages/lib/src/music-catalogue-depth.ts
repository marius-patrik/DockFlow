/**
 * Music catalogue depth (slice 35, .agents/requirements/music-catalogue-depth.md):
 * Discogs result parsing, MusicBrainz artist/discography and release
 * tracklist models, wishlist dedupe/matching, catalogue hit actions
 * and provider status. Pure and junk-tolerant so panel, server
 * procedures (auto-MCP) and tests share one implementation.
 */

export function foldCatalogueText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}
function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}
function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}
function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

// ---------------------------------------------------------------- providers

export interface CatalogueProviderStatus {
  id: 'musicbrainz' | 'deezer' | 'itunes' | 'discogs' | 'lrclib';
  state: 'ready' | 'needs-key';
  /** Env var that unlocks it, when needs-key. */
  env: string | null;
  note: string;
}

export function catalogueProviderStatus(env: {
  discogsToken?: string | undefined;
}): CatalogueProviderStatus[] {
  const discogsReady = Boolean(env.discogsToken?.trim());
  return [
    { id: 'musicbrainz', state: 'ready', env: null, note: 'Recordings, artists, releases, ISRC' },
    { id: 'deezer', state: 'ready', env: null, note: 'Tracks, previews, artwork, ISRC' },
    { id: 'itunes', state: 'ready', env: null, note: 'Tracks, previews, artwork, explicitness' },
    {
      id: 'discogs',
      state: discogsReady ? 'ready' : 'needs-key',
      env: discogsReady ? null : 'DISCOGS_TOKEN',
      note: discogsReady
        ? 'Releases/masters with label, catalogue number, have/want'
        : 'Discogs search needs a personal token in .env',
    },
    { id: 'lrclib', state: 'ready', env: null, note: 'Synced and plain lyrics' },
  ];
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

/** Discogs database search results: `title` is "Artist - Release". */
export function parseDiscogsResults(payload: unknown): DiscogsCatalogueHit[] {
  const hits: DiscogsCatalogueHit[] = [];
  for (const raw of asArray(asRecord(payload).results)) {
    const item = asRecord(raw);
    const type = asString(item.type);
    if (type && type !== 'release' && type !== 'master') continue;
    const fullTitle = asString(item.title).trim();
    if (!fullTitle) continue;
    const splitAt = fullTitle.indexOf(' - ');
    const artist = splitAt > 0 ? fullTitle.slice(0, splitAt).trim() : '';
    const album = splitAt > 0 ? fullTitle.slice(splitAt + 3).trim() : fullTitle;
    const community = asRecord(item.community);
    const uri = asString(item.uri);
    hits.push({
      title: album,
      artist,
      album,
      year: asNumber(item.year) ?? (Number.parseInt(asString(item.year), 10) || null),
      label: asArray(item.label).map(asString).filter(Boolean).join(', '),
      catalogueNumber: asString(item.catno),
      format: asArray(item.format).map(asString).filter(Boolean).join(', '),
      artworkUrl: asString(item.cover_image) || asString(item.thumb) || null,
      have: asNumber(community.have),
      want: asNumber(community.want),
      externalRef: {
        provider: 'discogs',
        id: String(item.id ?? ''),
        url: uri ? `https://www.discogs.com${uri.startsWith('/') ? '' : '/'}${uri}` : '',
      },
    });
  }
  return hits;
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

export function parseMusicBrainzArtist(raw: unknown): CatalogueArtist | null {
  const artist = asRecord(raw);
  const id = asString(artist.id);
  const name = asString(artist.name);
  if (!id || !name) return null;
  const lifeSpan = asRecord(artist['life-span']);
  return {
    id,
    name,
    sortName: asString(artist['sort-name']) || name,
    type: asString(artist.type),
    country: asString(artist.country),
    area: asString(asRecord(artist.area).name),
    beginYear: asString(lifeSpan.begin),
    endYear: asString(lifeSpan.end),
    ended: lifeSpan.ended === true,
    disambiguation: asString(artist.disambiguation),
    aliases: [
      ...new Set(
        asArray(artist.aliases)
          .map((alias) => asString(asRecord(alias).name))
          .filter((alias) => alias && alias !== name),
      ),
    ],
    tags: asArray(artist.tags)
      .map((tag) => asString(asRecord(tag).name))
      .filter(Boolean),
    score: asNumber(artist.score),
  };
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

export function discographyGroup(primaryType: string): DiscographyEntry['group'] {
  const folded = primaryType.toLowerCase();
  if (folded === 'album') return 'album';
  if (folded === 'single') return 'single';
  if (folded === 'ep') return 'ep';
  return 'other';
}

export function parseDiscography(payload: unknown): DiscographyEntry[] {
  const entries: DiscographyEntry[] = [];
  for (const raw of asArray(asRecord(payload)['release-groups'])) {
    const group = asRecord(raw);
    const id = asString(group.id);
    const title = asString(group.title);
    if (!id || !title) continue;
    const date = asString(group['first-release-date']);
    const primaryType = asString(group['primary-type']);
    entries.push({
      id,
      title,
      primaryType,
      secondaryTypes: asArray(group['secondary-types']).map(asString).filter(Boolean),
      firstReleaseDate: date,
      year: Number.parseInt(date.slice(0, 4), 10) || null,
      group: discographyGroup(primaryType),
    });
  }
  return entries.sort(
    (a, b) =>
      (b.firstReleaseDate || '').localeCompare(a.firstReleaseDate || '') ||
      a.title.localeCompare(b.title),
  );
}

export function groupDiscography(
  entries: DiscographyEntry[],
): Record<DiscographyEntry['group'], DiscographyEntry[]> {
  const grouped: Record<DiscographyEntry['group'], DiscographyEntry[]> = {
    album: [],
    single: [],
    ep: [],
    other: [],
  };
  for (const entry of entries) grouped[entry.group].push(entry);
  return grouped;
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

function artistCreditText(raw: unknown): string {
  return asArray(raw)
    .map((credit) => {
      const entry = asRecord(credit);
      return `${asString(entry.name) || asString(asRecord(entry.artist).name)}${asString(entry.joinphrase)}`;
    })
    .join('')
    .trim();
}

export function parseMusicBrainzRelease(raw: unknown): CatalogueAlbum | null {
  const release = asRecord(raw);
  const id = asString(release.id);
  const title = asString(release.title);
  if (!id || !title) return null;
  const labelInfo = asRecord(asArray(release['label-info'])[0]);
  const tracks: CatalogueAlbumTrack[] = [];
  asArray(release.media).forEach((mediumRaw, mediumIndex) => {
    const medium = asRecord(mediumRaw);
    for (const trackRaw of asArray(medium.tracks)) {
      const track = asRecord(trackRaw);
      const recording = asRecord(track.recording);
      tracks.push({
        medium: mediumIndex + 1,
        position: asNumber(track.position) ?? tracks.length + 1,
        title: asString(track.title) || asString(recording.title),
        artist: artistCreditText(track['artist-credit'] ?? recording['artist-credit']),
        lengthMs: asNumber(track.length) ?? asNumber(recording.length),
        recordingId: asString(recording.id),
      });
    }
  });
  const lengths = tracks.map((track) => track.lengthMs).filter((v): v is number => v !== null);
  return {
    id,
    title,
    artist: artistCreditText(release['artist-credit']),
    date: asString(release.date),
    country: asString(release.country),
    status: asString(release.status),
    packaging: asString(release.packaging),
    barcode: asString(release.barcode),
    label: asString(asRecord(labelInfo.label).name),
    catalogueNumber: asString(labelInfo['catalog-number']),
    artworkUrl: `https://coverartarchive.org/release/${id}/front-500`,
    tracks,
    totalLengthMs:
      lengths.length === tracks.length && tracks.length > 0
        ? lengths.reduce((sum, v) => sum + v, 0)
        : null,
  };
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

export function wishlistKey(entry: {
  title: string;
  artist: string;
  isrc?: string | null;
}): string {
  if (entry.isrc?.trim()) return `isrc:${entry.isrc.trim().toUpperCase()}`;
  return `${foldCatalogueText(entry.artist.split(/[,&]/)[0] ?? '')}|${foldCatalogueText(entry.title)}`;
}

export function parseWishlist(raw: unknown): WishlistEntry[] {
  const entries: WishlistEntry[] = [];
  const seen = new Set<string>();
  for (const item of asArray(raw)) {
    const record = asRecord(item);
    const title = asString(record.title).trim();
    const artist = asString(record.artist).trim();
    if (!title) continue;
    const isrc = asString(record.isrc) || null;
    const key = wishlistKey({ title, artist, isrc });
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({
      key,
      title,
      artist,
      album: asString(record.album),
      isrc,
      providers: asArray(record.providers).map(asString).filter(Boolean),
      externalRefs: asArray(record.externalRefs)
        .map((ref) => {
          const r = asRecord(ref);
          return { provider: asString(r.provider), id: asString(r.id), url: asString(r.url) };
        })
        .filter((ref) => ref.provider),
      addedAt: asNumber(record.addedAt) ?? 0,
      note: asString(record.note),
    });
  }
  return entries.sort((a, b) => b.addedAt - a.addedAt);
}

export function addToWishlist(
  entries: WishlistEntry[],
  entry: Omit<WishlistEntry, 'key' | 'addedAt'> & { addedAt?: number },
): { entries: WishlistEntry[]; added: boolean } {
  const key = wishlistKey(entry);
  if (entries.some((existing) => existing.key === key)) return { entries, added: false };
  return {
    entries: parseWishlist([{ ...entry, key, addedAt: entry.addedAt ?? Date.now() }, ...entries]),
    added: true,
  };
}

export interface WishlistStatusEntry extends WishlistEntry {
  state: 'owned' | 'wanted';
  ownedTrackId: number | null;
}

export function wishlistStatus(
  entries: WishlistEntry[],
  library: { id: number; title: string; artist: string; isrc?: string | null }[],
): {
  entries: WishlistStatusEntry[];
  owned: number;
  wanted: number;
  newlyAvailable: WishlistStatusEntry[];
} {
  const byIsrc = new Map<string, number>();
  const byFolded = new Map<string, number>();
  for (const track of library) {
    if (track.isrc?.trim()) byIsrc.set(track.isrc.trim().toUpperCase(), track.id);
    byFolded.set(wishlistKey({ title: track.title, artist: track.artist }), track.id);
  }
  const resolved = entries.map((entry) => {
    const ownedTrackId =
      (entry.isrc ? byIsrc.get(entry.isrc.toUpperCase()) : undefined) ??
      byFolded.get(wishlistKey({ title: entry.title, artist: entry.artist })) ??
      null;
    return {
      ...entry,
      state: ownedTrackId !== null ? ('owned' as const) : ('wanted' as const),
      ownedTrackId,
    };
  });
  return {
    entries: resolved,
    owned: resolved.filter((entry) => entry.state === 'owned').length,
    wanted: resolved.filter((entry) => entry.state === 'wanted').length,
    newlyAvailable: resolved.filter((entry) => entry.state === 'owned'),
  };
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

export function catalogueHitActions(hit: {
  title: string;
  artist: string;
  album?: string;
  previewUrl?: string | null;
  providers?: string[];
  owned?: boolean;
  wishlisted?: boolean;
}): CatalogueHitAction[] {
  const providers = hit.providers ?? [];
  const freeProvider = providers.some((p) => ['archive', 'audius', 'jamendo'].includes(p));
  return [
    {
      id: 'preview',
      enabled: Boolean(hit.previewUrl),
      reason: hit.previewUrl ? 'Provider preview available' : 'No preview from providers',
    },
    {
      id: 'freeStream',
      enabled: freeProvider,
      reason: freeProvider ? 'Free provider copy' : 'No free-provider copy matched yet',
    },
    {
      id: 'youtubeMatch',
      enabled: Boolean(hit.artist && hit.title),
      reason: 'Scored YouTube candidates',
    },
    { id: 'importLocal', enabled: true, reason: 'Pick a local file for this recording' },
    { id: 'acquireLink', enabled: true, reason: 'Paste a magnet/YouTube/HTTP link' },
    {
      id: 'addToPlaylist',
      enabled: Boolean(hit.owned),
      reason: hit.owned ? 'Owned copy can join playlists' : 'Acquire or import first',
    },
    {
      id: 'addToWishlist',
      enabled: !hit.owned && !hit.wishlisted,
      reason: hit.owned
        ? 'Already owned'
        : hit.wishlisted
          ? 'Already on wishlist'
          : 'Track until a source appears',
    },
    { id: 'artistPage', enabled: Boolean(hit.artist), reason: 'Discography, aliases, credits' },
    { id: 'albumPage', enabled: Boolean(hit.album), reason: 'Tracklist, label, ISRC, credits' },
    { id: 'lyrics', enabled: Boolean(hit.artist && hit.title), reason: 'LRCLIB synced/plain' },
  ];
}
