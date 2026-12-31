import { describe, expect, test } from 'bun:test';
import { deflateSync, inflateSync } from 'node:zlib';
import {
  assignRgb,
  buildIccProfile,
  colourPolicyMode,
  colourSummary,
  convertRgb,
  DEFAULT_COLOUR_POLICY,
  deltaE76,
  embedJpegIcc,
  embedPngIcc,
  extractJpegIcc,
  extractPngIccCompressed,
  gamutStats,
  normalizeColourPolicy,
  parseIccProfile,
  pngCrc,
  resolveMismatch,
  rgbToLab,
  searchColourCases,
  simulateColourBlindness,
  stripJpegIcc,
  stripPngIcc,
  WORKING_SPACES,
} from '@dockflow/plugin-image/functions/image-colour';

describe('image colour (§44)', () => {
  test('catalogue search folds diacritics', () => {
    expect(colourSummary().total).toBe(22);
    expect(searchColourCases('gamut').length).toBeGreaterThan(0);
    expect(searchColourCases('zzz-no-match')).toEqual([]);
  });

  test('every working space builds a parseable ICC profile', () => {
    for (const space of WORKING_SPACES) {
      const parsed = parseIccProfile(buildIccProfile(space.id));
      expect(parsed?.name).toBe(space.name);
      expect(parsed?.deviceClass).toBe('mntr');
      expect(parsed?.colourSpace).toBe('RGB');
      expect(parsed?.platform).toBe('APPL');
      expect(parsed?.renderingIntent).toBe(1);
      expect(parsed?.whitePoint?.[1]).toBeCloseTo(1, 3);
      expect(Math.abs((parsed?.gamma ?? 0) - space.gamma)).toBeLessThan(0.01);
      expect(parsed?.tags).toContain('rXYZ');
    }
    expect(parseIccProfile(new Uint8Array(200))).toBeNull();
  });

  test('JPEG APP2 round-trip and strip restore', () => {
    const jpeg = new Uint8Array([
      0xff,
      0xd8,
      0xff,
      0xe0,
      0,
      16,
      ...new Array(14).fill(0x4a),
      0xff,
      0xda,
      0,
      8,
      1,
      1,
      0,
      0,
      0x3f,
      0,
      0x11,
      0xff,
      0xd9,
    ]);
    const profile = buildIccProfile('display-p3');
    const embedded = embedJpegIcc(jpeg, profile);
    expect(extractJpegIcc(embedded)).toEqual(profile);
    expect(stripJpegIcc(embedded)).toEqual(jpeg);
    // Re-embed replaces, never duplicates.
    expect(embedJpegIcc(embedded, profile).length).toBe(embedded.length);
  });

  test('PNG iCCP round-trip and strip restore', () => {
    const chunk = (type: string, data: Uint8Array) => {
      const body = new Uint8Array([...new TextEncoder().encode(type), ...data]);
      const crc = pngCrc(body);
      return new Uint8Array([
        0,
        0,
        0,
        data.length,
        ...body,
        (crc >>> 24) & 255,
        (crc >>> 16) & 255,
        (crc >>> 8) & 255,
        crc & 255,
      ]);
    };
    const png = new Uint8Array([
      137,
      80,
      78,
      71,
      13,
      10,
      26,
      10,
      ...chunk('IHDR', new Uint8Array([0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0])),
      ...chunk('IEND', new Uint8Array()),
    ]);
    const profile = buildIccProfile('srgb');
    const embedded = embedPngIcc(png, 'sRGB IEC61966-2.1', new Uint8Array(deflateSync(profile)));
    const found = extractPngIccCompressed(embedded);
    expect(found?.name).toBe('sRGB IEC61966-2.1');
    expect(Array.from(inflateSync(found!.compressed))).toEqual(Array.from(profile));
    expect(stripPngIcc(embedded)).toEqual(png);
  });

  test('assign keeps values, convert changes them, round-trip is close', () => {
    expect(assignRgb([200, 30, 90])).toEqual([200, 30, 90]);
    const converted = convertRgb([200, 30, 90], 'srgb', 'adobe-rgb');
    expect(converted).not.toEqual([200, 30, 90]);
    const back = convertRgb(converted, 'adobe-rgb', 'srgb');
    expect(deltaE76(back, [200, 30, 90])).toBeLessThan(2);
    expect(convertRgb([255, 255, 255], 'prophoto', 'srgb', 'relative')).toEqual([255, 255, 255]);
    expect(convertRgb([255, 255, 255], 'prophoto', 'srgb', 'absolute')).not.toEqual([
      255, 255, 255,
    ]);
  });

  test('Lab reference and ΔE', () => {
    const lab = rgbToLab([255, 0, 0], 'srgb');
    expect(lab[0]).toBeCloseTo(54.29, 0);
    expect(lab[1]).toBeGreaterThan(75);
    expect(deltaE76([0, 0, 0], [255, 255, 255])).toBeGreaterThan(90);
  });

  test('gamut, colour blindness, policy', () => {
    const stats = gamutStats(
      new Uint8Array([255, 0, 0, 255, 128, 128, 128, 255]),
      'prophoto',
      'srgb',
    );
    expect(stats).toEqual({ total: 2, outOfGamut: 1, percent: 50 });
    expect(simulateColourBlindness([255, 0, 0], 'deuteranopia')).toEqual([159, 179, 0]);
    expect(resolveMismatch(DEFAULT_COLOUR_POLICY, 'rgb', null, 'sRGB').action).toBe('assign');
    expect(resolveMismatch(DEFAULT_COLOUR_POLICY, 'cmyk', 'Coated', 'sRGB').action).toBe(
      'use-embedded',
    );
    const withException = {
      ...DEFAULT_COLOUR_POLICY,
      exceptions: { 'Adobe RGB (1998)': 'ask' as const },
    };
    expect(resolveMismatch(withException, 'rgb', 'Adobe RGB (1998)', 'sRGB').action).toBe('ask');
    // Per-mode policies + warning toggles.
    const convertQuiet = normalizeColourPolicy({ rgb: 'convert', askOnMismatch: false });
    const converted = resolveMismatch(convertQuiet, 'rgb', 'Adobe RGB (1998)', 'sRGB');
    expect(converted.action).toBe('convert');
    expect(converted.needsDialog).toBe(false);
    const off = resolveMismatch(
      normalizeColourPolicy({ cmyk: 'discard', askOnMismatch: false }),
      'cmyk',
      'Coated FOGRA27',
      'sRGB',
    );
    expect(off.action).toBe('discard');
    const askMissing = resolveMismatch(
      normalizeColourPolicy({ askOnMissing: true }),
      'gray',
      null,
      'sRGB',
    );
    expect(askMissing.missing).toBe(true);
    expect(askMissing.needsDialog).toBe(true);
    const askNoWarn = resolveMismatch(
      normalizeColourPolicy({ rgb: 'ask', askOnMismatch: false }),
      'rgb',
      'Adobe RGB (1998)',
      'sRGB',
    );
    expect(askNoWarn.action).toBe('use-embedded');
    expect(askNoWarn.needsDialog).toBe(false);
    expect(colourPolicyMode('CMYK')).toBe('cmyk');
    expect(colourPolicyMode('GRAY')).toBe('gray');
    expect(colourPolicyMode('RGB')).toBe('rgb');
    // Junk-tolerant normalisation: bad actions fall back, caps hold.
    const junk = normalizeColourPolicy({ rgb: 'bogus', askOnMismatch: 'yes', exceptions: [] });
    expect(junk.rgb).toBe(DEFAULT_COLOUR_POLICY.rgb);
    expect(junk.askOnMismatch).toBe(DEFAULT_COLOUR_POLICY.askOnMismatch);
    expect(junk.exceptions).toEqual({});
  });
});
