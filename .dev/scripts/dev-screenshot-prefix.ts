/** Screenshots-branch prefix a `dev` landing batch uploads under. */
export function devScreenshotPrefix(sha: string): string {
  return `dev-${sha.slice(0, 9)}`;
}
