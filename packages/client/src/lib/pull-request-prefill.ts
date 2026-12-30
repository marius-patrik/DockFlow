import type { PullRequestPrefill } from '@dockflow/lib/github-remote';
import { pullRequestTitleFromBranch } from './pull-request-title-from-branch';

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
