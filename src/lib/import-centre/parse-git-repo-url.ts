/**
 * Existing git repo import (UX §1): accept a GitHub owner/repo, an
 * https clone URL, or an ssh git@ URL; preview names exactly what
 * will be cloned into the workspace before anything runs.
 */
export interface GitRepoImportPreview {
  owner: string;
  repo: string;
  fullName: string;
}

export function parseGitRepoUrl(input: string): GitRepoImportPreview {
  const text = input.trim().replace(/\.git$/, '').replace(/\/$/, '');
  const patterns = [
    /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/,
    /^https?:\/\/[^/]+\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/,
    /^git@[^:]+:([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/,
    /^ssh:\/\/git@[^/]+\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/,
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    if (match?.[1] && match[2])
      return { owner: match[1], repo: match[2], fullName: `${match[1]}/${match[2]}` };
  }
  throw new Error('Enter owner/repo, an https clone URL, or a git@ ssh URL');
}
