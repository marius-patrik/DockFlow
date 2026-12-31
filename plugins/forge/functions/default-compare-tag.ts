/**
 * The release tag to compare against by default: the next older
 * release in list order (GitHub lists newest first), skipping drafts
 * when the current release is published.
 */
export function defaultCompareTag(
  releases: Array<{ tag: string; draft: boolean }>,
  currentTag: string,
): string | null {
  const index = releases.findIndex((release) => release.tag === currentTag);
  if (index === -1) return null;
  const current = releases[index]!;
  for (let i = index + 1; i < releases.length; i++) {
    if (!current.draft && (releases[i]?.draft ?? false)) continue;
    if ((releases[i]?.tag ?? '') !== currentTag) return releases[i]?.tag ?? '';
  }
  return null;
}
