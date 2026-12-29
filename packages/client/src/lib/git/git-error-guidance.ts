/**
 * Next-step guidance for the git failures Source Control users hit:
 * the raw git message says what happened, this says what to do next.
 * Returns null for unrecognised errors so the raw message stands alone.
 */
export function gitErrorGuidance(message: string): string | null {
  const text = message.toLowerCase();
  if (text.includes('conflict') || text.includes('automatic merge failed')) {
    return 'Resolve the conflicted files (they are listed under Changes), stage them, then commit to finish the merge — or stash to set the merge aside.';
  }
  if (
    text.includes('non-fast-forward') ||
    text.includes('fetch first') ||
    text.includes('rejected')
  ) {
    return 'The remote has commits you do not. Pull first, resolve any conflicts, then push again.';
  }
  if (
    text.includes('local changes') ||
    text.includes('would be overwritten') ||
    text.includes('please commit your changes or stash')
  ) {
    return 'Uncommitted changes block this. Commit them, stash them (Source Control menu → Stash changes), or discard the files you do not need, then retry.';
  }
  if (text.includes('not fully merged')) {
    return 'This branch has commits that are not merged anywhere else. Merge it first, or force-delete to drop those commits.';
  }
  if (
    text.includes('authentication failed') ||
    text.includes('permission denied') ||
    text.includes('could not read username')
  ) {
    return 'The remote refused your credentials. Reconnect the account in Preferences, then retry.';
  }
  if (
    text.includes('could not resolve host') ||
    text.includes('network is unreachable') ||
    text.includes('connection timed out') ||
    text.includes('failed to connect')
  ) {
    return 'The remote could not be reached. Check the connection and retry — local commits are safe meanwhile.';
  }
  if (text.includes('no upstream') || text.includes('has no upstream branch')) {
    return 'This branch has no upstream yet. Push it once with upstream set (Create pull request does this) and sync will work after that.';
  }
  return null;
}
