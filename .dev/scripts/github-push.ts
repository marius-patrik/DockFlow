/**
 * Push commits straight to GitHub (2026-12-27 22:55: every
 * commit goes straight to GitHub). Usage:
 *   bun .dev/scripts/github-push.ts [branch ...]   (default: current branch)
 *   bun .dev/scripts/github-push.ts --all          (every local branch)
 * Tries a direct `git push origin` first. The VM has no GitHub
 * credentials, so on failure it bundles the refs, copies the bundle
 * to the push host (DOCKFLOW_PUSH_HOST) over SSH, and pushes from a
 * bare mirror there using its authenticated `gh` credential helper.
 * Never force-pushes; a rejected push is reported, not overridden.
 * Preflight enforcement (lever C): pushing the checked-out branch
 * runs `bun run preflight` first and fails closed — CI never finds
 * format/lint failures. Escape: --skip-preflight (loud).
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { shouldPreflight } from './should-preflight';

const root = path.resolve(import.meta.dir, '../..');
const args = process.argv.slice(2);
const sshConfig = path.join(homedir(), '.ssh/config');
const macHost = process.env.DOCKFLOW_PUSH_HOST ?? 'dockflow-host';
const repoSlug = process.env.DOCKFLOW_GITHUB_REPO ?? 'marius-patrik/DockFlow';
const remoteUrl = `https://github.com/${repoSlug}.git`;

async function run(
  cmd: string[],
  opts: { cwd?: string; capture?: boolean } = {},
): Promise<{ code: number; out: string }> {
  const proc = Bun.spawn(cmd, {
    cwd: opts.cwd ?? root,
    stdout: opts.capture ? 'pipe' : 'inherit',
    stderr: opts.capture ? 'pipe' : 'inherit',
    stdin: 'ignore',
  });
  const out = opts.capture
    ? (await new Response(proc.stdout).text()) + (await new Response(proc.stderr).text())
    : '';
  return { code: await proc.exited, out };
}

let branches = args.filter((a) => !a.startsWith('-'));
if (args.includes('--all')) {
  const listed = await run(['git', 'for-each-ref', 'refs/heads', '--format=%(refname:short)'], {
    capture: true,
  });
  branches = listed.out.split('\n').filter(Boolean);
} else if (branches.length === 0) {
  const current = await run(['git', 'branch', '--show-current'], { capture: true });
  branches = [current.out.trim()].filter(Boolean);
}
if (branches.length === 0) {
  console.error('github-push: no branch to push (detached HEAD?)');
  process.exit(2);
}
console.log(
  `github-push: pushing ${branches.length} branch(es): ${branches.slice(0, 5).join(', ')}${branches.length > 5 ? ', …' : ''}`,
);

// Preflight gate (see header): checked-out branch only.
{
  const current = (await run(['git', 'branch', '--show-current'], { capture: true })).out.trim();
  const skip = args.includes('--skip-preflight') || process.env.DOCKFLOW_SKIP_PREFLIGHT === '1';
  if (skip) console.log('github-push: WARNING preflight skipped explicitly');
  if (shouldPreflight({ branches, current, skip })) {
    const pf = await run(['bun', 'run', '.dev/scripts/preflight.ts', '--push']);
    if (pf.code !== 0) {
      console.error('github-push: preflight FAILED — fix locally, commit, push again');
      process.exit(1);
    }
  }
}

// Direct push (works wherever credentials exist, e.g. on the Mac).
const direct = await run(['git', 'push', 'origin', ...branches], { capture: true });
if (direct.code === 0) {
  console.log('github-push: pushed directly to origin');
  process.exit(0);
}
console.log('github-push: direct push unavailable, routing via Mac mirror');

// Bundle the refs and push from the Mac's authenticated gh login.
const dir = mkdtempSync(path.join(tmpdir(), 'dockflow-push-'));
const bundle = path.join(dir, 'push.bundle');
try {
  // Branches get deleted by merge cleanup mid-run; skip vanished refs.
  const existing = await run(['git', 'for-each-ref', 'refs/heads', '--format=%(refname:short)'], {
    capture: true,
  });
  const alive = new Set(existing.out.split('\n').filter(Boolean));
  branches = branches.filter((b) => alive.has(b));
  const refs = branches.map((b) => `refs/heads/${b}`);
  const made = await run(['git', 'bundle', 'create', bundle, ...refs]);
  if (made.code !== 0) process.exit(1);
  const stamp = `${Date.now()}`;
  const remoteBundle = `dev/.dockflow-push-${stamp}.bundle`;
  const copied = await run(['scp', '-F', sshConfig, bundle, `${macHost}:${remoteBundle}`]);
  if (copied.code !== 0) process.exit(1);
  const refspecs = branches.map((b) => `refs/heads/${b}:refs/heads/${b}`).join(' ');
  const macScript = [
    'export PATH=/opt/homebrew/bin:/usr/local/bin:$PATH',
    'mkdir -p ~/dev',
    '[ -d ~/dev/dockflow-mirror.git ] || git init --bare -q ~/dev/dockflow-mirror.git',
    `git -C ~/dev/dockflow-mirror.git remote get-url origin >/dev/null 2>&1 || git -C ~/dev/dockflow-mirror.git remote add origin ${remoteUrl}`,
    'gh auth setup-git >/dev/null 2>&1 || true',
    `git -C ~/dev/dockflow-mirror.git fetch -q ~/${remoteBundle} ${refspecs}`,
    `git -C ~/dev/dockflow-mirror.git push origin ${refspecs}`,
    `rm -f ~/${remoteBundle}`,
  ].join(' && ');
  const pushed = await run(['ssh', '-F', sshConfig, macHost, macScript]);
  if (pushed.code !== 0) {
    console.error('github-push: Mac mirror push FAILED — commits are local only, retry');
    process.exit(1);
  }
  console.log('github-push: pushed to GitHub via Mac mirror');
} finally {
  rmSync(dir, { recursive: true, force: true });
}
