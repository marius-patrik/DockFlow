/** Parity §26 raster codecs sharp cannot write: BMP, TGA and layered PSD.
 * Pure RGBA encode/decode (no node imports) so the server raster export
 * and unit tests share one implementation. Decoders are junk-tolerant
 * about trailing bytes and fail closed with named errors on truncated
 * or unsupported files — never a silent partial image. */

export interface RasterImage {
  width: number;
  height: number;
  /** Row-major RGBA, top row first, width*height*4 bytes. */
  rgba: Uint8Array;
}

export const MAX_PIXELS = 100_000_000;

export const TGA_FOOTER = 'TRUEVISION-XFILE.\0';
