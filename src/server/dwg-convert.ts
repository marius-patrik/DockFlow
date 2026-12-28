import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { toolCandidates } from './tool-path';

/**
 * DWG read via LibreDWG `dwg2dxf` (TODO row 57; Patrik decided
 * 2026-12-28: LibreDWG server-side, GPLv3/AGPL-compatible). The binary
 * is not an npm dep: resolution is $DWG2DXF_BIN, then a managed copy
 * under tools/libredwg/ (anyone-safe candidates, tool-path.ts), then
 * `dwg2dxf` on PATH (distro libredwg-tools). Conversion is DWG -> DXF
 * in a fresh temp dir, argv spawn only (user bytes never reach a
 * shell), hard timeout + output cap; the DXF text then feeds the
 * existing pure DXF importer. Missing binary fails closed with an
 * honest, actionable error — never a silent empty document.
 */

const MAX_INPUT_BYTES = 64 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
const DWG_TIMEOUT_MS = 60_000;

export class DwgConvertError extends Error {
  readonly code: 'missing' | 'failed' | 'timeout' | 'too-large' | 'invalid';
  constructor(code: DwgConvertError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

/** DWG files start with an AC10xx version stamp (AC1009 R12 … AC1032 R2018). */
export function isDwgBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 6) return false;
  const head = Buffer.from(bytes.subarray(0, 6)).toString('latin1');
  return /^AC10\d\d$/.test(head);
}

export function dwg2dxfBin(
  envValue: string | undefined = process.env.DWG2DXF_BIN,
  exists: (candidate: string) => boolean = existsSync,
): string {
  if (envValue) return envValue;
  const managed = toolCandidates(['libredwg', 'dwg2dxf']).find((candidate) => exists(candidate));
  return managed ?? 'dwg2dxf';
}

/** Convert DWG bytes to DXF text. `bin` is injectable for tests. */
export async function convertDwgToDxf(
  bytes: Uint8Array,
  bin: string = dwg2dxfBin(),
): Promise<string> {
  if (!isDwgBytes(bytes)) {
    throw new DwgConvertError('invalid', 'Not a DWG file (missing AC10xx version stamp)');
  }
  if (bytes.length > MAX_INPUT_BYTES) {
    throw new DwgConvertError('too-large', `DWG input exceeds ${MAX_INPUT_BYTES} bytes`);
  }
  const dir = await mkdtemp(path.join(tmpdir(), 'dockflow-dwg-'));
  try {
    const input = path.join(dir, 'input.dwg');
    const output = path.join(dir, 'output.dxf');
    await writeFile(input, bytes);
    await runDwg2dxf(bin, ['-o', output, input], dir);
    const dxf = await readFile(output);
    if (dxf.length === 0) {
      throw new DwgConvertError('failed', 'dwg2dxf produced an empty DXF');
    }
    if (dxf.length > MAX_OUTPUT_BYTES) {
      throw new DwgConvertError('too-large', `DXF output exceeds ${MAX_OUTPUT_BYTES} bytes`);
    }
    return dxf.toString('utf8');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function runDwg2dxf(bin: string, args: string[], cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      reject(new DwgConvertError('timeout', `dwg2dxf timed out after ${DWG_TIMEOUT_MS}ms`));
    }, DWG_TIMEOUT_MS);
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 4096) stderr += chunk.toString('utf8');
    });
    child.stdout.on('data', () => {
      // dwg2dxf is chatty on stdout; drain so it cannot block.
    });
    child.on('error', (error: NodeJS.ErrnoException) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(
        error.code === 'ENOENT'
          ? new DwgConvertError(
              'missing',
              'LibreDWG dwg2dxf is not installed on this server (set DWG2DXF_BIN or install libredwg-tools); DWG import is unavailable until then',
            )
          : new DwgConvertError('failed', `dwg2dxf failed to start: ${error.message}`),
      );
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) resolve();
      else {
        const detail = stderr.trim().split('\n').at(-1);
        reject(
          new DwgConvertError(
            'failed',
            `dwg2dxf exited ${code ?? 'unknown'}${detail ? `: ${detail}` : ''}`,
          ),
        );
      }
    });
  });
}
