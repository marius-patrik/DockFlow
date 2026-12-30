/**
 * Video slice 34 (parity §37): multi-window session & state engine.
 * Pure decisions only — session snapshots, per-file state keyed by a
 * credential-free source hash, crash recovery, audio-focus/ducking
 * policy, sleep timer, wake status and state export/import.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { isSensitiveQueryKey } from './video-privacy';

export interface SessionPlayer {
  id: string;
  source: string;
  positionSec: number;
  durationSec: number;
  rate: number;
  volume: number;
  audioTrack: number;
  subtitleTrack: number;
  queue: string[];
  queueIndex: number;
  playing: boolean;
}

export interface SessionSnapshot {
  version: 1;
  savedAt: number;
  players: SessionPlayer[];
}

export interface FileState {
  positionSec: number;
  rate: number;
  volume: number;
  audioTrack: number;
  subtitleTrack: number;
  audioDelayMs: number;
  subtitleDelayMs: number;
  brightness: number;
  contrast: number;
  bookmarks: number[];
  updatedAt: number;
}

const MAX_PLAYERS = 16;
const MAX_QUEUE = 500;
const MAX_FILE_STATES = 1000;
const MAX_BOOKMARKS = 200;

function num(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
}

function str(value: unknown, max = 4096): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

/**
 * Drop sensitive parameters (and `;key=value` segments embedded in a
 * value) from a parameter list, preserving order, duplicates and every
 * non-sensitive entry. Returns true when anything was removed.
 */
function dropSensitiveParams(params: URLSearchParams): boolean {
  let dropped = false;
  const kept: Array<[string, string]> = [];
  for (const [key, value] of params.entries()) {
    if (isSensitiveQueryKey(key)) {
      dropped = true;
      continue;
    }
    if (value.includes(';')) {
      const [first, ...segments] = value.split(';');
      const safe = segments.filter((segment) => {
        const eq = segment.indexOf('=');
        const segmentKey = eq > 0 ? segment.slice(0, eq) : '';
        if (segmentKey && isSensitiveQueryKey(segmentKey)) {
          dropped = true;
          return false;
        }
        return true;
      });
      kept.push([key, [first ?? '', ...safe].join(';')]);
    } else {
      kept.push([key, value]);
    }
  }
  if (!dropped) return false;
  for (const key of [...params.keys()]) params.delete(key);
  for (const [key, value] of kept) params.append(key, value);
  return true;
}

function stripCredentialsFallback(source: string): string {
  // Scheme-less/relative source: strip any userinfo and drop
  // sensitive ?/# parameters, keeping the rest byte-identical.
  let rest = source.replace(/^(\/\/)[^/@\s]+@/, '$1');
  let changed = rest !== source;
  const hashAt = rest.indexOf('#');
  const fragment = hashAt >= 0 ? rest.slice(hashAt + 1) : '';
  if (fragment.includes('=')) {
    const params = new URLSearchParams(fragment);
    if (dropSensitiveParams(params)) {
      changed = true;
      const kept = params.toString();
      rest = rest.slice(0, hashAt) + (kept ? `#${kept}` : '');
    }
  }
  const queryAt = rest.indexOf('?');
  if (queryAt >= 0) {
    const end = rest.indexOf('#', queryAt);
    const query = rest.slice(queryAt + 1, end >= 0 ? end : undefined);
    const params = new URLSearchParams(query);
    if (dropSensitiveParams(params)) {
      changed = true;
      const kept = params.toString();
      rest = rest.slice(0, queryAt) + (kept ? `?${kept}` : '') + (end >= 0 ? rest.slice(end) : '');
    }
  }
  return changed ? rest : source;
}

/**
 * Strip credentials from a URL-like source identity: userinfo plus
 * sensitive query/fragment parameters (signed-URL `X-Amz-*`/`X-Goog-*`,
 * `token`, `api_key`, … per video-privacy), so snapshots, exports,
 * state keys and display URLs never carry a secret and a rotating
 * signature does not change the source identity. Credential-free
 * sources are returned byte-identical (no URL normalisation).
 */
export function stripCredentials(source: string): string {
  let url: URL | null = null;
  try {
    url = new URL(source);
  } catch (error) {
    ignoreCaughtError('parse source', error, 'a non-URL source is the local-path outcome');
  }
  if (!url) return stripCredentialsFallback(source);
  let stripped = false;
  if (url.username || url.password) {
    url.username = '';
    url.password = '';
    stripped = true;
  }
  if (dropSensitiveParams(url.searchParams)) stripped = true;
  if (url.hash.includes('=')) {
    const fragment = new URLSearchParams(url.hash.slice(1));
    if (dropSensitiveParams(fragment)) {
      stripped = true;
      const rest = fragment.toString();
      url.hash = rest ? `#${rest}` : '';
    }
  }
  return stripped ? url.toString() : source;
}

/** Stable key for per-file/per-stream state; credentials never included. */
export function stateKeyFor(source: string): string {
  const clean = stripCredentials(source.trim());
  let hash = 0x811c9dc5;
  for (let i = 0; i < clean.length; i++) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `v${hash.toString(16).padStart(8, '0')}`;
}

export function normalizePlayer(raw: unknown, index = 0): SessionPlayer | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const source = stripCredentials(str(r.source));
  if (!source) return null;
  const queue = Array.isArray(r.queue)
    ? r.queue
        .map((q) => stripCredentials(str(q)))
        .filter(Boolean)
        .slice(0, MAX_QUEUE)
    : [];
  const durationSec = num(r.durationSec, 0, 0, 7 * 24 * 3600);
  return {
    id: str(r.id, 80) || `player-${index + 1}`,
    source,
    positionSec: num(r.positionSec, 0, 0, durationSec > 0 ? durationSec : 7 * 24 * 3600),
    durationSec,
    rate: num(r.rate, 1, 0.1, 8),
    volume: num(r.volume, 1, 0, 2),
    audioTrack: Math.trunc(num(r.audioTrack, -1, -1, 64)),
    subtitleTrack: Math.trunc(num(r.subtitleTrack, -1, -1, 128)),
    queue,
    queueIndex: Math.trunc(num(r.queueIndex, 0, 0, Math.max(0, queue.length - 1))),
    playing: r.playing === true,
  };
}

export function normalizeSnapshot(raw: unknown): SessionSnapshot {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const players = Array.isArray(r.players)
    ? r.players
        .map((p, i) => normalizePlayer(p, i))
        .filter((p): p is SessionPlayer => p !== null)
        .slice(0, MAX_PLAYERS)
    : [];
  // Duplicate ids would merge independent sessions; suffix them apart.
  const seen = new Map<string, number>();
  for (const player of players) {
    const count = (seen.get(player.id) ?? 0) + 1;
    seen.set(player.id, count);
    if (count > 1) player.id = `${player.id}-${count}`;
  }
  return { version: 1, savedAt: num(r.savedAt, 0, 0, Number.MAX_SAFE_INTEGER), players };
}

export interface RecoveryPlan {
  players: SessionPlayer[];
  ageSec: number;
  stale: boolean;
  wasPlaying: string[];
}

/** Crash/restart recovery: restore everything, but paused. */
export function recoverSession(raw: unknown, now: number, staleAfterSec = 7 * 24 * 3600) {
  const snapshot = normalizeSnapshot(raw);
  const ageSec = snapshot.savedAt > 0 ? Math.max(0, (now - snapshot.savedAt) / 1000) : 0;
  const wasPlaying = snapshot.players.filter((p) => p.playing).map((p) => p.id);
  const players = snapshot.players.map((p) => ({ ...p, playing: false }));
  const plan: RecoveryPlan = { players, ageSec, stale: ageSec > staleAfterSec, wasPlaying };
  return plan;
}

export function normalizeFileState(raw: unknown): FileState {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const bookmarks = Array.isArray(r.bookmarks)
    ? [...new Set(r.bookmarks.map((b) => num(b, -1, 0, 7 * 24 * 3600)).filter((b) => b >= 0))]
        .sort((a, b) => a - b)
        .slice(0, MAX_BOOKMARKS)
    : [];
  return {
    positionSec: num(r.positionSec, 0, 0, 7 * 24 * 3600),
    rate: num(r.rate, 1, 0.1, 8),
    volume: num(r.volume, 1, 0, 2),
    audioTrack: Math.trunc(num(r.audioTrack, -1, -1, 64)),
    subtitleTrack: Math.trunc(num(r.subtitleTrack, -1, -1, 128)),
    audioDelayMs: num(r.audioDelayMs, 0, -10000, 10000),
    subtitleDelayMs: num(r.subtitleDelayMs, 0, -10000, 10000),
    brightness: num(r.brightness, 0, -1, 1),
    contrast: num(r.contrast, 1, 0, 3),
    bookmarks,
    updatedAt: num(r.updatedAt, 0, 0, Number.MAX_SAFE_INTEGER),
  };
}

/** Insert/update one per-file state, LRU-pruning to the cap. */
export function upsertFileState(
  states: Record<string, unknown>,
  source: string,
  patch: Partial<FileState>,
  now: number,
): Record<string, FileState> {
  const next: Record<string, FileState> = {};
  for (const [key, value] of Object.entries(states ?? {})) next[key] = normalizeFileState(value);
  const key = stateKeyFor(source);
  next[key] = normalizeFileState({ ...next[key], ...patch, updatedAt: now });
  const keys = Object.keys(next).sort(
    (a, b) => (next[b]?.updatedAt ?? 0) - (next[a]?.updatedAt ?? 0),
  );
  const pruned: Record<string, FileState> = {};
  for (const k of keys.slice(0, MAX_FILE_STATES)) pruned[k]! = next[k]!;
  return pruned;
}

export type AudioFocusPolicy = 'pause-others' | 'duck-others' | 'allow-all';

export interface FocusAction {
  playerId: string;
  action: 'pause' | 'duck' | 'keep';
}

/** When a player starts, what happens to the others. */
export function audioFocusActions(
  players: SessionPlayer[],
  startingId: string,
  policy: AudioFocusPolicy,
  exceptionIds: string[] = [],
): FocusAction[] {
  return players
    .filter((p) => p.id !== startingId && p.playing)
    .map((p) => ({
      playerId: p.id,
      action:
        policy === 'allow-all' || exceptionIds.includes(p.id)
          ? ('keep' as const)
          : policy === 'duck-others'
            ? ('duck' as const)
            : ('pause' as const),
    }));
}

/** Ducked volume while agent voice / a notification is active. */
export function duckedVolume(volume: number, duckLevel: number, active: boolean): number {
  const base = num(volume, 1, 0, 2);
  if (!active) return base;
  return Math.round(base * num(duckLevel, 0.25, 0, 1) * 1000) / 1000;
}

export type SleepMode = 'minutes' | 'end-of-item' | 'end-of-chapter';

export interface SleepPlan {
  mode: SleepMode;
  fireInSec: number | null;
  action: 'pause' | 'stop';
  reason: string;
}

export function sleepTimerPlan(input: {
  mode: SleepMode;
  minutes?: number | undefined;
  positionSec?: number | undefined;
  durationSec?: number | undefined;
  rate?: number | undefined;
  chapterEndsSec?: number[] | undefined;
  action?: 'pause' | 'stop' | undefined;
}): SleepPlan {
  const action = input.action === 'stop' ? 'stop' : 'pause';
  const rate = num(input.rate, 1, 0.1, 8);
  const position = num(input.positionSec, 0, 0, 7 * 24 * 3600);
  if (input.mode === 'minutes') {
    const minutes = num(input.minutes, 30, 1, 24 * 60);
    return { mode: input.mode, fireInSec: minutes * 60, action, reason: `in ${minutes} min` };
  }
  if (input.mode === 'end-of-chapter') {
    const ends = (input.chapterEndsSec ?? []).filter((e) => e > position).sort((a, b) => a - b);
    if (ends.length === 0)
      return { mode: input.mode, fireInSec: null, action, reason: 'no later chapter end' };
    return {
      mode: input.mode,
      fireInSec: ((ends[0] ?? 0) - position) / rate,
      action,
      reason: 'at chapter end',
    };
  }
  const duration = num(input.durationSec, 0, 0, 7 * 24 * 3600);
  if (duration <= position)
    return { mode: input.mode, fireInSec: null, action, reason: 'duration unknown or passed' };
  return {
    mode: input.mode,
    fireInSec: (duration - position) / rate,
    action,
    reason: 'at end of item',
  };
}

export type WakeStatus = 'pending' | 'due' | 'missed' | 'none';

export function wakeStatus(scheduledAt: number, now: number, graceSec = 3600): WakeStatus {
  if (!scheduledAt || scheduledAt <= 0) return 'none';
  if (now < scheduledAt) return 'pending';
  return now - scheduledAt <= graceSec * 1000 ? 'due' : 'missed';
}

export interface VideoStateExport {
  version: 1;
  exportedAt: number;
  session: SessionSnapshot;
  fileStates: Record<string, FileState>;
  preferences: Record<string, unknown>;
}

export function exportVideoState(input: {
  session: unknown;
  fileStates?: Record<string, unknown> | undefined;
  preferences?: Record<string, unknown> | undefined;
  now: number;
}): VideoStateExport {
  const fileStates: Record<string, FileState> = {};
  for (const [key, value] of Object.entries(input.fileStates ?? {}).slice(0, MAX_FILE_STATES))
    fileStates[key] = normalizeFileState(value);
  return {
    version: 1,
    exportedAt: input.now,
    session: normalizeSnapshot(input.session),
    fileStates,
    preferences: input.preferences ?? {},
  };
}

export function importVideoState(json: string): {
  ok: boolean;
  state?: VideoStateExport | undefined;
  error?: string | undefined;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (error) {
    ignoreCaughtError('import video state', error, 'unparseable JSON is the invalid-input outcome');
    return { ok: false, error: 'not JSON' };
  }
  if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'not an object' };
  const r = parsed as Record<string, unknown>;
  if (r.version !== 1) return { ok: false, error: `unsupported version ${String(r.version)}` };
  const state = exportVideoState({
    session: r.session,
    fileStates: (r.fileStates ?? {}) as Record<string, unknown>,
    preferences: (r.preferences ?? {}) as Record<string, unknown>,
    now: num(r.exportedAt, 0, 0, Number.MAX_SAFE_INTEGER),
  });
  return { ok: true, state };
}
