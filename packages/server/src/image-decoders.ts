/**
 * Row 56 (2026-12-28): server-side image decoders for formats
 * sharp/libvips cannot be relied on for. HEIC/HEIF via libheif
 * (heif-convert), JPEG XL + JPEG 2000 + OpenEXR via ffmpeg
 * (libjxl / jpeg2000 / exr decoders),
 * camera RAW via LibRaw (dcraw_emu) when installed. Resolution is
 * the env override, then the managed tools copy the host provisioner
 * installs (tools/<managedDir>/, `.dev/scripts/provision-tools.ts`),
 * then PATH. Fail-closed: a missing tool or a failed decode throws
 * naming the tool — never a silently blank or faked image. All
 * processing stays server-side.
 *
 * HDR fidelity (PLAN 27/30): JXL decodes to 16-bit PNG
 * (`-pix_fmt rgba64be`; ffmpeg otherwise writes 8-bit PNG for JXL,
 * discarding HDR bit depth before sharp ever sees it) — except
 * PQ/HLG JXL (PNG `cICP` transfer 16/18), whose encoded values the
 * 16-bit master path would linearise as sRGB and crush HDR headroom
 * to SDR; those re-decode to exact 16-bit samples and land as
 * linear float TIFF (PQ at 100 nits = 1.0, HLG scene-linear,
 * primaries converted to linear sRGB), EXR to
 * 32-bit float TIFF via planar `gbrapf32le` rawvideo (float values
 * outside 0..1 survive; ffmpeg's TIFF encoder has no float format,
 * so `image-hdr.ts` writes the TIFF), RAW to 16-bit TIFF, and HEIC
 * gain-map auxiliary images compose into linear float TIFF from
 * ISO 21496-1 `hdrgm` XMP, binary `tmap` item metadata, or Apple
 * MakerNote/XMP headroom, and EXR chromaticities convert to linear
 * sRGB. 16-bit decodes keep their depth as a 16-bit layer master
 * (`image-depth.ts`), and pixel tools edit masters, not previews.
 * Forced output
 * depth is verified fail-closed. Remaining losses are named per
 * format in `decoderFidelity` — never silently dropped.
 */
import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { encodeDepth16 } from './image-depth';
import { decodeExr } from './image-exr-hdr';
import {
  assertHeicBasePreserved,
  type Chromaticities,
  composeHeicAppleGainMap,
  composeHeicGainMap,
  convertPrimariesToSrgb,
  extractHeifItemData,
  floatTiff,
  floatTiffInfo,
  type GainMapMetadata,
  heifBrands,
  parseAppleGainMapXmp,
  parseAppleMakerNoteHeadroom,
  parseExrChromaticities,
  parseGainMapXmp,
  parseTmapMetadata,
  SRGB_CHROMATICITIES,
} from './image-hdr';
import {
  JPEG2000_ENUMERATED,
  jpeg2000SamplesToLinear,
  parseJpeg2000Container,
  recognisedIccSpace,
} from './image-jpeg2000-boxes';
import { hlgToLinear, pqToLinear } from './image-legacy-shared';
import { resolveTool } from './resolve-tool';
import type { ToolPathEnv } from './tool-path';

const run = promisify(execFile);

export type ExternalDecoderFormat = 'heic' | 'jxl' | 'jp2' | 'exr' | 'raw';

export interface DecoderPlan {
  format: ExternalDecoderFormat;
  tool: string;
  /** Managed tools subdirectory the provisioner installs into. */
  managedDir: string;
  envVar: string;
  args: (input: string, output: string) => string[];
  /** Output filename inside the temp dir (some tools append suffixes). */
  outputName: string;
  /**
   * Bit depth the plan forces on the decoded output (verified after
   * decode for PNG outputs). Null where the tool owns the depth
   * (libheif PNG writer).
   */
  outputBitDepth: 16 | 32 | null;
}

const PLANS: Record<ExternalDecoderFormat, DecoderPlan> = {
  heic: {
    format: 'heic',
    tool: 'heif-convert',
    managedDir: 'libheif',
    envVar: 'DOCKFLOW_HEIF_CONVERT',
    // --with-aux also writes auxiliary images (HDR gain map),
    // --with-xmp the XMP carrying hdrgm/Apple gain-map metadata,
    // --with-exif the EXIF carrying the Apple MakerNote headroom.
    args: (input, output) => [
      '--with-aux',
      '--with-xmp',
      '--with-exif',
      '--no-colons',
      input,
      output,
    ],
    outputName: 'decoded.png',
    outputBitDepth: null,
  },
  jxl: {
    format: 'jxl',
    tool: 'ffmpeg',
    managedDir: 'ffmpeg',
    envVar: 'DOCKFLOW_FFMPEG',
    args: (input, output) => [
      '-hide_banner',
      '-nostdin',
      '-loglevel',
      'error',
      '-y',
      '-i',
      input,
      '-frames:v',
      '1',
      // 16-bit PNG: the default 8-bit PNG discards JXL/EXR HDR depth.
      '-pix_fmt',
      'rgba64be',
      output,
    ],
    outputName: 'decoded.png',
    outputBitDepth: 16,
  },
  jp2: {
    format: 'jp2',
    tool: 'ffmpeg',
    managedDir: 'ffmpeg',
    envVar: 'DOCKFLOW_FFMPEG',
    // JP2 container and raw J2K codestream alike (ffmpeg sniffs the
    // input); 16-bit PNG keeps >8-bit samples at full precision.
    args: (input, output) => [
      '-hide_banner',
      '-nostdin',
      '-loglevel',
      'error',
      '-y',
      '-i',
      input,
      '-frames:v',
      '1',
      '-pix_fmt',
      'rgba64be',
      output,
    ],
    outputName: 'decoded.png',
    outputBitDepth: 16,
  },
  exr: {
    format: 'exr',
    tool: 'ffmpeg',
    managedDir: 'ffmpeg',
    envVar: 'DOCKFLOW_FFMPEG',
    // Planar float rawvideo (G,B,R,A planes): the only ffmpeg route
    // that keeps EXR float headroom — PNG/TIFF encoders clip to
    // 0..1. No -loglevel error: dimensions are read from the Stream
    // line on stderr and cross-checked against the raw byte count.
    args: (input, output) => [
      '-hide_banner',
      '-nostdin',
      '-loglevel',
      'info',
      '-y',
      '-i',
      input,
      '-frames:v',
      '1',
      '-pix_fmt',
      'gbrapf32le',
      '-f',
      'rawvideo',
      output,
    ],
    outputName: 'decoded.raw',
    outputBitDepth: 32,
  },
  raw: {
    format: 'raw',
    tool: 'dcraw_emu',
    managedDir: 'libraw',
    envVar: 'DOCKFLOW_DCRAW_EMU',
    // -T TIFF output, -w camera white balance, -o 1 sRGB, -6 16-bit.
    args: (input) => ['-T', '-w', '-o', '1', '-6', input],
    outputName: 'decoded.tiff',
    outputBitDepth: 16,
  },
};

export function decoderPlan(format: string): DecoderPlan | null {
  return (PLANS as Record<string, DecoderPlan>)[format] ?? null;
}

/** Env override wins, then the managed tools copy, then PATH. */
export function decoderBin(
  format: ExternalDecoderFormat,
  env: Record<string, string | undefined> = process.env,
  toolEnv: ToolPathEnv = {},
  exists?: (candidate: string) => boolean,
): string {
  const plan = PLANS[format];
  return resolveTool(
    [plan.managedDir, plan.tool],
    env[plan.envVar],
    { toolsDir: env.DOCKFLOW_TOOLS_DIR, ...toolEnv },
    exists,
  );
}

export function needsExternalDecoder(format: string | null): format is ExternalDecoderFormat {
  return format !== null && decoderPlan(format) !== null;
}

/** What one external decode preserves, and what it still loses. */
export interface DecoderFidelity {
  format: ExternalDecoderFormat;
  /** The source format can carry HDR (PQ/HLG, gain map, float). */
  hdrCapable: boolean;
  /** Forced decoded-output bit depth; null = the tool decides. */
  outputBitDepth: 16 | 32 | null;
  /** Named remaining losses, in the open. */
  losses: string[];
}

const DOWNSTREAM_FLOAT =
  'decodes land on the layer as a linear float master beside the 8-bit ' +
  'preview cache (document bitDepth 16 for 16-bit decodes, 32 for HDR ' +
  'float, and the document depth follows the deepest master placed ' +
  'into it); pixel tools, destructive filters and retouch edit the ' +
  'master in encoded float space and regenerate the preview, ' +
  '16-bit PNG/TIFF and float TIFF/EXR export encode the master back ' +
  'at full depth, and 8-bit export formats clamp headroom to SDR ' +
  'white at encode time only';

const FIDELITY: Record<ExternalDecoderFormat, DecoderFidelity> = {
  heic: {
    format: 'heic',
    hdrCapable: true,
    outputBitDepth: null,
    losses: [
      'gain-map auxiliary images compose to linear float TIFF from ISO 21496-1 ' +
        'hdrgm XMP, binary tmap item metadata, or Apple MakerNote/XMP headroom; ' +
        'a gain map whose base already holds the HDR rendition decodes as that base ' +
        'only when its signalling survives the PNG intermediate (below)',
      'a PQ/HLG base with no composable gain map refuses by name (its PNG ' +
        'would linearise as sRGB and crush HDR headroom to SDR), as does a ' +
        '>8-bit source the libheif PNG writer emitted at 8 bits',
      DOWNSTREAM_FLOAT,
    ],
  },
  jxl: {
    format: 'jxl',
    hdrCapable: true,
    outputBitDepth: 16,
    losses: [
      'PQ/HLG JPEG XL (cICP transfer 16/18) decodes to linear float TIFF ' +
        'instead of the 16-bit PNG intermediate — PQ at 100 nits = 1.0, HLG ' +
        'scene-linear, primaries converted to linear sRGB — so HDR headroom ' +
        'is not linearised as sRGB and crushed to SDR; PQ/HLG with ' +
        'unrecognised primaries, a non-RGB matrix, or limited range refuses ' +
        'by name; other transfers keep the 16-bit PNG',
      DOWNSTREAM_FLOAT,
    ],
  },
  jp2: {
    format: 'jp2',
    hdrCapable: false,
    outputBitDepth: 16,
    losses: [
      'JP2/JPX/J2K open at 16-bit: CMYK, sYCC and authored-ICC RGB ' +
        'convert through Dockflow colour maths from the exact codestream ' +
        'samples; other enumerated/ICC colour and samples above 16-bit ' +
        'convert through ffmpeg to 16-bit sRGB RGBA; JPM compound ' +
        'containers and JPX compositing layers (multiple codestreams) ' +
        'refuse by name',
      DOWNSTREAM_FLOAT,
    ],
  },
  exr: {
    format: 'exr',
    hdrCapable: true,
    outputBitDepth: 32,
    losses: [
      'EXR float values outside 0..1 are preserved in the 32-bit float TIFF, ' +
        'associated alpha is unpremultiplied to the straight-alpha master ' +
        '(alpha 0 keeps its stored RGB, alpha outside 0..1 unpremultiplies), ' +
        'the display window is the document canvas with the data window ' +
        'cropped/padded onto it, one channel layer is read consistently ' +
        '(unlayered first, never mixed passes), and source chromaticities ' +
        'convert to linear sRGB (scrgb), Bradford-adapted when the white ' +
        'point differs from D65; non-finite samples refuse by name rather ' +
        'than poisoning the float master; scanline none/RLE/ZIP decode in ' +
        'the built-in codec, tiled/deep/PIZ/B44/DWA fall back to ffmpeg ' +
        "(whose display-window and alpha handling is ffmpeg's own)",
      DOWNSTREAM_FLOAT,
    ],
  },
  raw: {
    format: 'raw',
    hdrCapable: true,
    outputBitDepth: 16,
    losses: [DOWNSTREAM_FLOAT],
  },
};

export function decoderFidelity(format: string): DecoderFidelity | null {
  return (FIDELITY as Record<string, DecoderFidelity>)[format] ?? null;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** IHDR bit depth of PNG bytes; null when the bytes are not a PNG. */
export function pngBitDepth(bytes: Uint8Array): number | null {
  if (bytes.length < 26) return null;
  for (let i = 0; i < PNG_SIGNATURE.length; i++) if (bytes[i] !== PNG_SIGNATURE[i]) return null;
  // IHDR is the first chunk: length(4) + 'IHDR' + width(4) + height(4),
  // then the bit-depth byte.
  if (String.fromCharCode(...bytes.subarray(12, 16)) !== 'IHDR') return null;
  return bytes[24] ?? null;
}

/** PNG `cICP` colour coding (ITU-T H.273 code points); null when absent. */
export interface PngCicp {
  primaries: number;
  transfer: number;
  matrix: number;
  fullRange: boolean;
}

export function pngCicp(bytes: Uint8Array): PngCicp | null {
  if (pngBitDepth(bytes) === null) return null;
  let at = 8;
  while (at + 8 <= bytes.length) {
    const length =
      ((bytes[at] ?? 0) << 24) |
      ((bytes[at + 1] ?? 0) << 16) |
      ((bytes[at + 2] ?? 0) << 8) |
      (bytes[at + 3] ?? 0);
    if (length < 0 || at + 12 + length > bytes.length) return null;
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    if (type === 'cICP' && length === 4)
      return {
        primaries: bytes[at + 8] ?? 0,
        transfer: bytes[at + 9] ?? 0,
        matrix: bytes[at + 10] ?? 0,
        fullRange: bytes[at + 11] === 1,
      };
    if (type === 'IDAT' || type === 'IEND') return null;
    at += 12 + length;
  }
  return null;
}

/** Chromaticities for the cICP primaries Dockflow converts from. */
const CICP_PRIMARIES: Record<number, Chromaticities> = {
  1: SRGB_CHROMATICITIES,
  9: [0.708, 0.292, 0.17, 0.797, 0.131, 0.046, 0.3127, 0.329], // BT.2020
  10: [0.68, 0.32, 0.265, 0.69, 0.15, 0.06, 0.314, 0.351], // DCI-P3
  12: [0.68, 0.32, 0.265, 0.69, 0.15, 0.06, 0.3127, 0.329], // Display P3
};

/**
 * Exact 16-bit RGBA samples (little-endian rawvideo) carrying a PQ
 * (transfer 16) or HLG (18) cICP coding, to the linear float TIFF
 * master: PQ linearises at 100 nits = 1.0 and HLG to scene-linear
 * (the DPX HDR convention), primaries convert to linear sRGB.
 * Unrecognised primaries, a non-RGB matrix, or limited range refuse
 * by name rather than guessing an HDR interpretation.
 */
export function hdrCicpSamplesToFloatTiff(
  raw: Buffer,
  width: number,
  height: number,
  cicp: PngCicp,
): Buffer {
  if (cicp.transfer !== 16 && cicp.transfer !== 18)
    throw new Error(`cICP transfer ${cicp.transfer} is not PQ/HLG — refusing the HDR conversion.`);
  if (cicp.matrix !== 0 || !cicp.fullRange)
    throw new Error(
      `PQ/HLG image with cICP matrix ${cicp.matrix} / ` +
        `${cicp.fullRange ? 'full' : 'limited'} range is not opened yet ` +
        '(full-range RGB is) — refusing to misread its HDR values.',
    );
  const chromaticities = CICP_PRIMARIES[cicp.primaries];
  if (!chromaticities)
    throw new Error(
      `PQ/HLG image with cICP primaries ${cicp.primaries} is not opened yet ` +
        '(BT.709, BT.2020, DCI-P3 and Display P3 are) — refusing to guess ' +
        'its HDR colour.',
    );
  const pixels = width * height;
  if (raw.length !== pixels * 8)
    throw new Error(
      `HDR decode produced ${raw.length} raw sample bytes for ${width}x${height} ` +
        `(expected ${pixels * 8}) — refusing the mismatched image.`,
    );
  const toLinear = cicp.transfer === 16 ? pqToLinear : hlgToLinear;
  const rgba = new Float32Array(pixels * 4);
  for (let pixel = 0; pixel < pixels; pixel++) {
    for (let channel = 0; channel < 3; channel++)
      rgba[pixel * 4 + channel] = toLinear(raw.readUInt16LE((pixel * 4 + channel) * 2) / 65535);
    rgba[pixel * 4 + 3] = raw.readUInt16LE((pixel * 4 + 3) * 2) / 65535;
  }
  convertPrimariesToSrgb(rgba, chromaticities);
  const tiff = floatTiff(width, height, rgba);
  const info = floatTiffInfo(tiff);
  if (info?.bitsPerSample !== 32 || info?.sampleFormat !== 3)
    throw new Error('HDR float TIFF verification failed — refusing the unverified image.');
  return tiff;
}

const INPUT_EXT: Record<ExternalDecoderFormat, string> = {
  heic: 'heic',
  jxl: 'jxl',
  jp2: 'jp2',
  exr: 'exr',
  raw: 'dng',
};

/** Dimensions from ffmpeg's input Stream line; null when absent. */
export function ffmpegStreamDimensions(stderr: string): { width: number; height: number } | null {
  const match = /Stream #\d+:\d+.*Video: [^,]+, [^,]+, (\d+)x(\d+)/.exec(stderr);
  if (!match) return null;
  return { width: Number(match[1]), height: Number(match[2]) };
}

/**
 * EXR planar float rawvideo (G,B,R,A planes) to linear float TIFF.
 * Byte count must match the Stream dimensions exactly — a mismatch
 * refuses rather than guessing a shape for HDR pixels.
 */
export function exrRawToFloatTiff(raw: Buffer, stderr: string, source?: Buffer): Buffer {
  const dimensions = ffmpegStreamDimensions(stderr);
  if (!dimensions)
    throw new Error('EXR decode via ffmpeg reported no stream dimensions — refusing to guess.');
  const { width, height } = dimensions;
  const pixels = width * height;
  if (raw.length !== pixels * 16)
    throw new Error(
      `EXR decode via ffmpeg produced ${raw.length} raw float bytes for ` +
        `${width}x${height} (expected ${pixels * 16}) — refusing the mismatched image.`,
    );
  const planes = new Float32Array(raw.buffer, raw.byteOffset, pixels * 4);
  const rgba = new Float32Array(pixels * 4);
  // gbrapf32le plane order is G, B, R, A.
  for (let pixel = 0; pixel < pixels; pixel++) {
    rgba[pixel * 4] = planes[pixels * 2 + pixel] ?? 0;
    rgba[pixel * 4 + 1] = planes[pixel] ?? 0;
    rgba[pixel * 4 + 2] = planes[pixels + pixel] ?? 0;
    rgba[pixel * 4 + 3] = planes[pixels * 3 + pixel] ?? 1;
  }
  // EXR colour is associated (premultiplied by alpha); the master is
  // straight-alpha, so unpremultiply exactly as the built-in codec does.
  for (let pixel = 0; pixel < pixels; pixel++) {
    const alpha = rgba[pixel * 4 + 3] ?? 1;
    if (alpha !== 0 && alpha !== 1)
      for (let channel = 0; channel < 3; channel++) rgba[pixel * 4 + channel]! /= alpha;
  }
  for (let i = 0; i < rgba.length; i++)
    if (!Number.isFinite(rgba[i]))
      throw new Error(
        'EXR decode produced a non-finite sample (NaN/Infinity) — refusing ' +
          'rather than poisoning the float master and its preview.',
      );
  // ffmpeg passes EXR float values through unconverted (verified with
  // an AP0 file: R=1 stays R=1), so primaries conversion is ours:
  // chromaticities from the source header, Rec.709/D65 when absent.
  if (source) {
    const chromaticities = parseExrChromaticities(source);
    if (chromaticities) convertPrimariesToSrgb(rgba, chromaticities);
  }
  const tiff = floatTiff(width, height, rgba);
  const info = floatTiffInfo(tiff);
  if (info?.bitsPerSample !== 32 || info?.sampleFormat !== 3)
    throw new Error('EXR float TIFF verification failed — refusing the unverified image.');
  return tiff;
}

/**
 * HEIC gain-map composition: when libheif wrote a gain-map auxiliary
 * PNG and gain-map metadata accompanies it — ISO 21496-1 `hdrgm` XMP
 * first, then the binary `tmap` item, then Apple headroom from XMP
 * or the MakerNote — compose to linear float TIFF. Metadata claiming
 * a gain map with no auxiliary image refuses rather than silently
 * dropping the HDR rendition; a base that already holds the HDR
 * rendition decodes as itself.
 */
async function composeHeicIfGainMap(dir: string, basePng: Buffer, source: Buffer): Promise<Buffer> {
  const files = await readdir(dir);
  const xmpName = files.find((f) => f.endsWith('.xmp'));
  const xmp = xmpName ? await readFile(join(dir, xmpName), 'utf8') : '';
  let metadata: GainMapMetadata | null = xmp ? parseGainMapXmp(xmp) : null;
  if (!metadata) {
    const tmap = extractHeifItemData(source, 'tmap');
    if (tmap) metadata = parseTmapMetadata(tmap);
    else if (heifBrands(source).includes('tmap'))
      throw new Error(
        'HEIC declares the tmap brand but no tmap item data could be extracted — ' +
          'refusing to silently drop the HDR rendition.',
      );
  }
  let appleHeadroom: number | null = null;
  if (!metadata) {
    appleHeadroom = parseAppleGainMapXmp(xmp).headroom;
    if (appleHeadroom === null) {
      const exifName = files.find((f) => f.endsWith('.exif'));
      const exif = exifName
        ? await readFile(join(dir, exifName))
        : extractHeifItemData(source, 'Exif');
      if (exif) appleHeadroom = parseAppleMakerNoteHeadroom(exif);
    }
  }
  if (!metadata && appleHeadroom === null) {
    assertHeicBasePreserved(source, pngBitDepth(basePng));
    return basePng;
  }
  if (metadata?.baseRenditionIsHdr) {
    assertHeicBasePreserved(source, pngBitDepth(basePng));
    return basePng;
  }
  const aux = files.filter((f) => f.endsWith('.png') && f !== 'decoded.png');
  const gainName =
    aux.find((f) => f.toLowerCase().includes('gain')) ?? (aux.length === 1 ? aux[0] : undefined);
  if (!gainName)
    throw new Error(
      'HEIC carries gain-map metadata but heif-convert wrote no identifiable ' +
        'gain-map auxiliary image — refusing to silently drop the HDR rendition.',
    );
  const gainPng = await readFile(join(dir, gainName));
  const composed = metadata
    ? await composeHeicGainMap(basePng, gainPng, metadata)
    : await composeHeicAppleGainMap(basePng, gainPng, appleHeadroom ?? 1);
  const info = floatTiffInfo(composed);
  if (info?.bitsPerSample !== 32 || info?.sampleFormat !== 3)
    throw new Error(
      'HEIC gain-map float TIFF verification failed — refusing the unverified image.',
    );
  return composed;
}

/**
 * JPEG 2000 colour Dockflow converts itself: CMYK and sYCC
 * enumerated containers and authored-ICC RGB decode through ffmpeg
 * to exact 16-bit component samples (rawvideo, no range or channel
 * reinterpretation), then convert to linear sRGB and land as the
 * same 16-bit PNG intermediate as the generic path. JPM compound
 * containers and JPX compositing layers refuse by name. Null when
 * the generic ffmpeg conversion stands (sRGB/grey/unknown colour).
 */
async function decodeJpeg2000Colour(
  bin: string,
  input: string,
  output: string,
  buffer: Buffer,
): Promise<Buffer | null> {
  const info = parseJpeg2000Container(buffer);
  if (!info) return null;
  if (info.brand === 'jpm')
    throw new Error(
      'JPM compound JPEG 2000 containers are not opened yet (JP2, JPX and ' +
        'raw J2K are) — stated plainly, not faked.',
    );
  if (info.codestreams > 1)
    throw new Error(
      `JPX compositing layers (${info.codestreams} codestreams) are not ` +
        'opened yet; single-codestream JPX is.',
    );
  const colour = info.colour;
  if (!colour) return null;
  const isCmyk = colour.kind === 'enumerated' && colour.value === JPEG2000_ENUMERATED.cmyk;
  const isSycc = colour.kind === 'enumerated' && colour.value === JPEG2000_ENUMERATED.sycc;
  const isIcc = colour.kind === 'icc' && recognisedIccSpace(colour.profile) !== null;
  if (!isCmyk && !isSycc && !isIcc) return null;
  if (info.components > 4)
    throw new Error(
      `JPEG 2000 ${isCmyk ? 'CMYK' : isSycc ? 'sYCC' : 'ICC'} with ` +
        `${info.components} components is not opened (at most 4 are).`,
    );
  const pixFmt = isSycc
    ? info.components === 4
      ? 'yuva444p16le'
      : 'yuv444p16le'
    : info.components === 4
      ? 'rgba64le'
      : 'rgb48le';
  await run(
    bin,
    [
      '-hide_banner',
      '-nostdin',
      '-loglevel',
      'error',
      '-y',
      '-i',
      input,
      '-frames:v',
      '1',
      '-pix_fmt',
      pixFmt,
      '-f',
      'rawvideo',
      output,
    ],
    { timeout: 120_000, maxBuffer: 16 * 1024 * 1024 },
  );
  const raw = await readFile(output);
  const pixels = info.width * info.height;
  if (raw.length !== pixels * info.components * 2)
    throw new Error(
      `JPEG 2000 decode via ffmpeg produced ${raw.length} raw sample bytes for ` +
        `${info.width}x${info.height}x${info.components} (expected ` +
        `${pixels * info.components * 2}) — refusing the mismatched image.`,
    );
  const samples = new Float32Array(pixels * info.components);
  for (let index = 0; index < samples.length; index++) {
    // sYCC rawvideo is planar; the rest interleaved.
    const source = isSycc
      ? (index % info.components) * pixels + Math.floor(index / info.components)
      : index;
    samples[index] = raw.readUInt16LE(source * 2) / 65535;
  }
  const linear = jpeg2000SamplesToLinear(samples, info);
  if (!linear)
    throw new Error('JPEG 2000 colour conversion produced no image — refusing the guess.');
  return encodeDepth16(linear, info.width, info.height, 'png');
}

/**
 * Decode HEIC/JXL/JP2/EXR/RAW bytes to the HDR-preserving intermediate:
 * 16-bit PNG (JXL/JP2), 32-bit float TIFF (EXR, PQ/HLG JXL, composed
 * HEIC gain map),
 * PNG (HEIC base), 16-bit TIFF (RAW). Sharp reads all of them.
 */
export async function decodeExternalImage(
  format: ExternalDecoderFormat,
  buffer: Buffer,
  env: Record<string, string | undefined> = process.env,
): Promise<Buffer> {
  const plan = PLANS[format];
  const bin = decoderBin(format, env);
  const dir = await mkdtemp(join(tmpdir(), 'dockflow-decode-'));
  try {
    const input = join(dir, `input.${INPUT_EXT[format]}`);
    const output = join(dir, plan.outputName);
    await writeFile(input, buffer);
    if (format === 'jp2') {
      try {
        const colourDecoded = await decodeJpeg2000Colour(
          bin,
          input,
          join(dir, 'decoded.raw'),
          buffer,
        );
        if (colourDecoded) return colourDecoded;
      } catch (e) {
        const err = e as NodeJS.ErrnoException;
        if (err.code === 'ENOENT')
          throw new Error(
            `JP2 decoding needs ${plan.tool} on the server ` +
              `(set ${plan.envVar}, or run bun .dev/scripts/provision-tools.ts --install); ` +
              'it is not installed — stated plainly, not faked.',
          );
        throw e;
      }
    }
    let stderr = '';
    try {
      ({ stderr } = await run(bin, plan.args(input, output), {
        timeout: 120_000,
        maxBuffer: 16 * 1024 * 1024,
      }));
    } catch (e) {
      const err = e as NodeJS.ErrnoException;
      if (err.code === 'ENOENT')
        throw new Error(
          `${format.toUpperCase()} decoding needs ${plan.tool} on the server ` +
            `(set ${plan.envVar}, or run bun .dev/scripts/provision-tools.ts --install); ` +
            'it is not installed — stated plainly, not faked.',
        );
      throw new Error(
        `${format.toUpperCase()} decode via ${plan.tool} failed: ${err.message.slice(0, 500)}`,
      );
    }
    if (format === 'raw') {
      // dcraw_emu writes <input>.tiff beside the input.
      const produced = (await readdir(dir)).find((f) => f.endsWith('.tiff'));
      if (!produced) throw new Error('RAW decode via dcraw_emu produced no TIFF output.');
      return await readFile(join(dir, produced));
    }
    if (format === 'exr') return exrRawToFloatTiff(await readFile(output), stderr, buffer);
    const decoded = await readFile(output);
    if (format === 'heic') return await composeHeicIfGainMap(dir, decoded, buffer);
    if (plan.outputBitDepth !== null && pngBitDepth(decoded) !== plan.outputBitDepth)
      throw new Error(
        `${format.toUpperCase()} decode via ${plan.tool} produced ` +
          `${pngBitDepth(decoded) ?? 'non-PNG'} bit depth, not the forced ` +
          `${plan.outputBitDepth}-bit HDR-preserving output — refusing the ` +
          'silently downconverted image.',
      );
    if (format === 'jxl') {
      // PQ/HLG values in the 16-bit PNG would linearise as sRGB
      // downstream and lose their headroom; re-decode to the exact
      // 16-bit samples and land them as a linear float master.
      const cicp = pngCicp(decoded);
      if (cicp && (cicp.transfer === 16 || cicp.transfer === 18)) {
        const rawOutput = join(dir, 'decoded-hdr.raw');
        await run(
          bin,
          [
            '-hide_banner',
            '-nostdin',
            '-loglevel',
            'error',
            '-y',
            '-i',
            input,
            '-frames:v',
            '1',
            '-pix_fmt',
            'rgba64le',
            '-f',
            'rawvideo',
            rawOutput,
          ],
          { timeout: 120_000, maxBuffer: 16 * 1024 * 1024 },
        );
        return hdrCicpSamplesToFloatTiff(
          await readFile(rawOutput),
          decoded.readUInt32BE(16),
          decoded.readUInt32BE(20),
          cicp,
        );
      }
    }
    return decoded;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * EXR bytes to the linear float TIFF master: the built-in scanline
 * codec first (half/float/uint channels, none/RLE/ZIP, associated
 * alpha unpremultiplied, chromaticities to linear sRGB), ffmpeg for
 * the shapes it names as unsupported (tiled/deep/PIZ/B44/DWA).
 * Corrupt files refuse with the codec's own error, never a guess.
 */
export async function decodeExrToFloatTiff(
  buffer: Buffer,
  env: Record<string, string | undefined> = process.env,
): Promise<Buffer> {
  try {
    const image = decodeExr(buffer);
    for (let i = 0; i < image.rgba.length; i++)
      if (!Number.isFinite(image.rgba[i]))
        throw new Error(
          'EXR decode produced a non-finite sample (NaN/Infinity) — refusing ' +
            'rather than poisoning the float master and its preview.',
        );
    return floatTiff(image.width, image.height, image.rgba);
  } catch (e) {
    if (!/built-in codec/.test((e as Error).message)) throw e;
    return decodeExternalImage('exr', buffer, env);
  }
}
