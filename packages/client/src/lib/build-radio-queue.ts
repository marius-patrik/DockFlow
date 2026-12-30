import type {
  RadioCandidate,
  RadioPick,
  RadioSeedKind,
} from '@dockflow/plugin-music/functions/music-radio-depth';
import { fold } from './music-radio-depth-fold';
import { scoreRadioCandidate } from './score-radio-candidate';

/** Greedy pick with artist spacing (no repeat artist within 3 when avoidable). */
export function buildRadioQueue(
  candidates: RadioCandidate[],
  kind: RadioSeedKind,
  seed: string,
  opts: {
    limit?: number | undefined;
    excludeIds?: number[] | undefined;
    seedTrack?: RadioCandidate | undefined;
  } = {},
): RadioPick[] {
  const limit = Math.min(Math.max(opts.limit ?? 25, 1), 100);
  const exclude = new Set(opts.excludeIds ?? []);
  const scored = candidates
    .filter((c) => !exclude.has(c.id))
    .map((c) => ({ ...c, ...scoreRadioCandidate(c, kind, seed, opts.seedTrack) }))
    .sort((a, b) => b.score - a.score || a.id - b.id);
  const out: RadioPick[] = [];
  const deferred: RadioPick[] = [];
  for (const pick of scored) {
    if (out.length >= limit) break;
    const recent = out.slice(-3).some((p) => fold(p.artist) === fold(pick.artist) && pick.artist);
    if (recent && out.length > 0) deferred.push(pick);
    else out.push(pick);
  }
  for (const pick of deferred) {
    if (out.length >= limit) break;
    out.push(pick);
  }
  return out;
}
