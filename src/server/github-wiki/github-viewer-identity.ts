import { githubClient, runGithub } from '../github';

export async function githubViewerIdentity(headers: Headers, userId: string) {
  const octokit = await githubClient(headers, userId);
  const { data } = await runGithub(() => octokit.rest.users.getAuthenticated());
  return {
    name: data.name?.trim() || data.login,
    email: data.email?.trim() || `${data.id}+${data.login}@users.noreply.github.com`,
  };
}
