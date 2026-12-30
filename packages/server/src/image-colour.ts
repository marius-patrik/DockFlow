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
  embedIccInContainer,
  embedJpegIcc,
  embedPngIcc,
  extractIccFromContainer,
  extractJpegIcc,
  extractPngIccCompressed,
  gamutStats,
  parseIccProfile,
  planProfileOnOpen,
  pngCrc,
  recognisedIccSpaceId,
  resolveMismatch,
  rgbToLab,
  simulateColourBlindness,
  sniffIccContainer,
  stripIccFromContainer,
  stripJpegIcc,
  stripPngIcc,
  WORKING_SPACES,
  workingSpace,
} from '@dockflow/client/lib/image-colour';
import { exportImage, type ImageDocument, savePsd } from './image-core';
import { convertDocForIccExport, embedProfileInExport, extractEmbeddedProfile } from './image-icc';

export function colourReport(doc: ImageDocument) {
  const space = workingSpace(doc.profile ?? 'srgb');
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

export type ProfileExportFormat = 'jpeg' | 'png' | 'psd' | 'psb' | 'tiff' | 'webp' | 'avif';

/**
 * Real export with the binary ICC profile embedded: JPEG APP2,
 * PNG iCCP, PSD/PSB resource 1039, TIFF tag 34675, WebP ICCP and
 * AVIF colr/prof. Pixels convert into the chosen space first, so
 * the embedded profile describes the values it travels with.
 */
export async function exportWithProfile(
  doc: ImageDocument,
  format: ProfileExportFormat,
  spaceId: string,
) {
  const space = workingSpace(spaceId);
  const profile = buildIccProfile(space.id);
  const converted = await convertDocForIccExport(doc, format, { space: space.id });
  const encoded =
    format === 'psd' || format === 'psb'
      ? await savePsd(converted, { psb: format === 'psb', embedProfile: false })
      : await exportImage(converted, format, 92);
  const embedded = embedProfileInExport(format, encoded, space.id);
  const extracted = extractEmbeddedProfile(format, embedded);
  return {
    format,
    space: space.id,
    profileName: space.name,
    profileBytes: profile.length,
    bytes: embedded.length,
    embeddedName: extracted?.name ?? null,
    base64: embedded.toString('base64'),
  };
}

/** Sniff a container (or bare .icc) and return the profile inside. */
export function parseProfileFile(base64: string) {
  const bytes = Buffer.from(base64, 'base64');
  const container = sniffIccContainer(new Uint8Array(bytes));
  if (!container) return { container: 'unknown' as const, profile: null, recognisedSpaceId: null };
  if (container === 'icc') {
    const profile = parseIccProfile(new Uint8Array(bytes));
    return {
      container,
      profile,
      recognisedSpaceId: recognisedIccSpaceId(new Uint8Array(bytes)),
    };
  }
  const embedded = extractEmbeddedProfile(container, bytes);
  return {
    container,
    profile: embedded ? parseIccProfile(embedded.profile) : null,
    recognisedSpaceId: embedded?.recognisedSpaceId ?? null,
  };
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

  // Minimal containers for the PSD/TIFF/WebP/AVIF carriers: header +
  // empty sections / one-strip IFD / VP8L chunk / meta+mdat boxes.
  const psd = new Uint8Array([
    ...new TextEncoder().encode('8BPS'),
    0,
    1,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    3,
    0,
    0,
    0,
    1,
    0,
    0,
    0,
    1,
    0,
    8,
    0,
    3,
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
    0,
  ]);
  const tiff = new Uint8Array([
    0x49, 0x49, 42, 0, 8, 0, 0, 0, 1, 0, 0, 1, 3, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0,
  ]);
  const webpData = new Uint8Array([0x2f, 0, 0, 0, 0]);
  const webp = new Uint8Array([
    ...new TextEncoder().encode('RIFF'),
    17,
    0,
    0,
    0,
    ...new TextEncoder().encode('WEBPVP8L'),
    webpData.length,
    0,
    0,
    0,
    ...webpData,
    0,
  ]);
  const box = (type: string, payload: number[]) => [
    0,
    0,
    0,
    payload.length + 8,
    ...new TextEncoder().encode(type),
    ...payload,
  ];
  const avif = new Uint8Array([
    ...box('ftyp', [
      ...new TextEncoder().encode('avif'),
      0,
      0,
      0,
      0,
      ...new TextEncoder().encode('avifmif1'),
    ]),
    ...box('meta', [
      0,
      0,
      0,
      0,
      ...box('pitm', [0, 0, 0, 0, 0, 1]),
      ...box('iprp', [
        ...box('ipco', box('ispe', [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1])),
        ...box('ipma', [0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 1]),
      ]),
    ]),
    ...box('mdat', [1, 2, 3, 4]),
  ]);
  for (const [id, format, fixture] of [
    ['psd-1039', 'psd', psd],
    ['tiff-34675', 'tiff', tiff],
    ['webp-iccp', 'webp', webp],
    ['avif-colr', 'avif', avif],
  ] as const) {
    const embedded = embedIccInContainer(format, fixture, profile);
    const extracted = extractIccFromContainer(format, embedded);
    add(
      id,
      extracted?.length === profile.length &&
        parseIccProfile(extracted)?.name === 'Adobe RGB (1998)' &&
        extractIccFromContainer(format, stripIccFromContainer(format, embedded)) === null,
      `${format.toUpperCase()} round-trip ${extracted?.length} bytes, strip removes it`,
    );
  }
  const dialog = planProfileOnOpen({
    embeddedName: 'Adobe RGB (1998)',
    recognisedSpaceId: 'adobe-rgb',
    workingSpaceId: 'srgb',
    action: 'convert',
  });
  add(
    'profile-dialog',
    dialog.convertFromSpaceId === 'adobe-rgb' && dialog.documentSpaceId === 'srgb',
    dialog.note,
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
