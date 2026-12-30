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
  needsExternalDecoder,
  pngBitDepth,
} from '../../../packages/server/src/image-decoders';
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

  test('HDR fidelity: jxl/exr/raw force 16-bit, heic losses named (PLAN 30)', () => {
    for (const f of ['jxl', 'exr'] as const) {
      const plan = decoderPlan(f);
      expect(plan?.outputBitDepth).toBe(16);
      expect(plan?.args('in', 'out.png')).toContain('rgba64be');
      expect(decoderFidelity(f)?.hdrCapable).toBe(true);
      expect(decoderFidelity(f)?.outputBitDepth).toBe(16);
    }
    expect(decoderPlan('raw')?.outputBitDepth).toBe(16);
    expect(decoderPlan('heic')?.outputBitDepth).toBeNull();
    expect(decoderFidelity('heic')?.losses.join(' ')).toContain('gain-map');
    expect(decoderFidelity('exr')?.losses.join(' ')).toContain('outside 0..1');
    for (const f of ['heic', 'jxl', 'exr', 'raw'])
      expect(decoderFidelity(f)?.losses.join(' ')).toContain('8-bit RGBA');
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

  test('real EXR + JXL decode returns 16-bit PNG when ffmpeg present', async () => {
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
        expect(pngBitDepth(decoded)).toBe(16);
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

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
  });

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
  });
});
