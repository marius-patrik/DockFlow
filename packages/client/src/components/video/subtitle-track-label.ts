import { isSdhTrack } from '@/lib/video-subtitles';
import type { PanelSubtitleTrack } from './video-subtitles-helpers';

export function subtitleTrackLabel(track: PanelSubtitleTrack): string {
  return `${track.language ?? 'und'} · ${track.title ?? track.codec}${track.isForced ? ' · forced' : ''}${isSdhTrack(track) ? ' · SDH' : ''}${track.bitmap ? ' · bitmap (burn-in)' : ''}`;
}
