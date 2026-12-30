/**
 * Pure tag write-back planning for library residency (PLAN 36,
 * .agents/notes/requirements/music.md "Tag write-back through client
 * handle and to server objects, undoable"): decides, per copy of a
 * recording, whether edited tags can be written into that copy, by
 * which strategy, in which steps, and how the write is undone.
 *
 * Server copies already remux copy-on-write into a new
 * content-addressed object (metadata-depth procedures), so undo there
 * repoints the track at the previous object, which was never mutated.
 * Client-device copies keep their bytes on the owning device: the file
 * is uploaded transiently for the server remux (tag writing is
 * server-side processing), the written bytes come back and are stored
 * through the File System Access handle, and the transient server copy
 * is discarded. Undo on a client copy rewrites the previous tag values
 * through the same path. Remote / relay / YouTube copies expose no
 * writable bytes and refuse by name.
 *
 * This module only plans and summarises; byte transport, the remux and
 * the handle write stay in their surfaces. Shared by the panel, the
 * server procedures (auto-MCP) and tests.
 */

export const TAG_WRITEBACK_FIELDS = [
  'title',
  'artist',
  'album',
  'albumArtist',
  'composer',
  'genre',
  'year',
  'trackNo',
  'discNo',
  'rating',
  'bpm',
  'musicalKey',
  'isrc',
  'lyrics',
] as const;

export type TagWritebackField = (typeof TAG_WRITEBACK_FIELDS)[number];

/** Container tag key each field is written under (ffmpeg -metadata). */
const TAG_KEYS: Record<TagWritebackField, string> = {
  title: 'title',
  artist: 'artist',
  album: 'album',
  albumArtist: 'album_artist',
  composer: 'composer',
  genre: 'genre',
  year: 'date',
  trackNo: 'track',
  discNo: 'disc',
  rating: 'rating',
  bpm: 'bpm',
  musicalKey: 'initialkey',
  isrc: 'isrc',
  lyrics: 'lyrics',
};

const INTEGER_FIELDS: ReadonlySet<TagWritebackField> = new Set([
  'year',
  'trackNo',
  'discNo',
  'rating',
  'bpm',
]);

/** Containers the server remux can stream-copy tags into. */
export const TAG_WRITEBACK_EXTENSIONS: readonly string[] = [
  'mp3',
  'm4a',
  'aac',
  'flac',
  'ogg',
  'oga',
  'opus',
  'wav',
  'aiff',
  'aif',
  'webm',
  'mka',
  'wma',
  'ape',
  'wv',
  'tta',
  'mpc',
  'dsf',
  'dff',
  'mp4',
];

export type TagWritebackCopyKind = 'client' | 'server' | 'remote' | 'relay' | 'youtube';

export type TagWritebackValue = string | number | null | undefined;
export type TagWritebackValues = Partial<Record<string, TagWritebackValue>>;

export interface TagWritebackCopy {
  id: string;
  kind: TagWritebackCopyKind;
  fileName?: string | undefined;
  format?: string | undefined;
  sizeBytes?: number | undefined;
  hash?: string | undefined;
  mtimeMs?: number | undefined;
  /** Snapshot the edit was based on; a mismatch means the file moved on. */
  expectedHash?: string | undefined;
  expectedSizeBytes?: number | undefined;
  expectedMtimeMs?: number | undefined;
  deviceId?: string | undefined;
  availability?: 'available' | 'offline' | 'permission-needed' | 'missing' | 'unknown' | undefined;
  /** File System Access readwrite permission for a client handle. */
  handlePermission?: 'granted' | 'prompt' | 'denied' | undefined;
}

export interface TagWritebackContext {
  thisDeviceId?: string | undefined;
  /** Client-handle writes need the server remux; default reachable. */
  serverReachable?: boolean | undefined;
}

export interface TagWritebackChange {
  field: TagWritebackField;
  tagKey: string;
  from: string;
  to: string;
}

export interface TagWritebackCopyPlan {
  copyId: string;
  kind: TagWritebackCopyKind;
  status: 'write' | 'noop' | 'blocked';
  /** Named refusal when blocked (`read-only-copy`, `stale-file`, …). */
  refusal: string | null;
  /** Blocked only until a device/permission/server returns; safe to queue. */
  queueable: boolean;
  strategy: 'server-object-remux' | 'client-handle-write' | null;
  steps: string[];
  undo: {
    strategy: 'repoint-previous-object' | 'rewrite-previous-tags';
    restoreFields: Partial<Record<TagWritebackField, string>>;
    previousHash: string | null;
    previousSizeBytes: number | null;
  } | null;
  verify: { fields: Partial<Record<TagWritebackField, string>>; probeAudio: true } | null;
}

export interface TagWritebackPlan {
  /** Named refusal for the edit itself (`unknown-field:title2`, …). */
  refusal: string | null;
  changes: TagWritebackChange[];
  copies: TagWritebackCopyPlan[];
  summary: { write: number; noop: number; blocked: number; queueable: number };
  anyWritable: boolean;
  allWritable: boolean;
}

function normalizeValue(value: TagWritebackValue): string {
  if (value === null || value === undefined) return '';
  return String(value).trim();
}

function extensionOf(copy: TagWritebackCopy): string {
  const fromName = copy.fileName?.match(/\.([a-z0-9]+)$/i)?.[1];
  return (fromName ?? copy.format ?? '').trim().toLowerCase().replace(/^\./, '');
}

function diffFields(
  current: TagWritebackValues,
  desired: TagWritebackValues,
): { changes: TagWritebackChange[]; refusal: string | null } {
  const changes: TagWritebackChange[] = [];
  for (const key of Object.keys(desired)) {
    if (!(TAG_WRITEBACK_FIELDS as readonly string[]).includes(key)) {
      return { changes: [], refusal: `unknown-field:${key}` };
    }
    const field = key as TagWritebackField;
    const to = normalizeValue(desired[key]);
    if (INTEGER_FIELDS.has(field) && to !== '' && !/^\d+$/.test(to)) {
      return { changes: [], refusal: `invalid-field-value:${field}` };
    }
    const from = normalizeValue(current[key]);
    if (from !== to) changes.push({ field, tagKey: TAG_KEYS[field], from, to });
  }
  // Canonical field order, whatever order the caller sent.
  changes.sort(
    (a, b) => TAG_WRITEBACK_FIELDS.indexOf(a.field) - TAG_WRITEBACK_FIELDS.indexOf(b.field),
  );
  return { changes, refusal: null };
}

function blocked(copy: TagWritebackCopy, refusal: string, queueable = false): TagWritebackCopyPlan {
  return {
    copyId: copy.id,
    kind: copy.kind,
    status: 'blocked',
    refusal,
    queueable,
    strategy: null,
    steps: [],
    undo: null,
    verify: null,
  };
}

function planCopy(
  copy: TagWritebackCopy,
  changes: TagWritebackChange[],
  context: TagWritebackContext,
): TagWritebackCopyPlan {
  if (changes.length === 0) {
    return {
      copyId: copy.id,
      kind: copy.kind,
      status: 'noop',
      refusal: null,
      queueable: false,
      strategy: null,
      steps: [],
      undo: null,
      verify: null,
    };
  }
  if (copy.availability === 'missing') return blocked(copy, 'copy-missing');
  if (copy.availability === 'offline') return blocked(copy, 'device-offline', true);
  if (copy.kind !== 'client' && copy.kind !== 'server') {
    return blocked(copy, 'read-only-copy');
  }
  if (!TAG_WRITEBACK_EXTENSIONS.includes(extensionOf(copy))) {
    return blocked(copy, 'unsupported-container');
  }
  const stale =
    (copy.expectedHash && copy.hash && copy.expectedHash !== copy.hash) ||
    (copy.expectedSizeBytes !== undefined &&
      copy.sizeBytes !== undefined &&
      copy.expectedSizeBytes !== copy.sizeBytes) ||
    (copy.expectedMtimeMs !== undefined &&
      copy.mtimeMs !== undefined &&
      copy.expectedMtimeMs !== copy.mtimeMs);
  if (stale) return blocked(copy, 'stale-file');

  const restoreFields = Object.fromEntries(
    changes.map((change) => [change.field, change.from]),
  ) as Partial<Record<TagWritebackField, string>>;
  const verifyFields = Object.fromEntries(
    changes.map((change) => [change.field, change.to]),
  ) as Partial<Record<TagWritebackField, string>>;
  const undoBase = {
    restoreFields,
    previousHash: copy.hash ?? null,
    previousSizeBytes: copy.sizeBytes ?? null,
  };

  if (copy.kind === 'server') {
    return {
      copyId: copy.id,
      kind: copy.kind,
      status: 'write',
      refusal: null,
      queueable: false,
      strategy: 'server-object-remux',
      steps: [
        'snapshot-undo',
        'remux-copy-on-write',
        'probe-written-file',
        'verify-tags',
        'repoint-track-location',
      ],
      undo: { strategy: 'repoint-previous-object', ...undoBase },
      verify: { fields: verifyFields, probeAudio: true },
    };
  }

  // Client-device copy: only its owning device holds the handle.
  if (copy.deviceId && context.thisDeviceId && copy.deviceId !== context.thisDeviceId) {
    return blocked(copy, 'device-offline', true);
  }
  if (copy.handlePermission === 'denied' || copy.availability === 'permission-needed') {
    return blocked(copy, 'permission-denied');
  }
  if (context.serverReachable === false) return blocked(copy, 'server-unreachable', true);
  const needsPermission = copy.handlePermission !== 'granted';
  return {
    copyId: copy.id,
    kind: copy.kind,
    status: 'write',
    refusal: null,
    queueable: false,
    strategy: 'client-handle-write',
    steps: [
      ...(needsPermission ? ['request-readwrite-permission'] : []),
      'snapshot-undo',
      'upload-transient-for-remux',
      'remux-copy-on-write',
      'download-written-bytes',
      'write-via-file-handle',
      'probe-written-file',
      'verify-tags',
      'update-manifest',
      'discard-transient',
    ],
    undo: { strategy: 'rewrite-previous-tags', ...undoBase },
    verify: { fields: verifyFields, probeAudio: true },
  };
}

export function planTagWriteback(input: {
  current: TagWritebackValues;
  desired: TagWritebackValues;
  copies: readonly TagWritebackCopy[];
  context?: TagWritebackContext | undefined;
}): TagWritebackPlan {
  const { changes, refusal } = diffFields(input.current, input.desired);
  const copies = refusal
    ? input.copies.map((copy) => blocked(copy, refusal))
    : input.copies.map((copy) => planCopy(copy, changes, input.context ?? {}));
  const summary = {
    write: copies.filter((copy) => copy.status === 'write').length,
    noop: copies.filter((copy) => copy.status === 'noop').length,
    blocked: copies.filter((copy) => copy.status === 'blocked').length,
    queueable: copies.filter((copy) => copy.queueable).length,
  };
  return {
    refusal,
    changes: refusal ? [] : changes,
    copies,
    summary,
    anyWritable: summary.write > 0,
    allWritable: copies.length > 0 && summary.blocked === 0,
  };
}

/**
 * The inverse edit for a plan: desired becomes the pre-write values,
 * current becomes the written values. Feeding it back through
 * planTagWriteback with the same copies plans the undo write.
 */
export function tagWritebackUndoEdit(plan: TagWritebackPlan): {
  current: TagWritebackValues;
  desired: TagWritebackValues;
} {
  return {
    current: Object.fromEntries(plan.changes.map((change) => [change.field, change.to])),
    desired: Object.fromEntries(plan.changes.map((change) => [change.field, change.from])),
  };
}

export interface TagWritebackOutcome {
  state: 'complete' | 'partial' | 'failed' | 'noop';
  written: string[];
  failed: string[];
  skipped: string[];
  /** Copies the plan already blocked; never attempted. */
  blocked: string[];
  /** Result rows naming a copy the plan does not know. */
  unknownCopyIds: string[];
  undoAvailable: boolean;
}

export function summarizeTagWritebackOutcome(
  plan: TagWritebackPlan,
  results: readonly { copyId: string; outcome: 'written' | 'failed' | 'skipped' }[],
): TagWritebackOutcome {
  const planned = new Map(plan.copies.map((copy) => [copy.copyId, copy]));
  const byOutcome = { written: [] as string[], failed: [] as string[], skipped: [] as string[] };
  const unknownCopyIds: string[] = [];
  for (const result of results) {
    if (planned.get(result.copyId)?.status !== 'write') unknownCopyIds.push(result.copyId);
    else byOutcome[result.outcome].push(result.copyId);
  }
  const attempted = plan.copies.filter((copy) => copy.status === 'write').length;
  const state =
    attempted === 0
      ? 'noop'
      : byOutcome.written.length === attempted
        ? 'complete'
        : byOutcome.written.length > 0
          ? 'partial'
          : 'failed';
  return {
    state,
    ...byOutcome,
    blocked: plan.copies.filter((copy) => copy.status === 'blocked').map((copy) => copy.copyId),
    unknownCopyIds,
    undoAvailable: byOutcome.written.length > 0,
  };
}
