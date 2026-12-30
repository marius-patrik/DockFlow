import type { OrgActionsPermissions } from '@dockflow/lib/github-org-settings';

export function normaliseOrgActionsPermissions(raw: {
  enabled_repositories?: string;
  allowed_actions?: string | undefined;
  sha_pinning_required?: boolean | undefined;
}): OrgActionsPermissions {
  const enabled = raw.enabled_repositories;
  const allowed = raw.allowed_actions;
  return {
    enabledRepositories: enabled === 'none' || enabled === 'selected' ? enabled : 'all',
    allowedActions:
      allowed === 'local_only' || allowed === 'selected' || allowed === 'all' ? allowed : null,
    shaPinningRequired: raw.sha_pinning_required === true,
  };
}
