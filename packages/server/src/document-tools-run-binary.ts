import { spawn } from 'node:child_process';
import path from 'node:path';
import { DocumentToolError, MAX_OUTPUT_BYTES, type RunResult } from './document-tools';

export function runBinary(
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
