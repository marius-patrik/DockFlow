import { type MplsSubPath, type MplsSubPlayItem, PTS_HZ } from './video-disc-navigation';
import { ascii } from './video-disc-navigation-ascii';
import { u16be } from './video-disc-navigation-u16be';
import { u32be } from './video-disc-navigation-u32be';

export function parseSubPath(b: Uint8Array, start: number): MplsSubPath | null {
  const length = u16be(b, start);
  if (length < 6 || start + 2 + length > b.length) return null;
  const type = b[start + 3] ?? 0;
  const repeat = (u16be(b, start + 4) & 0x0001) !== 0;
  const count = b[start + 6] ?? 0;
  const items: MplsSubPlayItem[] = [];
  let at = start + 7;
  for (let i = 0; i < count; i++) {
    const itemLength = u16be(b, at);
    if (itemLength < 26 || at + 2 + itemLength > start + 2 + length) break;
    items.push({
      clip: ascii(b, at + 2, 5),
      inSec: u32be(b, at + 14) / PTS_HZ,
      outSec: u32be(b, at + 18) / PTS_HZ,
      syncPlayItemIndex: u16be(b, at + 22),
      syncStartSec: u32be(b, at + 24) / PTS_HZ,
    });
    at += 2 + itemLength;
  }
  return { type, repeat, items };
}
