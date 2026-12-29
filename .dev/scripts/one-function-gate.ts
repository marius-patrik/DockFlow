/** One-function-per-file gate (PLAN row 42): scans packages/ and apps/
 * TypeScript sources, counts files exporting more than one function
 * and part-NN split files, and fails when either count grows past
 * .dev/scripts/one-function-baseline.json. Vendor trees (hairline,
 * react-bits) are lint-exempt and out of scope. Run with
 * --write-baseline after a burn-down to lower the ratchet; the
 * baseline only ever moves down. */
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { compareOneFunctionBaseline } from './one-function/compare-one-function-baseline';
import { countExportedFunctions } from './one-function/count-exported-functions';

const root = path.resolve(import.meta.dir, '../..');
const baselinePath = path.join(import.meta.dir, 'one-function-baseline.json');
const files = globSync(['packages/**/*.ts', 'packages/**/*.tsx', 'apps/**/*.ts', 'apps/**/*.tsx'], {
  cwd: root,
}).filter(
  (file) =>
    !file.includes('/hairline/') &&
    !file.includes('/react-bits/') &&
    !file.endsWith('.d.ts'),
);
const multiFunction = files.filter(
  (file) => countExportedFunctions(readFileSync(path.join(root, file), 'utf8')) > 1,
);
const partFiles = files.filter((file) => /\/part-\d+[a-z]?\.tsx?$/.test(file));
const counts = { multiFunctionFiles: multiFunction.length, partFiles: partFiles.length };
console.log(
  `one-function: ${counts.multiFunctionFiles} multi-function files, ${counts.partFiles} part-NN files, ${files.length} scanned`,
);
if (process.argv.includes('--write-baseline')) {
  writeFileSync(baselinePath, `${JSON.stringify(counts, null, 2)}\n`);
  console.log(`baseline written: ${baselinePath}`);
} else {
  const baseline = JSON.parse(readFileSync(baselinePath, 'utf8')) as typeof counts;
  const failures = compareOneFunctionBaseline(counts, baseline);
  for (const failure of failures) console.error(`FAIL ${failure}`);
  if (failures.length > 0) {
    console.error('Split the new file to one exported function, or burn down elsewhere first.');
    process.exit(1);
  }
  console.log('one-function gate: at or below baseline');
}
