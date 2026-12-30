import { describe, expect, test } from 'bun:test';
import {
  applyIccLut,
  assembleIccProfile,
  buildAuthoredIccProfile,
  buildCmykIccProfile,
  buildGrayIccProfile,
  convertChannelsFromProfile,
  convertRgbToProfileChannels,
  embedIccInContainer,
  extractIccFromContainer,
  parseIccLut,
  parseIccProfile,
  planProfileOnOpen,
  recognisedIccProfile,
} from '@dockflow/plugin-image/functions/image-colour';
import sharp from 'sharp';
import { exportWithProfile, parseProfileFile } from '../../../packages/server/src/image-colour';
import { createDocument } from '../../../packages/server/src/image-core';
import { importDocumentFormat } from '../../../packages/server/src/image-formats';
import { embedProfileInFile } from '../../../packages/server/src/image-icc';

const ascii = (bytes: Uint8Array, at: number, length: number) =>
  String.fromCharCode(...bytes.slice(at, at + length));
const u32 = (bytes: Uint8Array, at: number) =>
  (((bytes[at] ?? 0) << 24) |
    ((bytes[at + 1] ?? 0) << 16) |
    ((bytes[at + 2] ?? 0) << 8) |
    (bytes[at + 3] ?? 0)) >>>
  0;
const s15 = (bytes: Uint8Array, at: number) => {
  const v = u32(bytes, at);
  return (v > 0x7fffffff ? v - 0x100000000 : v) / 65536;
};

describe('authored CMYK/gray ICC profiles + LUT conversion (PLAN 27)', () => {
  test('header: platform at 40, intent at 64, D50 illuminant at 68', () => {
    for (const bytes of [
      buildCmykIccProfile('dockflow-cmyk-coated'),
      buildCmykIccProfile('dockflow-cmyk-uncoated', { lutType: 'mAB', intent: 0 }),
      buildGrayIccProfile('dockflow-gray-gamma'),
      buildGrayIccProfile('dockflow-gray-dotgain', { lutType: 'mAB', intent: 3, platform: 'MSFT' }),
    ]) {
      expect(ascii(bytes, 36, 4)).toBe('acsp');
      expect(s15(bytes, 68)).toBeCloseTo(0.9642, 3);
      expect(s15(bytes, 72)).toBeCloseTo(1, 3);
      expect(s15(bytes, 76)).toBeCloseTo(0.8249, 3);
      expect(u32(bytes, 0)).toBe(bytes.length);
    }
    const cmyk = buildCmykIccProfile('dockflow-cmyk-coated');
    expect(ascii(cmyk, 40, 4)).toBe('APPL');
    expect(u32(cmyk, 64)).toBe(1);
    const custom = buildGrayIccProfile('dockflow-gray-dotgain', {
      lutType: 'mAB',
      intent: 3,
      platform: 'MSFT',
    });
    expect(ascii(custom, 40, 4)).toBe('MSFT');
    expect(u32(custom, 64)).toBe(3);
    expect(parseIccProfile(custom)?.platform).toBe('MSFT');
    expect(parseIccProfile(custom)?.renderingIntent).toBe(3);
  });

  test('CMYK profile structure, LUT tags and recognition', () => {
    for (const lutType of ['mft2', 'mAB'] as const) {
      const bytes = buildCmykIccProfile('dockflow-cmyk-coated', { lutType });
      const parsed = parseIccProfile(bytes);
      expect(parsed?.name).toBe('Dockflow CMYK Coated');
      expect(parsed?.deviceClass).toBe('prtr');
      expect(parsed?.colourSpace).toBe('CMYK');
      expect(parsed?.pcs).toBe('Lab');
      expect(parsed?.lutTags).toEqual(['A2B0', 'A2B1', 'A2B2', 'B2A0', 'B2A1', 'B2A2']);
      expect(parsed?.whitePoint?.[1]).toBeCloseTo(0.97, 2);
      expect(parseIccLut(bytes, 'A2B0')).toMatchObject({
        type: lutType === 'mAB' ? 'mAB' : 'mft2',
        inputChannels: 4,
        outputChannels: 3,
        gridPoints: [9, 9, 9, 9],
      });
      expect(parseIccLut(bytes, 'B2A0')).toMatchObject({
        type: lutType === 'mAB' ? 'mBA' : 'mft2',
        inputChannels: 3,
        outputChannels: 4,
      });
      expect(recognisedIccProfile(bytes)).toEqual({
        kind: 'cmyk',
        id: 'dockflow-cmyk-coated',
        name: 'Dockflow CMYK Coated',
      });
    }
  });

  test('gray profile structure, kTRC and recognition', () => {
    for (const lutType of ['mft2', 'mAB'] as const) {
      const bytes = buildGrayIccProfile('dockflow-gray-gamma', { lutType });
      const parsed = parseIccProfile(bytes);
      expect(parsed?.name).toBe('Dockflow Gray Gamma 2.2');
      expect(parsed?.deviceClass).toBe('mntr');
      expect(parsed?.colourSpace).toBe('GRAY');
      expect(parsed?.pcs).toBe('XYZ');
      expect(parsed?.tags).toContain('kTRC');
      expect(parseIccLut(bytes, 'A2B0')).toMatchObject({ inputChannels: 1, outputChannels: 3 });
      expect(recognisedIccProfile(bytes)?.kind).toBe('gray');
    }
  });

  test('CMYK conversion round-trips and mAB agrees with mft2', () => {
    const mft2 = buildCmykIccProfile('dockflow-cmyk-coated');
    const mab = buildCmykIccProfile('dockflow-cmyk-coated', { lutType: 'mAB' });
    // Reference cross-check (PIL/lcms, 2026-12-30): lcms reads both
    // encodings and converts CMYK 100,50,0,20 to RGB 115,162,221
    // (mft2) / 112,161,221 (mAB); Dockflow's gamma-2.2 sRGB model
    // lands within 8 of that, and separates RGB 108,161,225 to
    // within 14 of lcms's 120,53,2,16.
    const rgb = convertChannelsFromProfile(mft2, [100, 50, 0, 20], 'srgb');
    expect(Math.abs(rgb[0] - 115)).toBeLessThanOrEqual(8);
    expect(Math.abs(rgb[1] - 162)).toBeLessThanOrEqual(8);
    expect(Math.abs(rgb[2] - 221)).toBeLessThanOrEqual(8);
    const mabRgb = convertChannelsFromProfile(mab, [100, 50, 0, 20], 'srgb');
    mabRgb.forEach((v, i) => {
      expect(Math.abs(v - (rgb[i] ?? 0))).toBeLessThanOrEqual(2);
    });
    const separation = convertRgbToProfileChannels(mft2, [108, 161, 225], 'srgb');
    expect(Math.abs(separation[0]! - 120)).toBeLessThanOrEqual(14);
    expect(Math.abs(separation[1]! - 53)).toBeLessThanOrEqual(4);
    expect(Math.abs(separation[3]! - 16)).toBeLessThanOrEqual(4);
    for (const sample of [
      [108, 161, 225],
      [33, 67, 198],
      [128, 128, 128],
      [240, 230, 210],
    ] as const) {
      const cmyk = convertRgbToProfileChannels(mft2, [...sample], 'srgb');
      const back = convertChannelsFromProfile(mft2, cmyk, 'srgb');
      back.forEach((v, i) => {
        expect(Math.abs(v - (sample[i] ?? 0))).toBeLessThanOrEqual(6);
      });
    }
    // Paper white: relative adapts to D50 white, absolute keeps paper.
    expect(convertChannelsFromProfile(mft2, [0, 0, 0, 0], 'srgb', 'relative')).toEqual([
      255, 255, 255,
    ]);
    const absolute = convertChannelsFromProfile(mft2, [0, 0, 0, 0], 'srgb', 'absolute');
    expect(absolute[1]).toBeLessThan(255);
    expect(convertChannelsFromProfile(mft2, [0, 0, 0, 255], 'srgb')).toEqual([0, 0, 0]);
  });

  test('gray conversion round-trips; dot gain lightens midtones', () => {
    const gamma = buildGrayIccProfile('dockflow-gray-gamma');
    const mab = buildGrayIccProfile('dockflow-gray-gamma', { lutType: 'mAB' });
    // lcms cross-check: ink 128 -> RGB 128, RGB 127 -> ink 129.
    expect(Math.abs(convertChannelsFromProfile(gamma, [128], 'srgb')[0] - 128)).toBeLessThanOrEqual(
      2,
    );
    expect(
      Math.abs(convertRgbToProfileChannels(gamma, [127, 127, 127], 'srgb')[0]! - 129),
    ).toBeLessThanOrEqual(2);
    for (const ink of [0, 32, 64, 128, 192, 255]) {
      const rgb = convertChannelsFromProfile(gamma, [ink], 'srgb');
      expect(rgb[0]).toBe(rgb[1]);
      expect(rgb[1]).toBe(rgb[2]);
      const back = convertRgbToProfileChannels(gamma, rgb, 'srgb');
      expect(Math.abs(back[0]! - ink)).toBeLessThanOrEqual(3);
      const mabRgb = convertChannelsFromProfile(mab, [ink], 'srgb');
      expect(Math.abs(mabRgb[0] - rgb[0])).toBeLessThanOrEqual(2);
    }
    const dotGain = buildGrayIccProfile('dockflow-gray-dotgain');
    expect(convertChannelsFromProfile(dotGain, [128], 'srgb')[0]).toBeGreaterThan(
      convertChannelsFromProfile(gamma, [128], 'srgb')[0],
    );
  });

  test('build options are configurable: dot gain, ink limit, gamma, grid', () => {
    const plain = buildCmykIccProfile('dockflow-cmyk-coated', { dotGain: 0 });
    const gained = buildCmykIccProfile('dockflow-cmyk-coated', { dotGain: 0.3 });
    expect(convertChannelsFromProfile(gained, [128, 0, 0, 0], 'srgb')[0]).toBeLessThan(
      convertChannelsFromProfile(plain, [128, 0, 0, 0], 'srgb')[0],
    );
    const limited = buildCmykIccProfile('dockflow-cmyk-coated', { inkLimit: 1.2, gcr: 0 });
    const separation = convertRgbToProfileChannels(limited, [20, 10, 60], 'srgb');
    expect(separation.reduce((n, v) => n + v, 0)).toBeLessThanOrEqual(1.2 * 255 + 12);
    const gamma1 = buildGrayIccProfile('dockflow-gray-gamma', { gamma: 1 });
    const gamma22 = buildGrayIccProfile('dockflow-gray-gamma');
    expect(convertChannelsFromProfile(gamma1, [128], 'srgb')[0]).toBeGreaterThan(
      convertChannelsFromProfile(gamma22, [128], 'srgb')[0],
    );
    const coarse = buildCmykIccProfile('dockflow-cmyk-coated', { gridPoints: 5 });
    expect(parseIccLut(coarse, 'A2B0')?.gridPoints).toEqual([5, 5, 5, 5]);
  });

  test('unknown profiles refuse conversion by name', () => {
    const authored = buildCmykIccProfile('dockflow-cmyk-coated');
    const renamed = new Uint8Array(authored);
    const nameAt = Buffer.from(authored).indexOf('Dockflow CMYK Coated');
    renamed.set(new TextEncoder().encode('Custom Press Profile'), nameAt);
    expect(parseIccProfile(renamed)?.name).toBe('Custom Press Profile');
    expect(recognisedIccProfile(renamed)).toBeNull();
    expect(() => convertChannelsFromProfile(renamed, [0, 0, 0, 0], 'srgb')).toThrow(
      'Custom Press Profile',
    );
    expect(() => convertRgbToProfileChannels(renamed, [255, 0, 0], 'srgb')).toThrow(
      'not a Dockflow-authored profile',
    );
    expect(() =>
      planProfileOnOpen({
        embeddedName: 'Custom Press Profile',
        recognisedSpaceId: null,
        workingSpaceId: 'srgb',
        action: 'convert',
      }),
    ).toThrow('not a Dockflow-authored profile');
    expect(() => applyIccLut(authored, 'A2B0', [0, 0])).toThrow('expects 4 channels');
    expect(() => applyIccLut(authored, 'B2A9', [0, 0, 0])).toThrow('no parseable B2A9 LUT');
  });

  test('mft1 and para-curve mAB LUTs parse and apply', () => {
    // Hand-built lut8 (mft1) A2B0: 1 channel in, 3 out, grid 2,
    // identity input/output tables, CLUT black -> white XYZ-ish.
    const mft1: number[] = [
      ...new TextEncoder().encode('mft1'),
      0,
      0,
      0,
      0,
      1,
      3,
      2,
      0,
      ...Array.from({ length: 9 }, (_, i) => [0, i % 4 === 0 ? 1 : 0, 0, 0]).flat(),
      ...Array.from({ length: 256 }, (_, i) => i),
      0,
      0,
      0,
      128,
      128,
      128,
      ...Array.from({ length: 3 }, () => Array.from({ length: 256 }, (_, i) => i)).flat(),
    ];
    const profile = assembleIccProfile(
      { version: [0x02, 0x10, 0, 0], deviceClass: 'mntr', colourSpace: 'GRAY', pcs: 'XYZ ' },
      [['A2B0', mft1]],
    );
    expect(parseIccLut(profile, 'A2B0')).toMatchObject({ type: 'mft1', inputChannels: 1 });
    expect(applyIccLut(profile, 'A2B0', [0])).toEqual([0, 0, 0]);
    const mid = applyIccLut(profile, 'A2B0', [0.5]);
    mid.forEach((v) => {
      expect(v).toBeCloseTo(64 / 255, 2);
    });

    // Hand-built mAB with a parametric (para type 0, gamma 2) A curve.
    const identity = [...new TextEncoder().encode('curv'), 0, 0, 0, 0, 0, 0, 0, 0];
    const para = [
      ...new TextEncoder().encode('para'),
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      2,
      0,
      0, // s15Fixed16 gamma 2
    ];
    const clut = [
      2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 255, 255,
      255, 255, 255,
    ];
    const bCurves = [...identity, ...identity, ...identity];
    const mabTag = [
      ...new TextEncoder().encode('mAB '),
      0,
      0,
      0,
      0,
      1,
      3,
      0,
      0,
      0,
      0,
      0,
      32,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      32 + bCurves.length,
      0,
      0,
      0,
      32 + bCurves.length + clut.length,
      ...bCurves,
      ...clut,
      ...para,
    ];
    const mabProfile = assembleIccProfile(
      { version: [0x04, 0x30, 0, 0], deviceClass: 'mntr', colourSpace: 'GRAY', pcs: 'XYZ ' },
      [['A2B0', mabTag]],
    );
    expect(parseIccLut(mabProfile, 'A2B0')?.type).toBe('mAB');
    // A curve squares the input: 0.5 -> 0.25 through the CLUT.
    applyIccLut(mabProfile, 'A2B0', [0.5]).forEach((v) => {
      expect(v).toBeCloseTo(0.25, 2);
    });
  });

  test('embed in JPEG/TIFF containers round-trips recognition', async () => {
    const jpeg = await sharp({
      create: { width: 8, height: 6, channels: 3, background: { r: 108, g: 161, b: 225 } },
    })
      .jpeg()
      .toBuffer();
    const cmyk = buildAuthoredIccProfile('dockflow-cmyk-coated');
    const embedded = embedIccInContainer('jpeg', new Uint8Array(jpeg), cmyk);
    const extracted = extractIccFromContainer('jpeg', embedded);
    expect(extracted).toEqual(cmyk);
    expect(recognisedIccProfile(extracted!)?.id).toBe('dockflow-cmyk-coated');
    // libvips independently sees the CMYK profile in the JPEG.
    const meta = await sharp(Buffer.from(embedded)).metadata();
    expect(meta.icc?.length).toBe(cmyk.length);

    const tiff = await sharp({
      create: { width: 8, height: 6, channels: 3, background: { r: 128, g: 128, b: 128 } },
    })
      .tiff()
      .toBuffer();
    const viaFile = await embedProfileInFile(tiff, 'dockflow-gray-dotgain', { lutType: 'mAB' });
    expect(viaFile.profileName).toBe('Dockflow Gray Dot Gain 20%');
    expect(viaFile.recognisedProfileId).toBe('dockflow-gray-dotgain');
    const parsed = await parseProfileFile(viaFile.dataBase64);
    expect(parsed.recognisedProfile?.kind).toBe('gray');
    expect(parsed.profile?.lutTags.length).toBe(6);
  }, 60_000);

  test('honour on open: CMYK/gray convert through LUT, use-embedded declares mode', async () => {
    const jpeg = await sharp({
      create: { width: 8, height: 6, channels: 3, background: { r: 108, g: 161, b: 225 } },
    })
      .jpeg()
      .toBuffer();
    const tagged = Buffer.from(
      embedIccInContainer(
        'jpeg',
        new Uint8Array(jpeg),
        buildCmykIccProfile('dockflow-cmyk-coated'),
      ),
    );
    const used = await importDocumentFormat('x.jpg', tagged, { profileAction: 'use-embedded' });
    expect(used.doc.colorMode).toBe('cmyk');
    expect(used.profile?.recognisedProfileId).toBe('dockflow-cmyk-coated');
    const converted = await importDocumentFormat('x.jpg', tagged, {
      profileAction: 'convert',
      workingSpaceId: 'srgb',
    });
    expect(converted.doc.profile).toBe('srgb');
    expect(converted.doc.colorMode).toBe('rgb');
    expect(converted.profile?.note).toContain('authored LUT');
    const rawOf = async (doc: typeof converted.doc) =>
      sharp(Buffer.from(doc.layers[0]!.pngBase64, 'base64')).ensureAlpha().raw().toBuffer();
    const usedRaw = await rawOf(used.doc);
    const convertedRaw = await rawOf(converted.doc);
    expect(convertedRaw[0]).not.toBe(usedRaw[0]);

    const grayJpeg = await sharp({
      create: { width: 8, height: 6, channels: 3, background: { r: 128, g: 128, b: 128 } },
    })
      .jpeg()
      .toBuffer();
    const grayTagged = Buffer.from(
      embedIccInContainer(
        'jpeg',
        new Uint8Array(grayJpeg),
        buildGrayIccProfile('dockflow-gray-dotgain'),
      ),
    );
    const grayUsed = await importDocumentFormat('x.jpg', grayTagged, {
      profileAction: 'use-embedded',
    });
    expect(grayUsed.doc.colorMode).toBe('grayscale');
    const grayConverted = await importDocumentFormat('x.jpg', grayTagged, {
      profileAction: 'convert',
      workingSpaceId: 'srgb',
    });
    const grayRaw = await rawOf(grayConverted.doc);
    // Dot-gain gray ink 127 renders brighter than the stored 128.
    expect(grayRaw[0] ?? 0).toBeGreaterThan(140);
  }, 60_000);

  test('export with a CMYK/gray space refuses by name', async () => {
    const doc = await createDocument('icc-lut-export', 8, 6, {
      background: 'color',
      backgroundColor: { r: 200, g: 40, b: 60 },
    });
    await expect(exportWithProfile(doc, 'jpeg', 'dockflow-cmyk-coated')).rejects.toThrow(
      'misdeclare',
    );
    await expect(exportWithProfile(doc, 'png', 'dockflow-gray-gamma')).rejects.toThrow(
      'embedProfileInFile',
    );
  }, 60_000);
});
