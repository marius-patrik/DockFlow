/**
 * WCAG 2.2 AA contrast audit over theme variables (UX §7/§23,
 * STYLING-ENGINE §A/§K). Checks every built-in profile, light + dark,
 * over the declared contrast pairs in src/lib/contrast/ — the same
 * engine behind the theme-editor warnings. Pre-existing failures are
 * pinned in contrast-baseline.json (only shrinks); new failures fail
 * verify.
 * Usage: bun scripts/contrast-audit.ts [--write-baseline]
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { checkContrast } from '../src/lib/contrast/check-contrast';

const root = path.join(import.meta.dir, '..');

/** Base CSS vars from index.css :root + .dark/.light blocks. */
function baseVars(mode: 'dark' | 'light'): Map<string, string> {
  const css = readFileSync(path.join(root, 'src/index.css'), 'utf8');
  const vars = new Map<string, string>();
  for (const selector of [':root', mode === 'dark' ? '.dark' : '.light']) {
    const re = new RegExp(`(?:^|\\n)${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`, 'g');
    for (const block of css.matchAll(re)) {
      for (const decl of block[1].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
        vars.set(decl[1], decl[2].trim());
      }
    }
  }
  return vars;
}

interface Failure {
  key: string;
  ratio: number;
  threshold: number;
}

function auditProfile(
  name: string,
  mode: 'dark' | 'light',
  overrides: Record<string, string>,
): Failure[] {
  const vars = baseVars(mode);
  for (const [k, v] of Object.entries(overrides)) vars.set(k, v);
  return checkContrast(vars)
    .filter((result) => !result.pass)
    .map((result) => ({
      key: `${name}/${mode} ${result.foreground} on ${result.background}`,
      ratio: result.ratio,
      threshold: result.threshold,
    }));
}

const all: Failure[] = [];
for (const mode of ['dark', 'light'] as const) all.push(...auditProfile('defaults', mode, {}));
const profilesDir = path.join(root, 'profiles');
for (const name of readdirSync(profilesDir).sort()) {
  const file = path.join(profilesDir, name, 'color.json');
  if (!existsSync(file)) continue;
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  const themeVars = doc?.settings?.['appearance.themeVars'] ?? {};
  for (const mode of ['dark', 'light'] as const) {
    if (themeVars[mode]) all.push(...auditProfile(name, mode, themeVars[mode]));
  }
}
all.sort((a, b) => a.key.localeCompare(b.key));

const baselinePath = path.join(root, 'scripts/contrast-baseline.json');
if (process.argv.includes('--write-baseline')) {
  writeFileSync(baselinePath, `${JSON.stringify(all, null, 2)}\n`);
  console.log(`contrast-audit: baseline written (${all.length} pinned failures)`);
  process.exit(0);
}
const baseline: Failure[] = existsSync(baselinePath)
  ? JSON.parse(readFileSync(baselinePath, 'utf8'))
  : [];
const pinned = new Map(baseline.map((f) => [f.key, f.ratio]));
const fresh = all.filter((f) => !pinned.has(f.key) || f.ratio < (pinned.get(f.key) ?? 0) - 0.01);
const fixed = baseline.filter((f) => !all.some((a) => a.key === f.key));
for (const f of all) {
  console.log(
    `  ${pinned.has(f.key) ? 'pinned' : 'NEW   '} ${f.key}: ${f.ratio}:1 < ${f.threshold}:1`,
  );
}
if (fixed.length) {
  console.log(
    `contrast-audit: ${fixed.length} pinned failure(s) fixed — shrink baseline (--write-baseline)`,
  );
}
if (fresh.length) {
  console.error(`contrast-audit: ${fresh.length} new/worsened contrast failure(s)`);
  process.exit(1);
}
console.log(`contrast-audit: ok (${all.length} pinned, 0 new)`);
