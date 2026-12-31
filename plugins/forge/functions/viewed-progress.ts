import type { ViewedProgress, ViewedState } from '@dockflow/lib/github-diff';

/** Viewed progress over the file list; DISMISSED counts as viewed. */
export function viewedProgress(
  filenames: string[],
  states: Record<string, ViewedState | undefined>,
): ViewedProgress {
  const viewed = filenames.filter(
    (name) => states[name] === 'VIEWED' || states[name] === 'DISMISSED',
  ).length;
  return {
    viewed,
    total: filenames.length,
    percent: filenames.length ? Math.round((viewed / filenames.length) * 100) : 100,
  };
}
