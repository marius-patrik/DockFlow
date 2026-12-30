import type { IsoVolume } from './video-disc';
import { decodeUcs2 } from './video-disc-decode-ucs2';
import { u16le } from './video-disc-u16le';
import { u32le } from './video-disc-u32le';

/** Parse one 2048-byte volume descriptor sector; null if not ISO9660. */
export function parseVolumeDescriptor(sector: Uint8Array): IsoVolume | null {
  if (sector.length < 2048) return null;
  const id = String.fromCharCode(...sector.slice(1, 6));
  if (id !== 'CD001') return null;
  const type = sector[0]!;
  if (type !== 1 && type !== 2) return null;
  // Joliet supplementary descriptors carry UCS-2 escape sequences %/@ %/C %/E.
  const esc = String.fromCharCode(...sector.slice(88, 91));
  const joliet = type === 2 && esc.startsWith('%/');
  const rawLabel = sector.slice(40, 72);
  const label = (joliet ? decodeUcs2(rawLabel) : String.fromCharCode(...rawLabel))
    .replace(/\0/g, ' ')
    .trim();
  const root = sector.slice(156, 190);
  return {
    label,
    blockSize: u16le(sector, 128) || 2048,
    rootExtent: u32le(root, 2),
    rootSize: u32le(root, 10),
    joliet,
  };
}
