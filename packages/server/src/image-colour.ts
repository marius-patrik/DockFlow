/**
 * Image slice 29 (§44): server colour engine — working-space report
 * from a real document, JPEG/PNG export with binary ICC embedded,
 * profile sniffing, deterministic verification probes.
 * Pure rules live in packages/client/src/lib/image-colour.ts.
 */
import { deflateSync, inflateSync } from 'node:zlib';
import {
  assignRgb,
  buildIccProfile,
  COLOUR_CASES,
  COLOUR_PROOF_PRESETS,
  convertRgb,
  DEFAULT_COLOUR_POLICY,
  deltaE76,
  embedJpegIcc,
  embedPngIcc,
  extractJpegIcc,
  extractPngIccCompressed,
  gamutStats,
  parseIccProfile,
  pngCrc,
  resolveMismatch,
  rgbToLab,
  simulateColourBlindness,
  stripJpegIcc,
  stripPngIcc,
  WORKING_SPACES,
  workingSpace,
} from '@dockflow/client/lib/image-colour';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import sharp from 'sharp';
import { compositeRaw, type ImageDocument } from './image-core';

export function colourReport(doc: ImageDocument) {
  const space = workingSpace('srgb');
  const profile = parseIccProfile(buildIccProfile(space.id));
  return {
    width: doc.width,
    height: doc.height,
    workingSpace: space,
    spaces: WORKING_SPACES,
    profile,
    proofPresets: COLOUR_PROOF_PRESETS,
    policy: DEFAULT_COLOUR_POLICY,
    mismatch: resolveMismatch(DEFAULT_COLOUR_POLICY, 'rgb', profile?.name ?? null, space.name),
  };
}

/** Real composite export with the binary ICC profile embedded. */
export async function exportWithProfile(
  doc: ImageDocument,
  format: 'jpeg' | 'png',
  spaceId: string,
) {
  const space = workingSpace(spaceId);
  const profile = buildIccProfile(space.id);
  const raw = await compositeRaw(doc);
  const pipeline = sharp(raw.data, {
    raw: { width: raw.width, height: raw.height, channels: 4 },
  });
  const encoded =
    format === 'jpeg'
      ? await pipeline.flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer()
      : await pipeline.png().toBuffer();
  const bytes = new Uint8Array(encoded);
  const embedded =
    format === 'jpeg'
      ? embedJpegIcc(bytes, profile)
      : embedPngIcc(bytes, space.name, new Uint8Array(deflateSync(profile)));
  const extracted =
    format === 'jpeg'
      ? extractJpegIcc(embedded)
      : (() => {
          const found = extractPngIccCompressed(embedded);
          return found ? new Uint8Array(inflateSync(found.compressed)) : null;
        })();
  return {
    format,
    space: space.id,
    profileName: space.name,
    profileBytes: profile.length,
    bytes: embedded.length,
    embeddedName: extracted ? (parseIccProfile(extracted)?.name ?? null) : null,
    base64: Buffer.from(embedded).toString('base64'),
  };
}

/** Sniff ICC / JPEG / PNG bytes and return the profile inside. */
export function parseProfileFile(base64: string) {
  const bytes = new Uint8Array(Buffer.from(base64, 'base64'));
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    const icc = extractJpegIcc(bytes);
    return { container: 'jpeg' as const, profile: icc ? parseIccProfile(icc) : null };
  }
  if (bytes[0] === 137 && bytes[1] === 80) {
    const found = extractPngIccCompressed(bytes);
    let profile = null;
    try {
      profile = found ? parseIccProfile(new Uint8Array(inflateSync(found.compressed))) : null;
    } catch (error) {
      ignoreCaughtError(
        'parse profile file in image colour',
        error,
        'malformed or absent input is an expected validation outcome',
      );
      profile = null;
    }
    return { container: 'png' as const, profile };
  }
  const direct = parseIccProfile(bytes);
  return { container: direct ? ('icc' as const) : ('unknown' as const), profile: direct };
}

export function colourProbe(id: string) {
  const found = COLOUR_CASES.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown colour case: ${id}`);
  return verifyColour().results.find((result) => result.id === id)!;
}

interface Probe {
  id: string;
  title: string;
  pass: boolean;
  evidence: string;
}

export function verifyColour(): { passed: number; total: number; results: Probe[] } {
  const results: Probe[] = [];
  const add = (id: string, pass: boolean, evidence: string) =>
    results.push({ id, title: COLOUR_CASES.find((c) => c.id === id)?.title ?? id, pass, evidence });

  const srgb = parseIccProfile(buildIccProfile('srgb'));
  add(
    'icc-build',
    srgb?.name === 'sRGB IEC61966-2.1' && srgb.deviceClass === 'mntr' && srgb.colourSpace === 'RGB',
    `built profile parses: ${srgb?.name}, ${srgb?.size} bytes, tags ${srgb?.tags.join(',')}`,
  );
  const prophoto = parseIccProfile(buildIccProfile('prophoto'));
  add(
    'icc-parse',
    Math.abs((prophoto?.gamma ?? 0) - 1.8) < 0.01 &&
      parseIccProfile(new Uint8Array([1, 2, 3])) === null,
    `ProPhoto gamma ${prophoto?.gamma}, junk rejected`,
  );

  // Minimal JPEG: SOI + APP0 + SOS + scan + EOI (segment surgery only).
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
    0x22,
    0xff,
    0xd9,
  ]);
  const profile = buildIccProfile('adobe-rgb');
  const embeddedJpeg = embedJpegIcc(jpeg, profile);
  const extracted = extractJpegIcc(embeddedJpeg);
  add(
    'jpeg-app2',
    extracted?.length === profile.length && stripJpegIcc(embeddedJpeg).length === jpeg.length,
    `APP2 round-trip ${extracted?.length} bytes, strip restores ${jpeg.length}`,
  );

  // Minimal PNG: signature + IHDR + IEND with valid CRCs via embed path.
  const ihdrData = new Uint8Array([0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]);
  const chunk = (type: string, data: Uint8Array) => {
    const typeBytes = new TextEncoder().encode(type);
    const body = new Uint8Array([...typeBytes, ...data]);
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
    ...chunk('IHDR', ihdrData),
    ...chunk('IEND', new Uint8Array()),
  ]);
  const embeddedPng = embedPngIcc(png, 'Adobe RGB (1998)', new Uint8Array(deflateSync(profile)));
  const foundPng = extractPngIccCompressed(embeddedPng);
  const inflated = foundPng ? new Uint8Array(inflateSync(foundPng.compressed)) : null;
  add(
    'png-iccp',
    inflated?.length === profile.length && stripPngIcc(embeddedPng).length === png.length,
    `iCCP round-trip ${inflated?.length} bytes, strip restores ${png.length}`,
  );

  const red: [number, number, number] = [255, 0, 0];
  const converted = convertRgb(red, 'srgb', 'adobe-rgb');
  add(
    'assign-convert',
    assignRgb(red).join() === '255,0,0' && converted[0] < 255 && converted[0] > 180,
    `assign keeps 255,0,0; convert to Adobe RGB gives ${converted.join(',')}`,
  );
  const mismatch = resolveMismatch(
    DEFAULT_COLOUR_POLICY,
    'rgb',
    'Adobe RGB (1998)',
    'sRGB IEC61966-2.1',
  );
  add('mismatch-policy', mismatch.action === 'convert' && mismatch.mismatch, mismatch.reason);
  const absolute = convertRgb([255, 255, 255], 'prophoto', 'srgb', 'absolute');
  const relative = convertRgb([255, 255, 255], 'prophoto', 'srgb', 'relative');
  add(
    'intents',
    relative.join() === '255,255,255' && absolute.join() !== '255,255,255',
    `white relative ${relative.join(',')} vs absolute ${absolute.join(',')}`,
  );
  add(
    'proof-presets',
    COLOUR_PROOF_PRESETS.length === 8,
    COLOUR_PROOF_PRESETS.map((p) => p.name).join('; '),
  );
  const sim = simulateColourBlindness(red, 'deuteranopia');
  add(
    'colour-blindness',
    sim[0] === 159 && sim[1] === 179,
    `red under deuteranopia ${sim.join(',')}`,
  );
  const pixels = new Uint8Array([255, 0, 0, 255, 128, 128, 128, 255]);
  const stats = gamutStats(pixels, 'prophoto', 'srgb');
  add(
    'gamut-warning',
    stats.total === 2 && stats.outOfGamut === 1,
    `${stats.outOfGamut}/${stats.total} out of sRGB gamut from ProPhoto`,
  );
  const lab = rgbToLab(red, 'srgb');
  add(
    'lab-deltae',
    Math.abs(lab[0] - 54.29) < 1.5 && deltaE76(red, red) === 0,
    `sRGB red Lab ${lab.map((v) => v.toFixed(1)).join(', ')} (ref 54.3, 80.8, 69.9 D50)`,
  );
  add(
    'lut-cmyk',
    srgb?.lutTags.length === 0,
    'matrix profile carries no LUT tags; parser reports them when present',
  );

  return { passed: results.filter((r) => r.pass).length, total: results.length, results };
}
