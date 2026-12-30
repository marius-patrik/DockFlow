import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { ResumeEntry, ResumeMap } from './music-playback-engine';

export function parseResumeMap(raw: string | null): ResumeMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, Partial<ResumeEntry>>;
    const out: ResumeMap = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (
        typeof value?.positionSec === 'number' &&
        typeof value?.durationSec === 'number' &&
        value.durationSec > 0
      ) {
        out[key] = {
          positionSec: value.positionSec,
          durationSec: value.durationSec,
          updatedAtMs: typeof value.updatedAtMs === 'number' ? value.updatedAtMs : 0,
        };
      }
    }
    return out;
  } catch (error) {
    ignoreCaughtError('parse resume map', error, 'unparseable JSON is the invalid-input outcome');
    return {};
  }
}
