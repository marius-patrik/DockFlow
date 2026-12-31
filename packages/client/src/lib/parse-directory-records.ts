import type { IsoDirEntry } from './video-disc';
import { decodeUcs2 } from './video-disc-decode-ucs2';
import { u32le } from './video-disc-u32le';

/** Parse an ISO9660 directory extent (may span sectors; records never
 * cross a 2048 boundary — zero padding ends each sector). */
export function parseDirectoryRecords(data: Uint8Array, joliet: boolean): IsoDirEntry[] {
  const out: IsoDirEntry[] = [];
  let offset = 0;
  while (offset < data.length) {
    const len = data[offset]!;
    if (len === 0) {
      offset = (Math.floor(offset / 2048) + 1) * 2048;
      continue;
    }
    const rec = data.slice(offset, offset + len);
    if (rec.length < 34) break;
    const nameLen = rec[32]!;
    const rawName = rec.slice(33, 33 + nameLen);
    offset += len;
    if (nameLen === 1 && (rawName[0] === 0 || rawName[0] === 1)) continue; // . and ..
    let name = joliet ? decodeUcs2(rawName) : String.fromCharCode(...rawName);
    if (!joliet) name = name.replace(/;\d+$/, '').replace(/\.$/, '');
    if (!name) continue;
    out.push({
      name,
      extent: u32le(rec, 2),
      size: u32le(rec, 10),
      isDir: (rec[25]! & 2) !== 0,
    });
  }
  return out;
}
