import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { type ManifestResult, SCRIPTING_CATALOGUE } from './scripting-catalogue';
import { str } from './str';

/** Validate an add-on / extension manifest (JSON text). */
export function validateManifest(source: string): ManifestResult {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(source) as Record<string, unknown>;
  } catch (error) {
    ignoreCaughtError(
      'parse blender addon manifest',
      error,
      'invalid JSON is reported to the user in the errors list',
    );
    return { ok: false, errors: ['manifest is not valid JSON'], addon: null };
  }
  const errors: string[] = [];
  const id = str(parsed.id);
  if (!/^[a-z][a-z0-9_]*$/.test(id)) errors.push('id must be lowercase snake_case');
  const version = str(parsed.version);
  if (!/^\d+\.\d+\.\d+$/.test(version)) errors.push('version must be semver x.y.z');
  if (!str(parsed.name)) errors.push('name is required');
  const permissions = Array.isArray(parsed.permissions) ? parsed.permissions.map(String) : [];
  for (const permission of permissions)
    if (!(SCRIPTING_CATALOGUE.extensionPermissions as readonly string[]).includes(permission))
      errors.push(`unknown permission ${permission}`);
  const platforms = Array.isArray(parsed.platforms) ? parsed.platforms.map(String) : [];
  for (const platform of platforms)
    if (!(SCRIPTING_CATALOGUE.extensionPlatforms as readonly string[]).includes(platform))
      errors.push(`unknown platform ${platform}`);
  if (errors.length) return { ok: false, errors, addon: null };
  return {
    ok: true,
    errors: [],
    addon: {
      id,
      name: str(parsed.name),
      version,
      category: str(parsed.category) || 'System',
      description: str(parsed.description),
      enabled: false,
      bundled: false,
      repository: str(parsed.repository) || 'local',
      preferences: {},
    },
  };
}
