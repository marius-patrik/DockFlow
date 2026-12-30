export interface RasterImage {
  width: number;
  height: number;
  /** Row-major RGBA, top row first, width*height*4 bytes. */
  rgba: Uint8Array;
}

export const MAX_PIXELS = 100_000_000;

export const TGA_FOOTER = 'TRUEVISION-XFILE.\0';
