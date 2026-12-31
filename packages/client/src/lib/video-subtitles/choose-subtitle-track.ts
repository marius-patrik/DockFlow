import { isSdhTrack } from './is-sdh-track';
import { normalizeLanguage } from './normalize-language';
import type { SubtitlePreferences, SubtitleTrackInfo } from './part-01';

/** Pick the track VLC-style rules would: preferred language first, then
 * forced/SDH preference, then the container default flag. */
export function chooseSubtitleTrack(
  tracks: SubtitleTrackInfo[],
  prefs: SubtitlePreferences,
): SubtitleTrackInfo | null {
  const usable = tracks.filter((t) => !(prefs.skipBitmap && t.bitmap));
  if (usable.length === 0) return null;
  const preferred = prefs.languages.map((l) => normalizeLanguage(l)).filter(Boolean) as string[];
  let best: SubtitleTrackInfo | null = null;
  let bestScore = -Infinity;
  for (const track of usable) {
    let score = 0;
    const language = normalizeLanguage(track.language);
    const at = language ? preferred.indexOf(language) : -1;
    if (at >= 0) score += 100 - at * 10;
    else if (preferred.length > 0) score -= 50;
    if (track.isForced) score += prefs.preferForced ? 30 : -30;
    if (isSdhTrack(track)) score += prefs.preferSdh ? 20 : -10;
    if (track.isDefault) score += 5;
    if (score > bestScore) {
      bestScore = score;
      best = track;
    }
  }
  // With language preferences set, never auto-enable a wrong-language
  // track just because it is the container default.
  if (preferred.length > 0 && best && !preferred.includes(normalizeLanguage(best.language) ?? ''))
    return null;
  return best;
}
