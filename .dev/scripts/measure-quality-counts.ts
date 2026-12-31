import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { countShellLiterals } from './count-shell-literals';
import { toPosixPath } from './posix-path';
import { PATTERNS, root, SHELL_GLOBS } from './ratchets';

export function measureQualityCounts(): Record<string, number> {
  const counts: Record<string, number> = Object.fromEntries(
    Object.keys(PATTERNS).map((k) => [k, 0]),
  );
  const files = globSync('packages/client/src/**/*.{ts,tsx}', { cwd: root })
    .map(toPosixPath)
    .filter((f) => !f.includes('components/hairline/') && !f.includes('components/react-bits/'));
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
