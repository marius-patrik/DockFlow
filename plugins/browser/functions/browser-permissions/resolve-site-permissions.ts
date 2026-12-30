import { siteIdentity } from '../browser-url/site-identity';
import { DEFAULT_SITE_PERMISSIONS, type SitePermissions } from './site-permission-keys';

/** Effective permissions for a page URL: defaults plus origin overrides. */
export function resolveSitePermissions(
  overrides: Record<string, Partial<SitePermissions>>,
  url: string,
): SitePermissions {
  const { origin } = siteIdentity(url);
  return { ...DEFAULT_SITE_PERMISSIONS, ...(origin ? overrides[origin] : undefined) };
}
