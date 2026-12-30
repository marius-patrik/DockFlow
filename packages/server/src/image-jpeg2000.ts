/**
 * JPEG 2000 write (PLAN 27): JP2 container or raw J2K codestream
 * encoded server-side by the same ffmpeg the decoder plans resolve
 * (env override, managed tools copy, PATH — `image-decoders.ts`),
 * through its libopenjpeg encoder. No new dependency: sharp/libvips
 * in the current stack carries no JPEG 2000 codec and
 * GraphicsMagick builds without the delegate, while the provisioned
 * ffmpeg already decodes JXL/EXR and encodes via libopenjpeg
 * (verified by the provisioner). Fail-closed: a missing ffmpeg or
 * an ffmpeg built without libopenjpeg throws naming the tool —
 * never a silently substituted format.
 *
 * The encoder takes the linear sRGB straight-alpha float composite,
 * like the legacy/film writers: samples clamp to the sRGB cube at
 * 8 or 16 bits (HDR headroom above 1.0 is spent, stated in the
 * format registry), alpha is configurable and premultiplies over
 * black when dropped, and compression is reversible-lossless by
 * default or irreversible-lossy at a configurable ratio.
 */
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { decoderBin } from './image-decoders';
import { encoded16Samples, linearToSrgbEncoded } from './image-depth';
import { checkLegacySize } from './image-legacy-shared';

const run = promisify(execFile);

export interface Jpeg2000WriteOptions {
  /** Sample depth; export defaults to the document depth (8 or 16). */
  bitDepth?: 8 | 16 | undefined;
  /** Write the alpha channel; without it, premultiply over black. */
  alpha?: boolean | undefined;
  /** Reversible lossless (default); false writes irreversible lossy. */
  lossless?: boolean | undefined;
  /** Lossy target compression ratio (default 10, above 1). */
  compressionRatio?: number | undefined;
  /** JP2 container (default) or raw J2K codestream. */
  container?: 'jp2' | 'j2k' | undefined;
  /**
   * Wavelet resolution levels; default derives from the smaller
   * side (capped at 6), because libopenjpeg refuses more levels
   * than the tile size supports.
   */
  resolutions?: number | undefined;
}

const clamp01 = (value: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

/** Resolution levels libopenjpeg accepts for this image size. */
export function jpeg2000Resolutions(width: number, height: number): number {
  return Math.max(1, Math.min(6, Math.floor(Math.log2(Math.min(width, height))) + 1));
}

const JP2_SIGNATURE = [0x00, 0x00, 0x00, 0x0c, 0x6a, 0x50, 0x20, 0x20, 0x0d, 0x0a, 0x87, 0x0a];

/** True when bytes carry the JP2 signature box or a J2K codestream. */
export function isJpeg2000(bytes: Uint8Array, container: 'jp2' | 'j2k'): boolean {
  if (container === 'j2k')
    return bytes[0] === 0xff && bytes[1] === 0x4f && bytes[2] === 0xff && bytes[3] === 0x51;
  return JP2_SIGNATURE.every((byte, index) => bytes[index] === byte);
}

interface ResolvedOptions {
  bitDepth: 8 | 16;
  alpha: boolean;
  lossless: boolean;
  ratio: number;
  container: 'jp2' | 'j2k';
  resolutions: number;
}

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
  const maxResolutions = jpeg2000Resolutions(width, height);
  const resolutions = options.resolutions ?? maxResolutions;
  if (!Number.isInteger(resolutions) || resolutions < 1 || resolutions > maxResolutions)
    throw new Error(
      `JPEG 2000 resolutions ${resolutions} is not written for ${width}x${height} ` +
        `(1..${maxResolutions} are).`,
    );
  return {
    bitDepth,
    alpha: options.alpha ?? true,
    lossless,
    ratio,
    container: options.container ?? 'jp2',
    resolutions,
  };
}

/**
 * Exact sRGB rawvideo samples for the linear composite, straight
 * alpha or premultiplied over black when alpha drops. Rawvideo
 * keeps container alpha handling from rounding samples between
 * the composite and the codec.
 */
function rawIntermediate(rgba: Float32Array, resolved: ResolvedOptions): Buffer {
  const pixels = new Float32Array(rgba.length);
  for (let at = 0; at < rgba.length; at += 4) {
    const a = clamp01(rgba[at + 3] ?? 1);
    for (let channel = 0; channel < 3; channel++)
      pixels[at + channel] = (rgba[at + channel] ?? 0) * (resolved.alpha ? 1 : a);
    pixels[at + 3] = resolved.alpha ? a : 1;
  }
  if (resolved.bitDepth === 16) {
    const samples = encoded16Samples(pixels);
    const intermediate = Buffer.alloc(samples.length * 2);
    samples.forEach((sample, index) => {
      intermediate.writeUInt16LE(sample, index * 2);
    });
    return intermediate;
  }
  const intermediate = Buffer.alloc(pixels.length);
  for (let at = 0; at < pixels.length; at += 4) {
    for (let channel = 0; channel < 3; channel++)
      intermediate[at + channel] = Math.round(
        clamp01(linearToSrgbEncoded(pixels[at + channel] ?? 0)) * 255,
      );
    intermediate[at + 3] = Math.round(clamp01(pixels[at + 3] ?? 1) * 255);
  }
  return intermediate;
}

function ffmpegArgs(
  width: number,
  height: number,
  resolved: ResolvedOptions,
  input: string,
  output: string,
): string[] {
  const deep = resolved.bitDepth === 16;
  return [
    '-hide_banner',
    '-nostdin',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'rawvideo',
    '-pix_fmt',
    deep ? 'rgba64le' : 'rgba',
    '-s',
    `${width}x${height}`,
    '-i',
    input,
    '-frames:v',
    '1',
    '-pix_fmt',
    resolved.alpha ? (deep ? 'rgba64le' : 'rgba') : deep ? 'rgb48le' : 'rgb24',
    '-c:v',
    'libopenjpeg',
    '-format',
    resolved.container,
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
    const output = join(dir, `output.${resolved.container}`);
    await writeFile(input, rawIntermediate(rgba, resolved));
    await runEncoder(bin, ffmpegArgs(width, height, resolved, input, output));
    const encoded = await readFile(output);
    if (!isJpeg2000(encoded, resolved.container))
      throw new Error(
        `JPEG 2000 encode via ffmpeg produced bytes without the ` +
          `${resolved.container.toUpperCase()} signature — refusing the unverified output.`,
      );
    return encoded;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
