import type { GitHubRepoContextInput } from '@dockflow/lib/github-shell';

/** Canonical context-bus body for a repository sent to Agent/Assistant/ACP. */
export function renderGitHubRepoContext(input: GitHubRepoContextInput): string {
  const lines = [
    `# ${input.fullName}`,
    '',
    input.description?.trim() || '(no description)',
    '',
    `Default branch: ${input.defaultBranch}` +
      (input.language ? ` · Language: ${input.language}` : '') +
      ` · ★ ${input.stars} · ${input.openIssues} open issues`,
    `URL: ${input.url}`,
  ];
  if (input.readme?.trim()) lines.push('', '## README', '', input.readme.trim());
  return lines.join('\n');
}
