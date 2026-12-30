/**
 * Evidence bundle (.agents/notes/plans/autonomy.md item 13): deterministic
 * review packet for a slice branch, so review capacity — the stated
 * bottleneck — is spent on judgement, not on re-deriving facts.
 *
 * Usage: bun .dev/scripts/evidence-bundle.ts [branch] [--base main]
 *        [--json] [--check]
 * Default branch: current HEAD. --check exits 1 on blockers.
 *
 * The bundle states: commits, diff size by area, risk tier + gate,
 * and same-change evidence checks (tests touched, docs/TODO/what's-new
 * touched, i18n locale balance, no test weakening, no profile
 * special-cases, no new suppressions/`any`, no secrets in added
 * lines). It never claims tests passed — that is verify's job; it
 * makes missing evidence visible before merge.
 */
import { findTestWeakening } from './ci-classify';
import { classifyRisk, TIER_GATE } from './risk-tier';
import { scanText } from './secret-scan';

export interface BundleFile {
  path: string;
  added: number;
  deleted: number;
}

export interface BundleInput {
  branch: string;
  base: string;
  commits: string[];
  files: BundleFile[];
  /** Unified diff text (may be capped by the caller). */
  diff: string;
}

export interface BundleCheck {
  name: string;
  status: 'ok' | 'warn' | 'block';
  detail: string;
}

export interface EvidenceBundle {
  branch: string;
  base: string;
  commits: string[];
  fileCount: number;
  added: number;
  deleted: number;
  areas: Record<string, { files: number; added: number; deleted: number }>;
  tier: number;
  gate: string;
  tierReasons: string[];
  checks: BundleCheck[];
  mergeReady: boolean;
}

export function parseNumstat(text: string): BundleFile[] {
  const files: BundleFile[] = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    const [added, deleted, ...rest] = line.split('\t');
    const rawPath = rest.join('\t');
    if (!rawPath) continue;
    // Renames arrive as "old => new" or "dir/{old => new}/file".
    const path = rawPath.includes(' => ')
      ? rawPath
          .replace(/\{[^{}]* => ([^{}]*)\}/, '$1')
          .replace(/^.* => /, '')
          .replace(/\/\//g, '/')
      : rawPath;
    files.push({
      path,
      added: added === '-' ? 0 : Number(added) || 0,
      deleted: deleted === '-' ? 0 : Number(deleted) || 0,
    });
  }
  return files;
}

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

export function formatBundle(bundle: EvidenceBundle): string {
  const lines = [
    `# Evidence bundle — ${bundle.branch} vs ${bundle.base}`,
    '',
    `Risk tier ${bundle.tier}: ${bundle.gate}`,
    ...bundle.tierReasons.map((r) => `- ${r}`),
    '',
    `Commits (${bundle.commits.length}):`,
    ...bundle.commits.map((c) => `- ${c}`),
    '',
    `Diff: ${bundle.fileCount} files, +${bundle.added}/-${bundle.deleted}`,
    ...Object.entries(bundle.areas)
      .sort((a, b) => b[1].added + b[1].deleted - (a[1].added + a[1].deleted))
      .map(([area, s]) => `- ${area}: ${s.files} files, +${s.added}/-${s.deleted}`),
    '',
    'Checks:',
    ...bundle.checks.map(
      (c) =>
        `- [${c.status === 'ok' ? 'x' : c.status === 'warn' ? '!' : ' '}] ${c.name} — ${c.detail}`,
    ),
    '',
    bundle.mergeReady
      ? 'Verdict: no blockers in evidence checks (verify still decides).'
      : 'Verdict: BLOCKED by evidence checks above.',
  ];
  return lines.join('\n');
}

function git(args: string[]): string {
  const proc = Bun.spawnSync(['git', ...args], { stdout: 'pipe', stderr: 'pipe' });
  if (proc.exitCode !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${proc.stderr.toString().trim()}`);
  }
  return proc.stdout.toString();
}

if (import.meta.main) {
  const argv = process.argv.slice(2);
  let branch = '';
  let base = 'main';
  let json = false;
  let check = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--base') base = argv[++i] ?? base;
    else if (argv[i] === '--json') json = true;
    else if (argv[i] === '--check') check = true;
    else branch = argv[i]!;
  }
  if (!branch) branch = git(['branch', '--show-current']).trim() || 'HEAD';
  const mergeBase = git(['merge-base', base, branch]).trim();
  const commits = git(['log', '--oneline', `${mergeBase}..${branch}`])
    .split('\n')
    .filter(Boolean);
  const files = parseNumstat(git(['diff', '--numstat', `${mergeBase}..${branch}`]));
  const diff = git(['diff', `${mergeBase}..${branch}`]).slice(0, 2_000_000);
  const bundle = buildBundle({ branch, base, commits, files, diff });
  console.log(json ? JSON.stringify(bundle, null, 2) : formatBundle(bundle));
  if (check && !bundle.mergeReady) process.exit(1);
}
