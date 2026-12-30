import type { Zone } from './import-boundaries';

export function zoneOf(file: string): Zone {
  const rel = file.replaceAll('\\', '/').replace(/^\.?\//, '');
  if (rel === 'packages/client/src/App.tsx' || rel === 'packages/client/src/index.tsx')
    return 'client';
  if (rel.startsWith('packages/server/src/db/')) return 'db';
  if (rel.startsWith('packages/server/src/')) return 'server';
  if (rel.startsWith('packages/lib/src/')) return 'core';
  if (/^plugins\/[^/]+\//.test(rel)) return 'plugin';
  const match = rel.match(/^packages\/client\/src\/(components|panels|store|hooks|i18n|lib)\//);
  if (!match) return 'other';
  if (match[1] === 'lib') return 'lib';
  return 'client';
}
