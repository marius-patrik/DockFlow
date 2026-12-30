import { RESUME_CAP, type ResumeEntry, type ResumeMap } from './music-playback-engine';

export function recordResume(map: ResumeMap, key: string, entry: ResumeEntry): ResumeMap {
  if (!key || !(entry.durationSec > 0)) return map;
  const next: ResumeMap = { ...map };
  if (entry.positionSec < 5 || entry.positionSec > entry.durationSec - 10) {
    delete next[key];
    return next;
  }
  next[key] = entry;
  const keys = Object.keys(next);
  if (keys.length > RESUME_CAP) {
    keys
      .sort((a, b) => (next[a]?.updatedAtMs ?? 0) - (next[b]?.updatedAtMs ?? 0))
      .slice(0, keys.length - RESUME_CAP)
      .forEach((stale) => {
        delete next[stale];
      });
  }
  return next;
}
