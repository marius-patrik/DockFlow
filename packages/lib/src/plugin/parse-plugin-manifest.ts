import type { PluginManifest, PluginSource } from './plugin-index-types';

/**
 * Parse a plugin folder's `manifest.json` into the composition
 * manifest (Cordis plan D4, issue #570). The manifest is data:
 * discovery reads it without executing plugin code, for in-tree
 * `plugins/<id>/` folders and runtime `.data/plugins/<id>/`
 * drop-ins alike. A drop-in declares one `entry` (its server
 * module); an in-tree plugin declares `clientEntry` /
 * `serverEntry`, each a relative path or an explicit `null`.
 * Anything else is a named error the scanner turns into a
 * per-entry diagnostic — never a crash, never a silent skip.
 */

export type ParsePluginManifestResult =
  { manifest: PluginManifest; error: null } | { manifest: null; error: string };

const VERSION_PATTERN = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const PERMISSION_PATTERN = /^(db:.+|fs:.+|net|shell|secrets|host)$/;
const KNOWN_KEYS = new Set([
  'id',
  'title',
  'version',
  'entry',
  'clientEntry',
  'serverEntry',
  'inject',
  'provides',
  'permissions',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringList(value: unknown, field: string): string[] | string {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || !item)) {
    return `manifest ${field} must be an array of non-empty strings`;
  }
  return [...new Set(value as string[])];
}

/** A declared entry stays inside its plugin folder, or it is refused. */
function entryPath(
  value: unknown,
  field: string,
): { path: string | null; error: null } | { path: null; error: string } {
  if (value === null) return { path: null, error: null };
  if (typeof value !== 'string' || !value) {
    return { path: null, error: `manifest ${field} must be a relative path or null` };
  }
  if (value.startsWith('/') || value.split('/').includes('..')) {
    return { path: null, error: `manifest ${field} must stay inside the plugin folder: ${value}` };
  }
  return { path: value, error: null };
}

/** Resolve the client/server entry pair for the folder's source. */
function resolveEntries(
  value: Record<string, unknown>,
  source: PluginSource,
):
  | { clientEntry: string | null; serverEntry: string | null; error: null }
  | { clientEntry: null; serverEntry: null; error: string } {
  if (source === 'data') {
    const entry = entryPath(value.entry, 'entry');
    if (entry.error !== null) return { clientEntry: null, serverEntry: null, error: entry.error };
    if (entry.path === null) {
      return {
        clientEntry: null,
        serverEntry: null,
        error: 'manifest entry must be a relative path',
      };
    }
    return { clientEntry: null, serverEntry: entry.path, error: null };
  }
  const client = entryPath(value.clientEntry ?? null, 'clientEntry');
  if (client.error !== null) return { clientEntry: null, serverEntry: null, error: client.error };
  const server = entryPath(value.serverEntry ?? null, 'serverEntry');
  if (server.error !== null) return { clientEntry: null, serverEntry: null, error: server.error };
  if (client.path === null && server.path === null) {
    return {
      clientEntry: null,
      serverEntry: null,
      error: 'manifest declares neither a client nor a server entry',
    };
  }
  return { clientEntry: client.path, serverEntry: server.path, error: null };
}

export function parsePluginManifest(
  value: unknown,
  source: PluginSource,
): ParsePluginManifestResult {
  const fail = (error: string): ParsePluginManifestResult => ({ manifest: null, error });
  if (!isRecord(value)) return fail('manifest.json must contain a JSON object');
  for (const key of Object.keys(value)) {
    if (!KNOWN_KEYS.has(key)) return fail(`manifest has unknown field: ${key}`);
  }
  const { id, title, version } = value;
  if (typeof id !== 'string' || !id) return fail('manifest id must be a non-empty string');
  if (typeof title !== 'string' || !title.trim()) {
    return fail('manifest title must be a non-empty string');
  }
  if (typeof version !== 'string' || !VERSION_PATTERN.test(version)) {
    return fail(`manifest version must be semver: ${String(version)}`);
  }

  const entries = resolveEntries(value, source);
  if (entries.error !== null) return fail(entries.error);
  const { clientEntry, serverEntry } = entries;

  const inject = stringList(value.inject, 'inject');
  if (typeof inject === 'string') return fail(inject);
  const provides = stringList(value.provides, 'provides');
  if (typeof provides === 'string') return fail(provides);
  const permissions = stringList(value.permissions, 'permissions');
  if (typeof permissions === 'string') return fail(permissions);
  const unknownPermission = permissions.find((permission) => !PERMISSION_PATTERN.test(permission));
  if (unknownPermission) return fail(`manifest declares unknown permission: ${unknownPermission}`);

  return {
    manifest: {
      id,
      title,
      version,
      clientEntry,
      serverEntry,
      ...(inject.length > 0 ? { inject } : {}),
      ...(provides.length > 0 ? { provides } : {}),
      ...(permissions.length > 0 ? { permissions } : {}),
    },
    error: null,
  };
}
