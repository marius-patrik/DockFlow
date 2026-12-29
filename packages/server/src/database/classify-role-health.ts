import type { RoleAttrs, RoleHealthWarning, RoleSeparationStatus } from './role-health-types';

export interface RoleHealthInput {
  /** Role the app pool is actually connected as (current_user). */
  current: RoleAttrs;
  migrator: RoleAttrs;
  app: RoleAttrs;
  panel: RoleAttrs;
  /** public-schema tables owned by the current (app) role. */
  ownedTables: number;
  totalTables: number;
  /** Username parsed from MIGRATION_DATABASE_URL, null when unset/invalid. */
  migrationUrlUser: string | null;
  /** Username parsed from DATABASE_URL, null when unset/invalid. */
  appUrlUser: string | null;
}

export interface RoleHealth {
  status: RoleSeparationStatus;
  warnings: RoleHealthWarning[];
}

/**
 * Pure classification over facts read from pg_roles/pg_class by
 * role-health-procedure.ts (.agents/notes/requirements/database.md §5: separate migrator
 * role owning tables vs non-owner NOBYPASSRLS app role), so the rules are
 * unit-testable without a live PostgreSQL.
 */
export function classifyRoleHealth(input: RoleHealthInput): RoleHealth {
  const warnings: RoleHealthWarning[] = [];
  const { current, migrator, panel } = input;

  if (current.superuser) warnings.push('app-superuser');
  if (current.bypassRls) warnings.push('app-bypass-rls');
  if (current.createRole) warnings.push('app-create-role');
  if (input.ownedTables > 0) warnings.push('app-owns-tables');

  if (!migrator.exists) warnings.push('migrator-missing');
  else if (migrator.name === current.name) warnings.push('migrator-same-as-app');

  if (!input.migrationUrlUser) warnings.push('migration-url-unset');
  else if (input.appUrlUser && input.migrationUrlUser === input.appUrlUser) {
    warnings.push('migration-url-same-user');
  }

  if (!panel.exists) warnings.push('panel-missing');
  else if (panel.superuser || panel.bypassRls || panel.createRole || panel.canLogin) {
    warnings.push('panel-privileged');
  }

  // Unseparated = the app connection itself can bypass or reshape the
  // schema (superuser, or owns tables while no distinct migrator exists).
  // Partial = app role is contained but migrator/panel wiring is
  // incomplete. Separated = no warnings at all.
  const unseparated =
    current.superuser ||
    (input.ownedTables > 0 && (!migrator.exists || migrator.name === current.name));
  const status: RoleSeparationStatus =
    warnings.length === 0 ? 'separated' : unseparated ? 'unseparated' : 'partial';
  return { status, warnings };
}
