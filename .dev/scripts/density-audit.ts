/**
 * Panel density audit (TODO row 41, UX §6): reports, per panel source
 * file, height utilities the density CSS maps onto --density-* variables
 * versus fixed heights on raw elements density cannot reach. Report by
 * default; --strict exits 1 while any fixed-height bypass remains, which
 * is the exact flip condition for the per-panel density checklist box.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { panelDensityAudit } from '../../packages/client/src/lib/density/panel-density-audit';
import { toPosixPath } from './posix-path';

function panelSources(dir: string): { path: string; source: string }[] {
  const out: { path: string; source: string }[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...panelSources(full));
    else if (entry.endsWith('.tsx'))
      out.push({
        path: toPosixPath(relative(process.cwd(), full)),
        source: readFileSync(full, 'utf8'),
      });
  }
  return out;
}

const verdicts = panelDensityAudit(panelSources(join(process.cwd(), 'packages/client/src/panels')));
const bypasses = verdicts.filter((v) => v.fixedHeights > 0);
const mapped = verdicts.reduce((sum, v) => sum + v.mappedHeights, 0);
const fixed = verdicts.reduce((sum, v) => sum + v.fixedHeights, 0);
const aware = verdicts.filter((v) => v.densityVars > 0).length;

console.log(
  `density audit: ${verdicts.length} panel files, ${mapped} mapped heights, ` +
    `${fixed} fixed-height bypasses in ${bypasses.length} files, ` +
    `${aware} files consuming density vars directly`,
);
for (const verdict of bypasses.sort((a, b) => b.fixedHeights - a.fixedHeights)) {
  console.log(`  ${verdict.path}: ${verdict.fixedHeights} fixed`);
}
if (process.argv.includes('--strict') && fixed > 0) process.exit(1);
