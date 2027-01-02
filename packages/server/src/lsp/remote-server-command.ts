import { shellQuote } from '../hosts/shell-quote';

/**
 * Language-server process spawn (.agents/requirements/lsp.md slice 4): local
 * Bun.spawn, or system OpenSSH stdio to the selected host with the
 * same argv discipline as run-on-host (BatchMode, alias, quoted
 * remote command). The remote command execs in the workspace root so
 * the server sees real paths/toolchains; ServerAlive detects a dead
 * connection instead of hanging the session.
 */
export function remoteServerCommand(workspaceRoot: string, command: string[]): string {
  return `cd ${shellQuote(workspaceRoot)} && exec ${command.map(shellQuote).join(' ')}`;
}
