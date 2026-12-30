import { activeRepoRoot } from '../active-repo-root';
import { type InstallResult, installLanguageServer } from './install-server';
import { languageServerById } from './language-server-by-id';

/** Explicit managed install for a registry server (slice 3). */
export async function installServer(userId: string, serverId: string): Promise<InstallResult> {
  const workspaceRoot = await activeRepoRoot(userId);
  const definition = languageServerById(serverId);
  if (!definition) throw new Error(`Unknown language server: ${serverId}`);
  return installLanguageServer(definition, workspaceRoot);
}
