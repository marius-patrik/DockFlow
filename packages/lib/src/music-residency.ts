/**
 * Pure library-residency logic for the Music panel (slice 34,
 * .agents/plans/music-residency.md): the track-locations model (multiple
 * copies per recording), the playback resolver that picks the best
 * available copy for this device, residency badges + storage filters,
 * the client-scan manifest diff, the unified source-capability
 * surface, quota/usage accounting and unified mixed-library rows
 * (one browse/search row per recording across every copy). Shared by the panel, the
 * server procedures (auto-MCP) and tests — one implementation.
 */
import { foldLibraryText } from '@dockflow/lib/music-library';

export type LocationKind = 'client' | 'server' | 'remote' | 'relay' | 'youtube';
export type LocationAvailability =
  'available' | 'offline' | 'permission-needed' | 'missing' | 'unknown';

export const LOCATION_KINDS: readonly LocationKind[] = [
  'client',
  'server',
  'remote',
  'relay',
  'youtube',
];

export interface TrackLocation {
  /** Stable id within the track: `primary` or the stored copy id. */
  id: string;
  kind: LocationKind;
  /** Owning device for client/relay copies; '' when not device-bound. */
  deviceId: string;
  deviceName: string;
  source: string;
  /** Path (client/server) or URL (remote/relay/youtube). */
  uri: string;
  format: string | null;
  sizeBytes: number | null;
  bitrateKbps: number | null;
  lossless: boolean;
  availability: LocationAvailability;
  preferred: boolean;
  hash: string;
  lastSeenAt: string | null;
  primary: boolean;
}

export const LOSSLESS_FORMATS = new Set(['flac', 'alac', 'wav', 'aiff', 'ape', 'wv', 'dsd', 'tta']);

export function isLosslessFormat(format: string | null | undefined): boolean {
  return LOSSLESS_FORMATS.has((format ?? '').toLowerCase().replace(/^\./, ''));
}

function str(value: unknown, max = 2000): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}
function numOrNull(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}
function kindOf(value: unknown): LocationKind {
  return LOCATION_KINDS.includes(value as LocationKind) ? (value as LocationKind) : 'remote';
}
function availabilityOf(value: unknown): LocationAvailability {
  const all: LocationAvailability[] = [
    'available',
    'offline',
    'permission-needed',
    'missing',
    'unknown',
  ];
  return all.includes(value as LocationAvailability) ? (value as LocationAvailability) : 'unknown';
}

/** Junk-tolerant repair of one stored location entry. */
export function normalizeTrackLocation(raw: unknown, fallbackId: string): TrackLocation | null {
  if (!raw || typeof raw !== 'object') return null;
  const entry = raw as Record<string, unknown>;
  const uri = str(entry.uri ?? entry.url ?? entry.path, 4000);
  if (!uri) return null;
  const format = str(entry.format, 32).toLowerCase() || null;
  return {
    id: str(entry.id, 128) || fallbackId,
    kind: kindOf(entry.kind),
    deviceId: str(entry.deviceId, 128),
    deviceName: str(entry.deviceName, 128),
    source: str(entry.source, 128),
    uri,
    format,
    sizeBytes: numOrNull(entry.sizeBytes),
    bitrateKbps: numOrNull(entry.bitrateKbps),
    lossless: entry.lossless === true || isLosslessFormat(format),
    availability: availabilityOf(entry.availability),
    preferred: entry.preferred === true,
    hash: str(entry.hash, 256),
    lastSeenAt: typeof entry.lastSeenAt === 'string' ? entry.lastSeenAt : null,
    primary: entry.primary === true,
  };
}

export interface ResidencyTrackLike {
  id: number;
  title?: string | undefined;
  artist?: string | undefined;
  album?: string | undefined;
  durationMs?: number | null | undefined;
  isrc?: string | null | undefined;
  blobSha?: string | null | undefined;
  residency: string;
  location?: string | null | undefined;
  source?: string | undefined;
  format?: string | null | undefined;
  sizeBytes?: number | null | undefined;
  previewUrl?: string | null | undefined;
  externalRefs?: unknown | undefined;
}

/** Stored extra copies live in external_refs as dockflow-location entries. */
export const LOCATION_REF_PROVIDER = 'dockflow-location';

export function storedLocations(externalRefs: unknown): TrackLocation[] {
  if (!Array.isArray(externalRefs)) return [];
  const out: TrackLocation[] = [];
  for (const ref of externalRefs) {
    if (!ref || typeof ref !== 'object') continue;
    const entry = ref as Record<string, unknown>;
    if (entry.provider !== LOCATION_REF_PROVIDER) continue;
    const location = normalizeTrackLocation(
      { ...(entry.location as Record<string, unknown>), id: entry.id, uri: entry.url },
      `copy-${out.length + 1}`,
    );
    if (location) out.push({ ...location, primary: false });
  }
  return out;
}

/** Serialise extra copies back into external_refs, keeping other refs. */
export function withStoredLocations(
  externalRefs: unknown,
  locations: TrackLocation[],
): Array<Record<string, unknown>> {
  const kept = (Array.isArray(externalRefs) ? externalRefs : []).filter(
    (ref) =>
      !ref ||
      typeof ref !== 'object' ||
      (ref as Record<string, unknown>).provider !== LOCATION_REF_PROVIDER,
  ) as Array<Record<string, unknown>>;
  for (const location of locations.filter((entry) => !entry.primary && entry.id !== 'preview')) {
    const { uri, primary: _primary, ...rest } = location;
    kept.push({ provider: LOCATION_REF_PROVIDER, id: location.id, url: uri, location: rest });
  }
  return kept;
}

/**
 * Every copy of a recording: the row itself as the primary copy, the
 * preview stream as a remote copy when present, plus stored extras.
 * Deduped by kind+uri; exactly one preferred copy survives (the
 * stored preferred extra wins, else the primary).
 */
/** Client-folder sync state for a primary client row (slice 44). */
export const CLIENT_STATE_REF_PROVIDER = 'dockflow-client-state';

export interface ClientStateRef {
  state: 'present' | 'missing';
  deviceId: string;
  deviceName: string;
  sourceName: string;
  lastSeenAt: string | null;
}

export function clientStateRef(externalRefs: unknown): ClientStateRef | null {
  if (!Array.isArray(externalRefs)) return null;
  for (const ref of externalRefs) {
    if (!ref || typeof ref !== 'object') continue;
    const entry = ref as Record<string, unknown>;
    if (entry.provider !== CLIENT_STATE_REF_PROVIDER) continue;
    return {
      state: entry.state === 'missing' ? 'missing' : 'present',
      deviceId: str(entry.deviceId, 128),
      deviceName: str(entry.deviceName, 128),
      sourceName: str(entry.sourceName, 200),
      lastSeenAt: typeof entry.lastSeenAt === 'string' ? entry.lastSeenAt : null,
    };
  }
  return null;
}

export function withClientStateRef(
  externalRefs: unknown,
  state: ClientStateRef,
): Array<Record<string, unknown>> {
  const kept = (Array.isArray(externalRefs) ? externalRefs : []).filter(
    (ref) =>
      !ref ||
      typeof ref !== 'object' ||
      (ref as Record<string, unknown>).provider !== CLIENT_STATE_REF_PROVIDER,
  ) as Array<Record<string, unknown>>;
  kept.push({ provider: CLIENT_STATE_REF_PROVIDER, ...state });
  return kept;
}

export function locationsForTrack(track: ResidencyTrackLike): TrackLocation[] {
  const primaryKind = kindOf(track.residency === 'client' ? 'client' : track.residency);
  const clientState = track.residency === 'client' ? clientStateRef(track.externalRefs) : null;
  const locations: TrackLocation[] = [
    {
      id: 'primary',
      kind: track.residency === 'server' || track.residency === 'client' ? primaryKind : 'remote',
      deviceId: clientState?.deviceId ?? '',
      deviceName: clientState?.deviceName ?? '',
      source: clientState?.sourceName || track.source || '',
      uri: track.location ?? track.previewUrl ?? '',
      format: track.format?.toLowerCase() || null,
      sizeBytes: track.sizeBytes ?? null,
      bitrateKbps: null,
      lossless: isLosslessFormat(track.format),
      availability:
        clientState?.state === 'missing'
          ? 'missing'
          : track.location || track.previewUrl
            ? 'available'
            : 'unknown',
      preferred: false,
      hash: '',
      lastSeenAt: clientState?.lastSeenAt ?? null,
      primary: true,
    },
  ];
  if (track.previewUrl && track.previewUrl !== locations[0]?.uri) {
    locations.push({
      id: 'preview',
      kind: 'remote',
      deviceId: '',
      deviceName: '',
      source: 'preview',
      uri: track.previewUrl,
      format: null,
      sizeBytes: null,
      bitrateKbps: null,
      lossless: false,
      availability: 'available',
      preferred: false,
      hash: '',
      lastSeenAt: null,
      primary: false,
    });
  }
  locations.push(...storedLocations(track.externalRefs));
  const seen = new Set<string>();
  const deduped = locations.filter((location) => {
    const key = `${location.kind}|${location.deviceId}|${location.uri}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const preferred = deduped.find((location) => location.preferred && !location.primary);
  for (const location of deduped) location.preferred = location === (preferred ?? deduped[0]);
  return deduped;
}

export interface ResolveContext {
  deviceId?: string | undefined;
  /** Server reachable from this device right now. */
  serverReachable?: boolean | undefined;
  preferLossless?: boolean | undefined;
  /** Cap in kbps; over-cap copies lose to a transcode-capable server copy. */
  maxBitrateKbps?: number | null | undefined;
}

export interface ResolvedCandidate {
  location: TrackLocation;
  score: number;
  playable: boolean;
  reason: string;
}

export const KIND_BASE: Record<LocationKind, number> = {
  client: 500,
  server: 400,
  remote: 300,
  relay: 200,
  youtube: 100,
};

/**
 * Pick the best copy for this device: same-device client copy, then
 * server original, remote stream, owner-device relay, YouTube embed.
 * Unavailable copies are skipped with a stated reason; the preferred
 * copy wins ties it can actually play.
 */
export function resolvePlaybackLocation(
  locations: TrackLocation[],
  context: ResolveContext = {},
): { winner: TrackLocation | null; candidates: ResolvedCandidate[] } {
  const candidates = locations.map((location): ResolvedCandidate => {
    let score = KIND_BASE[location.kind];
    let playable = true;
    let reason = 'available';
    if (location.availability === 'missing') {
      playable = false;
      reason = 'missing';
    } else if (location.availability === 'permission-needed') {
      playable = false;
      reason = 'permission-needed';
    } else if (location.availability === 'offline') {
      playable = false;
      reason = 'device-offline';
    }
    if (location.kind === 'client') {
      if (context.deviceId && location.deviceId === context.deviceId) {
        score += 200;
        reason = playable ? 'same-device' : reason;
      } else if (location.deviceId && context.deviceId) {
        playable = false;
        reason = 'other-device';
      }
    }
    if (location.kind === 'server' && context.serverReachable === false) {
      playable = false;
      reason = 'server-unreachable';
    }
    if (location.kind === 'relay' && location.availability === 'unknown') {
      score -= 50;
      reason = playable ? 'relay-unconfirmed' : reason;
    }
    if (!location.uri && location.kind !== 'server') {
      playable = false;
      reason = 'no-uri';
    }
    if (location.preferred) score += 120;
    if (context.preferLossless && location.lossless) score += 60;
    if (
      context.maxBitrateKbps &&
      location.bitrateKbps &&
      location.bitrateKbps > context.maxBitrateKbps
    ) {
      // A server copy can transcode down; a fixed remote file cannot.
      score -= location.kind === 'server' ? 10 : 150;
      if (playable) reason = location.kind === 'server' ? 'server-transcode' : 'over-bitrate-cap';
    }
    if (!playable) score -= 1000;
    return { location, score, playable, reason };
  });
  candidates.sort((a, b) => b.score - a.score);
  return {
    winner: candidates.find((candidate) => candidate.playable)?.location ?? null,
    candidates,
  };
}

export type ResidencyFilter =
  'all' | 'this-device' | 'server' | 'remote' | 'multi-copy' | 'unavailable';

export const RESIDENCY_FILTERS: readonly ResidencyFilter[] = [
  'all',
  'this-device',
  'server',
  'remote',
  'multi-copy',
  'unavailable',
];

export interface ResidencyBadges {
  kinds: LocationKind[];
  copyCount: number;
  playableHere: boolean;
  preferredKind: LocationKind | null;
}

export function residencyBadges(
  locations: TrackLocation[],
  context: ResolveContext = {},
): ResidencyBadges {
  const kinds = LOCATION_KINDS.filter((kind) => locations.some((l) => l.kind === kind));
  return {
    kinds,
    copyCount: locations.length,
    playableHere: resolvePlaybackLocation(locations, context).winner !== null,
    preferredKind: locations.find((l) => l.preferred)?.kind ?? null,
  };
}

/** Album badge = union of its tracks' kinds. */
export function albumResidencyKinds(tracks: ResidencyTrackLike[]): LocationKind[] {
  const present = new Set<LocationKind>();
  for (const track of tracks)
    for (const location of locationsForTrack(track)) present.add(location.kind);
  return LOCATION_KINDS.filter((kind) => present.has(kind));
}

export function matchesResidencyFilter(
  locations: TrackLocation[],
  filter: ResidencyFilter,
  context: ResolveContext = {},
): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'this-device':
      return locations.some(
        (l) => l.kind === 'client' && (!context.deviceId || l.deviceId === context.deviceId),
      );
    case 'server':
      return locations.some((l) => l.kind === 'server');
    case 'remote':
      return locations.some((l) => l.kind === 'remote' || l.kind === 'youtube');
    case 'multi-copy':
      return locations.length > 1;
    case 'unavailable':
      return resolvePlaybackLocation(locations, context).winner === null;
  }
}

export interface ClientManifestEntry {
  relPath: string;
  sizeBytes: number | null;
  mtimeMs: number | null;
  hash: string;
}

export function normalizeManifest(raw: unknown): ClientManifestEntry[] {
  if (!Array.isArray(raw)) return [];
  const out: ClientManifestEntry[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const relPath = str(record.relPath ?? record.path, 1000).replace(/\\/g, '/');
    const key = foldLibraryText(relPath);
    if (!relPath || seen.has(key)) continue;
    seen.add(key);
    out.push({
      relPath,
      sizeBytes: numOrNull(record.sizeBytes),
      mtimeMs: numOrNull(record.mtimeMs),
      hash: str(record.hash, 256),
    });
  }
  return out;
}

export interface ManifestDiff {
  added: ClientManifestEntry[];
  removed: ClientManifestEntry[];
  changed: Array<{ before: ClientManifestEntry; after: ClientManifestEntry }>;
  unchanged: number;
}

/** Client-scan contract: what a device folder scan must report. */
export function diffClientManifest(
  previous: ClientManifestEntry[],
  current: ClientManifestEntry[],
): ManifestDiff {
  const before = new Map(previous.map((entry) => [foldLibraryText(entry.relPath), entry]));
  const after = new Map(current.map((entry) => [foldLibraryText(entry.relPath), entry]));
  const diff: ManifestDiff = { added: [], removed: [], changed: [], unchanged: 0 };
  for (const [key, entry] of after) {
    const old = before.get(key);
    if (!old) diff.added.push(entry);
    else if (
      (entry.hash && old.hash && entry.hash !== old.hash) ||
      entry.sizeBytes !== old.sizeBytes ||
      entry.mtimeMs !== old.mtimeMs
    )
      diff.changed.push({ before: old, after: entry });
    else diff.unchanged += 1;
  }
  for (const [key, entry] of before) if (!after.has(key)) diff.removed.push(entry);
  return diff;
}

export interface SourceCapabilities {
  kind: LocationKind;
  scan: boolean;
  openRange: boolean;
  watch: boolean;
  writeTags: boolean;
  deleteCopy: boolean;
  relay: boolean;
  note: string;
}

/** One capability surface for client / server / remote sources. */
export const SOURCE_CAPABILITIES: readonly SourceCapabilities[] = [
  {
    kind: 'client',
    scan: true,
    openRange: true,
    watch: true,
    writeTags: true,
    deleteCopy: true,
    relay: true,
    note: 'Bytes stay on the owning device; the server catalogues the manifest.',
  },
  {
    kind: 'server',
    scan: true,
    openRange: true,
    watch: false,
    writeTags: true,
    deleteCopy: true,
    relay: false,
    note: 'Postgres catalogue + content-addressed objects; range-stream or transcode to every device.',
  },
  {
    kind: 'remote',
    scan: false,
    openRange: true,
    watch: false,
    writeTags: false,
    deleteCopy: false,
    relay: false,
    note: 'Free-provider stream resolved at play time; licence shown per track.',
  },
  {
    kind: 'relay',
    scan: false,
    openRange: true,
    watch: false,
    writeTags: false,
    deleteCopy: false,
    relay: true,
    note: 'Another of your devices streams its copy while online, with consent and caps.',
  },
  {
    kind: 'youtube',
    scan: false,
    openRange: false,
    watch: false,
    writeTags: false,
    deleteCopy: false,
    relay: false,
    note: 'Official embed player only; no byte access.',
  },
];

export interface ResidencyUsage {
  byKind: Record<LocationKind, { tracks: number; copies: number; bytes: number }>;
  serverBytes: number;
  quotaBytes: number | null;
  percentUsed: number | null;
  overQuota: boolean;
  multiCopyTracks: number;
  unavailableTracks: number;
}

export function residencyUsage(
  tracks: ResidencyTrackLike[],
  quotaBytes: number | null,
  context: ResolveContext = {},
): ResidencyUsage {
  const byKind = Object.fromEntries(
    LOCATION_KINDS.map((kind) => [kind, { tracks: 0, copies: 0, bytes: 0 }]),
  ) as ResidencyUsage['byKind'];
  let multiCopyTracks = 0;
  let unavailableTracks = 0;
  for (const track of tracks) {
    const locations = locationsForTrack(track);
    if (locations.length > 1) multiCopyTracks += 1;
    if (resolvePlaybackLocation(locations, context).winner === null) unavailableTracks += 1;
    for (const kind of LOCATION_KINDS)
      if (locations.some((l) => l.kind === kind)) byKind[kind].tracks += 1;
    for (const location of locations) {
      byKind[location.kind].copies += 1;
      byKind[location.kind].bytes += location.sizeBytes ?? 0;
    }
  }
  const serverBytes = byKind.server.bytes;
  return {
    byKind,
    serverBytes,
    quotaBytes,
    percentUsed: quotaBytes ? Math.round((serverBytes / quotaBytes) * 1000) / 10 : null,
    overQuota: quotaBytes !== null && serverBytes > quotaBytes,
    multiCopyTracks,
    unavailableTracks,
  };
}

export interface UnifiedLibraryRow {
  /** Grouping key: `isrc:…`, `blob:…`, `meta:…` or `track:<id>` singleton. */
  key: string;
  /** Every catalogue row folded into this recording, in input order. */
  trackIds: number[];
  /** Row whose copy wins playback here (else the first row). */
  representativeId: number;
  title: string;
  artist: string;
  album: string;
  /** All copies across the folded rows, deduped, exactly one preferred. */
  locations: TrackLocation[];
  badges: ResidencyBadges;
  /** Playback winner for this device, or null when nothing plays here. */
  winner: TrackLocation | null;
}

const foldKeyPart = (value: string | undefined) =>
  foldLibraryText(value ?? '').replace(/\s+/g, ' ');

/**
 * Identity of one recording across catalogue rows: ISRC first, then the
 * content hash of the server bytes, then folded title/artist/album with
 * the duration rounded to the second. Rows with neither identifier nor
 * title+artist stay singletons — never merged on a guess.
 */
export function recordingKey(track: ResidencyTrackLike): string {
  const isrc = (track.isrc ?? '').replace(/[^a-z0-9]/gi, '').toUpperCase();
  if (isrc) return `isrc:${isrc}`;
  if (track.blobSha) return `blob:${track.blobSha}`;
  const title = foldKeyPart(track.title);
  const artist = foldKeyPart(track.artist);
  if (!title || !artist) return `track:${track.id}`;
  const seconds =
    track.durationMs && track.durationMs > 0 ? Math.round(track.durationMs / 1000) : 'nodur';
  return `meta:${title}|${artist}|${foldKeyPart(track.album)}|${seconds}`;
}

/**
 * Mixed library as one row per recording: client, server and remote
 * copies of the same recording (however many catalogue rows they arrived
 * as) browse and search as a single row carrying every location, the
 * residency badges and the copy that would play on this device. An
 * optional query filters folded title/artist/album, every term matching.
 * Row order is first-appearance order of each recording.
 */
export function unifyLibraryRows(
  tracks: ResidencyTrackLike[],
  context: ResolveContext = {},
  query = '',
): UnifiedLibraryRow[] {
  const groups = new Map<string, ResidencyTrackLike[]>();
  for (const track of tracks) {
    const key = recordingKey(track);
    const group = groups.get(key);
    if (group) group.push(track);
    else groups.set(key, [track]);
  }
  const terms = foldLibraryText(query).split(/\s+/).filter(Boolean);
  const rows: UnifiedLibraryRow[] = [];
  for (const [key, group] of groups) {
    const seen = new Set<string>();
    const locations: TrackLocation[] = [];
    for (const track of group)
      for (const location of locationsForTrack(track)) {
        const dedupe = `${location.kind}|${location.deviceId}|${location.uri}`;
        if (!location.uri || seen.has(dedupe)) continue;
        seen.add(dedupe);
        locations.push(location);
      }
    // Each folded row's primary arrives marked preferred; only a stored
    // non-primary preference is a real choice, else the playback winner
    // is the preferred copy (never merely the first row folded in).
    const stored = locations.find((location) => location.preferred && !location.primary);
    for (const location of locations) location.preferred = location === stored;
    const winner = resolvePlaybackLocation(locations, context).winner;
    for (const location of locations)
      location.preferred = location === (stored ?? winner ?? locations[0]);
    const representative =
      group.find((track) =>
        locationsForTrack(track).some(
          (location) =>
            winner !== null &&
            location.kind === winner.kind &&
            location.deviceId === winner.deviceId &&
            location.uri === winner.uri,
        ),
      ) ?? group[0];
    const firstText = (pick: (track: ResidencyTrackLike) => string | undefined) =>
      pick(representative as ResidencyTrackLike) || group.map(pick).find((value) => value) || '';
    const row: UnifiedLibraryRow = {
      key,
      trackIds: group.map((track) => track.id),
      representativeId: (representative as ResidencyTrackLike).id,
      title: firstText((track) => track.title),
      artist: firstText((track) => track.artist),
      album: firstText((track) => track.album),
      locations,
      badges: residencyBadges(locations, context),
      winner,
    };
    if (
      terms.length === 0 ||
      terms.every((term) =>
        foldLibraryText(`${row.title} ${row.artist} ${row.album}`).includes(term),
      )
    )
      rows.push(row);
  }
  return rows;
}
