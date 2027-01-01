import { slugifyName } from './slugify-name';
import { uniqueName } from './unique-name';

const CONVENTIONAL_PREFIXES = [
  'feat',
  'fix',
  'chore',
  'docs',
  'refactor',
  'test',
  'perf',
  'build',
  'ci',
  'style',
  'revert',
] as const;

/** Prefix style the repo already uses: majority `word/` among branches. */
function repoPrefixStyle(existingBranches: string[]): string {
  const votes = new Map<string, number>();
  for (const branch of existingBranches) {
    const match = /^([a-z][a-z0-9-]*)\//.exec(branch);
    if (match) votes.set(match[1] ?? '', (votes.get(match[1] ?? '') ?? 0) + 1);
  }
  const majority = [...votes.entries()].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  )[0]?.[0];
  return majority ?? 'feat';
}

/** Git-ref safety for a suggested branch: capped, no `..`/`.lock` tail. */
function refSafe(name: string): string {
  return name
    .replace(/\.{2,}/g, '-')
    .slice(0, 64)
    .replace(/[-/.]+$/, '')
    .replace(/\.lock$/, '');
}

/**
 * Suggested name for a new branch (.agents/requirements/ux-phase33.md). A
 * conventional-commit prefix in the draft commit message becomes the
 * branch prefix (`fix: login redirect` → `fix/login-redirect`); a
 * plain message slugs under the prefix style the repo already uses;
 * with no message the shared top directory of the changed paths names
 * it; otherwise `new-branch`. Uniquified against existing branches.
 */
export function suggestBranchName(context: {
  commitMessage?: string | undefined;
  changedPaths?: string[] | undefined;
  existingBranches?: string[] | undefined;
}): string {
  const existing = (
    Array.isArray(context?.existingBranches) ? context.existingBranches : []
  ).filter((branch): branch is string => typeof branch === 'string');
  const message = typeof context?.commitMessage === 'string' ? context.commitMessage : '';
  const firstLine = message.split('\n')[0]?.trim() ?? '';

  let candidate = '';
  const conventional = /^([a-z]+)(?:\([^)]*\))?!?:\s*(.+)$/.exec(firstLine);
  if (
    conventional &&
    (CONVENTIONAL_PREFIXES as readonly string[]).includes(conventional[1] ?? '')
  ) {
    const slug = slugifyName(conventional[2] ?? '');
    if (slug) candidate = `${conventional[1]}/${slug}`;
  }
  if (!candidate && firstLine) {
    const slug = slugifyName(firstLine);
    if (slug) candidate = `${repoPrefixStyle(existing)}/${slug}`;
  }
  if (!candidate) {
    const paths = (Array.isArray(context?.changedPaths) ? context.changedPaths : []).filter(
      (path): path is string => typeof path === 'string' && path.includes('/'),
    );
    const topDirectories = new Set(paths.map((path) => slugifyName(path.split('/')[0] ?? '')));
    topDirectories.delete('');
    if (topDirectories.size === 1) {
      candidate = `${repoPrefixStyle(existing)}/${[...topDirectories][0]}-changes`;
    }
  }
  return uniqueName(refSafe(candidate) || 'new-branch', existing);
}
