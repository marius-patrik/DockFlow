/**
 * Radiance HDR (RGBE) write/read (PLAN 27): RGBE with new-style RLE
 * scanlines (flat outside the RLE width range), PRIMARIES/EXPOSURE
 * headers written and honoured on read, all resolution orientations,
 * and XYZE files converted to linear sRGB. Radiance carries no
 * alpha: export premultiplies over black (physical radiance),
 * import lands opaque.
 */
import { type Chromaticities, convertPrimariesToSrgb, SRGB_CHROMATICITIES } from './image-hdr';

export interface RadianceImage {
  width: number;
  height: number;
  /** Straight-alpha (opaque) linear sRGB RGBA. */
  rgba: Float32Array;
  primaries: Chromaticities | null;
  exposure: number;
}

function rgbeOf(r: number, g: number, b: number): [number, number, number, number] {
  const max = Math.max(r, g, b);
  if (!(max > 1e-32) || !Number.isFinite(max)) return [0, 0, 0, 0];
  const exponent = Math.floor(Math.log2(max)) + 1;
  const scale = 2 ** (8 - exponent);
  const byte = (value: number) => Math.max(0, Math.min(255, Math.floor(value * scale)));
  return [byte(r), byte(g), byte(b), exponent + 128];
}

/** Encode linear RGBA as Radiance HDR (alpha premultiplied to black). */
export function encodeRadianceHdr(
  width: number,
  height: number,
  rgba: Float32Array,
  options: { rle?: boolean | undefined } = {},
): Buffer {
  if (width < 1 || height < 1)
    throw new Error(`Radiance HDR needs positive size, got ${width}x${height}.`);
  if (rgba.length !== width * height * 4)
    throw new Error(`Radiance HDR needs width*height*4 samples, got ${rgba.length}.`);
  const header = Buffer.from(
    '#?RADIANCE\n' +
      'FORMAT=32-bit_rle_rgbe\n' +
      `EXPOSURE=1.000000\n` +
      `PRIMARIES=${SRGB_CHROMATICITIES.map((value) => value.toFixed(4)).join(' ')}\n` +
      `\n-Y ${height} +X ${width}\n`,
    'ascii',
  );
  const scanlines: Buffer[] = [];
  const useRle = options.rle !== false && width >= 8 && width <= 32767;
  for (let y = 0; y < height; y++) {
    const pixels: Array<[number, number, number, number]> = [];
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4;
      const alpha = Math.max(0, rgba[at + 3] ?? 1);
      pixels.push(
        rgbeOf((rgba[at] ?? 0) * alpha, (rgba[at + 1] ?? 0) * alpha, (rgba[at + 2] ?? 0) * alpha),
      );
    }
    if (!useRle) {
      scanlines.push(Buffer.from(pixels.flat()));
      continue;
    }
    const parts: number[] = [2, 2, width >> 8, width & 0xff];
    for (let channel = 0; channel < 4; channel++) {
      let x = 0;
      while (x < width) {
        let run = 1;
        while (x + run < width && pixels[x + run]?.[channel] === pixels[x]?.[channel] && run < 127)
          run++;
        if (run >= 4) {
          parts.push(128 + run, pixels[x]?.[channel] ?? 0);
          x += run;
          continue;
        }
        const start = x;
        x += run;
        while (x < width && x - start < 128) {
          let next = 1;
          while (
            x + next < width &&
            pixels[x + next]?.[channel] === pixels[x]?.[channel] &&
            next < 4
          )
            next++;
          if (next >= 4) break;
          x += Math.min(next, 128 - (x - start));
        }
        parts.push(x - start);
        for (let i = start; i < x; i++) parts.push(pixels[i]?.[channel] ?? 0);
      }
    }
    scanlines.push(Buffer.from(parts));
  }
  return Buffer.concat([header, ...scanlines]);
}

/** Decode Radiance HDR RGBE/XYZE, honouring primaries and exposure. */
export function decodeRadianceHdr(bytes: Uint8Array): RadianceImage {
  const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const head = view.toString('ascii', 0, Math.min(view.length, 4096));
  if (!head.startsWith('#?RADIANCE') && !head.startsWith('#?RGBE'))
    throw new Error('Not a Radiance HDR file (bad magic line).');
  const blank = head.indexOf('\n\n');
  if (blank < 0) throw new Error('Radiance HDR header has no terminating blank line.');
  const variables = new Map<string, string>();
  for (const line of head.slice(0, blank).split('\n')) {
    const eq = line.indexOf('=');
    if (eq > 0) variables.set(line.slice(0, eq).trim().toUpperCase(), line.slice(eq + 1).trim());
  }
  const format = variables.get('FORMAT') ?? '32-bit_rle_rgbe';
  if (format !== '32-bit_rle_rgbe' && format !== '32-bit_rle_xyze')
    throw new Error(`Radiance HDR FORMAT=${format} is not supported.`);
  const resolutionEnd = view.indexOf(0x0a, blank + 2);
  if (resolutionEnd < 0) throw new Error('Radiance HDR resolution line is missing.');
  const resolution = view.toString('ascii', blank + 2, resolutionEnd).trim();
  const match = /^([+-][XY])\s+(\d+)\s+([+-][XY])\s+(\d+)$/.exec(resolution);
  if (!match) throw new Error(`Radiance HDR resolution "${resolution}" is not understood.`);
  const [, majorAxis, majorCount, minorAxis, minorCount] = match as unknown as [
    string,
    string,
    string,
    string,
    string,
  ];
  if (majorAxis[1] === minorAxis[1])
    throw new Error(`Radiance HDR resolution "${resolution}" repeats an axis.`);
  const scanlines = Number(majorCount);
  const perScanline = Number(minorCount);
  const width = minorAxis[1] === 'X' ? perScanline : scanlines;
  const height = minorAxis[1] === 'X' ? scanlines : perScanline;
  if (width < 1 || height < 1 || width * height > 512 * 1024 * 1024)
    throw new Error(`Radiance HDR size ${width}x${height} is not a readable image size.`);
  const exposure = Number(variables.get('EXPOSURE') ?? '1');
  if (!Number.isFinite(exposure) || exposure <= 0)
    throw new Error(`Radiance HDR EXPOSURE=${variables.get('EXPOSURE')} is not positive.`);
  const colorCorr = (variables.get('COLORCORR') ?? '1 1 1').split(/\s+/).map(Number);
  if (colorCorr.length !== 3 || colorCorr.some((value) => !Number.isFinite(value)))
    throw new Error('Radiance HDR COLORCORR is not three finite numbers.');
  let primaries: Chromaticities | null = null;
  const primariesRaw = variables.get('PRIMARIES');
  if (primariesRaw) {
    const values = primariesRaw.split(/\s+/).map(Number);
    if (values.length !== 8 || values.some((value) => !Number.isFinite(value)))
      throw new Error('Radiance HDR PRIMARIES is not eight finite numbers.');
    primaries = values as Chromaticities;
  }

  const rgba = new Float32Array(width * height * 4);
  let at = resolutionEnd + 1;
  const place = (scanline: number, index: number, rgbe: ArrayLike<number>) => {
    // Map (scanline, position) through the axis directions to x/y:
    // +X runs left-to-right and -Y top-to-bottom (the usual layout),
    // the opposite signs reverse that axis.
    const along = (axis: string, position: number, count: number) =>
      axis === '+X' || axis === '-Y' ? position : count - 1 - position;
    const major = along(majorAxis, scanline, scanlines);
    const minor = along(minorAxis, index, perScanline);
    const x = minorAxis[1] === 'X' ? minor : major;
    const y = minorAxis[1] === 'X' ? major : minor;
    const exponent = rgbe[3] ?? 0;
    const scale = exponent === 0 ? 0 : 2 ** (exponent - 136) / exposure;
    const out = (y * width + x) * 4;
    for (let channel = 0; channel < 3; channel++)
      rgba[out + channel] = ((rgbe[channel] ?? 0) + 0.5) * scale * (colorCorr[channel] ?? 1);
    rgba[out + 3] = 1;
  };
  for (let scanline = 0; scanline < scanlines; scanline++) {
    const isRle =
      perScanline >= 8 &&
      perScanline <= 32767 &&
      view[at] === 2 &&
      view[at + 1] === 2 &&
      ((view[at + 2] ?? 0) & 0x80) === 0;
    if (!isRle) {
      if (at + perScanline * 4 > view.length)
        throw new Error(`Radiance HDR scanline ${scanline} is truncated.`);
      for (let index = 0; index < perScanline; index++)
        place(scanline, index, view.subarray(at + index * 4, at + index * 4 + 4));
      at += perScanline * 4;
      continue;
    }
    const declared = ((view[at + 2] ?? 0) << 8) | (view[at + 3] ?? 0);
    if (declared !== perScanline)
      throw new Error(
        `Radiance HDR scanline ${scanline} declares ${declared} pixels, expected ${perScanline}.`,
      );
    at += 4;
    const channels: Uint8Array[] = [];
    for (let channel = 0; channel < 4; channel++) {
      const data = new Uint8Array(perScanline);
      let filled = 0;
      while (filled < perScanline) {
        if (at >= view.length) throw new Error(`Radiance HDR scanline ${scanline} is truncated.`);
        const count = view[at++] ?? 0;
        if (count > 128) {
          const run = count - 128;
          if (at >= view.length || filled + run > perScanline)
            throw new Error(`Radiance HDR scanline ${scanline} RLE run overruns the scanline.`);
          data.fill(view[at++] ?? 0, filled, filled + run);
          filled += run;
        } else {
          if (count === 0 || at + count > view.length || filled + count > perScanline)
            throw new Error(`Radiance HDR scanline ${scanline} RLE literal overruns the scanline.`);
          data.set(view.subarray(at, at + count), filled);
          at += count;
          filled += count;
        }
      }
      channels.push(data);
    }
    for (let index = 0; index < perScanline; index++)
      place(scanline, index, [
        channels[0]?.[index] ?? 0,
        channels[1]?.[index] ?? 0,
        channels[2]?.[index] ?? 0,
        channels[3]?.[index] ?? 0,
      ]);
  }
  if (format === '32-bit_rle_xyze') {
    // CIE XYZ (D65) to linear sRGB.
    for (let pixel = 0; pixel < width * height; pixel++) {
      const x = rgba[pixel * 4] ?? 0;
      const y = rgba[pixel * 4 + 1] ?? 0;
      const z = rgba[pixel * 4 + 2] ?? 0;
      rgba[pixel * 4] = 3.2404542 * x - 1.5371385 * y - 0.4985314 * z;
      rgba[pixel * 4 + 1] = -0.969266 * x + 1.8760108 * y + 0.041556 * z;
      rgba[pixel * 4 + 2] = 0.0556434 * x - 0.2040259 * y + 1.0572252 * z;
    }
  } else if (primaries) {
    convertPrimariesToSrgb(rgba, primaries);
  }
  return { width, height, rgba, primaries, exposure };
}
