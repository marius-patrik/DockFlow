/**
 * Production-grade bar report: measures every bar
 * criterion in .agents/notes/requirements/ux.md from the checklist
 * sections it accepts on. Report mode (default, wired into verify
 * static) prints measured checked/open per criterion and exits 0;
 * `--strict` exits 1 until every criterion is met, which is the
 * exact condition for flipping the bar boxes.
 */
import { readFileSync } from 'node:fs';
import { parseChecklistSections } from '../../packages/client/src/lib/measurement/parse-checklist-sections';
import { productionBarVerdict } from '../../packages/client/src/lib/measurement/production-bar-verdict';

const markdown = readFileSync('.agents/notes/requirements/ux.md', 'utf8');
const results = productionBarVerdict(parseChecklistSections(markdown));
for (const result of results) {
  console.log(
    `${result.met ? 'met ' : 'open'} ${result.checked}/${result.checked + result.open} ${result.name}`,
  );
}
const met = results.filter((result) => result.met).length;
console.log(`production bar: ${met}/${results.length} criteria met`);
if (process.argv.includes('--strict') && met < results.length) process.exit(1);
