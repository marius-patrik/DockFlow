/**
 * Pure organisation-settings logic (Repository parity slice 21,
 * docs/parity/github.md §12): the member-privilege catalogue GitHub
 * exposes on PATCH /orgs/{org}, Actions-permissions normalisation,
 * secret/variable name + visibility rules, audit-log phrase building
 * and SAML/SSO state summarising. No I/O — the server procedures in
 * src/server/github-org-settings.ts feed it Octokit payloads, the
 * panel renders from the same catalogue so labels never drift.
 */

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

/**
 * Read the privilege values out of a GET /orgs/{org} payload. Fields
 * GitHub omits for non-owners (or on plans without them) come back
 * absent rather than defaulted, so the UI can say "not visible"
 * instead of inventing a value.
 */
export function readOrgPrivileges(org: Record<string, unknown>): Record<string, OrgPrivilegeValue> {
  const values: Record<string, OrgPrivilegeValue> = {};
  for (const field of ORG_PRIVILEGE_FIELDS) {
    const raw = org[field.key];
    if (field.kind === 'boolean' && typeof raw === 'boolean') values[field.key] = raw;
    if (
      field.kind === 'permission' &&
      typeof raw === 'string' &&
      (ORG_BASE_PERMISSIONS as readonly string[]).includes(raw)
    )
      values[field.key] = raw as OrgBasePermission;
    if (
      field.kind === 'creation-type' &&
      typeof raw === 'string' &&
      (ORG_CREATION_TYPES as readonly string[]).includes(raw)
    )
      values[field.key] = raw as OrgCreationType;
  }
  return values;
}

/** Validate a privilege patch; returns only known, well-typed fields. */
export function sanitiseOrgPrivilegePatch(
  patch: Record<string, unknown>,
): Record<string, OrgPrivilegeValue> {
  return readOrgPrivileges(patch);
}

export type OrgActionsEnabled = 'all' | 'none' | 'selected';
export type OrgAllowedActions = 'all' | 'local_only' | 'selected';

export interface OrgActionsPermissions {
  enabledRepositories: OrgActionsEnabled;
  allowedActions: OrgAllowedActions | null;
  shaPinningRequired: boolean;
}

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

export interface OrgAllowedActionsConfig {
  githubOwnedAllowed: boolean;
  verifiedAllowed: boolean;
  patternsAllowed: string[];
}

/** One pattern per line in the UI; blank lines and duplicates dropped. */
export function parseActionPatterns(text: string): string[] {
  const seen = new Set<string>();
  const patterns: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const pattern = line.trim();
    if (!pattern || pattern.length > 200 || seen.has(pattern)) continue;
    seen.add(pattern);
    patterns.push(pattern);
    if (patterns.length >= 100) break;
  }
  return patterns;
}

/** GitHub Actions secret/variable name rule (shared with repo scope). */
export function isValidActionsName(name: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name) && !/^GITHUB_/i.test(name) && name.length <= 100;
}

export type OrgSecretVisibility = 'all' | 'private' | 'selected';

export function normaliseSecretVisibility(raw: string | undefined): OrgSecretVisibility {
  return raw === 'private' || raw === 'selected' ? raw : 'all';
}

/**
 * Audit-log search phrase: GitHub's audit API takes a `phrase` of
 * space-separated qualifiers (actor:, action:, repo:, created:).
 * Build it from structured filters, dropping empties; free text is
 * passed through with qualifier-looking tokens kept verbatim.
 */
export function buildAuditPhrase(filters: {
  actor?: string | undefined;
  action?: string | undefined;
  repo?: string | undefined;
  text?: string | undefined;
}): string {
  const parts: string[] = [];
  const clean = (value: string | undefined) => value?.trim().replace(/\s+/g, ' ') ?? '';
  const actor = clean(filters.actor);
  const action = clean(filters.action);
  const repo = clean(filters.repo);
  const text = clean(filters.text);
  if (actor) parts.push(`actor:${actor.replace(/\s/g, '')}`);
  if (action) parts.push(`action:${action.replace(/\s/g, '')}`);
  if (repo) parts.push(`repo:${repo.replace(/\s/g, '')}`);
  if (text) parts.push(text);
  return parts.join(' ').slice(0, 500);
}

export interface AuditEntrySummary {
  action: string;
  actor: string;
  createdAt: string;
  repo: string;
  detail: string;
}

/** Flatten one audit-log entry (shape varies by action) for display. */
export function summariseAuditEntry(entry: Record<string, unknown>): AuditEntrySummary {
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  const created = entry['@timestamp'] ?? entry.created_at;
  const detailParts = [
    text(entry.op_type),
    text(entry.old_value) && text(entry.new_value)
      ? `${text(entry.old_value)} \u2192 ${text(entry.new_value)}`
      : '',
    text(entry.user) && text(entry.user) !== text(entry.actor) ? `user ${text(entry.user)}` : '',
    text(entry.team),
  ].filter(Boolean);
  return {
    action: text(entry.action) || 'unknown',
    actor: text(entry.actor) || text(entry.user) || 'system',
    createdAt:
      typeof created === 'number'
        ? new Date(created).toISOString()
        : text(created) || new Date(0).toISOString(),
    repo: text(entry.repo),
    detail: detailParts.join(' \u00b7 '),
  };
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

/**
 * Summarise the GraphQL samlIdentityProvider + externalIdentities
 * payload. GitHub exposes no SAML write API for user tokens, so this
 * is display state only — stated in the UI, never faked as editable.
 */
export function summariseSamlState(input: {
  provider: {
    ssoUrl?: string | null;
    issuer?: string | null;
    digestMethod?: string | null;
    signatureMethod?: string | null;
  } | null;
  externalIdentities: number;
}): SamlState {
  const provider = input.provider;
  const configured = Boolean(provider?.ssoUrl);
  return {
    configured,
    ssoUrl: provider?.ssoUrl ?? '',
    issuer: provider?.issuer ?? '',
    digestMethod: provider?.digestMethod ?? '',
    signatureMethod: provider?.signatureMethod ?? '',
    externalIdentities: Math.max(0, input.externalIdentities),
    summary: configured
      ? `SAML SSO is configured (${input.externalIdentities} linked external ${
          input.externalIdentities === 1 ? 'identity' : 'identities'
        }).`
      : 'SAML SSO is not configured for this organisation.',
  };
}
