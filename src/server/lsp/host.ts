import { activeRepoRoot } from '../active-repo';
import { type InstallResult, installLanguageServer } from './install-server';
import { languageIdForPath } from './language-id-for-path';
import {
  LANGUAGE_SERVERS,
  type LanguageServerDefinition,
  languageServerById,
  languageServersForLanguage,
} from './registry';
import { resolveServerCommand } from './resolve-server-command';
import { LspSession } from './session';

/**
 * Session registry: one LspSession per (user, workspace root, server),
 * shared by editor WebSocket connections and agent lsp.* calls.
 */
const sessions = new Map<string, LspSession>();

export function sessionFor(
  userId: string,
  workspaceRoot: string,
  definition: LanguageServerDefinition,
): LspSession {
  const key = `${userId}\n${workspaceRoot}\n${definition.id}`;
  let session = sessions.get(key);
  if (!session || session.state === 'stopped' || session.state === 'failed') {
    session = new LspSession(userId, workspaceRoot, definition);
    sessions.set(key, session);
  }
  return session;
}

/** Session serving a file path in the user's active workspace. */
export async function sessionForPath(
  userId: string,
  relPath: string,
): Promise<{ session: LspSession; workspaceRoot: string }> {
  const workspaceRoot = await activeRepoRoot(userId);
  const candidates = languageServersForLanguage(languageIdForPath(relPath));
  // Best-priority server that actually resolves on this host; the
  // top candidate otherwise, so the error names the preferred server.
  const definition =
    candidates.find((entry) => resolveServerCommand(entry, workspaceRoot)) ?? candidates[0];
  if (!definition) throw new Error(`No language server for ${relPath}`);
  return { session: sessionFor(userId, workspaceRoot, definition), workspaceRoot };
}

/** Session by registry id in the user's active workspace. */
export async function sessionById(
  userId: string,
  serverId: string,
): Promise<{ session: LspSession; workspaceRoot: string }> {
  const workspaceRoot = await activeRepoRoot(userId);
  const definition = languageServerById(serverId);
  if (!definition) throw new Error(`Unknown language server: ${serverId}`);
  return { session: sessionFor(userId, workspaceRoot, definition), workspaceRoot };
}

export interface LanguageServerStatus {
  id: string;
  label: string;
  languages: string[];
  state: 'running' | 'stopped' | 'failed' | 'unavailable';
  source: string | null;
  version: string | null;
  workspaceRoot: string;
  openDocuments: number;
  diagnostics: { errors: number; warnings: number; files: number };
  lastError: string | null;
  stderrTail: string[];
  /** Managed-install recipe, when Dockflow can install this server. */
  installable: boolean;
  installHint: string | null;
}

/** Registry + live state for the active workspace (Settings/agents). */
export async function languageServerStatuses(userId: string): Promise<LanguageServerStatus[]> {
  const workspaceRoot = await activeRepoRoot(userId);
  return LANGUAGE_SERVERS.map((definition) => {
    const session = sessions.get(`${userId}\n${workspaceRoot}\n${definition.id}`);
    const resolved = session?.resolved ?? resolveServerCommand(definition, workspaceRoot);
    return {
      id: definition.id,
      label: definition.label,
      languages: definition.languages,
      state: !resolved
        ? 'unavailable'
        : session?.running
          ? 'running'
          : session?.state === 'failed'
            ? 'failed'
            : 'stopped',
      source: resolved?.source ?? null,
      version: resolved?.version ?? null,
      workspaceRoot,
      openDocuments: session?.openDocumentCount ?? 0,
      diagnostics: session?.diagnosticsTotals() ?? { errors: 0, warnings: 0, files: 0 },
      lastError: session?.lastError ?? null,
      stderrTail: session?.stderrLines.slice(-20) ?? [],
      installable: definition.install?.kind === 'npm',
      installHint: definition.install?.kind === 'hint' ? definition.install.hint : null,
    };
  });
}

export async function restartLanguageServer(userId: string, serverId: string): Promise<void> {
  const { session } = await sessionById(userId, serverId);
  await session.stop();
  sessions.delete(session.key);
  const { session: fresh } = await sessionById(userId, serverId);
  await fresh.ensureStarted();
}

/** Stop a running server; next matching file/agent call restarts it. */
export async function stopLanguageServer(userId: string, serverId: string): Promise<void> {
  const { session } = await sessionById(userId, serverId);
  await session.stop();
  sessions.delete(session.key);
}

/** Explicit managed install for a registry server (slice 3). */
export async function installServer(userId: string, serverId: string): Promise<InstallResult> {
  const workspaceRoot = await activeRepoRoot(userId);
  const definition = languageServerById(serverId);
  if (!definition) throw new Error(`Unknown language server: ${serverId}`);
  return installLanguageServer(definition, workspaceRoot);
}
