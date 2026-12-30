import type { GitHubThreadContextInput } from '@dockflow/lib/github-shell';

/** Canonical context-bus body for an issue/PR sent to Agent/Assistant/ACP. */
export function renderGitHubThreadContext(input: GitHubThreadContextInput): string {
  const lines = [
    `# ${input.repo} ${input.kind === 'pull' ? 'PR' : 'issue'} #${input.number}: ${input.title}`,
    '',
    `State: ${input.state}${input.author ? ` · Author: @${input.author}` : ''}${
      input.labels.length ? ` · Labels: ${input.labels.join(', ')}` : ''
    }`,
  ];
  if (input.kind === 'pull' && input.headRef && input.baseRef) {
    lines.push(
      `Branch: ${input.headRef} → ${input.baseRef}` +
        (input.changedFiles !== undefined
          ? ` · ${input.changedFiles} files (+${input.additions ?? 0}/−${input.deletions ?? 0})`
          : ''),
    );
  }
  lines.push(`URL: ${input.url}`, '', input.body.trim() || '(no description)');
  for (const comment of input.comments.slice(0, 50)) {
    lines.push('', `--- @${comment.author ?? 'unknown'} ---`, comment.body.trim());
  }
  return lines.join('\n');
}
