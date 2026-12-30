/**
 * JPEG XL write + ICC embed/extract/strip (PLAN 27) through the
 * provisioned ffmpeg/libjxl — the same tool the decoder plans
 * resolve (env override, managed tools copy, PATH). No new
 * dependency. A JPEG XL profile lives in the codestream metadata,
 * not a container box, so embedding rides the profile through a
 * PNG intermediate: decode to the depth-carrying 16-bit PNG,
 * swap its iCCP chunk, and re-encode losslessly (distance 0), so
 * the decoded pixels survive byte-for-value at their depth.
 * Animated / partial (`jxlp`) codestreams refuse by name rather
 * than silently keeping one frame. A missing ffmpeg or one built
 * without libjxl throws naming the tool.
 */
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { deflateSync, inflateSync } from 'node:zlib';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  embedPngIcc,
  extractPngIccCompressed,
  sniffIccContainer,
  stripPngIcc,
} from '@dockflow/plugin-image/functions/image-colour';
import { decodeExternalImage, decoderBin, pngBitDepth } from './image-decoders';

const run = promisify(execFile);

export interface JxlWriteOptions {
  /** Lossless (distance 0); default true for profile surgery. */
  lossless?: boolean | undefined;
  /** Lossy quality 1..100, mapped to libjxl distance (90 ≈ 1.0). */
  quality?: number | undefined;
  /** Write the alpha channel; without it alpha is dropped. */
  alpha?: boolean | undefined;
  /** libjxl effort 1..9 (default 7). */
  effort?: number | undefined;
}

/** libjxl distance for a quality value; lossless is exactly 0. */
export function jxlDistance(options: JxlWriteOptions): number {
  if (options.lossless !== false && options.quality === undefined) return 0;
  if (options.lossless === true) return 0;
  const quality = Math.min(100, Math.max(1, options.quality ?? 90));
  return Math.max(0.1, (100 - quality) / 10);
}

async function runFfmpeg(args: string[], what: string): Promise<void> {
  const bin = decoderBin('jxl');
  try {
    await run(bin, args, { timeout: 120_000, maxBuffer: 16 * 1024 * 1024 });
  } catch (e) {
    const err = e as NodeJS.ErrnoException & { stderr?: string };
    if (err.code === 'ENOENT')
      throw new Error(
        `JPEG XL ${what} needs ffmpeg with the libjxl encoder on the server ` +
          '(set DOCKFLOW_FFMPEG, or run bun .dev/scripts/provision-tools.ts --install); ' +
          'it is not installed — stated plainly, not faked.',
      );
    const detail = `${err.stderr ?? ''} ${err.message}`.trim().slice(0, 500);
    throw new Error(
      `JPEG XL ${what} via ffmpeg/libjxl failed: ${detail}` +
        (/unknown encoder|encoder.*not found/i.test(detail)
          ? ' — this ffmpeg is built without libjxl; provision one that carries it.'
          : ''),
    );
  }
}

/** Encode PNG bytes (8/16-bit, ICC chunk honoured by libjxl) as JPEG XL. */
export async function encodeJxlFromPng(
  png: Buffer,
  options: JxlWriteOptions = {},
): Promise<Buffer> {
  const deep = pngBitDepth(new Uint8Array(png)) === 16;
  const alpha = options.alpha !== false;
  const pixFmt = alpha ? (deep ? 'rgba64le' : 'rgba') : deep ? 'rgb48le' : 'rgb24';
  const effort = Math.min(9, Math.max(1, Math.round(options.effort ?? 7)));
  const dir = await mkdtemp(join(tmpdir(), 'dockflow-jxl-'));
  try {
    const input = join(dir, 'input.png');
    const output = join(dir, 'output.jxl');
    await writeFile(input, png);
    await runFfmpeg(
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
        '-c:v',
        'libjxl',
        '-distance',
        String(jxlDistance(options)),
        '-effort',
        String(effort),
        output,
      ],
      'encode',
    );
    const bytes = await readFile(output);
    if (sniffIccContainer(new Uint8Array(bytes)) !== 'jxl')
      throw new Error('JPEG XL encode via ffmpeg/libjxl produced no JPEG XL codestream.');
    return bytes;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** True when the container carries partial (`jxlp`) codestream boxes. */
function hasPartialCodestream(bytes: Buffer): boolean {
  let at = 0;
  while (at + 8 <= bytes.length) {
    const size = bytes.readUInt32BE(at);
    const type = bytes.toString('latin1', at + 4, at + 8);
    if (type === 'jxlp') return true;
    if (size < 8) return false;
    at += size;
  }
  return false;
}

/**
 * Decoded still-image PNG for profile surgery. Animated and
 * partial-codestream files refuse by name: re-encoding would keep
 * one frame and drop the rest.
 */
async function decodeStillPng(buffer: Buffer, what: string): Promise<Buffer> {
  if (hasPartialCodestream(buffer))
    throw new Error(
      `JPEG XL ICC ${what} refused: the file carries partial (jxlp) codestream boxes ` +
        '(animated or progressive), and profile surgery re-encodes a still image. ' +
        'Extract the profile instead, or flatten the animation first.',
    );
  const png = await decodeExternalImage('jxl', buffer);
  // A second frame means animation the still re-encode would drop;
  // probe at 32x32 so the frame count stays cheap at any size.
  const dir = await mkdtemp(join(tmpdir(), 'dockflow-jxl-frames-'));
  try {
    const input = join(dir, 'input.jxl');
    await writeFile(input, buffer);
    const { stdout } = await run(
      decoderBin('jxl'),
      [
        '-hide_banner',
        '-nostdin',
        '-loglevel',
        'error',
        '-i',
        input,
        '-frames:v',
        '2',
        '-vf',
        'scale=32:32',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgba',
        '-',
      ],
      { timeout: 120_000, maxBuffer: 64 * 1024 * 1024, encoding: 'buffer' },
    ).catch((e: unknown) => {
      ignoreCaughtError(
        'jpeg xl frame count probe',
        e,
        'frame probe failure falls back to the decoded still',
      );
      return { stdout: Buffer.alloc(0) };
    });
    if (stdout.length > 32 * 32 * 4)
      throw new Error(
        `JPEG XL ICC ${what} refused: the file is animated, and profile surgery ` +
          're-encodes a still image. Extract the profile instead, or flatten the animation first.',
      );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
  return png;
}

/** Embedded ICC profile bytes in a JPEG XL file, or null when untagged. */
export async function extractJxlIcc(buffer: Buffer): Promise<Uint8Array | null> {
  const png = await decodeExternalImage('jxl', buffer);
  const found = extractPngIccCompressed(new Uint8Array(png));
  if (!found) return null;
  try {
    return new Uint8Array(inflateSync(found.compressed));
  } catch (error) {
    ignoreCaughtError(
      'extract embedded jxl icc',
      error,
      'malformed iCCP in the decoded intermediate is an expected validation outcome',
    );
    return null;
  }
}

/** JPEG XL bytes with `profile` embedded, pixels lossless-preserved. */
export async function embedJxlIcc(
  buffer: Buffer,
  profile: Uint8Array,
  profileName: string,
): Promise<Buffer> {
  const png = await decodeStillPng(buffer, 'embed');
  const stripped = stripPngIcc(new Uint8Array(png));
  const tagged = embedPngIcc(
    stripped,
    profileName,
    new Uint8Array(deflateSync(Buffer.from(profile))),
  );
  return encodeJxlFromPng(Buffer.from(tagged), { lossless: true });
}

/** JPEG XL bytes with the embedded profile removed (values unchanged). */
export async function stripJxlIcc(buffer: Buffer): Promise<Buffer> {
  const png = await decodeStillPng(buffer, 'strip');
  if (!extractPngIccCompressed(new Uint8Array(png))) return buffer;
  return encodeJxlFromPng(Buffer.from(stripPngIcc(new Uint8Array(png))), { lossless: true });
}
