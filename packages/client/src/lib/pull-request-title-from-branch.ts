/** Human title from a branch name: strip issue prefix, de-kebab, capitalise. */
export function pullRequestTitleFromBranch(branch: string): string {
  const cleaned = branch
    .replace(/^issue-\d+-/, '')
    .replace(/^(feat|fix|chore|docs|refactor|feature|bugfix|hotfix)\//, '')
    .replace(/[-_/]+/g, ' ')
    .trim();
  if (!cleaned) return branch;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}
