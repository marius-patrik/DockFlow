import { BEHIND_BY, type PullRequestSummary } from './update-pr-branches';
import { api } from './update-pr-branches-api';

export async function behindBy(pr: PullRequestSummary): Promise<number> {
  const res = await api(`/compare/${encodeURIComponent(pr.baseRef)}...${pr.headSha}`);
  if (!res.ok) throw new Error(`compare PR #${pr.number}: ${res.status}`);
  const body = (await res.json()) as { [BEHIND_BY]: number };
  return body[BEHIND_BY];
}
