/**
 * Quality ratchets (docs/plans/autonomy.md): counts that may only move
 * one way. Baseline in ratchets-baseline.json; increase fails verify,
 * decrease warns to shrink the baseline. Scope: src/ minus vendored
 * hairline/react-bits.
 *
 * Usage: bun scripts/ratchets.ts [--write-baseline]
 */
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '..');
const baselinePath = path.join(root, 'ratchets-baseline.json');

const PATTERNS: Record<string, RegExp> = {
  asAny: /\bas any\b/g,
  anyAnnotation: /:\s*any\b/g,
  anyGeneric: /<any[>,]/g,
  tsExpectError: /@ts-expect-error/g,
  tsIgnore: /@ts-ignore/g,
  biomeIgnore: /biome-ignore/g,
  eslintDisable: /eslint-disable/g,
  // Customisation audit (docs/CUSTOMIZATION-AUDIT.md): styling goes
  // through theme vars/settings/profile layers. Tailwind palette classes
  // bypass every profile; profile-identity branches are forbidden
  // outright (hard rule) — both counts may only shrink.
  paletteColorClasses:
    /\b(?:bg|text|border|ring|fill|stroke|outline|from|to|via)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone)-\d+/g,
  profileIdentityBranches:
    /(?:profile|profileId|activeProfileId)\s*===\s*'(?:vscode|macos|windows|claude|chatgpt|dockflow)'/g,
};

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
      counts[name] += text.match(re)?.length ?? 0;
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
  // AGENTS.md size ratchet: instructions only shrink (minimal-context rule).
  counts.agentsMdLines = readFileSync(path.join(root, '.agents/AGENTS.md'), 'utf8').split(
    '\n',
  ).length;
  return counts;
}

if (import.meta.main) {
  const current = measureRatchets();
  if (process.argv.includes('--write-baseline')) {
    writeFileSync(baselinePath, `${JSON.stringify(current, null, 2)}\n`);
    console.log(`ratchets baseline written: ${JSON.stringify(current)}`);
    process.exit(0);
  }
  const baseline = JSON.parse(readFileSync(baselinePath, 'utf8')) as Record<string, number>;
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
