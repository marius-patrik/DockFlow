import { bcd } from './video-disc-navigation-bcd';

/** DVD BCD playback time (4 bytes) → seconds; null on invalid BCD. */
export function parseDvdBcdTime(bytes: Uint8Array, offset: number): number | null {
  const h = bcd(bytes[offset] ?? 0);
  const m = bcd(bytes[offset + 1] ?? 0);
  const s = bcd(bytes[offset + 2] ?? 0);
  const frameByte = bytes[offset + 3] ?? 0;
  const frames = bcd(frameByte & 0x3f);
  if (h === null || m === null || s === null || frames === null) return null;
  const rateBits = frameByte >> 6;
  const fps = rateBits === 1 ? 25 : rateBits === 3 ? 30000 / 1001 : 25;
  return h * 3600 + m * 60 + s + frames / fps;
}
