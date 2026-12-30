import { readFileSync } from 'node:fs';
import path from 'node:path';
import { countBranches } from './count-branches';
import type { Hotspot, HotspotInput } from './hotspot-rank';
import { parseNumstat } from './hotspot-rank-parse-numstat';
import { isRankable } from './is-rankable';
import { scoreHotspots } from './score-hotspots';

function git(args: string[]): string {
  const proc = Bun.spawnSync(['git', ...args], { stdout: 'pipe', stderr: 'pipe' });
  if (proc.exitCode !== 0) {
    throw new Error(`git ${args[0]} failed: ${proc.stderr.toString().trim()}`);
  }
  return proc.stdout.toString();
}

export function collectHotspots(days: number, limit: number): Hotspot[] {
  const churn = parseNumstat(
    git([
      'log',
      `--since=${days}.days.ago`,
      '--numstat',
      '--pretty=format:commit',
      '--',
      'packages',
      '.dev/scripts',
    ]),
  );
  const tracked = git(['ls-files', 'packages', '.dev/scripts']).split('\n').filter(Boolean);
  // One pass over unit tests: collect every imported module basename
  // (plus full packages/client/src/.dev/scripts-relative refs) into a lookup set.
  const testRefs = new Set<string>();
  for (const file of git(['ls-files', '.dev/tests/unit']).split('\n')) {
    if (!file.endsWith('.ts')) continue;
    let text: string;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const match of text.matchAll(/from\s+['"]([^'"]+)['"]/g)) {
      const ref = match[1]!.replace(/^(?:\.\.\/)+/, '').replace(/^@\//, 'packages/client/src/');
      testRefs.add(ref);
      testRefs.add(path.posix.basename(ref));
    }
  }
  const inputs: HotspotInput[] = [];
  for (const filePath of tracked) {
    if (!isRankable(filePath)) continue;
    const fileChurn = churn.get(filePath);
    if (!fileChurn) continue;
    let text: string;
    try {
      text = readFileSync(filePath, 'utf8');
    } catch {
      continue;
    }
    const moduleRef = filePath.replace(/\.(ts|tsx)$/, '');
    const base = path.posix.basename(moduleRef);
    inputs.push({
      path: filePath,
      lines: text.split('\n').length,
      branches: countBranches(text),
      churn: fileChurn,
      testReferenced: testRefs.has(moduleRef) || testRefs.has(base),
    });
  }
  return scoreHotspots(inputs).slice(0, limit);
}
