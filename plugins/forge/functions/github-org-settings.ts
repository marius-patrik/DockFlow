export type OrgPrivilegeKind = 'boolean' | 'permission' | 'creation-type';

export interface OrgPrivilegeField {
  /** PATCH /orgs/{org} field name. */
  key: string;
  label: string;
  description: string;
  kind: OrgPrivilegeKind;
}

/** Member privileges, in github.com Settings → Member privileges order. */
export const ORG_PRIVILEGE_FIELDS: OrgPrivilegeField[] = [
  {
    key: 'default_repository_permission',
    label: 'Base permissions',
    description: 'Default permission every member has on organisation repositories.',
    kind: 'permission',
  },
  {
    key: 'members_can_create_repositories',
    label: 'Members can create repositories',
    description: 'Allow members to create new repositories in the organisation.',
    kind: 'boolean',
  },
  {
    key: 'members_allowed_repository_creation_type',
    label: 'Repository creation types',
    description: 'Which repository visibilities members may create.',
    kind: 'creation-type',
  },
  {
    key: 'members_can_create_public_repositories',
    label: 'Members can create public repositories',
    description: 'Allow members to create public repositories.',
    kind: 'boolean',
  },
  {
    key: 'members_can_create_private_repositories',
    label: 'Members can create private repositories',
    description: 'Allow members to create private repositories.',
    kind: 'boolean',
  },
  {
    key: 'members_can_create_internal_repositories',
    label: 'Members can create internal repositories',
    description: 'Allow members to create internal repositories (Enterprise).',
    kind: 'boolean',
  },
  {
    key: 'members_can_fork_private_repositories',
    label: 'Members can fork private repositories',
    description: 'Allow members to fork private repositories they can access.',
    kind: 'boolean',
  },
  {
    key: 'members_can_create_pages',
    label: 'Members can create Pages sites',
    description: 'Allow members to publish GitHub Pages sites.',
    kind: 'boolean',
  },
  {
    key: 'members_can_create_public_pages',
    label: 'Members can create public Pages sites',
    description: 'Allow members to publish public GitHub Pages sites.',
    kind: 'boolean',
  },
  {
    key: 'members_can_create_private_pages',
    label: 'Members can create private Pages sites',
    description: 'Allow members to publish private GitHub Pages sites.',
    kind: 'boolean',
  },
  {
    key: 'members_can_delete_repositories',
    label: 'Members can delete repositories',
    description: 'Allow members with admin access to delete repositories.',
    kind: 'boolean',
  },
  {
    key: 'members_can_delete_issues',
    label: 'Members can delete issues',
    description: 'Allow members to delete issues in organisation repositories.',
    kind: 'boolean',
  },
  {
    key: 'members_can_change_repo_visibility',
    label: 'Members can change repository visibility',
    description: 'Allow repository admins to change a repository\u2019s visibility.',
    kind: 'boolean',
  },
  {
    key: 'members_can_invite_outside_collaborators',
    label: 'Members can invite outside collaborators',
    description: 'Allow members to invite outside collaborators to repositories.',
    kind: 'boolean',
  },
  {
    key: 'web_commit_signoff_required',
    label: 'Require sign-off on web commits',
    description: 'Require contributors to sign off on commits made in the web editor.',
    kind: 'boolean',
  },
];

export const ORG_BASE_PERMISSIONS = ['none', 'read', 'write', 'admin'] as const;

export type OrgBasePermission = (typeof ORG_BASE_PERMISSIONS)[number];

export const ORG_CREATION_TYPES = ['all', 'public', 'private', 'none'] as const;

export type OrgCreationType = (typeof ORG_CREATION_TYPES)[number];

export type OrgPrivilegeValue = boolean | OrgBasePermission | OrgCreationType;

export type OrgActionsEnabled = 'all' | 'none' | 'selected';

export type OrgAllowedActions = 'all' | 'local_only' | 'selected';

export interface OrgActionsPermissions {
  enabledRepositories: OrgActionsEnabled;
  allowedActions: OrgAllowedActions | null;
  shaPinningRequired: boolean;
}

export type OrgSecretVisibility = 'all' | 'private' | 'selected';

export interface AuditEntrySummary {
  action: string;
  actor: string;
  createdAt: string;
  repo: string;
  detail: string;
}

export interface SamlState {
  configured: boolean;
  ssoUrl: string;
  issuer: string;
  digestMethod: string;
  signatureMethod: string;
  externalIdentities: number;
  /** Human summary for the settings header. */
  summary: string;
}
export { isValidActionsName } from '../../../packages/lib/src/github-org-settings';
