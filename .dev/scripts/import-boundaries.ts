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
