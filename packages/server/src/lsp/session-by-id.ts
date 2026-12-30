import { activeLspWorkspace } from './active-lsp-workspace';
import { languageServerById } from './language-server-by-id';
import type { LspSession } from './session';
import { sessionFor } from './session-for';

/** Session by registry id in the user's active workspace. */
export async function sessionById(
  userId: string,
  serverId: string,
): Promise<{ session: LspSession; workspaceRoot: string }> {
  const definition = languageServerById(serverId);
  if (!definition) throw new Error(`Unknown language server: ${serverId}`);
  const { host, workspaceRoot } = await activeLspWorkspace(userId, definition);
  return { session: sessionFor(userId, workspaceRoot, definition, host), workspaceRoot };
}
