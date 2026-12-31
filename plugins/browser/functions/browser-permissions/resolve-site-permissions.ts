import {
  DEFAULT_SITE_PERMISSIONS,
  type SitePermissions,
} from '@dockflow/plugin-browser/functions/browser-permissions/site-permission-keys';
import { siteIdentity } from '@dockflow/plugin-browser/functions/browser-url/site-identity';

/** Effective permissions for a page URL: defaults plus origin overrides. */
export function resolveSitePermissions(
  overrides: Record<string, Partial<SitePermissions>>,
  url: string,
): SitePermissions {
  const { origin } = siteIdentity(url);
  return { ...DEFAULT_SITE_PERMISSIONS, ...(origin ? overrides[origin] : undefined) };
}
