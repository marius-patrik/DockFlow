/** OpenGraph social-preview image URL for a repository. */
export function socialPreviewUrl(owner: string, repo: string): string {
  return `https://opengraph.githubassets.com/1/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
}
