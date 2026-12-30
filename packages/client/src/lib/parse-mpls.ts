import {
  type MplsMark,
  type MplsPlayItem,
  type MplsPlaylist,
  type MplsSubPath,
  PTS_HZ,
} from './video-disc-navigation';
import { ascii } from './video-disc-navigation-ascii';
import { parsePlayItem } from './video-disc-navigation-parse-play-item';
import { parseSubPath } from './video-disc-navigation-parse-sub-path';
import { u16be } from './video-disc-navigation-u16be';
import { u32be } from './video-disc-navigation-u32be';

/** Parse a Blu-ray .mpls playlist; null when the header/structure is
 * not a playlist. Truncated trailing entries are dropped, not fatal. */
export function parseMpls(bytes: Uint8Array): MplsPlaylist | null {
  if (bytes.length < 0x3a || ascii(bytes, 0, 4) !== 'MPLS') return null;
  const playlistStart = u32be(bytes, 8);
  const markStart = u32be(bytes, 12);
  if (playlistStart + 10 > bytes.length) return null;
  const playbackByte = bytes[0x2d] ?? 1;
  const playItemCount = u16be(bytes, playlistStart + 6);
  const subPathCount = u16be(bytes, playlistStart + 8);
  const playItems: MplsPlayItem[] = [];
  let at = playlistStart + 10;
  for (let i = 0; i < playItemCount; i++) {
    const item = parsePlayItem(bytes, at, i);
    if (!item) break;
    playItems.push(item);
    at += 2 + u16be(bytes, at);
  }
  const subPaths: MplsSubPath[] = [];
  for (let i = 0; i < subPathCount; i++) {
    const sub = parseSubPath(bytes, at);
    if (!sub) break;
    subPaths.push(sub);
    at += 2 + u16be(bytes, at);
  }
  const marks: MplsMark[] = [];
  if (markStart > 0 && markStart + 6 <= bytes.length) {
    const markCount = u16be(bytes, markStart + 4);
    for (let i = 0; i < markCount; i++) {
      const entry = markStart + 6 + i * 14;
      if (entry + 14 > bytes.length) break;
      const typeByte = bytes[entry + 1] ?? 0;
      marks.push({
        type: typeByte === 1 ? 'entry' : typeByte === 2 ? 'link-point' : 'unknown',
        playItemIndex: u16be(bytes, entry + 2),
        timeSec: u32be(bytes, entry + 4) / PTS_HZ,
        durationSec: u32be(bytes, entry + 10) / PTS_HZ,
      });
    }
  }
  return {
    version: ascii(bytes, 4, 4),
    playbackType:
      playbackByte === 1
        ? 'standard'
        : playbackByte === 2
          ? 'random'
          : playbackByte === 3
            ? 'shuffle'
            : 'unknown',
    playItems,
    subPaths,
    marks,
    totalDurationSec: playItems.reduce((sum, item) => sum + item.durationSec, 0),
    angleCount: playItems.reduce((max, item) => Math.max(max, 1 + item.angleClips.length), 1),
  };
}
