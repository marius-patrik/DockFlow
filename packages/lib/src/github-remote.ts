/**
 * Pure helpers for the create-PR loop (.agents/requirements/context-bus.md §5):
 * resolve GitHub repo identity from a git remote URL, name a branch
 * from an issue, and prefill a pull-request title/body from the branch
 * and its commits. Shared by client (dialog prefill) and server/smoke.
 */

export interface GithubRepoRef {
  owner: string;
  name: string;
}

/** Parse https/ssh/scp-style GitHub remote URLs; null for non-GitHub. */
export function parseGithubRemote(url: string): GithubRepoRef | null {
  const trimmed = url.trim();
  const match =
    /^(?:https?:\/\/|ssh:\/\/git@|git@)github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?\/?$/.exec(
      trimmed,
    );
  if (!match) return null;
  const [, owner, name] = match;
  if (!owner || !name) return null;
  return { owner, name };
}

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

export interface PullRequestPrefill {
  title: string;
  body: string;
}

/**
 * Prefill: single commit → its subject as title; otherwise branch-derived
 * title. Body lists commits oldest-first as the change summary.
 */
export function pullRequestPrefill(branch: string, commitSubjects: string[]): PullRequestPrefill {
  const subjects = commitSubjects.map((subject) => subject.trim()).filter(Boolean);
  const title =
    (subjects.length === 1 ? subjects[0] : (pullRequestTitleFromBranch(branch) ?? '')) ?? '';
  const body =
    subjects.length > 0
      ? `## Changes\n\n${[...subjects]
          .reverse()
          .map((subject) => `- ${subject}`)
          .join('\n')}\n`
      : '';
  return { title, body };
}

export interface ChecksSummary {
  passing: number;
  failing: number;
  pending: number;
  failingNames: string[];
}

/** Summarise check runs (status/conclusion pairs) for the branch card. */
export function summariseChecks(
  checks: Array<{ name: string; status: string; conclusion: string | null }>,
): ChecksSummary {
  const summary: ChecksSummary = { passing: 0, failing: 0, pending: 0, failingNames: [] };
  for (const check of checks) {
    if (check.status !== 'completed') summary.pending += 1;
    else if (['success', 'neutral', 'skipped'].includes(check.conclusion ?? ''))
      summary.passing += 1;
    else {
      summary.failing += 1;
      summary.failingNames.push(check.name);
    }
  }
  return summary;
}
