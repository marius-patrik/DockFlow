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
 *
 * HDR guard (row 16): a PQ/HLG codestream declares its colour by
 * enumerated cICP coding, and libjxl keeps that coding while
 * silently dropping an ICC profile offered alongside it — so
 * embedding a profile into PQ/HLG JPEG XL (or encoding a PNG that
 * carries both PQ/HLG cICP and an iCCP chunk) refuses by name
 * instead of reporting a profile that is not in the file. Strip
 * stays a truthful no-op when no profile is present, and extract
 * stays read-only: PQ/HLG files report no ICC profile.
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

/**
 * HDR transfer declared by a PNG `cICP` chunk: 'PQ' (ITU-T H.273
 * transfer 16) or 'HLG' (18); null for SDR coding, no cICP chunk,
 * or bytes that are not a PNG.
 */
export function pngHdrTransfer(bytes: Uint8Array): 'PQ' | 'HLG' | null {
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
    if (type === 'cICP' && length === 4) {
      const transfer = bytes[at + 9];
      return transfer === 16 ? 'PQ' : transfer === 18 ? 'HLG' : null;
    }
    if (type === 'IDAT' || type === 'IEND') return null;
    at += 12 + length;
  }
  return null;
}

function hdrIccRefusal(what: string, transfer: 'PQ' | 'HLG'): Error {
  return new Error(
    `JPEG XL ICC ${what} refused: this is a ${transfer} HDR image, whose colour is ` +
      'declared by enumerated cICP coding; libjxl keeps that coding and silently ' +
      'drops an ICC profile offered alongside it, so the profile would not be in ' +
      'the file. Convert the HDR image to the target space first, or keep its ' +
      `${transfer} signalling as the colour declaration.`,
  );
}

/**
 * Refuse ICC surgery on a decoded HDR intermediate: a PQ/HLG PNG
 * (cICP transfer 16/18), or the linear float TIFF the decoder
 * lands PQ/HLG JPEG XL as instead of a PNG still.
 */
function assertNotHdrForIcc(decoded: Buffer, what: string): void {
  if (pngBitDepth(new Uint8Array(decoded)) === null)
    throw new Error(
      `JPEG XL ICC ${what} refused: this PQ/HLG HDR image decodes to a linear ` +
        'float master, not a PNG still, and its colour is declared by enumerated ' +
        'cICP coding that an ICC profile cannot ride alongside in JPEG XL. ' +
        'Convert the HDR image to the target space first.',
    );
  const transfer = pngHdrTransfer(new Uint8Array(decoded));
  if (transfer) throw hdrIccRefusal(what, transfer);
}

/** Encode PNG bytes (8/16-bit, ICC chunk honoured by libjxl) as JPEG XL. */
export async function encodeJxlFromPng(
  png: Buffer,
  options: JxlWriteOptions = {},
): Promise<Buffer> {
  // PQ/HLG cICP plus an iCCP chunk: libjxl keeps the enumerated
  // HDR coding and silently drops the profile (verified against
  // ffmpeg/libjxl), so the combination refuses by name. HDR coding
  // alone encodes and keeps its PQ/HLG signalling.
  const hdrTransfer = pngHdrTransfer(new Uint8Array(png));
  if (hdrTransfer && extractPngIccCompressed(new Uint8Array(png)))
    throw hdrIccRefusal('encode', hdrTransfer);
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

/**
 * JPEG XL bytes with `profile` embedded, pixels lossless-preserved.
 * PQ/HLG HDR files refuse by name (see the HDR guard above).
 */
export async function embedJxlIcc(
  buffer: Buffer,
  profile: Uint8Array,
  profileName: string,
): Promise<Buffer> {
  const png = await decodeStillPng(buffer, 'embed');
  assertNotHdrForIcc(png, 'embed');
  const stripped = stripPngIcc(new Uint8Array(png));
  const tagged = embedPngIcc(
    stripped,
    profileName,
    new Uint8Array(deflateSync(Buffer.from(profile))),
  );
  return encodeJxlFromPng(Buffer.from(tagged), { lossless: true });
}

/**
 * JPEG XL bytes with the embedded profile removed (values
 * unchanged). A file carrying no profile — including PQ/HLG HDR
 * declared by cICP coding alone — returns byte-identical; a
 * profile present alongside HDR coding refuses by name, since the
 * re-encode would drop one of the two declarations.
 */
export async function stripJxlIcc(buffer: Buffer): Promise<Buffer> {
  const png = await decodeStillPng(buffer, 'strip');
  if (!extractPngIccCompressed(new Uint8Array(png))) return buffer;
  assertNotHdrForIcc(png, 'strip');
  return encodeJxlFromPng(Buffer.from(stripPngIcc(new Uint8Array(png))), { lossless: true });
}
