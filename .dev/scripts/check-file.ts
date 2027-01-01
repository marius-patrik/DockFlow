import path from 'node:path';
import { extractImports } from './extract-imports';
import { ANY_FORBIDDEN, RUNTIME_FORBIDDEN, type Violation } from './import-boundaries';
import { toPosixPath } from './posix-path';
import { targetZone } from './target-zone';
import { zoneOf } from './zone-of';

export function checkFile(rawFile: string, text: string): Violation[] {
  // Windows glob results carry backslashes; every check below (own
  // plugin, relative resolution, violation identity) is POSIX.
  const file = toPosixPath(rawFile);
  const zone = zoneOf(file);
  if (zone === 'other') return [];
  const violations: Violation[] = [];
  for (const ref of extractImports(text)) {
    const target = targetZone(file, ref.specifier);
    const runtimeBad = !ref.typeOnly && (RUNTIME_FORBIDDEN[zone]?.includes(target) ?? false);
    const anyBad =
      (ANY_FORBIDDEN[zone]?.includes(target) ?? false) &&
      // Type-only server import from core is the tRPC contract
      // (AppRouter in @dockflow/lib/trpc), erased at runtime exactly
      // as in the client zone.
      !(zone === 'core' && ref.typeOnly && target === 'server');
    const typeDbBad = zone === 'client' && ref.typeOnly && target === 'db';
    const ownPlugin = file.match(/^plugins\/([^/]+)\//)?.[1];
    const targetPlugin =
      ref.specifier.match(/^@dockflow\/plugin-([^/]+)\//)?.[1] ??
      (ref.specifier.startsWith('.')
        ? path.posix
            .normalize(path.posix.join(path.posix.dirname(file), ref.specifier))
            .match(/^plugins\/([^/]+)\//)?.[1]
        : undefined);
    const crossPluginBad =
      zone === 'plugin' && targetPlugin !== undefined && targetPlugin !== ownPlugin;
    if (runtimeBad || anyBad || typeDbBad || crossPluginBad) {
      violations.push({
        file,
        line: ref.line,
        specifier: ref.specifier,
        rule: crossPluginBad
          ? `plugin imports plugin ${targetPlugin}`
          : `${zone} ${ref.typeOnly ? 'type' : 'runtime'}-imports ${target}`,
      });
    }
  }
  return violations;
}
