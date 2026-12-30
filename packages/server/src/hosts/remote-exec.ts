import type { HostInfo } from '@dockflow/client/lib/host-types';
import { TRPCError } from '@trpc/server';
import { runOnHost } from './run-on-host';

export async function remoteExec(
  host: HostInfo,
  command: string,
  options: { stdin?: string; timeoutMs?: number } = {},
): Promise<string> {
  const result = await runOnHost(host, command, { timeoutMs: 60_000, ...options });
  if (result.exitCode !== 0) {
    const message = result.stderr.trim() || result.stdout.trim() || `exit ${result.exitCode}`;
    const code = /no such file|not found|cannot access/i.test(message)
      ? 'NOT_FOUND'
      : /permission denied/i.test(message)
        ? 'FORBIDDEN'
        : /file exists/i.test(message)
          ? 'CONFLICT'
          : 'BAD_REQUEST';
    throw new TRPCError({ code, message: message.slice(0, 500) });
  }
  return result.stdout;
}
