const ROLE_IDENT = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;

function configuredRole(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim() ?? '';
  return ROLE_IDENT.test(trimmed) ? trimmed : fallback;
}

/**
 * Operator-adjustable role names for role-separation health. Invalid
 * identifiers fall back to the defaults instead of reaching SQL.
 */
export function configuredRoleNames(env: Record<string, string | undefined>): {
  migrator: string;
  app: string;
  panel: string;
} {
  return {
    migrator: configuredRole(env.DATABASE_MIGRATOR_ROLE, 'dockflow_migrator'),
    app: configuredRole(env.DATABASE_APP_ROLE, 'dockflow_app'),
    panel: configuredRole(env.DATABASE_PANEL_ROLE, 'dockflow_panel'),
  };
}
