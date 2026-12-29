/** One AcoustID match, flattened for display and auto-tag. */
export interface AcoustIdMatch {
  score: number;
  acoustId: string;
  recordingId: string | null;
  title: string | null;
  artists: string[];
  durationSec: number | null;
  releaseGroupTitles: string[];
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null;
}

/**
 * Parse an AcoustID v2 lookup response (`meta=recordings+releasegroups`)
 * into matches sorted by score. Junk-tolerant: malformed entries drop,
 * a result without recordings still surfaces as a bare AcoustID match.
 * An AcoustID error payload throws with its message.
 */
export function parseAcoustIdResponse(payload: unknown): AcoustIdMatch[] {
  const root = asRecord(payload);
  if (root.status === 'error') {
    const message = asString(asRecord(root.error).message) ?? 'AcoustID lookup failed';
    throw new Error(message);
  }
  const matches: AcoustIdMatch[] = [];
  for (const rawResult of asArray(root.results)) {
    const result = asRecord(rawResult);
    const acoustId = asString(result.id);
    const score = typeof result.score === 'number' ? result.score : 0;
    if (!acoustId) continue;
    const recordings = asArray(result.recordings);
    if (!recordings.length) {
      matches.push({
        score,
        acoustId,
        recordingId: null,
        title: null,
        artists: [],
        durationSec: null,
        releaseGroupTitles: [],
      });
      continue;
    }
    for (const rawRecording of recordings) {
      const recording = asRecord(rawRecording);
      matches.push({
        score,
        acoustId,
        recordingId: asString(recording.id),
        title: asString(recording.title),
        artists: asArray(recording.artists)
          .map((artist) => asString(asRecord(artist).name))
          .filter((name): name is string => name !== null),
        durationSec: typeof recording.duration === 'number' ? recording.duration : null,
        releaseGroupTitles: asArray(recording.releasegroups)
          .map((group) => asString(asRecord(group).title))
          .filter((title): title is string => title !== null),
      });
    }
  }
  return matches.sort((a, b) => b.score - a.score);
}
