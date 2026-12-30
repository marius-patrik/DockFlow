/**
 * Music library sources & ingestion (slice 39,
 * .agents/notes/plans/music-library-sources.md): source catalogue, ingest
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
// --- Incremental scan --------------------------------------------------------

export interface ManifestEntry {
  path: string;
  sizeBytes: number;
  modifiedMs: number;
  hash?: string | undefined;
}
// --- Watch coalescing --------------------------------------------------------

export interface WatchEvent {
  path: string;
  type: 'add' | 'change' | 'remove' | 'rename';
  toPath?: string | undefined;
  atMs: number;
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
