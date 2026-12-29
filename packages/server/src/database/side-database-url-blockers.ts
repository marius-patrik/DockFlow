import { connectionUrlUser } from './connection-url-user';

/**
 * Side connections (`DATABASE_DIRECT_URL` / `DATABASE_REPLICA_URL`)
 * bypass the primary-pool RLS startup gate, so a side URL connecting
 * as the migrator (BYPASSRLS schema owner) or the panel role reopens
 * the workspace-RLS hole the app role closes. The app role and an
 * equally contained read role stay allowed — containment of a custom
 * read role cannot be proven from its name, so only the two known
 * privileged/internal roles are named here. Returns one blocker
 * string per offending variable, never the URL or its password.
 */
export function sideDatabaseUrlBlockers(
  env: Record<string, string | undefined>,
  names: { migrator: string; panel: string },
): string[] {
  const blockers: string[] = [];
  for (const key of ['DATABASE_DIRECT_URL', 'DATABASE_REPLICA_URL'] as const) {
    const user = connectionUrlUser(env[key]?.trim() || undefined);
    if (user === names.migrator || user === names.panel) {
      blockers.push(
        `${key} connects as ${user}, bypassing workspace RLS; ` +
          'point it at the app role (or an equally contained read role) or unset it',
      );
    }
  }
  return blockers;
}
