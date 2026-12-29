/**
 * Row 56 (2026-12-28): server-side image decoders for formats
 * sharp/libvips cannot be relied on for. HEIC/HEIF via libheif
 * (heif-convert), JPEG XL + OpenEXR via ffmpeg (libjxl / exr decoder),
 * camera RAW via LibRaw (dcraw_emu) when installed. Resolution is
 * the env override, then the managed tools copy the host provisioner
 * installs (tools/<managedDir>/, `.dev/scripts/provision-tools.ts`),
 * then PATH. Fail-closed: a missing tool or a failed decode throws
 * naming the tool — never a silently blank or faked image. All
 * processing stays server-side.
 */
import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { resolveTool, type ToolPathEnv } from './tool-path';

const run = promisify(execFile);

export type ExternalDecoderFormat = 'heic' | 'jxl' | 'exr' | 'raw';

export interface DecoderPlan {
  format: ExternalDecoderFormat;
  tool: string;
  /** Managed tools subdirectory the provisioner installs into. */
  managedDir: string;
  envVar: string;
  args: (input: string, output: string) => string[];
  /** Output filename inside the temp dir (some tools append suffixes). */
  outputName: string;
}

const PLANS: Record<ExternalDecoderFormat, DecoderPlan> = {
  heic: {
    format: 'heic',
    tool: 'heif-convert',
    managedDir: 'libheif',
    envVar: 'DOCKFLOW_HEIF_CONVERT',
    args: (input, output) => [input, output],
    outputName: 'decoded.png',
  },
  jxl: {
    format: 'jxl',
    tool: 'ffmpeg',
    managedDir: 'ffmpeg',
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
    managedDir: 'ffmpeg',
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
    managedDir: 'libraw',
    envVar: 'DOCKFLOW_DCRAW_EMU',
    // -T TIFF output, -w camera white balance, -o 1 sRGB, -6 16-bit.
    args: (input) => ['-T', '-w', '-o', '1', '-6', input],
    outputName: 'decoded.tiff',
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
  const bin = decoderBin(format, env);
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
            `(set ${plan.envVar}, or run bun .dev/scripts/provision-tools.ts --install); ` +
            'it is not installed — stated plainly, not faked.',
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
