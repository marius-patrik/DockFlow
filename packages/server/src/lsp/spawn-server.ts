import type { HostInfo } from '@dockflow/client/lib/host-types';
import { shellQuote, sshArgs } from '../hosts/ssh-args';
import { sshSpawnEnv } from '../hosts/user-ssh-dir';
import { buildTerminalEnv } from '../terminal-env';

/**
 * Language-server process spawn (.agents/notes/plans/lsp.md slice 4): local
 * Bun.spawn, or system OpenSSH stdio to the selected host with the
 * same argv discipline as run-on-host (BatchMode, alias, quoted
 * remote command). The remote command execs in the workspace root so
 * the server sees real paths/toolchains; ServerAlive detects a dead
 * connection instead of hanging the session.
 */
export function remoteServerCommand(workspaceRoot: string, command: string[]): string {
  return `cd ${shellQuote(workspaceRoot)} && exec ${command.map(shellQuote).join(' ')}`;
}

export function spawnLanguageServer(
  host: HostInfo,
  workspaceRoot: string,
  command: string[],
): ReturnType<typeof Bun.spawn> {
  if (host.kind === 'local') {
    return Bun.spawn(command, {
      cwd: workspaceRoot,
      env: buildTerminalEnv(),
      stdin: 'pipe',
      stdout: 'pipe',
      stderr: 'pipe',
    });
  }
  return Bun.spawn(
    [
      'ssh',
      ...sshArgs(host, ['-o', 'ServerAliveInterval=15', '-o', 'ServerAliveCountMax=4']),
      remoteServerCommand(workspaceRoot, command),
    ],
    {
      ...(host.ownerId ? { env: sshSpawnEnv(host.ownerId) } : {}),
      stdin: 'pipe',
      stdout: 'pipe',
      stderr: 'pipe',
    },
  );
}
