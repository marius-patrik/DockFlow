/**
 * Optimistic stage/unstage (UX checklist §10, TODO row 45): the
 * Source Control lists move the instant the user clicks, before the
 * server round-trip, and reconcile against the refetched status when
 * the mutation settles. On failure the caller restores the snapshot
 * it took before applying this and explains the rollback — the lists
 * never sit in a state git did not confirm.
 *
 * Mirrors what git itself reports afterwards: staging an untracked
 * file lists it as added (`A`), unstaging an added file returns it
 * to untracked, and a partially staged file (present in both lists)
 * collapses to the side the action moved it to.
 */
export interface GitStatusEntry {
  path: string;
  status: string;
}

export interface GitStatusLists {
  staged: GitStatusEntry[];
  unstaged: GitStatusEntry[];
  untracked: string[];
}

export function applyOptimisticStage<T extends GitStatusLists>(
  status: T,
  paths: readonly string[],
  direction: 'stage' | 'unstage',
): T {
  const wanted = new Set(paths);
  if (wanted.size === 0) return status;

  if (direction === 'stage') {
    const staged = status.staged.filter((entry) => !wanted.has(entry.path));
    for (const path of paths) {
      const unstagedEntry = status.unstaged.find((entry) => entry.path === path);
      const stagedEntry = status.staged.find((entry) => entry.path === path);
      if (unstagedEntry) {
        staged.push({ path, status: unstagedEntry.status });
      } else if (status.untracked.includes(path)) {
        staged.push({ path, status: 'A' });
      } else if (stagedEntry) {
        staged.push(stagedEntry);
      }
    }
    return {
      ...status,
      staged,
      unstaged: status.unstaged.filter((entry) => !wanted.has(entry.path)),
      untracked: status.untracked.filter((path) => !wanted.has(path)),
    };
  }

  const unstaged = status.unstaged.filter((entry) => !wanted.has(entry.path));
  const untracked = status.untracked.filter((path) => !wanted.has(path));
  for (const path of paths) {
    const stagedEntry = status.staged.find((entry) => entry.path === path);
    const unstagedEntry = status.unstaged.find((entry) => entry.path === path);
    if (!stagedEntry) {
      if (unstagedEntry) unstaged.push(unstagedEntry);
      else if (status.untracked.includes(path)) untracked.push(path);
    } else if (stagedEntry.status === 'A' && !unstagedEntry) {
      untracked.push(path);
    } else {
      unstaged.push(unstagedEntry ?? { path, status: stagedEntry.status });
    }
  }
  return {
    ...status,
    staged: status.staged.filter((entry) => !wanted.has(entry.path)),
    unstaged,
    untracked,
  };
}
