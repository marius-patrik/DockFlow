/**
 * Quality zero gates: defect counts must be zero in CI (2026-12-29: drop ratchets, CI requires zero). No baselines — a
 * nonzero count is a TODO item to fix, not a number to pin. Scope:
 * packages/client/src/ minus vendored hairline/react-bits.
 *
 * Usage: bun .dev/scripts/ratchets.ts
 * Scope covers client, lib and server source (2026-12-30 row-2
 * audit: server measured zero on every pattern, so the gate
 * extends there instead of leaving the server unscanned).
 */
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { BIOME_IGNORE_ALLOWLIST, type BiomeIgnoreEntry } from './biome-ignore-allowlist';

const root = path.resolve(import.meta.dir, '../..');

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
  // the shared NumericInput commit/clamp behaviour. Both counts
  // must reach zero (PLAN TODO); never pinned by source-snippet
  // tests (AGENTS gate rule).
  silentDisabledSubmits: /disabled=\{[^}]*\.trim\(\)/g,
  rawNumberInputs: /type="number"/g,
  eslintDisable: /eslint-disable/g,
  // Customisation audit (.agents/notes/requirements/customization.md): styling goes
  // through theme vars/settings/profile layers. Tailwind palette classes
  // bypass every profile; profile-identity branches are forbidden
  // outright (hard rule) — both counts must be zero.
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
export const SHELL_GLOBS = [
  'packages/client/src/App.tsx',
  'packages/client/src/components/*.tsx',
  'packages/client/src/components/ui/*.tsx',
  'packages/lib/src/components/*.tsx',
  'packages/lib/src/components/ui/*.tsx',
];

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

const BIOME_IGNORE_RE =
  /biome-ignore(?:-all)?\s+(lint\/[a-z0-9]+\/[A-Za-z0-9]+|format)(?::\s*(.*?))?\s*(?:\*\/\}?)?$/gm;

export function parseBiomeIgnores(file: string, text: string): BiomeIgnoreEntry[] {
  return [...text.matchAll(BIOME_IGNORE_RE)].map((m) => ({
    file,
    rule: m[1] ?? '',
    reason: (m[2] ?? '').trim(),
  }));
}

export interface BiomeIgnoreVerdict {
  justified: BiomeIgnoreEntry[];
  unlisted: BiomeIgnoreEntry[];
  stale: BiomeIgnoreEntry[];
}

export function judgeBiomeIgnores(
  found: BiomeIgnoreEntry[],
  allowlist: BiomeIgnoreEntry[],
): BiomeIgnoreVerdict {
  const key = (e: BiomeIgnoreEntry) => `${e.file}\0${e.rule}\0${e.reason}`;
  const remaining = new Map<string, BiomeIgnoreEntry[]>();
  for (const e of allowlist)
    remaining.set(key(e), [
      ...(remaining.get(key(e)) ?? []),
      ...Array.from({ length: e.count ?? 1 }, () => e),
    ]);
  const justified: BiomeIgnoreEntry[] = [];
  const unlisted: BiomeIgnoreEntry[] = [];
  for (const e of found) {
    const bucket = remaining.get(key(e));
    if (e.reason && bucket && bucket.length > 0) {
      bucket.pop();
      justified.push(e);
    } else {
      unlisted.push(e);
    }
  }
  return { justified, unlisted, stale: [...remaining.values()].flat() };
}

export function measureBiomeIgnores(): BiomeIgnoreVerdict {
  const files = globSync('packages/client/src/**/*.{ts,tsx,css}', { cwd: root }).filter(
    (f) => !f.includes('components/hairline/') && !f.includes('components/react-bits/'),
  );
  const found = files.flatMap((f) =>
    parseBiomeIgnores(f, readFileSync(path.join(root, f), 'utf8')),
  );
  return judgeBiomeIgnores(found, BIOME_IGNORE_ALLOWLIST);
}

export function measureQualityCounts(): Record<string, number> {
  const counts: Record<string, number> = Object.fromEntries(
    Object.keys(PATTERNS).map((k) => [k, 0]),
  );
  const files = globSync('packages/{client,lib,server}/src/**/*.{ts,tsx}', { cwd: root }).filter(
    (f) => !f.includes('components/hairline/') && !f.includes('components/react-bits/'),
  );
  for (const f of files) {
    const text = readFileSync(path.join(root, f), 'utf8');
    for (const [name, re] of Object.entries(PATTERNS)) {
      counts[name] = (counts[name] ?? 0) + (text.match(re)?.length ?? 0);
    }
  }
  // Shell hardcoded-literal gates (§Y): colour/geometry in shell
  // components bypasses theme vars, so profiles cannot restyle it.
  counts.shellHardcodedColours = 0;
  counts.shellArbitraryPx = 0;
  for (const f of SHELL_GLOBS.flatMap((g) => globSync(g, { cwd: root }))) {
    const literals = countShellLiterals(readFileSync(path.join(root, f), 'utf8'));
    counts.shellHardcodedColours += literals.colours;
    counts.shellArbitraryPx += literals.arbitraryPx;
  }
  return counts;
}

if (import.meta.main) {
  const current = measureQualityCounts();
  let failed = false;
  for (const [name, value] of Object.entries(current)) {
    if (value > 0) {
      console.log(`FAIL quality ${name}: ${value} (must be 0)`);
      failed = true;
    } else {
      console.log(`ok quality ${name}: 0`);
    }
  }
  const biome = measureBiomeIgnores();
  if (biome.unlisted.length > 0 || biome.stale.length > 0) {
    failed = true;
    for (const e of biome.unlisted)
      console.log(`FAIL biome-ignore unlisted: ${e.file} ${e.rule}: ${e.reason || '(no reason)'}`);
    for (const e of biome.stale)
      console.log(`FAIL biome-ignore stale allowlist entry: ${e.file} ${e.rule}: ${e.reason}`);
  } else {
    console.log(
      `ok biome-ignore: 0 unlisted, ${biome.justified.length} named justified (.dev/scripts/biome-ignore-allowlist.ts)`,
    );
  }
  process.exit(failed ? 1 : 0);
}
