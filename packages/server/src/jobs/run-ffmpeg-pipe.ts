import { spawn } from 'node:child_process';

/**
 * Run ffmpeg argv-only with source bytes on stdin and produced
 * bytes on stdout (database.md §9 derivative producers): output is
 * capped, stderr kept as a tail for the dead-letter reason, and a
 * timeout kills the child so a wedged decode cannot outlive the
 * job lease unnoticed. A missing ffmpeg binary throws naming the
 * derivative, so the job dead-letters with an actionable reason
 * instead of completing without producing anything.
 */
export function runFfmpegPipe(input: {
  args: readonly string[];
  sourceBytes: Uint8Array;
  maxOutputBytes: number;
  timeoutMs: number;
  label: string;
}): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg', [...input.args], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const chunks: Buffer[] = [];
    let total = 0;
    let stderr = '';
    let settled = false;
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill('SIGKILL');
      reject(error);
    };
    const timer = setTimeout(
      () => fail(new Error(`${input.label}: ffmpeg timed out after ${input.timeoutMs}ms`)),
      input.timeoutMs,
    );
    child.stdout.on('data', (chunk: Buffer) => {
      total += chunk.byteLength;
      if (total > input.maxOutputBytes) {
        fail(new Error(`${input.label}: ffmpeg output exceeds ${input.maxOutputBytes} bytes`));
        return;
      }
      chunks.push(chunk);
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-4000);
    });
    child.on('error', (error) => {
      fail(
        new Error(
          `${input.label}: ffmpeg is required for this derivative (${error.message}); ` +
            'install ffmpeg or set DOCKFLOW_FFMPEG',
        ),
      );
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) resolve(new Uint8Array(Buffer.concat(chunks)));
      else reject(new Error(`${input.label}: ffmpeg exited ${code}: ${stderr.slice(-500)}`));
    });
    child.stdin.on('error', () => {
      // ffmpeg exited before consuming the source; the close/error
      // handler reports the real reason.
    });
    child.stdin.end(Buffer.from(input.sourceBytes));
  });
}
