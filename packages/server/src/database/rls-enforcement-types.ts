import type { RoleAttrs } from './role-health-types';

/**
 * App non-owner RLS enforcement switch (database.md §5/§15).
 *
 * `warn` (default) keeps single-role installs running and reports every
 * reason the app connection could bypass row-level security. `enforce`
 * refuses to start unless the app pool is provably the configured
 * non-owner, NOBYPASSRLS app role and the workspace tables are
 * ENABLE + FORCE with policies. `off` is the explicit single-user
 * opt-out: no startup probe, no warning.
 */
export type RlsEnforcementMode = 'off' | 'warn' | 'enforce';

export interface RlsTableFacts {
  name: string;
  exists: boolean;
  enabled: boolean;
  forced: boolean;
  policies: number;
}

export interface RlsEnforcementFacts {
  /** Role the app pool is actually connected as (current_user). */
  current: RoleAttrs;
  migrator: RoleAttrs;
  app: RoleAttrs;
  panel: RoleAttrs;
  /** public-schema tables owned by the current (app) role. */
  ownedTables: number;
  totalTables: number;
  /** public tables the app role cannot select/insert/update/delete. */
  tablesWithoutDml: string[];
  /** App role is a member of the panel role (SET LOCAL ROLE works). */
  panelMember: boolean;
  /** Workspace RLS tables, in RLS_TABLES order. */
  rlsTables: RlsTableFacts[];
}

export type RlsEnforcementBlocker =
  | 'app-role-mismatch'
  | 'app-superuser'
  | 'app-bypass-rls'
  | 'app-create-role'
  | 'app-create-db'
  | 'app-replication'
  | 'app-owns-tables'
  | 'app-missing-dml'
  | 'migrator-missing'
  | 'migrator-same-as-app'
  | 'migrator-bypasses-missing'
  | 'panel-missing'
  | 'panel-privileged'
  | 'panel-not-member'
  | 'rls-table-missing'
  | 'rls-not-enabled'
  | 'rls-not-forced'
  | 'rls-no-policies';

export interface RlsEnforcement {
  mode: RlsEnforcementMode;
  /** True only when every blocker is absent: RLS cannot be bypassed. */
  enforced: boolean;
  blockers: RlsEnforcementBlocker[];
  /** Human-readable detail per blocker (table names, role names). */
  details: string[];
}

/** Tenant tables carrying RLS policies today (workspace-schema.ts). */
export const RLS_TABLES = ['workspaces', 'workspace_members', 'workspace_invites'] as const;
