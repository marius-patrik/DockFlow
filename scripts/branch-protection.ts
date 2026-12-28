/**
 * Required status checks for protected branches (issue #202).
 *
 *   bun scripts/branch-protection.ts [--apply]
 *
 * dev and main both require the full gate set, strict (branch must be
 * up to date with its base). Without --apply this only reports drift
 * and exits 1 when a required check is missing; --apply patches the
 * GitHub branch-protection required-status-checks to match.
 */
export const REQUIRED_CHECKS = [
  'Verify',
  'Typecheck',
  'Lint',
  'Format',
  'Dead code',
  'Up to date with base',
] as const;

export const PROTECTED_BRANCHES = ['dev', 'main'] as const;

export function missingChecks(contexts: readonly string[]): string[] {
  return REQUIRED_CHECKS.filter((check) => !contexts.includes(check));
}

async function gh(args: string[]): Promise<{ code: number; out: string }> {
  const proc = Bun.spawn(['gh', ...args], { stdout: 'pipe', stderr: 'pipe', stdin: 'ignore' });
  const out = (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text());
  return { code: await proc.exited, out };
}

async function contextsFor(branch: string): Promise<string[]> {
  const { code, out } = await gh([
    'api',
    `repos/marius-patrik/DockFlow/branches/${branch}/protection/required_status_checks`,
    '--jq',
    '.contexts[]',
  ]);
  if (code !== 0) throw new Error(`gh api failed for ${branch}:\n${out}`);
  return out.split('\n').filter(Boolean);
}

async function apply(branch: string): Promise<void> {
  const args = [
    'api',
    '-X',
    'PATCH',
    `repos/marius-patrik/DockFlow/branches/${branch}/protection/required_status_checks`,
    '-F',
    'strict=true',
  ];
  for (const check of REQUIRED_CHECKS) args.push('-f', `contexts[]=${check}`);
  const { code, out } = await gh(args);
  if (code !== 0) throw new Error(`apply failed for ${branch}:\n${out}`);
}

if (import.meta.main) {
  const doApply = process.argv.includes('--apply');
  let drift = false;
  for (const branch of PROTECTED_BRANCHES) {
    let missing = missingChecks(await contextsFor(branch));
    if (missing.length > 0 && doApply) {
      await apply(branch);
      missing = missingChecks(await contextsFor(branch));
    }
    if (missing.length > 0) {
      drift = true;
      console.log(`${branch}: missing required checks: ${missing.join(', ')}`);
    } else {
      console.log(`${branch}: all ${REQUIRED_CHECKS.length} required checks present (strict)`);
    }
  }
  if (drift) process.exit(1);
}
