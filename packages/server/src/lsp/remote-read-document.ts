import type { HostInfo } from '@dockflow/client/lib/host-types';
import { remoteRead } from '../hosts/remote-read';

/**
 * Closed-file operations for the applyEdit broker on an SSH host
 * (.agents/requirements/lsp.md slice 4). Same guards as Explorer remote files:
 * root-relative POSIX paths, .env/internal refusal, final-symlink
 * refusal, containment. Content moves base64 over stdin.
 */
export async function remoteReadDocument(host: HostInfo, relPath: string): Promise<string> {
  return (await remoteRead(host, relPath)).content;
}
