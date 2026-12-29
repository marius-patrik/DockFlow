/**
 * Conflict guidance for a failed pull/merge/rebase/checkout: names
 * what happened and the exact next step, or null when the error is
 * not a conflict (caller shows the raw message then).
 */
export function classifyGitConflict(message: string): string | null {
  const text = message.toLowerCase();
  if (
    text.includes('merge conflict') ||
    text.includes('conflict (') ||
    text.includes('automatic merge failed') ||
    text.includes('fix conflicts')
  ) {
    return 'Merge conflict: open each conflicted file, choose the lines to keep, stage it, then commit to finish the merge.';
  }
  if (text.includes('would be overwritten by checkout') || text.includes('local changes')) {
    return 'Uncommitted changes block this: commit or stash them first, then switch branch.';
  }
  if (
    text.includes('non-fast-forward') ||
    text.includes('fetch first') ||
    text.includes('rejected')
  ) {
    return 'The remote moved ahead: pull first, resolve anything it surfaces, then push again.';
  }
  if (text.includes('unmerged files') || text.includes('you have unmerged')) {
    return 'Unmerged files remain: resolve and stage each conflicted file before continuing.';
  }
  return null;
}
