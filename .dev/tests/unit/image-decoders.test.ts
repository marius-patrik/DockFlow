// biome-ignore-all lint/style/useNamingConvention: env var names are the fixture
import {
  describe,
  expect,
  test,
} from 'bun:test';
import { execFile } from 'node:child_process';
import {
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import {
  createDocument,
  exportImage,
  importImage,
} from '../../../packages/server/src/image-core';
import {
  decodeExternalImage,
  decoderBin,
  decoderFidelity,
  decoderPlan,
  exrRawToFloatTiff,
  hdrCicpSamplesToFloatTiff,
  needsExternalDecoder,
  pngBitDepth,
  pngCicp,
} from '../../../packages/server/src/image-decoders';
import {
  appleGainMapHeadroom,
  composeAppleGainMapPixels,
  composeGainMapPixels,
  composeHeicGainMap,
  convertPrimariesToSrgb,
  extractHeifItemData,
  floatTiff,
  floatTiffInfo,
  floatTiffPixels,
  heifBrands,
  parseAppleGainMapXmp,
  parseAppleMakerNoteHeadroom,
  parseExrChromaticities,
  parseGainMapXmp,
  parseTmapMetadata,
  rec709ToLinear,
  srgbToLinear,
} from '../../../packages/server/src/image-hdr';
import {
  decodeImportSource,
  placeIntoDocument,
} from '../../../packages/server/src/image-import';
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
      expect(decoderFidelity(f)?.losses.join(' ')).toContain('float master');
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

describe('HDR remainder: Apple/tmap gain maps, EXR chromaticities, float model', () => {
  const tmapBytes = (multichannel = false) => {
    const channels = multichannel ? 3 : 1;
    const bytes = Buffer.alloc(22 + channels * 40);
    bytes[5] = multichannel ? 0x80 : 0x40;
    const unsigned = (at: number, num: number, den: number) => {
      bytes.writeUInt32BE(num, at);
      bytes.writeUInt32BE(den, at + 4);
    };
    const signed = (at: number, num: number, den: number) => {
      bytes.writeInt32BE(num, at);
      bytes.writeUInt32BE(den, at + 4);
    };
    unsigned(6, 0, 1); // base headroom 0 stops (SDR)
    unsigned(14, 2, 1); // alternate headroom 2 stops
    for (let channel = 0; channel < channels; channel++) {
      const at = 22 + channel * 40;
      signed(at, 0, 1); // gain min 0
      signed(at + 8, 2, 1); // gain max 2 stops
      unsigned(at + 16, 2, 1); // gamma 2
      signed(at + 24, 1, 64);
      signed(at + 32, 1, 64);
    }
    return bytes;
  };

  test('tmap binary metadata parses and gamma unnormalises as sample^(1/gamma)', () => {
    const metadata = parseTmapMetadata(tmapBytes());
    expect(metadata).toMatchObject({
      baseRenditionIsHdr: false,
      gainMapMin: [0],
      gainMapMax: [2],
      gamma: [2],
      hdrCapacityMax: 2,
    });
    expect(parseTmapMetadata(tmapBytes(true)).gainMapMax).toEqual([2, 2, 2]);
    expect(() => parseTmapMetadata(Buffer.alloc(10))).toThrow(/malformed/);
    const badDenominator = tmapBytes();
    badDenominator.writeUInt32BE(0, 10);
    expect(() => parseTmapMetadata(badDenominator)).toThrow(/denominator 0/);
    // Gain sample 0.25 with gamma 2 decodes to 0.5, log2 gain 1: HDR
    // white = (1 + 1/64) * 2 - 1/64.
    const composed = composeGainMapPixels(
      new Float32Array([1, 1, 1, 1]),
      new Float32Array([0.25]),
      1,
      metadata,
    );
    expect(composed[0]).toBeCloseTo((1 + 1 / 64) * 2 - 1 / 64, 6);
  });

  test('HEIF tmap/Exif item data extracts from meta iinf/iloc/idat', () => {
    const box = (type: string, payload: Buffer) => {
      const out = Buffer.alloc(8 + payload.length);
      out.writeUInt32BE(out.length, 0);
      out.write(type, 4, 'ascii');
      payload.copy(out, 8);
      return out;
    };
    const fullbox = (payload: Buffer) => Buffer.concat([Buffer.alloc(4), payload]);
    const infe = (id: number, type: string) => {
      const payload = Buffer.alloc(4 + 2 + 2 + 4 + 1);
      payload.writeUInt32BE(0x02000000, 0); // version 2
      payload.writeUInt16BE(id, 4);
      payload.write(type, 8, 'ascii');
      return box('infe', payload);
    };
    const tmap = tmapBytes();
    const exif = Buffer.from('exif-item-bytes');
    const idatPayload = Buffer.concat([tmap, exif]);
    const ilocEntry = (id: number, offset: number, length: number) => {
      const entry = Buffer.alloc(2 + 2 + 2 + 2 + 4 + 4);
      entry.writeUInt16BE(id, 0);
      entry.writeUInt16BE(1, 2); // construction_method 1 = idat
      entry.writeUInt16BE(1, 6); // extent_count
      entry.writeUInt32BE(offset, 8);
      entry.writeUInt32BE(length, 12);
      return entry;
    };
    const ilocPayload = Buffer.concat([
      Buffer.from([0x44, 0x00]), // offset/length sizes 4/4, base/index 0/0
      Buffer.from([0, 2]), // item_count
      ilocEntry(2, 0, tmap.length),
      ilocEntry(3, tmap.length, exif.length),
    ]);
    const iinfPayload = Buffer.concat([Buffer.from([0, 2]), infe(2, 'tmap'), infe(3, 'Exif')]);
    const meta = box(
      'meta',
      fullbox(
        Buffer.concat([
          box('iinf', fullbox(iinfPayload)),
          box('iloc', Buffer.concat([Buffer.from([1, 0, 0, 0]), ilocPayload])), // iloc version 1
          box('idat', idatPayload),
        ]),
      ),
    );
    const ftyp = box('ftyp', Buffer.from('heic\0\0\0\0heictmap', 'ascii'));
    const file = Buffer.concat([ftyp, meta]);
    expect(heifBrands(file)).toContain('tmap');
    expect(extractHeifItemData(file, 'tmap')).toEqual(tmap);
    expect(extractHeifItemData(file, 'Exif')).toEqual(exif);
    expect(extractHeifItemData(file, 'mime')).toBeNull();
    expect(parseTmapMetadata(extractHeifItemData(file, 'tmap') ?? Buffer.alloc(0)).gamma).toEqual([
      2,
    ]);
  });

  test('Apple MakerNote headroom parses from EXIF and composes', () => {
    expect(appleGainMapHeadroom(2, 1)).toBeCloseTo(4, 6);
    expect(appleGainMapHeadroom(0.5, 0)).toBeCloseTo(2 ** 1.8, 6);
    // MakerNote: Apple header, BE IFD, SRATIONAL tags 33 = 2/1, 48 = 1/1.
    const note = Buffer.alloc(14 + 2 + 24 + 16);
    note.write('Apple iOS\0\0\x01MM', 0, 'ascii');
    note.writeUInt16BE(2, 14);
    const noteEntry = (at: number, tag: number, offset: number, num: number) => {
      note.writeUInt16BE(tag, at);
      note.writeUInt16BE(10, at + 2); // SRATIONAL
      note.writeUInt32BE(1, at + 4);
      note.writeUInt32BE(offset, at + 8);
      note.writeInt32BE(num, offset);
      note.writeInt32BE(1, offset + 4);
    };
    noteEntry(16, 0x0021, 40, 2);
    noteEntry(28, 0x0030, 48, 1);
    // EXIF: little-endian TIFF, IFD0 -> Exif IFD -> MakerNote.
    const exif = Buffer.alloc(8 + 2 + 12 + 4 + 2 + 12 + 4 + note.length);
    exif.write('II', 0, 'ascii');
    exif.writeUInt16LE(42, 2);
    exif.writeUInt32LE(8, 4);
    exif.writeUInt16LE(1, 8);
    exif.writeUInt16LE(0x8769, 10);
    exif.writeUInt16LE(4, 12);
    exif.writeUInt32LE(1, 14);
    exif.writeUInt32LE(26, 18);
    exif.writeUInt16LE(1, 26);
    exif.writeUInt16LE(0x927c, 28);
    exif.writeUInt16LE(7, 30);
    exif.writeUInt32LE(note.length, 32);
    exif.writeUInt32LE(44, 36);
    note.copy(exif, 44);
    expect(parseAppleMakerNoteHeadroom(exif)).toBeCloseTo(4, 6);
    expect(parseAppleMakerNoteHeadroom(Buffer.from('not exif'))).toBeNull();
    expect(parseAppleGainMapXmp('HDRGainMapVersion="1" HDRGainMapHeadroom="3.5"')).toEqual({
      headroom: 3.5,
      version: true,
    });
    // Gain encoded at Rec.709(0.5) linearises back to 0.5; headroom 4
    // scales SDR white by 1 + 3 * 0.5 = 2.5.
    const encoded = 1.099 * 0.5 ** 0.45 - 0.099;
    expect(rec709ToLinear(encoded)).toBeCloseTo(0.5, 6);
    const composed = composeAppleGainMapPixels(
      new Float32Array([1, 1, 1, 1]),
      new Float32Array([encoded]),
      4,
    );
    expect(composed[0]).toBeCloseTo(2.5, 5);
  });

  test('EXR chromaticities parse and convert AP0 to linear sRGB', () => {
    const attr = (name: string, type: string, value: Buffer) => {
      const size = Buffer.alloc(4);
      size.writeInt32LE(value.length, 0);
      return Buffer.concat([Buffer.from(`${name}\0${type}\0`, 'ascii'), size, value]);
    };
    const chrom = Buffer.alloc(32);
    [0.7347, 0.2653, 0, 1, 0.0001, -0.077, 0.32168, 0.33767].forEach((value, i) => {
      chrom.writeFloatLE(value, i * 4);
    });
    const header = Buffer.alloc(8);
    header.writeUInt32LE(20000630, 0);
    header.writeUInt32LE(2, 4);
    const exr = Buffer.concat([
      header,
      attr('chromaticities', 'chromaticities', chrom),
      Buffer.from([0]),
    ]);
    const parsed = parseExrChromaticities(exr);
    expect(parsed?.[0]).toBeCloseTo(0.7347, 6);
    expect(parseExrChromaticities(Buffer.concat([header, Buffer.from([0])]))).toBeNull();
    if (!parsed) throw new Error('chromaticities expected');
    const white = new Float32Array([1, 1, 1, 1]);
    convertPrimariesToSrgb(white, parsed);
    expect(white[0]).toBeCloseTo(1, 5);
    expect(white[1]).toBeCloseTo(1, 5);
    expect(white[2]).toBeCloseTo(1, 5);
    const red = new Float32Array([1, 0, 0, 1]);
    convertPrimariesToSrgb(red, parsed);
    expect(red[0]).toBeCloseTo(2.5217, 3);
    expect(red[1]).toBeCloseTo(-0.2765, 3);
    // The decode path applies the conversion to ffmpeg float planes.
    const raw = Buffer.from(new Float32Array([0, 0, 1, 1]).buffer); // G,B,R,A
    const stderr = '  Stream #0:0: Video: exr, gbrapf32le(unknown/unknown/linear), 1x1, 25 fps';
    const pixels = floatTiffPixels(exrRawToFloatTiff(raw, stderr, exr));
    expect(pixels?.rgba[0]).toBeCloseTo(2.5217, 3);
    expect(decoderFidelity('exr')?.losses.join(' ')).toContain('Bradford-adapted');
    expect(decoderFidelity('heic')?.losses.join(' ')).toContain('tmap item metadata');
  });

  test('float document model: master preserved, preview cache, float TIFF export', async () => {
    const master = floatTiff(2, 1, new Float32Array([4, 0.5, -0.25, 1, 0, 2, 0.25, 0.5]));
    const doc = await importImage('hdr.tiff', master);
    expect(doc.bitDepth).toBe(32);
    expect(doc.layers[0]?.floatTiffBase64).toBe(master.toString('base64'));
    const exported = floatTiffPixels(await exportImage(doc, 'tiff'));
    expect(exported?.rgba[0]).toBeCloseTo(4, 6);
    expect(exported?.rgba[2]).toBeCloseTo(-0.25, 6);
    expect(exported?.rgba[5]).toBeCloseTo(2, 6);
  });

  test('placed EXR lands as float master on a 32-bit document', async () => {
    if (!(await has('ffmpeg'))) return;
    const dir = await mkdtemp(join(tmpdir(), 'dockflow-exr-place-'));
    try {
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
      const bytes = await readFile(join(dir, 'in.exr'));
      const source = await decodeImportSource('photo.exr', bytes);
      expect(source.floatTiff).toBeDefined();
      const doc = await createDocument('placed', 2, 1, { background: 'transparent' });
      const layer = await placeIntoDocument(doc, { name: 'photo.exr', buffer: bytes });
      expect(doc.bitDepth).toBe(32);
      const pixels = floatTiffPixels(Buffer.from(layer.floatTiffBase64 ?? '', 'base64'));
      expect(pixels?.width).toBe(2);
      expect(pixels?.rgba[0]).toBeCloseTo(4, 5);
      expect(pixels?.rgba[2]).toBeCloseTo(-0.25, 5);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 30_000);
});

describe('HDR fidelity: PQ/HLG JPEG XL lands as linear float (row 16)', () => {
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
  const samples = (values: number[]) => {
    const raw = Buffer.alloc(values.length * 2);
    values.forEach((value, i) => {
      raw.writeUInt16LE(value, i * 2);
    });
    return raw;
  };

  test('pngCicp reads the cICP chunk, null when untagged', () => {
    expect(pngCicp(pngWithCicp([9, 16, 0, 1]))).toEqual({
      primaries: 9,
      transfer: 16,
      matrix: 0,
      fullRange: true,
    });
    expect(pngCicp(pngWithCicp(null))).toBeNull();
    expect(pngCicp(Buffer.from('not a png, but long enough to check'))).toBeNull();
    expect(decoderFidelity('jxl')?.losses.join(' ')).toContain('PQ/HLG');
    expect(decoderFidelity('jxl')?.losses.join(' ')).toContain('100 nits = 1.0');
  });

  test('PQ BT.2020 samples linearise at 100 nits = 1.0, white stays white', () => {
    // Grey PQ codes for 1000 nits and 100 nits, full alpha.
    const raw = samples([49270, 49270, 49270, 65535, 33303, 33303, 33303, 65535]);
    const tiff = hdrCicpSamplesToFloatTiff(raw, 2, 1, {
      primaries: 9,
      transfer: 16,
      matrix: 0,
      fullRange: true,
    });
    const pixels = floatTiffPixels(tiff);
    expect(pixels?.width).toBe(2);
    expect(pixels?.rgba[0]).toBeCloseTo(10, 1);
    expect(pixels?.rgba[1]).toBeCloseTo(10, 1);
    expect(pixels?.rgba[2]).toBeCloseTo(10, 1);
    expect(pixels?.rgba[3]).toBe(1);
    expect(pixels?.rgba[4]).toBeCloseTo(1, 2);
  });

  test('HLG samples linearise to scene-linear; unknown coding refuses by name', () => {
    const code = Math.round(0.75 * 65535);
    const tiff = hdrCicpSamplesToFloatTiff(samples([code, code, code, 65535]), 1, 1, {
      primaries: 1,
      transfer: 18,
      matrix: 0,
      fullRange: true,
    });
    // HLG inverse OETF at 0.75: (exp((0.75 - c) / a) + b) / 12.
    expect(floatTiffPixels(tiff)?.rgba[0]).toBeCloseTo(0.265, 3);
    expect(() =>
      hdrCicpSamplesToFloatTiff(samples([0, 0, 0, 65535]), 1, 1, {
        primaries: 4,
        transfer: 16,
        matrix: 0,
        fullRange: true,
      }),
    ).toThrow(/primaries 4 is not opened/);
    expect(() =>
      hdrCicpSamplesToFloatTiff(samples([0, 0, 0, 65535]), 1, 1, {
        primaries: 9,
        transfer: 16,
        matrix: 0,
        fullRange: false,
      }),
    ).toThrow(/limited range is not opened/);
  });

  test('real PQ BT.2020 JXL decodes to float TIFF above SDR white', async () => {
    if (!(await has('ffmpeg'))) return;
    const dir = await mkdtemp(join(tmpdir(), 'dockflow-jxl-pq-'));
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
        '-c:v',
        'libjxl',
        '-distance',
        '0',
        join(dir, 'in.jxl'),
      ]);
      const decoded = await decodeExternalImage('jxl', await readFile(join(dir, 'in.jxl')));
      expect(floatTiffInfo(decoded)).toMatchObject({
        width: 2,
        height: 1,
        bitsPerSample: 32,
        sampleFormat: 3,
      });
      const pixels = floatTiffPixels(decoded);
      expect(pixels?.rgba[0]).toBeCloseTo(10, 1);
      expect(pixels?.rgba[4]).toBeCloseTo(1, 2);
      const source = await decodeImportSource('photo.jxl', await readFile(join(dir, 'in.jxl')));
      expect(source.masterBitDepth).toBe(32);
      expect(source.width).toBe(2);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }, 30_000);
});
