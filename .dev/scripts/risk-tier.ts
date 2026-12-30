/**
 * Risk-tier classifier (.agents/notes/plans/autonomy.md): deterministic routing of
 * a change to its human gate. Tier 0 auto-merge, 1 agent review + skim,
 * 2 human deep review, 3 human-only decision (agent drafts).
 *
 * Usage: bun .dev/scripts/risk-tier.ts [--files a b c] [--max-tier N]
 * Default file set: working tree vs HEAD (tracked + untracked).
 */

export interface RiskVerdict {
  tier: 0 | 1 | 2 | 3;
  reasons: string[];
}

const TIER3: [RegExp, string][] = [
  [/(^|\/)\.env($|\.)/, 'secrets/env'],
  [/^\.github\/workflows\//, 'CI definition'],
  [/^\.dev\/scripts\/verify\.ts$/, 'verification gate itself'],
  // Gate/landing tooling is tier 3 (AGENTS: gates/CI/secrets/AGENTS/
  // ADR/frozen). Named list, not every script: smoke/e2e/release
  // generators stay ordinary. Add a gate here same-change.
  [
    /^\.dev\/scripts\/(verify-shards|verify-aggregator|evaluate-verify-aggregator|ratchets|styling-ratchet|merge-artefacts|merge-artefacts-code|preflight|land-queue|landing-merge|dispatch|branch-protection|db-audit|silent-catch|source-pin-audit|catalogue-floor-audit|checklist-duplicate-titles|density-audit|contrast-audit|import-boundaries|settings-dead-keys|strict-plus|ci-changes|ci-classify|github-push|worktree-guard|risk-tier|flaky-quarantine|heavy-gate|highlight-surfaces|one-function-report|database-requirements-merge|migration-renumber)\.ts$/,
    'gate/landing tooling',
  ],
  [/^\.dev\/tests\/acceptance\//, 'frozen acceptance tests'],
  [/^(ratchets|knip)-baseline\.json$/, 'quality baseline'],
  [/^\.dev\/ops\/systemd\//, 'service definitions'],
  [/(^|\/)AGENTS\.md$/, 'agent instructions'],
  [/^\.agents\/notes\/decisions\//, 'architecture decision record'],
];

const TIER2: [RegExp, string][] = [
  [/^packages\/server\/src\/db\//, 'database schema'],
  [/^packages\/server\/src\/db\/migrations\//, 'migration'],
  [/auth/i, 'auth surface'],
  [/keychain/i, 'keychain/crypto'],
  [/^(package\.json|bun\.lock)$/, 'dependency change'],
  [/^packages\/server\/src\/mcp\//, 'MCP gate surface'],
  [/host-access/, 'host-access gate'],
  [/^packages\/client\/src\/lib\/layout\.ts$/, 'shared shell kernel'],
  [
    /^\.dev\/scripts\/(heavy-gate|agent-slot|risk-tier|ci-classify|ratchets|docs-drift)\.ts$/,
    'autonomy gate tooling',
  ],
];

export function classifyRisk(files: string[]): RiskVerdict {
  const reasons: string[] = [];
  let tier: RiskVerdict['tier'] = 1;
  const bump = (t: RiskVerdict['tier'], why: string) => {
    if (t > tier) tier = t;
    reasons.push(`tier ${t}: ${why}`);
  };
  for (const f of files) {
    for (const [re, why] of TIER3) if (re.test(f)) bump(3, `${f} (${why})`);
    for (const [re, why] of TIER2) if (re.test(f)) bump(2, `${f} (${why})`);
  }
  if (files.length > 25) bump(2, `${files.length} files changed (>25)`);
  if (
    files.length > 0 &&
    files.every(
      (f) =>
        f.endsWith('.md') &&
        !f.startsWith('.agents/notes/decisions/') &&
        !f.startsWith('.agents/notes/decisions/'),
    )
  ) {
    // Docs-only is tier 0 unless a tier-3 rule already fired (AGENTS/ADR).
    if (tier === 1) {
      tier = 0;
      reasons.push('tier 0: documentation only');
    }
  }
  if (reasons.length === 0) reasons.push('tier 1: ordinary code change');
  return { tier, reasons };
}

export const TIER_GATE: Record<number, string> = {
  0: 'auto-merge on deterministic gates',
  1: 'agent review + human skim of evidence bundle',
  2: 'human deep review before merge',
  3: 'human-only decision; agent drafts only',
};

if (import.meta.main) {
  const argv = process.argv.slice(2);
  let files: string[] = [];
  let maxTier: number | null = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--files') {
      while (argv[i + 1] && !argv[i + 1]!.startsWith('--')) files.push(argv[++i]!);
    } else if (argv[i] === '--max-tier') maxTier = Number(argv[++i]);
  }
  if (files.length === 0) {
    const proc = Bun.spawn(['git', 'status', '--porcelain'], { stdout: 'pipe' });
    const out = await new Response(proc.stdout).text();
    files = out
      .split('\n')
      .filter(Boolean)
      .map((l) => l.slice(3).split(' -> ').pop() as string);
  }
  const verdict = classifyRisk(files);
  console.log(`risk tier ${verdict.tier} — ${TIER_GATE[verdict.tier]} (${files.length} files)`);
  for (const r of verdict.reasons.slice(0, 20)) console.log(`  ${r}`);
  if (maxTier !== null && verdict.tier > maxTier) process.exit(1);
}
