/** `issue-<n>-<slug>` branch name from an issue title (diacritics folded). */
export function issueBranchName(number: number, title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/, '');
  return slug ? `issue-${number}-${slug}` : `issue-${number}`;
}
