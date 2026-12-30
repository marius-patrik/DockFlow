import type { BundleCheck, BundleInput, EvidenceBundle } from './evidence-bundle';
import { findTestWeakening } from './find-test-weakening';
import { classifyRisk, TIER_GATE } from './risk-tier';
import { scanText } from './scan-text';

function areaOf(path: string): string {
  if (path.startsWith('packages/client/src/panels/')) return 'panels';
  if (path.startsWith('packages/client/src/components/')) return 'components';
  if (path.startsWith('packages/server/src/')) return 'server';
  if (path.startsWith('packages/client/src/lib/')) return 'lib';
  if (path.startsWith('packages/client/src/')) return 'src-other';
  if (path.startsWith('.dev/tests/')) return 'tests';
  if (path.startsWith('.dev/scripts/')) return 'scripts';
  if (path.startsWith('.agents/') || ['.agents/PLAN.md', 'PLAN.md'].includes(path)) return 'docs';
  if (path.startsWith('.data/resourcepacks/')) return 'resourcepacks';
  return 'root-other';
}

function addedLines(diff: string): string[] {
  return diff
    .split('\n')
    .filter((l) => l.startsWith('+') && !l.startsWith('+++'))
    .map((l) => l.slice(1));
}

/** Added lines outside tests/smoke: fixtures legitimately contain
 *  the very patterns the checks hunt (skip, profile ===, any). */
function productionAddedLines(diff: string): string[] {
  const lines: string[] = [];
  let file = '';
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ b/')) file = line.slice(6);
    else if (line.startsWith('+') && !line.startsWith('+++')) {
      if (
        (file === '' || /\.(ts|tsx)$/.test(file)) &&
        !file.startsWith('.dev/tests/') &&
        !/-smoke\.ts$/.test(file)
      )
        lines.push(line.slice(1));
    }
  }
  return lines;
}

export function buildBundle(input: BundleInput): EvidenceBundle {
  const paths = input.files.map((f) => f.path);
  const risk = classifyRisk(paths);
  const areas: EvidenceBundle['areas'] = {};
  for (const f of input.files) {
    const area = areaOf(f.path);
    const slot = areas[area] ?? { files: 0, added: 0, deleted: 0 };
    slot.files++;
    slot.added += f.added;
    slot.deleted += f.deleted;
    areas[area] = slot;
  }
  const added = addedLines(input.diff);
  // Comment lines and the detector definitions themselves mention
  // the hunted patterns; they are not instances of them.
  const productionAdded = productionAddedLines(input.diff).filter((l) => {
    const t = l.trim();
    return !t.startsWith('*') && !t.startsWith('//') && !l.includes('.test(l)');
  });
  const checks: BundleCheck[] = [];
  const codeChanged = paths.some(
    (p) =>
      (p.startsWith('packages/client/src/') || p.startsWith('.dev/scripts/')) &&
      /\.(ts|tsx)$/.test(p),
  );
  const testsTouched = paths.some((p) => p.startsWith('.dev/tests/') || /-smoke\.ts$/.test(p));
  checks.push({
    name: 'tests touched',
    status: !codeChanged || testsTouched ? 'ok' : 'warn',
    detail: testsTouched
      ? paths.filter((p) => p.startsWith('.dev/tests/') || /-smoke\.ts$/.test(p)).join(', ')
      : codeChanged
        ? 'code changed but no test/smoke file in diff'
        : 'no code change',
  });
  const docsTouched = paths.some(
    (p) =>
      p.startsWith('.agents/') ||
      ['.agents/PLAN.md', 'PLAN.md'].includes(p) ||
      p.includes('whats-new'),
  );
  checks.push({
    name: 'docs same-change',
    status: !codeChanged || docsTouched ? 'ok' : 'warn',
    detail: docsTouched ? 'docs/TODO/whats-new in diff' : 'no docs/TODO/whats-new in diff',
  });
  const weakening = findTestWeakening(productionAdded.map((l) => `+${l}`).join('\n'));
  checks.push({
    name: 'no test weakening',
    status: weakening.length ? 'block' : 'ok',
    detail: weakening.length ? weakening.join('; ') : 'no skip/retry/tautology weakening added',
  });
  const profileCases = productionAdded.filter((l) => /profile\s*===|profileId\s*===/.test(l));
  checks.push({
    name: 'no profile special-cases',
    status: profileCases.length ? 'block' : 'ok',
    detail: profileCases.length
      ? `${profileCases.length} added profile-identity branch(es)`
      : 'none added',
  });
  const suppressions = productionAdded.filter((l) =>
    /biome-ignore|ts-expect-error|ts-ignore|eslint-disable|: any\b|as any\b/.test(l),
  );
  checks.push({
    name: 'no new suppressions/any',
    status: suppressions.length ? 'warn' : 'ok',
    detail: suppressions.length
      ? `${suppressions.length} added suppression/any line(s) — quality counts must be zero`
      : 'none added',
  });
  const secrets = scanText('added-lines.ts', added.join('\n'));
  checks.push({
    name: 'no secrets in added lines',
    status: secrets.length ? 'block' : 'ok',
    detail: secrets.length
      ? secrets.map((s) => `${s.rule} (fingerprint ${s.fingerprint})`).join('; ')
      : 'secret-scan clean on added lines',
  });
  const localeFiles = paths.filter((p) => /src\/i18n\//.test(p));
  if (localeFiles.length) {
    checks.push({
      name: 'i18n locales touched',
      status: 'warn',
      detail: `${localeFiles.join(', ')} — confirm EN/CS/SK key parity (i18n-parity test)`,
    });
  }
  checks.push({
    name: 'atomic commits',
    status: input.commits.length === 0 ? 'block' : input.commits.length > 12 ? 'warn' : 'ok',
    detail:
      input.commits.length === 0
        ? 'no commits ahead of base'
        : `${input.commits.length} commit(s) ahead of ${input.base}`,
  });
  return {
    branch: input.branch,
    base: input.base,
    commits: input.commits,
    fileCount: input.files.length,
    added: input.files.reduce((n, f) => n + f.added, 0),
    deleted: input.files.reduce((n, f) => n + f.deleted, 0),
    areas,
    tier: risk.tier,
    gate: TIER_GATE[risk.tier]!,
    tierReasons: risk.reasons,
    checks,
    mergeReady: !checks.some((c) => c.status === 'block'),
  };
}
