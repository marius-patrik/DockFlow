import { git } from './git';

/**
 * Delete a merged branch on the remote only when the remote tip is
 * still the exact commit that landed. A remote branch that gained
 * commits after landing is kept and reported, never force-deleted
 * out from under its owner.
 */
export async function deleteRemoteBranchIfUnchanged(
  root: string,
  remote: string,
  branch: string,
  expectedSha: string,
): Promise<'deleted' | 'kept' | 'absent'> {
  const ls = await git(['ls-remote', remote, `refs/heads/${branch}`], root);
  if (ls.code !== 0) return 'kept';
  const tip = ls.out.trim().split(/\s+/)[0];
  if (!tip) return 'absent';
  if (tip !== expectedSha) return 'kept';
  const del = await git(['push', remote, `:refs/heads/${branch}`], root);
  return del.code === 0 ? 'deleted' : 'kept';
}
