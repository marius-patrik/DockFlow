import { describe, expect, test } from 'bun:test';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { deflateSync } from 'node:zlib';
import {
  embedJxlIcc,
  encodeJxlFromPng,
  extractJxlIcc,
  pngHdrTransfer,
  stripJxlIcc,
} from '../../../packages/server/src/image-jxl';
import { buildIccProfile, embedPngIcc } from '../../../plugins/image/functions/image-colour';

const run = promisify(execFile);

/** True when ffmpeg with the libjxl encoder is on this host. */
const hasLibjxl = async () =>
  run('ffmpeg', ['-hide_banner', '-encoders'])
    .then(({ stdout }) => stdout.includes('libjxl'))
    .catch(() => false);

const pngWithCicp = (cicp: [number, number, number, number] | null) => {
  const chunk = (type: string, data: Buffer) => {
    const out = Buffer.alloc(12 + data.length);
    out.writeUInt32BE(data.length, 0);
    out.write(type, 4, 'ascii');
    data.copy(out, 8);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 16;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    ...(cicp ? [chunk('cICP', Buffer.from(cicp))] : []),
    chunk('IDAT', Buffer.alloc(0)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
};

/** Real 2x1 BT.2020 JPEG XL with the given HDR transfer, via ffmpeg/libjxl. */
async function hdrJxl(dir: string, transfer: 'smpte2084' | 'arib-std-b67'): Promise<Buffer> {
  const raw = Buffer.alloc(16);
  [49270, 49270, 49270, 65535, 33303, 33303, 33303, 65535].forEach((value, i) => {
    raw.writeUInt16BE(value, i * 2);
  });
  await writeFile(join(dir, 'in.raw'), raw);
  await run('ffmpeg', [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'rgba64be',
    '-s',
    '2x1',
    '-color_primaries',
    'bt2020',
    '-color_trc',
    transfer,
    '-colorspace',
    'bt2020nc',
    '-i',
    join(dir, 'in.raw'),
    '-frames:v',
    '1',
    '-c:v',
    'libjxl',
    '-distance',
    '0',
    join(dir, 'in.jxl'),
  ]);
  return readFile(join(dir, 'in.jxl'));
}

describe('JPEG XL HDR ICC guard (row 16)', () => {
  test('pngHdrTransfer names PQ/HLG cICP coding, null for SDR and non-PNG', () => {
    expect(pngHdrTransfer(pngWithCicp([9, 16, 0, 1]))).toBe('PQ');
    expect(pngHdrTransfer(pngWithCicp([9, 18, 0, 1]))).toBe('HLG');
    expect(pngHdrTransfer(pngWithCicp([1, 13, 0, 1]))).toBeNull();
    expect(pngHdrTransfer(pngWithCicp(null))).toBeNull();
    expect(pngHdrTransfer(Buffer.from('not a png, but long enough to check'))).toBeNull();
  });

  test('PQ and HLG JPEG XL refuse ICC embed by name; strip and extract stay truthful', async () => {
    if (!(await hasLibjxl())) return;
    const dir = await mkdtemp(join(tmpdir(), 'dockflow-jxl-hdr-icc-'));
    try {
      const profile = buildIccProfile('srgb');
      for (const transfer of ['smpte2084', 'arib-std-b67'] as const) {
        const jxl = await hdrJxl(dir, transfer);
        // The decoder lands PQ/HLG JPEG XL as a linear float master,
        // losing which transfer it was, so the refusal names PQ/HLG
        // jointly rather than guessing one.
        await expect(embedJxlIcc(jxl, profile, 'sRGB')).rejects.toThrow(
          /JPEG XL ICC embed refused: this PQ\/HLG HDR image decodes to a linear float master/,
        );
        // No profile rides alongside the cICP coding, so strip is a
        // byte-identical no-op and extract reports no profile.
        expect(await stripJxlIcc(jxl)).toEqual(jxl);
        expect(await extractJxlIcc(jxl)).toBeNull();
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 60_000);

  test('HDR PNG encodes keeping PQ signalling; adding an ICC profile refuses by name', async () => {
    if (!(await hasLibjxl())) return;
    const dir = await mkdtemp(join(tmpdir(), 'dockflow-jxl-hdr-encode-'));
    try {
      const raw = Buffer.alloc(16);
      [49270, 49270, 49270, 65535, 33303, 33303, 33303, 65535].forEach((value, i) => {
        raw.writeUInt16BE(value, i * 2);
      });
      await writeFile(join(dir, 'in.raw'), raw);
      await run('ffmpeg', [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgba64be',
        '-s',
        '2x1',
        '-color_primaries',
        'bt2020',
        '-color_trc',
        'smpte2084',
        '-colorspace',
        'bt2020nc',
        '-i',
        join(dir, 'in.raw'),
        '-frames:v',
        '1',
        '-pix_fmt',
        'rgba64be',
        join(dir, 'in.png'),
      ]);
      const png = await readFile(join(dir, 'in.png'));
      expect(pngHdrTransfer(png)).toBe('PQ');

      const jxl = await encodeJxlFromPng(png, { lossless: true });
      await writeFile(join(dir, 'out.jxl'), jxl);
      await run('ffmpeg', [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        join(dir, 'out.jxl'),
        '-frames:v',
        '1',
        '-pix_fmt',
        'rgba64be',
        join(dir, 'out.png'),
      ]);
      expect(pngHdrTransfer(await readFile(join(dir, 'out.png')))).toBe('PQ');

      const tagged = Buffer.from(
        embedPngIcc(
          new Uint8Array(png),
          'sRGB',
          new Uint8Array(deflateSync(Buffer.from(buildIccProfile('srgb')))),
        ),
      );
      await expect(encodeJxlFromPng(tagged, { lossless: true })).rejects.toThrow(
        /ICC encode refused: this is a PQ HDR image/,
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 60_000);

  test('SDR JPEG XL still embeds and extracts the exact profile', async () => {
    if (!(await hasLibjxl())) return;
    const dir = await mkdtemp(join(tmpdir(), 'dockflow-jxl-sdr-icc-'));
    try {
      await writeFile(join(dir, 'in.raw'), Buffer.from([200, 40, 60, 255, 20, 90, 160, 255]));
      await run('ffmpeg', [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgba',
        '-s',
        '2x1',
        '-i',
        join(dir, 'in.raw'),
        '-frames:v',
        '1',
        join(dir, 'in.png'),
      ]);
      const png = await readFile(join(dir, 'in.png'));
      expect(pngHdrTransfer(png)).toBeNull();
      const jxl = await encodeJxlFromPng(png, { lossless: true });
      const profile = buildIccProfile('adobe-rgb');
      const embedded = await embedJxlIcc(jxl, profile, 'Adobe RGB (1998)');
      expect(await extractJxlIcc(embedded)).toEqual(profile);
      const stripped = await stripJxlIcc(embedded);
      expect(await extractJxlIcc(stripped)).toBeNull();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
