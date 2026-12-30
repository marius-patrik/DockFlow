/**
 * Import boundaries (.agents/notes/plans/autonomy.md item 4, no new dependency):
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
import { checkFile } from './check-file';
import { violationKey } from './violation-key';

function scan(): Violation[] {
  const files = [
    ...globSync('packages/{client,server,lib}/src/**/*.{ts,tsx}', { cwd: root }),
    ...globSync('plugins/*/{components,functions}/**/*.{ts,tsx}', { cwd: root }),
  ]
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

export type Zone = 'client' | 'server' | 'db' | 'lib' | 'core' | 'plugin' | 'other';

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
  // db lives inside the server package (row 73): db->server is
  // intra-package; db->client stays forbidden.
  db: ['client'],
  core: ['client', 'server', 'db', 'lib'],
  plugin: ['client', 'server', 'db', 'lib'],
};

if (import.meta.main) {
  const violations = scan();
  if (process.argv.includes('--write-baseline')) {
    const allow = [...new Set(violations.map(violationKey))].sort();
    writeFileSync(baselinePath, stringifyYaml({ allow }));
    console.log(`import-boundaries: baseline written (${allow.length} allowlisted)`);
    process.exit(0);
  }
  const baseline: string[] = existsSync(baselinePath)
    ? (parseYaml<{ allow?: string[] }>(readFileSync(baselinePath, 'utf8')).allow ?? [])
    : [];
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
