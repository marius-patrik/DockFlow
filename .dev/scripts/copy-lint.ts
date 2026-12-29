/**
 * Copy lint (UX §23): voice wordlist + placeholder rules over the EN
 * locale parts. CS/SK parity is the i18n parity gate's job.
 * Usage: bun .dev/scripts/copy-lint.ts
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { copyLint } from '../../packages/client/src/lib/measurement/copy-lint';

const root = path.join(import.meta.dir, '../..');
const entries: Record<string, string> = {};
for (const file of readdirSync(path.join(root, 'packages/client/src/i18n/en')).sort()) {
  const text = readFileSync(path.join(root, 'packages/client/src/i18n/en', file), 'utf8');
  for (const match of text.matchAll(/(\w+):\s*'([^']*)'/g)) {
    const [, key, value] = match;
    if (key && value !== undefined) entries[`${file}:${key}`] = value;
  }
}
const findings = copyLint(entries);
if (findings.length > 0) {
  for (const f of findings) console.error(`${f.key} [${f.rule}] ${f.detail}`);
  process.exit(1);
}
console.log(`copy lint ok (${Object.keys(entries).length} strings)`);
