/**
 * Legacy/film format readers (Cineon, DPX, PCX, SGI, IFF ILBM),
 * re-exported as one surface with a by-id dispatcher for the
 * open/import/place routes. All decode server-side; sources that
 * carry more than 8-bit sRGB land as a float master beside the
 * preview cache (see `image-legacy-shared.ts`).
 */
import { decodeCineon } from './image-cineon';
import { decodeDpx } from './image-dpx';
import type { LegacyFormatId, LegacyImage } from './image-legacy-shared';
import { decodeIff, decodePcx, decodeSgi } from './image-pcx-sgi-iff';

export { decodeCineon } from './image-cineon';
export { decodeDpx } from './image-dpx';
export type { LegacyFormatId, LegacyImage } from './image-legacy-shared';
export { decodeIff, decodePcx, decodeSgi } from './image-pcx-sgi-iff';

export const LEGACY_FORMAT_IDS: readonly LegacyFormatId[] = ['cineon', 'dpx', 'pcx', 'sgi', 'iff'];

export function isLegacyFormat(format: string | null | undefined): format is LegacyFormatId {
  return (
    format !== null && format !== undefined && LEGACY_FORMAT_IDS.includes(format as LegacyFormatId)
  );
}

/** Decode a legacy/film format by registry id. */
export function decodeLegacyFormat(format: LegacyFormatId, bytes: Uint8Array): LegacyImage {
  switch (format) {
    case 'cineon':
      return decodeCineon(bytes);
    case 'dpx':
      return decodeDpx(bytes);
    case 'pcx':
      return decodePcx(bytes);
    case 'sgi':
      return decodeSgi(bytes);
    case 'iff':
      return decodeIff(bytes);
  }
}
