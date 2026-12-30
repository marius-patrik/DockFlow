import { diffClientManifest } from './diff-client-manifest';
import { isClientAudioPath } from './is-client-audio-path';
import type { ClientSyncPlan } from './music-residency-depth';
import { normalizeManifest } from './normalize-manifest';
import { parseClientTrackName } from './parse-client-track-name';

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
