/** One-function-per-file measurement (PLAN row 41): scans packages/
 * and apps/ TypeScript sources and reports how many files export
 * more than one function and how many part-NN split files remain.
 * Measure and report only — no baseline, no ratchet, no budget
 * (root AGENTS § Autonomy & gates): the convention is carried by
 * review for new files and the burn-down is ordinary TODO work.
 * Wired into verify's static section so every CI log carries the
 * real counts. Vendor trees (hairline, react-bits) are lint-exempt
 * and out of scope; dependency trees are never scanned. */
import { globSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { countExportedFunctions } from './one-function/count-exported-functions';
import { isScannedSourceFile } from './one-function/is-scanned-source-file';
import { toPosixPath } from './posix-path';

const root = path.resolve(import.meta.dir, '../..');
const files = globSync(['packages/**/*.ts', 'packages/**/*.tsx', 'apps/**/*.ts', 'apps/**/*.tsx'], {
  cwd: root,
})
  .map(toPosixPath)
  .filter((file) => isScannedSourceFile(file) && statSync(path.join(root, file)).isFile());
const multiFunction = files.filter(
  (file) => countExportedFunctions(readFileSync(path.join(root, file), 'utf8')) > 1,
);
const partFiles = files.filter((file) => /\/part-\d+[a-z]?\.tsx?$/.test(file));
console.log(
  `one-function: ${multiFunction.length} multi-function files, ${partFiles.length} part-NN files, ${files.length} scanned (report only, no baseline)`,
);
