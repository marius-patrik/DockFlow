import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DWG_TIMEOUT_MS, DwgConvertError, MAX_INPUT_BYTES, MAX_OUTPUT_BYTES } from './dwg-convert';
import { dwg2dxfBin } from './dwg2dxf-bin';
import { isDwgBytes } from './is-dwg-bytes';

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
              'LibreDWG dwg2dxf is not installed on this server (set DWG2DXF_BIN, run bun .dev/scripts/provision-tools.ts --install, or install libredwg-tools); DWG import is unavailable until then',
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
