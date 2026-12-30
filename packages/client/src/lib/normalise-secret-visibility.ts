import type { OrgSecretVisibility } from '@dockflow/lib/github-org-settings';

export function normaliseSecretVisibility(raw: string | undefined): OrgSecretVisibility {
  return raw === 'private' || raw === 'selected' ? raw : 'all';
}
