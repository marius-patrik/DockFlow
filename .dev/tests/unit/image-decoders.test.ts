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
  decoderPlan,
  needsExternalDecoder,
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
