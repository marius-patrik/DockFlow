import { type FileState, MAX_BOOKMARKS } from './video-session';
import { num } from './video-session-num';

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
