import { formatAudioTrackLabel } from './format-audio-track-label';
import type { AudioTrackFacts, AudioTrackSelection } from './video-audio-codecs';

/**
 * Default/forced track selection rules (§4): an explicit disable wins,
 * then the viewer's language-preference order (first match, default
 * flag breaks ties inside one language), then the container default
 * flag, then the first track. Forced-flagged audio (rare; usually a
 * subtitle concept) never overrides a language preference.
 */
export function selectAudioTrack(
  tracks: AudioTrackFacts[],
  preferences: { languages?: string[] | undefined; disabled?: boolean | undefined } = {},
): AudioTrackSelection {
  const labels = tracks.map(formatAudioTrackLabel);
  if (preferences.disabled) {
    return {
      index: null,
      disabled: true,
      reason: 'Audio disabled: video-only playback (no audio stream mapped).',
      labels,
    };
  }
  if (tracks.length === 0) {
    return { index: null, disabled: false, reason: 'No audio tracks in this source.', labels };
  }
  const languages = (preferences.languages ?? [])
    .map((l) => l.trim().toLowerCase())
    .filter(Boolean);
  for (const language of languages) {
    const matches = tracks.filter((t) => (t.language ?? '').toLowerCase() === language);
    if (matches.length > 0) {
      const chosen = matches.find((t) => t.isDefault) ?? matches[0]!;
      return {
        index: chosen.index,
        disabled: false,
        reason: `Language preference "${language}" matched ${formatAudioTrackLabel(chosen)}.`,
        labels,
      };
    }
  }
  const fallback = tracks.find((t) => t.isDefault) ?? tracks[0]!;
  return {
    index: fallback.index,
    disabled: false,
    reason: fallback.isDefault
      ? `No language preference matched; container default ${formatAudioTrackLabel(fallback)} plays.`
      : `No language preference or default flag; first track ${formatAudioTrackLabel(fallback)} plays.`,
    labels,
  };
}
