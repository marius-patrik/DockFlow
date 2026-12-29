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
 *
 * HDR fidelity (PLAN 30): JXL and EXR decode to 16-bit PNG
 * (`-pix_fmt rgba64be`; ffmpeg otherwise writes 8-bit PNG for JXL,
 * discarding HDR bit depth before sharp ever sees it), RAW to
 * 16-bit TIFF, and the produced PNG depth is verified fail-closed
 * where the plan forces it. Remaining losses are named per format
 * in `decoderFidelity` — never silently dropped.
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
  /**
   * Bit depth the plan forces on the decoded output (verified after
   * decode for PNG outputs). Null where the tool owns the depth
   * (libheif PNG writer).
   */
  outputBitDepth: 16 | null;
}

const PLANS: Record<ExternalDecoderFormat, DecoderPlan> = {
  heic: {
    format: 'heic',
    tool: 'heif-convert',
    managedDir: 'libheif',
    envVar: 'DOCKFLOW_HEIF_CONVERT',
    args: (input, output) => [input, output],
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
      // 16-bit PNG: the default 8-bit PNG discards JXL/EXR HDR depth.
      '-pix_fmt',
      'rgba64be',
      output,
    ],
    outputName: 'decoded.png',
    outputBitDepth: 16,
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
  outputBitDepth: 16 | null;
  /** Named remaining losses, in the open. */
  losses: string[];
}

const DOWNSTREAM_8BIT =
  'the image document model downstream is 8-bit RGBA, so preserved depth ' +
  'is spent at import until the document carries 16-bit layers';

const FIDELITY: Record<ExternalDecoderFormat, DecoderFidelity> = {
  heic: {
    format: 'heic',
    hdrCapable: true,
    outputBitDepth: null,
    losses: [
      'gain-map auxiliary image is not composed into the decoded PNG',
      'output depth follows the libheif PNG writer (no depth flag exists)',
      DOWNSTREAM_8BIT,
    ],
  },
  jxl: {
    format: 'jxl',
    hdrCapable: true,
    outputBitDepth: 16,
    losses: [DOWNSTREAM_8BIT],
  },
  exr: {
    format: 'exr',
    hdrCapable: true,
    outputBitDepth: 16,
    losses: [
      'float values outside 0..1 have no representation in 16-bit PNG',
      DOWNSTREAM_8BIT,
    ],
  },
  raw: {
    format: 'raw',
    hdrCapable: true,
    outputBitDepth: 16,
    losses: [DOWNSTREAM_8BIT],
  },
};

export function decoderFidelity(format: string): DecoderFidelity | null {
  return (FIDELITY as Record<string, DecoderFidelity>)[format] ?? null;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** IHDR bit depth of PNG bytes; null when the bytes are not a PNG. */
export function pngBitDepth(bytes: Uint8Array): number | null {
  if (bytes.length < 26) return null;
  for (let i = 0; i < PNG_SIGNATURE.length; i++)
    if (bytes[i] !== PNG_SIGNATURE[i]) return null;
  // IHDR is the first chunk: length(4) + 'IHDR' + width(4) + height(4),
  // then the bit-depth byte.
  if (String.fromCharCode(...bytes.subarray(12, 16)) !== 'IHDR') return null;
  return bytes[24] ?? null;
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
    const decoded = await readFile(output);
    if (plan.outputBitDepth !== null && pngBitDepth(decoded) !== plan.outputBitDepth)
      throw new Error(
        `${format.toUpperCase()} decode via ${plan.tool} produced ` +
          `${pngBitDepth(decoded) ?? 'non-PNG'} bit depth, not the forced ` +
          `${plan.outputBitDepth}-bit HDR-preserving output — refusing the ` +
          'silently downconverted image.',
      );
    return decoded;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
