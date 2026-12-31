import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { activeRepoRoot } from '../active-repo-root';
import { effectiveHost } from '../hosts/effective-host';
import { type LanguageServerStatus, sessions } from './host';
import { probeRemoteServer } from './probe-remote-server';
import { LANGUAGE_SERVERS } from './registry';
import { resolveServerCommand } from './resolve-server-command';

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
