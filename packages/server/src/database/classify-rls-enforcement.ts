import type {
  RlsEnforcement,
  RlsEnforcementBlocker,
  RlsEnforcementFacts,
  RlsEnforcementMode,
} from './rls-enforcement-types';

/**
 * Pure classification over catalog facts (rls-enforcement.ts): can the
 * app connection bypass workspace RLS, and if so, exactly why?
 * `enforced` requires every blocker absent — the app role is the
 * configured non-owner NOBYPASSRLS role with DML on every table, a
 * distinct BYPASSRLS migrator owns the schema, the panel role is
 * contained and reachable via SET LOCAL ROLE, and every workspace
 * table is ENABLE + FORCE with at least one policy.
 */
export function classifyRlsEnforcement(
  facts: RlsEnforcementFacts,
  mode: RlsEnforcementMode,
): RlsEnforcement {
  const blockers: RlsEnforcementBlocker[] = [];
  const details: string[] = [];
  const add = (blocker: RlsEnforcementBlocker, detail: string) => {
    if (!blockers.includes(blocker)) blockers.push(blocker);
    details.push(detail);
  };
  const { current, migrator, panel } = facts;

  if (current.name !== facts.app.name) {
    add(
      'app-role-mismatch',
      `app connects as ${current.name}, configured app role is ${facts.app.name} (DATABASE_APP_ROLE)`,
    );
  }
  if (current.superuser) add('app-superuser', `${current.name} is a superuser (bypasses RLS)`);
  if (current.bypassRls) add('app-bypass-rls', `${current.name} has BYPASSRLS`);
  if (current.createRole) add('app-create-role', `${current.name} has CREATEROLE`);
  if (current.createDb) add('app-create-db', `${current.name} has CREATEDB`);
  if (current.replication) add('app-replication', `${current.name} has REPLICATION`);
  if (facts.ownedTables > 0) {
    add(
      'app-owns-tables',
      `${current.name} owns ${facts.ownedTables}/${facts.totalTables} public tables (owners bypass RLS without FORCE, and can drop policies)`,
    );
  }
  if (facts.tablesWithoutDml.length > 0) {
    add(
      'app-missing-dml',
      `${current.name} lacks select/insert/update/delete on: ${facts.tablesWithoutDml.join(', ')}`,
    );
  }

  if (!migrator.exists) add('migrator-missing', `migrator role ${migrator.name} does not exist`);
  else if (migrator.name === current.name) {
    add('migrator-same-as-app', `migrator and app share role ${current.name}`);
  } else if (!migrator.bypassRls && !migrator.superuser) {
    add(
      'migrator-bypasses-missing',
      `migrator ${migrator.name} lacks BYPASSRLS (FORCE RLS would filter migrations and the SECURITY DEFINER membership helper)`,
    );
  }

  if (!panel.exists) add('panel-missing', `panel role ${panel.name} does not exist`);
  else {
    if (panel.superuser || panel.bypassRls || panel.createRole || panel.canLogin) {
      add('panel-privileged', `panel role ${panel.name} is privileged or can log in`);
    }
    if (!facts.panelMember) {
      add(
        'panel-not-member',
        `${current.name} is not a member of ${panel.name} (SET LOCAL ROLE for raw panel SQL would fail)`,
      );
    }
  }

  for (const table of facts.rlsTables) {
    if (!table.exists) add('rls-table-missing', `${table.name} does not exist`);
    else {
      if (!table.enabled) add('rls-not-enabled', `${table.name} does not ENABLE row security`);
      if (!table.forced) add('rls-not-forced', `${table.name} does not FORCE row security`);
      if (table.policies === 0) add('rls-no-policies', `${table.name} has no RLS policies`);
    }
  }

  return { mode, enforced: blockers.length === 0, blockers, details };
}
