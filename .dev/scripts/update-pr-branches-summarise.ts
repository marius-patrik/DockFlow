import { type ApiPull, FULL_NAME, type PullRequestSummary } from './update-pr-branches';

export function summarise(pr: ApiPull): PullRequestSummary {
  return {
    number: pr.number,
    draft: pr.draft,
    headRef: pr.head.ref,
    headSha: pr.head.sha,
    headRepo: pr.head.repo?.[FULL_NAME] ?? null,
    baseRef: pr.base.ref,
    labels: pr.labels.map((label) => label.name),
  };
}
