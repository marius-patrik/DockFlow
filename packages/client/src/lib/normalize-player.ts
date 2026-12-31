import { stripCredentials } from './strip-credentials';
import { MAX_QUEUE, type SessionPlayer } from './video-session';
import { num } from './video-session-num';
import { str } from './video-session-str';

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
