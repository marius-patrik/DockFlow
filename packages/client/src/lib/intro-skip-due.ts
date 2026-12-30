import type { PlaybackDspPrefs } from './music-playback-engine';

/** Intro-skip/preview: advance once position passes the preview span. */
export function introSkipDue(
  prefs: Pick<PlaybackDspPrefs, 'introSkipSec'>,
  positionSec: number,
): boolean {
  return prefs.introSkipSec > 0 && positionSec >= prefs.introSkipSec;
}
