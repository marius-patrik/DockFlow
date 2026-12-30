import {
  DEFAULT_SITE_PERMISSIONS,
  type SitePermissionKey,
  type SitePermissions,
} from '@dockflow/plugin-browser/functions/browser-permissions/site-permission-keys';
import { siteIdentity } from '@dockflow/plugin-browser/functions/browser-url/site-identity';

/**
 * Record one permission change for a page origin. Values back at the
 * default are forgotten, so the stored map only carries real overrides.
 */
export function recordSitePermission(
  overrides: Record<string, Partial<SitePermissions>>,
  url: string,
  key: SitePermissionKey,
  allowed: boolean,
): Record<string, Partial<SitePermissions>> {
  const { origin } = siteIdentity(url);
  if (!origin) return overrides;
  const entry = { ...overrides[origin] };
  if (allowed === DEFAULT_SITE_PERMISSIONS[key]) delete entry[key];
  else entry[key] = allowed;
  const next = { ...overrides };
  if (Object.keys(entry).length === 0) delete next[origin];
  else next[origin] = entry;
  return next;
}
