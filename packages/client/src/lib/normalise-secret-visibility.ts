import type { OrgSecretVisibility } from './github-org-settings';

export function normaliseSecretVisibility(raw: string | undefined): OrgSecretVisibility {
  return raw === 'private' || raw === 'selected' ? raw : 'all';
}
