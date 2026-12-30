/**
 * Shared result shape for the legacy/film format decoders
 * (`image-cineon-dpx.ts`, `image-pcx-sgi-iff.ts`): every decoder
 * returns straight-alpha pixels as an 8-bit sRGB preview plus, when
 * the source carries more than an 8-bit sRGB image can hold
 * (>8-bit samples, printing-density/log codes, linear or HDR
 * transfer, non-sRGB primaries), a linear sRGB float master that
 * lands on the layer beside the preview cache exactly like the
 * EXR/HDR and 16-bit paths. `masterBitDepth` is 16 for integer
 * sources up to 16 bits and 32 for float/HDR-transfer sources.
 */
import { previewRgba } from './image-depth';

export type LegacyFormatId = 'cineon' | 'dpx' | 'pcx' | 'sgi' | 'iff';

export interface LegacyImage {
  format: LegacyFormatId;
  width: number;
  height: number;
  /** Straight-alpha RGBA, sRGB-encoded, clamped to 8 bits. */
  data: Uint8Array;
  /** Linear sRGB straight-alpha RGBA when a master is carried. */
  linear?: Float32Array | undefined;
  masterBitDepth?: 16 | 32 | undefined;
  /** Source bits per sample (per channel/plane as the format counts). */
  bitDepth: number;
  /** Human-readable decode note: what was read and how it landed. */
  note: string;
}

export const MAX_LEGACY_PIXELS = 256 * 1024 * 1024;

export function checkLegacySize(format: string, width: number, height: number): void {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width * height > MAX_LEGACY_PIXELS
  )
    throw new Error(
      `${format} size ${width}x${height} is not a readable image size ` +
        `(cap ${MAX_LEGACY_PIXELS} pixels).`,
    );
}

/** Assemble a LegacyImage from exact 8-bit sRGB pixels. */
export function legacy8(
  format: LegacyFormatId,
  width: number,
  height: number,
  data: Uint8Array,
  bitDepth: number,
  note: string,
): LegacyImage {
  if (data.length !== width * height * 4)
    throw new Error(`${format} decode produced ${data.length} bytes for ${width}x${height}.`);
  return { format, width, height, data, bitDepth, note };
}

/** Assemble a LegacyImage from linear float pixels + master depth. */
export function legacyMaster(
  format: LegacyFormatId,
  width: number,
  height: number,
  linear: Float32Array,
  masterBitDepth: 16 | 32,
  bitDepth: number,
  note: string,
): LegacyImage {
  if (linear.length !== width * height * 4)
    throw new Error(`${format} decode produced ${linear.length} samples for ${width}x${height}.`);
  return {
    format,
    width,
    height,
    data: new Uint8Array(previewRgba(linear)),
    linear,
    masterBitDepth,
    bitDepth,
    note,
  };
}

/**
 * Reorient stored pixels to display order. Orientation codes follow
 * DPX/Cineon: 0 left-to-right/top-to-bottom, 1 right-to-left,
 * 2 bottom-to-top, 3 both reversed, 4-7 the same with the stored
 * line/column axes exchanged (stored width/height swap). Returns
 * the display dimensions and a new pixel array of the same kind.
 */
export function orientPixels<T extends Uint8Array | Float32Array>(
  pixels: T,
  storedWidth: number,
  storedHeight: number,
  orientation: number,
): { pixels: T; width: number; height: number } {
  if (orientation === 0) return { pixels, width: storedWidth, height: storedHeight };
  const transposed = orientation >= 4;
  const width = transposed ? storedHeight : storedWidth;
  const height = transposed ? storedWidth : storedHeight;
  const flipX = orientation === 1 || orientation === 3 || orientation === 5 || orientation === 7;
  const flipY = orientation === 2 || orientation === 3 || orientation === 6 || orientation === 7;
  const out = (
    pixels instanceof Float32Array ? new Float32Array(pixels.length) : new Uint8Array(pixels.length)
  ) as T;
  for (let sy = 0; sy < storedHeight; sy++)
    for (let sx = 0; sx < storedWidth; sx++) {
      // Stored (sx, sy): sx runs along the stored line, sy across lines.
      let x = transposed ? sy : sx;
      let y = transposed ? sx : sy;
      if (flipX) x = width - 1 - x;
      if (flipY) y = height - 1 - y;
      const from = (sy * storedWidth + sx) * 4;
      const to = (y * width + x) * 4;
      for (let channel = 0; channel < 4; channel++) out[to + channel] = pixels[from + channel] ?? 0;
    }
  return { pixels: out, width, height };
}

/** Kodak printing-density code (10-bit scale) to scene-linear light. */
export function printingDensityToLinear(code10: number): number {
  // Reference black code 95, reference white code 685, 0.002 density
  // per code, film gamma 0.6 (the usual Cineon/DPX conversion).
  const black = 10 ** (((95 - 685) * 0.002) / 0.6);
  return (10 ** (((code10 - 685) * 0.002) / 0.6) - black) / (1 - black);
}

/** BT.709/BT.2020 OETF inverse: encoded video signal to linear. */
export function videoToLinear(encoded: number, bits = 10): number {
  const alpha = bits >= 12 ? 1.0993 : 1.099;
  const beta = bits >= 12 ? 0.0181 : 0.018;
  if (encoded < 0) return -videoToLinear(-encoded, bits);
  return encoded < 4.5 * beta ? encoded / 4.5 : ((encoded + alpha - 1) / alpha) ** (1 / 0.45);
}

/** SMPTE ST 2084 (PQ) EOTF, scaled so 100 nits is linear 1.0. */
export function pqToLinear(encoded: number): number {
  const m1 = 2610 / 16384;
  const m2 = (2523 / 4096) * 128;
  const c1 = 3424 / 4096;
  const c2 = 2413 / 128;
  const c3 = 2392 / 128;
  const e = Math.min(1, Math.max(0, encoded));
  const ep = e ** (1 / m2);
  const numerator = Math.max(ep - c1, 0);
  const denominator = c2 - c3 * ep;
  return denominator <= 0 ? 100 : (numerator / denominator) ** (1 / m1) * 100;
}

/** ARIB STD-B67 (HLG) inverse OETF: scene-linear, 1.0 at peak. */
export function hlgToLinear(encoded: number): number {
  const a = 0.17883277;
  const b = 0.28466892;
  const c = 0.55991073;
  const e = Math.min(1, Math.max(0, encoded));
  return e <= 0.5 ? (e * e) / 3 : (Math.exp((e - c) / a) + b) / 12;
}
