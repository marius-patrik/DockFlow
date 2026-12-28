/**
 * Styling DRY ratchet (typography / spacing / iconography audit,
 * docs/plans/styling-ratchet-gate.md): hardcoded styling values that
 * bypass the shared tokens may only shrink. Baseline in
 * scripts/styling-ratchet-baseline.json; any increase fails verify,
 * a decrease warns to shrink the baseline, and --write-baseline
 * refuses to raise a count (baselines never raise — fix the code or
 * route the value through a token instead).
 *
 * Tokenised (legal, uncounted): text-xs..text-display (@theme
 * --text-*), font-normal/medium/semibold/bold (--font-weight-*),
 * tracking-* (--tracking-*), leading-ui/prose/code/list
 * (--leading-*), size-(--icon-size…) / var(--shell-spacing) and
 * calc()s over them, Tailwind spacing scale values already in use.
 * Counted: arbitrary literals and *new distinct* scale values, so
 * reusing an existing step is free but inventing a new one fails.
 *
 * Scope: src/**.{ts,tsx,css} minus vendored hairline/react-bits,
 * i18n copy, and the token-definition files (theme registry and its
 * generated usage index — defaults there are the tokens themselves).
 * Comment lines are exempt, mirroring scripts/ratchets.ts.
 *
 * Usage: bun scripts/styling-ratchet.ts [--write-baseline]
 */
import { existsSync, globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '..');
const baselinePath = path.join(root, 'scripts/styling-ratchet-baseline.json');

const EXCLUDED = [
  'src/components/hairline/',
  'src/components/react-bits/',
  'src/i18n/',
  'src/lib/theme-registry.ts',
  'src/lib/theme-var-usage-data.ts',
];

/** Count metrics: occurrences of a hardcoded form. */
export const COUNT_PATTERNS: Record<string, RegExp> = {
  // text-[11px] etc: bypasses the @theme type scale (and its 12px
  // minimum UI text rule) and does not scale with appearance.fontSize.
  textArbitraryPx: /\btext-\[\d+(?:\.\d+)?px\]/g,
  // text-[0.85em] / text-[1rem]: same bypass, relative units.
  // text-[var(--…)] is tokenised and stays legal.
  textArbitraryRelative: /\btext-\[\d+(?:\.\d+)?(?:rem|em)\]/g,
  fontWeightArbitrary: /\bfont-\[\d+\]/g,
  leadingArbitrary: /\bleading-\[[^\]]+\]/g,
  trackingArbitrary: /\btracking-\[[^\]]+\]/g,
  // Tailwind's stock leading steps are not in @theme; only
  // leading-ui/prose/code/list resolve through --leading-* tokens.
  leadingNonToken: /\bleading-(?:relaxed|snug|tight|none|normal|loose|\d+(?:\.\d+)?)(?![\w-])/g,
  // p-[3px] / gap-[-0.15rem]: literal spacing. var()/calc() over
  // --shell-spacing is the tokenised form and stays legal.
  spacingArbitraryLiteral:
    /(?<![\w-])-?(?:p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy])-\[-?\d+(?:\.\d+)?(?:px|rem|em|%)\]/g,
  // <Icon size={14} />: numeric prop bypasses --icon-size steps.
  iconSizePropNumeric: /\bsize=\{\d+(?:\.\d+)?\}/g,
  iconSizeClassArbitraryPx: /(?<![\w-])size-\[\d+(?:\.\d+)?px\]/g,
  iconStrokeWidthNumeric: /\bstrokeWidth=\{\d+(?:\.\d+)?\}/g,
  // Any other arbitrary px utility (w-[220px], rounded-[3px], …)
  // outside the shell scope scripts/ratchets.ts already gates.
  // text-/size-/spacing px have their own metrics above; exclude to
  // avoid double-counting one literal in two metrics.
  arbitraryPxOther:
    /(?<![\w-])(?!text-|size-|p[xytrblse]?-|m[xytrblse]?-|gap-|space-)[a-z][a-z0-9-]*-\[\d+(?:\.\d+)?px\]/g,
  // CSS declarations with literal values (index.css included: its
  // font-size: declarations are consumption, token definitions are
  // --var: declarations and never match).
  cssFontSizeLiteral: /(?<![\w-])font-size:\s*\d+(?:\.\d+)?(?:px|rem|em)\b/g,
  cssFontWeightLiteral: /(?<![\w-])font-weight:\s*\d+\b/g,
  cssLineHeightLiteral: /(?<![\w-])line-height:\s*\d+(?:\.\d+)?(?:rem|em|px)?\s*;/g,
  // Inline style / canvas fontSize: 13 — document-content values are
  // legitimate but still ratcheted so the queue only shrinks.
  inlineFontSizeNumeric: /\bfontSize:\s*\d+(?:\.\d+)?(?=[,}\s])/g,
};

/**
 * Distinct-value metrics: how many different steps of a scale are in
 * use. Reusing a step is free; adding a new step (a 4th icon size, a
 * new spacing step, another text-[Npx]) raises the count and fails.
 */
export const DISTINCT_PATTERNS: Record<string, RegExp> = {
  distinctTextArbitraryPx: /\btext-\[(\d+(?:\.\d+)?px)\]/g,
  distinctIconSizePropValues: /\bsize=\{(\d+(?:\.\d+)?)\}/g,
  distinctSizeClassValues: /(?<![\w-])size-(\d+(?:\.\d+)?|px)(?![\w.-])/g,
  distinctSpacingScaleValues:
    /(?<![\w-])-?(?:p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy])-(0\.5|1\.5|2\.5|3\.5|0|px|1|2|3|4|5|6|7|8|9|10|11|12|14|16|20|24|28|32|36|40|44|48|52|56|60|64|72|80|96)(?![\w.-])/g,
  distinctSpacingArbitraryValues:
    /(?<![\w-])-?(?:p[xytrblse]?|m[xytrblse]?|gap(?:-[xy])?|space-[xy])-\[(-?\d+(?:\.\d+)?(?:px|rem|em|%))\]/g,
};

export function measureStylingRatchet(texts: Iterable<string>): Record<string, number> {
  const counts: Record<string, number> = Object.fromEntries(
    [...Object.keys(COUNT_PATTERNS), ...Object.keys(DISTINCT_PATTERNS)].map((k) => [k, 0]),
  );
  const distinct = new Map<string, Set<string>>(
    Object.keys(DISTINCT_PATTERNS).map((k) => [k, new Set()]),
  );
  for (const text of texts) {
    // Drop comment lines, then match whole-text (per-line matching
    // over ~2k files is needlessly slow under parallel load).
    const body = text
      .split('\n')
      .filter((line) => {
        const trimmed = line.trimStart();
        return !(trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*'));
      })
      .join('\n');
    for (const [name, re] of Object.entries(COUNT_PATTERNS)) {
      counts[name] = (counts[name] ?? 0) + (body.match(re)?.length ?? 0);
    }
    for (const [name, re] of Object.entries(DISTINCT_PATTERNS)) {
      for (const match of body.matchAll(re)) {
        distinct.get(name)?.add(match[1]!);
      }
    }
  }
  for (const [name, values] of distinct) counts[name] = values.size;
  return counts;
}

export function measureRepo(): Record<string, number> {
  const files = globSync('src/**/*.{ts,tsx,css}', { cwd: root }).filter(
    (f) => !EXCLUDED.some((prefix) => f.startsWith(prefix)),
  );
  return measureStylingRatchet(files.map((f) => readFileSync(path.join(root, f), 'utf8')));
}

if (import.meta.main) {
  const current = measureRepo();
  const baseline: Record<string, number> | null = existsSync(baselinePath)
    ? (JSON.parse(readFileSync(baselinePath, 'utf8')) as Record<string, number>)
    : null;
  if (process.argv.includes('--write-baseline')) {
    const raised = baseline
      ? Object.entries(current).filter(([name, value]) => value > (baseline[name] ?? 0))
      : [];
    if (raised.length > 0) {
      for (const [name, value] of raised) {
        console.log(
          `FAIL styling-ratchet ${name}: ${value} > baseline ${baseline?.[name] ?? 0} — baselines never raise; tokenise the new value instead`,
        );
      }
      process.exit(1);
    }
    writeFileSync(baselinePath, `${JSON.stringify(current, null, 2)}\n`);
    console.log(`styling-ratchet baseline written: ${JSON.stringify(current)}`);
    process.exit(0);
  }
  if (!baseline) {
    console.log(
      'FAIL styling-ratchet: no baseline — run bun scripts/styling-ratchet.ts --write-baseline',
    );
    process.exit(1);
  }
  let failed = false;
  for (const [name, value] of Object.entries(current)) {
    const base = baseline[name] ?? 0;
    if (value > base) {
      console.log(
        `FAIL styling-ratchet ${name}: ${value} > baseline ${base} — use the shared token (docs/plans/styling-ratchet-gate.md)`,
      );
      failed = true;
    } else if (value < base) {
      console.log(
        `warn styling-ratchet ${name}: ${value} < baseline ${base} — shrink baseline (--write-baseline)`,
      );
    } else {
      console.log(`ok styling-ratchet ${name}: ${value}`);
    }
  }
  process.exit(failed ? 1 : 0);
}
