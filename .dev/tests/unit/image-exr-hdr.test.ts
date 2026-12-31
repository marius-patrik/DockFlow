import { describe, expect, test } from 'bun:test';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { FORMAT_REGISTRY } from '@dockflow/plugin-image/functions/image-access-formats';
import { exportMatrix } from '@dockflow/plugin-image/functions/image-verification';
import { createDocument, exportImage, importImage } from '../../../packages/server/src/image-core';
import { masterPixels } from '../../../packages/server/src/image-depth';
import {
  decodeExr,
  decodeRadianceHdr,
  encodeExr,
  encodeExrRgba,
  encodeRadianceHdr,
  floatToHalf,
  halfToFloat,
} from '../../../packages/server/src/image-exr-hdr';
import {
  exportDocumentFormat,
  importDocumentFormat,
} from '../../../packages/server/src/image-formats';
import { floatTiff } from '../../../packages/server/src/image-hdr';
import { decodeImportSource, placeIntoDocument } from '../../../packages/server/src/image-import';

const run = promisify(execFile);
const hasFfmpeg = async (): Promise<boolean> => {
  try {
    await run('ffmpeg', ['-version']);
    return true;
  } catch {
    return false;
  }
};

/** 8x2 straight-alpha HDR pixels: highlights, negatives, half alpha. */
function hdrRgba(): Float32Array {
  const rgba = new Float32Array(8 * 2 * 4);
  for (let pixel = 0; pixel < 16; pixel++)
    rgba.set([pixel / 2, 0.5, -0.25, pixel % 2 ? 0.5 : 1], pixel * 4);
  return rgba;
}

describe('half float conversion (PLAN 27)', () => {
  test('known values encode and decode exactly', () => {
    expect(floatToHalf(0)).toBe(0x0000);
    expect(floatToHalf(1)).toBe(0x3c00);
    expect(floatToHalf(-2)).toBe(0xc000);
    expect(floatToHalf(65504)).toBe(0x7bff);
    expect(floatToHalf(Number.POSITIVE_INFINITY)).toBe(0x7c00);
    expect(halfToFloat(0x3c00)).toBe(1);
    expect(halfToFloat(0x0001)).toBe(2 ** -24);
    expect(halfToFloat(0x7c00)).toBe(Number.POSITIVE_INFINITY);
    expect(Number.isNaN(halfToFloat(floatToHalf(Number.NaN)))).toBe(true);
  });

  test('round-trip is exact for half-representable values and nearest otherwise', () => {
    for (const value of [0.5, 0.25, -0.25, 4, 100.5, 2 ** -14, 2 ** -20, 60000])
      expect(halfToFloat(floatToHalf(value))).toBe(value);
    expect(halfToFloat(floatToHalf(0.1))).toBeCloseTo(0.1, 3);
    // Round-to-nearest-even at the halfway point between 1 and 1+2^-10.
    expect(floatToHalf(1 + 2 ** -11)).toBe(0x3c00);
    expect(floatToHalf(1 + 3 * 2 ** -11)).toBe(0x3c02);
  });
});

describe('OpenEXR write/read (PLAN 27)', () => {
  test('every compression and channel depth round-trips HDR + alpha', () => {
    const rgba = hdrRgba();
    for (const compression of ['none', 'rle', 'zips', 'zip'] as const)
      for (const pixelType of ['half', 'float'] as const) {
        const bytes = encodeExrRgba(8, 2, rgba, { compression, pixelType });
        const image = decodeExr(bytes);
        expect(image.width).toBe(8);
        expect(image.height).toBe(2);
        expect(image.compression).toBe(compression);
        expect(image.channels.map((channel) => channel.name)).toEqual(['A', 'B', 'G', 'R']);
        expect(image.channels.every((channel) => channel.pixelType === pixelType)).toBe(true);
        // Associated alpha in file unpremultiplies back to straight:
        // pixel 1 is R=0.5 at alpha 0.5, pixel 14 is R=7 opaque.
        expect(image.rgba[4]).toBeCloseTo(0.5, 6);
        expect(image.rgba[5]).toBeCloseTo(0.5, 6);
        expect(image.rgba[6]).toBeCloseTo(-0.25, 6);
        expect(image.rgba[7]).toBeCloseTo(0.5, 6);
        expect(image.rgba[14 * 4]).toBeCloseTo(7, 5);
        expect(image.chromaticities?.[0]).toBeCloseTo(0.64, 6);
      }
  });

  test('zip actually compresses a flat image below the raw size', () => {
    const rgba = new Float32Array(64 * 64 * 4).fill(0.5);
    const raw = encodeExrRgba(64, 64, rgba, { compression: 'none', pixelType: 'float' });
    const zipped = encodeExrRgba(64, 64, rgba, { compression: 'zip', pixelType: 'float' });
    const rle = encodeExrRgba(64, 64, rgba, { compression: 'rle', pixelType: 'float' });
    expect(zipped.length).toBeLessThan(raw.length / 4);
    expect(rle.length).toBeLessThan(raw.length * 0.6);
  });

  test('arbitrary channels: uint, sampled and layer-prefixed', () => {
    const bytes = encodeExr(
      4,
      2,
      [
        { name: 'beauty.R', pixelType: 'float', data: new Float32Array(8).fill(2) },
        { name: 'beauty.G', pixelType: 'half', data: new Float32Array(8).fill(0.25) },
        { name: 'beauty.B', pixelType: 'half', data: new Float32Array(8).fill(0.5) },
        { name: 'id', pixelType: 'uint', data: Float32Array.from([1, 2, 3, 4, 5, 6, 7, 8]) },
        {
          name: 'depth.Z',
          pixelType: 'float',
          xSampling: 2,
          ySampling: 2,
          data: new Float32Array([10, 20]),
        },
      ],
      { compression: 'zip' },
    );
    const image = decodeExr(bytes);
    expect(image.channels.map((channel) => channel.name)).toEqual([
      'beauty.B',
      'beauty.G',
      'beauty.R',
      'depth.Z',
      'id',
    ]);
    expect([...(image.channels.find((c) => c.name === 'id')?.data ?? [])]).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ]);
    expect([...(image.channels.find((c) => c.name === 'depth.Z')?.data ?? [])]).toEqual([10, 20]);
    expect(image.rgba[0]).toBeCloseTo(2, 6);
    expect(image.rgba[3]).toBe(1);
  });

  test('alpha channel can be omitted and greyscale Y displays', () => {
    const noAlpha = decodeExr(encodeExrRgba(8, 2, hdrRgba(), { includeAlpha: false }));
    expect(noAlpha.channels.map((channel) => channel.name)).toEqual(['B', 'G', 'R']);
    const gray = decodeExr(
      encodeExr(2, 1, [{ name: 'Y', pixelType: 'half', data: new Float32Array([3, 0.5]) }]),
    );
    expect(gray.rgba[0]).toBeCloseTo(3, 6);
    expect(gray.rgba[1]).toBeCloseTo(3, 6);
    expect(gray.rgba[4]).toBeCloseTo(0.5, 6);
  });

  test('source chromaticities convert to linear sRGB, white stays white', () => {
    // ACES AP0 primaries with D60 white.
    const ap0: [number, number, number, number, number, number, number, number] = [
      0.7347, 0.2653, 0, 1, 0.0001, -0.077, 0.32168, 0.33767,
    ];
    const white = decodeExr(
      encodeExrRgba(1, 1, new Float32Array([1, 1, 1, 1]), {
        pixelType: 'float',
        chromaticities: ap0,
      }),
    );
    expect(white.rgba[0]).toBeCloseTo(1, 4);
    expect(white.rgba[1]).toBeCloseTo(1, 4);
    expect(white.rgba[2]).toBeCloseTo(1, 4);
    const red = decodeExr(
      encodeExrRgba(1, 1, new Float32Array([1, 0, 0, 1]), {
        pixelType: 'float',
        chromaticities: ap0,
      }),
    );
    // AP0 red is far outside sRGB: converted red exceeds 1, green goes negative.
    expect(red.rgba[0]).toBeGreaterThan(1.5);
    expect(red.rgba[1]).toBeLessThan(0);
  });

  test('malformed and unsupported files refuse by name', () => {
    expect(() => decodeExr(Buffer.from('not exr'))).toThrow(/Not an OpenEXR/);
    const bytes = encodeExrRgba(8, 2, hdrRgba(), { compression: 'none' });
    expect(() => decodeExr(bytes.subarray(0, bytes.length - 10))).toThrow(/truncated/);
    const piz = Buffer.from(bytes);
    const at = piz.indexOf('compression\0compression\0');
    piz[at + 'compression\0compression\0'.length + 4] = 4;
    expect(() => decodeExr(piz)).toThrow(/piz compression is not read by the built-in codec/);
    expect(() =>
      encodeExr(2, 2, [{ name: 'R', pixelType: 'half', data: new Float32Array(3) }]),
    ).toThrow(/expected 4/);
  });

  test('ffmpeg reads our EXR and we read ffmpeg EXR, all compressions', async () => {
    if (!(await hasFfmpeg())) return;
    const dir = await mkdtemp(join(tmpdir(), 'dockflow-exr-cross-'));
    try {
      const rgba = hdrRgba();
      for (const compression of ['none', 'rle', 'zips', 'zip'] as const) {
        const ours = join(dir, `ours-${compression}.exr`);
        await writeFile(ours, encodeExrRgba(8, 2, rgba, { compression, pixelType: 'float' }));
        await run('ffmpeg', [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-i',
          ours,
          '-pix_fmt',
          'gbrapf32le',
          '-f',
          'rawvideo',
          join(dir, 'out.raw'),
        ]);
        const planes = new Float32Array((await readFile(join(dir, 'out.raw'))).buffer.slice(0));
        // G plane first: premultiplied 0.5 opaque, 0.25 at half alpha.
        expect(planes[0]).toBeCloseTo(0.5, 6);
        expect(planes[1]).toBeCloseTo(0.25, 6);
      }
      // ffmpeg-written EXR (half, zip16) through the built-in codec.
      const planes = new Float32Array([0.5, 0.5, -0.25, -0.25, 4, 4, 1, 1]);
      await writeFile(join(dir, 'in.raw'), Buffer.from(planes.buffer));
      await run('ffmpeg', [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'gbrapf32le',
        '-s',
        '2x1',
        '-i',
        join(dir, 'in.raw'),
        '-compression',
        'zip16',
        '-format',
        'half',
        join(dir, 'ffmpeg.exr'),
      ]);
      const image = decodeExr(await readFile(join(dir, 'ffmpeg.exr')));
      expect(image.compression).toBe('zip');
      expect(image.rgba[0]).toBeCloseTo(4, 6);
      expect(image.rgba[2]).toBeCloseTo(-0.25, 6);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 60_000);
});

describe('Radiance HDR write/read (PLAN 27)', () => {
  test('RLE and flat round-trip HDR values within RGBE precision', () => {
    const rgba = new Float32Array(16 * 2 * 4);
    for (let pixel = 0; pixel < 32; pixel++) rgba.set([pixel / 4, 0.5, 0.125, 1], pixel * 4);
    for (const rle of [true, false]) {
      const bytes = encodeRadianceHdr(16, 2, rgba, { rle });
      expect(bytes.subarray(0, 10).toString()).toBe('#?RADIANCE');
      const image = decodeRadianceHdr(bytes);
      expect(image.width).toBe(16);
      expect(image.height).toBe(2);
      expect(image.rgba[8 * 4]).toBeCloseTo(2, 1);
      expect(image.rgba[8 * 4 + 1]).toBeCloseTo(0.5, 1);
      expect(image.rgba[3]).toBe(1);
      expect(image.primaries?.[0]).toBeCloseTo(0.64, 4);
    }
    // Narrow images are flat by format rule and still round-trip.
    const narrow = decodeRadianceHdr(
      encodeRadianceHdr(2, 1, new Float32Array([4, 1, 0.25, 1, 0, 0, 0, 1])),
    );
    expect(narrow.rgba[0]).toBeCloseTo(4, 1);
    expect(narrow.rgba[4]).toBeLessThan(0.01);
  });

  test('alpha premultiplies over black on export', () => {
    const image = decodeRadianceHdr(encodeRadianceHdr(1, 1, new Float32Array([2, 1, 0.5, 0.5])));
    expect(image.rgba[0]).toBeCloseTo(1, 1);
    expect(image.rgba[3]).toBe(1);
  });

  test('orientations, exposure and XYZE are honoured on read', () => {
    // 2x2 flat, bottom-up and right-to-left: stored order reverses both axes.
    const pixel = (r: number) => [r, 0, 0, 129]; // value = (r + 0.5) / 128
    const stored = Buffer.from([...pixel(64), ...pixel(128), ...pixel(192), ...pixel(255)]);
    const flipped = decodeRadianceHdr(
      Buffer.concat([Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n+Y 2 -X 2\n'), stored]),
    );
    // Stored first pixel (64 -> 0.504) is bottom-right after both flips.
    expect(flipped.rgba[(1 * 2 + 1) * 4]).toBeCloseTo(0.50390625, 6);
    expect(flipped.rgba[0]).toBeGreaterThan(1.9);
    // X-major: scanlines run down columns.
    const columns = decodeRadianceHdr(
      Buffer.concat([Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n+X 2 -Y 2\n'), stored]),
    );
    expect(columns.width).toBe(2);
    // First stored column runs top-to-bottom: 64 at (0,0), 128 at (0,1).
    expect(columns.rgba[0]).toBeCloseTo(0.50390625, 6);
    expect(columns.rgba[(1 * 2 + 0) * 4]).toBeCloseTo(1.00390625, 6);
    // EXPOSURE divides back out.
    const exposed = decodeRadianceHdr(
      Buffer.concat([
        Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\nEXPOSURE=2.0\n\n-Y 1 +X 1\n'),
        Buffer.from([128, 64, 32, 129]),
      ]),
    );
    expect(exposed.rgba[0]).toBeCloseTo(0.501953125, 6);
    expect(exposed.exposure).toBe(2);
    // XYZE white (D65 XYZ 0.9505, 1, 1.089) lands on sRGB white.
    const xyze = decodeRadianceHdr(
      Buffer.concat([
        Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_xyze\n\n-Y 1 +X 1\n'),
        Buffer.from([121, 128, 139, 129]),
      ]),
    );
    expect(xyze.rgba[0]).toBeCloseTo(1, 1);
    expect(xyze.rgba[1]).toBeCloseTo(1, 1);
    expect(xyze.rgba[2]).toBeCloseTo(1, 1);
  });

  test('malformed files refuse by name', () => {
    expect(() => decodeRadianceHdr(Buffer.from('nope'))).toThrow(/Not a Radiance HDR/);
    expect(() =>
      decodeRadianceHdr(Buffer.from('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 4 +X 4\n1234')),
    ).toThrow(/truncated/);
  });

  test('ffmpeg reads our Radiance HDR', async () => {
    if (!(await hasFfmpeg())) return;
    const dir = await mkdtemp(join(tmpdir(), 'dockflow-hdr-cross-'));
    try {
      const rgba = new Float32Array(16 * 4);
      for (let pixel = 0; pixel < 16; pixel++) rgba.set([2, 1, 0.5, 1], pixel * 4);
      await writeFile(join(dir, 'ours.hdr'), encodeRadianceHdr(16, 1, rgba));
      await run('ffmpeg', [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        join(dir, 'ours.hdr'),
        '-pix_fmt',
        'gbrpf32le',
        '-f',
        'rawvideo',
        join(dir, 'out.raw'),
      ]);
      const planes = new Float32Array((await readFile(join(dir, 'out.raw'))).buffer.slice(0));
      expect(planes[0]).toBeCloseTo(1, 1); // G plane
      expect(planes[32]).toBeCloseTo(2, 1); // R plane
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 60_000);
});

describe('EXR/HDR document flow (PLAN 27)', () => {
  async function hdrDoc() {
    const master = floatTiff(
      3,
      1,
      new Float32Array([4, 0.5, -0.25, 1, 0, 2, 0.25, 1, 1, 1, 1, 0.5]),
    );
    return importImage('hdr.tiff', master);
  }

  test('document exports EXR float/half and Radiance HDR from the float composite', async () => {
    const doc = await hdrDoc();
    const float = decodeExr(await exportImage(doc, 'exr'));
    expect(float.channels[0]?.pixelType).toBe('float');
    expect(float.rgba[0]).toBeCloseTo(4, 6);
    expect(float.rgba[2]).toBeCloseTo(-0.25, 6);
    expect(float.rgba[11]).toBeCloseTo(0.5, 6);
    const half = decodeExr(
      await exportImage(doc, 'exr', 90, 1, { exrPixelType: 'half', exrCompression: 'rle' }),
    );
    expect(half.compression).toBe('rle');
    expect(half.channels[0]?.pixelType).toBe('half');
    expect(half.rgba[0]).toBeCloseTo(4, 6);
    const hdr = decodeRadianceHdr(await exportImage(doc, 'hdr'));
    expect(hdr.rgba[0]).toBeCloseTo(4, 1);
    // Half-alpha white premultiplies to 0.5 over black.
    expect(hdr.rgba[8]).toBeCloseTo(0.5, 1);
    const viaFormats = await exportDocumentFormat(doc, 'exr', 90, { exrCompression: 'none' });
    expect(viaFormats.name).toBe('hdr.exr');
    expect(viaFormats.mimeType).toBe('image/x-exr');
    const hdrFormat = await exportDocumentFormat(doc, 'hdr');
    expect(hdrFormat.name).toBe('hdr.hdr');
    expect(hdrFormat.mimeType).toBe('image/vnd.radiance');
  }, 60_000);

  test('EXR and HDR open, import and place as 32-bit float masters', async () => {
    const exr = encodeExrRgba(8, 2, hdrRgba(), { pixelType: 'float' });
    const opened = await importImage('photo.exr', exr);
    expect(opened.bitDepth).toBe(32);
    expect(masterPixels(opened.layers[0]!)?.rgba[14 * 4]).toBeCloseTo(7, 6);

    const hdrBytes = encodeRadianceHdr(8, 2, hdrRgba());
    const imported = await importDocumentFormat('photo.hdr', hdrBytes);
    expect(imported.format).toBe('hdr');
    expect(imported.doc.bitDepth).toBe(32);
    expect(masterPixels(imported.doc.layers[0]!)?.rgba[14 * 4]).toBeCloseTo(7, 0);

    const source = await decodeImportSource('photo.exr', exr);
    expect(source.format).toBe('exr');
    expect(source.masterBitDepth).toBe(32);
    const doc = await createDocument('placed', 8, 2, { background: 'transparent' });
    const layer = await placeIntoDocument(doc, { name: 'photo.hdr', buffer: hdrBytes });
    expect(doc.bitDepth).toBe(32);
    expect(layer.floatMasterBitDepth).toBe(32);
    expect(masterPixels(layer)?.rgba[14 * 4]).toBeCloseTo(7, 0);
  }, 60_000);

  test('format registry and export matrix state the shipped status', () => {
    const exr = FORMAT_REGISTRY.find((entry) => entry.id === 'exr');
    const hdr = FORMAT_REGISTRY.find((entry) => entry.id === 'hdr');
    expect(exr?.read).toBe('partial');
    expect(exr?.write).toBe('partial');
    expect(hdr?.read).toBe('full');
    expect(hdr?.write).toBe('partial');
    const rows = exportMatrix();
    expect(rows.find((row) => row.format === 'exr')?.bitDepths).toEqual([16, 32]);
    expect(rows.find((row) => row.format === 'hdr')?.transparency).toBe('flattened');
  });
});
