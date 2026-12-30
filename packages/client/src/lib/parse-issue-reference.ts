import type { IssueReference } from '@dockflow/lib/github-issue-relations';

/**
 * Parse an issue reference typed by the user: `12`, `#12`,
 * `owner/repo#12`, or a github.com issue URL. Bare numbers resolve
 * against the current repository. Returns null when unparseable.
 */
export function parseIssueReference(
  input: string,
  current: { owner: string; repo: string },
): IssueReference | null {
  const text = input.trim();
  if (!text) return null;
  const url = text.match(
    /^https?:\/\/github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)\/issues\/(\d+)(?:[/?#].*)?$/,
  );
  if (url) return { owner: url[1] ?? '', repo: url[2] ?? '', number: Number(url[3]) };
  const qualified = text.match(/^([A-Za-z0-9-]+)\/([A-Za-z0-9_.-]+)#(\d+)$/);
  if (qualified) {
    return { owner: qualified[1] ?? '', repo: qualified[2] ?? '', number: Number(qualified[3]) };
  }
  const bare = text.match(/^#?(\d+)$/);
  if (bare) return { owner: current.owner, repo: current.repo, number: Number(bare[1]) };
  return null;
}
