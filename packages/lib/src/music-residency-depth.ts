/**
 * Pure library-residency depth logic (slice 44,
 * .agents/plans/music-residency-depth.md): client-device folder source
 * capability, manifest-sync planning, per-device source registry,
 * recovery actions and copy/move + delete-copy plans. Shared by the
 * panel, the server procedures (auto-MCP) and tests.
 */
import {
  type ClientManifestEntry,
  diffClientManifest,
  type LocationAvailability,
  type LocationKind,
  locationsForTrack,
  normalizeManifest,
  type ResidencyTrackLike,
  SOURCE_CAPABILITIES,
  type SourceCapabilities,
} from '@dockflow/lib/music-residency';

export const CLIENT_AUDIO_EXTENSIONS: readonly string[] = [
  'mp3',
  'm4a',
  'aac',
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
  'wv',
  'mpc',
  'tta',
  'dsf',
  'dff',
  'm4b',
];

export function isClientAudioPath(relPath: string): boolean {
  const ext = relPath.toLowerCase().split('.').pop() ?? '';
  return CLIENT_AUDIO_EXTENSIONS.includes(ext);
}

export interface ClientTrackName {
  title: string;
  artist: string;
  album: string;
  trackNo: number | null;
  format: string;
}

/**
 * Metadata from a relative path alone (bytes stay on the device):
 * `Artist/Album/01 - Title.flac`, `Artist - Title.mp3`, bare title.
 */
export function parseClientTrackName(relPath: string): ClientTrackName {
  const segments = relPath.split('/').filter(Boolean);
  const file = segments[segments.length - 1] ?? relPath;
  const format = (file.split('.').pop() ?? '').toLowerCase();
  let stem = file.replace(/\.[^.]+$/, '').trim();
  let trackNo: number | null = null;
  const numbered = stem.match(/^(\d{1,3})[\s._-]+(.+)$/);
  if (numbered) {
    trackNo = Number(numbered[1]);
    stem = (numbered[2] ?? stem).trim();
  }
  let artist = segments.length >= 3 ? (segments[segments.length - 3] ?? '') : '';
  const album = segments.length >= 2 ? (segments[segments.length - 2] ?? '') : '';
  let title = stem;
  const dashed = stem.match(/^(.+?)\s+-\s+(.+)$/);
  if (dashed && !artist) {
    artist = (dashed[1] ?? '').trim();
    title = (dashed[2] ?? stem).trim();
  }
  return { title: title || stem || file, artist, album, trackNo, format };
}

export type ClientSourceMode = 'file-system-access' | 'directory-input' | 'tauri' | 'none';

export interface ClientSourceCapability {
  mode: ClientSourceMode;
  canPickFolder: boolean;
  canPersistHandles: boolean;
  canRescan: boolean;
  canWatch: boolean;
  note: string;
}

/** What this browser/device can do as a client-library source. */
export function clientSourceCapability(env: {
  hasDirectoryPicker?: boolean | undefined;
  hasIndexedDb?: boolean | undefined;
  isTauri?: boolean | undefined;
}): ClientSourceCapability {
  if (env.isTauri)
    return {
      mode: 'tauri',
      canPickFolder: true,
      canPersistHandles: true,
      canRescan: true,
      canWatch: true,
      note: 'Native folder source with filesystem watch.',
    };
  if (env.hasDirectoryPicker)
    return {
      mode: 'file-system-access',
      canPickFolder: true,
      canPersistHandles: env.hasIndexedDb === true,
      canRescan: env.hasIndexedDb === true,
      canWatch: false,
      note: 'Folder handles persist in IndexedDB; permission may need a one-click re-grant.',
    };
  return {
    mode: 'directory-input',
    canPickFolder: true,
    canPersistHandles: false,
    canRescan: false,
    canWatch: false,
    note: 'This browser cannot keep folder handles: import a folder snapshot, or upload the files to the server library instead.',
  };
}

export interface ResidencyDepthPrefs {
  autoRescanOnOpen: boolean;
  markMissingOnRescan: boolean;
  maxFiles: number;
  maxDepth: number;
}

export const RESIDENCY_DEPTH_PREF_DEFAULTS: ResidencyDepthPrefs = {
  autoRescanOnOpen: false,
  markMissingOnRescan: true,
  maxFiles: 5000,
  maxDepth: 12,
};

export function normalizeResidencyDepthPrefs(raw: unknown): ResidencyDepthPrefs {
  const record = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const clamp = (value: unknown, fallback: number, min: number, max: number) => {
    const n = typeof value === 'number' ? Math.round(value) : Number.NaN;
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };
  return {
    autoRescanOnOpen: record.autoRescanOnOpen === true,
    markMissingOnRescan: record.markMissingOnRescan !== false,
    maxFiles: clamp(record.maxFiles, RESIDENCY_DEPTH_PREF_DEFAULTS.maxFiles, 50, 20000),
    maxDepth: clamp(record.maxDepth, RESIDENCY_DEPTH_PREF_DEFAULTS.maxDepth, 1, 32),
  };
}

export type DevicePermission = 'granted' | 'prompt' | 'denied' | 'unknown';

export interface DeviceSource {
  id: string;
  deviceId: string;
  deviceName: string;
  name: string;
  mode: ClientSourceMode;
  permission: DevicePermission;
  trackCount: number;
  missingCount: number;
  lastSeenAt: string | null;
}

export function normalizeDeviceSources(raw: unknown, cap = 32): DeviceSource[] {
  if (!Array.isArray(raw)) return [];
  const out: DeviceSource[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || out.length >= cap) continue;
    const record = entry as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id.slice(0, 128) : '';
    const name = typeof record.name === 'string' ? record.name.slice(0, 200) : '';
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    const modes: ClientSourceMode[] = ['file-system-access', 'directory-input', 'tauri', 'none'];
    const permissions: DevicePermission[] = ['granted', 'prompt', 'denied', 'unknown'];
    out.push({
      id,
      deviceId: typeof record.deviceId === 'string' ? record.deviceId.slice(0, 128) : '',
      deviceName: typeof record.deviceName === 'string' ? record.deviceName.slice(0, 128) : '',
      name,
      mode: modes.includes(record.mode as ClientSourceMode)
        ? (record.mode as ClientSourceMode)
        : 'none',
      permission: permissions.includes(record.permission as DevicePermission)
        ? (record.permission as DevicePermission)
        : 'unknown',
      trackCount:
        typeof record.trackCount === 'number' && record.trackCount > 0
          ? Math.round(record.trackCount)
          : 0,
      missingCount:
        typeof record.missingCount === 'number' && record.missingCount > 0
          ? Math.round(record.missingCount)
          : 0,
      lastSeenAt: typeof record.lastSeenAt === 'string' ? record.lastSeenAt : null,
    });
  }
  return out;
}

export interface ClientSyncPlan {
  register: Array<ClientManifestEntry & ClientTrackName>;
  update: ClientManifestEntry[];
  markMissing: ClientManifestEntry[];
  unchanged: number;
  skippedNonAudio: number;
}

/**
 * What a folder (re)scan changes: register added audio, update
 * changed sizes, mark removed files missing (never delete).
 */
export function planClientManifestSync(
  previousRaw: unknown,
  currentRaw: unknown,
  opts: { markMissing?: boolean | undefined } = {},
): ClientSyncPlan {
  const previous = normalizeManifest(previousRaw).filter((entry) =>
    isClientAudioPath(entry.relPath),
  );
  const currentAll = normalizeManifest(currentRaw);
  const current = currentAll.filter((entry) => isClientAudioPath(entry.relPath));
  const diff = diffClientManifest(previous, current);
  return {
    register: diff.added.map((entry) => ({ ...entry, ...parseClientTrackName(entry.relPath) })),
    update: diff.changed.map((entry) => entry.after),
    markMissing: opts.markMissing === false ? [] : diff.removed,
    unchanged: diff.unchanged,
    skippedNonAudio: currentAll.length - current.length,
  };
}

/** Per-device source registry derived from the library's copies. */
export function deviceRegistryFromTracks(tracks: ResidencyTrackLike[]): DeviceSource[] {
  const byKey = new Map<string, DeviceSource>();
  for (const track of tracks) {
    for (const location of locationsForTrack(track)) {
      if (location.kind !== 'client') continue;
      const sourceName = location.source || location.uri.split('/')[0] || 'folder';
      const key = `${location.deviceId}|${sourceName}`;
      const entry = byKey.get(key) ?? {
        id: key,
        deviceId: location.deviceId,
        deviceName: location.deviceName,
        name: sourceName,
        mode: 'file-system-access' as ClientSourceMode,
        permission: 'unknown' as DevicePermission,
        trackCount: 0,
        missingCount: 0,
        lastSeenAt: null,
      };
      entry.trackCount += 1;
      if (location.availability === 'missing') entry.missingCount += 1;
      if (location.lastSeenAt && (!entry.lastSeenAt || location.lastSeenAt > entry.lastSeenAt))
        entry.lastSeenAt = location.lastSeenAt;
      byKey.set(key, entry);
    }
  }
  return [...byKey.values()].sort(
    (a, b) => a.deviceName.localeCompare(b.deviceName) || a.name.localeCompare(b.name),
  );
}

export type RecoveryAction =
  'regrant-permission' | 'rescan-folder' | 'pick-folder-again' | 'play-other-copy' | 'remove-copy';

/** One-click recovery for an unavailable copy, most direct first. */
export function recoveryActionsFor(input: {
  kind: LocationKind;
  availability: LocationAvailability;
  hasOtherPlayableCopy?: boolean | undefined;
}): RecoveryAction[] {
  const actions: RecoveryAction[] = [];
  if (input.kind === 'client' && input.availability === 'permission-needed')
    actions.push('regrant-permission', 'rescan-folder');
  if (input.kind === 'client' && input.availability === 'missing')
    actions.push('rescan-folder', 'pick-folder-again');
  if (input.availability === 'offline') actions.push('rescan-folder');
  if (input.hasOtherPlayableCopy) actions.push('play-other-copy');
  if (input.availability !== 'available') actions.push('remove-copy');
  return [...new Set(actions)];
}

export interface CopyMovePlan {
  allowed: boolean;
  direction: 'client-to-server' | 'server-to-client' | 'unsupported';
  steps: string[];
  reasons: string[];
  requiresDeviceOnline: boolean;
  verifyHash: boolean;
}

/** Validated copy/move between residencies; execution is transport. */
export function copyMovePlan(input: {
  fromKind: LocationKind;
  toKind: LocationKind;
  sizeBytes?: number | null | undefined;
  serverBytes?: number | null | undefined;
  quotaBytes?: number | null | undefined;
  deviceOnline?: boolean | undefined;
}): CopyMovePlan {
  const direction =
    input.fromKind === 'client' && input.toKind === 'server'
      ? 'client-to-server'
      : input.fromKind === 'server' && input.toKind === 'client'
        ? 'server-to-client'
        : 'unsupported';
  const reasons: string[] = [];
  if (direction === 'unsupported')
    reasons.push(`Copying from ${input.fromKind} to ${input.toKind} is not supported`);
  if (
    direction === 'client-to-server' &&
    input.quotaBytes != null &&
    input.sizeBytes != null &&
    (input.serverBytes ?? 0) + input.sizeBytes > input.quotaBytes
  )
    reasons.push('Server quota would be exceeded');
  if (direction === 'server-to-client' && input.deviceOnline === false)
    reasons.push('Target device is offline; the copy queues until it returns');
  const steps =
    direction === 'client-to-server'
      ? ['hash-source', 'chunked-upload', 'verify-hash', 'register-server-copy']
      : direction === 'server-to-client'
        ? ['queue-for-device', 'download-original', 'verify-hash', 'register-client-copy']
        : [];
  return {
    allowed: reasons.length === 0,
    direction,
    steps,
    reasons,
    requiresDeviceOnline: direction !== 'unsupported',
    verifyHash: direction !== 'unsupported',
  };
}

export interface DeleteCopyPlan {
  allowed: boolean;
  reasons: string[];
  requiresConfirmation: boolean;
}

/** Deleting one copy never silently deletes the recording. */
export function deleteCopyPlan(input: {
  kind: LocationKind;
  copyCount: number;
  confirmed?: boolean | undefined;
}): DeleteCopyPlan {
  const reasons: string[] = [];
  if (input.kind === 'remote' || input.kind === 'youtube' || input.kind === 'relay')
    reasons.push('Remote copies are references; removing one only unlinks it');
  const onlyCopy = input.copyCount <= 1;
  if (onlyCopy && !input.confirmed)
    reasons.push('This is the only copy; deleting it removes the recording from the library');
  return {
    allowed: !(onlyCopy && !input.confirmed),
    reasons,
    requiresConfirmation: onlyCopy,
  };
}

export type QuotaState = 'unlimited' | 'ok' | 'warning' | 'over';

const byteCount = (name: string, value: number): number => {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${name} must be >= 0`);
  return value;
};

const warningThreshold = (value: number | undefined): number => {
  const threshold = value ?? 90;
  if (!Number.isFinite(threshold) || threshold <= 0 || threshold > 100)
    throw new RangeError('warningPercent must be in (0, 100]');
  return threshold;
};

/**
 * Effective server quota: the smallest configured cap wins, so a per-account
 * setting can tighten but never loosen an account or host cap. Absent/null
 * means that layer sets no cap; a present cap must be positive (unlimited
 * is expressed as null, never 0).
 */
export function resolveServerQuotaBytes(input: {
  settingBytes?: number | null | undefined;
  accountQuotaBytes?: number | null | undefined;
  hostCapBytes?: number | null | undefined;
}): { quotaBytes: number | null; limiting: 'setting' | 'account' | 'host' | null } {
  const layers = [
    ['setting', input.settingBytes],
    ['account', input.accountQuotaBytes],
    ['host', input.hostCapBytes],
  ] as const;
  let quotaBytes: number | null = null;
  let limiting: 'setting' | 'account' | 'host' | null = null;
  for (const [name, value] of layers) {
    if (value === null || value === undefined) continue;
    if (!Number.isFinite(value) || value <= 0)
      throw new RangeError(`${name} quota must be > 0 bytes, or null for no cap`);
    if (quotaBytes === null || value < quotaBytes) {
      quotaBytes = value;
      limiting = name;
    }
  }
  return { quotaBytes, limiting };
}

export interface ServerQuotaPlan {
  quotaBytes: number | null;
  usedBytes: number;
  incomingBytes: number;
  projectedBytes: number;
  headroomBytes: number | null;
  percentUsed: number | null;
  state: QuotaState;
  fits: boolean;
  reasons: string[];
}

/** Quota check before a copy/upload lands; over-quota refuses by name. */
export function serverQuotaPlan(input: {
  usedBytes: number;
  incomingBytes?: number | undefined;
  quotaBytes: number | null;
  warningPercent?: number | undefined;
}): ServerQuotaPlan {
  const usedBytes = byteCount('usedBytes', input.usedBytes);
  const incomingBytes = byteCount('incomingBytes', input.incomingBytes ?? 0);
  const projectedBytes = usedBytes + incomingBytes;
  if (input.quotaBytes === null)
    return {
      quotaBytes: null,
      usedBytes,
      incomingBytes,
      projectedBytes,
      headroomBytes: null,
      percentUsed: null,
      state: 'unlimited',
      fits: true,
      reasons: [],
    };
  const quotaBytes = input.quotaBytes;
  if (!Number.isFinite(quotaBytes) || quotaBytes <= 0)
    throw new RangeError('quotaBytes must be > 0, or null for unlimited');
  const percentUsed = Math.round((projectedBytes / quotaBytes) * 1000) / 10;
  const state: QuotaState =
    projectedBytes > quotaBytes
      ? 'over'
      : percentUsed >= warningThreshold(input.warningPercent)
        ? 'warning'
        : 'ok';
  return {
    quotaBytes,
    usedBytes,
    incomingBytes,
    projectedBytes,
    headroomBytes: quotaBytes - projectedBytes,
    percentUsed,
    state,
    fits: state !== 'over',
    reasons:
      state === 'over'
        ? [`Server quota exceeded by ${projectedBytes - quotaBytes} bytes`]
        : state === 'warning'
          ? [`Server quota ${percentUsed}% used after this copy`]
          : [],
  };
}

export interface ClientStorageEstimate {
  usageBytes: number | null;
  quotaBytes: number | null;
  freeBytes: number | null;
  percentUsed: number | null;
  state: 'ok' | 'warning' | 'full' | 'unknown';
  persistent: boolean | null;
}

/**
 * Normalise a `navigator.storage.estimate()` result for display. Missing or
 * unusable figures read as `unknown`, never as zero/free space.
 */
export function clientStorageEstimate(
  input:
    | {
        usage?: number | null | undefined;
        quota?: number | null | undefined;
        persisted?: boolean | null | undefined;
      }
    | null
    | undefined,
  warningPercent?: number | undefined,
): ClientStorageEstimate {
  const persistent = input?.persisted ?? null;
  const usage = input?.usage;
  const quota = input?.quota;
  if (
    usage === null ||
    usage === undefined ||
    quota === null ||
    quota === undefined ||
    !Number.isFinite(usage) ||
    !Number.isFinite(quota) ||
    usage < 0 ||
    quota <= 0
  )
    return {
      usageBytes: null,
      quotaBytes: null,
      freeBytes: null,
      percentUsed: null,
      state: 'unknown',
      persistent,
    };
  const percentUsed = Math.round((usage / quota) * 1000) / 10;
  return {
    usageBytes: usage,
    quotaBytes: quota,
    freeBytes: Math.max(0, quota - usage),
    percentUsed,
    state:
      usage >= quota ? 'full' : percentUsed >= warningThreshold(warningPercent) ? 'warning' : 'ok',
    persistent,
  };
}

/**
 * Executable adapter steps per source kind, derived from the one capability
 * surface so panel, server and tests cannot disagree about what a source
 * can do. Kinds without byte access name their blocker instead of faking it.
 */
export function sourceAdapterPlan(kind: LocationKind): {
  kind: LocationKind;
  capabilities: SourceCapabilities;
  executable: boolean;
  steps: string[];
  blockers: string[];
} {
  const capabilities = SOURCE_CAPABILITIES.find((entry) => entry.kind === kind);
  if (!capabilities) throw new RangeError(`Unknown source kind ${kind}`);
  const steps: string[] = [];
  if (capabilities.scan) steps.push('scan-catalogue');
  if (capabilities.watch) steps.push('watch-changes');
  if (capabilities.openRange) steps.push('open-range');
  if (capabilities.writeTags) steps.push('write-tags');
  if (capabilities.deleteCopy) steps.push('delete-copy');
  if (capabilities.relay) steps.push('relay-with-consent-and-caps');
  const blockers: string[] = [];
  if (kind === 'youtube') blockers.push('Official embed player only; no byte access');
  if (kind === 'remote') blockers.push('Stream resolved at play time; licence shown per track');
  if (kind === 'relay') blockers.push('Owning device must be online and consent to relay');
  return { kind, capabilities, executable: steps.length > 0, steps, blockers };
}
