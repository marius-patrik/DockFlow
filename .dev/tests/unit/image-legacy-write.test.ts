import { describe, expect, test } from 'bun:test';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { FORMAT_REGISTRY } from '@dockflow/plugin-image/functions/image-access-formats';
import { importImage } from '../../../packages/server/src/image-core';
import { exportDocumentFormat } from '../../../packages/server/src/image-formats';
import { floatTiff, srgbToLinear } from '../../../packages/server/src/image-hdr';
import {
  decodeCineon,
  decodeDpx,
  decodeIff,
  decodeLegacyFormat,
  decodePcx,
  decodeSgi,
  encodeCineon,
  encodeDpx,
  encodeIff,
  encodeLegacyFormat,
  encodePcx,
  encodeSgi,
} from '../../../packages/server/src/image-legacy-formats';

const run = promisify(execFile);
const hasFfmpeg = async (): Promise<boolean> => {
  try {
    await run('ffmpeg', ['-version']);
    return true;
  } catch {
    return false;
  }
};

/** 4x2 linear RGBA: white, mid grey, colour, HDR, alpha variants. */
const PIXELS = new Float32Array([
  1, 1, 1, 1, 0.18, 0.18, 0.18, 1, 0.5, 0.25, 0.125, 1, 4, 0.5, 0, 1, 0, 0, 0, 1, 1, 0, 0, 0.5,
  0.02, 0.4, 0.8, 0.25, 0.001, 0.001, 0.001, 1,
]);

describe('Cineon/DPX write (PLAN 27)', () => {
  test('Cineon 10-bit printing density round-trips through the reader', () => {
    const image = decodeCineon(encodeCineon(4, 2, PIXELS));
    expect(image.width).toBe(4);
    expect(image.height).toBe(2);
    expect(image.bitDepth).toBe(10);
    expect(image.masterBitDepth).toBe(16);
    expect(image.linear?.[0]).toBeCloseTo(1, 2);
    expect(image.linear?.[4]).toBeCloseTo(0.18, 2);
    expect(image.linear?.[8]).toBeCloseTo(0.5, 2);
    // HDR headroom survives density codes above reference white.
    expect(image.linear?.[12]).toBeCloseTo(4, 1);
    expect(image.linear?.[16]).toBeCloseTo(0, 3);
    // Density carries no alpha: half-alpha red premultiplies.
    expect(image.linear?.[20]).toBeCloseTo(0.5, 2);
    expect(image.linear?.[23]).toBe(1);
  });

  test('Cineon Rec.709 RGBA at 12-bit keeps alpha and colour', () => {
    const image = decodeCineon(encodeCineon(4, 2, PIXELS, { bitDepth: 12, cineonMode: 'rec709' }));
    expect(image.bitDepth).toBe(12);
    expect(image.linear?.[8]).toBeCloseTo(0.5, 2);
    expect(image.linear?.[20]).toBeCloseTo(1, 2);
    expect(image.linear?.[23]).toBeCloseTo(0.5, 2);
    expect(image.linear?.[27]).toBeCloseTo(0.25, 2);
  });

  test('DPX 10-bit density RGBA round-trips with alpha', () => {
    const image = decodeDpx(encodeDpx(4, 2, PIXELS));
    expect(image.bitDepth).toBe(10);
    expect(image.linear?.[0]).toBeCloseTo(1, 2);
    expect(image.linear?.[12]).toBeCloseTo(4, 1);
    expect(image.linear?.[20]).toBeCloseTo(1, 2);
    expect(image.linear?.[23]).toBeCloseTo(0.5, 2);
  });

  test('DPX sRGB 16-bit, BT.709 12-bit and linear 32-bit float round-trip', () => {
    const srgb = decodeDpx(encodeDpx(4, 2, PIXELS, { bitDepth: 16, dpxTransfer: 'srgb' }));
    expect(srgb.linear?.[8]).toBeCloseTo(0.5, 3);
    expect(srgb.linear?.[23]).toBeCloseTo(0.5, 3);
    const bt709 = decodeDpx(encodeDpx(4, 2, PIXELS, { bitDepth: 12, dpxTransfer: 'bt709' }));
    expect(bt709.linear?.[9]).toBeCloseTo(0.25, 2);
    const float = decodeDpx(encodeDpx(4, 2, PIXELS, { bitDepth: 32 }));
    expect(float.masterBitDepth).toBe(32);
    expect(float.linear?.[12]).toBeCloseTo(4, 6);
    expect(float.linear?.[23]).toBeCloseTo(0.5, 6);
  });

  test('unsupported write combinations refuse by name', () => {
    expect(() => encodeCineon(4, 2, PIXELS, { bitDepth: 32 })).toThrow('Cineon write bit depth 32');
    expect(() => encodeDpx(4, 2, PIXELS, { bitDepth: 32, dpxTransfer: 'density' })).toThrow(
      'DPX 32-bit float write',
    );
    expect(() => encodeSgi(4, 2, PIXELS, { bitDepth: 10 })).toThrow('SGI write bit depth 10');
  });
});

describe('PCX/SGI/IFF write (PLAN 27)', () => {
  const encoded = (value: number) => srgbToLinear(value / 255);
  const srgbPixels = new Float32Array([
    encoded(255),
    encoded(0),
    encoded(128),
    1,
    encoded(10),
    encoded(20),
    encoded(30),
    128 / 255,
    encoded(200),
    encoded(200),
    encoded(200),
    1,
    encoded(0),
    encoded(255),
    encoded(0),
    0,
  ]);

  test('PCX RGBA RLE and raw round-trip exact 8-bit pixels', () => {
    for (const compression of [true, false]) {
      const image = decodePcx(encodePcx(4, 1, srgbPixels, { compression }));
      expect([...image.data]).toEqual([
        255, 0, 128, 255, 10, 20, 30, 128, 200, 200, 200, 255, 0, 255, 0, 0,
      ]);
    }
    const rgb = decodePcx(encodePcx(4, 1, srgbPixels, { alpha: false }));
    // Without alpha the half-alpha pixel premultiplies over black.
    expect(rgb.data[7]).toBe(255);
    expect(rgb.data[4]).toBeLessThan(10);
  });

  test('SGI RLE 8-bit and verbatim 16-bit round-trip', () => {
    const image = decodeSgi(encodeSgi(4, 1, srgbPixels));
    expect([...image.data]).toEqual([
      255, 0, 128, 255, 10, 20, 30, 128, 200, 200, 200, 255, 0, 255, 0, 0,
    ]);
    const deep = decodeSgi(encodeSgi(4, 2, PIXELS, { bitDepth: 16, compression: false }));
    expect(deep.masterBitDepth).toBe(16);
    expect(deep.linear?.[0]).toBeCloseTo(1, 3);
    expect(deep.linear?.[23]).toBeCloseTo(0.5, 3);
    // Bottom-to-top storage: the second row lands second.
    expect(deep.linear?.[16]).toBeCloseTo(0, 3);
  });

  test('SGI RLE runs and literals survive a wide gradient row', () => {
    const width = 300;
    const row = new Float32Array(width * 4);
    for (let x = 0; x < width; x++) {
      const value = x < 150 ? 0.5 : (x - 150) / 150;
      row.set([value, value, value, 1], x * 4);
    }
    const image = decodeSgi(encodeSgi(width, 1, row, { alpha: false }));
    expect(image.width).toBe(width);
    expect(image.data[0]).toBe(image.data[149 * 4]);
    expect(image.data[(width - 1) * 4]).toBeGreaterThanOrEqual(254);
  });

  test('IFF 32-plane ByteRun1 and 24-plane raw round-trip exact pixels', () => {
    const image = decodeIff(encodeIff(4, 1, srgbPixels));
    expect([...image.data]).toEqual([
      255, 0, 128, 255, 10, 20, 30, 128, 200, 200, 200, 255, 0, 255, 0, 0,
    ]);
    const raw = decodeIff(encodeIff(4, 1, srgbPixels, { alpha: false, compression: false }));
    expect(raw.data[3]).toBe(255);
    expect(raw.data[0]).toBe(255);
  });

  test('by-id dispatcher encodes every format the reader opens', () => {
    for (const format of ['cineon', 'dpx', 'pcx', 'sgi', 'iff'] as const) {
      const image = decodeLegacyFormat(format, encodeLegacyFormat(format, 4, 2, PIXELS));
      expect(image.format).toBe(format);
      expect(image.width).toBe(4);
      expect(image.height).toBe(2);
    }
  });
});

describe('legacy document export (PLAN 27)', () => {
  test('document exports all five formats from the float composite', async () => {
    const doc = await importImage('frame.tiff', floatTiff(4, 2, PIXELS));
    const expected: Array<[string, string, string]> = [
      ['cineon', 'frame.cin', 'image/x-cineon'],
      ['dpx', 'frame.dpx', 'image/x-dpx'],
      ['pcx', 'frame.pcx', 'image/x-pcx'],
      ['sgi', 'frame.sgi', 'image/x-rgb'],
      ['iff', 'frame.iff', 'image/x-ilbm'],
    ];
    for (const [format, name, mimeType] of expected) {
      const out = await exportDocumentFormat(doc, format as never);
      expect(out.name).toBe(name);
      expect(out.mimeType).toBe(mimeType);
      const image = decodeLegacyFormat(format as never, Buffer.from(out.dataBase64, 'base64'));
      expect(image.width).toBe(4);
      expect(image.height).toBe(2);
    }
    // A 32-bit document writes 16-bit SGI by default.
    const sgi = await exportDocumentFormat(doc, 'sgi');
    expect(decodeSgi(Buffer.from(sgi.dataBase64, 'base64')).bitDepth).toBe(16);
    const dpxFloat = await exportDocumentFormat(doc, 'dpx', 90, {}, { bitDepth: 32 });
    expect(decodeDpx(Buffer.from(dpxFloat.dataBase64, 'base64')).linear?.[12]).toBeCloseTo(4, 5);
  }, 60_000);

  test('format registry states write support for all five', () => {
    for (const id of ['cineon', 'dpx', 'pcx', 'sgi', 'iff']) {
      const entry = FORMAT_REGISTRY.find((format) => format.id === id);
      expect(entry?.write).not.toBe('unsupported');
      expect(entry?.notes).toContain('Write');
    }
  });

  test('ffmpeg decodes our DPX/PCX/SGI/IFF writes', async () => {
    if (!(await hasFfmpeg())) return;
    const dir = await mkdtemp(join(tmpdir(), 'dockflow-legacy-write-'));
    try {
      const solid = new Float32Array(8 * 4);
      for (let i = 0; i < 8; i++)
        solid.set(
          [srgbToLinear(128 / 255), srgbToLinear(64 / 255), srgbToLinear(32 / 255), 1],
          i * 4,
        );
      const files: Array<[string, Buffer]> = [
        ['ours.dpx', encodeDpx(4, 2, solid, { bitDepth: 8, dpxTransfer: 'srgb', alpha: false })],
        ['ours.pcx', encodePcx(4, 2, solid, { alpha: false })],
        ['ours.sgi', encodeSgi(4, 2, solid, { alpha: false })],
        ['ours.iff', encodeIff(4, 2, solid, { alpha: false })],
      ];
      for (const [name, bytes] of files) {
        const path = join(dir, name);
        await writeFile(path, bytes);
        const { stdout } = await run(
          'ffmpeg',
          [
            '-hide_banner',
            '-loglevel',
            'error',
            '-y',
            '-i',
            path,
            '-pix_fmt',
            'rgb24',
            '-f',
            'rawvideo',
            '-',
          ],
          { encoding: 'buffer' },
        );
        const raw = stdout as Buffer;
        expect(raw.length).toBe(4 * 2 * 3);
        expect(Math.abs((raw[0] ?? 0) - 128)).toBeLessThanOrEqual(2);
        expect(Math.abs((raw[1] ?? 0) - 64)).toBeLessThanOrEqual(2);
        expect(Math.abs((raw[2] ?? 0) - 32)).toBeLessThanOrEqual(2);
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
