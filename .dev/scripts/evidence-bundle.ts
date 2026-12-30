import { buildBundle } from './build-bundle';
import { parseNumstat } from './evidence-bundle-parse-numstat';
import { formatBundle } from './format-bundle';

function git(args: string[]): string {
  const proc = Bun.spawnSync(['git', ...args], { stdout: 'pipe', stderr: 'pipe' });
  if (proc.exitCode !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${proc.stderr.toString().trim()}`);
  }
  return proc.stdout.toString();
}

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
