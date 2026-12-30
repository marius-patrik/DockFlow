import { describe, expect, test } from 'bun:test';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  detectFormat,
  FORMAT_REGISTRY,
  formatByExtension,
} from '@dockflow/plugin-image/functions/image-access-formats';
import { parseIccProfile } from '@dockflow/plugin-image/functions/image-colour';
import { classifyBytes } from '@dockflow/plugin-image/functions/image-import';
import { importImage } from '../../../packages/server/src/image-core';
import {
  decodeExternalImage,
  decoderFidelity,
  decoderPlan,
  needsExternalDecoder,
  pngBitDepth,
} from '../../../packages/server/src/image-decoders';
import {
  exportDocumentFormat,
  importDocumentFormat,
} from '../../../packages/server/src/image-formats';
import { srgbToLinear } from '../../../packages/server/src/image-hdr';
import { decodeImportSource } from '../../../packages/server/src/image-import';
import {
  encodeJpeg2000,
  isJpeg2000,
  jpeg2000Resolutions,
} from '../../../packages/server/src/image-jpeg2000';
import { parseJpeg2000Container } from '../../../packages/server/src/image-jpeg2000-boxes';

const run = promisify(execFile);
const hasFfmpegWithOpenJpeg = async (): Promise<boolean> => {
  try {
    const { stdout } = await run('ffmpeg', ['-hide_banner', '-encoders']);
    return /\blibopenjpeg\b/.test(stdout);
  } catch {
    return false;
  }
};

/** 17x11 linear RGBA gradient with varying alpha (odd size on purpose). */
const WIDTH = 17;
const HEIGHT = 11;
const PIXELS = new Float32Array(WIDTH * HEIGHT * 4);
for (let y = 0; y < HEIGHT; y++)
  for (let x = 0; x < WIDTH; x++) {
    const at = (y * WIDTH + x) * 4;
    PIXELS[at] = srgbToLinear((x * 15) / 255);
    PIXELS[at + 1] = srgbToLinear((y * 23) / 255);
    PIXELS[at + 2] = srgbToLinear(((x + y) * 9) / 255);
    PIXELS[at + 3] = 1 - (x % 5) / 10;
  }

async function decodedRgba8(bytes: Buffer): Promise<Buffer> {
  const sharp = (await import('sharp')).default;
  const decoded = await decodeExternalImage('jp2', bytes);
  expect(pngBitDepth(decoded)).toBe(16);
  const { data, info } = await sharp(decoded)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  expect(info.width).toBe(WIDTH);
  expect(info.height).toBe(HEIGHT);
  return data;
}

describe('JPEG 2000 open/write (PLAN 27)', () => {
  test('registry, detection and classification claim JP2/J2K', () => {
    const entry = FORMAT_REGISTRY.find((format) => format.id === 'jp2');
    expect(entry?.read).toBe('partial');
    expect(entry?.write).toBe('partial');
    expect(formatByExtension('jp2')?.id).toBe('jp2');
    expect(formatByExtension('j2k')?.id).toBe('jp2');
    expect(formatByExtension('jpx')?.id).toBe('jp2');
    expect(formatByExtension('jpm')?.id).toBe('jp2');
    const jp2Magic = new Uint8Array([
      0x00, 0x00, 0x00, 0x0c, 0x6a, 0x50, 0x20, 0x20, 0x0d, 0x0a, 0x87, 0x0a, 0, 0,
    ]);
    const j2kMagic = new Uint8Array([0xff, 0x4f, 0xff, 0x51, 0, 0]);
    expect(detectFormat(jp2Magic)).toBe('jp2');
    expect(detectFormat(j2kMagic)).toBe('jp2');
    expect(classifyBytes('photo.jp2', jp2Magic).action).toBe('place');
    expect(needsExternalDecoder('jp2')).toBe(true);
    expect(decoderPlan('jp2')?.tool).toBe('ffmpeg');
    expect(decoderPlan('jp2')?.outputBitDepth).toBe(16);
    expect(decoderFidelity('jp2')?.losses.join(' ')).toContain('JPM compound');
  });

  test('resolution levels fit the tile size libopenjpeg accepts', () => {
    expect(jpeg2000Resolutions(1, 1)).toBe(1);
    expect(jpeg2000Resolutions(17, 11)).toBe(4);
    expect(jpeg2000Resolutions(4096, 4096)).toBe(6);
  });

  test('unsupported write combinations refuse by name', async () => {
    await expect(encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { bitDepth: 12 as never })).rejects.toThrow(
      'JPEG 2000 write bit depth 12',
    );
    await expect(
      encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { lossless: false, compressionRatio: 1 }),
    ).rejects.toThrow('compression ratio 1');
    await expect(encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { resolutions: 6 })).rejects.toThrow(
      'resolutions 6',
    );
    await expect(
      encodeJpeg2000(WIDTH, HEIGHT, PIXELS, {}, { DOCKFLOW_FFMPEG: '/nonexistent/ffmpeg' }),
    ).rejects.toThrow('needs ffmpeg with the libopenjpeg encoder');
  });

  test('lossless 8-bit JP2 round-trips exact pixels and alpha', async () => {
    if (!(await hasFfmpegWithOpenJpeg())) return;
    const encoded = await encodeJpeg2000(WIDTH, HEIGHT, PIXELS);
    expect(isJpeg2000(encoded, 'jp2')).toBe(true);
    const data = await decodedRgba8(encoded);
    // x=1,y=0: sRGB 15, 0, 9 (8 after float32 linearise/encode) at alpha 0.9.
    expect([...data.subarray(4, 8)]).toEqual([15, 0, 8, 229]);
    expect([...data.subarray(0, 4)]).toEqual([0, 0, 0, 255]);
  }, 60_000);

  test('16-bit, no-alpha, J2K and lossy writes decode back', async () => {
    if (!(await hasFfmpegWithOpenJpeg())) return;
    const deep = await encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { bitDepth: 16 });
    expect([...(await decodedRgba8(deep)).subarray(4, 8)]).toEqual([15, 0, 9, 230]);

    const opaque = await encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { alpha: false });
    const opaqueData = await decodedRgba8(opaque);
    expect(opaqueData[7]).toBe(255);
    // Premultiplied over black: 15 * 0.9 in linear, back to sRGB ~14.
    expect(Math.abs((opaqueData[4] ?? 0) - 14)).toBeLessThanOrEqual(1);

    const codestream = await encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { container: 'j2k' });
    expect(isJpeg2000(codestream, 'j2k')).toBe(true);
    expect(detectFormat(codestream)).toBe('jp2');
    expect([...(await decodedRgba8(codestream)).subarray(4, 8)]).toEqual([15, 0, 8, 229]);

    const lossless = await encodeJpeg2000(WIDTH, HEIGHT, PIXELS);
    const lossy = await encodeJpeg2000(WIDTH, HEIGHT, PIXELS, {
      lossless: false,
      compressionRatio: 50,
    });
    expect(lossy.length).toBeLessThan(lossless.length);
    const lossyData = await decodedRgba8(lossy);
    expect(Math.abs((lossyData[4] ?? 0) - 15)).toBeLessThanOrEqual(24);
  }, 60_000);

  test('open, import and place land a 16-bit master', async () => {
    if (!(await hasFfmpegWithOpenJpeg())) return;
    const encoded = await encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { bitDepth: 16 });

    const opened = await importImage('photo.jp2', encoded);
    expect(opened.width).toBe(WIDTH);
    expect(opened.height).toBe(HEIGHT);
    expect(opened.bitDepth).toBe(16);
    expect(opened.layers[0]?.floatMasterBitDepth).toBe(16);
    expect(opened.layers[0]?.floatTiffBase64).toBeTruthy();

    const imported = await importDocumentFormat('photo.j2k', encoded);
    expect(imported.format).toBe('jp2');
    expect(imported.doc.bitDepth).toBe(16);
    expect(imported.doc.layers[0]?.floatTiffBase64).toBeTruthy();

    const source = await decodeImportSource('photo.jp2', encoded);
    expect(source.format).toBe('jp2');
    expect(source.width).toBe(WIDTH);
    expect(source.masterBitDepth).toBe(16);
    expect(source.floatTiff).toBeTruthy();
  }, 60_000);

  test('document export writes JP2/J2K from the float composite', async () => {
    if (!(await hasFfmpegWithOpenJpeg())) return;
    const encoded = await encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { bitDepth: 16 });
    const doc = await importImage('photo.jp2', encoded);

    const jp2 = await exportDocumentFormat(doc, 'jp2');
    expect(jp2.name).toBe('photo.jp2');
    expect(jp2.mimeType).toBe('image/jp2');
    expect(isJpeg2000(Buffer.from(jp2.dataBase64, 'base64'), 'jp2')).toBe(true);

    const j2k = await exportDocumentFormat(doc, 'jp2', 90, {}, {}, { container: 'j2k' });
    expect(j2k.name).toBe('photo.j2k');
    expect(isJpeg2000(Buffer.from(j2k.dataBase64, 'base64'), 'j2k')).toBe(true);
  }, 60_000);
});

describe('JPEG 2000 JPX + colour authoring (PLAN 27)', () => {
  test('unsupported colour/container combinations refuse by name', async () => {
    await expect(
      encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { container: 'jpm' as never }),
    ).rejects.toThrow('JPM compound containers remain');
    await expect(encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { colourSpace: 'cmyk' })).rejects.toThrow(
      'CMYK writes carry no alpha',
    );
    await expect(
      encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { colourSpace: 'sycc', embedProfile: true }),
    ).rejects.toThrow('embedded ICC profile for it is not written');
    await expect(
      encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { container: 'j2k', colourSpace: 'sycc' }),
    ).rejects.toThrow('raw J2K codestreams carry no colour');
    await expect(
      encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { colourSpace: 'adobe-rgb', embedProfile: false }),
    ).rejects.toThrow('need embedProfile');
    await expect(encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { resolutionDpi: 0 })).rejects.toThrow(
      'capture resolution 0 dpi',
    );
    await expect(
      encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { colourSpace: 'cmyk', alpha: false, cmykGcr: 2 }),
    ).rejects.toThrow('grey-component replacement 2');
  });

  test('JPX container carries brand, channel definitions and resolution', async () => {
    if (!(await hasFfmpegWithOpenJpeg())) return;
    const encoded = await encodeJpeg2000(WIDTH, HEIGHT, PIXELS, {
      container: 'jpx',
      resolutionDpi: 300,
    });
    expect(isJpeg2000(encoded, 'jpx')).toBe(true);
    const info = parseJpeg2000Container(encoded);
    expect(info?.brand).toBe('jpx');
    expect(info?.components).toBe(4);
    expect(info?.colour).toEqual({ kind: 'enumerated', value: 16 });
    expect(info?.channels).toContainEqual({ channel: 3, type: 1, association: 0 });
    expect(Math.abs((info?.resolutionDpi ?? 0) - 300)).toBeLessThan(1);
    expect([...(await decodedRgba8(encoded)).subarray(4, 8)]).toEqual([15, 0, 8, 229]);
  }, 60_000);

  test('sYCC and CMYK authoring round-trip through Dockflow colour maths', async () => {
    if (!(await hasFfmpegWithOpenJpeg())) return;
    const sycc = await encodeJpeg2000(WIDTH, HEIGHT, PIXELS, {
      container: 'jpx',
      colourSpace: 'sycc',
      bitDepth: 16,
    });
    expect(parseJpeg2000Container(sycc)?.colour).toEqual({ kind: 'enumerated', value: 18 });
    expect([...(await decodedRgba8(sycc)).subarray(4, 8)]).toEqual([15, 0, 9, 230]);

    const cmyk = await encodeJpeg2000(WIDTH, HEIGHT, PIXELS, {
      colourSpace: 'cmyk',
      alpha: false,
      bitDepth: 16,
    });
    const cmykInfo = parseJpeg2000Container(cmyk);
    expect(cmykInfo?.colour).toEqual({ kind: 'enumerated', value: 12 });
    expect(cmykInfo?.channels.map((channel) => channel.association)).toEqual([1, 2, 3, 4]);
    const cmykData = await decodedRgba8(cmyk);
    // Premultiplied over black at alpha 0.9: 15 in linear back to sRGB ~14.
    expect(Math.abs((cmykData[4] ?? 0) - 14)).toBeLessThanOrEqual(1);
    expect(cmykData[7]).toBe(255);
  }, 60_000);

  test('ICC profile authoring embeds the authored profile and converts pixels', async () => {
    if (!(await hasFfmpegWithOpenJpeg())) return;
    const adobe = await encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { colourSpace: 'adobe-rgb' });
    const info = parseJpeg2000Container(adobe);
    expect(info?.colour?.kind).toBe('icc');
    if (info?.colour?.kind === 'icc') {
      expect(info.colour.method).toBe(2);
      expect(parseIccProfile(info.colour.profile)?.name).toBe('Adobe RGB (1998)');
    }
    // 8-bit gamma-encoded Adobe RGB quantises the dark pixel by one step.
    expect([...(await decodedRgba8(adobe)).subarray(4, 8)]).toEqual([14, 0, 8, 229]);

    const srgbIcc = await encodeJpeg2000(WIDTH, HEIGHT, PIXELS, {
      container: 'jpx',
      embedProfile: true,
      bitDepth: 16,
    });
    const srgbInfo = parseJpeg2000Container(srgbIcc);
    if (srgbInfo?.colour?.kind === 'icc')
      expect(parseIccProfile(srgbInfo.colour.profile)?.name).toBe('sRGB IEC61966-2.1');
    else throw new Error('sRGB ICC colr box missing');
    expect([...(await decodedRgba8(srgbIcc)).subarray(4, 8)]).toEqual([15, 0, 9, 230]);
  }, 60_000);

  test('JPX opens as a 16-bit master; JPM and compositing layers refuse by name', async () => {
    if (!(await hasFfmpegWithOpenJpeg())) return;
    const jpx = await encodeJpeg2000(WIDTH, HEIGHT, PIXELS, {
      container: 'jpx',
      colourSpace: 'sycc',
      bitDepth: 16,
    });
    const opened = await importImage('photo.jpx', jpx);
    expect(opened.bitDepth).toBe(16);
    expect(opened.layers[0]?.floatMasterBitDepth).toBe(16);

    const jpm = Buffer.from(await encodeJpeg2000(WIDTH, HEIGHT, PIXELS));
    jpm.write('jpm ', 20, 'ascii');
    await expect(importDocumentFormat('compound.jpm', jpm)).rejects.toThrow(
      'JPM compound JPEG 2000 containers are not opened yet',
    );

    const codestream = await encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { container: 'j2k' });
    const second = Buffer.alloc(8 + codestream.length);
    second.writeUInt32BE(second.length, 0);
    second.write('jp2c', 4, 'ascii');
    codestream.copy(second, 8);
    const layered = Buffer.concat([jpx, second]);
    expect(parseJpeg2000Container(layered)?.codestreams).toBe(2);
    await expect(decodeExternalImage('jp2', layered)).rejects.toThrow(
      'JPX compositing layers (2 codestreams) are not opened yet',
    );
  }, 60_000);

  test('document export writes JPX and CMYK JP2 with honest names', async () => {
    if (!(await hasFfmpegWithOpenJpeg())) return;
    const encoded = await encodeJpeg2000(WIDTH, HEIGHT, PIXELS, { bitDepth: 16 });
    const doc = await importImage('photo.jp2', encoded);
    const jpx = await exportDocumentFormat(doc, 'jp2', 90, {}, {}, { container: 'jpx' });
    expect(jpx.name).toBe('photo.jpx');
    expect(jpx.mimeType).toBe('image/jpx');
    expect(isJpeg2000(Buffer.from(jpx.dataBase64, 'base64'), 'jpx')).toBe(true);
    const cmyk = await exportDocumentFormat(
      doc,
      'jp2',
      90,
      {},
      {},
      { colourSpace: 'cmyk', alpha: false },
    );
    expect(cmyk.name).toBe('photo.jp2');
    expect(parseJpeg2000Container(Buffer.from(cmyk.dataBase64, 'base64'))?.colour).toEqual({
      kind: 'enumerated',
      value: 12,
    });
  }, 60_000);
});
