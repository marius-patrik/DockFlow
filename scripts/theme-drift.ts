/**
 * Registry <-> CSS drift gate (docs/CUSTOMIZATION-AUDIT.md F8/F10).
 *
 * Theme defaults live twice: `src/lib/theme-registry.ts` (dark/light per
 * var, drives the ThemeEditor) and `src/index.css` (:root = dark default,
 * .light overrides). Nothing checked they agree, and profile layers could
 * set vars the registry never heard of (invisible in the editor).
 *
 * This gate fails on NEW drift:
 *  - a registered var whose CSS default textually differs from the
 *    registry default (normalised whitespace/case; semantic equivalents
 *    like calc(40px + var(--shell-spacing)) vs 44px are baseline entries),
 *  - a registered var with no CSS default at all,
 *  - a profile layer setting a `--*` var absent from the registry,
 *  - a registered var nothing consumes (dead editor knob): consumption
 *    is `var(--x)`, Tailwind `-(--x)` / `-(length:--x)`, or a quoted
 *    '--x' read in src/ (registry + generated usage index excluded).
 *    Tailwind @theme namespaces (--text-, --font-weight-, --tracking-,
 *    --leading- prefixes) are consumed by generated utilities; the explicit
 *    allowlist below is the remaining known debt, each with its reason.
 *  - a `var(--*)` consumed in src/ that is neither registered nor
 *    defined anywhere in src/ (styling §: no unregistered `--*`
 *    consumed in shell CSS; runtime/vendor vars exempted below).
 * Known pre-existing drift is pinned in theme-drift-baseline.yaml and may
 * only shrink: fixing an entry warns until the baseline is regenerated
 * (`bun scripts/theme-drift.ts --write-baseline`).
 */
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '../src/lib/parse-yaml';
import { stringifyYaml } from '../src/lib/stringify-yaml';
import { THEME_VARIABLES } from '../src/lib/theme-registry';

const root = path.resolve(import.meta.dir, '..');
const baselinePath = path.join(root, 'theme-drift-baseline.yaml');

const normalize = (value: string) =>
  value.trim().toLowerCase().replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')');

/** Custom-property declarations inside one top-level CSS block. */
function cssBlockVars(css: string, selector: string): Map<string, string> {
  const vars = new Map<string, string>();
  let from = 0;
  for (;;) {
    const start = css.indexOf(`${selector} {`, from);
    if (start === -1) return vars;
    let depth = 0;
    let end = start;
    for (; end < css.length; end++) {
      if (css[end] === '{') depth++;
      else if (css[end] === '}' && --depth === 0) break;
    }
    const body = css.slice(start, end);
    for (const match of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
      vars.set(match[1], normalize(match[2]));
    }
    from = end;
  }
}

export function measureThemeDrift(): string[] {
  // Strip comments: prose mentioning `--var: value` is not a declaration.
  const css = readFileSync(path.join(root, 'src/index.css'), 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  );
  // Dark palette: :root defaults, .dark blocks override. Light: .light
  // overrides on top of :root.
  const rootVars = cssBlockVars(css, ':root');
  const dark = new Map([...rootVars, ...cssBlockVars(css, '.dark')]);
  const light = cssBlockVars(css, '.light');
  // Defaults also live outside :root/.light: Tailwind @theme type scale,
  // html[data-density] bundles, highlight/tab geometry blocks. A var
  // declared in any index.css block has a CSS default; only a var
  // declared nowhere is missing.
  const definedInCss = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]));
  const drift: string[] = [];

  for (const variable of THEME_VARIABLES) {
    const cssDark = dark.get(variable.name);
    if (cssDark === undefined && !definedInCss.has(variable.name)) {
      drift.push(`missing-css-default ${variable.name}`);
    } else if (cssDark !== undefined && cssDark !== normalize(variable.dark)) {
      drift.push(
        `dark-mismatch ${variable.name}: css=${cssDark} registry=${normalize(variable.dark)}`,
      );
    }
    // Light: .light block wins, else the :root (dark) value applies, so a
    // var whose light default equals its dark default needs no .light row.
    const cssLight = light.get(variable.name) ?? rootVars.get(variable.name);
    if (cssLight !== undefined && cssLight !== normalize(variable.light)) {
      drift.push(
        `light-mismatch ${variable.name}: css=${cssLight} registry=${normalize(variable.light)}`,
      );
    }
  }

  // Registered-but-unconsumed vars: an editor knob that changes nothing.
  const unconsumedAllowlist = new Set([
    // Density bundle values; tab geometry is owned by --shell-spacing
    // (junction rule), so these await a density-owned tab surface.
    '--density-tab-pad-x',
    '--density-tab-gap',
    '--density-tab-inset',
    '--density-tab-close-pad',
    // Material preset bundle value; noise layer not yet painted.
    '--material-noise-opacity',
    // VS Code diff colour import surface; Monaco has no matching slot.
    '--diff-text-color',
    '--diff-selection-background-color',
    // Density bundle scalar; per-surface pad vars carry the geometry.
    '--density-pad',
    // Retained for the theme editor list; bar heights derive from
    // --chrome-*-height (see index.css chrome geometry comment).
    '--titlebar-height',
    '--statusbar-height',
  ]);
  const tailwindThemeNamespace = /^--(text|font|tracking|leading)-/;
  let consumedText = '';
  for (const file of globSync('src/**/*.{ts,tsx,css}', { cwd: root })) {
    if (file.includes('theme-registry') || file.includes('theme-var-usage-data')) continue;
    consumedText += readFileSync(path.join(root, file), 'utf8');
  }
  const consumed = new Set(
    [...consumedText.matchAll(/(?:var\(|\(|:|'|"|\x60)(--[\w-]+)/g)].map((m) => m[1]),
  );
  for (const variable of THEME_VARIABLES) {
    if (consumed.has(variable.name)) continue;
    if (tailwindThemeNamespace.test(variable.name)) continue;
    if (unconsumedAllowlist.has(variable.name)) continue;
    drift.push(`unconsumed-registered-var ${variable.name}`);
  }

  const registered = new Set(THEME_VARIABLES.map((v) => v.name));
  for (const file of [
    ...globSync('profiles/**/*.yaml', { cwd: root }),
    ...globSync('.data/resourcepacks/**/*.json', { cwd: root }),
    ...globSync('.data/resourcepacks/**/*.yaml', { cwd: root }),
  ]) {
    const text = readFileSync(path.join(root, file), 'utf8');
    for (const match of text.matchAll(/(--[\w-]+)['"]?\s*:/g)) {
      if (!registered.has(match[1])) drift.push(`unregistered-profile-var ${file} ${match[1]}`);
    }
  }
  // Consumed-but-unregistered: every var(--*) read in src/ must be
  // registered (themeable) or defined in src/ (runtime-set inline
  // style / CSS declaration). Vendor dirs excluded; Base UI
  // (--available-*) and sonner (--toast-*) set theirs at runtime.
  const defined = new Set<string>(registered);
  const consumedVars = new Set<string>();
  for (const file of globSync('src/**/*.{ts,tsx,css}', { cwd: root }).sort()) {
    // Vendor consumption is not gated, but vendor definitions count:
    // index.css keyframes read --ui-from/--ui-ring that hairline
    // components set inline.
    const vendor =
      file.includes('src/components/hairline/') || file.includes('src/components/react-bits/');
    const text = readFileSync(path.join(root, file), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    for (const match of text.matchAll(/['"]?(--[\w-]+)['"]?\s*:/g)) defined.add(match[1]);
    for (const match of text.matchAll(/setProperty\(\s*['"](--[\w-]+)['"]/g)) {
      defined.add(match[1]);
    }
    if (!vendor) {
      for (const match of text.matchAll(/var\(\s*(--[\w-]+)/g)) consumedVars.add(match[1]);
    }
  }
  for (const name of consumedVars) {
    if (defined.has(name)) continue;
    if (name.startsWith('--available-') || name.startsWith('--toast-')) continue;
    drift.push(`unregistered-consumed-var ${name}`);
  }
  return [...new Set(drift)].sort();
}

if (import.meta.main) {
  const current = measureThemeDrift();
  if (process.argv.includes('--write-baseline')) {
    writeFileSync(baselinePath, stringifyYaml(current));
    console.log(`theme-drift baseline written: ${current.length} entries`);
    process.exit(0);
  }
  let baseline: string[] = [];
  try {
    baseline = parseYaml<string[]>(readFileSync(baselinePath, 'utf8'));
  } catch {
    console.log('FAIL theme drift: theme-drift-baseline.yaml missing');
    process.exit(1);
  }
  const known = new Set(baseline);
  const fresh = current.filter((entry) => !known.has(entry));
  const fixed = baseline.filter((entry) => !current.includes(entry));
  for (const entry of fresh) console.log(`FAIL theme drift (new): ${entry}`);
  for (const entry of fixed) {
    console.log(`warn theme drift fixed, shrink baseline: ${entry}`);
  }
  if (fresh.length === 0) {
    console.log(`ok theme drift: ${current.length} baseline entries, no new drift`);
  }
  process.exit(fresh.length > 0 ? 1 : 0);
}
