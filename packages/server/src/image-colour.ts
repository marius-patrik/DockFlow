/**
 * Image slice 29 (§44): server colour engine — working-space report
 * from a real document, export with binary ICC embedded
 * (JPEG/PNG/PSD/PSB/TIFF/WebP/AVIF containers, JPEG XL codestream
 * via ffmpeg/libjxl), profile sniffing incl. HEIC/JXL, per-account
 * colour policy, deterministic verification probes.
 * Pure rules live in packages/client/src/lib/image-colour.ts.
 * from a real document, JPEG/PNG export with binary ICC embedded,
 * profile sniffing, deterministic verification probes.
 * Pure rules live in plugins/image/functions/image-colour.ts.
 */
import { deflateSync, inflateSync } from 'node:zlib';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  AUTHORED_PROFILE_IDS,
  type AuthoredProfileId,
  assignRgb,
  authoredProfileName,
  buildCmykIccProfile,
  buildCustomRgbIccProfile,
  buildGrayIccProfile,
  buildIccProfile,
  CMYK_PROFILES,
  COLOUR_CASES,
  COLOUR_PROOF_PRESETS,
  type ColourPolicy,
  convertChannelsFromProfile,
  convertRgb,
  convertRgbToProfileChannels,
  DEFAULT_COLOUR_POLICY,
  deltaE76,
  embedIccInContainer,
  embedJpegIcc,
  embedPngIcc,
  extractIccFromContainer,
  extractJpegIcc,
  extractPngIccCompressed,
  GRAY_PROFILES,
  gamutStats,
  normalizeColourPolicy,
  parseIccProfile,
  planProfileOnOpen,
  pngCrc,
  recognisedIccProfile,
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
} from '@dockflow/plugin-image/functions/image-colour';
import { exportImage, type ImageDocument, savePsd } from './image-core';
import {
  convertDocForIccExport,
  embedProfileInExport,
  extractEmbeddedProfileAsync,
} from './image-icc';
import { encodeJxlFromPng } from './image-jxl';
import sharp from 'sharp';
import { compositeRaw, type ImageDocument } from './image-core';

export function colourReport(doc: ImageDocument, policyInput?: ColourPolicy) {
  const space = workingSpace(doc.profile ?? 'srgb');
  const profile = parseIccProfile(buildIccProfile(space.id));
  const policy = normalizeColourPolicy(policyInput ?? DEFAULT_COLOUR_POLICY);
  return {
    width: doc.width,
    height: doc.height,
    workingSpace: space,
    spaces: WORKING_SPACES,
    authoredProfiles: AUTHORED_PROFILE_IDS.map((id) => ({ id, name: authoredProfileName(id) })),
    cmykProfiles: CMYK_PROFILES,
    grayProfiles: GRAY_PROFILES,
    profile,
    proofPresets: COLOUR_PROOF_PRESETS,
    policy,
    mismatch: resolveMismatch(policy, 'rgb', profile?.name ?? null, space.name),
  };
}

export type ProfileExportFormat = 'jpeg' | 'png' | 'psd' | 'psb' | 'tiff' | 'webp' | 'avif' | 'jxl';

/**
 * Real export with the binary ICC profile embedded: JPEG APP2,
 * PNG iCCP, PSD/PSB resource 1039, TIFF tag 34675, WebP ICCP,
 * AVIF colr/prof and JPEG XL codestream metadata (ffmpeg/libjxl,
 * lossless). Pixels convert into the chosen space first, so the
 * embedded profile describes the values it travels with. HEIC
 * encoding refuses by name in the format registry (no HEVC
 * encoder in the provisioned libheif); existing HEIC files embed
 * through `image.embedProfileInFile`.
 */
export async function exportWithProfile(
  doc: ImageDocument,
  format: ProfileExportFormat,
  spaceId: AuthoredProfileId,
) {
  if (!WORKING_SPACES.some((space) => space.id === spaceId))
    throw new Error(
      `ICC export refused for ${format.toUpperCase()}: ${authoredProfileName(spaceId)} is not a ` +
        'document working space and this export writes working-space RGB pixels, so embedding ' +
        'it would misdeclare the values. Embed it into an existing file with embedProfileInFile instead.',
    );
  const space = workingSpace(spaceId);
  const profile = buildIccProfile(space.id);
  const converted = await convertDocForIccExport(doc, format, { space: space.id });
  const encoded =
    format === 'psd' || format === 'psb'
      ? await savePsd(converted, { psb: format === 'psb', embedProfile: false })
      : await exportImage(converted, format === 'jxl' ? 'png' : format, 92);
  const embedded =
    format === 'jxl'
      ? await encodeJxlFromPng(embedProfileInExport('png', encoded, space.id), {
          lossless: true,
        })
      : embedProfileInExport(format, encoded, space.id);
  const extracted = await extractEmbeddedProfileAsync(format, embedded);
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
export async function parseProfileFile(base64: string) {
  const bytes = Buffer.from(base64, 'base64');
  const container = sniffIccContainer(new Uint8Array(bytes));
  if (!container)
    return {
      container: 'unknown' as const,
      profile: null,
      recognisedSpaceId: null,
      recognisedProfile: null,
    };
  if (container === 'icc') {
    const profile = parseIccProfile(new Uint8Array(bytes));
    return {
      container,
      profile,
      recognisedSpaceId: recognisedIccSpaceId(new Uint8Array(bytes)),
      recognisedProfile: recognisedIccProfile(new Uint8Array(bytes)),
    };
  }
  const embedded = await extractEmbeddedProfileAsync(container, bytes);
  return {
    container,
    profile: embedded ? parseIccProfile(embedded.profile) : null,
    recognisedSpaceId: embedded?.recognisedSpaceId ?? null,
    recognisedProfile: embedded?.recognisedProfile ?? null,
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
    srgb?.name === 'sRGB IEC61966-2.1' &&
      srgb.deviceClass === 'mntr' &&
      srgb.colourSpace === 'RGB' &&
      srgb.renderingIntent === 1,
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
  const heic = new Uint8Array(avif);
  heic.set(new TextEncoder().encode('heic'), 8);
  heic.set(new TextEncoder().encode('heicmif1'), 16);
  for (const [id, format, fixture] of [
    ['psd-1039', 'psd', psd],
    ['tiff-34675', 'tiff', tiff],
    ['webp-iccp', 'webp', webp],
    ['avif-colr', 'avif', avif],
    ['heic-colr', 'heic', heic],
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
  let jxlRefusal = '';
  try {
    embedIccInContainer('jxl', new Uint8Array([0xff, 0x0a, 0x00]), profile);
  } catch (e) {
    jxlRefusal = (e as Error).message;
  }
  add(
    'jxl-codestream',
    sniffIccContainer(new Uint8Array([0xff, 0x0a, 0x00])) === 'jxl' &&
      jxlRefusal.includes('codestream metadata'),
    `codestream sniffed as jxl; container surgery refuses by name (${jxlRefusal}) — ` +
      'server embed/extract runs through ffmpeg/libjxl',
  );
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
    normalizeColourPolicy({ rgb: 'convert', askOnMismatch: false }),
    'rgb',
    'Adobe RGB (1998)',
    'sRGB IEC61966-2.1',
  );
  const askMismatch = resolveMismatch(
    DEFAULT_COLOUR_POLICY,
    'cmyk',
    'Coated FOGRA27',
    'sRGB IEC61966-2.1',
  );
  const askMissing = resolveMismatch(
    normalizeColourPolicy({ askOnMissing: true }),
    'gray',
    null,
    'sRGB IEC61966-2.1',
  );
  add(
    'mismatch-policy',
    mismatch.action === 'convert' &&
      mismatch.mismatch &&
      !mismatch.needsDialog &&
      askMismatch.needsDialog &&
      askMissing.missing &&
      askMissing.needsDialog,
    `${mismatch.reason} Ask-on-mismatch and ask-on-missing toggles resolve to dialogs.`,
  );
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
  const cmykProfileBytes = buildCmykIccProfile('dockflow-cmyk-coated');
  const cmykParsed = parseIccProfile(cmykProfileBytes);
  const cmykRgb = convertChannelsFromProfile(cmykProfileBytes, [100, 50, 0, 20], 'srgb');
  const cmykBack = convertRgbToProfileChannels(cmykProfileBytes, cmykRgb, 'srgb');
  const cmykMab = buildCmykIccProfile('dockflow-cmyk-coated', { lutType: 'mAB' });
  const cmykMabRgb = convertChannelsFromProfile(cmykMab, [100, 50, 0, 20], 'srgb');
  add(
    'lut-cmyk',
    cmykParsed?.deviceClass === 'prtr' &&
      cmykParsed.colourSpace === 'CMYK' &&
      cmykParsed.pcs === 'Lab' &&
      cmykParsed.platform === 'APPL' &&
      cmykParsed.renderingIntent === 1 &&
      cmykParsed.lutTags.length === 6 &&
      Math.abs(cmykBack[0]! - 100) <= 8 &&
      cmykMabRgb.every((v, i) => Math.abs(v - cmykRgb[i]!) <= 2),
    `authored CMYK ${cmykParsed?.name} (${cmykProfileBytes.length}B, A2B/B2A mft2 + mAB agree): ` +
      `CMYK 100,50,0,20 -> RGB ${cmykRgb.join(',')} -> CMYK ${cmykBack.join(',')}`,
  );
  const grayProfileBytes = buildGrayIccProfile('dockflow-gray-gamma');
  const grayParsed = parseIccProfile(grayProfileBytes);
  const grayRgb = convertChannelsFromProfile(grayProfileBytes, [128], 'srgb');
  const grayBack = convertRgbToProfileChannels(grayProfileBytes, grayRgb, 'srgb');
  const grayMab = buildGrayIccProfile('dockflow-gray-dotgain', { lutType: 'mAB' });
  const grayMabRgb = convertChannelsFromProfile(grayMab, [128], 'srgb');
  add(
    'gray-profile',
    grayParsed?.deviceClass === 'mntr' &&
      grayParsed.colourSpace === 'GRAY' &&
      grayParsed.pcs === 'XYZ' &&
      grayParsed.tags.includes('kTRC') &&
      grayRgb[0] === grayRgb[1] &&
      Math.abs(grayBack[0]! - 128) <= 2 &&
      grayMabRgb[0]! > grayRgb[0]!,
    `authored gray ${grayParsed?.name} (${grayProfileBytes.length}B, kTRC + A2B/B2A LUTs): ` +
      `ink 128 -> RGB ${grayRgb.join(',')} -> ink ${grayBack[0]}; dot-gain mAB ink 128 -> ${grayMabRgb[0]}`,
  );

  const customRgb = buildCustomRgbIccProfile({
    primaries: [
      [0.68, 0.32],
      [0.265, 0.69],
      [0.15, 0.06],
    ],
    white: [0.3457, 0.3585],
    gamma: 1.8,
  });
  const customRgbBack = convertRgbToProfileChannels(
    customRgb,
    convertChannelsFromProfile(customRgb, [200, 40, 90], 'srgb'),
    'srgb',
  );
  add(
    'custom-rgb',
    recognisedIccProfile(customRgb)?.id === 'dockflow-custom-rgb' &&
      Math.abs((parseIccProfile(customRgb)?.gamma ?? 0) - 1.8) < 0.01 &&
      customRgbBack.every((v, i) => Math.abs(v - [200, 40, 90][i]!) <= 3),
    `custom RGB primaries/white/gamma authored (${customRgb.length}B), converts by its own ` +
      `tags: 200,40,90 round-trips to ${customRgbBack.join(',')}`,
  );
  const customInk = buildCmykIccProfile('dockflow-cmyk-custom', {
    inkColours: { cyan: [0, 160, 200] },
    separation: 'ucr',
    ucr: 0.9,
    blackGeneration: 0.8,
    uca: 0.4,
    spotInkColour: [40, 30, 90],
    spotDotGain: 0.3,
  });
  const plainInk = buildCmykIccProfile('dockflow-cmyk-custom');
  const customInkRgb = convertChannelsFromProfile(customInk, [80, 20, 10, 60], 'srgb');
  const plainInkRgb = convertChannelsFromProfile(plainInk, [80, 20, 10, 60], 'srgb');
  const ucrNeutral = convertRgbToProfileChannels(customInk, [90, 90, 90], 'srgb');
  add(
    'custom-ink',
    recognisedIccProfile(customInk)?.id === 'dockflow-cmyk-custom' &&
      customInkRgb.some((v, i) => Math.abs(v - plainInkRgb[i]!) > 4) &&
      (ucrNeutral[3] ?? 0) > 0,
    `custom ink colours/UCR/black generation/UCA/spot baked into LUT: CMYK 80,20,10,60 -> ` +
      `RGB ${customInkRgb.join(',')} vs plain ${plainInkRgb.join(',')}; neutral separation ${ucrNeutral.join(',')}`,
  );

  return { passed: results.filter((r) => r.pass).length, total: results.length, results };
}
