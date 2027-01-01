/**
 * Import boundaries (.agents/requirements/autonomy.md item 4, no new
 * dependency; issue #1730): the mandated client/server split
 * ("everything through the server, client frontend only") enforced
 * statically, so a stray runtime import cannot pull server code
 * (secrets, fs, DB) into the browser bundle or client code into
 * the API process.
 *
 * One canonical implementation: zone classification lives in
 * zone-of.ts, specifier resolution in target-zone.ts, import
 * extraction in extract-imports.ts and the per-file check in
 * check-file.ts. This module owns the rule tables, re-exports the
 * units for existing importers, and runs the gate. The scan set is
 * derived from the workspace registry (root package.json
 * `workspaces`), never a hand list of directories: every workspace
 * source file is zoned and checked.
 *
 * Zones (zone-of.ts): client = packages/client/src (lib/ is the
 * shared `lib` subzone), server = packages/server/src (db/ is the
 * `db` subzone), core = packages/lib/src plus the
 * core/framework/sdk stubs, plugin = plugins/<name>/.
 *
 * Rules:
 *   client/lib  no runtime import of server, db or node:/bun;
 *               type-only server imports are the tRPC contract
 *               (AppRouter) and stay legal, type-only db imports
 *               do not.
 *   server/db   no import (runtime or type) of client; the shared
 *               client `lib/` subzone is imported by both sides
 *               until it finishes moving into core.
 *   core        no import of client/db/lib, no runtime server or
 *               node:/bun — lib never depends on the apps;
 *               type-only server is the tRPC contract, erased.
 *   plugin      no import of client/server/db/lib, no runtime
 *               node:/bun, no import of another plugin —
 *               cooperation is typed Cordis services, shared
 *               contracts live in core. Client/server may import
 *               plugin functions.
 *
 * Vendored hairline/react-bits are excluded (lint-exempt vendor).
 * Existing violations live in the baseline allowlist
 * (import-boundaries-baseline.yaml) and may only shrink.
 * Usage: bun .dev/scripts/import-boundaries.ts [--write-baseline]
 * Exit 1 on any violation beyond the baseline; stale baseline
 * entries warn so the allowlist shrinks.
 */
import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '../../packages/client/src/lib/parse-yaml';
import { stringifyYaml } from '../../packages/client/src/lib/stringify-yaml';
import { checkFile } from './check-file';
import { toPosixPath } from './posix-path';
import { violationKey } from './violation-key';
import { WORKSPACES } from './workspace-registry';

export { checkFile } from './check-file';
export { extractImports } from './extract-imports';
export { targetZone } from './target-zone';
export { violationKey } from './violation-key';
export { zoneOf } from './zone-of';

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
  db: ['client'],
  core: ['client', 'server', 'db', 'lib'],
  plugin: ['client', 'server', 'db', 'lib'],
};

function scan(): Violation[] {
  const files = WORKSPACES.flatMap((workspace) =>
    globSync(`${workspace}/**/*.{ts,tsx}`, { cwd: root }),
  )
    .map(toPosixPath)
    .filter(
      (f) =>
        !f.includes('/node_modules/') &&
        !f.startsWith('packages/client/src/components/hairline/') &&
        !f.startsWith('packages/client/src/components/react-bits/'),
    )
    .sort();
  return files.flatMap((f) => checkFile(f, readFileSync(path.join(root, f), 'utf8')));
}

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
