/**
 * Evidence bundle (.agents/plans/autonomy.md item 13): deterministic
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

import { buildBundle } from './build-bundle';
import { formatBundle } from './format-bundle';
import { git } from './git';
import { parseNumstat } from './hotspot-rank-parse-numstat';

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
