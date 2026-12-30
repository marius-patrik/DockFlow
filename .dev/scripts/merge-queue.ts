/**
 * Land one slice branch, the integrator way (.agents/AGENTS.md
 * § Landing): from a clean `dev` checkout, under the integration
 * lock, merge the branch into `dev` locally and serially (3-way;
 * union only for the named append-only files — see
 * landing-merge.ts), run the fast deterministic gates on the
 * merged tree, then push `dev` directly. CI runs on the dev push.
 *
 *   bun .dev/scripts/merge-queue.ts <branch> [--dry-run]
 *   bun .dev/scripts/merge-queue.ts <branch> --skip-gates
 *     (gates = batch preflight + the scripts below)
 *   bun .dev/scripts/merge-queue.ts <branch> --no-cleanup
 *
 * No PR is created and no auto-merge is armed: PRs serve
 * dev->main promotion, external contributions and risky changes
 * needing review, and external PRs merge only with the
 * maintainer's approval. A conflicting branch is held (merge
 * aborted, dev untouched) for the integrator to resolve once.
 * A failed gate leaves the batch local and unpushed — fix or
 * revert deliberately, then re-run (the re-run verifies and
 * pushes the ahead dev). After landing, the merged branch and
 * its clean worktree are deleted (local + remote) unless
 * --no-cleanup. Gates: secret scan + merge artefacts +
 * autonomy-smoke, when present in the checkout.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { acquireIntegrationLock } from './acquire-integration-lock';
import { batchPreflightGate } from './batch-preflight-gate';
import { deleteRemoteBranchIfUnchanged } from './delete-remote-branch-if-unchanged';
import { git } from './git';
import { landBranches } from './land-branches';
import { landingRemote } from './landing-remote';
import { landingRoot } from './landing-root';
import { prLandingRefusal } from './pr-landing-refusal';

const root = landingRoot();
const remote = landingRemote();
const args = process.argv.slice(2);
const branch = args.find((a) => !a.startsWith('--'));
const KNOWN_FLAGS = new Set(['--dry-run', '--skip-gates', '--skip-verify', '--no-cleanup']);
const GATES = [
  '.dev/scripts/secret-scan.ts',
  '.dev/scripts/merge-artefacts.ts',
  '.dev/scripts/autonomy-smoke.ts',
];

async function main(): Promise<number> {
  const refusal = prLandingRefusal(args);
  if (refusal) {
    console.error(`merge-queue: ${refusal}`);
    return 2;
  }
  const unknown = args.filter((a) => a.startsWith('--') && !KNOWN_FLAGS.has(a));
  if (!branch || unknown.length > 0) {
    console.error(
      'usage: bun .dev/scripts/merge-queue.ts <branch> [--dry-run] [--skip-gates] [--no-cleanup]',
    );
    return 2;
  }
  if (branch === 'dev' || branch === 'main') {
    console.error(
      `merge-queue: ${branch} is not a slice branch; dev lands by direct push and main is ` +
        'promotion-only (PR dev -> main, maintainer merges)',
    );
    return 2;
  }
  const release = acquireIntegrationLock();
  if (!release) {
    console.error('merge-queue: another integration is running — wait, do not merge in parallel');
    return 1;
  }
  try {
    const exists = await git(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`], root);
    if (exists.code !== 0) {
      console.error(`merge-queue: branch ${branch} not found`);
      return 1;
    }
    const ahead = (await git(['rev-list', '--count', `dev..${branch}`], root)).out.trim();
    console.log(`merge-queue: ${branch} is ${ahead} commit(s) ahead of dev`);
    if (ahead === '0') {
      console.log('merge-queue: already integrated into dev');
      return 0;
    }
    if (args.includes('--dry-run')) {
      console.log('merge-queue: dry run — no merge performed');
      return 0;
    }
    const skipGates = args.includes('--skip-gates');
    const result = await landBranches({
      root,
      remote,
      branches: [branch],
      skipVerify: args.includes('--skip-verify'),
      log: (m) => console.log(`merge-queue: ${m}`),
      beforePush: skipGates
        ? undefined
        : async (dir) => {
            const preflight = await batchPreflightGate(remote)(dir);
            if (preflight) return preflight;
            for (const gate of GATES) {
              if (!existsSync(path.join(dir, gate))) continue;
              const proc = Bun.spawn(['bun', gate], {
                cwd: dir,
                stdout: 'inherit',
                stderr: 'inherit',
              });
              if ((await proc.exited) !== 0) return `gate ${gate} failed on the merged tree`;
            }
            return null;
          },
    });
    if (result.error) {
      console.error(`merge-queue: ${result.error}`);
      return 1;
    }
    if (result.held.length > 0) {
      console.error(
        `merge-queue: ${branch} held on conflicts in ${result.held[0]!.conflictFiles.join(', ')}; ` +
          'dev untouched — integrator resolves once, then re-runs',
      );
      return 1;
    }
    if (!args.includes('--no-cleanup')) {
      const wts = (await git(['worktree', 'list', '--porcelain'], root)).out;
      let dir = '';
      let branchDir = '';
      for (const line of wts.split('\n')) {
        if (line.startsWith('worktree ')) dir = line.slice(9);
        if (line === `branch refs/heads/${branch}`) branchDir = dir;
      }
      let cleaned = true;
      if (branchDir && branchDir !== root) {
        const clean = (await git(['status', '--porcelain'], branchDir)).out.trim() === '';
        cleaned = clean && (await git(['worktree', 'remove', branchDir], root)).code === 0;
        if (!cleaned) console.log(`merge-queue: keeping dirty worktree ${branchDir} for ${branch}`);
      }
      const sha = (await git(['rev-parse', branch], root)).out.trim();
      if (cleaned && (await git(['branch', '-d', branch], root)).code === 0) {
        const outcome = await deleteRemoteBranchIfUnchanged(root, remote, branch, sha);
        console.log(
          outcome === 'kept'
            ? `merge-queue: cleaned merged branch ${branch} locally; kept remote ${branch} (remote tip moved after landing)`
            : `merge-queue: cleaned merged branch ${branch} (local + remote)`,
        );
      }
    }
    console.log(
      `merge-queue: ${branch} landed into dev${result.pushed ? ` and pushed to ${remote}` : ''}; ` +
        'release the slot (bun .dev/scripts/agent-slot.ts release <n>)',
    );
    return 0;
  } finally {
    release();
  }
}

if (import.meta.main) process.exit(await main());
