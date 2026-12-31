import { git } from './git';
import type { LandOptions, LandResult } from './landing-merge';
import { mergeRef } from './merge-ref';
import { verifyTree } from './verify-tree';

/**
 * Land branches into `dev` the integrator way: clean dev checkout,
 * fetch, sync with the remote, merge each branch serially 3-way
 * (conflicting tips held, merge aborted), verify the batch once,
 * push `dev` directly. A rejected push (dev moved) re-fetches,
 * merges the new dev 3-way, re-verifies and retries. Local dev
 * ahead of the remote from an earlier interrupted batch is
 * verified and pushed first, so recovery is the same command.
 */
export async function landBranches(opts: LandOptions): Promise<LandResult> {
  const { root, remote, log } = opts;
  const target = opts.targetBranch ?? 'dev';
  const result: LandResult = { landed: [], held: [], pushed: false, error: null };
  const fail = (error: string): LandResult => ({ ...result, error });

  const current = (await git(['branch', '--show-current'], root)).out.trim();
  if (current !== target) {
    return fail(`run from the ${target} checkout (currently on ${current || 'detached HEAD'})`);
  }
  const dirty = (await git(['status', '--porcelain'], root)).out.trim();
  if (dirty) {
    return fail(`${target} checkout is dirty; slices land atomically from a clean tree:\n${dirty}`);
  }
  const hasRemote = (await git(['remote', 'get-url', remote], root)).code === 0;
  const remoteDev = `${remote}/dev`;
  if (hasRemote) {
    const fetched = await git(['fetch', remote, 'dev'], root);
    if (fetched.code !== 0) return fail(`fetch ${remote} dev failed: ${fetched.out.slice(-300)}`);
  }
  const hasRemoteDev =
    hasRemote && (await git(['rev-parse', '--verify', '--quiet', remoteDev], root)).code === 0;
  const batchBase = hasRemoteDev ? remoteDev : (await git(['rev-parse', target], root)).out.trim();

  const pushDev = async (): Promise<string | null> => {
    if (!hasRemote) {
      log('no remote configured: dev landed locally only, nothing pushed');
      return null;
    }
    for (let attempt = 1; attempt <= 3; attempt++) {
      const push = await git(['push', remote, `${target}:dev`], root);
      if (push.code === 0) {
        result.pushed = true;
        return null;
      }
      log(`push dev rejected (attempt ${attempt}); fetching and merging ${remoteDev} 3-way`);
      const fetched = await git(['fetch', remote, 'dev'], root);
      if (fetched.code !== 0) return `fetch after rejected push failed: ${fetched.out.slice(-300)}`;
      const merged = await mergeRef(root, remoteDev);
      if (!merged.ok) {
        return `${remoteDev} conflicts with the batch in ${merged.conflictFiles.join(', ')}; integrator resolves in dev, then re-runs`;
      }
      if (!opts.skipVerify) {
        const problem = await verifyTree(root, remoteDev);
        if (problem) return `verify after merging ${remoteDev}: ${problem}`;
      }
      if (opts.beforePush) {
        const gateFailure = await opts.beforePush(root);
        if (gateFailure) return `gate after merging ${remoteDev}: ${gateFailure}`;
      }
    }
    return 'push dev kept being rejected (dev kept moving); re-run to retry';
  };

  if (hasRemoteDev) {
    const localIsAncestor =
      (await git(['merge-base', '--is-ancestor', target, remoteDev], root)).code === 0;
    const remoteIsAncestor =
      (await git(['merge-base', '--is-ancestor', remoteDev, target], root)).code === 0;
    if (localIsAncestor && !remoteIsAncestor) {
      const ff = await git(['merge', '--ff-only', remoteDev], root);
      if (ff.code !== 0)
        return fail(`fast-forward dev to ${remoteDev} failed: ${ff.out.slice(-300)}`);
      log(`${target} fast-forwarded to ${remoteDev}`);
    } else if (!localIsAncestor && !remoteIsAncestor) {
      const merged = await mergeRef(root, remoteDev);
      if (!merged.ok) {
        return fail(
          `local ${target} diverged from ${remoteDev} and conflicts in ${merged.conflictFiles.join(', ')}; integrator resolves in ${target}, then re-runs`,
        );
      }
      log(`local ${target} merged ${remoteDev} 3-way (diverged integrator batch)`);
    } else if (remoteIsAncestor && !localIsAncestor) {
      log(`local ${target} is ahead of the remote (earlier batch); verifying and pushing it first`);
      if (!opts.skipVerify) {
        const problem = await verifyTree(root, remoteDev);
        if (problem)
          return fail(`verify of ahead ${target}: ${problem}; fix in ${target}, then re-run`);
      }
      if (opts.beforePush) {
        const gateFailure = await opts.beforePush(root);
        if (gateFailure)
          return fail(
            `gate failed on ahead ${target}: ${gateFailure}; batch stays local and unpushed, fix or revert deliberately, then re-run`,
          );
      }
      const pushError = await pushDev();
      if (pushError) return fail(pushError);
    }
  }

  for (const branch of opts.branches) {
    const ahead = (await git(['rev-list', '--count', `${target}..${branch}`], root)).out.trim();
    if (ahead === '0') {
      log(`${branch}: already integrated into ${target}`);
      result.landed.push(branch);
      continue;
    }
    const merged = await mergeRef(root, branch);
    if (merged.ok) {
      log(
        `${branch}: merged into ${target} serially 3-way` +
          (merged.resolvedFiles.length
            ? ` (rule-resolved: ${merged.resolvedFiles.join(', ')})`
            : ''),
      );
      result.landed.push(branch);
    } else {
      log(
        `${branch}: HELD, conflicts in ${merged.conflictFiles.join(', ')} — merge aborted, ` +
          `${target} untouched; integrator resolves once in the batch`,
      );
      result.held.push({ branch, conflictFiles: merged.conflictFiles });
    }
  }

  if (result.landed.length > 0 || result.held.length > 0) {
    if (!opts.skipVerify) {
      const problem = await verifyTree(root, batchBase);
      if (problem) {
        return fail(
          `batch verify failed: ${problem}; merged batch stays local and unpushed, fix in ${target} and re-run`,
        );
      }
    }
    if (opts.beforePush) {
      const gateFailure = await opts.beforePush(root);
      if (gateFailure) {
        return fail(
          `gate failed on the merged tree: ${gateFailure}; batch stays local and unpushed, fix or revert deliberately, then re-run`,
        );
      }
    }
    const pushError = await pushDev();
    if (pushError) return fail(pushError);
    if (result.pushed) log(`dev pushed directly to ${remote} (CI proves the dev push)`);
  }
  return result;
}
