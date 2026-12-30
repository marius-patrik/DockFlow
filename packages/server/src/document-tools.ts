import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { resolveTool } from './resolve-tool';

/**
 * Pandoc + Typst binary runners for the Document panel.
 *
 * Binaries are NOT npm deps: they live under ~/workspace/tools (installed
 * by .dev/ops/ensure-stack.sh — see /tmp/document-integration.md) and can be
 * overridden with PANDOC_BIN / TYPST_BIN. Every run gets a fresh temp
 * dir, a hard timeout and output caps; user content never reaches a
 * shell (argv spawn only) and Typst compiles with `--root` pinned to the
 * temp dir so `#import`/`#include` cannot read the workspace.
 *
 * Kept free of db/auth imports so .dev/scripts/document-smoke.ts can exercise
 * the exact code paths the router uses.
 */

export const PANDOC_VERSION = '3.8.2.1';

/** Resolve a tools binary via the shared anyone-safe resolver
 * (tool-path.ts): repo-relative first, so systemd with no HOME works. */
function toolsBin(envValue: string | undefined, relative: string[]): string {
  return resolveTool(relative, envValue);
}

export function pandocBin(): string {
  // Windows zip lays out pandoc-<version>/pandoc.exe (no bin/).
  const parts =
    process.platform === 'win32'
      ? [`pandoc-${PANDOC_VERSION}`, 'pandoc']
      : [`pandoc-${PANDOC_VERSION}`, 'bin', 'pandoc'];
  return toolsBin(process.env.PANDOC_BIN, parts);
}

export function typstBin(): string {
  const target =
    process.platform === 'win32'
      ? 'typst-x86_64-pc-windows-msvc'
      : 'typst-x86_64-unknown-linux-musl';
  return toolsBin(process.env.TYPST_BIN, [target, 'typst']);
}

const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
const PANDOC_TIMEOUT_MS = 30_000;
const TYPST_TIMEOUT_MS = 60_000;

export class DocumentToolError extends Error {
  readonly code: 'missing' | 'failed' | 'timeout' | 'too-large';
  constructor(code: DocumentToolError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

/**
 * Missing converter binary (pandoc/typst not installed on this host)
 * is an expected unavailable state, not a request failure: routers
 * answer it as a typed `unavailable` result so document open /
 * mode-switch / live-preview paths never log a 412 per attempt.
 * Other tool failures (bad input, timeout, too-large) stay errors.
 */
export function missingToolMessage(error: unknown): string | null {
  return error instanceof DocumentToolError && error.code === 'missing' ? error.message : null;
}

interface RunResult {
  stdout: Buffer;
  stderr: string;
}

function runBinary(
  bin: string,
  args: string[],
  options: { cwd: string; timeoutMs: number; stdin?: Buffer },
): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd: options.cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    const stdoutChunks: Buffer[] = [];
    let stdoutBytes = 0;
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      reject(
        new DocumentToolError(
          'timeout',
          `${path.basename(bin)} timed out after ${options.timeoutMs}ms`,
        ),
      );
    }, options.timeoutMs);
    child.stdout.on('data', (chunk: Buffer) => {
      stdoutBytes += chunk.length;
      if (stdoutBytes > MAX_OUTPUT_BYTES) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          child.kill('SIGKILL');
          reject(new DocumentToolError('too-large', 'Conversion output too large'));
        }
        return;
      }
      stdoutChunks.push(chunk);
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 64 * 1024) stderr += chunk.toString('utf8');
    });
    child.on('error', (error: NodeJS.ErrnoException) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(
        new DocumentToolError(
          error.code === 'ENOENT' ? 'missing' : 'failed',
          error.code === 'ENOENT'
            ? `${path.basename(bin)} binary not found at ${bin} (set ${bin.includes('pandoc') ? 'PANDOC_BIN' : 'TYPST_BIN'} or run .dev/ops/ensure-stack.sh / .dev/ops/host/dockflow-host.ps1 install)`
            : error.message,
        ),
      );
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) {
        resolve({ stdout: Buffer.concat(stdoutChunks), stderr });
      } else {
        reject(
          new DocumentToolError(
            'failed',
            stderr.trim().slice(0, 4000) || `${path.basename(bin)} exited with ${code}`,
          ),
        );
      }
    });
    if (options.stdin) child.stdin.end(options.stdin);
    else child.stdin.end();
  });
}

export async function toolVersions(): Promise<{ pandoc: string | null; typst: string | null }> {
  const version = async (bin: string): Promise<string | null> => {
    try {
      const { stdout } = await runBinary(bin, ['--version'], {
        cwd: tmpdir(),
        timeoutMs: 10_000,
      });
      return stdout.toString('utf8').split('\n')[0]?.trim() || null;
    } catch (error) {
      ignoreCaughtError(
        'version in document tools',
        error,
        'absent tool is the expected probe outcome',
      );
      return null;
    }
  };
  const [pandoc, typst] = await Promise.all([version(pandocBin()), version(typstBin())]);
  return { pandoc, typst };
}

// ---------------------------------------------------------------------------
// Pandoc
// ---------------------------------------------------------------------------

export const PANDOC_FORMATS = [
  'markdown',
  'html',
  'latex',
  'typst',
  'docx',
  'odt',
  'plain',
] as const;
export type PandocFormat = (typeof PANDOC_FORMATS)[number];

const BINARY_FORMATS = new Set<PandocFormat>(['docx', 'odt']);
const EXTENSIONS: Record<PandocFormat, string> = {
  markdown: 'md',
  html: 'html',
  latex: 'tex',
  typst: 'typ',
  docx: 'docx',
  odt: 'odt',
  plain: 'txt',
};

export function isBinaryPandocFormat(format: PandocFormat): boolean {
  return BINARY_FORMATS.has(format);
}

export interface PandocConvertOptions {
  from: PandocFormat;
  to: PandocFormat;
  input: Buffer;
  /** Full standalone document (html/latex) vs fragment. Default false. */
  standalone?: boolean;
}

export async function pandocConvert(options: PandocConvertOptions): Promise<Buffer> {
  if (options.input.length > MAX_INPUT_BYTES) {
    throw new DocumentToolError('too-large', 'Input larger than 20 MB');
  }
  const dir = await mkdtemp(path.join(tmpdir(), 'dockflow-pandoc-'));
  try {
    const inputPath = path.join(dir, `input.${EXTENSIONS[options.from]}`);
    const outputPath = path.join(dir, `output.${EXTENSIONS[options.to]}`);
    await writeFile(inputPath, options.input);
    const args = [
      '--from',
      options.from,
      '--to',
      options.to,
      // Never fetch remote resources / include files from user content.
      '--sandbox',
      ...(options.standalone ? ['--standalone'] : []),
      '--output',
      outputPath,
      inputPath,
    ];
    await runBinary(pandocBin(), args, { cwd: dir, timeoutMs: PANDOC_TIMEOUT_MS });
    const output = await readFile(outputPath);
    if (output.length > MAX_OUTPUT_BYTES) {
      throw new DocumentToolError('too-large', 'Conversion output too large');
    }
    return output;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch((error: unknown) => {
      ignoreCaughtError(
        'pandoc convert in document tools',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
  }
}

// ---------------------------------------------------------------------------
// Typst
// ---------------------------------------------------------------------------

export interface TypstCompileResult {
  pdf: Buffer;
  warnings: string;
}

export async function typstCompile(source: string): Promise<TypstCompileResult> {
  if (Buffer.byteLength(source, 'utf8') > MAX_INPUT_BYTES) {
    throw new DocumentToolError('too-large', 'Typst source larger than 20 MB');
  }
  const dir = await mkdtemp(path.join(tmpdir(), 'dockflow-typst-'));
  try {
    const inputPath = path.join(dir, 'main.typ');
    const outputPath = path.join(dir, 'main.pdf');
    await writeFile(inputPath, source, 'utf8');
    const { stderr } = await runBinary(
      typstBin(),
      ['compile', '--root', dir, inputPath, outputPath],
      { cwd: dir, timeoutMs: TYPST_TIMEOUT_MS },
    );
    const pdf = await readFile(outputPath);
    if (pdf.length > MAX_OUTPUT_BYTES) {
      throw new DocumentToolError('too-large', 'Compiled PDF too large');
    }
    return { pdf, warnings: stderr.trim().slice(0, 4000) };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch((error: unknown) => {
      ignoreCaughtError(
        'typst compile in document tools',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
  }
}

/** Any pandoc-readable format -> PDF, via pandoc typst writer + typst. */
export async function convertToPdf(from: PandocFormat, input: Buffer): Promise<TypstCompileResult> {
  if (from === 'typst') return typstCompile(input.toString('utf8'));
  // Not standalone: pandoc's typst template needs metadata variables
  // (font etc.) and fails without them; we supply our own preamble.
  const typst = await pandocConvert({ from, to: 'typst', input });
  const preamble =
    '#set page(paper: "a4", margin: 2.5cm, numbering: "1")\n' +
    '#set text(font: "DejaVu Serif", size: 11pt)\n#set par(justify: true)\n\n';
  return typstCompile(preamble + typst.toString('utf8'));
}
