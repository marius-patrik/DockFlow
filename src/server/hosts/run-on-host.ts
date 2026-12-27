import type { HostInfo } from '../../lib/host-types';
import { sshArgs } from './ssh-args';

export interface RunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

const MAX_OUTPUT = 4 * 1024 * 1024;

/**
 * Run a command on the selected host: local spawn for Local, system
 * OpenSSH for remote. Same result shape either way — the one transport
 * every host-bound feature routes through (docs/plans/ssh-hosts.md).
 */
export async function runOnHost(
  host: HostInfo,
  command: string,
  options: { timeoutMs?: number | undefined; stdin?: string | undefined } = {},
): Promise<RunResult> {
  const argv = host.kind === 'local' ? ['sh', '-lc', command] : ['ssh', ...sshArgs(host), command];
  const proc = Bun.spawn(argv, {
    stdin: options.stdin === undefined ? 'ignore' : 'pipe',
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (options.stdin !== undefined && proc.stdin) {
    proc.stdin.write(options.stdin);
    await proc.stdin.end();
  }
  const timeout = setTimeout(() => proc.kill(), options.timeoutMs ?? 30_000);
  try {
    const [stdout, stderr, exitCode] = await Promise.all([
      new Response(proc.stdout).text(),
      new Response(proc.stderr).text(),
      proc.exited,
    ]);
    return {
      exitCode,
      stdout: stdout.slice(0, MAX_OUTPUT),
      stderr: stderr.slice(0, MAX_OUTPUT),
    };
  } finally {
    clearTimeout(timeout);
  }
}
