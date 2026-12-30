// biome-ignore-all lint/style/useNamingConvention: env var names are the fixture
import { describe, expect, test } from 'bun:test';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import {
  decodeExternalImage,
  decoderBin,
  decoderFidelity,
  decoderPlan,
  exrRawToFloatTiff,
  needsExternalDecoder,
  pngBitDepth,
} from '../../../packages/server/src/image-decoders';
import {
  composeGainMapPixels,
  composeHeicGainMap,
  floatTiff,
  floatTiffInfo,
  parseGainMapXmp,
  srgbToLinear,
} from '../../../packages/server/src/image-hdr';
import { decodeImportSource } from '../../../packages/server/src/image-import';

const run = promisify(execFile);
const has = async (bin: string) =>
  run(bin, ['-version'])
    .then(() => true)
    .catch(() =>
      run(bin, ['--version'])
        .then(() => true)
        .catch(() => false),
    );

describe('server image decoders (row 56)', () => {
  test('plans cover heic/jxl/exr/raw only, env override named', () => {
    for (const f of ['heic', 'jxl', 'exr', 'raw']) {
      expect(needsExternalDecoder(f)).toBe(true);
      expect(decoderPlan(f)?.envVar).toStartWith('DOCKFLOW_');
    }
    expect(needsExternalDecoder('png')).toBe(false);
    expect(needsExternalDecoder(null)).toBe(false);
  });

  test('bin resolution: env wins, managed tools copy next, PATH last', () => {
    const env = { repoDir: '/srv/dockflow', home: '/home/someone' };
    expect(
      decoderBin('heic', { DOCKFLOW_HEIF_CONVERT: '/opt/heif-convert' }, env, () => false),
    ).toBe('/opt/heif-convert');
    expect(decoderBin('raw', {}, env, (c) => c === '/srv/dockflow/tools/libraw/dcraw_emu')).toBe(
      '/srv/dockflow/tools/libraw/dcraw_emu',
    );
    expect(decoderBin('jxl', {}, env, () => false)).toBe('ffmpeg');
  });

  test('HDR fidelity: jxl 16-bit, exr float, heic gain-map named (PLAN 27)', () => {
    expect(decoderPlan('jxl')?.outputBitDepth).toBe(16);
    expect(decoderPlan('jxl')?.args('in', 'out.png')).toContain('rgba64be');
    expect(decoderPlan('exr')?.outputBitDepth).toBe(32);
    expect(decoderPlan('exr')?.args('in', 'out.raw')).toContain('gbrapf32le');
    expect(decoderFidelity('exr')?.outputBitDepth).toBe(32);
    expect(decoderFidelity('exr')?.losses.join(' ')).toContain('outside 0..1 are preserved');
    expect(decoderPlan('raw')?.outputBitDepth).toBe(16);
    expect(decoderPlan('heic')?.outputBitDepth).toBeNull();
    expect(decoderPlan('heic')?.args('in', 'out.png')).toContain('--with-aux');
    expect(decoderFidelity('heic')?.losses.join(' ')).toContain('compose to linear float TIFF');
    expect(decoderFidelity('heic')?.losses.join(' ')).toContain('MakerNote');
    for (const f of ['heic', 'jxl', 'exr', 'raw']) {
      expect(decoderFidelity(f)?.hdrCapable).toBe(true);
      expect(decoderFidelity(f)?.losses.join(' ')).toContain('8-bit RGBA');
    }
    expect(decoderFidelity('png')).toBeNull();
  });

  test('pngBitDepth reads the IHDR depth byte, rejects non-PNG', () => {
    const header = Buffer.alloc(26);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(header);
    header.write('IHDR', 12, 'ascii');
    header[24] = 16;
    expect(pngBitDepth(header)).toBe(16);
    header[24] = 8;
    expect(pngBitDepth(header)).toBe(8);
    expect(pngBitDepth(Buffer.from('not a png, but long enough to check'))).toBeNull();
    expect(pngBitDepth(Buffer.from([0x89, 0x50]))).toBeNull();
  });
});

describe('HDR fidelity: EXR float + HEIC gain map (PLAN 27)', () => {
  test('float TIFF round-trips values outside 0..1 and sharp reads it', async () => {
    const tiff = floatTiff(2, 1, new Float32Array([4, 0.5, -0.25, 1, 0, 2, 0.25, 0.5]));
    const info = floatTiffInfo(tiff);
    expect(info).toMatchObject({ width: 2, height: 1, bitsPerSample: 32, sampleFormat: 3 });
    const strip = new Float32Array(tiff.buffer, tiff.byteOffset + (info?.stripOffset ?? 0), 8);
    expect([...strip]).toEqual([4, 0.5, -0.25, 1, 0, 2, 0.25, 0.5]);
    const meta = await sharp(tiff).metadata();
    expect(meta.format).toBe('tiff');
    expect(meta.depth).toBe('float');
    expect(meta.width).toBe(2);
    expect(floatTiffInfo(Buffer.from('not a tiff at all'))).toBeNull();
  });

  test('EXR raw float planes deinterleave G,B,R,A and refuse shape mismatch', () => {
    // 1x1 gbrapf32le: G=0.5, B=-0.25, R=4, A=1.
    const raw = Buffer.from(new Float32Array([0.5, -0.25, 4, 1]).buffer);
    const stderr = '  Stream #0:0: Video: exr, gbrapf32le(unknown/unknown/linear), 1x1, 25 fps';
    const info = floatTiffInfo(exrRawToFloatTiff(raw, stderr));
    expect(info?.sampleFormat).toBe(3);
    expect(() => exrRawToFloatTiff(raw, 'no stream line')).toThrow(/no stream dimensions/);
    expect(() => exrRawToFloatTiff(raw.subarray(0, 8), stderr)).toThrow(/expected 16/);
  });

  test('gain-map XMP parses, composition applies ISO 21496-1 math', () => {
    const xmp =
      '<rdf:Description hdrgm:Version="1.0" hdrgm:BaseRenditionIsHDR="False" ' +
      'hdrgm:GainMapMin="0" hdrgm:GainMapMax="2" hdrgm:Gamma="1" ' +
      'hdrgm:OffsetSDR="0.015625" hdrgm:OffsetHDR="0.015625" ' +
      'hdrgm:HDRCapacityMin="0" hdrgm:HDRCapacityMax="2"/>';
    const metadata = parseGainMapXmp(xmp);
    expect(metadata?.baseRenditionIsHdr).toBe(false);
    expect(metadata?.gainMapMax).toEqual([2]);
    expect(parseGainMapXmp('<x:xmpmeta/>')).toBeNull();
    expect(() => parseGainMapXmp('hdrgm:GainMapMax="wide"')).toThrow(/GainMapMax/);
    if (!metadata) throw new Error('metadata expected');
    // Gain 1 with GainMapMax 2 stops: HDR = (linear + 1/64) * 4 - 1/64.
    const composed = composeGainMapPixels(
      new Float32Array([1, 0.5, 0, 0.75]),
      new Float32Array([1]),
      1,
      metadata,
    );
    expect(composed[0]).toBeCloseTo((1 + 1 / 64) * 4 - 1 / 64, 6);
    expect(composed[1]).toBeCloseTo((srgbToLinear(0.5) + 1 / 64) * 4 - 1 / 64, 6);
    expect(composed[3]).toBe(0.75);
    // Gain 0 with GainMapMin 0 reproduces the SDR linear value.
    const identity = composeGainMapPixels(
      new Float32Array([0.5, 0.5, 0.5, 1]),
      new Float32Array([0]),
      1,
      metadata,
    );
    expect(identity[0]).toBeCloseTo(srgbToLinear(0.5), 6);
  });

  test('HEIC gain-map composition produces float TIFF above SDR white', async () => {
    const base = await sharp({
      create: { width: 4, height: 2, channels: 4, background: { r: 255, g: 128, b: 0, alpha: 1 } },
    })
      .png()
      .toBuffer();
    // Half-size gain map at full gain, as HEIC gain maps ship.
    const gain = await sharp({
      create: { width: 2, height: 1, channels: 3, background: { r: 255, g: 255, b: 255 } },
    })
      .png()
      .toBuffer();
    const metadata = parseGainMapXmp(
      'hdrgm:GainMapMin="0" hdrgm:GainMapMax="2" hdrgm:Gamma="1" ' +
        'hdrgm:OffsetSDR="0.015625" hdrgm:OffsetHDR="0.015625"',
    );
    if (!metadata) throw new Error('metadata expected');
    const composed = await composeHeicGainMap(base, gain, metadata);
    const info = floatTiffInfo(composed);
    expect(info).toMatchObject({ width: 4, height: 2, bitsPerSample: 32, sampleFormat: 3 });
    const strip = new Float32Array(
      composed.buffer,
      composed.byteOffset + (info?.stripOffset ?? 0),
      4,
    );
    expect(strip[0]).toBeGreaterThan(4);
    expect((await sharp(composed).metadata()).depth).toBe('float');
  });

  test('real EXR float + JXL 16-bit decode when ffmpeg present', async () => {
    if (!(await has('ffmpeg'))) return;
    const dir = await mkdtemp(join(tmpdir(), 'dockflow-hdr-test-'));
    try {
      const png = await sharp({
        create: {
          width: 8,
          height: 6,
          channels: 4,
          background: { r: 10, g: 120, b: 200, alpha: 1 },
        },
      })
        .png()
        .toBuffer();
      await writeFile(join(dir, 'in.png'), png);
      for (const ext of ['exr', 'jxl'] as const) {
        await run('ffmpeg', [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-i',
          join(dir, 'in.png'),
          join(dir, `in.${ext}`),
        ]);
        const decoded = await decodeExternalImage(ext, await readFile(join(dir, `in.${ext}`)));
        if (ext === 'jxl') expect(pngBitDepth(decoded)).toBe(16);
        else expect(floatTiffInfo(decoded)).toMatchObject({ bitsPerSample: 32, sampleFormat: 3 });
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 30_000);

  test('real EXR values outside 0..1 survive decode into float TIFF', async () => {
    if (!(await has('ffmpeg'))) return;
    const dir = await mkdtemp(join(tmpdir(), 'dockflow-exr-float-'));
    try {
      // 2x1 gbrapf32le planes: G=0.5, B=-0.25, R=4, A=1 per pixel.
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
        '-frames:v',
        '1',
        join(dir, 'in.exr'),
      ]);
      const decoded = await decodeExternalImage('exr', await readFile(join(dir, 'in.exr')));
      const info = floatTiffInfo(decoded);
      expect(info).toMatchObject({ width: 2, height: 1, bitsPerSample: 32, sampleFormat: 3 });
      const strip = new Float32Array(
        decoded.buffer,
        decoded.byteOffset + (info?.stripOffset ?? 0),
        8,
      );
      expect([...strip]).toEqual([4, 0.5, -0.25, 1, 4, 0.5, -0.25, 1]);
      const source = await decodeImportSource('photo.exr', await readFile(join(dir, 'in.exr')));
      expect(source.width).toBe(2);
      expect(source.height).toBe(1);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 30_000);

  test('missing tool fails plainly, never fakes', async () => {
    await expect(
      decodeExternalImage('heic', Buffer.from('x'), {
        DOCKFLOW_HEIF_CONVERT: '/nonexistent/heif-convert',
      }),
    ).rejects.toThrow(/heif-convert.*not installed/);
  });

  test('real EXR + JXL decode through ffmpeg when present', async () => {
    if (!(await has('ffmpeg'))) return;
    const dir = await mkdtemp(join(tmpdir(), 'dockflow-decode-test-'));
    try {
      const png = await sharp({
        create: {
          width: 8,
          height: 6,
          channels: 4,
          background: { r: 10, g: 120, b: 200, alpha: 1 },
        },
      })
        .png()
        .toBuffer();
      await writeFile(join(dir, 'in.png'), png);
      for (const ext of ['exr', 'jxl'] as const) {
        await run('ffmpeg', [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-i',
          join(dir, 'in.png'),
          join(dir, `in.${ext}`),
        ]);
        const bytes = await readFile(join(dir, `in.${ext}`));
        const source = await decodeImportSource(`photo.${ext}`, bytes);
        expect(source.format).toBe(ext);
        expect(source.width).toBe(8);
        expect(source.height).toBe(6);
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 30_000);

  test('real HEIC decode through libheif when present', async () => {
    if (!(await has('heif-enc')) || !(await has('heif-convert'))) return;
    const dir = await mkdtemp(join(tmpdir(), 'dockflow-heic-test-'));
    try {
      const png = await sharp({
        create: {
          width: 8,
          height: 6,
          channels: 4,
          background: { r: 200, g: 40, b: 40, alpha: 1 },
        },
      })
        .png()
        .toBuffer();
      await writeFile(join(dir, 'in.png'), png);
      try {
        await run('heif-enc', [join(dir, 'in.png'), '-o', join(dir, 'in.heic')]);
      } catch {
        return; // no HEVC encoder on this host; decode path covered by plan + missing-tool tests
      }
      const bytes = await readFile(join(dir, 'in.heic'));
      const source = await decodeImportSource('photo.heic', bytes);
      expect(source.format).toBe('heic');
      expect(source.width).toBe(8);
      expect(source.height).toBe(6);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
