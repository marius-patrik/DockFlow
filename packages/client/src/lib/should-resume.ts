import type { ResumeEntry } from './music-playback-engine';

/** Resume only long-form content, and only meaningfully into it. */
export function shouldResume(entry: ResumeEntry | undefined, kind: 'track' | 'episode'): boolean {
  if (!entry) return false;
  const longForm = kind === 'episode' || entry.durationSec >= 600;
  return longForm && entry.positionSec >= 15 && entry.positionSec < entry.durationSec - 15;
}
