import { activeRepoRoot } from '../active-repo-root';
import { effectiveHost } from '../hosts/effective-host';
import { activeLspWorkspace } from './active-lsp-workspace';
import { languageIdForPath } from './language-id-for-path';
import { languageServersForLanguage } from './language-servers-for-language';
import { resolveServerCommand } from './resolve-server-command';
import type { LspSession } from './session';
import { sessionFor } from './session-for';

/** Session serving a file path in the user's active workspace. */
export async function sessionForPath(
  userId: string,
  relPath: string,
): Promise<{ session: LspSession; workspaceRoot: string }> {
  const candidates = languageServersForLanguage(languageIdForPath(relPath));
  // Best-priority server that actually resolves locally; on SSH hosts
  // the top candidate (remote probe resolves it there).
  const host = await effectiveHost(userId);
  const localRoot = host.kind === 'local' ? await activeRepoRoot(userId) : null;
  const definition =
    (localRoot ? candidates.find((entry) => resolveServerCommand(entry, localRoot)) : undefined) ??
    candidates[0];
  if (!definition) throw new Error(`No language server for ${relPath}`);
  const { workspaceRoot } = await activeLspWorkspace(userId, definition);
  return { session: sessionFor(userId, workspaceRoot, definition, host), workspaceRoot };
}
