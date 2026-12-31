import { classifyGithubProjectsError } from './classify-github-projects-error';
import type { GithubProjectsResult } from './github-projects-errors';

export function degradedGithubProjectsResult<Project>(
  error: unknown,
): GithubProjectsResult<Project> {
  return { totalCount: 0, projects: [], error: classifyGithubProjectsError(error) };
}
