import {
  ORG_BASE_PERMISSIONS,
  ORG_CREATION_TYPES,
  ORG_PRIVILEGE_FIELDS,
  type OrgBasePermission,
  type OrgCreationType,
  type OrgPrivilegeValue,
} from '@dockflow/lib/github-org-settings';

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
