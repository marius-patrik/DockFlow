/**
 * Import boundaries (.agents/plans/autonomy.md item 4, no new dependency):
 * the mandated client/server split ("everything through the
 * server, client frontend only") enforced statically, so a stray
 * runtime import cannot pull server code (secrets, fs, DB) into the
 * browser bundle or client code into the API process.
 *
 * Zones by path:
 *   client  packages/client/src/ components/ panels/ store/ hooks/ i18n/ App.tsx index.tsx
 *   server  packages/server/src/ (except db/)
 *   db      packages/server/src/db/ (schema ownership: server package, row 73)
 *   lib     packages/client/src/lib/ (shared; imported by both sides)
 *   core    packages/lib/src/ (@dockflow/lib, extracted shared core)
 *
 * Rules:
 *   client  no runtime import of server/, db/, node:*, or bun;
 *           type-only imports of server/ are the tRPC contract
 *           (AppRouter) and stay legal.
 *   server  no import (runtime or type) of client zones.
 *   db      no import of client zones (server/ is its own package).
 *   core    no import (runtime or type) of client/server/db zones and
 *           no runtime node: specifiers or bun — lib never depends on the apps
 *           (multipackage plan); client/server may import core.
 *   plugin  plugins/<name>/ (@dockflow/plugin-<name>): no import of
 *           client/server/db/lib zones, no runtime node:/bun, and no
 *           import of another plugin — cooperation is typed Cordis
 *           services, shared contracts live in core (multipackage plan).
 *           Client/server may import plugin functions.
 *   lib     no runtime import of server/, db/, node:*, or bun —
 *           a lib file using node: is server-only code in shared
 *           clothing; existing cases live in the baseline allowlist
 *           (import-boundaries-baseline.yaml) and may only shrink.
 *
 * Vendored hairline/react-bits are excluded (lint-exempt vendor).
 * Usage: bun .dev/scripts/import-boundaries.ts [--write-baseline]
 * Exit 1 on any violation beyond the baseline; stale baseline
 * entries warn so the allowlist shrinks.
 */
import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '../../packages/client/src/lib/parse-yaml';
import { stringifyYaml } from '../../packages/client/src/lib/stringify-yaml';
import { toPosixPath } from './posix-path';

const root = path.resolve(import.meta.dir, '../..');
const baselinePath = path.join(root, 'import-boundaries-baseline.yaml');

export type Zone = 'client' | 'server' | 'db' | 'lib' | 'core' | 'plugin' | 'other';

export function zoneOf(file: string): Zone {
  const rel = toPosixPath(file).replace(/^\.?\//, '');
  if (rel === 'packages/client/src/App.tsx' || rel === 'packages/client/src/index.tsx')
    return 'client';
  if (rel.startsWith('packages/server/src/')) return 'server';
  if (rel.startsWith('packages/lib/src/')) return 'core';
  if (/^plugins\/[^/]+\//.test(rel)) return 'plugin';
  const match = rel.match(/^packages\/client\/src\/(components|panels|store|hooks|i18n|db|lib)\//);
  if (!match) return 'other';
  if (match[1] === 'db') return 'db';
  if (match[1] === 'lib') return 'lib';
  return 'client';
}

export interface ImportRef {
  specifier: string;
  typeOnly: boolean;
  line: number;
}

/** Extract static, re-export, side-effect and dynamic imports. */
export function extractImports(text: string): ImportRef[] {
  const refs: ImportRef[] = [];
  const patterns: { re: RegExp; typeGroup?: number }[] = [
    // import [type] ... from 'x'  /  export [type] ... from 'x'
    { re: /\b(?:import|export)\s+(type\s+)?[^'";]*?\bfrom\s*['"]([^'"]+)['"]/g, typeGroup: 1 },
    // import 'x' (side effect)
    { re: /\bimport\s*['"]([^'"]+)['"]/g },
    // import('x') / require('x')
    { re: /\b(?:import|require)\s*\(\s*['"]([^'"]+)['"]\s*\)/g },
  ];
  for (const { re, typeGroup } of patterns) {
    for (const match of text.matchAll(re)) {
      const specifier = typeGroup ? match[2] : match[1];
      if (!specifier) continue;
      refs.push({
        specifier,
        typeOnly: typeGroup ? Boolean(match[1]) : false,
        line: text.slice(0, match.index).split('\n').length,
      });
    }
  }
  return refs;
}

/** Resolve a specifier to a zone, or 'node'/'external'/'other'. */
export function targetZone(fromFile: string, specifier: string): Zone | 'node' | 'external' {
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
  } else if (specifier.startsWith('@dockflow/plugin-')) {
    const rest = specifier.slice('@dockflow/plugin-'.length);
    const slash = rest.indexOf('/');
    rel =
      slash === -1 ? `plugins/${rest}` : `plugins/${rest.slice(0, slash)}/${rest.slice(slash + 1)}`;
  } else if (specifier.startsWith('.')) {
    rel = path.posix.normalize(
      path.posix.join(path.posix.dirname(toPosixPath(fromFile)), specifier),
    );
  } else {
    return 'external';
  }
  return zoneOf(`${rel}/_`);
}

export interface Violation {
  file: string;
  line: number;
  specifier: string;
  rule: string;
}

const RUNTIME_FORBIDDEN: Partial<Record<Zone, (Zone | 'node' | 'external')[]>> = {
  client: ['server', 'db', 'node'],
  lib: ['server', 'db', 'node'],
  core: ['node'],
  plugin: ['node'],
};
const ANY_FORBIDDEN: Partial<Record<Zone, (Zone | 'node' | 'external')[]>> = {
  server: ['client'],
  db: ['client', 'server'],
  core: ['client', 'server', 'db', 'lib'],
  plugin: ['client', 'server', 'db', 'lib'],
};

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
    const anyBad = ANY_FORBIDDEN[zone]?.includes(target) ?? false;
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

export function violationKey(v: Violation): string {
  return `${toPosixPath(v.file)} -> ${v.specifier}`;
}

function scan(): Violation[] {
  const files = [
    ...globSync('packages/{client,server,lib}/src/**/*.{ts,tsx}', { cwd: root }),
    ...globSync('plugins/*/{components,functions}/**/*.{ts,tsx}', { cwd: root }),
  ]
    .map(toPosixPath)
    .filter(
      (f) =>
        !f.startsWith('packages/client/src/components/hairline/') &&
        !f.startsWith('packages/client/src/components/react-bits/'),
    )
    .sort();
  return files.flatMap((f) => checkFile(f, readFileSync(path.join(root, f), 'utf8')));
}

const root = path.resolve(import.meta.dir, '../..');

const baselinePath = path.join(root, 'import-boundaries-baseline.yaml');

export type Zone = 'client' | 'server' | 'db' | 'lib' | 'core' | 'other';

export interface ImportRef {
  specifier: string;
  typeOnly: boolean;
  line: number;
}

export interface Violation {
  file: string;
  line: number;
  specifier: string;
  rule: string;
}

export const RUNTIME_FORBIDDEN: Partial<Record<Zone, (Zone | 'node' | 'external')[]>> = {
  client: ['server', 'db', 'node'],
  lib: ['server', 'db', 'node'],
  core: ['node'],
  plugin: ['node'],
};

export const ANY_FORBIDDEN: Partial<Record<Zone, (Zone | 'node' | 'external')[]>> = {
  server: ['client'],
  db: ['client', 'server'],
  core: ['client', 'server', 'db', 'lib'],
};

if (import.meta.main) {
  const violations = scan();
  if (process.argv.includes('--write-baseline')) {
    const allow = [...new Set(violations.map(violationKey))].sort();
    writeFileSync(baselinePath, stringifyYaml({ allow }));
    console.log(`import-boundaries: baseline written (${allow.length} allowlisted)`);
    process.exit(0);
  }
  const baseline: string[] = (
    existsSync(baselinePath)
      ? (parseYaml<{ allow?: string[] }>(readFileSync(baselinePath, 'utf8')).allow ?? [])
      : []
  ).map(toPosixPath);
  const allowed = new Set(baseline);
  const fresh = violations.filter((v) => !allowed.has(violationKey(v)));
  const seen = new Set(violations.map(violationKey));
  const stale = baseline.filter((entry) => !seen.has(entry));
  for (const v of fresh) {
    console.log(`FAIL ${v.file}:${v.line} ${v.rule} (${v.specifier})`);
  }
  for (const entry of stale) {
    console.log(`warn stale baseline entry, remove it: ${entry}`);
  }
  console.log(
    `import-boundaries: ${fresh.length} violation(s), ${violations.length - fresh.length} allowlisted, ${stale.length} stale`,
  );
  process.exit(fresh.length ? 1 : 0);
}
