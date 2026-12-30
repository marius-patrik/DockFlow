import { mplsPlaybackPlan } from './mpls-playback-plan';
import type { MplsPlaylist } from './video-disc-navigation';

/** Chapter marks resolved onto the playlist timeline. A mark's
 * timestamp is on its PlayItem's clip timeline, so the chapter start
 * is the item's cumulative start plus (mark − item in-time). */
export function mplsChapters(
  playlist: MplsPlaylist,
): Array<{ index: number; startSec: number; label: string }> {
  const plan = mplsPlaybackPlan(playlist, 1);
  return playlist.marks
    .filter((mark) => mark.type === 'entry')
    .map((mark, i) => {
      const item = playlist.playItems[mark.playItemIndex];
      const segment = plan[mark.playItemIndex];
      const startSec =
        item && segment
          ? Math.max(0, segment.startSec + (mark.timeSec - item.inSec))
          : mark.timeSec;
      return { index: i + 1, startSec, label: `Chapter ${i + 1}` };
    })
    .sort((a, b) => a.startSec - b.startSec)
    .map((chapter, i) => ({ ...chapter, index: i + 1, label: `Chapter ${i + 1}` }));
}
