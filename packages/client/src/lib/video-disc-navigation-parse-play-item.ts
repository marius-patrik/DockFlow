import { type MplsPlayItem, PTS_HZ } from './video-disc-navigation';
import { ascii } from './video-disc-navigation-ascii';
import { u16be } from './video-disc-navigation-u16be';
import { u32be } from './video-disc-navigation-u32be';

export function parsePlayItem(b: Uint8Array, start: number, index: number): MplsPlayItem | null {
  const length = u16be(b, start);
  if (length < 32 || start + 2 + length > b.length) return null;
  const flags = u16be(b, start + 11);
  const multiAngle = (flags & 0x0010) !== 0;
  const angleClips: string[] = [];
  if (multiAngle && length >= 34) {
    const angleCount = b[start + 34] ?? 1;
    for (let i = 1; i < angleCount; i++) {
      const at = start + 36 + (i - 1) * 10;
      if (at + 5 > start + 2 + length) break;
      angleClips.push(ascii(b, at, 5));
    }
  }
  const inSec = u32be(b, start + 14) / PTS_HZ;
  const outSec = u32be(b, start + 18) / PTS_HZ;
  return {
    index,
    clip: ascii(b, start + 2, 5),
    codec: ascii(b, start + 7, 4),
    connectionCondition: flags & 0x000f,
    multiAngle,
    angleClips,
    inSec,
    outSec,
    durationSec: Math.max(0, outSec - inSec),
    stillMode: b[start + 31] ?? 0,
  };
}
