import type { DvdTitleEntry, DvdVmg } from './video-disc-navigation';
import { ascii } from './video-disc-navigation-ascii';
import { u16be } from './video-disc-navigation-u16be';
import { u32be } from './video-disc-navigation-u32be';

export function parseDvdVmgIfo(bytes: Uint8Array): DvdVmg | null {
  if (bytes.length < 2048 || ascii(bytes, 0, 12) !== 'DVDVIDEO-VMG') return null;
  const regionMask = bytes[0x23] ?? 0;
  const allowedRegions = [1, 2, 3, 4, 5, 6, 7, 8].filter(
    (region) => (regionMask & (1 << (region - 1))) === 0,
  );
  const titles: DvdTitleEntry[] = [];
  const ttSector = u32be(bytes, 0xc4);
  const ttStart = ttSector * 2048;
  if (ttSector > 0 && ttStart + 8 <= bytes.length) {
    const count = Math.min(u16be(bytes, ttStart), 99);
    for (let i = 0; i < count; i++) {
      const entry = ttStart + 8 + i * 12;
      if (entry + 12 > bytes.length) break;
      titles.push({
        titleNumber: i + 1,
        titleType: bytes[entry] ?? 0,
        angleCount: Math.max(1, bytes[entry + 1] ?? 1),
        chapterCount: u16be(bytes, entry + 2),
        parentalMask: u16be(bytes, entry + 4),
        vtsNumber: bytes[entry + 6] ?? 0,
        vtsTitleNumber: bytes[entry + 7] ?? 0,
      });
    }
  }
  return {
    regionMask,
    allowedRegions,
    titleSetCount: u16be(bytes, 0x3e),
    titles,
  };
}
