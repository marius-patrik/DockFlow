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

/** Client-folder sync state for a primary client row (slice 44). */
export const CLIENT_STATE_REF_PROVIDER = 'dockflow-client-state';

export interface ClientStateRef {
  state: 'present' | 'missing';
  deviceId: string;
  deviceName: string;
  sourceName: string;
  lastSeenAt: string | null;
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

export interface ClientManifestEntry {
  relPath: string;
  sizeBytes: number | null;
  mtimeMs: number | null;
  hash: string;
}

export interface ManifestDiff {
  added: ClientManifestEntry[];
  removed: ClientManifestEntry[];
  changed: Array<{ before: ClientManifestEntry; after: ClientManifestEntry }>;
  unchanged: number;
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
