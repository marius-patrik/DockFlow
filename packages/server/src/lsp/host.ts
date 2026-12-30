import type { HostInfo } from '@dockflow/client/lib/host-types';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { activeRepoRoot } from '../active-repo';
import { effectiveHost } from '../hosts/effective-host';
import { type InstallResult, installLanguageServer } from './install-server';
import { languageIdForPath } from './language-id-for-path';
import {
  LANGUAGE_SERVERS,
  type LanguageServerDefinition,
  languageServerById,
  languageServersForLanguage,
} from './registry';
import { probeRemoteServer } from './resolve-remote-server';
import { resolveServerCommand } from './resolve-server-command';
import { LspSession } from './session';

/**
 * Session registry: one LspSession per (user, host, workspace root,
 * server), shared by editor WebSocket connections and agent lsp.*
 * calls. The workspace is the active repo on the selected host
 * (slice 4: SSH hosts spawn remotely, root resolved by probe).
 */
const sessions = new Map<string, LspSession>();

export function sessionFor(
  userId: string,
  workspaceRoot: string,
  definition: LanguageServerDefinition,
  host?: HostInfo,
): LspSession {
  const key = `${userId}\n${host?.id ?? 'local'}\n${workspaceRoot}\n${definition.id}`;
  let session = sessions.get(key);
  if (!session || session.state === 'stopped' || session.state === 'failed') {
    session = new LspSession(userId, workspaceRoot, definition, host);
    sessions.set(key, session);
  }
  return session;
}

/** Selected host + its absolute workspace root for this account. */
export async function activeLspWorkspace(
  userId: string,
  definition: LanguageServerDefinition,
): Promise<{ host: HostInfo; workspaceRoot: string }> {
  const host = await effectiveHost(userId);
  if (host.kind === 'local') return { host, workspaceRoot: await activeRepoRoot(userId) };
  const probe = await probeRemoteServer(host, definition);
  return { host, workspaceRoot: probe.workspaceRoot };
}

/** Host-switch teardown: stop this user's sessions on other hosts. */
export async function stopSessionsForUserExcept(
  userId: string,
  exceptHostId: string | number,
): Promise<void> {
  const stops: Promise<void>[] = [];
  for (const session of [...sessions.values()]) {
    if (session.userId === userId && String(session.host.id) !== String(exceptHostId)) {
      sessions.delete(session.key);
      stops.push(session.stop());
    }
  }
  await Promise.all(stops);
}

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

export interface LanguageServerStatus {
  id: string;
  label: string;
  languages: string[];
  state: 'running' | 'stopped' | 'failed' | 'unavailable';
  source: string | null;
  version: string | null;
  workspaceRoot: string;
  hostId: string | number;
  hostName: string;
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
  const host = await effectiveHost(userId);
  return Promise.all(
    LANGUAGE_SERVERS.map(async (definition) => {
      let workspaceRoot: string;
      let remoteResolved = null as ReturnType<typeof resolveServerCommand>;
      if (host.kind === 'local') {
        workspaceRoot = await activeRepoRoot(userId);
      } else {
        const probe = await probeRemoteServer(host, definition).catch((error: unknown) => {
          ignoreCaughtError(
            'language server statuses in host',
            error,
            'optional remote data; the fallback renders without it',
          );
          return null;
        });
        workspaceRoot = probe?.workspaceRoot ?? host.defaultPath ?? '~';
        remoteResolved = probe?.resolved ?? null;
      }
      const session = sessions.get(`${userId}\n${host.id}\n${workspaceRoot}\n${definition.id}`);
      const resolved =
        session?.resolved ??
        (host.kind === 'local' ? resolveServerCommand(definition, workspaceRoot) : remoteResolved);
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
        hostId: host.id,
        hostName: host.name,
        openDocuments: session?.openDocumentCount ?? 0,
        diagnostics: session?.diagnosticsTotals() ?? { errors: 0, warnings: 0, files: 0 },
        lastError: session?.lastError ?? null,
        stderrTail: session?.stderrLines.slice(-20) ?? [],
        installable: definition.install?.kind === 'npm',
        installHint: definition.install?.kind === 'hint' ? definition.install.hint : null,
      };
    }),
  );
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
