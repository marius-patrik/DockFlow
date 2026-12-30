import type { SubtitleTrackInfo } from './part-01';

export function isSdhTrack(track: Pick<SubtitleTrackInfo, 'title'>): boolean {
  return /\b(sdh|cc|closed captions?|hearing impaired|hi)\b/i.test(track.title ?? '');
}
