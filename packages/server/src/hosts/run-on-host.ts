import type { HostInfo } from '@dockflow/client/lib/host-types';
import type { HostCredential } from './credential-session';
import { materialiseCredential } from './materialise-credential';
import { sshArgs } from './ssh-args';
import { sshSpawnEnv } from './ssh-spawn-env';

export interface RunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

const MAX_OUTPUT = 4 * 1024 * 1024;

/**
 * Run a command on the selected host: local spawn for Local, system
 * OpenSSH for remote. Same result shape either way — the one transport
 * every host-bound feature routes through (.agents/requirements/ssh-hosts.md).
 */
export async function runOnHost(
  host: HostInfo,
  command: string,
  options: {
    timeoutMs?: number | undefined;
    stdin?: string | undefined;
    credential?: HostCredential | null | undefined;
  } = {},
): Promise<RunResult> {
  const materialised =
    host.kind === 'ssh' && options.credential
      ? await materialiseCredential(options.credential)
      : null;
  const argv =
    host.kind === 'local'
      ? ['sh', '-lc', command]
      : ['ssh', ...sshArgs(host, materialised?.args ?? []), command];
  const proc = Bun.spawn(argv, {
    stdin: options.stdin === undefined ? 'ignore' : 'pipe',
    stdout: 'pipe',
    stderr: 'pipe',
    ...(host.kind === 'ssh' && host.ownerId
      ? { env: sshSpawnEnv(host.ownerId, materialised?.env ?? {}) }
      : {}),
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
    await materialised?.cleanup();
  }
}
