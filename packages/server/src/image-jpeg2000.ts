/**
 * JPEG 2000 write (PLAN 27): JP2 or JPX container, or raw J2K
 * codestream, encoded server-side by the same ffmpeg the decoder
 * plans resolve (env override, managed tools copy, PATH —
 * `image-decoders.ts`), through its libopenjpeg encoder. No new
 * dependency: sharp/libvips in the current stack carries no JPEG
 * 2000 codec and GraphicsMagick builds without the delegate, while
 * the provisioned ffmpeg already decodes JXL/EXR and encodes via
 * libopenjpeg (verified by the provisioner). Fail-closed: a missing
 * ffmpeg or an ffmpeg built without libopenjpeg throws naming the
 * tool — never a silently substituted format.
 *
 * ffmpeg encodes the codestream components; Dockflow authors the
 * container boxes itself (`image-jpeg2000-boxes.ts`): JPX brand,
 * colour specification (enumerated sRGB/sYCC/CMYK, or a
 * restricted-ICC `colr` box with the authored binary profile for
 * sRGB/Adobe RGB/ProPhoto/Display P3, pixels converted into that
 * space), channel definitions and capture resolution. Samples
 * clamp to the declared space at 8 or 16 bits (HDR headroom above
 * 1.0 is spent, stated in the format registry), alpha is
 * configurable and premultiplies over black when dropped, and
 * compression is reversible-lossless by default or
 * irreversible-lossy at a configurable ratio. JPM compound
 * containers and >16-bit samples remain, refused by name.
 */
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { decoderBin } from './image-decoders';
import {
  type Jpeg2000ColourSpace,
  jpeg2000ComponentSamples,
  parseJpeg2000Container,
  wrapJpeg2000Container,
} from './image-jpeg2000-boxes';
import { checkLegacySize } from './image-legacy-shared';

const run = promisify(execFile);

export type { Jpeg2000ColourSpace };

export interface Jpeg2000WriteOptions {
  /** Sample depth; export defaults to the document depth (8 or 16). */
  bitDepth?: 8 | 16 | undefined;
  /** Write the alpha channel; without it, premultiply over black. */
  alpha?: boolean | undefined;
  /** Reversible lossless (default); false writes irreversible lossy. */
  lossless?: boolean | undefined;
  /** Lossy target compression ratio (default 10, above 1). */
  compressionRatio?: number | undefined;
  /** JP2 container (default), JPX container, or raw J2K codestream. */
  container?: 'jp2' | 'jpx' | 'j2k' | undefined;
  /**
   * Declared colour space (default sRGB enumerated): sYCC or CMYK
   * enumerated, or an RGB working space carried by an embedded ICC
   * profile (pixels converted into it).
   */
  colourSpace?: Jpeg2000ColourSpace | undefined;
  /**
   * Embed the authored binary ICC profile in the `colr` box
   * (required for non-sRGB RGB spaces; sRGB then encodes with the
   * profile's gamma TRC instead of the enumerated sRGB curve).
   */
  embedProfile?: boolean | undefined;
  /** Capture resolution written to the JP2/JPX `res` box, in dpi. */
  resolutionDpi?: number | undefined;
  /** CMYK grey-component replacement 0..1 (default 1). */
  cmykGcr?: number | undefined;
  /** CMYK total ink limit 0..4 (default 3). */
  cmykInkLimit?: number | undefined;
  /**
   * Wavelet resolution levels; default derives from the smaller
   * side (capped at 6), because libopenjpeg refuses more levels
   * than the tile size supports.
   */
  resolutions?: number | undefined;
}

/** Resolution levels libopenjpeg accepts for this image size. */
export function jpeg2000Resolutions(width: number, height: number): number {
  return Math.max(1, Math.min(6, Math.floor(Math.log2(Math.min(width, height))) + 1));
}

const JP2_SIGNATURE = [0x00, 0x00, 0x00, 0x0c, 0x6a, 0x50, 0x20, 0x20, 0x0d, 0x0a, 0x87, 0x0a];

/** True when bytes carry the JP2/JPX signature box or a J2K codestream. */
export function isJpeg2000(bytes: Uint8Array, container: 'jp2' | 'jpx' | 'j2k'): boolean {
  if (container === 'j2k')
    return bytes[0] === 0xff && bytes[1] === 0x4f && bytes[2] === 0xff && bytes[3] === 0x51;
  if (!JP2_SIGNATURE.every((byte, index) => bytes[index] === byte)) return false;
  return parseJpeg2000Container(bytes)?.brand === container;
}

interface ResolvedOptions {
  bitDepth: 8 | 16;
  alpha: boolean;
  lossless: boolean;
  ratio: number;
  container: 'jp2' | 'jpx' | 'j2k';
  colourSpace: Jpeg2000ColourSpace;
  embedProfile: boolean;
  resolutionDpi: number | undefined;
  cmykGcr: number;
  cmykInkLimit: number;
  resolutions: number;
}

const COLOUR_SPACES: Jpeg2000ColourSpace[] = [
  'srgb',
  'adobe-rgb',
  'prophoto',
  'display-p3',
  'sycc',
  'cmyk',
];

function resolveOptions(
  width: number,
  height: number,
  rgba: Float32Array,
  options: Jpeg2000WriteOptions,
): ResolvedOptions {
  checkLegacySize('JPEG 2000', width, height);
  if (rgba.length !== width * height * 4)
    throw new Error(`JPEG 2000 write got ${rgba.length} samples for ${width}x${height}.`);
  const bitDepth = options.bitDepth ?? 8;
  if (bitDepth !== 8 && bitDepth !== 16)
    throw new Error(`JPEG 2000 write bit depth ${bitDepth} is not written (8/16 are).`);
  const lossless = options.lossless ?? true;
  const ratio = options.compressionRatio ?? 10;
  if (!lossless && !(Number.isFinite(ratio) && ratio > 1 && ratio <= 1000))
    throw new Error(
      `JPEG 2000 lossy compression ratio ${ratio} is not written (above 1, at most 1000).`,
    );
  const container = options.container ?? 'jp2';
  if (container !== 'jp2' && container !== 'jpx' && container !== 'j2k')
    throw new Error(
      `JPEG 2000 container ${container} is not written (jp2/jpx/j2k are; ` +
        'JPM compound containers remain).',
    );
  const colourSpace = options.colourSpace ?? 'srgb';
  if (!COLOUR_SPACES.includes(colourSpace))
    throw new Error(`JPEG 2000 colour space ${colourSpace} is not written.`);
  const rgbSpace = colourSpace !== 'sycc' && colourSpace !== 'cmyk';
  const embedProfile = options.embedProfile ?? (rgbSpace && colourSpace !== 'srgb');
  if (embedProfile && !rgbSpace)
    throw new Error(
      `JPEG 2000 ${colourSpace.toUpperCase()} writes declare the enumerated ` +
        'colourspace; an embedded ICC profile for it is not written.',
    );
  if (rgbSpace && colourSpace !== 'srgb' && !embedProfile)
    throw new Error(
      `JPEG 2000 ${colourSpace} writes need embedProfile (no enumerated ` +
        'colourspace exists for it; the ICC profile declares the space).',
    );
  if (container === 'j2k' && (colourSpace !== 'srgb' || embedProfile || options.resolutionDpi))
    throw new Error(
      'JPEG 2000 raw J2K codestreams carry no colour or resolution boxes; ' +
        'write the JP2 or JPX container for a declared colour space, ' +
        'embedded profile or capture resolution.',
    );
  const alpha = options.alpha ?? true;
  if (colourSpace === 'cmyk' && alpha)
    throw new Error(
      'JPEG 2000 CMYK writes carry no alpha channel (the provisioned ' +
        'encoder takes at most four components); write alpha: false, ' +
        'which premultiplies over black.',
    );
  const resolutionDpi = options.resolutionDpi;
  if (
    resolutionDpi !== undefined &&
    !(Number.isFinite(resolutionDpi) && resolutionDpi >= 1 && resolutionDpi <= 100_000)
  )
    throw new Error(
      `JPEG 2000 capture resolution ${resolutionDpi} dpi is not written (1..100000 are).`,
    );
  const cmykGcr = options.cmykGcr ?? 1;
  if (!(Number.isFinite(cmykGcr) && cmykGcr >= 0 && cmykGcr <= 1))
    throw new Error(`JPEG 2000 CMYK grey-component replacement ${cmykGcr} is not written (0..1).`);
  const cmykInkLimit = options.cmykInkLimit ?? 3;
  if (!(Number.isFinite(cmykInkLimit) && cmykInkLimit > 0 && cmykInkLimit <= 4))
    throw new Error(
      `JPEG 2000 CMYK ink limit ${cmykInkLimit} is not written (above 0, at most 4).`,
    );
  const maxResolutions = jpeg2000Resolutions(width, height);
  const resolutions = options.resolutions ?? maxResolutions;
  if (!Number.isInteger(resolutions) || resolutions < 1 || resolutions > maxResolutions)
    throw new Error(
      `JPEG 2000 resolutions ${resolutions} is not written for ${width}x${height} ` +
        `(1..${maxResolutions} are).`,
    );
  return {
    bitDepth,
    alpha,
    lossless,
    ratio,
    container,
    colourSpace,
    embedProfile,
    resolutionDpi,
    cmykGcr,
    cmykInkLimit,
    resolutions,
  };
}

/**
 * Exact rawvideo component samples for the declared colour space.
 * sYCC rides the planar YUV formats so libopenjpeg treats the
 * components as YCbCr (no RGB component transform); CMYK rides the
 * four-channel format, its samples relabelled by the container's
 * colour specification and channel definitions. Rawvideo keeps
 * container handling from rounding samples between the composite
 * and the codec.
 */
function rawIntermediate(
  rgba: Float32Array,
  width: number,
  height: number,
  resolved: ResolvedOptions,
): { data: Buffer; pixFmt: string; components: number; colourChannels: number } {
  const { samples, components, colourChannels } = jpeg2000ComponentSamples(rgba, resolved);
  const deep = resolved.bitDepth === 16;
  const max = deep ? 65535 : 255;
  const planar = resolved.colourSpace === 'sycc';
  const pixels = width * height;
  const data = Buffer.alloc(samples.length * (deep ? 2 : 1));
  const write = (value: number, index: number) => {
    const sample = Math.round(Math.min(1, Math.max(0, value)) * max);
    if (deep) data.writeUInt16LE(sample, index * 2);
    else data[index] = sample;
  };
  if (planar)
    for (let component = 0; component < components; component++)
      for (let pixel = 0; pixel < pixels; pixel++)
        write(samples[pixel * components + component] ?? 0, component * pixels + pixel);
  else
    samples.forEach((sample, index) => {
      write(sample, index);
    });
  const pixFmt =
    resolved.colourSpace === 'sycc'
      ? resolved.alpha
        ? deep
          ? 'yuva444p16le'
          : 'yuva444p'
        : deep
          ? 'yuv444p16le'
          : 'yuv444p'
      : components === 4
        ? deep
          ? 'rgba64le'
          : 'rgba'
        : deep
          ? 'rgb48le'
          : 'rgb24';
  return { data, pixFmt, components, colourChannels };
}

function ffmpegArgs(
  width: number,
  height: number,
  resolved: ResolvedOptions,
  pixFmt: string,
  input: string,
  output: string,
): string[] {
  return [
    '-hide_banner',
    '-nostdin',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'rawvideo',
    '-pix_fmt',
    pixFmt,
    '-s',
    `${width}x${height}`,
    '-i',
    input,
    '-frames:v',
    '1',
    '-pix_fmt',
    pixFmt,
    '-c:v',
    'libopenjpeg',
    '-format',
    'j2k',
    '-numresolution',
    String(resolved.resolutions),
    ...(resolved.lossless
      ? []
      : ['-irreversible', '1', '-compression_level', String(Math.round(resolved.ratio))]),
    output,
  ];
}

async function runEncoder(bin: string, args: string[]): Promise<void> {
  try {
    await run(bin, args, { timeout: 120_000, maxBuffer: 16 * 1024 * 1024 });
  } catch (e) {
    const err = e as NodeJS.ErrnoException & { stderr?: string };
    if (err.code === 'ENOENT')
      throw new Error(
        'JPEG 2000 writing needs ffmpeg with the libopenjpeg encoder on the server ' +
          '(set DOCKFLOW_FFMPEG, or run bun .dev/scripts/provision-tools.ts --install); ' +
          'it is not installed — stated plainly, not faked.',
      );
    const detail = `${err.stderr ?? ''} ${err.message}`.trim().slice(0, 500);
    throw new Error(
      `JPEG 2000 encode via ffmpeg/libopenjpeg failed: ${detail}` +
        (/unknown encoder|encoder.*not found/i.test(detail)
          ? ' — this ffmpeg is built without libopenjpeg; provision one that carries it.'
          : ''),
    );
  }
}

/** Encode the linear float composite as JPEG 2000 bytes. */
export async function encodeJpeg2000(
  width: number,
  height: number,
  rgba: Float32Array,
  options: Jpeg2000WriteOptions = {},
  env: Record<string, string | undefined> = process.env,
): Promise<Buffer> {
  const resolved = resolveOptions(width, height, rgba, options);
  const bin = decoderBin('jp2', env);
  const dir = await mkdtemp(join(tmpdir(), 'dockflow-jp2-'));
  try {
    const input = join(dir, 'input.raw');
    const output = join(dir, 'output.j2k');
    const intermediate = rawIntermediate(rgba, width, height, resolved);
    await writeFile(input, intermediate.data);
    await runEncoder(bin, ffmpegArgs(width, height, resolved, intermediate.pixFmt, input, output));
    const codestream = await readFile(output);
    if (!isJpeg2000(codestream, 'j2k'))
      throw new Error(
        'JPEG 2000 encode via ffmpeg produced bytes without the J2K ' +
          'codestream signature — refusing the unverified output.',
      );
    if (resolved.container === 'j2k') return codestream;
    const wrapped = wrapJpeg2000Container(codestream, {
      brand: resolved.container,
      width,
      height,
      components: intermediate.components,
      bitDepth: resolved.bitDepth,
      colourChannels: intermediate.colourChannels,
      alpha: resolved.alpha,
      colourSpace: resolved.colourSpace,
      embedProfile: resolved.embedProfile,
      resolutionDpi: resolved.resolutionDpi,
    });
    const parsed = parseJpeg2000Container(wrapped);
    if (
      parsed?.brand !== resolved.container ||
      parsed.width !== width ||
      parsed.height !== height ||
      parsed.components !== intermediate.components
    )
      throw new Error(
        `JPEG 2000 ${resolved.container.toUpperCase()} container verification failed — ` +
          'refusing the unverified output.',
      );
    return wrapped;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
