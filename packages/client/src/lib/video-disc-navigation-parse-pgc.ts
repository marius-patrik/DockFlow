import { parseDvdBcdTime } from './parse-dvd-bcd-time';
import type { DvdCell, DvdPgc } from './video-disc-navigation';
import { u16be } from './video-disc-navigation-u16be';
import { u32be } from './video-disc-navigation-u32be';

export function parsePgc(bytes: Uint8Array, start: number, pgcNumber: number): DvdPgc | null {
  if (start + 0xec > bytes.length) return null;
  const programCount = bytes[start + 2] ?? 0;
  const cellCount = bytes[start + 3] ?? 0;
  const programMapOffset = u16be(bytes, start + 0xe6);
  const cellOffset = u16be(bytes, start + 0xe8);
  const programMap: number[] = [];
  if (programMapOffset > 0) {
    for (let i = 0; i < programCount; i++) {
      const cell = bytes[start + programMapOffset + i];
      if (cell === undefined) break;
      programMap.push(cell);
    }
  }
  const cells: DvdCell[] = [];
  if (cellOffset > 0) {
    for (let i = 0; i < cellCount; i++) {
      const entry = start + cellOffset + i * 24;
      if (entry + 24 > bytes.length) break;
      const category = bytes[entry] ?? 0;
      cells.push({
        index: i + 1,
        blockMode: category >> 6,
        blockType: (category >> 4) & 0x3,
        interleaved: (category & 0x04) !== 0,
        seamlessAngleChange: (category & 0x01) !== 0,
        stillTimeSec: bytes[entry + 2] ?? 0,
        durationSec: parseDvdBcdTime(bytes, entry + 4) ?? 0,
        firstSector: u32be(bytes, entry + 8),
        lastSector: u32be(bytes, entry + 20),
      });
    }
  }
  return {
    pgcNumber,
    programCount,
    programMap,
    playbackTimeSec: parseDvdBcdTime(bytes, start + 4) ?? 0,
    cells,
  };
}
