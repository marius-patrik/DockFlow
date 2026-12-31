/**
 * Styling zero gate: hardcoded styling values that bypass the
 * shared tokens must be zero in CI (2026-12-29: drop
 * ratchets, CI requires zero). No baseline — a nonzero count is a
 * TODO item to fix, not a number to pin.
 *
 * Tokenised (legal, uncounted): text-xs..text-display (@theme
 * --text-*), font-normal/medium/semibold/bold (--font-weight-*),
 * tracking-* (--tracking-*), leading-ui/prose/code/list
 * (--leading-*), size-(--icon-size…) / var(--shell-spacing) and
 * calc()s over them, Tailwind spacing scale values.
 *
 * Scope: packages/{client,lib}/src + plugins/**.{ts,tsx,css} minus vendored hairline/react-bits,
 * i18n copy, and the token-definition files. Comment lines exempt.
 * All styling comes from variables (Patrik 2026-12-31): colour and
 * font-family consumption literals are gated the same way; content
 * palettes/defaults in .ts data are not styling consumption.
 *
 * Usage: bun .dev/scripts/styling-ratchet.ts
 */
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { toPosixPath } from './posix-path';

export const root = path.resolve(import.meta.dir, '../..');

export const EXCLUDED = [
  'packages/client/src/components/hairline/',
  'packages/client/src/components/react-bits/',
  'packages/client/src/i18n/',
  'packages/lib/src/theme-registry.ts',
  // Generated token definitions + colour-vision token overrides:
  // these define variables, they do not consume styling.
  'packages/client/src/theme-defaults.generated.css',
  'packages/client/src/colour-vision.css',
  'packages/lib/src/theme-var-usage-data.ts',
];

/** Vendored/i18n/token-definition files are out of scope on every
 * platform (Windows glob results carry backslashes). */
export function isStylingExcluded(file: string): boolean {
  const rel = toPosixPath(file);
  return EXCLUDED.some((prefix) => rel.startsWith(prefix));
}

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
  // outside the shell scope .dev/scripts/ratchets.ts already gates.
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
  // Inline style / canvas fontSize: 13 — route through a token or
  // a named document-content value, not a bare literal.
  inlineFontSizeNumeric: /\bfontSize:\s*\d+(?:\.\d+)?(?=[,}\s])/g,
  // max-h-[28rem] / translate-y-[2.5rem]: literal rem/em utility
  // bypasses the spacing scale (max-h-112 / translate-y-10) and
  // variables. calc()/var() forms stay legal.
  arbitraryRemEmUtility: /(?<![\w-])[a-z][a-z0-9-]*-\[-?\d+(?:\.\d+)?(?:rem|em)\]/g,
  // bg-[#fff] / text-[rgb(…)] / ring-[oklch(…]: literal colour
  // utility bypasses theme colour variables.
  arbitraryColorClass:
    /\b(?:bg|text|border|ring|fill|stroke|shadow|from|to|via|outline|decoration)-\[(?:#|rgb\(|rgba\(|hsl\(|hsla\(|oklch\(|oklab\()/g,
  // CSS colour consumption with a literal value; var()/color-mix()
  // over variables stay legal, --token: definitions never match.
  cssColorLiteral:
    /(?:^|[;{])\s*(?:color|background|background-color|border-color|fill|stroke|outline-color):\s*(?:#[0-9a-fA-F]{3,8}\b|(?:rgb|rgba|hsl|hsla|oklch|oklab)\(\s*\d)/gm,
  // font-family: <literal stack>; var(--font-…) and inherit legal.
  cssFontFamilyLiteral: /(?<![\w-])font-family:(?!\s*(?:var\(|inherit\b))[^;]+;/g,
};

/**
 * Distinct-value metrics: arbitrary distinct values must be zero
 * (they are zero exactly when their count metrics are). Token scale
 * steps in use (distinctSizeClassValues/distinctSpacingScaleValues)
 * are reported by measureStylingRatchet for information and are not
 * gated — using the scale is the point.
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

/**
 * Allowlist with reasons, colour/font patterns only: exported-file
 * templates and user-content style serialisation cannot consume
 * DockFlow CSS variables, they generate standalone documents or
 * carry the user's own font/colour choices as data.
 */
export const COLOR_FONT_ALLOWLIST: Record<string, string> = {
  'plugins/cad/functions/cam-post.ts': 'exported standalone HTML report template',
  'plugins/document/functions/character-format.ts': 'serialises user document font choice',
  'plugins/pcb/functions/manufacturing-outputs.ts': 'exported standalone BOM HTML template',
  'packages/client/src/lib/shortcut-sheet/build-printable-shortcut-sheet.ts':
    'printable standalone shortcut sheet template',
  'packages/client/src/lib/video-subtitles/subtitle-cue-css.ts':
    'serialises user subtitle style choices',
  'packages/lib/src/vscode-format/ensure-icon-theme-fonts.ts':
    '@font-face definitions for imported icon themes',
  'plugins/cad/functions/cam-setup-sheet.ts': 'exported standalone HTML setup sheet template',
  'plugins/pcb/functions/interactive-bom-html.ts': 'exported standalone BOM HTML template',
  'plugins/document/functions/character-format-style.ts': 'serialises user document font choice',
  'plugins/image/functions/image-detail/type-shapes.ts': 'serialises user type font choice',
};

export function measureRepo(): Record<string, number> {
  const files = globSync('{packages/{client,lib}/src,plugins}/**/*.{ts,tsx,css}', { cwd: root })
    .map(toPosixPath)
    .filter((f) => !isStylingExcluded(f));
  const texts = new Map(files.map((f) => [f, readFileSync(path.join(root, f), 'utf8')]));
  const counts = measureStylingRatchet(texts.values());
  for (const file of Object.keys(COLOR_FONT_ALLOWLIST)) {
    const text = texts.get(file);
    if (!text) continue;
    const allowed = measureStylingRatchet([text]);
    counts.cssColorLiteral = (counts.cssColorLiteral ?? 0) - (allowed.cssColorLiteral ?? 0);
    counts.cssFontFamilyLiteral =
      (counts.cssFontFamilyLiteral ?? 0) - (allowed.cssFontFamilyLiteral ?? 0);
  }
  return counts;
}

const REPORT_ONLY = new Set(['distinctSizeClassValues', 'distinctSpacingScaleValues']);

if (import.meta.main) {
  const current = measureRepo();
  let failed = false;
  for (const [name, value] of Object.entries(current)) {
    if (REPORT_ONLY.has(name)) {
      console.log(`info styling ${name}: ${value} (token scale steps in use, not gated)`);
    } else if (value > 0) {
      console.log(`FAIL styling ${name}: ${value} (must be 0) — use the shared token`);
      failed = true;
    } else {
      console.log(`ok styling ${name}: 0`);
    }
  }
  process.exit(failed ? 1 : 0);
}
