/**
 * Canonical screenshots gate: `.dev/screenshots` holds exactly
 * one `<surface-id>.png` per registered surface (plus README),
 * replaced in place by the screenshots automation. Run by
 * verify.ts (static shard); a missing surface is captured by the
 * next screenshots run, which plans missing surfaces first.
 */
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { SCREENSHOT_SURFACES } from './pr-screenshots';
import { checkCanonicalScreenshots, SCREENSHOT_DIR } from './screenshot-canonical';

const root = path.resolve(import.meta.dir, '../..');
const dir = path.join(root, SCREENSHOT_DIR);
const entries = existsSync(dir)
  ? readdirSync(dir, { recursive: true }).map((entry) => String(entry).split(path.sep).join('/'))
  : [];
const problems = checkCanonicalScreenshots(
  entries,
  SCREENSHOT_SURFACES.map((surface) => surface.id),
);
if (problems.length > 0) {
  console.error(`screenshots gate: ${problems.length} problem(s)`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
console.log(
  `screenshots gate: ok (${SCREENSHOT_SURFACES.length} surfaces, one canonical screenshot each)`,
);
