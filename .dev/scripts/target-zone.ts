import path from 'node:path';
import type { Zone } from './import-boundaries';
import { zoneOf } from './zone-of';

/** Resolve a specifier to a zone, or 'node'/'external'/'other'. */
export function targetZone(rawFromFile: string, specifier: string): Zone | 'node' | 'external' {
  const fromFile = rawFromFile.replaceAll('\\', '/');
  if (specifier.startsWith('node:') || specifier === 'bun' || specifier.startsWith('bun:')) {
    return 'node';
  }
  let rel: string;
  if (specifier.startsWith('@/')) {
    rel = `packages/client/src/${specifier.slice(2)}`;
  } else if (specifier.startsWith('@dockflow/client/')) {
    rel = `packages/client/src/${specifier.slice('@dockflow/client/'.length)}`;
  } else if (specifier.startsWith('@dockflow/server/')) {
    rel = `packages/server/src/${specifier.slice('@dockflow/server/'.length)}`;
  } else if (specifier === '@dockflow/lib' || specifier.startsWith('@dockflow/lib/')) {
    rel = `packages/lib/src/${specifier.slice('@dockflow/lib/'.length)}`;
  } else if (/^@dockflow\/(core|framework|sdk)(\/|$)/.test(specifier)) {
    const pkg = specifier.split('/')[1] as string;
    rel = `packages/${pkg}/src/${specifier.slice(`@dockflow/${pkg}/`.length)}`;
  } else if (specifier.startsWith('@dockflow/plugin-')) {
    const rest = specifier.slice('@dockflow/plugin-'.length);
    const slash = rest.indexOf('/');
    rel =
      slash === -1 ? `plugins/${rest}` : `plugins/${rest.slice(0, slash)}/${rest.slice(slash + 1)}`;
  } else if (specifier.startsWith('.')) {
    rel = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), specifier));
  } else {
    return 'external';
  }
  return zoneOf(`${rel}/_`);
}
