import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  DEFAULT_SITE_PERMISSIONS,
  SITE_PERMISSION_KEYS,
  type SitePermissionKey,
  type SitePermissions,
} from '@dockflow/plugin-browser/functions/browser-permissions/site-permission-keys';

/** Junk-tolerant parse of the persisted per-origin permission overrides. */
export function parseSitePermissions(raw: string | null): Record<string, Partial<SitePermissions>> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const out: Record<string, Partial<SitePermissions>> = {};
    for (const [origin, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value !== 'object' || value === null) continue;
      const entry: Partial<SitePermissions> = {};
      for (const key of SITE_PERMISSION_KEYS) {
        const flag = (value as Record<string, unknown>)[key];
        if (typeof flag === 'boolean' && flag !== DEFAULT_SITE_PERMISSIONS[key]) {
          entry[key as SitePermissionKey] = flag;
        }
      }
      if (Object.keys(entry).length > 0) out[origin] = entry;
    }
    return out;
  } catch (error) {
    ignoreCaughtError(
      'parse site permissions',
      error,
      'junk persisted overrides read as the defaults',
    );
    return {};
  }
}
