/** "owner/repo" typed in the create form, or null. */
export function parseOwnerRepo(text: string): { owner: string; repo: string } | null {
  const match = text.trim().match(/^([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+)$/);
  if (!match) return null;
  return { owner: match[1] as string, repo: match[2] as string };
}
