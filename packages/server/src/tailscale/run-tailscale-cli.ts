import { ensureTailscaleDaemon } from './ensure-tailscale-daemon';
import { findTailscaleBinary } from './find-tailscale-binary';
import type { CliResult } from './run-cli';

export async function runTailscaleCli(
  userId: string,
  args: string[],
  timeoutMs = 30_000,
): Promise<CliResult> {
  const binary = findTailscaleBinary();
  if (!binary) return { exitCode: 127, stdout: '', stderr: 'tailscale binary not found' };
  const socket = binary.mode === 'managed' ? await ensureTailscaleDaemon(userId) : null;
  const argv = [binary.cli, ...(socket ? [`--socket=${socket}`] : []), ...args];
  const proc = Bun.spawn(argv, { stdout: 'pipe', stderr: 'pipe', stdin: 'ignore' });
  const timer = setTimeout(() => proc.kill(), timeoutMs);
  try {
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    return { exitCode, stdout, stderr };
  } finally {
    clearTimeout(timer);
  }
}
