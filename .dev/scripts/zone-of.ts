import type { Zone } from './import-boundaries';

/**
 * The one zone classification (issue #1730): every workspace file
 * belongs to exactly one zone, derived from its workspace path —
 * client app (with its shared `lib/` subzone), server (with its
 * `db/` subzone), extracted core (`packages/lib`, plus the
 * core/framework/sdk stub packages), or a plugin. Anything else is
 * `other` and outside the boundary gate.
 */
export function zoneOf(file: string): Zone {
  const rel = file.replaceAll('\\', '/').replace(/^\.?\//, '');
  if (rel.startsWith('packages/client/src/lib/')) return 'lib';
  if (rel.startsWith('packages/client/src/')) return 'client';
  if (rel.startsWith('packages/server/src/db/')) return 'db';
  if (rel.startsWith('packages/server/src/')) return 'server';
  if (
    rel.startsWith('packages/lib/src/') ||
    rel.startsWith('packages/core/src/') ||
    rel.startsWith('packages/framework/src/') ||
    rel.startsWith('packages/sdk/src/')
  )
    return 'core';
  if (/^plugins\/[^/]+\//.test(rel)) return 'plugin';
  return 'other';
}
