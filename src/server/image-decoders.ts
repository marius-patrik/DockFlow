/**
 * Row 56 (Patrik 2026-12-28): server-side image decoders for formats
 * sharp/libvips cannot be relied on for. HEIC/HEIF via libheif
 * (heif-convert), JPEG XL + OpenEXR via ffmpeg (libjxl / exr decoder),
 * camera RAW via LibRaw (dcraw_emu) when installed. Fail-closed: a
 * missing tool or a failed decode throws naming the tool — never a
 * silently blank or faked image. All processing stays server-side.
 */
import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

export type ExternalDecoderFormat = 'heic' | 'jxl' | 'exr' | 'raw';

export interface DecoderPlan {
  format: ExternalDecoderFormat;
  tool: string;
  envVar: string;
  args: (input: string, output: string) => string[];
  /** Output filename inside the temp dir (some tools append suffixes). */
  outputName: string;
}

const PLANS: Record<ExternalDecoderFormat, DecoderPlan> = {
  heic: {
    format: 'heic',
    tool: 'heif-convert',
    envVar: 'DOCKFLOW_HEIF_CONVERT',
    args: (input, output) => [input, output],
    outputName: 'decoded.png',
  },
  jxl: {
    format: 'jxl',
    tool: 'ffmpeg',
    envVar: 'DOCKFLOW_FFMPEG',
    args: (input, output) => [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      input,
      '-frames:v',
      '1',
      output,
    ],
    outputName: 'decoded.png',
  },
  exr: {
    format: 'exr',
    tool: 'ffmpeg',
    envVar: 'DOCKFLOW_FFMPEG',
    args: (input, output) => [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      input,
      '-frames:v',
      '1',
      output,
    ],
    outputName: 'decoded.png',
  },
  raw: {
    format: 'raw',
    tool: 'dcraw_emu',
    envVar: 'DOCKFLOW_DCRAW_EMU',
    // -T TIFF output, -w camera white balance, -o 1 sRGB, -6 16-bit.
    args: (input) => ['-T', '-w', '-o', '1', '-6', input],
    outputName: 'decoded.tiff',
  },
};

export function decoderPlan(format: string): DecoderPlan | null {
  return (PLANS as Record<string, DecoderPlan>)[format] ?? null;
}

export function needsExternalDecoder(format: string | null): format is ExternalDecoderFormat {
  return format !== null && decoderPlan(format) !== null;
}

const INPUT_EXT: Record<ExternalDecoderFormat, string> = {
  heic: 'heic',
  jxl: 'jxl',
  exr: 'exr',
  raw: 'dng',
};

/** Decode HEIC/JXL/EXR/RAW bytes to PNG (TIFF for RAW, sharp reads it). */
export async function decodeExternalImage(
  format: ExternalDecoderFormat,
  buffer: Buffer,
  env: Record<string, string | undefined> = process.env,
): Promise<Buffer> {
  const plan = PLANS[format];
  const bin = env[plan.envVar] ?? plan.tool;
  const dir = await mkdtemp(join(tmpdir(), 'dockflow-decode-'));
  try {
    const input = join(dir, `input.${INPUT_EXT[format]}`);
    const output = join(dir, plan.outputName);
    await writeFile(input, buffer);
    try {
      await run(bin, plan.args(input, output), { timeout: 120_000 });
    } catch (e) {
      const err = e as NodeJS.ErrnoException;
      if (err.code === 'ENOENT')
        throw new Error(
          `${format.toUpperCase()} decoding needs ${plan.tool} on the server ` +
            `(set ${plan.envVar}); it is not installed — stated plainly, not faked.`,
        );
      throw new Error(`${format.toUpperCase()} decode via ${plan.tool} failed: ${err.message}`);
    }
    if (format === 'raw') {
      // dcraw_emu writes <input>.tiff beside the input.
      const produced = (await readdir(dir)).find((f) => f.endsWith('.tiff'));
      if (!produced) throw new Error('RAW decode via dcraw_emu produced no TIFF output.');
      return await readFile(join(dir, produced));
    }
    return await readFile(output);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
