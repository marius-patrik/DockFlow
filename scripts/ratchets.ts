/**
 * Quality ratchets (docs/plans/autonomy.md): counts that may only move
 * one way. Baseline in ratchets-baseline.yaml; increase fails verify,
 * decrease warns to shrink the baseline. Scope: src/ minus vendored
 * hairline/react-bits.
 *
 * Usage: bun scripts/ratchets.ts [--write-baseline]
 */
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseYaml } from '../src/lib/parse-yaml';
import { stringifyYaml } from '../src/lib/stringify-yaml';

const root = path.resolve(import.meta.dir, '..');
const baselinePath = path.join(root, 'ratchets-baseline.yaml');

// Shipped built-in profile ids (profiles/<id>/), longest first so
// windows-xp wins over windows. Add new built-ins here same-change.
const PROFILE_IDS = 'windows-xp|vscode|macos|windows|claude|chatgpt|dockflow|zed';

export const PATTERNS: Record<string, RegExp> = {
  asAny: /\bas any\b/g,
  anyAnnotation: /:\s*any\b/g,
  anyGeneric: /<any[>,]/g,
  tsExpectError: /@ts-expect-error/g,
  tsIgnore: /@ts-ignore/g,
  // Forms never silently disable submit for blank input (visible
  // label + inline/summary errors instead); raw number inputs bypass
  // the shared NumericInput commit/clamp behaviour. General counts,
  // shrink-only — per-surface adoption is judged in review, never
  // pinned by source-snippet tests (AGENTS gate rule).
  silentDisabledSubmits: /disabled=\{[^}]*\.trim\(\)/g,
  rawNumberInputs: /type="number"/g,
  biomeIgnore: /biome-ignore/g,
  eslintDisable: /eslint-disable/g,
  // Customisation audit (docs/CUSTOMIZATION-AUDIT.md): styling goes
  // through theme vars/settings/profile layers. Tailwind palette classes
  // bypass every profile; profile-identity branches are forbidden
  // outright (hard rule) — both counts may only shrink.
  paletteColorClasses:
    /\b(?:bg|text|border|ring|fill|stroke|outline|from|to|via)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\d+/g,
  // Profile identity in any branch form: ===/!==/==/!= either
  // operand order, membership tests on a profile-ish receiver,
  // switch/case on one, and profile-id-keyed lookup tables indexed
  // by one. Every shipped built-in id is listed (windows-xp/zed
  // included). Enum values sharing a profile's name (window-controls
  // style 'macos'/'windows') are not identity and stay legal: the
  // receiver must be named like a profile.
  profileIdentityBranches: new RegExp(
    [
      String.raw`\b\w*[Pp]rofile\w*\s*(?:===|!==|==|!=)\s*['"](?:${PROFILE_IDS})['"]`,
      String.raw`['"](?:${PROFILE_IDS})['"]\s*(?:===|!==|==|!=)\s*\w*[Pp]rofile\w*`,
      String.raw`\b\w*[Pp]rofile\w*\s*\.\s*(?:includes|indexOf|startsWith)\s*\(\s*['"](?:${PROFILE_IDS})['"]`,
      String.raw`\bswitch\s*\(\s*\w*[Pp]rofile\w*\s*\)\s*\{[\s\S]*?\bcase\s*['"](?:${PROFILE_IDS})['"]`,
      String.raw`\{\s*['"]?(?:${PROFILE_IDS})['"]?\s*:[\s\S]*?\}\s*\)?\s*\[\s*\w*[Pp]rofile\w*\s*\]`,
    ].join('|'),
    'g',
  ),
};

/**
 * Shell scope for the hardcoded-literal gates (§Y): the app frame and
 * its primitives. Panel interiors have their own parity/audit queues;
 * shell styling must come from theme vars so every profile restyles it.
 */
export const SHELL_GLOBS = ['src/App.tsx', 'src/components/*.tsx', 'src/components/ui/*.tsx'];

// Hex colours and numeric colour functions. Comment and placeholder=
// lines are example copy, not styling, and are exempt.
export const SHELL_COLOUR_LITERAL =
  /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch)\(\s*[0-9.]/g;
// Tailwind arbitrary pixel values, e.g. text-[13px] / w-[220px].
export const SHELL_ARBITRARY_PX = /\[\d+(?:\.\d+)?px\]/g;

export function countShellLiterals(text: string): { colours: number; arbitraryPx: number } {
  let colours = 0;
  let arbitraryPx = 0;
  for (const line of text.split('\n')) {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) continue;
    if (line.includes('placeholder=')) continue;
    colours += line.match(SHELL_COLOUR_LITERAL)?.length ?? 0;
    arbitraryPx += line.match(SHELL_ARBITRARY_PX)?.length ?? 0;
  }
  return { colours, arbitraryPx };
}

export function measureRatchets(): Record<string, number> {
  const counts: Record<string, number> = Object.fromEntries(
    Object.keys(PATTERNS).map((k) => [k, 0]),
  );
  const files = globSync('src/**/*.{ts,tsx}', { cwd: root }).filter(
    (f) => !f.includes('components/hairline/') && !f.includes('components/react-bits/'),
  );
  for (const f of files) {
    const text = readFileSync(path.join(root, f), 'utf8');
    for (const [name, re] of Object.entries(PATTERNS)) {
      counts[name] = (counts[name] ?? 0) + (text.match(re)?.length ?? 0);
    }
  }
  // God-file ratchets (phase 2): non-vendor file sizes may only shrink.
  // maxFileLines caps the worst offender; filesOver800/1200 count the
  // queue. Splitting a file lowers all three; adding a new god file
  // fails verify.
  const lineCounts = files.map((f) => readFileSync(path.join(root, f), 'utf8').split('\n').length);
  counts.maxFileLines = Math.max(0, ...lineCounts);
  counts.filesOver800Lines = lineCounts.filter((n) => n > 800).length;
  counts.filesOver1200Lines = lineCounts.filter((n) => n > 1200).length;
  // Shell hardcoded-literal gates (§Y): colour/geometry in shell
  // components bypasses theme vars, so profiles cannot restyle it.
  counts.shellHardcodedColours = 0;
  counts.shellArbitraryPx = 0;
  for (const f of SHELL_GLOBS.flatMap((g) => globSync(g, { cwd: root }))) {
    const literals = countShellLiterals(readFileSync(path.join(root, f), 'utf8'));
    counts.shellHardcodedColours += literals.colours;
    counts.shellArbitraryPx += literals.arbitraryPx;
  }
  // AGENTS.md size ratchet: instructions only shrink (minimal-context rule).
  counts.agentsMdLines = readFileSync(path.join(root, '.agents/AGENTS.md'), 'utf8').split(
    '\n',
  ).length;
  return counts;
}

if (import.meta.main) {
  const current = measureRatchets();
  if (process.argv.includes('--write-baseline')) {
    writeFileSync(baselinePath, stringifyYaml(current));
    console.log(`ratchets baseline written: ${JSON.stringify(current)}`);
    process.exit(0);
  }
  const baseline = parseYaml<Record<string, number>>(readFileSync(baselinePath, 'utf8'));
  let failed = false;
  for (const [name, value] of Object.entries(current)) {
    const base = baseline[name] ?? 0;
    if (value > base) {
      console.log(`FAIL ratchet ${name}: ${value} > baseline ${base}`);
      failed = true;
    } else if (value < base) {
      console.log(`warn ratchet ${name}: ${value} < baseline ${base} — shrink baseline`);
    } else {
      console.log(`ok ratchet ${name}: ${value}`);
    }
  }
  process.exit(failed ? 1 : 0);
}
