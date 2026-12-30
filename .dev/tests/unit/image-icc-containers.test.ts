import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  buildIccProfile,
  embedHeicIcc,
  embedIccInContainer,
  extractHeicIcc,
  extractIccFromContainer,
  normalizeColourPolicy,
  parseIccProfile,
  planProfileOnOpen,
  recognisedIccSpaceId,
  sniffIccContainer,
  stripHeicIcc,
  stripIccFromContainer,
} from '../../../packages/client/src/lib/image-colour';
import {
  exportWithProfile,
  parseProfileFile,
  verifyColour,
} from '../../../packages/server/src/image-colour';
import { createDocument, openPsd, savePsd } from '../../../packages/server/src/image-core';
import {
  exportDocumentFormat,
  importDocumentFormat,
} from '../../../packages/server/src/image-formats';
import {
  embedProfileInFile,
  extractEmbeddedProfileAsync,
  stripProfileFromFile,
} from '../../../packages/server/src/image-icc';
import { loadFilesIntoStack, placeIntoDocument } from '../../../packages/server/src/image-import';

const WIDTH = 8;
const HEIGHT = 6;
const pixels = Buffer.alloc(WIDTH * HEIGHT * 4);
for (let i = 0; i < WIDTH * HEIGHT; i++) {
  pixels[i * 4] = 200;
  pixels[i * 4 + 1] = 40;
  pixels[i * 4 + 2] = 60;
  pixels[i * 4 + 3] = 255;
}
const rawInput = { raw: { width: WIDTH, height: HEIGHT, channels: 4 as const } };

async function encoded(format: 'tiff' | 'webp' | 'avif'): Promise<Buffer> {
  return sharp(pixels, rawInput)[format]().toBuffer();
}

/** Independent decode cross-check through ffmpeg where it exists. */
function ffmpegDecodes(format: string, bytes: Uint8Array): boolean | null {
  const dir = mkdtempSync(join(tmpdir(), 'dockflow-icc-'));
  const path = join(dir, `probe.${format}`);
  writeFileSync(path, bytes);
  const result = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-i', path, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'],
    { maxBuffer: 16 * 1024 * 1024 },
  );
  if (result.error) return null; // no ffmpeg on this host
  return result.status === 0 && result.stdout.length === WIDTH * HEIGHT * 4;
}

describe('ICC containers PSD/TIFF/WebP/AVIF/HEIC/JXL (PLAN 27)', () => {
  test('round-trip profile parse, replace, strip, sharp + ffmpeg cross-check', async () => {
    const profile = buildIccProfile('adobe-rgb');
    for (const format of ['tiff', 'webp', 'avif'] as const) {
      const source = await encoded(format);
      const embedded = embedIccInContainer(format, new Uint8Array(source), profile);
      const extracted = extractIccFromContainer(format, embedded);
      expect(extracted).toEqual(profile);
      expect(parseIccProfile(extracted!)?.name).toBe('Adobe RGB (1998)');
      expect(recognisedIccSpaceId(extracted!)).toBe('adobe-rgb');
      expect(sniffIccContainer(embedded)).toBe(format);
      // libvips independently sees the embedded profile and pixels.
      const meta = await sharp(Buffer.from(embedded)).metadata();
      expect(meta.icc?.length).toBe(profile.length);
      // libvips honours the Adobe profile: stored 200 decodes brighter
      // in sRGB; stripped, the stored values read back as-is.
      const honoured = await sharp(Buffer.from(embedded))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      expect(honoured.info.width).toBe(WIDTH);
      expect(honoured.data[0] ?? 0).toBeGreaterThan(210);
      const stored = await sharp(Buffer.from(stripIccFromContainer(format, embedded)))
        .ensureAlpha()
        .raw()
        .toBuffer();
      expect(Math.abs((stored[0] ?? 0) - 200)).toBeLessThan(24);
      const ffmpeg = ffmpegDecodes(format, embedded);
      if (ffmpeg !== null) expect(ffmpeg).toBe(true);
      // Re-embed replaces; strip removes and the file still decodes.
      const replaced = embedIccInContainer(format, embedded, buildIccProfile('prophoto'));
      expect(parseIccProfile(extractIccFromContainer(format, replaced)!)?.name).toBe(
        'ProPhoto RGB',
      );
      const stripped = stripIccFromContainer(format, embedded);
      expect(extractIccFromContainer(format, stripped)).toBeNull();
      expect((await sharp(Buffer.from(stripped)).metadata()).icc).toBeUndefined();
    }
  }, 60_000);

  test('simple VP8/VP8L WebP gains a VP8X canvas; BigTIFF carries tag 34675', async () => {
    const lossy = await sharp(pixels, rawInput)
      .flatten({ background: '#c8283c' })
      .webp({ quality: 80 })
      .toBuffer();
    const embeddedLossy = embedIccInContainer(
      'webp',
      new Uint8Array(lossy),
      buildIccProfile('display-p3'),
    );
    expect(parseIccProfile(extractIccFromContainer('webp', embeddedLossy)!)?.name).toBe(
      'Display P3',
    );
    expect((await sharp(Buffer.from(embeddedLossy)).metadata()).icc?.length).toBeGreaterThan(0);

    // Hand-built BigTIFF: header + one-entry IFD, no strips.
    const big = new Uint8Array(16 + 8 + 20 + 8);
    const view = new DataView(big.buffer);
    big.set([0x49, 0x49]);
    view.setUint16(2, 43, true);
    view.setUint16(4, 8, true);
    view.setBigUint64(8, 16n, true);
    view.setBigUint64(16, 1n, true);
    view.setUint16(24, 256, true);
    view.setUint16(26, 4, true);
    view.setBigUint64(28, 1n, true);
    view.setBigUint64(36, BigInt(WIDTH), true);
    const embeddedBig = embedIccInContainer('tiff', big, buildIccProfile('srgb'));
    expect(parseIccProfile(extractIccFromContainer('tiff', embeddedBig)!)?.name).toBe(
      'sRGB IEC61966-2.1',
    );
    expect(extractIccFromContainer('tiff', stripIccFromContainer('tiff', embeddedBig))).toBeNull();
  });

  test('PSD/PSB resource 1039 embeds on save and is honoured on open', async () => {
    const doc = await createDocument('icc-psd', WIDTH, HEIGHT, {
      background: 'color',
      backgroundColor: { r: 200, g: 40, b: 60 },
    });
    doc.profile = 'adobe-rgb';
    for (const psb of [false, true]) {
      const saved = await savePsd(doc, { psb });
      const extracted = extractIccFromContainer(psb ? 'psb' : 'psd', new Uint8Array(saved));
      expect(parseIccProfile(extracted!)?.name).toBe('Adobe RGB (1998)');
      const opened = await openPsd(psb ? 'x.psb' : 'x.psd', saved);
      expect(opened.profile).toBe('adobe-rgb');
      expect(opened.embeddedProfileName).toBe('Adobe RGB (1998)');
      expect(opened.layers.length).toBeGreaterThan(0);
    }
    const bare = await savePsd(doc, { embedProfile: false });
    expect(extractIccFromContainer('psd', new Uint8Array(bare))).toBeNull();
  });

  test('export embeds by default, converts space, refuses no-carrier formats by name', async () => {
    const doc = await createDocument('icc-export', WIDTH, HEIGHT, {
      background: 'color',
      backgroundColor: { r: 255, g: 0, b: 0 },
    });
    for (const format of ['psd', 'tiff', 'webp', 'avif'] as const) {
      const out = await exportDocumentFormat(doc, format);
      expect(out.icc).toEqual({ embedded: true, space: 'srgb' });
      const bytes = Buffer.from(out.dataBase64, 'base64');
      expect(parseIccProfile(extractIccFromContainer(format, new Uint8Array(bytes))!)?.name).toBe(
        'sRGB IEC61966-2.1',
      );
      const off = await exportDocumentFormat(doc, format, 90, {}, {}, {}, { embed: false });
      expect(off.icc.embedded).toBe(false);
      expect(
        extractIccFromContainer(format, new Uint8Array(Buffer.from(off.dataBase64, 'base64'))),
      ).toBeNull();
    }
    // Convert-on-export: pixels move to Adobe RGB, profile follows.
    const converted = await exportDocumentFormat(
      doc,
      'tiff',
      90,
      {},
      {},
      {},
      { space: 'adobe-rgb' },
    );
    const convertedBytes = Buffer.from(converted.dataBase64, 'base64');
    expect(
      parseIccProfile(extractIccFromContainer('tiff', new Uint8Array(convertedBytes))!)?.name,
    ).toBe('Adobe RGB (1998)');
    // Stored values are Adobe-space (219 red); honoured decode
    // returns to sRGB 255, proving pixels and profile agree.
    const stored = await sharp(
      Buffer.from(stripIccFromContainer('tiff', new Uint8Array(convertedBytes))),
    )
      .ensureAlpha()
      .raw()
      .toBuffer();
    expect(stored[0]).toBeLessThan(255);
    expect(stored[0]).toBeGreaterThan(180);
    const honoured = await sharp(convertedBytes).ensureAlpha().raw().toBuffer();
    expect(honoured[0]).toBeGreaterThan(245);
    await expect(exportDocumentFormat(doc, 'gif', 90, {}, {}, {}, { embed: true })).rejects.toThrow(
      'ICC profile embed refused for GIF',
    );
    await expect(exportDocumentFormat(doc, 'bmp', 90, {}, {}, {}, { embed: true })).rejects.toThrow(
      'BMP has no ICC profile field',
    );
    // exportWithProfile covers the same carriers and verifies extraction.
    for (const format of ['psd', 'tiff', 'webp', 'avif'] as const) {
      const out = await exportWithProfile(doc, format, 'display-p3');
      expect(out.embeddedName).toBe('Display P3');
      const parsed = await parseProfileFile(out.base64);
      expect(parsed.container).toBe(format);
      expect(parsed.recognisedSpaceId).toBe('display-p3');
    }
  }, 60_000);

  test('open honours use-embedded / convert / assign / discard', async () => {
    const doc = await createDocument('icc-open', WIDTH, HEIGHT, {
      background: 'color',
      backgroundColor: { r: 200, g: 40, b: 60 },
    });
    doc.profile = 'adobe-rgb';
    const exported = await exportDocumentFormat(doc, 'webp');
    const bytes = Buffer.from(exported.dataBase64, 'base64');

    const used = await importDocumentFormat('x.webp', bytes);
    expect(used.doc.profile).toBe('adobe-rgb');
    // Stored Adobe-space values survive open (red ~200, not the
    // brighter sRGB value libvips would produce if it honoured ICC).
    const usedRaw = await sharp(Buffer.from(used.doc.layers[0]!.pngBase64, 'base64'))
      .ensureAlpha()
      .raw()
      .toBuffer();
    expect(Math.abs((usedRaw[0] ?? 0) - 200)).toBeLessThan(16);
    expect(used.profile?.action).toBe('use-embedded');
    expect(used.profile?.mismatch).toBe(true);

    const converted = await importDocumentFormat('x.webp', bytes, {
      profileAction: 'convert',
      workingSpaceId: 'srgb',
    });
    expect(converted.doc.profile).toBe('srgb');
    expect(converted.profile?.note).toContain('Converted from Adobe RGB');
    const convertedRaw = await sharp(Buffer.from(converted.doc.layers[0]!.pngBase64, 'base64'))
      .ensureAlpha()
      .raw()
      .toBuffer();
    expect(convertedRaw[0]).toBeGreaterThan((usedRaw[0] ?? 0) + 12);

    const assigned = await importDocumentFormat('x.webp', bytes, {
      profileAction: 'assign',
      workingSpaceId: 'srgb',
    });
    expect(assigned.doc.profile).toBe('srgb');
    expect(assigned.doc.embeddedProfileName).toBe('Adobe RGB (1998)');

    const discarded = await importDocumentFormat('x.webp', bytes, {
      profileAction: 'discard',
      workingSpaceId: 'srgb',
    });
    expect(discarded.doc.embeddedProfileName).toBeUndefined();

    // PSD opens through importFormat too, profile honoured.
    const psd = await exportDocumentFormat(doc, 'psd');
    const openedPsd = await importDocumentFormat('x.psd', Buffer.from(psd.dataBase64, 'base64'), {
      profileAction: 'convert',
      workingSpaceId: 'srgb',
    });
    expect(openedPsd.format).toBe('psd');
    expect(openedPsd.doc.profile).toBe('srgb');
  }, 60_000);

  test('dialog plan: missing assigns, unrecognised convert refuses by name', () => {
    expect(
      planProfileOnOpen({
        embeddedName: null,
        recognisedSpaceId: null,
        workingSpaceId: 'srgb',
      }).action,
    ).toBe('assign');
    expect(() =>
      planProfileOnOpen({
        embeddedName: 'Custom Press Profile',
        recognisedSpaceId: null,
        workingSpaceId: 'srgb',
        action: 'convert',
      }),
    ).toThrow('not a Dockflow-authored matrix profile');
    const kept = planProfileOnOpen({
      embeddedName: 'Custom Press Profile',
      recognisedSpaceId: null,
      workingSpaceId: 'srgb',
    });
    expect(kept.note).toContain('preserved by name');
    expect(verifyColour().passed).toBe(verifyColour().total);
  });

  test('HEIC colr/prof embed/extract/strip on an ISOBMFF file, sharp cross-check', async () => {
    // No HEVC encoder exists on the host to author a native HEIC, so
    // the fixture is a real sharp AVIF (same ISOBMFF meta/iprp/ipco
    // property mechanism HEIF uses) rebranded to the heic major
    // brand; container surgery and libvips profile visibility are
    // then checked on those exact bytes.
    const avif = await encoded('avif');
    const heic = Buffer.from(avif);
    heic.write('heic', 8, 'latin1');
    const profile = buildIccProfile('adobe-rgb');
    expect(sniffIccContainer(new Uint8Array(heic))).toBe('heic');
    const embedded = embedHeicIcc(new Uint8Array(heic), profile);
    expect(extractHeicIcc(embedded)).toEqual(profile);
    expect(parseIccProfile(extractIccFromContainer('heic', embedded)!)?.name).toBe(
      'Adobe RGB (1998)',
    );
    const meta = await sharp(Buffer.from(embedded)).metadata();
    expect(meta.icc?.length).toBe(profile.length);
    const replaced = embedIccInContainer('heic', embedded, buildIccProfile('display-p3'));
    expect(parseIccProfile(extractIccFromContainer('heic', replaced)!)?.name).toBe('Display P3');
    const stripped = stripHeicIcc(embedded);
    expect(extractIccFromContainer('heic', stripped)).toBeNull();
    expect((await sharp(Buffer.from(stripped)).metadata()).icc).toBeUndefined();
    // Existing-file embed/strip surface covers HEIC too.
    const viaFile = await embedProfileInFile(heic, 'prophoto');
    expect(viaFile.format).toBe('heic');
    expect(viaFile.profileName).toBe('ProPhoto RGB');
    const strippedFile = await stripProfileFromFile(Buffer.from(viaFile.dataBase64, 'base64'));
    expect(strippedFile.format).toBe('heic');
    const parsed = await parseProfileFile(viaFile.dataBase64);
    expect(parsed.container).toBe('heic');
    expect(parsed.recognisedSpaceId).toBe('prophoto');
  }, 60_000);

  test('JPEG XL export embeds codestream ICC; embed/strip round-trip, ffmpeg cross-check', async () => {
    const doc = await createDocument('icc-jxl', WIDTH, HEIGHT, {
      background: 'color',
      backgroundColor: { r: 200, g: 40, b: 60 },
    });
    doc.profile = 'adobe-rgb';
    const out = await exportDocumentFormat(doc, 'jxl');
    expect(out.icc).toEqual({ embedded: true, space: 'adobe-rgb' });
    const bytes = Buffer.from(out.dataBase64, 'base64');
    expect(sniffIccContainer(new Uint8Array(bytes))).toBe('jxl');
    const extracted = await extractEmbeddedProfileAsync('jxl', bytes);
    expect(extracted?.name).toBe('Adobe RGB (1998)');
    expect(extracted?.recognisedSpaceId).toBe('adobe-rgb');
    expect(extracted?.profile.length).toBe(buildIccProfile('adobe-rgb').length);
    const ffmpeg = ffmpegDecodes('jxl', new Uint8Array(bytes));
    if (ffmpeg !== null) expect(ffmpeg).toBe(true);
    // Pure container surgery refuses JXL by name (codestream carrier).
    expect(() =>
      embedIccInContainer('jxl', new Uint8Array(bytes), buildIccProfile('srgb')),
    ).toThrow('codestream metadata');
    // Strip then re-embed a different space on the existing file.
    const stripped = await stripProfileFromFile(bytes);
    expect(stripped.format).toBe('jxl');
    expect(
      await extractEmbeddedProfileAsync('jxl', Buffer.from(stripped.dataBase64, 'base64')),
    ).toBeNull();
    const reembedded = await embedProfileInFile(
      Buffer.from(stripped.dataBase64, 'base64'),
      'display-p3',
    );
    expect(reembedded.profileName).toBe('Display P3');
    const parsed = await parseProfileFile(reembedded.dataBase64);
    expect(parsed.container).toBe('jxl');
    expect(parsed.recognisedSpaceId).toBe('display-p3');
    // Lossy + alpha-off + embed-off options encode and decode.
    const lossy = await exportDocumentFormat(
      doc,
      'jxl',
      90,
      {},
      {},
      {},
      { embed: false },
      { lossless: false, quality: 80, alpha: false },
    );
    expect(lossy.icc.embedded).toBe(false);
    const lossyBytes = Buffer.from(lossy.dataBase64, 'base64');
    expect(await extractEmbeddedProfileAsync('jxl', lossyBytes)).toBeNull();
    const ffmpegLossy = ffmpegDecodes('jxl', new Uint8Array(lossyBytes));
    if (ffmpegLossy !== null) expect(ffmpegLossy).toBe(true);
    // exportWithProfile covers JXL and verifies extraction.
    const withProfile = await exportWithProfile(doc, 'jxl', 'srgb');
    expect(withProfile.embeddedName).toBe('sRGB IEC61966-2.1');
  }, 120_000);

  test('JPEG XL open honours the embedded profile; convert refuses float masters', async () => {
    const doc = await createDocument('icc-jxl-open', WIDTH, HEIGHT, {
      background: 'color',
      backgroundColor: { r: 200, g: 40, b: 60 },
    });
    doc.profile = 'adobe-rgb';
    const out = await exportDocumentFormat(doc, 'jxl');
    const bytes = Buffer.from(out.dataBase64, 'base64');
    const used = await importDocumentFormat('x.jxl', bytes);
    expect(used.format).toBe('jxl');
    expect(used.doc.profile).toBe('adobe-rgb');
    expect(used.doc.bitDepth).toBe(16);
    expect(used.profile?.action).toBe('use-embedded');
    await expect(
      importDocumentFormat('x.jxl', bytes, { profileAction: 'convert', workingSpaceId: 'srgb' }),
    ).rejects.toThrow('float masters');
    const discarded = await importDocumentFormat('x.jxl', bytes, {
      profileAction: 'discard',
      workingSpaceId: 'srgb',
    });
    expect(discarded.doc.profile).toBe('srgb');
    expect(discarded.doc.embeddedProfileName).toBeUndefined();
  }, 120_000);

  test('colour policy drives open: convert, off, ask, missing warning', async () => {
    const doc = await createDocument('icc-policy', WIDTH, HEIGHT, {
      background: 'color',
      backgroundColor: { r: 200, g: 40, b: 60 },
    });
    doc.profile = 'adobe-rgb';
    const exported = await exportDocumentFormat(doc, 'webp');
    const bytes = Buffer.from(exported.dataBase64, 'base64');
    const converted = await importDocumentFormat('x.webp', bytes, {
      workingSpaceId: 'srgb',
      policy: normalizeColourPolicy({ rgb: 'convert', askOnMismatch: false }),
    });
    expect(converted.doc.profile).toBe('srgb');
    expect(converted.profile?.action).toBe('convert');
    expect(converted.profile?.needsDialog).toBe(false);
    const off = await importDocumentFormat('x.webp', bytes, {
      workingSpaceId: 'srgb',
      policy: normalizeColourPolicy({ rgb: 'discard', askOnMismatch: false }),
    });
    expect(off.profile?.action).toBe('discard');
    expect(off.doc.embeddedProfileName).toBeUndefined();
    const asked = await importDocumentFormat('x.webp', bytes, {
      workingSpaceId: 'srgb',
      policy: normalizeColourPolicy({ rgb: 'ask', askOnMismatch: true }),
    });
    expect(asked.profile?.needsDialog).toBe(true);
    expect(asked.profile?.action).toBe('use-embedded');
    // Missing-profile warning reports needsDialog on untagged files.
    const untagged = await exportDocumentFormat(doc, 'webp', 90, {}, {}, {}, { embed: false });
    const missing = await importDocumentFormat(
      'x.webp',
      Buffer.from(untagged.dataBase64, 'base64'),
      { policy: normalizeColourPolicy({ askOnMissing: true }) },
    );
    expect(missing.profile?.missing).toBe(true);
    expect(missing.profile?.needsDialog).toBe(true);
  }, 60_000);

  test('place and load-into-stack honour the profile decision', async () => {
    const source = await createDocument('icc-place-src', WIDTH, HEIGHT, {
      background: 'color',
      backgroundColor: { r: 200, g: 40, b: 60 },
    });
    source.profile = 'adobe-rgb';
    const exported = await exportDocumentFormat(source, 'webp');
    const bytes = Buffer.from(exported.dataBase64, 'base64');
    const layerRed = async (pngBase64: string) => {
      const { data } = await sharp(Buffer.from(pngBase64, 'base64'))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      return data[0] ?? 0;
    };
    // Convert on place: Adobe 200 becomes brighter sRGB in the doc.
    const docConvert = await createDocument('icc-place-convert', WIDTH, HEIGHT, {
      background: 'transparent',
    });
    const converted = await placeIntoDocument(docConvert, {
      name: 'x.webp',
      buffer: bytes,
      profile: { action: 'convert' },
    });
    expect(converted.placed?.profileAssumption).toContain('Converted from Adobe RGB');
    expect(await layerRed(converted.pngBase64)).toBeGreaterThan(212);
    // Assign on place: values unchanged.
    const docAssign = await createDocument('icc-place-assign', WIDTH, HEIGHT, {
      background: 'transparent',
    });
    const assigned = await placeIntoDocument(docAssign, {
      name: 'x.webp',
      buffer: bytes,
      profile: { action: 'assign' },
    });
    expect(assigned.placed?.profileAssumption).toContain('assigned over embedded');
    expect(Math.abs((await layerRed(assigned.pngBase64)) - 200)).toBeLessThan(16);
    // Policy convert without an explicit dialog choice.
    const docPolicy = await createDocument('icc-place-policy', WIDTH, HEIGHT, {
      background: 'transparent',
    });
    const byPolicy = await placeIntoDocument(docPolicy, {
      name: 'x.webp',
      buffer: bytes,
      profile: {
        policy: normalizeColourPolicy({ rgb: 'convert', askOnMismatch: false }),
      },
    });
    expect(await layerRed(byPolicy.pngBase64)).toBeGreaterThan(212);
    // Stack use-embedded: document declares the embedded space.
    const stackUsed = await loadFilesIntoStack([{ name: 'x.webp', buffer: bytes }], {
      profile: { action: 'use-embedded', workingSpaceId: 'srgb' },
    });
    expect(stackUsed.profile).toBe('adobe-rgb');
    expect(stackUsed.embeddedProfileName).toBe('Adobe RGB (1998)');
    // Stack convert: document is the working space, pixels converted.
    const stackConverted = await loadFilesIntoStack([{ name: 'x.webp', buffer: bytes }], {
      profile: { action: 'convert', workingSpaceId: 'srgb' },
    });
    expect(stackConverted.profile).toBe('srgb');
    expect(await layerRed(stackConverted.layers[0]!.pngBase64)).toBeGreaterThan(212);
  }, 60_000);
});
