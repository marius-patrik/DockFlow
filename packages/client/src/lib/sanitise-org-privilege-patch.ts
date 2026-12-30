import type { OrgPrivilegeValue } from '@dockflow/lib/github-org-settings';
import { readOrgPrivileges } from './read-org-privileges';

/** Validate a privilege patch; returns only known, well-typed fields. */
export function sanitiseOrgPrivilegePatch(
  patch: Record<string, unknown>,
): Record<string, OrgPrivilegeValue> {
  return readOrgPrivileges(patch);
}
