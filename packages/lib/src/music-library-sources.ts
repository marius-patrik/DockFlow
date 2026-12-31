/**
 * Music library sources & ingestion (slice 39,
 * .agents/plans/music-library-sources.md): source catalogue, ingest
 * classification, incremental scan diff, watch-event coalescing,
 * scan progress, chunked-upload planning, remote mirror config
 * validation and shared-library access. Pure; server procedures in
 * `packages/server/src/music-library-sources.ts`.
 */

export const LIBRARY_SOURCE_KINDS = [
  'local-folder',
  'files',
  'upload',
  'subsonic',
  'jellyfin',
  'webdav',
  's3',
  'smb-nfs',
  'explorer',
  'browser-downloads',
] as const;
export type LibrarySourceKind = (typeof LIBRARY_SOURCE_KINDS)[number];

export interface LibrarySourceDescriptor {
  kind: LibrarySourceKind;
  label: string;
  recursive: boolean;
  watch: boolean;
  resumable: boolean;
  mirror: boolean;
  requiredFields: string[];
  status: 'ready' | 'config-validated';
  note: string;
}

export const CATALOGUE: LibrarySourceDescriptor[] = [
  {
    kind: 'local-folder',
    label: 'Local folder (server host)',
    recursive: true,
    watch: true,
    resumable: false,
    mirror: false,
    requiredFields: ['path'],
    status: 'ready',
    note: 'Workspace-relative roots, per-root enable/disable, chunked recursive scan.',
  },
  {
    kind: 'files',
    label: 'Files / drag-and-drop',
    recursive: false,
    watch: false,
    resumable: false,
    mirror: false,
    requiredFields: [],
    status: 'ready',
    note: 'Picked or dropped audio files are classified, then imported.',
  },
  {
    kind: 'upload',
    label: 'Upload from this device',
    recursive: false,
    watch: false,
    resumable: true,
    mirror: false,
    requiredFields: [],
    status: 'config-validated',
    note: 'Chunked plan with resume offsets; single-file upload is live.',
  },
  {
    kind: 'subsonic',
    label: 'Subsonic / Navidrome server',
    recursive: true,
    watch: false,
    resumable: true,
    mirror: true,
    requiredFields: ['url', 'username', 'password'],
    status: 'config-validated',
    note: 'Config + API endpoints validated; live mirror needs your server.',
  },
  {
    kind: 'jellyfin',
    label: 'Jellyfin server',
    recursive: true,
    watch: false,
    resumable: true,
    mirror: true,
    requiredFields: ['url', 'username', 'password'],
    status: 'config-validated',
    note: 'Config + API endpoints validated; live mirror needs your server.',
  },
  {
    kind: 'webdav',
    label: 'WebDAV share',
    recursive: true,
    watch: false,
    resumable: true,
    mirror: true,
    requiredFields: ['url', 'username', 'password'],
    status: 'config-validated',
    note: 'Collection URL validated; live mirror needs your share.',
  },
  {
    kind: 's3',
    label: 'S3-compatible bucket',
    recursive: true,
    watch: false,
    resumable: true,
    mirror: true,
    requiredFields: ['bucket', 'region'],
    status: 'config-validated',
    note: 'Bucket/region/prefix validated; credentials stay in .env.',
  },
  {
    kind: 'smb-nfs',
    label: 'SMB/NFS mounted path',
    recursive: true,
    watch: true,
    resumable: false,
    mirror: false,
    requiredFields: ['path'],
    status: 'ready',
    note: 'Mount on the server host, then add the mounted folder as a root.',
  },
  {
    kind: 'explorer',
    label: 'Explorer panel send-to',
    recursive: true,
    watch: false,
    resumable: false,
    mirror: false,
    requiredFields: [],
    status: 'ready',
    note: 'Open in Music / Add to Music library from Explorer.',
  },
  {
    kind: 'browser-downloads',
    label: 'Browser downloads / clipboard',
    recursive: false,
    watch: false,
    resumable: false,
    mirror: false,
    requiredFields: [],
    status: 'ready',
    note: 'Downloaded or clipboard audio files import like dropped files.',
  },
];

export function librarySourceCatalogue(): LibrarySourceDescriptor[] {
  return CATALOGUE.map((entry) => ({ ...entry, requiredFields: [...entry.requiredFields] }));
}

export interface LibrarySource {
  id: string;
  name: string;
  kind: LibrarySourceKind;
  enabled: boolean;
  location: string;
  recursive: boolean;
  watch: boolean;
  scanIntervalHours: number;
  quotaMb: number | null;
  ownerId: string;
  sharedWith: Array<{ accountId: string; role: ShareRole }>;
  hasCredential: boolean;
}

export type ShareRole = 'viewer' | 'player' | 'editor';

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

/** Junk-tolerant source record; credentials are never retained. */
export function normalizeLibrarySource(value: unknown): LibrarySource | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const kind = LIBRARY_SOURCE_KINDS.includes(raw.kind as LibrarySourceKind)
    ? (raw.kind as LibrarySourceKind)
    : null;
  if (!kind) return null;
  const location = text(raw.location, 1024);
  if (location.includes('\0') || location.split('/').includes('..')) return null;
  const sharedWith = Array.isArray(raw.sharedWith)
    ? raw.sharedWith
        .filter((entry): entry is Record<string, unknown> => !!entry && typeof entry === 'object')
        .map((entry) => ({
          accountId: text(entry.accountId, 200),
          role: (['viewer', 'player', 'editor'].includes(entry.role as string)
            ? entry.role
            : 'viewer') as ShareRole,
        }))
        .filter((entry) => entry.accountId)
        .slice(0, 50)
    : [];
  return {
    id: text(raw.id, 200) || `${kind}:${location}`,
    name: text(raw.name, 200) || location || kind,
    kind,
    enabled: raw.enabled !== false,
    location,
    recursive: raw.recursive !== false,
    watch: raw.watch === true,
    scanIntervalHours: clampNumber(raw.scanIntervalHours, 0, 24 * 30, 0),
    quotaMb: raw.quotaMb == null ? null : clampNumber(raw.quotaMb, 1, 10_000_000, 1024),
    ownerId: text(raw.ownerId, 200),
    sharedWith,
    hasCredential: raw.hasCredential === true || typeof raw.password === 'string',
  };
}

export function dedupeLibrarySources(sources: readonly LibrarySource[]): LibrarySource[] {
  const seen = new Set<string>();
  const out: LibrarySource[] = [];
  for (const source of sources) {
    const key = `${source.kind}:${source.location.replace(/\/+$/, '').toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(source);
  }
  return out;
}

// --- Ingest classification ---------------------------------------------------

export const AUDIO_EXT = new Set([
  'mp3',
  'm4a',
  'aac',
  'alac',
  'flac',
  'wav',
  'aiff',
  'aif',
  'ogg',
  'oga',
  'opus',
  'webm',
  'wma',
  'ape',
  'mpc',
  'wv',
  'tta',
  'dsf',
  'dff',
  'm4b',
]);
export const PLAYLIST_EXT = new Set(['m3u', 'm3u8', 'pls', 'xspf', 'cue']);
export const ARTWORK_EXT = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp']);
export const LYRICS_EXT = new Set(['lrc', 'txt']);
export const EXECUTABLE_EXT = new Set([
  'exe',
  'bat',
  'cmd',
  'sh',
  'com',
  'scr',
  'msi',
  'dll',
  'jar',
]);

export type IngestBucket = 'audio' | 'playlist' | 'artwork' | 'lyrics' | 'ignored';

export interface ClassifiedIngestFile {
  name: string;
  bucket: IngestBucket;
  reason: string;
}

export function classifyIngestFiles(names: readonly string[]): {
  files: ClassifiedIngestFile[];
  counts: Record<IngestBucket, number>;
} {
  const counts: Record<IngestBucket, number> = {
    audio: 0,
    playlist: 0,
    artwork: 0,
    lyrics: 0,
    ignored: 0,
  };
  const files = names.slice(0, 5000).map((rawName) => {
    const name = String(rawName).split(/[\\/]/).pop() ?? '';
    const parts = name.toLowerCase().split('.');
    const ext = parts.length > 1 ? (parts[parts.length - 1] ?? '') : '';
    const inner = parts.length > 2 ? (parts[parts.length - 2] ?? '') : '';
    let bucket: IngestBucket = 'ignored';
    let reason = 'not an audio, playlist, artwork or lyrics file';
    if (!name || name.startsWith('.')) {
      reason = 'hidden file';
    } else if (EXECUTABLE_EXT.has(ext) || (AUDIO_EXT.has(inner) && EXECUTABLE_EXT.has(ext))) {
      reason = 'executable files are never imported';
    } else if (AUDIO_EXT.has(ext)) {
      bucket = 'audio';
      reason = 'audio track';
    } else if (PLAYLIST_EXT.has(ext)) {
      bucket = 'playlist';
      reason = 'playlist / cue sheet';
    } else if (ARTWORK_EXT.has(ext)) {
      bucket = 'artwork';
      reason = 'folder artwork candidate';
    } else if (LYRICS_EXT.has(ext)) {
      bucket = 'lyrics';
      reason = 'sidecar lyrics candidate';
    }
    counts[bucket] += 1;
    return { name, bucket, reason };
  });
  return { files, counts };
}

// --- Incremental scan --------------------------------------------------------

export interface ManifestEntry {
  path: string;
  sizeBytes: number;
  modifiedMs: number;
  hash?: string | undefined;
}

function normalizeManifest(entries: readonly ManifestEntry[]): Map<string, ManifestEntry> {
  const map = new Map<string, ManifestEntry>();
  for (const entry of entries.slice(0, 200_000)) {
    const path = String(entry?.path ?? '')
      .replace(/\\/g, '/')
      .replace(/^\.\//, '');
    if (!path || path.split('/').includes('..')) continue;
    map.set(path, {
      path,
      sizeBytes: clampNumber(entry.sizeBytes, 0, Number.MAX_SAFE_INTEGER, 0),
      modifiedMs: clampNumber(entry.modifiedMs, 0, Number.MAX_SAFE_INTEGER, 0),
      ...(entry.hash ? { hash: String(entry.hash).slice(0, 128) } : {}),
    });
  }
  return map;
}

export function planIncrementalScan(
  previous: readonly ManifestEntry[],
  current: readonly ManifestEntry[],
  mode: 'incremental' | 'full' = 'incremental',
  cap = 500,
): {
  mode: 'incremental' | 'full';
  added: string[];
  changed: string[];
  removed: string[];
  unchanged: number;
  work: string[];
  workTotal: number;
  truncated: boolean;
} {
  const before = normalizeManifest(previous);
  const after = normalizeManifest(current);
  const added: string[] = [];
  const changed: string[] = [];
  const removed: string[] = [];
  let unchanged = 0;
  for (const [path, entry] of after) {
    const old = before.get(path);
    if (!old) added.push(path);
    else if (
      old.sizeBytes !== entry.sizeBytes ||
      old.modifiedMs !== entry.modifiedMs ||
      (old.hash && entry.hash && old.hash !== entry.hash)
    ) {
      changed.push(path);
    } else unchanged += 1;
  }
  for (const path of before.keys()) if (!after.has(path)) removed.push(path);
  added.sort();
  changed.sort();
  removed.sort();
  const allWork = mode === 'full' ? [...after.keys()].sort() : [...added, ...changed].sort();
  const limit = Math.max(1, Math.min(10_000, Math.floor(cap) || 500));
  return {
    mode,
    added,
    changed,
    removed,
    unchanged,
    work: allWork.slice(0, limit),
    workTotal: allWork.length,
    truncated: allWork.length > limit,
  };
}

// --- Watch coalescing --------------------------------------------------------

export interface WatchEvent {
  path: string;
  type: 'add' | 'change' | 'remove' | 'rename';
  toPath?: string | undefined;
  atMs: number;
}

export function coalesceWatchEvents(
  events: readonly WatchEvent[],
  debounceMs = 1500,
  nowMs = Date.now(),
): { actions: WatchEvent[]; flushAtMs: number | null; ready: boolean; dropped: number } {
  const byPath = new Map<string, WatchEvent>();
  let dropped = 0;
  let lastAt = 0;
  for (const raw of events.slice(0, 50_000)) {
    const path = String(raw?.path ?? '').replace(/\\/g, '/');
    if (!path || !['add', 'change', 'remove', 'rename'].includes(raw.type)) {
      dropped += 1;
      continue;
    }
    const event: WatchEvent = {
      path,
      type: raw.type,
      atMs: clampNumber(raw.atMs, 0, Number.MAX_SAFE_INTEGER, nowMs),
      ...(raw.toPath ? { toPath: String(raw.toPath).replace(/\\/g, '/') } : {}),
    };
    lastAt = Math.max(lastAt, event.atMs);
    const prior = byPath.get(path);
    if (prior?.type === 'add' && event.type === 'remove') {
      byPath.delete(path);
      dropped += 2;
      continue;
    }
    if (prior && event.type === 'change' && prior.type === 'add') {
      byPath.set(path, { ...prior, atMs: event.atMs });
      dropped += 1;
      continue;
    }
    if (prior) dropped += 1;
    byPath.set(path, event);
  }
  const actions = [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path));
  const flushAtMs = actions.length ? lastAt + Math.max(0, debounceMs) : null;
  return { actions, flushAtMs, ready: flushAtMs != null && nowMs >= flushAtMs, dropped };
}

// --- Scan progress -----------------------------------------------------------

export function scanProgress(input: {
  done: number;
  total: number;
  startedAtMs: number;
  nowMs?: number | undefined;
  errors?: number | undefined;
}): {
  percent: number;
  ratePerSec: number | null;
  etaSec: number | null;
  remaining: number;
  errors: number;
  complete: boolean;
} {
  const total = Math.max(0, Math.floor(input.total) || 0);
  const done = Math.max(0, Math.min(total || Number.MAX_SAFE_INTEGER, Math.floor(input.done) || 0));
  const nowMs = input.nowMs ?? Date.now();
  const elapsedSec = Math.max(0, (nowMs - input.startedAtMs) / 1000);
  const ratePerSec = done > 0 && elapsedSec > 0 ? done / elapsedSec : null;
  const remaining = Math.max(0, total - done);
  return {
    percent: total > 0 ? Math.round((done / total) * 1000) / 10 : 100,
    ratePerSec: ratePerSec == null ? null : Math.round(ratePerSec * 100) / 100,
    etaSec:
      ratePerSec && remaining > 0 ? Math.ceil(remaining / ratePerSec) : remaining === 0 ? 0 : null,
    remaining,
    errors: Math.max(0, Math.floor(input.errors ?? 0) || 0),
    complete: total === 0 || done >= total,
  };
}

// --- Chunked upload ----------------------------------------------------------

export function planChunkedUpload(input: {
  sizeBytes: number;
  chunkBytes?: number | undefined;
  received?: Array<{ start: number; end: number }> | undefined;
}): {
  sizeBytes: number;
  chunkBytes: number;
  chunkCount: number;
  missing: Array<{ index: number; start: number; end: number }>;
  receivedBytes: number;
  resumeOffset: number;
  complete: boolean;
} {
  const sizeBytes = Math.max(0, Math.floor(input.sizeBytes) || 0);
  const chunkBytes = Math.max(
    64 * 1024,
    Math.min(64 * 1024 * 1024, Math.floor(input.chunkBytes ?? 4 * 1024 * 1024) || 4 * 1024 * 1024),
  );
  const chunkCount = sizeBytes === 0 ? 0 : Math.ceil(sizeBytes / chunkBytes);
  const ranges = (input.received ?? [])
    .map((range) => ({
      start: Math.max(0, Math.min(sizeBytes, Math.floor(range?.start) || 0)),
      end: Math.max(0, Math.min(sizeBytes, Math.floor(range?.end) || 0)),
    }))
    .filter((range) => range.end > range.start)
    .sort((a, b) => a.start - b.start);
  const merged: Array<{ start: number; end: number }> = [];
  for (const range of ranges) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end) last.end = Math.max(last.end, range.end);
    else merged.push({ ...range });
  }
  const receivedBytes = merged.reduce((sum, range) => sum + (range.end - range.start), 0);
  const covered = (start: number, end: number) =>
    merged.some((range) => range.start <= start && range.end >= end);
  const missing: Array<{ index: number; start: number; end: number }> = [];
  for (let index = 0; index < chunkCount; index += 1) {
    const start = index * chunkBytes;
    const end = Math.min(sizeBytes, start + chunkBytes);
    if (!covered(start, end)) missing.push({ index, start, end });
  }
  let resumeOffset = sizeBytes;
  let cursor = 0;
  for (const range of merged) {
    if (range.start > cursor) {
      resumeOffset = cursor;
      break;
    }
    cursor = Math.max(cursor, range.end);
    resumeOffset = cursor;
  }
  if (merged.length === 0) resumeOffset = 0;
  return {
    sizeBytes,
    chunkBytes,
    chunkCount,
    missing,
    receivedBytes,
    resumeOffset,
    complete: sizeBytes > 0 && missing.length === 0,
  };
}

// --- Remote mirror config ----------------------------------------------------

export interface RemoteSourceConfig {
  url?: string | undefined;
  username?: string | undefined;
  password?: string | undefined;
  bucket?: string | undefined;
  region?: string | undefined;
  prefix?: string | undefined;
  path?: string | undefined;
}

export function validateRemoteSource(
  kind: LibrarySourceKind,
  config: RemoteSourceConfig,
): {
  ok: boolean;
  kind: LibrarySourceKind;
  errors: string[];
  endpoints: string[];
  summary: string;
} {
  const errors: string[] = [];
  const endpoints: string[] = [];
  const urlText = text(config.url, 1024);
  let url: URL | null = null;
  if (['subsonic', 'jellyfin', 'webdav'].includes(kind)) {
    try {
      url = new URL(urlText);
      if (!['http:', 'https:'].includes(url.protocol)) errors.push('URL must be http or https.');
      if (url.username || url.password)
        errors.push('Put credentials in the username/password fields, not the URL.');
    } catch {
      errors.push('Enter a valid server URL.');
    }
    if (!text(config.username, 200)) errors.push('Username is required.');
    if (!config.password)
      errors.push('Password is required (stored only in .env / vault, never echoed).');
  }
  if (url && errors.length === 0) {
    const base = url.toString().replace(/\/+$/, '');
    if (kind === 'subsonic') {
      endpoints.push(
        `${base}/rest/ping.view`,
        `${base}/rest/getAlbumList2.view`,
        `${base}/rest/stream.view`,
      );
    } else if (kind === 'jellyfin') {
      endpoints.push(`${base}/System/Info`, `${base}/Users/AuthenticateByName`, `${base}/Items`);
    } else if (kind === 'webdav') {
      endpoints.push(`${base}/ (PROPFIND Depth: 1)`);
    }
  }
  if (kind === 's3') {
    const bucket = text(config.bucket, 255).toLowerCase();
    const region = text(config.region, 64);
    if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket))
      errors.push('Enter a valid S3 bucket name.');
    if (!/^[a-z]{2}(-[a-z]+)+-\d$/.test(region)) errors.push('Enter a region like eu-central-1.');
    if (errors.length === 0) {
      endpoints.push(
        `https://${bucket}.s3.${region}.amazonaws.com/${text(config.prefix, 512).replace(/^\/+/, '')}`,
      );
    }
  }
  if (kind === 'smb-nfs') {
    const path = text(config.path, 1024);
    if (!path) errors.push('Enter the mounted path on the server host.');
    else if (path.split('/').includes('..'))
      errors.push('Mounted path must not contain .. segments.');
    else endpoints.push(`mounted folder root: ${path}`);
  }
  if (kind === 'local-folder') {
    const path = text(config.path, 1024);
    if (!path || path.startsWith('/') || path.split('/').includes('..')) {
      errors.push('Enter a workspace-relative folder path.');
    } else endpoints.push(`library root: ${path}`);
  }
  const ok = errors.length === 0;
  return {
    ok,
    kind,
    errors,
    endpoints,
    summary: ok
      ? `${kind} source configuration is valid; live mirror sync uses these endpoints with your credentials.`
      : `${kind} source configuration needs attention.`,
  };
}

// --- Sharing / isolation -----------------------------------------------------

export function libraryShareAccess(input: {
  ownerId: string;
  viewerId: string;
  role?: ShareRole | null | undefined;
}): {
  isOwner: boolean;
  canRead: boolean;
  canPlay: boolean;
  canEdit: boolean;
  canShare: boolean;
  reason: string;
} {
  const isOwner = !!input.ownerId && input.ownerId === input.viewerId;
  if (isOwner) {
    return {
      isOwner,
      canRead: true,
      canPlay: true,
      canEdit: true,
      canShare: true,
      reason: 'owner',
    };
  }
  if (!input.role) {
    return {
      isOwner,
      canRead: false,
      canPlay: false,
      canEdit: false,
      canShare: false,
      reason: 'per-account isolation: not shared with this account',
    };
  }
  return {
    isOwner,
    canRead: true,
    canPlay: input.role === 'player' || input.role === 'editor',
    canEdit: input.role === 'editor',
    canShare: false,
    reason: `shared as ${input.role}`,
  };
}

export function visibleLibrarySources(
  sources: readonly LibrarySource[],
  viewerId: string,
): Array<LibrarySource & { access: ReturnType<typeof libraryShareAccess> }> {
  return sources
    .map((source) => {
      const share = source.sharedWith.find((entry) => entry.accountId === viewerId);
      const access = libraryShareAccess({
        ownerId: source.ownerId,
        viewerId,
        role: share?.role ?? null,
      });
      return { ...source, access };
    })
    .filter((source) => source.access.canRead);
}
